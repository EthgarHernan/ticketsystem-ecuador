-- CreateEnum
CREATE TYPE "AuditAction" AS ENUM ('AUTH_LOGIN', 'AUTH_LOGIN_FAILED', 'AUTH_LOGOUT', 'AUTH_REGISTER', 'AUTH_PASSWORD_CHANGE', 'AUTH_PASSWORD_RESET', 'AUTH_ACCOUNT_LOCKED', 'ORDER_INITIATED', 'ORDER_CREATED', 'ORDER_PAYMENT_ATTEMPTED', 'ORDER_PAYMENT_SUCCESS', 'ORDER_PAYMENT_FAILED', 'ORDER_CANCELLED', 'ORDER_VOID_REQUESTED', 'ORDER_VOID_APPROVED', 'TRANSFER_SUBMITTED', 'TRANSFER_APPROVED', 'TRANSFER_REJECTED', 'SHIFT_OPENED', 'SHIFT_CLOSED', 'SHIFT_APPROVED', 'SHIFT_DISPUTED', 'CASH_SALE_CREATED', 'VAULT_TRANSFER_IN', 'VAULT_TRANSFER_OUT', 'TICKET_GENERATED', 'TICKET_SCANNED_VALID', 'TICKET_SCANNED_INVALID', 'TICKET_SCANNED_DUPLICATE', 'INVOICE_GENERATED', 'INVOICE_SENT_SRI', 'INVOICE_AUTHORIZED', 'INVOICE_REJECTED_SRI', 'INVOICE_RETRY', 'EVENT_CREATED', 'EVENT_PUBLISHED', 'EVENT_CANCELLED', 'PARTY_CREATED', 'PARTY_UPDATED', 'PARTY_DELETED', 'PARTY_DELETION_REQUESTED', 'ROLE_ASSIGNED', 'SETTINGS_CHANGED', 'TAX_RATE_CHANGED');

-- CreateEnum
CREATE TYPE "AuditOutcome" AS ENUM ('SUCCESS', 'FAILURE', 'PARTIAL');

-- CreateEnum
CREATE TYPE "LogLevel" AS ENUM ('DEBUG', 'INFO', 'WARN', 'ERROR', 'CRITICAL');

-- CreateEnum
CREATE TYPE "ErrorSeverity" AS ENUM ('INFO', 'WARNING', 'ERROR', 'CRITICAL');

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "partyId" TEXT,
    "partyEmail" TEXT,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "sessionId" TEXT,
    "action" "AuditAction" NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT,
    "outcome" "AuditOutcome" NOT NULL,
    "dataBefore" JSONB,
    "dataAfter" JSONB,
    "metadata" JSONB,
    "errorCode" TEXT,
    "errorDetail" TEXT,
    "requestId" TEXT,
    "duration" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SystemLog" (
    "id" TEXT NOT NULL,
    "level" "LogLevel" NOT NULL,
    "service" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "stackTrace" TEXT,
    "requestId" TEXT,
    "partyId" TEXT,
    "entityType" TEXT,
    "entityId" TEXT,
    "context" JSONB,
    "duration" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SystemLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ErrorCatalog" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "module" TEXT NOT NULL,
    "httpStatus" INTEGER NOT NULL,
    "severity" "ErrorSeverity" NOT NULL DEFAULT 'ERROR',
    "technicalMessage" TEXT NOT NULL,
    "userMessage" TEXT NOT NULL,
    "userAction" TEXT,
    "showCodeToUser" BOOLEAN NOT NULL DEFAULT true,
    "isRetryable" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedBy" TEXT,

    CONSTRAINT "ErrorCatalog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AuditLog_partyId_createdAt_idx" ON "AuditLog"("partyId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_entityType_entityId_idx" ON "AuditLog"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "AuditLog_action_outcome_createdAt_idx" ON "AuditLog"("action", "outcome", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_errorCode_idx" ON "AuditLog"("errorCode");

-- CreateIndex
CREATE INDEX "SystemLog_level_service_createdAt_idx" ON "SystemLog"("level", "service", "createdAt");

-- CreateIndex
CREATE INDEX "SystemLog_requestId_idx" ON "SystemLog"("requestId");

-- CreateIndex
CREATE UNIQUE INDEX "ErrorCatalog_code_key" ON "ErrorCatalog"("code");
