const fs = require("fs");
const path = require("path");

const prisma = require("../config/prisma");
const sriService = require("../services/sriService");
const { AppError } = require("../utils/errors");
const { logAudit } = require("../utils/auditLogger");

function getRequestMeta(req) {
  return {
    partyId: req.party?.id || null,
    partyEmail: req.party?.email || null,
    ipAddress: req.ip || null,
    userAgent: req.get("user-agent") || null,
    requestId: req.requestId || null,
  };
}

function toNumber(value) {
  return value == null ? 0 : Number(value);
}

function startOfToday() {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  return date;
}

function startOfWeek() {
  const date = startOfToday();
  const day = date.getDay();
  const diff = day === 0 ? 6 : day - 1;
  date.setDate(date.getDate() - diff);
  return date;
}

function startOfMonth() {
  const date = new Date();
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function previousMonthStart() {
  const date = new Date();
  return new Date(date.getFullYear(), date.getMonth() - 1, 1);
}

function previousMonthEnd() {
  const date = new Date();
  return new Date(date.getFullYear(), date.getMonth(), 0, 23, 59, 59, 999);
}

function buildOrderWhere(query = {}) {
  const where = {};

  if (query.from || query.to) {
    where.createdAt = {};
    if (query.from) where.createdAt.gte = new Date(query.from);
    if (query.to) where.createdAt.lte = new Date(query.to);
  }

  if (query.channel) where.channel = query.channel;
  if (query.method) where.paymentMethod = query.method;
  if (query.status) where.status = query.status;

  if (query.invoiceStatus) {
    where.invoice = { status: query.invoiceStatus };
  }

  if (query.eventId) {
    where.tickets = {
      some: {
        ticketType: {
          eventId: query.eventId,
        },
      },
    };
  }

  if (query.search) {
    where.OR = [
      { orderNumber: { contains: query.search, mode: "insensitive" } },
      { buyerEmail: { contains: query.search, mode: "insensitive" } },
      { buyerName: { contains: query.search, mode: "insensitive" } },
      { party: { email: { contains: query.search, mode: "insensitive" } } },
      { party: { displayName: { contains: query.search, mode: "insensitive" } } },
    ];
  }

  return where;
}

function buildExpenseNumber() {
  return `EXP-${Date.now()}`;
}

function buildJournalEntryNumber() {
  return `JRN-${Date.now()}`;
}

function csvEscape(value) {
  const text = String(value ?? "");
  if (/[",\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function makeCsv(headers, rows) {
  return [headers.map(csvEscape).join(","), ...rows.map((row) => row.map(csvEscape).join(","))].join("\n");
}

function escapePdfText(text) {
  return String(text).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function buildSimplePdfBuffer(lines) {
  const content = lines
    .map((line, index) => `BT /F1 11 Tf 40 ${780 - index * 16} Td (${escapePdfText(line)}) Tj ET`)
    .join("\n");

  const objects = [
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj",
    "2 0 obj << /Type /Pages /Count 1 /Kids [3 0 R] >> endobj",
    "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >> endobj",
    "4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj",
    `5 0 obj << /Length ${Buffer.byteLength(content, "utf8")} >> stream\n${content}\nendstream endobj`,
  ];

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object) => {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += `${object}\n`;
  });

  const xrefOffset = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  offsets.slice(1).forEach((offset) => {
    pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  });
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  return Buffer.from(pdf, "utf8");
}

async function getAccountingDashboard(req, res, next) {
  try {
    const today = startOfToday();
    const week = startOfWeek();
    const month = startOfMonth();
    const prevMonthStart = previousMonthStart();
    const prevMonthEnd = previousMonthEnd();

    const paidWhere = { status: "PAID" };

    const [
      salesToday,
      salesWeek,
      salesMonth,
      previousMonthSales,
      byChannel,
      byPaymentMethod,
      paidOrders,
      invoiceStats,
      pendingTransfers,
      openShifts,
      cashierDifferences,
      fraudFlags,
    ] = await Promise.all([
      prisma.order.aggregate({ where: { ...paidWhere, createdAt: { gte: today } }, _sum: { total: true } }),
      prisma.order.aggregate({ where: { ...paidWhere, createdAt: { gte: week } }, _sum: { total: true } }),
      prisma.order.aggregate({ where: { ...paidWhere, createdAt: { gte: month } }, _sum: { total: true } }),
      prisma.order.aggregate({ where: { ...paidWhere, createdAt: { gte: prevMonthStart, lte: prevMonthEnd } }, _sum: { total: true } }),
      prisma.order.groupBy({ by: ["channel"], where: paidWhere, _sum: { total: true } }),
      prisma.order.groupBy({ by: ["paymentMethod"], where: paidWhere, _sum: { total: true } }),
      prisma.order.findMany({
        where: paidWhere,
        include: {
          shift: { include: { cashier: true } },
          tickets: { include: { ticketType: { include: { event: true } } } },
        },
      }),
      prisma.electronicInvoice.groupBy({ by: ["status"], _count: { _all: true } }),
      prisma.order.count({ where: { status: "AWAITING_TRANSFER" } }),
      prisma.cashShift.count({ where: { status: "OPEN" } }),
      prisma.cashierDifference.findMany({ include: { shift: { include: { cashier: true } } } }),
      prisma.fraudFlag.findMany({ where: { resolvedAt: null } }),
    ]);

    const eventMap = new Map();
    const cashierMap = new Map();

    paidOrders.forEach((order) => {
      order.tickets.forEach((ticket) => {
        const event = ticket.ticketType?.event;
        if (!event) return;
        const current = eventMap.get(event.id) || { eventId: event.id, eventName: event.name, total: 0, orders: new Set() };
        current.total += toNumber(order.total) / Math.max(order.tickets.length, 1);
        current.orders.add(order.id);
        eventMap.set(event.id, current);
      });

      const cashier = order.shift?.cashier;
      if (cashier) {
        const current = cashierMap.get(cashier.id) || { cashierId: cashier.id, cashierName: cashier.displayName, total: 0, orders: 0 };
        current.total += toNumber(order.total);
        current.orders += 1;
        cashierMap.set(cashier.id, current);
      }
    });

    const topEvents = [...eventMap.values()]
      .map((item) => ({ ...item, orderCount: item.orders.size }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 5);

    const topCashiers = [...cashierMap.values()]
      .sort((a, b) => b.total - a.total)
      .slice(0, 10);

    const paymentMethodTotals = Object.fromEntries(byPaymentMethod.map((item) => [item.paymentMethod, toNumber(item._sum.total)]));
    const channelTotals = Object.fromEntries(byChannel.map((item) => [item.channel.toLowerCase(), toNumber(item._sum.total)]));
    const invoiceSummary = invoiceStats.reduce((acc, item) => {
      acc[item.status.toLowerCase()] = item._count._all;
      return acc;
    }, {});

    const diffTotal = cashierDifferences.reduce((sum, item) => sum + Math.abs(toNumber(item.differenceAmount)), 0);

    res.status(200).json({
      sales: {
        today: toNumber(salesToday._sum.total),
        week: toNumber(salesWeek._sum.total),
        month: toNumber(salesMonth._sum.total),
        compareLastMonth: toNumber(salesMonth._sum.total) - toNumber(previousMonthSales._sum.total),
      },
      byChannel: {
        web: channelTotals.web || 0,
        cashier: channelTotals.cashier || 0,
        app: channelTotals.app || 0,
      },
      byPaymentMethod: paymentMethodTotals,
      byEvent: topEvents,
      byCashier: topCashiers,
      taxCollected: {
        total: paidOrders.reduce((sum, order) => sum + toNumber(order.taxTotal), 0),
        byRate: [],
      },
      invoices: {
        authorized: invoiceSummary.authorized || 0,
        rejected: invoiceSummary.rejected || 0,
        pending: (invoiceSummary.pending || 0) + (invoiceSummary.processing || 0),
        errorRate: 0,
      },
      pendingTransfers,
      openShifts,
      cashierDifferences: {
        pending: cashierDifferences.length,
        totalAmount: diffTotal,
      },
      fraudFlags: {
        unresolved: fraudFlags.length,
        total: fraudFlags.length,
      },
    });
  } catch (error) {
    next(error);
  }
}

async function getSales(req, res, next) {
  try {
    const page = Math.max(Number(req.query.page || 1), 1);
    const limit = Math.min(Math.max(Number(req.query.limit || 20), 1), 100);
    const skip = (page - 1) * limit;
    const where = buildOrderWhere(req.query);

    const [total, data] = await Promise.all([
      prisma.order.count({ where }),
      prisma.order.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          party: true,
          invoice: true,
          feeDetails: true,
          tickets: { include: { ticketType: { include: { event: true } } } },
          shift: { include: { cashier: true, register: true } },
        },
      }),
    ]);

    res.status(200).json({ data, total, page, totalPages: Math.max(Math.ceil(total / limit), 1) });
  } catch (error) {
    next(error);
  }
}

async function getInvoices(req, res, next) {
  try {
    const page = Math.max(Number(req.query.page || 1), 1);
    const limit = Math.min(Math.max(Number(req.query.limit || 20), 1), 100);
    const skip = (page - 1) * limit;
    const where = {};

    if (req.query.status) where.status = req.query.status;
    if (req.query.from || req.query.to) {
      where.createdAt = {};
      if (req.query.from) where.createdAt.gte = new Date(req.query.from);
      if (req.query.to) where.createdAt.lte = new Date(req.query.to);
    }
    if (req.query.eventId) {
      where.order = {
        tickets: {
          some: {
            ticketType: {
              eventId: req.query.eventId,
            },
          },
        },
      };
    }

    if (req.query.search) {
      where.OR = [
        { buyerName: { contains: req.query.search, mode: "insensitive" } },
        { buyerId: { contains: req.query.search, mode: "insensitive" } },
        { accessKey: { contains: req.query.search, mode: "insensitive" } },
        { order: { orderNumber: { contains: req.query.search, mode: "insensitive" } } },
        { party: { email: { contains: req.query.search, mode: "insensitive" } } },
        { party: { displayName: { contains: req.query.search, mode: "insensitive" } } },
      ];
    }

    const [total, data] = await Promise.all([
      prisma.electronicInvoice.count({ where }),
      prisma.electronicInvoice.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          order: true,
          party: true,
        },
      }),
    ]);

    res.status(200).json({ data, total, page, totalPages: Math.max(Math.ceil(total / limit), 1) });
  } catch (error) {
    next(error);
  }
}

async function retryInvoice(req, res, next) {
  const auditBase = getRequestMeta(req);

  try {
    const invoice = await prisma.electronicInvoice.findUnique({ where: { id: req.params.id } });
    if (!invoice) {
      throw new AppError("ORD_002");
    }

    sriService.processInvoice(invoice.orderId).catch(() => null);

    await logAudit({
      ...auditBase,
      action: "INVOICE_RETRY",
      outcome: "SUCCESS",
      entityType: "ElectronicInvoice",
      entityId: invoice.id,
      metadata: { orderId: invoice.orderId },
    });

    res.status(202).json({ success: true, message: "Reintento de factura encolado.", invoiceId: invoice.id });
  } catch (error) {
    await logAudit({
      ...auditBase,
      action: "INVOICE_RETRY",
      outcome: "FAILURE",
      entityType: "ElectronicInvoice",
      entityId: req.params.id,
      errorCode: error.errorCode || null,
      errorDetail: error.message,
    });
    next(error);
  }
}

async function downloadRide(req, res, next) {
  try {
    const invoice = await prisma.electronicInvoice.findUnique({ where: { id: req.params.id } });
    if (!invoice || !invoice.pdfUrl) {
      throw new AppError("Factura PDF no disponible", 404);
    }

    const filePath = path.resolve(process.cwd(), invoice.pdfUrl.replace(/^\//, ""));
    if (!fs.existsSync(filePath)) {
      throw new AppError("Factura PDF no encontrada", 404);
    }

    res.sendFile(filePath);
  } catch (error) {
    next(error);
  }
}

async function downloadXml(req, res, next) {
  try {
    const invoice = await prisma.electronicInvoice.findUnique({ where: { id: req.params.id } });
    if (!invoice || !invoice.xmlUrl) {
      throw new AppError("XML no disponible", 404);
    }

    const filePath = path.resolve(process.cwd(), invoice.xmlUrl.replace(/^\//, ""));
    if (!fs.existsSync(filePath)) {
      throw new AppError("XML no encontrado", 404);
    }

    res.sendFile(filePath);
  } catch (error) {
    next(error);
  }
}

async function getCashShifts(req, res, next) {
  try {
    const data = await prisma.cashShift.findMany({
      include: {
        register: true,
        cashier: true,
        differences: true,
        orders: true,
        vaultTransfers: true,
      },
      orderBy: { openedAt: "desc" },
    });

    res.status(200).json({ data, total: data.length });
  } catch (error) {
    next(error);
  }
}

async function writeOffCashShift(req, res, next) {
  const auditBase = getRequestMeta(req);

  try {
    const difference = await prisma.cashierDifference.findFirst({
      where: { shiftId: req.params.id },
      include: { shift: true },
      orderBy: { createdAt: "desc" },
    });

    if (!difference) {
      throw new AppError("Diferencia de caja no encontrada", 404);
    }

    const account = await prisma.accountingAccount.findFirst({ where: { code: "5.4" } })
      || await prisma.accountingAccount.findFirst({ where: { name: { contains: "Diferencias de Caja" } } });

    if (!account) {
      throw new AppError("Cuenta contable 5.4 Diferencias de Caja no encontrada", 404);
    }

    const journalEntry = await prisma.journalEntry.create({
      data: {
        entryNumber: buildJournalEntryNumber(),
        entryDate: new Date(),
        description: `Castigo de diferencia de caja del turno ${req.params.id}`,
        createdById: req.party.id,
        lines: {
          create: [
            {
              accountId: account.id,
              debit: Math.abs(toNumber(difference.differenceAmount)),
              credit: 0,
              memo: req.body.note || "Write-off de diferencia de caja",
            },
          ],
        },
      },
      include: { lines: true },
    });

    const updatedDifference = await prisma.cashierDifference.update({
      where: { id: difference.id },
      data: {
        notes: [difference.notes, `WRITTEN_OFF:${new Date().toISOString()}:${req.body.note || ""}`].filter(Boolean).join(" | "),
      },
    });

    await logAudit({
      ...auditBase,
      action: "SETTINGS_CHANGED",
      outcome: "SUCCESS",
      entityType: "CashierDifference",
      entityId: updatedDifference.id,
      metadata: { shiftId: req.params.id, journalEntryId: journalEntry.id },
    });

    res.status(200).json({ success: true, data: { difference: updatedDifference, journalEntry } });
  } catch (error) {
    next(error);
  }
}

async function getExpenses(req, res, next) {
  try {
    const data = await prisma.expense.findMany({
      include: { account: true, journalEntry: true, createdBy: true },
      orderBy: { expenseDate: "desc" },
    });

    res.status(200).json({ data, total: data.length });
  } catch (error) {
    next(error);
  }
}

async function createExpense(req, res, next) {
  const auditBase = getRequestMeta(req);

  try {
    const created = await prisma.expense.create({
      data: {
        expenseNumber: buildExpenseNumber(),
        description: req.body.description,
        amount: Number(req.body.amount || 0),
        expenseDate: req.body.expenseDate ? new Date(req.body.expenseDate) : new Date(),
        status: req.body.status || "DRAFT",
        accountId: req.body.accountId,
        createdById: req.party.id,
      },
      include: { account: true },
    });

    await logAudit({
      ...auditBase,
      action: "SETTINGS_CHANGED",
      outcome: "SUCCESS",
      entityType: "Expense",
      entityId: created.id,
      dataAfter: created,
    });

    res.status(201).json({ success: true, data: created });
  } catch (error) {
    next(error);
  }
}

async function updateExpense(req, res, next) {
  const auditBase = getRequestMeta(req);

  try {
    const before = await prisma.expense.findUnique({ where: { id: req.params.id } });
    if (!before) {
      throw new AppError("Gasto no encontrado", 404);
    }

    const updated = await prisma.expense.update({
      where: { id: req.params.id },
      data: {
        ...(req.body.description !== undefined ? { description: req.body.description } : {}),
        ...(req.body.amount !== undefined ? { amount: Number(req.body.amount) } : {}),
        ...(req.body.expenseDate ? { expenseDate: new Date(req.body.expenseDate) } : {}),
        ...(req.body.status ? { status: req.body.status } : {}),
        ...(req.body.accountId ? { accountId: req.body.accountId } : {}),
      },
      include: { account: true },
    });

    await logAudit({
      ...auditBase,
      action: "SETTINGS_CHANGED",
      outcome: "SUCCESS",
      entityType: "Expense",
      entityId: updated.id,
      dataBefore: before,
      dataAfter: updated,
    });

    res.status(200).json({ success: true, data: updated });
  } catch (error) {
    next(error);
  }
}

async function getAccounts(req, res, next) {
  try {
    const data = await prisma.accountingAccount.findMany({
      include: { parent: true, children: true },
      orderBy: { code: "asc" },
    });

    res.status(200).json({ data, total: data.length });
  } catch (error) {
    next(error);
  }
}

async function createAccount(req, res, next) {
  const auditBase = getRequestMeta(req);

  try {
    const created = await prisma.accountingAccount.create({
      data: {
        code: req.body.code,
        name: req.body.name,
        accountType: req.body.accountType,
        parentId: req.body.parentId || null,
        isActive: req.body.isActive !== undefined ? Boolean(req.body.isActive) : true,
      },
      include: { parent: true },
    });

    await logAudit({
      ...auditBase,
      action: "SETTINGS_CHANGED",
      outcome: "SUCCESS",
      entityType: "AccountingAccount",
      entityId: created.id,
      dataAfter: created,
    });

    res.status(201).json({ success: true, data: created });
  } catch (error) {
    next(error);
  }
}

async function updateAccount(req, res, next) {
  const auditBase = getRequestMeta(req);

  try {
    const before = await prisma.accountingAccount.findUnique({ where: { id: req.params.id } });
    if (!before) {
      throw new AppError("Cuenta contable no encontrada", 404);
    }

    const updated = await prisma.accountingAccount.update({
      where: { id: req.params.id },
      data: {
        ...(req.body.code !== undefined ? { code: req.body.code } : {}),
        ...(req.body.name !== undefined ? { name: req.body.name } : {}),
        ...(req.body.accountType !== undefined ? { accountType: req.body.accountType } : {}),
        ...(req.body.parentId !== undefined ? { parentId: req.body.parentId || null } : {}),
        ...(req.body.isActive !== undefined ? { isActive: Boolean(req.body.isActive) } : {}),
      },
      include: { parent: true },
    });

    await logAudit({
      ...auditBase,
      action: "SETTINGS_CHANGED",
      outcome: "SUCCESS",
      entityType: "AccountingAccount",
      entityId: updated.id,
      dataBefore: before,
      dataAfter: updated,
    });

    res.status(200).json({ success: true, data: updated });
  } catch (error) {
    next(error);
  }
}

async function getJournal(req, res, next) {
  try {
    const where = {};
    if (req.query.from || req.query.to) {
      where.entryDate = {};
      if (req.query.from) where.entryDate.gte = new Date(req.query.from);
      if (req.query.to) where.entryDate.lte = new Date(req.query.to);
    }
    if (req.query.accountId) {
      where.lines = { some: { accountId: req.query.accountId } };
    }

    const data = await prisma.journalEntry.findMany({
      where,
      include: {
        createdBy: true,
        lines: { include: { account: true } },
      },
      orderBy: { entryDate: "desc" },
    });

    res.status(200).json({ data, total: data.length });
  } catch (error) {
    next(error);
  }
}

async function sendSalesReport(req, res, next) {
  try {
    const data = await prisma.order.findMany({
      where: buildOrderWhere(req.query),
      include: {
        tickets: { include: { ticketType: { include: { event: true } } } },
      },
      orderBy: { createdAt: "desc" },
    });

    if (req.query.format === "csv") {
      const csv = makeCsv(
        ["orderNumber", "status", "channel", "paymentMethod", "total", "createdAt"],
        data.map((order) => [order.orderNumber, order.status, order.channel, order.paymentMethod, order.total, order.createdAt]),
      );
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      return res.send(csv);
    }

    if (req.query.format === "pdf") {
      const pdf = buildSimplePdfBuffer([
        "Reporte de Ventas",
        ...data.slice(0, 40).map((order) => `${order.orderNumber} | ${order.paymentMethod} | $${toNumber(order.total).toFixed(2)}`),
      ]);
      res.setHeader("Content-Type", "application/pdf");
      return res.send(pdf);
    }

    return res.status(200).json({ data, total: data.length });
  } catch (error) {
    return next(error);
  }
}

async function sendTaxReport(req, res, next) {
  try {
    const orders = await prisma.order.findMany({ where: buildOrderWhere(req.query), select: { orderNumber: true, taxTotal: true, total: true, createdAt: true } });
    const rows = orders.map((order) => [order.orderNumber, order.taxTotal, order.total, order.createdAt]);

    if (req.query.format === "csv") {
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      return res.send(makeCsv(["orderNumber", "taxTotal", "total", "createdAt"], rows));
    }

    if (req.query.format === "pdf") {
      res.setHeader("Content-Type", "application/pdf");
      return res.send(buildSimplePdfBuffer(["Reporte de Impuestos", ...rows.slice(0, 40).map((row) => `${row[0]} | tax $${toNumber(row[1]).toFixed(2)}`)]));
    }

    return res.status(200).json({ data: orders, total: orders.length });
  } catch (error) {
    return next(error);
  }
}

async function sendCashierReport(req, res, next) {
  try {
    const shifts = await prisma.cashShift.findMany({ include: { cashier: true, register: true, orders: true, differences: true } });
    const rows = shifts.map((shift) => [shift.id, shift.cashier.displayName, shift.register.name, shift.status, shift.actualClosingAmount || "", shift.expectedClosingAmount || ""]);

    if (req.query.format === "csv") {
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      return res.send(makeCsv(["shiftId", "cashier", "register", "status", "actualClosingAmount", "expectedClosingAmount"], rows));
    }

    if (req.query.format === "pdf") {
      res.setHeader("Content-Type", "application/pdf");
      return res.send(buildSimplePdfBuffer(["Reporte de Cajeros", ...rows.slice(0, 40).map((row) => `${row[1]} | ${row[2]} | ${row[3]}`)]));
    }

    return res.status(200).json({ data: shifts, total: shifts.length });
  } catch (error) {
    return next(error);
  }
}

async function sendAttendeesReport(req, res, next) {
  try {
    const tickets = await prisma.ticket.findMany({
      where: { ticketType: { eventId: req.params.eventId } },
      include: {
        order: true,
        ticketType: { include: { event: true } },
      },
      orderBy: { createdAt: "asc" },
    });

    const rows = tickets.map((ticket) => [
      ticket.holderName || ticket.order.buyerName,
      ticket.order.buyerEmail,
      ticket.order.buyerPhone || "",
      ticket.order.buyerIdNumber || "",
      ticket.ticketType.name,
      ticket.status,
    ]);

    if (req.query.format === "pdf") {
      res.setHeader("Content-Type", "application/pdf");
      return res.send(buildSimplePdfBuffer(["Reporte de Asistentes", ...rows.slice(0, 40).map((row) => `${row[0]} | ${row[4]} | ${row[5]}`)]));
    }

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    return res.send(makeCsv(["name", "email", "phone", "idNumber", "ticketType", "status"], rows));
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getAccountingDashboard,
  getSales,
  getInvoices,
  retryInvoice,
  downloadRide,
  downloadXml,
  getCashShifts,
  writeOffCashShift,
  getExpenses,
  createExpense,
  updateExpense,
  getAccounts,
  createAccount,
  updateAccount,
  getJournal,
  sendSalesReport,
  sendTaxReport,
  sendCashierReport,
  sendAttendeesReport,
};

