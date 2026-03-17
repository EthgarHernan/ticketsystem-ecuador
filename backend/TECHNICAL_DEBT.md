# Deuda Tecnica - Schema v2

## Schema / Prisma

1. FeeCalculationType: agregar FIXED_PER_TICKET y FIXED_PER_ORDER
2. EventPaymentConfig: agregar isInclusiveTax Boolean
3. EventPaymentConfig: agregar allowWallet y allowQR Boolean
4. ElectronicInvoice: agregar retryCount Int @default(0)
   y lastRetryAt DateTime?
5. CashShiftStatus: agregar PENDING_REVIEW y DISPUTED
6. CashShift: agregar openingDenominations Json?,
   closingDenominations Json?, shiftReportUrl String?
7. CashierDifference: agregar resolution DiffResolution?
   enum: PENDING, JUSTIFIED, WRITTEN_OFF, CHARGED
8. Order: reemplazar stripePaymentId por
   paymentReference String? y paymentProvider String?
9. Order: agregar confirmationToken String? @unique
10. ErrorCatalog: agregar relacion explicita a Party
    en campo updatedBy

## Dependencias para produccion

11. npm install node-forge pdfkit
    (sriService y cashierController usan fallbacks en dev)

## Logica de negocio

12. pricingService: DEUNA_QR y PAYPHONE_WALLET
    deben tener flags propios allowWallet/allowQR
    cuando existan en el schema
13. orderController: GET /orders/:orderNumber debe
    migrar de ?email= a ?token= cuando exista
    confirmationToken en el schema
14. orders.js: alias POST /orders/web agregado
    Verificar que no colisione con rutas existentes
    en un deploy con multiples instancias.
15. orderController.js: derivacion de buyer*
    desde req.party cuando vienen vacios.
    Cubrir con prueba: orden creada sin sesion
    (invitado) debe requerir buyer* explicitos.
16. helpers.js: jti agregado a refresh tokens
    para evitar colision. Verificar que el
    logout-all invalide correctamente por jti
    cuando haya sesiones concurrentes reales.
    (Bajo riesgo en dev, verificar en staging)
17. customerController.getInvoices()
    Ahora devuelve todas las facturas, no solo
    AUTHORIZED. Verificar que el cliente no pueda
    ver facturas de otros parties si hay un bug
    de filtro por partyId en la query Prisma.
    Prioridad: ALTA - dato sensible.
18. payments: initiate endpoints agregados
    Verificar con credenciales reales que
    payphoneService.createPayment() retorna
    paymentUrl valida (hoy solo probado sandbox).
    Mismo para datafast checkoutId y deuna QR.
    Prioridad: ANTES del primer evento en vivo.
F2. Verificacion responsive 375px del Panel Admin
    Probar en Chrome DevTools o dispositivo real:
    - Sidebar debe colapsar con hamburguesa
    - Tablas deben hacer scroll horizontal
    - Formularios (EventForm, UserForm) deben
      colapsar a 1 columna
    Componentes clave: AppShell.jsx, AdminLayout.jsx,
    EventFormPage.jsx (tabs en mobile)
    Prioridad: ANTES del primer deploy a produccion

