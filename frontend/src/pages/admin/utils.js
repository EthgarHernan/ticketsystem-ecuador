export function formatCurrency(value) {
  return new Intl.NumberFormat("es-EC", { style: "currency", currency: "USD" }).format(Number(value || 0));
}

export function formatDateTime(value) {
  if (!value) return "-";
  try {
    return new Intl.DateTimeFormat("es-EC", { dateStyle: "short", timeStyle: "short" }).format(new Date(value));
  } catch (_error) {
    return value;
  }
}

export function formatDate(value) {
  if (!value) return "-";
  try {
    return new Intl.DateTimeFormat("es-EC", { dateStyle: "short" }).format(new Date(value));
  } catch (_error) {
    return value;
  }
}

export const orderStatusMap = {
  PAID: { label: "Pagada", className: "bg-emerald-100 text-emerald-700" },
  PENDING: { label: "Pendiente", className: "bg-amber-100 text-amber-800" },
  AWAITING_TRANSFER: { label: "Esperando transferencia", className: "bg-sky-100 text-sky-700" },
  CANCELLED: { label: "Cancelada", className: "bg-slate-100 text-slate-700" },
  REFUNDED: { label: "Reembolsada", className: "bg-orange-100 text-orange-700" },
};

export const invoiceStatusMap = {
  AUTHORIZED: { label: "Autorizada", className: "bg-emerald-100 text-emerald-700" },
  PENDING: { label: "Pendiente", className: "bg-slate-100 text-slate-700" },
  PROCESSING: { label: "Pendiente", className: "bg-slate-100 text-slate-700" },
  REJECTED: { label: "Rechazada", className: "bg-red-100 text-red-700" },
};

export const roleBadgeMap = {
  SUPER_ADMIN: "bg-fuchsia-100 text-fuchsia-700",
  ADMIN: "bg-sky-100 text-sky-700",
  CASHIER: "bg-emerald-100 text-emerald-700",
  ACCOUNTING: "bg-amber-100 text-amber-800",
  BOX_OFFICE_MGR: "bg-orange-100 text-orange-700",
  VALIDATOR: "bg-slate-100 text-slate-700",
};

export const severityMap = {
  CRITICAL: "bg-red-100 text-red-700",
  ERROR: "bg-orange-100 text-orange-700",
  WARNING: "bg-amber-100 text-amber-800",
  INFO: "bg-sky-100 text-sky-700",
};

export const auditActionLabels = {
  AUTH_LOGIN: "Inicio de sesión",
  AUTH_LOGIN_FAILED: "Login fallido",
  AUTH_LOGOUT: "Cierre de sesión",
  AUTH_REGISTER: "Registro",
  AUTH_PASSWORD_CHANGE: "Cambio de contraseña",
  AUTH_PASSWORD_RESET: "Reset de contraseña",
  ORDER_INITIATED: "Checkout iniciado",
  ORDER_CREATED: "Orden creada",
  ORDER_PAYMENT_ATTEMPTED: "Intento de pago",
  ORDER_PAYMENT_SUCCESS: "Pago exitoso",
  ORDER_PAYMENT_FAILED: "Pago fallido",
  ORDER_CANCELLED: "Orden cancelada",
  ORDER_VOID_REQUESTED: "Anulación solicitada",
  ORDER_VOID_APPROVED: "Anulación aprobada",
  TRANSFER_SUBMITTED: "Transferencia enviada",
  TRANSFER_VOUCHER_UPLOADED: "Comprobante subido",
  TRANSFER_AI_ANALYSIS_DONE: "Análisis IA completado",
  TRANSFER_AUTO_APPROVED: "Aprobación automática IA",
  TRANSFER_MANUAL_REVIEW: "Revisión manual",
  TRANSFER_APPROVED: "Transferencia aprobada",
  TRANSFER_REJECTED: "Transferencia rechazada",
  SHIFT_OPENED: "Turno abierto",
  SHIFT_CLOSED: "Turno cerrado",
  SHIFT_APPROVED: "Cierre aprobado",
  SHIFT_DISPUTED: "Cierre en disputa",
  CASH_SALE_CREATED: "Venta en caja",
  VAULT_TRANSFER_IN: "Entrega a caja",
  VAULT_TRANSFER_OUT: "Recepción en bóveda",
  TICKET_GENERATED: "Ticket generado",
  TICKET_SCANNED_VALID: "Ticket validado",
  TICKET_SCANNED_INVALID: "Ticket inválido",
  TICKET_SCANNED_DUPLICATE: "Ticket duplicado",
  INVOICE_GENERATED: "Factura generada",
  INVOICE_SENT_SRI: "Factura enviada al SRI",
  INVOICE_AUTHORIZED: "Factura autorizada",
  INVOICE_REJECTED_SRI: "Factura rechazada",
  INVOICE_RETRY: "Reintento de factura",
  EVENT_CREATED: "Evento creado",
  EVENT_PUBLISHED: "Evento publicado",
  EVENT_CANCELLED: "Evento cancelado",
  PARTY_CREATED: "Usuario creado",
  PARTY_UPDATED: "Usuario actualizado",
  PARTY_DELETED: "Datos anonimizados",
  PARTY_DELETION_REQUESTED: "Solicitud de borrado",
  ROLE_ASSIGNED: "Rol asignado",
  SETTINGS_CHANGED: "Configuración cambiada",
  TAX_RATE_CHANGED: "Tasa cambiada",
  FRAUD_FLAG_CREATED: "Flag de fraude creado",
  FRAUD_FLAG_RESOLVED: "Flag de fraude resuelto",
};

export function getAuditActionLabel(action) {
  return auditActionLabels[action] || action || "Acción";
}
