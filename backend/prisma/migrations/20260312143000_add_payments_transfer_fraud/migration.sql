-- CreateEnum
CREATE TYPE "OrderChannel" AS ENUM ('WEB', 'CASHIER', 'APP');

-- CreateEnum
CREATE TYPE "NotificationPreference" AS ENUM ('EMAIL_ONLY', 'EMAIL_AND_WHATSAPP', 'EMAIL_AND_SMS', 'WHATSAPP_ONLY', 'SMS_ONLY');

-- CreateEnum
CREATE TYPE "AiAnalysisStatus" AS ENUM ('PENDING', 'PROCESSING', 'DONE', 'FAILED');

-- CreateEnum
CREATE TYPE "AiVerdict" AS ENUM ('MATCH', 'MISMATCH', 'SUSPICIOUS', 'UNREADABLE');

-- CreateEnum
CREATE TYPE "TransferDecision" AS ENUM ('APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "FraudType" AS ENUM ('DUPLICATE_TRANSFER_REF', 'FAKE_VOUCHER', 'AMOUNT_MISMATCH', 'MULTIPLE_FAILED_ORDERS', 'MANUAL_FLAG');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AuditAction" ADD VALUE 'PAYPHONE_PAYMENT_INITIATED';
ALTER TYPE "AuditAction" ADD VALUE 'PAYPHONE_PAYMENT_SUCCESS';
ALTER TYPE "AuditAction" ADD VALUE 'PAYPHONE_PAYMENT_FAILED';
ALTER TYPE "AuditAction" ADD VALUE 'DATAFAST_PAYMENT_INITIATED';
ALTER TYPE "AuditAction" ADD VALUE 'DATAFAST_PAYMENT_SUCCESS';
ALTER TYPE "AuditAction" ADD VALUE 'DATAFAST_PAYMENT_FAILED';
ALTER TYPE "AuditAction" ADD VALUE 'DEUNA_PAYMENT_INITIATED';
ALTER TYPE "AuditAction" ADD VALUE 'DEUNA_PAYMENT_SUCCESS';
ALTER TYPE "AuditAction" ADD VALUE 'DEUNA_PAYMENT_FAILED';
ALTER TYPE "AuditAction" ADD VALUE 'TRANSFER_VOUCHER_UPLOADED';
ALTER TYPE "AuditAction" ADD VALUE 'TRANSFER_AI_ANALYSIS_DONE';
ALTER TYPE "AuditAction" ADD VALUE 'TRANSFER_AUTO_APPROVED';
ALTER TYPE "AuditAction" ADD VALUE 'TRANSFER_MANUAL_REVIEW';
ALTER TYPE "AuditAction" ADD VALUE 'FRAUD_FLAG_CREATED';
ALTER TYPE "AuditAction" ADD VALUE 'FRAUD_FLAG_RESOLVED';

-- AlterEnum
BEGIN;
CREATE TYPE "PaymentMethod_new" AS ENUM ('PAYPHONE_CARD', 'PAYPHONE_WALLET', 'DATAFAST_WEB', 'DATAFAST_POS', 'DEUNA_QR', 'TRANSFER', 'CASH');
ALTER TABLE "Order" ALTER COLUMN "paymentMethod" TYPE "PaymentMethod_new" USING ("paymentMethod"::text::"PaymentMethod_new");
ALTER TYPE "PaymentMethod" RENAME TO "PaymentMethod_old";
ALTER TYPE "PaymentMethod_new" RENAME TO "PaymentMethod";
DROP TYPE "PaymentMethod_old";
COMMIT;

-- AlterTable
ALTER TABLE "CustomerProfile" ADD COLUMN     "notificationPreference" "NotificationPreference" NOT NULL DEFAULT 'EMAIL_ONLY',
ADD COLUMN     "smsNumber" TEXT,
ADD COLUMN     "whatsappNumber" TEXT;

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "channel" "OrderChannel" NOT NULL DEFAULT 'WEB';

-- CreateTable
CREATE TABLE "TransferValidation" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "referenceNumber" TEXT NOT NULL,
    "bankName" TEXT NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "transferDate" TIMESTAMP(3) NOT NULL,
    "voucherImageUrl" TEXT NOT NULL,
    "voucherImageHash" TEXT NOT NULL,
    "isDuplicateRef" BOOLEAN NOT NULL DEFAULT false,
    "isPreviousDate" BOOLEAN NOT NULL DEFAULT false,
    "amountMatches" BOOLEAN,
    "aiAnalysisStatus" "AiAnalysisStatus" NOT NULL DEFAULT 'PENDING',
    "aiExtractedData" JSONB,
    "aiVerdict" "AiVerdict",
    "aiConfidence" DOUBLE PRECISION,
    "aiNotes" TEXT,
    "reviewedBy" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "reviewDecision" "TransferDecision",
    "reviewNote" TEXT,
    "markedAsFraud" BOOLEAN NOT NULL DEFAULT false,
    "fraudNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TransferValidation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FraudFlag" (
    "id" TEXT NOT NULL,
    "partyId" TEXT NOT NULL,
    "orderId" TEXT,
    "type" "FraudType" NOT NULL,
    "description" TEXT NOT NULL,
    "evidence" JSONB,
    "resolvedBy" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "resolution" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FraudFlag_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TransferValidation_orderId_key" ON "TransferValidation"("orderId");

-- CreateIndex
CREATE INDEX "TransferValidation_referenceNumber_idx" ON "TransferValidation"("referenceNumber");

-- CreateIndex
CREATE INDEX "TransferValidation_voucherImageHash_idx" ON "TransferValidation"("voucherImageHash");

-- CreateIndex
CREATE INDEX "TransferValidation_aiAnalysisStatus_idx" ON "TransferValidation"("aiAnalysisStatus");

-- CreateIndex
CREATE INDEX "TransferValidation_reviewDecision_idx" ON "TransferValidation"("reviewDecision");

-- CreateIndex
CREATE INDEX "FraudFlag_partyId_idx" ON "FraudFlag"("partyId");

-- CreateIndex
CREATE INDEX "FraudFlag_type_idx" ON "FraudFlag"("type");

-- CreateIndex
CREATE INDEX "FraudFlag_createdAt_idx" ON "FraudFlag"("createdAt");

-- AddForeignKey
ALTER TABLE "TransferValidation" ADD CONSTRAINT "TransferValidation_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransferValidation" ADD CONSTRAINT "TransferValidation_reviewedBy_fkey" FOREIGN KEY ("reviewedBy") REFERENCES "Party"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FraudFlag" ADD CONSTRAINT "FraudFlag_partyId_fkey" FOREIGN KEY ("partyId") REFERENCES "Party"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FraudFlag" ADD CONSTRAINT "FraudFlag_resolvedBy_fkey" FOREIGN KEY ("resolvedBy") REFERENCES "Party"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FraudFlag" ADD CONSTRAINT "FraudFlag_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE SET NULL ON UPDATE CASCADE;

