const { logger } = require("../utils/systemLogger");
const emailService = require("./emailService");

let twilioClient = null;

function getTwilioClient() {
  if (twilioClient) {
    return twilioClient;
  }

  if (!process.env.TWILIO_ACCOUNT_SID || !process.env.TWILIO_AUTH_TOKEN) {
    return null;
  }

  // Lazy require to avoid forcing the dependency path in development when unused.
  // eslint-disable-next-line global-require
  const twilio = require("twilio");
  twilioClient = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
  return twilioClient;
}

function getPreference(party) {
  const customerRole = (party?.roles || []).find((role) => role.customerProfile);
  return customerRole?.customerProfile?.notificationPreference || "EMAIL_ONLY";
}

function getWhatsappNumber(party) {
  const customerRole = (party?.roles || []).find((role) => role.customerProfile);
  return customerRole?.customerProfile?.whatsappNumber || party?.phone || null;
}

function getSmsNumber(party) {
  const customerRole = (party?.roles || []).find((role) => role.customerProfile);
  return customerRole?.customerProfile?.smsNumber || party?.phone || null;
}

function buildMessage(templateName, data = {}) {
  switch (templateName) {
    case "ticketConfirmation":
      return `✅ ${data.eventName || "Evento"} - Tus ${data.ticketCount || 0} entradas están confirmadas. Orden: ${data.orderNumber || "N/A"}. Revisa tu email para los boletos.`;
    case "transferPending":
      return `⏳ Recibimos tu comprobante para ${data.eventName || "tu evento"}. Lo validaremos en máx 2 horas hábiles. Orden: ${data.orderNumber || "N/A"}`;
    case "transferApproved":
      return `✅ Transferencia aprobada. Tus entradas para ${data.eventName || "tu evento"} están listas. Revisa tu email. Orden: ${data.orderNumber || "N/A"}`;
    case "transferRejected":
      return `❌ No pudimos validar tu transferencia para ${data.eventName || "tu evento"}. Contacta soporte. Orden: ${data.orderNumber || "N/A"}`;
    default:
      return data.message || "Notificación del sistema";
  }
}

async function sendWhatsapp(to, body) {
  const client = getTwilioClient();
  if (!client || !process.env.TWILIO_WHATSAPP_FROM) {
    logger.info("notification", "sendWhatsapp", "Twilio WhatsApp no configurado; envío omitido", {
      context: { to, body },
    });
    return { skipped: true, reason: "WHATSAPP_NOT_CONFIGURED" };
  }

  if (!to) {
    return { skipped: true, reason: "WHATSAPP_DESTINATION_MISSING" };
  }

  const toNumber = to.startsWith("whatsapp:") ? to : `whatsapp:${to}`;
  await client.messages.create({
    from: process.env.TWILIO_WHATSAPP_FROM,
    to: toNumber,
    body,
  });

  return { sent: true, channel: "WHATSAPP" };
}

async function sendSms(to, body) {
  const client = getTwilioClient();
  if (!client || !process.env.TWILIO_SMS_FROM) {
    logger.info("notification", "sendSms", "Twilio SMS no configurado; envío omitido", {
      context: { to, body },
    });
    return { skipped: true, reason: "SMS_NOT_CONFIGURED" };
  }

  if (!to) {
    return { skipped: true, reason: "SMS_DESTINATION_MISSING" };
  }

  const compactBody = body.length > 160 ? `${body.slice(0, 157)}...` : body;
  await client.messages.create({
    from: process.env.TWILIO_SMS_FROM,
    to,
    body: compactBody,
  });

  return { sent: true, channel: "SMS" };
}

async function sendEmail(templateName, data = {}) {
  switch (templateName) {
    case "ticketConfirmation":
      return emailService.sendTicketConfirmation(data.order, data.tickets, data.event, data.party, data.rideUrl);
    case "transferPending":
      return emailService.sendTransferPending(data.order, data.event, data.bankDetails, data.party);
    case "transferApproved":
      return emailService.sendTransferApproved(data.order, data.tickets, data.event, data.party);
    case "transferRejected":
      return emailService.sendTransferRejected(data.order, data.event, data.reason, data.party);
    case "passwordReset":
      return emailService.sendPasswordReset(data.party, data.tempPassword);
    case "presaleAlert":
      return emailService.sendPresaleAlert(data.party, data.event);
    case "voidNotification":
      return emailService.sendVoidNotification(data.order, data.approver, data.party);
    case "criticalAlert":
      return emailService.sendCriticalAlert(data.errorCode, data.details);
    default:
      logger.warn("notification", "sendEmail", "Template de email no reconocido", {
        context: { templateName },
      });
      return { skipped: true, reason: "UNKNOWN_EMAIL_TEMPLATE" };
  }
}

async function notify(party, templateName, data = {}) {
  const preference = getPreference(party);
  const mergedData = { ...data, party };
  const message = buildMessage(templateName, {
    ...data,
    eventName: data.event?.name || data.eventName,
    orderNumber: data.order?.orderNumber || data.orderNumber,
    ticketCount: data.tickets?.length || data.ticketCount,
  });

  const results = [];

  if (preference === "EMAIL_ONLY") {
    results.push(await sendEmail(templateName, mergedData));
  } else if (preference === "EMAIL_AND_WHATSAPP") {
    results.push(await sendEmail(templateName, mergedData));
    results.push(await sendWhatsapp(getWhatsappNumber(party), message));
  } else if (preference === "EMAIL_AND_SMS") {
    results.push(await sendEmail(templateName, mergedData));
    results.push(await sendSms(getSmsNumber(party), message));
  } else if (preference === "WHATSAPP_ONLY") {
    results.push(await sendWhatsapp(getWhatsappNumber(party), message));
  } else if (preference === "SMS_ONLY") {
    results.push(await sendSms(getSmsNumber(party), message));
  } else {
    results.push(await sendEmail(templateName, mergedData));
  }

  return {
    preference,
    results,
  };
}

module.exports = {
  notify,
  buildMessage,
  getPreference,
  sendWhatsapp,
  sendSms,
};
