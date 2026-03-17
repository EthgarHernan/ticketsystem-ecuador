# CLAUDE.md — Contexto del Proyecto TicketSystem Ecuador
> Actualiza este archivo al final de CADA sesión de trabajo.
> Es la memoria del proyecto para no perder contexto entre conversaciones.

## Última actualización
2026-03-16 (sesión 3 — CustomersListPage)

## Descripción del producto
Sistema de venta de boletos para eventos en Ecuador.
Soporta múltiples canales de venta: web pública, cajero presencial, preventas, y validación por QR.

**Modelo de negocio:** SaaS — facturación electrónica SRI Ecuador, múltiples gateways de pago locales.

## Arquitectura del sistema

### Stack tecnológico (versiones exactas)
- **Backend:** Node.js + Express 4.18.2 + Prisma ORM 5.7.0
- **Base de datos:** PostgreSQL
- **Frontend:** React 18.2.0 + Vite 5.0.8 + TailwindCSS 3.4.0 + React Query 5.x
- **Pagos:** Payphone (tarjeta/wallet), Datafast, Deuna QR, transferencia bancaria
- **Facturación:** SRI Ecuador (sriService.js con firma electrónica, vía `node-forge`)
- **IA:** Anthropic API — análisis de vouchers de transferencia
- **Email:** Nodemailer 6.9.7 (ver nota de vulnerabilidad)
- **Auth:** JWT 9.0.2 + bcrypt 5.1.1
- **QR:** qrcode 1.5.3 (backend) + qrcode.react 3.1.0 + jsqr 1.4.0 + @zxing (frontend)
- **PDF:** pdfkit (instalado sesión 2)
- **Formularios frontend:** React Hook Form 7.x + Zod 4.x
- **Charts:** Recharts 2.x

### Rutas del proyecto (Windows local)
- Raíz: `C:\Libreria\fuentes\codex\ventadeboletos2`
- Backend: `C:\Libreria\fuentes\codex\ventadeboletos2\backend`
- Frontend: `C:\Libreria\fuentes\codex\ventadeboletos2\frontend`

### Arranque local
```bash
# Backend
cd backend && npm run dev          # puerto por defecto en .env

# Frontend
cd frontend && npm run dev         # Vite en puerto 3000
```

### Herramientas de desarrollo
- `npm run studio` → Prisma Studio en puerto 5555
- `npm run prisma:seed` → seed de datos iniciales
- `npm run prisma:migrate` → migración dev

## Estructura del backend

### Rutas API (`backend/src/routes/`)
| Archivo | Prefijo | Descripción |
|---------|---------|-------------|
| auth.js | `/api/auth` | Registro, login, refresh, logout, recuperar contraseña |
| events.js | `/api/events` | CRUD eventos, publish, featured, presale |
| orders.js | `/api/orders` | Crear orden (web/cash/guest), void, transferencia |
| payments.js | `/api/payments` | Initiate + webhook: Payphone, Datafast, Deuna |
| admin.js | `/api/admin` | Dashboard, usuarios, roles, clientes, auditoría, settings |
| cashier.js | `/api/cashier` | Turnos de caja, registros |
| customer.js | `/api/customer` | Perfil, órdenes, tickets, facturas, preferencias |
| accounting.js | `/api/accounting` | Dashboard, ventas, facturas, gastos, cuentas, journal, reportes |
| transfers.js | `/api/transfers` | Workflow aprobación transferencias, fraud flags |
| vault.js | `/api/vault` | Bóveda: aprobación turnos, transfers, reporte diario |
| scanner.js | `/api/scanner` | Validación QR tickets |
| taxonomies.js | `/api/taxonomies` | CRUD categorías/etiquetas |
| venues.js | `/api/venues` | CRUD sedes/lugares |
| public.js | `/api/public` | Settings públicos, tax rates |

### Servicios críticos (`backend/src/services/`)
- `sriService.js` — firma electrónica SRI Ecuador (requiere `node-forge`)
- `pricingService.js` — cálculo de precios, fees, impuestos
- `invoiceQueueService.js` — cola de reintentos de facturación
- `transferValidationService.js` — análisis IA de vouchers (Anthropic API)
- `payphoneService.js`, `datafastService.js`, `deunaService.js` — gateways de pago

### Modelos principales (Prisma schema)
- **Party / NaturalPerson / LegalEntity** — identidad unificada persona/empresa
- **Event / TicketType / Ticket** — eventos y tipos de boleto
- **Order / OrderFeeDetail** — órdenes multi-canal con fees
- **TransferValidation / FraudFlag** — validación manual + IA
- **CashShift / CashRegister / VaultTransfer** — caja
- **ElectronicInvoice / JournalEntry** — contabilidad SRI
- **AuditLog / SystemLog / ErrorCatalog** — trazabilidad

## Estado del frontend

### Páginas completadas ✅
- Público: Home, EventList, EventDetail, Checkout, OrderConfirmation, Register, MyTickets
- Auth: Login, ForgotPassword, ResetPassword, ChangePassword
- Admin: Dashboard, Eventos (lista+form), Órdenes (lista+detalle), Transferencias pendientes, Usuarios (lista+form), **Clientes**, Auditoría, Configuración, Catálogo de errores
- Contabilidad: Dashboard, Ventas, Facturas, Turnos de caja
- Cajero: Home, Venta (POS), Turno (apertura/cierre)
- Scanner: Validación QR con respuesta visual color
- Cliente: Mi Cuenta, Mis Órdenes, Mis Tickets, Mis Facturas, Preferencias

### Páginas con PlaceholderPage (backend listo, UI pendiente) ⚠️
- `/admin/taxonomias` — gestión de taxonomías/categorías
- `/admin/venues` — gestión de sedes
- `/cashier/box-office` — taquilla presencial
- `/accounting/gastos` — registro de gastos
- `/accounting/journal` — libro diario contable
- `/accounting/reportes` — exportación de reportes

### Páginas sin ruta ni UI (backend listo) ❌
- Vault / Bóveda — `routes/vault.js` completo, sin página frontend

## Historial de sesiones

### Sesión 1 — 2026-03-16 (análisis inicial completo)
**Implementado en sesiones anteriores, inventariado:**
- Backend 100% de rutas y controladores codificados
- Frontend: todos los flujos públicos y administrativos principales
- Schema Prisma completo con 30+ modelos
- Sistema de auditoría exhaustivo
- Soporte multi-gateway de pago
- Workflow de validación de transferencias con análisis IA
- Sistema de roles y permisos granular

**Pendiente (sesión fue solo análisis):** Ver plan de acción.

### Sesión 2 — 2026-03-16 (dependencias, auditoría de seguridad, bug triage)
**Completado:**
- `node-forge` y `pdfkit` verificados: cargados correctamente — dependencias OK
- Auditoría de vulnerabilidades `npm audit` ejecutada y clasificada
- Bug data leak `customerController.getInvoices` auditado: **NO EXISTE** — el filtro `partyId: req.party.id` ya está implementado correctamente en línea 336 (era falso positivo en TECHNICAL_DEBT.md)
- CLAUDE.md actualizado con versiones exactas, bugs corregidos y clasificación de CVEs

**Pendiente:** Ver plan de acción actualizado.

### Sesión 3 — 2026-03-16 (CustomersListPage)
**Completado:**
- `GET /admin/customers` extendido para exponer `idNumber`, `totalOrders`, `totalSpent` (adminController.js línea 644)
- `frontend/src/pages/admin/CustomersListPage.jsx` creado (210 líneas): tabla con búsqueda cliente-side, paginación (20/página), acción "Anonimizar" con ConfirmDialog
- `router/index.jsx` actualizado: `/admin/clientes` ya no apunta a PlaceholderPage

**Notas técnicas:**
- `idNumber` se agrega solo en `getCustomers` (endpoint admin); `sanitizeParty` global no fue modificado
- `totalOrders`/`totalSpent` usan `customerProfile` si existe, fallback a cálculo sobre los últimos 10 órdenes incluidas
- Búsqueda filtra por `displayName` y `email` en cliente (sin petición extra al servidor)

**Pendiente:** 6 PlaceholderPages restantes — ver plan de acción.

## Bugs conocidos

### Resueltos ✅
| Bug | Resuelto en | Detalle |
|-----|-------------|---------|
| `node-forge` y `pdfkit` faltantes | Sesión 2 | Verificado: dependencias instaladas y cargadas correctamente |
| `customerController.getInvoices` sin filtro de partyId | Sesión 2 — falso positivo | Código en línea 336 ya tiene `where: { partyId: req.party.id }` — nunca fue un bug real |

### Activos
| Severidad | Bug | Archivo |
|-----------|-----|---------|
| **ALTO — CVE** | `nodemailer <=7.0.10`: DoS por `addressparser` recursivo + email a dominio no intencionado. Fix: `npm install nodemailer@8.0.2` (breaking change — revisar API calls antes de actualizar) | `backend/package.json` |
| **BAJO — CVE** | `tar <=7.5.10` y `@mapbox/node-pre-gyp`: path traversal en extracción. Solo afecta build-time (`npm install`), NO runtime. | Build transitive dep |
| **ALTO** | `ProtectedRoute` duplicado en `components/routes/` y `components/shared/` — imports inconsistentes | Ambos archivos |
| **ALTO** | `pages/admin/Dashboard.jsx` y `pages/admin/DashboardPage.jsx` coexisten — uno es código muerto | `frontend/src/pages/admin/` |
| **ALTO** | `frontend/src/data/mockData.js` existe — verificar que ninguna página lo importe en producción | `frontend/src/data/mockData.js` |
| **ALTO** | `AppRouter.jsx` en `src/routes/` duplica `router/index.jsx` — dos sistemas de routing | `frontend/src/routes/AppRouter.jsx` |
| **MEDIO** | Refresh token no valida `jti` — logout-all puede no revocar correctamente | `backend/src/controllers/authController.js` |
| **MEDIO** | `Order.stripePaymentId` en schema — debería ser `paymentReference + paymentProvider` para multi-gateway | `backend/prisma/schema.prisma` |
| **MEDIO** | `Order` sin `confirmationToken` — lookup público por `orderNumber` predecible | `backend/prisma/schema.prisma` |
| **MEDIO** | `ElectronicInvoice` sin `retryCount/lastRetryAt` — reintentos sin límite | `backend/prisma/schema.prisma` |
| **BAJO** | `.env` con credenciales reales en raíz del proyecto (no solo `.env.example`) | `.env` raíz |

## Deuda técnica (de TECHNICAL_DEBT.md + análisis sesión actual)

### Schema/Prisma (pendiente migración)
1. Agregar `FeeCalculationType`: `FIXED_PER_TICKET`, `FIXED_PER_ORDER`
2. `EventPaymentConfig`: agregar `isInclusiveTax`, `allowWallet`, `allowQR`
3. `ElectronicInvoice`: agregar `retryCount`, `lastRetryAt`
4. `CashShiftStatus`: agregar `PENDING_REVIEW`, `DISPUTED`
5. `CashShift`: agregar `openingDenominations`, `closingDenominations`, `shiftReportUrl` (JSON)
6. `CashierDifference`: agregar campo `resolution` (PENDING/JUSTIFIED/WRITTEN_OFF/CHARGED)
7. `Order`: reemplazar `stripePaymentId` con `paymentReference + paymentProvider`
8. `Order`: agregar `confirmationToken`

### Dependencias faltantes
```bash
npm install node-forge pdfkit   # requeridos por sriService y cashierController
```

### Lógica de negocio pendiente
- `pricingService.js`: agregar flags para `DEUNA_QR` y `PAYPHONE_WALLET`
- `invoiceQueueService.js`: agregar backoff exponencial y límite de reintentos
- Webhooks de pago: validar con credenciales sandbox reales (no probado)
- Admin panel: responsive en 375px (móvil)

### No tocar todavía
- No cambiar gateway activo de Payphone/Datafast/Deuna hasta prueba completa en sandbox
- No eliminar `stripe` del package.json hasta confirmar que no hay flujos activos que lo usen
- No actualizar `nodemailer` sin antes auditar todas las llamadas a `emailService.*` — es breaking change

## Plan de acción para producción (ordenado por prioridad)

| # | Tarea | Complejidad | Estado |
|---|-------|-------------|--------|
| 1 | ~~`npm install node-forge pdfkit` en backend~~ | Baja | ✅ Hecho |
| 2 | ~~Fix bug data leak `customerController.getInvoices`~~ | Baja | ✅ Falso positivo — ya era correcto |
| 3 | Actualizar `nodemailer` a `^8.0.2` (breaking change — auditar llamadas antes) | Media | Pendiente |
| 4 | Correr migraciones Prisma con cambios de schema pendientes | Media | Pendiente |
| 5 | ~~Crear `/admin/clientes`~~ | Media | ✅ Hecho (sesión 3) |
| 5b | Crear 6 páginas frontend restantes con PlaceholderPage | Media | Pendiente |
| 6 | Crear página frontend para Vault/Bóveda | Media | Pendiente |
| 7 | Resolver duplicados: AppRouter, Dashboard, ProtectedRoute | Baja | Pendiente |
| 8 | Auditar uso de `mockData.js` en producción | Baja | Pendiente |
| 9 | Validar `sriService.js` contra ambiente certificación SRI | Alta | Pendiente |
| 10 | Probar webhooks Payphone/Datafast/Deuna con sandbox real | Alta | Pendiente |
| 11 | Agregar backoff en `invoiceQueueService.js` | Media | Pendiente |
| 12 | Mover `.env` a secret manager o `.env.local` gitignoreado | Baja | Pendiente |
| 13 | Implementar flujo de preventa con código de acceso (frontend) | Media | Pendiente |

## Regla de mantenimiento de este archivo
- Actualizar fecha en cada sesión
- Registrar cambios reales hechos (no planes)
- Registrar nuevos bugs encontrados en el código
- Actualizar checklist de pendientes
- No inventar infraestructura que no exista en el repo
