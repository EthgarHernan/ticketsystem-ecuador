require("dotenv").config();

const bcrypt = require("bcrypt");
const {
  PrismaClient,
  PartyType,
  PartyStatus,
  PersonIdType,
  FeeCalculationType,
  FeeScope,
  AccountingAccountType,
  SettingValueType,
  ErrorSeverity,
} = require("@prisma/client");

const prisma = new PrismaClient();

const roleDefinitions = [
  { code: "SUPER_ADMIN", name: "Super Administrador", isSystem: true },
  { code: "ADMIN", name: "Administrador", isSystem: true },
  { code: "ACCOUNTING", name: "Contabilidad", isSystem: true },
  { code: "BOX_OFFICE_MGR", name: "Jefe de Cajas / Boveda", isSystem: true },
  { code: "CASHIER", name: "Cajero", isSystem: true },
  { code: "VALIDATOR", name: "Validador de Entradas", isSystem: true },
  { code: "CUSTOMER", name: "Cliente", isSystem: true },
];

const permissions = [
  { code: "events.view", name: "Ver eventos", module: "Eventos" },
  { code: "events.create", name: "Crear eventos", module: "Eventos" },
  { code: "events.edit", name: "Editar eventos", module: "Eventos" },
  { code: "events.publish", name: "Publicar eventos", module: "Eventos" },
  { code: "events.delete", name: "Eliminar eventos", module: "Eventos" },
  { code: "events.featured", name: "Gestionar destacados", module: "Eventos" },
  { code: "orders.view", name: "Ver ordenes", module: "Ordenes" },
  { code: "orders.cancel", name: "Cancelar ordenes", module: "Ordenes" },
  { code: "orders.refund", name: "Reembolsar ordenes", module: "Ordenes" },
  { code: "orders.export", name: "Exportar ordenes", module: "Ordenes" },
  { code: "cashier.operate", name: "Operar caja", module: "Caja" },
  { code: "cashier.open_shift", name: "Abrir turno", module: "Caja" },
  { code: "cashier.close_shift", name: "Cerrar turno", module: "Caja" },
  { code: "cashier.void_sale", name: "Anular venta", module: "Caja" },
  { code: "cashier.view_own", name: "Ver caja propia", module: "Caja" },
  { code: "cashier.view_all", name: "Ver todas las cajas", module: "Caja" },
  { code: "vault.manage", name: "Gestionar boveda", module: "Boveda" },
  { code: "vault.approve_close", name: "Aprobar cierre", module: "Boveda" },
  { code: "vault.deliver_funds", name: "Entregar fondos", module: "Boveda" },
  { code: "vault.view_report", name: "Ver reportes de boveda", module: "Boveda" },
  { code: "accounting.view", name: "Ver contabilidad", module: "Contabilidad" },
  { code: "accounting.full", name: "Control total contable", module: "Contabilidad" },
  { code: "accounting.export", name: "Exportar contabilidad", module: "Contabilidad" },
  { code: "accounting.manage_accounts", name: "Gestionar cuentas", module: "Contabilidad" },
  { code: "accounting.manage_expenses", name: "Gestionar gastos", module: "Contabilidad" },
  { code: "invoices.view", name: "Ver facturas", module: "Facturacion" },
  { code: "invoices.download", name: "Descargar facturas", module: "Facturacion" },
  { code: "invoices.retry", name: "Reintentar facturas", module: "Facturacion" },
  { code: "invoices.manage", name: "Gestionar facturas", module: "Facturacion" },
  { code: "reports.view", name: "Ver reportes", module: "Reportes" },
  { code: "reports.export", name: "Exportar reportes", module: "Reportes" },
  { code: "reports.kpi", name: "Ver KPIs", module: "Reportes" },
  { code: "users.view", name: "Ver usuarios", module: "Usuarios" },
  { code: "users.create", name: "Crear usuarios", module: "Usuarios" },
  { code: "users.edit", name: "Editar usuarios", module: "Usuarios" },
  { code: "users.delete", name: "Eliminar usuarios", module: "Usuarios" },
  { code: "users.reset_password", name: "Resetear password", module: "Usuarios" },
  { code: "roles.view", name: "Ver roles", module: "Roles" },
  { code: "roles.manage", name: "Gestionar roles", module: "Roles" },
  { code: "settings.view", name: "Ver configuracion", module: "Config" },
  { code: "settings.edit", name: "Editar configuracion", module: "Config" },
  { code: "settings.sri", name: "Configurar SRI", module: "Config" },
  { code: "settings.taxes", name: "Configurar impuestos", module: "Config" },
  { code: "settings.fees", name: "Configurar cargos", module: "Config" },
  { code: "audit.view", name: "Ver auditoria", module: "Auditoria" },
  { code: "audit.full", name: "Ver logs tecnicos", module: "Auditoria" },
  { code: "transfers.view", name: "Ver transferencias", module: "Transferencias" },
  { code: "transfers.approve", name: "Aprobar transferencias", module: "Transferencias" },
  { code: "transfers.reject", name: "Rechazar transferencias", module: "Transferencias" },
  { code: "fraud.view", name: "Ver alertas de fraude", module: "Fraude" },
  { code: "fraud.manage", name: "Gestionar alertas de fraude", module: "Fraude" },
];

const rolePermissionMap = {
  SUPER_ADMIN: permissions.map((permission) => permission.code),
  ADMIN: [
    "events.view",
    "events.create",
    "events.edit",
    "events.publish",
    "events.delete",
    "events.featured",
    "orders.view",
    "orders.cancel",
    "reports.view",
    "reports.export",
    "reports.kpi",
    "users.view",
    "users.create",
    "users.edit",
    "settings.view",
    "audit.view",
    "transfers.view",
    "transfers.approve",
    "transfers.reject",
    "fraud.view",
    "fraud.manage",
  ],
  ACCOUNTING: [
    "accounting.view",
    "accounting.full",
    "accounting.export",
    "accounting.manage_accounts",
    "accounting.manage_expenses",
    "invoices.view",
    "invoices.download",
    "invoices.retry",
    "invoices.manage",
    "reports.view",
    "reports.export",
    "reports.kpi",
    "orders.view",
    "cashier.view_all",
    "audit.view",
    "transfers.view",
    "fraud.view",
  ],
  BOX_OFFICE_MGR: [
    "vault.manage",
    "vault.approve_close",
    "vault.deliver_funds",
    "vault.view_report",
    "cashier.view_all",
    "cashier.close_shift",
    "reports.view",
    "reports.export",
    "transfers.view",
    "transfers.approve",
    "transfers.reject",
    "fraud.view",
  ],
  CASHIER: [
    "cashier.operate",
    "cashier.open_shift",
    "cashier.close_shift",
    "cashier.view_own",
    "events.view",
  ],
  VALIDATOR: [],
  CUSTOMER: [],
};

const errorCatalogEntries = [
  { code: "AUTH_001", module: "AUTH", httpStatus: 401, technicalMessage: "Invalid credentials", userMessage: "Email o contrasena incorrectos.", userAction: "Verifica tus datos e intenta de nuevo.", isRetryable: true },
  { code: "AUTH_002", module: "AUTH", httpStatus: 401, technicalMessage: "Account locked due to failed attempts", userMessage: "Tu cuenta esta bloqueada temporalmente.", userAction: "Espera 30 minutos o contacta soporte.", isRetryable: false },
  { code: "AUTH_003", module: "AUTH", httpStatus: 403, technicalMessage: "Account inactive or deleted", userMessage: "Tu cuenta no esta activa.", userAction: "Contacta a soporte para mas informacion.", isRetryable: false },
  { code: "AUTH_004", module: "AUTH", httpStatus: 401, technicalMessage: "Token expired or invalid", userMessage: "Tu sesion ha expirado.", userAction: "Inicia sesion nuevamente.", isRetryable: true },
  { code: "AUTH_005", module: "AUTH", httpStatus: 403, severity: ErrorSeverity.ERROR, technicalMessage: "Insufficient permissions for this action", userMessage: "No tienes permisos para realizar esta accion.", userAction: "Contacta al administrador si crees que es un error.", showCodeToUser: true, isRetryable: false },
  { code: "ORD_001", module: "ORDER", httpStatus: 409, technicalMessage: "Insufficient stock for ticket type", userMessage: "Lo sentimos, no hay suficientes entradas disponibles.", userAction: "Reduce la cantidad o elige otra localidad.", isRetryable: true },
  { code: "ORD_002", module: "ORDER", httpStatus: 404, technicalMessage: "Event not found or not published", userMessage: "El evento no esta disponible.", userAction: "Vuelve al inicio y busca otros eventos.", isRetryable: false },
  { code: "ORD_003", module: "ORDER", httpStatus: 422, technicalMessage: "Ticket sale period not active", userMessage: "La venta de entradas para esta localidad no esta activa.", userAction: "Consulta las fechas de venta en la pagina del evento.", isRetryable: false },
  { code: "ORD_004", module: "ORDER", httpStatus: 400, technicalMessage: "Quantity exceeds maximum per order", userMessage: "Superaste el limite de entradas por compra.", userAction: "Reduce la cantidad e intenta de nuevo.", isRetryable: true },
  { code: "PAY_001", module: "PAYMENT", httpStatus: 402, technicalMessage: "Card declined by issuer", userMessage: "Tu tarjeta fue rechazada por el banco.", userAction: "Contacta a tu banco o usa otro metodo de pago.", isRetryable: true },
  { code: "PAY_002", module: "PAYMENT", httpStatus: 402, technicalMessage: "Insufficient funds", userMessage: "Fondos insuficientes en tu tarjeta.", userAction: "Verifica tu saldo o usa otra tarjeta.", isRetryable: true },
  { code: "PAY_003", module: "PAYMENT", httpStatus: 402, technicalMessage: "Card expired", userMessage: "Tu tarjeta esta vencida.", userAction: "Usa una tarjeta vigente.", isRetryable: true },
  { code: "PAY_004", module: "PAYMENT", httpStatus: 500, technicalMessage: "Stripe API connection error", userMessage: "Error temporal en el procesador de pagos.", userAction: "Intenta en unos minutos. Si persiste, usa transferencia bancaria.", isRetryable: true },
  { code: "PAY_005", module: "PAYMENT", httpStatus: 400, technicalMessage: "Stripe webhook signature verification failed", userMessage: "Error interno de validacion de pago.", userAction: "Contacta a soporte con tu numero de orden.", isRetryable: false, severity: ErrorSeverity.CRITICAL },
  { code: "SRI_001", module: "SRI", httpStatus: 503, technicalMessage: "SRI web service unavailable", userMessage: "El sistema tributario (SRI) no esta disponible en este momento.", userAction: "Tu compra fue registrada. La factura llegara a tu correo en breve.", isRetryable: true },
  { code: "SRI_002", module: "SRI", httpStatus: 422, technicalMessage: "SRI rejected invoice: invalid RUC", userMessage: "El RUC ingresado no es valido segun el SRI.", userAction: "Verifica el RUC e intenta de nuevo.", isRetryable: true },
  { code: "SRI_003", module: "SRI", httpStatus: 500, technicalMessage: "Digital certificate not configured", userMessage: "Error en la generacion de factura electronica.", userAction: "Contacta a soporte. Tu compra esta registrada.", isRetryable: false, severity: ErrorSeverity.CRITICAL },
  { code: "CAJ_001", module: "CASHIER", httpStatus: 409, technicalMessage: "Cashier already has open shift", userMessage: "Ya tienes un turno abierto en otra ventanilla.", userAction: "Cierra el turno anterior antes de abrir uno nuevo.", isRetryable: false },
  { code: "CAJ_002", module: "CASHIER", httpStatus: 409, technicalMessage: "Register already has open shift", userMessage: "Esta ventanilla ya tiene un turno activo.", userAction: "Contacta al jefe de cajas.", isRetryable: false },
  { code: "CAJ_003", module: "CASHIER", httpStatus: 403, technicalMessage: "Void requires supervisor approval", userMessage: "La anulacion requiere autorizacion del jefe de cajas.", userAction: "Solicita la aprobacion a tu supervisor.", isRetryable: false },
  { code: "SCN_001", module: "SCANNER", httpStatus: 404, technicalMessage: "QR code not found in database", userMessage: "Codigo QR no reconocido.", userAction: "Verifica que el boleto sea valido para este evento.", isRetryable: false },
  { code: "SCN_002", module: "SCANNER", httpStatus: 409, technicalMessage: "Ticket already scanned", userMessage: "Este boleto ya fue utilizado.", userAction: "Si crees que es un error, contacta al supervisor.", isRetryable: false },
  { code: "SCN_003", module: "SCANNER", httpStatus: 402, technicalMessage: "Ticket order not paid", userMessage: "Este boleto no tiene pago confirmado.", userAction: "El cliente debe completar el pago.", isRetryable: false },
  { code: "TRF_001", module: "TRANSFER", httpStatus: 409, severity: ErrorSeverity.ERROR, technicalMessage: "Transfer reference number already used", userMessage: "Este numero de comprobante ya fue registrado.", userAction: "Verifica el numero e intenta con otro comprobante.", showCodeToUser: true, isRetryable: true },
  { code: "TRF_002", module: "TRANSFER", httpStatus: 422, severity: ErrorSeverity.ERROR, technicalMessage: "Declared amount does not match order total", userMessage: "El monto del comprobante no coincide con el total de tu orden.", userAction: "Verifica el monto y sube el comprobante correcto.", showCodeToUser: true, isRetryable: true },
  { code: "TRF_003", module: "TRANSFER", httpStatus: 422, severity: ErrorSeverity.WARNING, technicalMessage: "Transfer date is before order creation date", userMessage: "La fecha del comprobante es anterior a tu orden.", userAction: "Asegurate de subir el comprobante de esta compra.", showCodeToUser: true, isRetryable: true },
  { code: "TRF_004", module: "TRANSFER", httpStatus: 422, severity: ErrorSeverity.WARNING, technicalMessage: "Voucher image unreadable by AI analysis", userMessage: "No pudimos leer tu comprobante correctamente.", userAction: "Sube una imagen mas clara, sin recortes y con buena iluminacion.", showCodeToUser: true, isRetryable: true },
  { code: "TRF_005", module: "TRANSFER", httpStatus: 422, severity: ErrorSeverity.ERROR, technicalMessage: "AI detected mismatch between image and declared data", userMessage: "Los datos del comprobante no coinciden con la imagen subida.", userAction: "Verifica que estas subiendo el comprobante correcto.", showCodeToUser: true, isRetryable: true },
  { code: "TRF_006", module: "TRANSFER", httpStatus: 422, severity: ErrorSeverity.ERROR, technicalMessage: "AI detected possible voucher manipulation", userMessage: "Tu comprobante sera revisado manualmente por nuestro equipo.", userAction: "Recibiras una respuesta en maximo 2 horas habiles.", showCodeToUser: false, isRetryable: false },
  { code: "PAY_006", module: "PAYMENT", httpStatus: 400, severity: ErrorSeverity.ERROR, technicalMessage: "Payment method not available for this channel", userMessage: "Este metodo de pago no esta disponible en este canal.", userAction: "Usa otro metodo de pago disponible.", showCodeToUser: true, isRetryable: false },
  { code: "PAY_007", module: "PAYMENT", httpStatus: 400, severity: ErrorSeverity.ERROR, technicalMessage: "Payment method not configured for this event", userMessage: "Este metodo de pago no esta habilitado para este evento.", userAction: "Elige otro metodo de pago.", showCodeToUser: true, isRetryable: false },
  { code: "FRD_001", module: "FRAUD", httpStatus: 403, severity: ErrorSeverity.CRITICAL, technicalMessage: "Party flagged for fraud - transfer blocked", userMessage: "Tu cuenta requiere verificacion adicional.", userAction: "Contacta a soporte para mas informacion.", showCodeToUser: false, isRetryable: false },
  { code: "SYSTEM_500", module: "SYSTEM", httpStatus: 500, severity: ErrorSeverity.CRITICAL, technicalMessage: "Unhandled application error", userMessage: "Ocurrio un error inesperado.", userAction: "Contacta a soporte con el codigo del error.", showCodeToUser: true, isRetryable: false },
];

const taxonomyBlueprints = [
  {
    name: "Tipo de Evento",
    slug: "category",
    description: "Categorias principales de eventos",
    isSystem: true,
    terms: [
      { name: "Conciertos", slug: "conciertos", icon: "🎵", sortOrder: 1 },
      { name: "Teatro", slug: "teatro", icon: "🎭", sortOrder: 2 },
      { name: "Seminarios", slug: "seminarios", icon: "📚", sortOrder: 3 },
      { name: "Ferias", slug: "ferias", icon: "🎪", sortOrder: 4 },
      { name: "Conferencia", slug: "conferencia", icon: "🎤", sortOrder: 5 },
      { name: "Capacitaciones", slug: "capacitaciones", icon: "📖", sortOrder: 6 },
      { name: "Deporte", slug: "deporte", icon: "⚽", sortOrder: 7 },
      { name: "Otros", slug: "otros", icon: "🎯", sortOrder: 8 },
    ],
  },
  {
    name: "Ciudad",
    slug: "city",
    description: "Ciudades disponibles para eventos y venues",
    isSystem: true,
    terms: [
      { name: "Quito", slug: "quito", sortOrder: 1 },
      { name: "Guayaquil", slug: "guayaquil", sortOrder: 2 },
      { name: "Cuenca", slug: "cuenca", sortOrder: 3 },
      { name: "Samborondon", slug: "samborondon", sortOrder: 4 },
      { name: "Ambato", slug: "ambato", sortOrder: 5 },
      { name: "Loja", slug: "loja", sortOrder: 6 },
    ],
  },
  {
    name: "Audiencia",
    slug: "audience",
    description: "Segmentacion sugerida de audiencia",
    isSystem: true,
    terms: [
      { name: "Todo Publico", slug: "todo-publico", icon: "🌟", sortOrder: 1 },
      { name: "Para Ninos", slug: "para-ninos", icon: "🧒", sortOrder: 2 },
      { name: "Para Adolescentes", slug: "para-adolescentes", icon: "👦", sortOrder: 3 },
      { name: "Para Adultos", slug: "para-adultos", icon: "👤", sortOrder: 4 },
      { name: "Familiar", slug: "familiar", icon: "👨‍👩‍👧", sortOrder: 5 },
      { name: "Solo Mayores +18", slug: "solo-mayores-18", icon: "🔞", sortOrder: 6 },
    ],
  },
  {
    name: "Tags",
    slug: "tag",
    description: "Etiquetas libres administrables",
    isSystem: true,
    terms: [],
  },
  {
    name: "Tipo de Venue",
    slug: "venue_type",
    description: "Clasificacion de recintos",
    isSystem: true,
    terms: [
      { name: "Teatro", slug: "teatro", sortOrder: 1 },
      { name: "Coliseo", slug: "coliseo", sortOrder: 2 },
      { name: "Estadio", slug: "estadio", sortOrder: 3 },
      { name: "Centro de Convenciones", slug: "centro-de-convenciones", sortOrder: 4 },
      { name: "Auditorio", slug: "auditorio", sortOrder: 5 },
      { name: "Al Aire Libre", slug: "al-aire-libre", sortOrder: 6 },
      { name: "Club/Bar", slug: "club-bar", sortOrder: 7 },
      { name: "Otro", slug: "otro", sortOrder: 8 },
    ],
  },
];

const venues = [
  { name: "Coliseo Ruminahui", slug: "coliseo-ruminahui", city: "Quito", province: "Pichincha", address: "Av. Amazonas y Atahualpa", capacity: 14000, venueTypeSlug: "coliseo" },
  { name: "Teatro Sucre", slug: "teatro-sucre", city: "Quito", province: "Pichincha", address: "Calle Guayaquil y Manabi", capacity: 800, venueTypeSlug: "teatro" },
  { name: "Teatro San Gabriel", slug: "teatro-san-gabriel", city: "Quito", province: "Pichincha", address: "Av. America y Rumipamba", capacity: 1200, venueTypeSlug: "teatro" },
  { name: "Coliseo Voltaire Paladines Polo", slug: "coliseo-voltaire-paladines-polo", city: "Guayaquil", province: "Guayas", address: "Av. de las Americas", capacity: 16000, venueTypeSlug: "coliseo" },
  { name: "Teatro Centro de Arte", slug: "teatro-centro-de-arte", city: "Guayaquil", province: "Guayas", address: "Km 4.5 Via a la Costa", capacity: 900, venueTypeSlug: "teatro" },
];

const taxRates = [
  { code: "IVA_15", name: "IVA Normal 15%", rate: 15, isDefault: true, isActive: true },
  { code: "IVA_08", name: "IVA Emergencia 8%", rate: 8, isDefault: false, isActive: false },
  { code: "IVA_12", name: "IVA Feriado 12%", rate: 12, isDefault: false, isActive: false },
  { code: "IVA_00", name: "Exento 0%", rate: 0, isDefault: false, isActive: true },
];

const feeTypes = [
  { code: "SERVICE_FEE", name: "Cargo de Servicio 10%", calculationType: FeeCalculationType.PERCENTAGE, value: 10, scope: FeeScope.ALL_PAYMENT_METHODS, isAbsorbed: false, isVisible: true },
  { code: "CARD_PROCESSING", name: "Procesamiento Tarjeta 5%", calculationType: FeeCalculationType.PERCENTAGE, value: 5, scope: FeeScope.CARD_ONLY, isAbsorbed: false, isVisible: true },
  { code: "PLATFORM_COMMISSION", name: "Comision Plataforma 2%", calculationType: FeeCalculationType.PERCENTAGE, value: 2, scope: FeeScope.ALL, isAbsorbed: true, isVisible: false },
];

const cashRegisters = [
  { code: "VENT-01", name: "Ventanilla 1", location: "Planta Baja" },
  { code: "VENT-02", name: "Ventanilla 2", location: "Planta Baja" },
  { code: "VIP-01", name: "Ventanilla VIP", location: "Piso 2" },
];

const accountingAccounts = [
  { code: "1", name: "ACTIVOS", accountType: AccountingAccountType.ASSET, parentCode: null },
  { code: "1.1", name: "Activo Corriente", accountType: AccountingAccountType.ASSET, parentCode: "1" },
  { code: "1.1.1", name: "Caja y Bancos", accountType: AccountingAccountType.ASSET, parentCode: "1.1" },
  { code: "1.1.2", name: "Caja Ventanillas", accountType: AccountingAccountType.ASSET, parentCode: "1.1" },
  { code: "1.1.3", name: "Stripe por Cobrar", accountType: AccountingAccountType.ASSET, parentCode: "1.1" },
  { code: "1.1.4", name: "Cuentas por Cobrar", accountType: AccountingAccountType.ASSET, parentCode: "1.1" },
  { code: "2", name: "PASIVOS", accountType: AccountingAccountType.LIABILITY, parentCode: null },
  { code: "2.1", name: "Pasivo Corriente", accountType: AccountingAccountType.LIABILITY, parentCode: "2" },
  { code: "2.1.1", name: "IVA por Pagar", accountType: AccountingAccountType.LIABILITY, parentCode: "2.1" },
  { code: "2.1.2", name: "Cuentas por Pagar", accountType: AccountingAccountType.LIABILITY, parentCode: "2.1" },
  { code: "4", name: "INGRESOS", accountType: AccountingAccountType.INCOME, parentCode: null },
  { code: "4.1", name: "Ventas Web", accountType: AccountingAccountType.INCOME, parentCode: "4" },
  { code: "4.2", name: "Ventas Ventanilla", accountType: AccountingAccountType.INCOME, parentCode: "4" },
  { code: "4.3", name: "Cargo por Servicio", accountType: AccountingAccountType.INCOME, parentCode: "4" },
  { code: "5", name: "GASTOS", accountType: AccountingAccountType.EXPENSE, parentCode: null },
  { code: "5.1", name: "Gastos Operacionales", accountType: AccountingAccountType.EXPENSE, parentCode: "5" },
  { code: "5.2", name: "Comisiones Stripe", accountType: AccountingAccountType.EXPENSE, parentCode: "5" },
  { code: "5.3", name: "Marketing", accountType: AccountingAccountType.EXPENSE, parentCode: "5" },
  { code: "5.4", name: "Diferencias de Caja", accountType: AccountingAccountType.EXPENSE, parentCode: "5" },
];

async function seedRoleDefinitions() {
  const records = [];
  for (const role of roleDefinitions) {
    const record = await prisma.roleDefinition.upsert({
      where: { code: role.code },
      update: { name: role.name, description: role.description || null, isSystem: role.isSystem },
      create: role,
    });
    records.push(record);
  }
  return records;
}

async function seedPermissions() {
  const records = [];
  for (const permission of permissions) {
    const record = await prisma.permission.upsert({
      where: { code: permission.code },
      update: { name: permission.name, module: permission.module },
      create: permission,
    });
    records.push(record);
  }
  return records;
}

async function seedRolePermissions() {
  const roleMap = new Map((await prisma.roleDefinition.findMany()).map((role) => [role.code, role]));
  const permissionMap = new Map((await prisma.permission.findMany()).map((permission) => [permission.code, permission]));

  let count = 0;
  for (const [roleCode, permissionCodes] of Object.entries(rolePermissionMap)) {
    const role = roleMap.get(roleCode);
    for (const permissionCode of permissionCodes) {
      const permission = permissionMap.get(permissionCode);
      if (!role || !permission) continue;
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId: permission.id } },
        update: {},
        create: { roleId: role.id, permissionId: permission.id },
      });
      count += 1;
    }
  }

  return count;
}

async function seedSuperAdmin() {
  const tempPassword = process.env.ADMIN_TEMP_PASSWORD || process.env.DEFAULT_ADMIN_PASSWORD || "CambiarAhora123!";
  const passwordHash = await bcrypt.hash(tempPassword, 12);
  const superAdminRole = await prisma.roleDefinition.findUnique({ where: { code: "SUPER_ADMIN" } });

  const party = await prisma.party.create({
    data: {
      partyType: PartyType.PERSON,
      displayName: "Administrador del Sistema",
      email: "admin@tudominio.com",
      status: PartyStatus.ACTIVE,
      notifyByEmail: true,
      auth: { create: { passwordHash, requiresPasswordChange: true } },
      person: { create: { firstName: "Administrador", lastName: "Sistema", idType: PersonIdType.CEDULA, idNumber: "0000000000" } },
      roles: {
        create: {
          roleDefinitionId: superAdminRole.id,
          isActive: true,
          employment: { create: { jobTitle: "Super Administrador", startDate: new Date(), assignedRegisters: [] } },
        },
      },
    },
    include: { auth: true, person: true, roles: { include: { employment: true } } },
  });

  return party;
}

async function seedTaxonomies() {
  const taxonomyRecords = [];
  for (const taxonomy of taxonomyBlueprints) {
    const createdTaxonomy = await prisma.taxonomy.create({
      data: {
        name: taxonomy.name,
        slug: taxonomy.slug,
        description: taxonomy.description,
        isSystem: taxonomy.isSystem,
      },
    });
    taxonomyRecords.push(createdTaxonomy);

    for (const term of taxonomy.terms) {
      await prisma.taxonomyTerm.create({
        data: {
          taxonomyId: createdTaxonomy.id,
          name: term.name,
          slug: term.slug,
          icon: term.icon || null,
          color: term.color || null,
          sortOrder: term.sortOrder || 0,
          isActive: true,
        },
      });
    }
  }
  return taxonomyRecords;
}

async function seedVenues() {
  const venueTypeTaxonomy = await prisma.taxonomy.findUnique({ where: { slug: "venue_type" } });
  const venueTypeTerms = await prisma.taxonomyTerm.findMany({ where: { taxonomyId: venueTypeTaxonomy.id } });
  const venueTypeMap = new Map(venueTypeTerms.map((term) => [term.slug, term]));

  const records = [];
  for (const venue of venues) {
    const record = await prisma.venue.create({
      data: {
        name: venue.name,
        slug: venue.slug,
        city: venue.city,
        province: venue.province,
        address: venue.address,
        capacity: venue.capacity,
        venueTypeTermId: venueTypeMap.get(venue.venueTypeSlug)?.id || null,
        isActive: true,
      },
    });
    records.push(record);
  }
  return records;
}

async function seedTaxRates(adminPartyId) {
  const records = [];
  for (const taxRate of taxRates) {
    const record = await prisma.taxRate.create({
      data: { ...taxRate, createdById: adminPartyId },
    });
    records.push(record);
  }
  return records;
}

async function seedFeeTypes() {
  const records = [];
  for (const feeType of feeTypes) {
    const record = await prisma.feeType.create({ data: feeType });
    records.push(record);
  }
  return records;
}

async function seedCashRegisters() {
  const records = [];
  for (const register of cashRegisters) {
    const record = await prisma.cashRegister.create({ data: register });
    records.push(record);
  }
  return records;
}

async function seedAccountingAccounts() {
  const created = new Map();
  for (const account of accountingAccounts) {
    const record = await prisma.accountingAccount.create({
      data: {
        code: account.code,
        name: account.name,
        accountType: account.accountType,
        parentId: account.parentCode ? created.get(account.parentCode)?.id || null : null,
        isActive: true,
      },
    });
    created.set(account.code, record);
  }
  return [...created.values()];
}

async function seedSystemSettings(defaultTaxRateId, adminPartyId) {
  const settings = [
    { group: "appearance", key: "secondary_color", value: "#FF6B35", valueType: SettingValueType.STRING, isPublic: true },
    { group: "appearance", key: "accent_color", value: "#FFD700", valueType: SettingValueType.STRING, isPublic: true },
    { group: "appearance", key: "company_tagline", value: "Tu plataforma de eventos", valueType: SettingValueType.STRING, isPublic: true },
    { group: "appearance", key: "favicon_url", value: "", valueType: SettingValueType.STRING, isPublic: true },
    { group: "company", key: "company_name", value: "Tu Empresa", valueType: SettingValueType.STRING, isPublic: true },
    { group: "company", key: "company_ruc", value: "0999999999001", valueType: SettingValueType.STRING, isPublic: false },
    { group: "company", key: "company_address", value: "Av. Principal 123 y Calle Secundaria", valueType: SettingValueType.STRING, isPublic: false },
    { group: "company", key: "company_email", value: "info@tudominio.com", valueType: SettingValueType.STRING, isPublic: false },
    { group: "company", key: "company_phone", value: "0999999999", valueType: SettingValueType.STRING, isPublic: false },
    { group: "company", key: "company_whatsapp", value: "0999999999", valueType: SettingValueType.STRING, isPublic: false },
    { group: "sri", key: "sri_environment", value: "pruebas", valueType: SettingValueType.STRING, isPublic: false },
    { group: "sri", key: "sri_establishment", value: "001", valueType: SettingValueType.STRING, isPublic: false },
    { group: "sri", key: "sri_emission_point", value: "001", valueType: SettingValueType.STRING, isPublic: false },
    { group: "sri", key: "sri_sequential", value: "000000001", valueType: SettingValueType.STRING, isPublic: false },
    { group: "payments", key: "default_tax_rate", value: defaultTaxRateId, valueType: SettingValueType.STRING, isPublic: false },
    { group: "appearance", key: "primary_color", value: "#6B3FA0", valueType: SettingValueType.STRING, isPublic: true },
  ];

  const records = [];
  for (const setting of settings) {
    const record = await prisma.systemSetting.create({
      data: { ...setting, updatedById: adminPartyId },
    });
    records.push(record);
  }
  return records;
}

async function seedErrorCatalog() {
  const records = [];
  for (const entry of errorCatalogEntries) {
    const record = await prisma.errorCatalog.upsert({
      where: { code: entry.code },
      update: {
        module: entry.module,
        httpStatus: entry.httpStatus,
        severity: entry.severity || ErrorSeverity.ERROR,
        technicalMessage: entry.technicalMessage,
        userMessage: entry.userMessage,
        userAction: entry.userAction || null,
        showCodeToUser: entry.showCodeToUser ?? true,
        isRetryable: entry.isRetryable ?? false,
        isActive: true,
      },
      create: {
        code: entry.code,
        module: entry.module,
        httpStatus: entry.httpStatus,
        severity: entry.severity || ErrorSeverity.ERROR,
        technicalMessage: entry.technicalMessage,
        userMessage: entry.userMessage,
        userAction: entry.userAction || null,
        showCodeToUser: entry.showCodeToUser ?? true,
        isRetryable: entry.isRetryable ?? false,
        isActive: true,
      },
    });
    records.push(record);
  }
  return records;
}

async function main() {
  const seeded = {};

  const roles = await seedRoleDefinitions();
  seeded.RoleDefinition = roles.length;

  const permissionRecords = await seedPermissions();
  seeded.Permission = permissionRecords.length;

  seeded.RolePermission = await seedRolePermissions();

  const adminParty = await seedSuperAdmin();
  seeded.Party = 1;
  seeded.NaturalPerson = adminParty.person ? 1 : 0;
  seeded.PartyAuth = adminParty.auth ? 1 : 0;
  seeded.PartyRole = adminParty.roles.length;
  seeded.EmploymentContract = adminParty.roles.filter((role) => role.employment).length;
  seeded.RefreshToken = 0;
  seeded.CustomerProfile = 0;
  seeded.LegalEntity = 0;
  seeded.PartyRelationship = 0;

  const taxonomyRecords = await seedTaxonomies();
  seeded.Taxonomy = taxonomyRecords.length;
  seeded.TaxonomyTerm = await prisma.taxonomyTerm.count();

  const venueRecords = await seedVenues();
  seeded.Venue = venueRecords.length;

  const taxRateRecords = await seedTaxRates(adminParty.id);
  seeded.TaxRate = taxRateRecords.length;

  const feeTypeRecords = await seedFeeTypes();
  seeded.FeeType = feeTypeRecords.length;

  const registerRecords = await seedCashRegisters();
  seeded.CashRegister = registerRecords.length;

  const accountRecords = await seedAccountingAccounts();
  seeded.AccountingAccount = accountRecords.length;

  const defaultTaxRate = taxRateRecords.find((taxRate) => taxRate.isDefault);
  const settingRecords = await seedSystemSettings(defaultTaxRate.id, adminParty.id);
  seeded.SystemSetting = settingRecords.length;

  const errorCatalogRecords = await seedErrorCatalog();
  seeded.ErrorCatalog = errorCatalogRecords.length;
  seeded.AuditLog = 0;
  seeded.SystemLog = 0;

  console.log("Seed completado.");
  console.log(JSON.stringify(seeded, null, 2));
}

main()
  .catch((error) => {
    console.error("Error ejecutando seed", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });





