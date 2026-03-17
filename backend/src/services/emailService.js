const fs = require("fs");
const path = require("path");

const prisma = require("../config/prisma");
const { getTransporter } = require("../config/nodemailer");
const { logger } = require("../utils/systemLogger");

const BRANDING_CACHE_TTL_MS = 5 * 60 * 1000;
let brandingCache = null;
let brandingCacheExpiresAt = 0;

function toDateLabel(value) {
  if (!value) {
    return "Por confirmar";
  }

  return new Intl.DateTimeFormat("es-EC", {
    dateStyle: "full",
    timeZone: "America/Guayaquil",
  }).format(new Date(value));
}

function resolveVenueLabel(event = {}) {
  return event.venue?.name || event.venueText || event.venue || "Lugar por confirmar";
}

async function getBranding(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && brandingCache && brandingCacheExpiresAt > now) {
    return brandingCache;
  }

  try {
    const settings = await prisma.systemSetting.findMany({
      where: {
        OR: [
          { key: "company_name" },
          { key: "company_email" },
          { key: "company_logo_url" },
          { key: "primary_color" },
        ],
      },
    });

    const map = Object.fromEntries(settings.map((setting) => [setting.key, setting.value]));
    brandingCache = {
      companyName: map.company_name || "TicketSystem",
      companyEmail: map.company_email || process.env.EMAIL_FROM || "info@tudominio.com",
      companyLogoUrl: map.company_logo_url || null,
      primaryColor: map.primary_color || "#6B3FA0",
    };
    brandingCacheExpiresAt = now + BRANDING_CACHE_TTL_MS;
  } catch (error) {
    logger.warn("email", "getBranding", "No se pudieron cargar SystemSettings para branding", {
      context: { message: error.message },
    });
    brandingCache = {
      companyName: "TicketSystem",
      companyEmail: process.env.EMAIL_FROM || "info@tudominio.com",
      companyLogoUrl: null,
      primaryColor: "#6B3FA0",
    };
    brandingCacheExpiresAt = now + BRANDING_CACHE_TTL_MS;
  }

  return brandingCache;
}

function buildBaseTemplate({ branding, preheader, title, intro, bodyHtml, footerNote }) {
  const logoBlock = branding.companyLogoUrl
    ? `<img src="${branding.companyLogoUrl}" alt="${branding.companyName}" style="max-width:180px;display:block;margin-bottom:16px;" />`
    : `<div style="font-size:28px;font-weight:800;letter-spacing:0.12em;">${branding.companyName.toUpperCase()}</div>`;

  return `
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${preheader || title}</div>
    <div style="margin:0;padding:24px;background:#F3F4F6;font-family:Inter,Arial,sans-serif;color:#111827;">
      <div style="max-width:720px;margin:0 auto;background:#FFFFFF;border-radius:20px;overflow:hidden;border:1px solid #E5E7EB;">
        <div style="background:${branding.primaryColor};color:#FFFFFF;padding:28px 32px;">
          ${logoBlock}
          <div style="font-family:Montserrat,Arial,sans-serif;font-size:28px;font-weight:800;line-height:1.1;margin-top:8px;">${title}</div>
          <div style="margin-top:10px;color:#F3E8FF;font-size:15px;line-height:1.5;">${intro}</div>
        </div>
        <div style="padding:32px;line-height:1.6;font-size:15px;color:#374151;">
          ${bodyHtml}
        </div>
        <div style="padding:20px 32px;background:#111827;color:#E5E7EB;font-size:13px;line-height:1.6;">
          <div>${branding.companyName}</div>
          <div>${branding.companyEmail}</div>
          <div style="margin-top:8px;">${footerNote || "Este mensaje fue generado automáticamente por el sistema."}</div>
        </div>
      </div>
    </div>
  `;
}

function buildTicketBlocks(order, tickets = []) {
  return tickets
    .map((ticket) => {
      const ticketTypeName = ticket.ticketType?.name || "Entrada";
      const holderName = ticket.holderName || order.buyerName || "Titular por asignar";
      const qrImage = ticket.qrImageBase64 || "";

      return `
        <div style="border:1px solid #E5E7EB;border-radius:16px;padding:20px;margin-bottom:16px;">
          <div style="font-weight:700;font-size:16px;color:#111827;">${ticketTypeName}</div>
          <div style="margin-top:6px;">Titular: ${holderName}</div>
          <div style="margin-top:6px;color:#6B7280;">Código: ${ticket.qrCode}</div>
          ${qrImage ? `<img src="${qrImage}" alt="QR ${ticket.qrCode}" style="display:block;width:180px;height:180px;margin-top:16px;" />` : ""}
        </div>
      `;
    })
    .join("");
}

function buildEventSummary(event = {}, order = {}) {
  return `
    <div style="margin:0 0 20px;padding:18px;border:1px solid #E5E7EB;border-radius:16px;background:#F9FAFB;">
      <div style="font-weight:700;font-size:18px;color:#111827;">${event.name || "Evento"}</div>
      <div style="margin-top:8px;">Fecha: ${toDateLabel(event.date)}</div>
      <div>Hora: ${event.time || "Por confirmar"}</div>
      <div>Lugar: ${resolveVenueLabel(event)}</div>
      <div>Orden: ${order.orderNumber || "Sin número"}</div>
    </div>
  `;
}

async function deliverEmail({ to, subject, html, attachments = [] }) {
  if (!to) {
    return { skipped: true, reason: "Recipient email not available" };
  }

  if (!process.env.EMAIL_HOST || !process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
    logger.warn("email", "deliverEmail", "SMTP no configurado; email omitido", {
      context: { to, subject },
    });
    return { skipped: true, reason: "SMTP not configured" };
  }

  const transporter = getTransporter();
  await transporter.sendMail({
    from: process.env.EMAIL_FROM,
    to,
    subject,
    html,
    attachments,
  });

  return { sent: true };
}

function buildRideAttachment(rideUrl) {
  if (!rideUrl) {
    return null;
  }

  if (rideUrl.startsWith("http://") || rideUrl.startsWith("https://")) {
    return null;
  }

  const localPath = path.isAbsolute(rideUrl)
    ? rideUrl
    : path.resolve(process.cwd(), rideUrl.replace(/^\//, ""));

  if (!fs.existsSync(localPath)) {
    return null;
  }

  return {
    filename: path.basename(localPath),
    path: localPath,
  };
}

async function sendTicketConfirmation(order, tickets, event, party, rideUrl = null) {
  const branding = await getBranding();
  const bodyHtml = `
    ${buildEventSummary(event, order)}
    <p>Tu compra fue confirmada correctamente. Presenta este QR impreso o en pantalla en el acceso al evento.</p>
    ${buildTicketBlocks(order, tickets)}
  `;

  const html = buildBaseTemplate({
    branding,
    preheader: `Tus entradas para ${event.name} ya están disponibles.`,
    title: `Tus entradas para ${event.name}`,
    intro: `Orden ${order.orderNumber}. Hemos confirmado tu pago y tus boletos ya están listos.`,
    bodyHtml,
    footerNote: "Si no realizaste esta compra, contáctanos de inmediato.",
  });

  const rideAttachment = buildRideAttachment(rideUrl);
  return deliverEmail({
    to: party?.email || order.buyerEmail,
    subject: `Tus entradas para ${event.name} - Orden ${order.orderNumber}`,
    html,
    attachments: rideAttachment ? [rideAttachment] : [],
  });
}

async function sendTransferPending(order, event, bankDetails, party) {
  const branding = await getBranding();
  const bodyHtml = `
    ${buildEventSummary(event, order)}
    <p>Recibimos tu solicitud de pago por transferencia. Nuestro equipo validará el comprobante en un máximo de 2 horas hábiles.</p>
    <div style="padding:18px;border:1px solid #E5E7EB;border-radius:16px;background:#F9FAFB;">
      <div><strong>Banco:</strong> ${bankDetails?.bankName || "Por confirmar"}</div>
      <div><strong>Cuenta:</strong> ${bankDetails?.accountNumber || "Por confirmar"}</div>
      <div><strong>Tipo:</strong> ${bankDetails?.accountType || "Por confirmar"}</div>
      <div><strong>RUC:</strong> ${bankDetails?.ruc || bankDetails?.companyRuc || "Por confirmar"}</div>
      <div><strong>Referencia:</strong> ${bankDetails?.reference || order.orderNumber}</div>
    </div>
  `;

  const html = buildBaseTemplate({
    branding,
    preheader: `Tu transferencia para ${event.name} está en revisión.`,
    title: `Transferencia recibida para ${event.name}`,
    intro: `Orden ${order.orderNumber}. Te notificaremos apenas el pago sea validado.`,
    bodyHtml,
  });

  return deliverEmail({
    to: party?.email || order.buyerEmail,
    subject: `Transferencia en revisión - Orden ${order.orderNumber}`,
    html,
  });
}

async function sendTransferApproved(order, tickets, event, party) {
  const branding = await getBranding();
  const bodyHtml = `
    ${buildEventSummary(event, order)}
    <p>Tu transferencia fue aprobada y tus entradas ya están disponibles.</p>
    ${buildTicketBlocks(order, tickets)}
  `;

  const html = buildBaseTemplate({
    branding,
    preheader: `Tu transferencia para ${event.name} fue aprobada.`,
    title: `Transferencia aprobada`,
    intro: `Orden ${order.orderNumber}. Ya puedes usar tus boletos.`,
    bodyHtml,
  });

  return deliverEmail({
    to: party?.email || order.buyerEmail,
    subject: `Transferencia aprobada - ${event.name}`,
    html,
  });
}

async function sendTransferRejected(order, event, reason, party) {
  const branding = await getBranding();
  const bodyHtml = `
    ${buildEventSummary(event, order)}
    <p>No pudimos validar tu transferencia.</p>
    <div style="padding:16px;border-radius:16px;background:#FEF2F2;border:1px solid #FECACA;color:#991B1B;">
      <strong>Motivo:</strong> ${reason || "No especificado"}
    </div>
    <p style="margin-top:16px;">Puedes contactar a soporte o intentar nuevamente con un comprobante válido.</p>
  `;

  const html = buildBaseTemplate({
    branding,
    preheader: `No se pudo validar tu transferencia para ${event.name}.`,
    title: `Transferencia rechazada`,
    intro: `Orden ${order.orderNumber}. Revisa el motivo y contáctanos si necesitas ayuda.`,
    bodyHtml,
  });

  return deliverEmail({
    to: party?.email || order.buyerEmail,
    subject: `Transferencia rechazada - Orden ${order.orderNumber}`,
    html,
  });
}

async function sendPasswordReset(party, tempPassword) {
  const branding = await getBranding();
  const html = buildBaseTemplate({
    branding,
    preheader: "Tu nueva contraseña temporal está lista.",
    title: "Restablecimiento de contraseña",
    intro: `Hola ${party?.displayName || ""}, aquí tienes una contraseña temporal para recuperar el acceso.`,
    bodyHtml: `
      <p>Contraseña temporal:</p>
      <div style="display:inline-block;padding:14px 18px;border-radius:12px;background:#111827;color:#FFFFFF;font-size:18px;font-weight:700;letter-spacing:0.08em;">${tempPassword}</div>
      <p style="margin-top:18px;">Por seguridad, cámbiala inmediatamente después de iniciar sesión.</p>
    `,
  });

  return deliverEmail({
    to: party?.email,
    subject: "Restablecimiento de contraseña",
    html,
  });
}

async function sendPresaleAlert(party, event) {
  const branding = await getBranding();
  const html = buildBaseTemplate({
    branding,
    preheader: `Preventa disponible para ${event.name}.`,
    title: "Alerta de preventa",
    intro: `Ya puedes acceder a la preventa de ${event.name}.`,
    bodyHtml: `${buildEventSummary(event, {})}<p>Ingresa al portal para reservar tus entradas antes de que se agoten.</p>`,
  });

  return deliverEmail({
    to: party?.email,
    subject: `Preventa disponible - ${event.name}`,
    html,
  });
}

async function sendVoidNotification(order, approver, party) {
  const branding = await getBranding();
  const html = buildBaseTemplate({
    branding,
    preheader: `La orden ${order.orderNumber} fue anulada.`,
    title: "Anulación de orden",
    intro: `La orden ${order.orderNumber} fue anulada por ${approver?.displayName || "un administrador"}.`,
    bodyHtml: `
      <p>Si tienes dudas sobre este proceso, responde a este correo o contacta a soporte.</p>
      <div style="padding:18px;border:1px solid #E5E7EB;border-radius:16px;background:#F9FAFB;">
        <div><strong>Orden:</strong> ${order.orderNumber}</div>
        <div><strong>Total:</strong> $${Number(order.total || 0).toFixed(2)}</div>
      </div>
    `,
  });

  return deliverEmail({
    to: party?.email || order.buyerEmail,
    subject: `Orden anulada - ${order.orderNumber}`,
    html,
  });
}

async function sendCriticalAlert(errorCode, details) {
  const branding = await getBranding();
  const html = buildBaseTemplate({
    branding,
    preheader: `Alerta crítica ${errorCode}`,
    title: `Alerta crítica ${errorCode}`,
    intro: "Se registró un incidente crítico que requiere revisión inmediata.",
    bodyHtml: `
      <div style="padding:18px;border:1px solid #FCA5A5;border-radius:16px;background:#FEF2F2;color:#991B1B;">
        <div><strong>Código:</strong> ${errorCode}</div>
        <div style="margin-top:8px;"><strong>Detalle:</strong></div>
        <pre style="white-space:pre-wrap;margin:8px 0 0;font-family:Consolas,monospace;">${typeof details === "string" ? details : JSON.stringify(details || {}, null, 2)}</pre>
      </div>
    `,
  });

  return deliverEmail({
    to: process.env.EMAIL_ADMIN || "admin@tudominio.com",
    subject: `Alerta crítica ${errorCode}`,
    html,
  });
}

async function sendTicketEmail(order, tickets, event) {
  return sendTicketConfirmation(order, tickets, event, { email: order.buyerEmail });
}

module.exports = {
  getBranding,
  sendTicketConfirmation,
  sendTransferPending,
  sendTransferApproved,
  sendTransferRejected,
  sendPasswordReset,
  sendPresaleAlert,
  sendVoidNotification,
  sendCriticalAlert,
  sendTicketEmail,
};
