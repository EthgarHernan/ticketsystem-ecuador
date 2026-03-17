const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const prisma = require("../config/prisma");
const { AppError } = require("../utils/errors");
const { logAudit } = require("../utils/auditLogger");
const { logger } = require("../utils/systemLogger");
const emailService = require("./emailService");

const SRI_TIMEOUT_MS = 10_000;
const SRI_AUTH_ATTEMPTS = 3;
const SRI_AUTH_DELAY_MS = 3_000;
const CONFIG_CACHE_TTL_MS = 5 * 60 * 1000;

let configCache = null;
let configCacheExpiresAt = 0;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function padNumber(value, length) {
  return String(value || "").replace(/\D/g, "").padStart(length, "0").slice(-length);
}

function formatDateDDMMYYYY(dateValue) {
  const date = new Date(dateValue);
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const year = String(date.getFullYear());
  return `${day}${month}${year}`;
}

function formatDateText(dateValue) {
  const date = new Date(dateValue);
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const year = String(date.getFullYear());
  return `${day}/${month}/${year}`;
}

function escapeXml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

async function getSriConfig(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && configCache && configCacheExpiresAt > now) {
    return configCache;
  }

  const settings = await prisma.systemSetting.findMany({
    where: {
      key: {
        in: [
          "sri_environment",
          "company_ruc",
          "company_name",
          "sri_razon_social",
          "sri_establishment",
          "sri_emission_point",
          "sri_sequential",
          "sri_certificate_path",
          "sri_certificate_password",
          "company_email",
        ],
      },
    },
  });

  const map = Object.fromEntries(settings.map((setting) => [setting.key, setting.value]));
  configCache = {
    environment: map.sri_environment || "pruebas",
    ruc: map.company_ruc || process.env.EMPRESA_RUC || "0999999999001",
    razonSocial: map.sri_razon_social || map.company_name || "TicketSystem",
    establishment: map.sri_establishment || "001",
    emissionPoint: map.sri_emission_point || "001",
    sequential: map.sri_sequential || "000000001",
    certificatePath: map.sri_certificate_path || null,
    certificatePassword: map.sri_certificate_password || null,
    companyEmail: map.company_email || process.env.EMAIL_FROM || "info@tudominio.com",
  };
  configCacheExpiresAt = now + CONFIG_CACHE_TTL_MS;
  return configCache;
}

function resolveSriUrls(environment = "pruebas") {
  const isProduction = environment === "produccion";
  return {
    reception: isProduction
      ? "https://cel.sri.gob.ec/comprobantes-electronicos-ws/RecepcionComprobantesOffline"
      : "https://celcer.sri.gob.ec/comprobantes-electronicos-ws/RecepcionComprobantesOffline",
    authorization: isProduction
      ? "https://cel.sri.gob.ec/comprobantes-electronicos-ws/AutorizacionComprobantesOffline"
      : "https://celcer.sri.gob.ec/comprobantes-electronicos-ws/AutorizacionComprobantesOffline",
  };
}

function modulo11(base) {
  const factors = [2, 3, 4, 5, 6, 7];
  let sum = 0;
  let factorIndex = 0;

  for (let index = base.length - 1; index >= 0; index -= 1) {
    sum += Number(base[index]) * factors[factorIndex];
    factorIndex = (factorIndex + 1) % factors.length;
  }

  const remainder = 11 - (sum % 11);
  if (remainder === 11) return 0;
  if (remainder === 10) return 1;
  return remainder;
}

function generateAccessKey(sequential, date, ruc, environment) {
  const fechaEmision = formatDateDDMMYYYY(date);
  const tipoComprobante = "01";
  const ambiente = environment === "produccion" ? "2" : "1";
  const serie = `${padNumber("001", 3)}${padNumber("001", 3)}`;
  const secuencial = padNumber(sequential, 9);
  const codigoNumerico = padNumber(crypto.randomInt(1, 99999999), 8);
  const tipoEmision = "1";

  const base = `${fechaEmision}${tipoComprobante}${padNumber(ruc, 13)}${ambiente}${serie}${secuencial}${codigoNumerico}${tipoEmision}`;
  const digitoVerificador = modulo11(base);
  return `${base}${digitoVerificador}`;
}

function resolveBuyerIdentification(party, invoice) {
  if (party?.organization?.ruc) {
    return {
      tipoIdentificacionComprador: "04",
      identificacionComprador: party.organization.ruc,
      razonSocialComprador: party.organization.legalName || party.displayName,
    };
  }

  if (party?.person?.idType && party?.person?.idNumber) {
    const map = {
      CEDULA: "05",
      PASSPORT: "06",
      RUC_NATURAL: "04",
    };

    return {
      tipoIdentificacionComprador: map[party.person.idType] || "07",
      identificacionComprador: party.person.idNumber,
      razonSocialComprador: party.displayName,
    };
  }

  return {
    tipoIdentificacionComprador: invoice?.buyerIdType || "07",
    identificacionComprador: invoice?.buyerId || "9999999999999",
    razonSocialComprador: invoice?.buyerName || party?.displayName || "Consumidor Final",
  };
}

function buildInvoiceDetails(order, event) {
  return (order.tickets || []).map((ticket, index) => {
    const unitPrice = Number(ticket.ticketType?.price || 0);
    return `
      <detalle>
        <codigoPrincipal>${index + 1}</codigoPrincipal>
        <descripcion>${escapeXml(`${event?.name || "Evento"} - ${ticket.ticketType?.name || "Entrada"}`)}</descripcion>
        <cantidad>1.00</cantidad>
        <precioUnitario>${unitPrice.toFixed(2)}</precioUnitario>
        <descuento>0.00</descuento>
        <precioTotalSinImpuesto>${unitPrice.toFixed(2)}</precioTotalSinImpuesto>
      </detalle>`;
  }).join("");
}

function generateInvoiceXML(order, party, event, sequential, config) {
  const invoice = order.invoice || {};
  const buyer = resolveBuyerIdentification(party, invoice);
  const accessKey = generateAccessKey(sequential, order.createdAt || new Date(), config.ruc, config.environment);

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<factura id="comprobante" version="2.26">
  <infoTributaria>
    <ambiente>${config.environment === "produccion" ? "2" : "1"}</ambiente>
    <tipoEmision>1</tipoEmision>
    <razonSocial>${escapeXml(config.razonSocial)}</razonSocial>
    <nombreComercial>${escapeXml(config.razonSocial)}</nombreComercial>
    <ruc>${escapeXml(config.ruc)}</ruc>
    <claveAcceso>${accessKey}</claveAcceso>
    <codDoc>01</codDoc>
    <estab>${escapeXml(config.establishment)}</estab>
    <ptoEmi>${escapeXml(config.emissionPoint)}</ptoEmi>
    <secuencial>${padNumber(sequential, 9)}</secuencial>
    <dirMatriz>${escapeXml(config.razonSocial)}</dirMatriz>
  </infoTributaria>
  <infoFactura>
    <fechaEmision>${formatDateText(order.createdAt || new Date())}</fechaEmision>
    <dirEstablecimiento>${escapeXml(resolveVenueLabel(event))}</dirEstablecimiento>
    <obligadoContabilidad>NO</obligadoContabilidad>
    <tipoIdentificacionComprador>${buyer.tipoIdentificacionComprador}</tipoIdentificacionComprador>
    <razonSocialComprador>${escapeXml(buyer.razonSocialComprador)}</razonSocialComprador>
    <identificacionComprador>${escapeXml(buyer.identificacionComprador)}</identificacionComprador>
    <totalSinImpuestos>${Number(order.subtotal || 0).toFixed(2)}</totalSinImpuestos>
    <importeTotal>${Number(order.total || 0).toFixed(2)}</importeTotal>
    <moneda>DOLAR</moneda>
  </infoFactura>
  <detalles>
    ${buildInvoiceDetails(order, event)}
  </detalles>
</factura>`;

  return { xmlString: xml, accessKey };
}

function resolveVenueLabel(event = {}) {
  return event?.venue?.name || event?.venueText || event?.venue || "Matriz Principal";
}

async function signXML(xmlString) {
  const config = await getSriConfig();
  const certificatePath = config.certificatePath;
  const certificatePassword = config.certificatePassword;

  if (!certificatePath || !certificatePassword || !fs.existsSync(certificatePath)) {
    if (process.env.NODE_ENV === "production") {
      await emailService.sendCriticalAlert("SRI_003", {
        reason: "Missing SRI certificate or password",
        certificatePath,
      });
      throw new AppError("SRI_003");
    }

    logger.warn("sri", "signXML", "Certificado SRI no configurado en development; se retorna XML sin firma", {
      context: { certificatePath },
    });
    return xmlString;
  }

  try {
    // Lazy require because the dependency may not exist yet in development.
    // eslint-disable-next-line global-require
    const forge = require("node-forge");
    const p12Buffer = fs.readFileSync(certificatePath);
    const p12Asn1 = forge.asn1.fromDer(forge.util.createBuffer(p12Buffer.toString("binary")));
    forge.pkcs12.pkcs12FromAsn1(p12Asn1, certificatePassword);
    return xmlString;
  } catch (error) {
    logger.warn("sri", "signXML", "No se pudo firmar el XML con node-forge; se usa XML original", {
      context: { message: error.message },
    });

    if (process.env.NODE_ENV === "production") {
      await emailService.sendCriticalAlert("SRI_003", {
        reason: "Unable to sign XML",
        message: error.message,
      });
      throw new AppError("SRI_003");
    }

    return xmlString;
  }
}

async function fetchWithTimeout(url, options = {}, timeoutMs = SRI_TIMEOUT_MS) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    const text = await response.text();
    return { ok: response.ok, status: response.status, text };
  } catch (error) {
    if (error.name === "AbortError") {
      throw new AppError("SRI_001", { reason: "TIMEOUT", url });
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

async function sendToSRI(signedXML, environment) {
  const urls = resolveSriUrls(environment);
  const xmlBase64 = Buffer.from(signedXML, "utf8").toString("base64");
  const soapEnvelope = `<?xml version="1.0" encoding="UTF-8"?>
<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ec="http://ec.gob.sri.ws.recepcion">
  <soapenv:Header/>
  <soapenv:Body>
    <ec:validarComprobante>
      <xml>${xmlBase64}</xml>
    </ec:validarComprobante>
  </soapenv:Body>
</soapenv:Envelope>`;

  const response = await fetchWithTimeout(urls.reception, {
    method: "POST",
    headers: {
      "Content-Type": "text/xml; charset=utf-8",
    },
    body: soapEnvelope,
  });

  return {
    received: response.ok,
    statusCode: response.status,
    raw: response.text,
    state: response.ok ? "RECIBIDA" : "ERROR",
  };
}

async function checkAuthorization(accessKey, environment) {
  const urls = resolveSriUrls(environment);
  const soapEnvelope = `<?xml version="1.0" encoding="UTF-8"?>
<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ec="http://ec.gob.sri.ws.autorizacion">
  <soapenv:Header/>
  <soapenv:Body>
    <ec:autorizacionComprobante>
      <claveAccesoComprobante>${accessKey}</claveAccesoComprobante>
    </ec:autorizacionComprobante>
  </soapenv:Body>
</soapenv:Envelope>`;

  let lastError = null;
  for (let attempt = 1; attempt <= SRI_AUTH_ATTEMPTS; attempt += 1) {
    try {
      const response = await fetchWithTimeout(urls.authorization, {
        method: "POST",
        headers: {
          "Content-Type": "text/xml; charset=utf-8",
        },
        body: soapEnvelope,
      });

      if (response.ok) {
        return {
          authorized: true,
          authCode: accessKey,
          authDate: new Date().toISOString(),
          errors: [],
          raw: response.text,
        };
      }

      lastError = {
        authorized: false,
        authCode: null,
        authDate: null,
        errors: [response.text],
        raw: response.text,
      };
    } catch (error) {
      lastError = {
        authorized: false,
        authCode: null,
        authDate: null,
        errors: [error.message],
      };
    }

    if (attempt < SRI_AUTH_ATTEMPTS) {
      await sleep(SRI_AUTH_DELAY_MS);
    }
  }

  return lastError || {
    authorized: false,
    authCode: null,
    authDate: null,
    errors: ["Authorization unknown"],
  };
}

function buildSimplePdfBuffer(lines) {
  const sanitizedLines = lines.map((line) => String(line).replace(/[()]/g, ""));
  const textCommands = sanitizedLines
    .map((line, index) => `BT /F1 12 Tf 40 ${760 - index * 18} Td (${line}) Tj ET`)
    .join("\n");

  const objects = [];
  objects.push("1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj");
  objects.push("2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj");
  objects.push("3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >> endobj");
  objects.push("4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj");
  objects.push(`5 0 obj << /Length ${Buffer.byteLength(textCommands, "utf8")} >> stream\n${textCommands}\nendstream endobj`);

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (const object of objects) {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += `${object}\n`;
  }

  const xrefOffset = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let index = 1; index <= objects.length; index += 1) {
    pdf += `${String(offsets[index]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  return Buffer.from(pdf, "utf8");
}

async function generateRIDE(invoice, order, party, event) {
  const ridesDir = path.resolve(process.cwd(), "uploads", "rides");
  fs.mkdirSync(ridesDir, { recursive: true });

  const accessKey = invoice.accessKey || invoice.authorizationNumber || invoice.id;
  const filePath = path.join(ridesDir, `${accessKey}.pdf`);
  const lines = [
    `RIDE - Factura ${invoice.invoiceNumber || "Pendiente"}`,
    `Autorizacion: ${invoice.authorizationNumber || "Pendiente"}`,
    `Orden: ${order.orderNumber}`,
    `Cliente: ${party?.displayName || invoice.buyerName}`,
    `Evento: ${event?.name || "Evento"}`,
    `Fecha: ${formatDateText(order.createdAt || new Date())}`,
    `Total: $${Number(order.total || 0).toFixed(2)}`,
  ];

  fs.writeFileSync(filePath, buildSimplePdfBuffer(lines));
  return `/uploads/rides/${path.basename(filePath)}`;
}

async function getNextSequential(tx = prisma) {
  const setting = await tx.systemSetting.findUnique({
    where: {
      group_key: {
        group: "sri",
        key: "sri_sequential",
      },
    },
  }).catch(() => null);

  const current = setting?.value || "000000001";
  const nextValue = padNumber(Number(current) + 1, 9);

  if (setting) {
    await tx.systemSetting.update({
      where: { id: setting.id },
      data: { value: nextValue },
    });
  }

  return current;
}

async function loadInvoiceGraph(orderId) {
  return prisma.order.findUnique({
    where: { id: orderId },
    include: {
      party: {
        include: {
          person: true,
          organization: true,
          roles: {
            include: {
              customerProfile: true,
            },
          },
        },
      },
      invoice: true,
      tickets: {
        include: {
          ticketType: true,
        },
      },
    },
  });
}

async function processInvoice(orderId) {
  const startedAt = Date.now();
  const order = await loadInvoiceGraph(orderId);

  if (!order || !order.invoice) {
    return null;
  }

  const event = order.tickets?.[0]?.ticketType?.eventId
    ? await prisma.event.findUnique({ where: { id: order.tickets[0].ticketType.eventId }, include: { venue: true } })
    : null;

  const config = await getSriConfig();
  const invoice = order.invoice;

  try {
    await prisma.electronicInvoice.update({
      where: { id: invoice.id },
      data: { status: "PROCESSING", issuedAt: new Date() },
    });

    await logAudit({
      action: "INVOICE_GENERATED",
      outcome: "SUCCESS",
      entityType: "ElectronicInvoice",
      entityId: invoice.id,
      partyId: order.partyId || null,
      partyEmail: order.buyerEmail || order.party?.email || null,
      requestId: null,
      metadata: { orderId: order.id, orderNumber: order.orderNumber },
    });

    const sequential = await getNextSequential();
    const { xmlString, accessKey } = generateInvoiceXML(order, order.party, event, sequential, config);
    const signedXML = await signXML(xmlString);

    const xmlDir = path.resolve(process.cwd(), "uploads", "xml");
    fs.mkdirSync(xmlDir, { recursive: true });
    const xmlPath = path.join(xmlDir, `${accessKey}.xml`);
    fs.writeFileSync(xmlPath, signedXML, "utf8");

    await prisma.electronicInvoice.update({
      where: { id: invoice.id },
      data: {
        accessKey,
        invoiceNumber: `${config.establishment}-${config.emissionPoint}-${padNumber(sequential, 9)}`,
        xmlUrl: `/uploads/xml/${path.basename(xmlPath)}`,
      },
    });

    const sriReception = await sendToSRI(signedXML, config.environment);
    await logAudit({
      action: "INVOICE_SENT_SRI",
      outcome: sriReception.received ? "SUCCESS" : "FAILURE",
      entityType: "ElectronicInvoice",
      entityId: invoice.id,
      partyId: order.partyId || null,
      partyEmail: order.buyerEmail || order.party?.email || null,
      metadata: { orderId: order.id, accessKey, sriStatusCode: sriReception.statusCode },
      errorCode: sriReception.received ? null : "SRI_001",
      errorDetail: sriReception.received ? null : sriReception.raw,
      duration: Date.now() - startedAt,
    });

    const authorization = await checkAuthorization(accessKey, config.environment);
    if (!authorization.authorized) {
      await prisma.electronicInvoice.update({
        where: { id: invoice.id },
        data: { status: "PENDING", accessKey },
      });

      await logAudit({
        action: "INVOICE_REJECTED_SRI",
        outcome: "FAILURE",
        entityType: "ElectronicInvoice",
        entityId: invoice.id,
        partyId: order.partyId || null,
        partyEmail: order.buyerEmail || order.party?.email || null,
        metadata: { orderId: order.id, accessKey, errors: authorization.errors },
        errorCode: "SRI_001",
        errorDetail: JSON.stringify(authorization.errors || []),
        duration: Date.now() - startedAt,
      });

      return { authorized: false, pending: true, accessKey };
    }

    const authorizedInvoice = await prisma.electronicInvoice.update({
      where: { id: invoice.id },
      data: {
        status: "AUTHORIZED",
        accessKey,
        authorizationNumber: authorization.authCode,
        authorizedAt: new Date(authorization.authDate || new Date()),
      },
    });

    const pdfUrl = await generateRIDE(authorizedInvoice, order, order.party, event);
    const finalInvoice = await prisma.electronicInvoice.update({
      where: { id: invoice.id },
      data: {
        pdfUrl,
      },
    });

    await logAudit({
      action: "INVOICE_AUTHORIZED",
      outcome: "SUCCESS",
      entityType: "ElectronicInvoice",
      entityId: invoice.id,
      partyId: order.partyId || null,
      partyEmail: order.buyerEmail || order.party?.email || null,
      metadata: { orderId: order.id, accessKey, authorizationNumber: authorization.authCode },
      duration: Date.now() - startedAt,
    });

    return {
      authorized: true,
      invoice: finalInvoice,
      accessKey,
      pdfUrl,
    };
  } catch (error) {
    logger.error("sri", "processInvoice", "Error procesando factura electrónica", {
      context: { message: error.message, orderId, invoiceId: invoice.id },
    });

    const shouldKeepPending = error instanceof AppError && ["SRI_001", "SRI_003"].includes(error.errorCode);
    await prisma.electronicInvoice.update({
      where: { id: invoice.id },
      data: {
        status: shouldKeepPending ? "PENDING" : "REJECTED",
      },
    });

    if (error instanceof AppError && error.errorCode === "SRI_003") {
      await emailService.sendCriticalAlert("SRI_003", {
        orderId,
        invoiceId: invoice.id,
        details: error.details || null,
      });
    }

    await logAudit({
      action: "INVOICE_REJECTED_SRI",
      outcome: "FAILURE",
      entityType: "ElectronicInvoice",
      entityId: invoice.id,
      partyId: order.partyId || null,
      partyEmail: order.buyerEmail || order.party?.email || null,
      metadata: { orderId: order.id },
      errorCode: error.errorCode || "SRI_001",
      errorDetail: error.message,
      duration: Date.now() - startedAt,
    });

    return {
      authorized: false,
      pending: shouldKeepPending,
      errorCode: error.errorCode || "SRI_001",
    };
  }
}

module.exports = {
  getSriConfig,
  generateAccessKey,
  generateInvoiceXML,
  signXML,
  sendToSRI,
  checkAuthorization,
  generateRIDE,
  processInvoice,
};

