-- Receipts are immutable print snapshots derived from completed sales. The
-- application can insert and read them, never update or delete them.

CREATE TABLE "receipts" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "sale_id" UUID NOT NULL,
    "receipt_number" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'issued',
    "currency_code" CHAR(3) NOT NULL DEFAULT 'MAD',
    "subtotal_cents" INTEGER NOT NULL,
    "tax_cents" INTEGER NOT NULL,
    "total_cents" INTEGER NOT NULL,
    "discount_cents" INTEGER NOT NULL DEFAULT 0,
    "issued_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "payload" JSONB NOT NULL,

    CONSTRAINT "receipts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "receipts_business_id_id_key" ON "receipts"("business_id", "id");
CREATE UNIQUE INDEX "receipts_business_id_receipt_number_key" ON "receipts"("business_id", "receipt_number");
CREATE UNIQUE INDEX "receipts_business_id_sale_id_key" ON "receipts"("business_id", "sale_id");
CREATE INDEX "receipts_business_id_issued_at_idx" ON "receipts"("business_id", "issued_at");

ALTER TABLE "receipts" ADD CONSTRAINT "receipts_business_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_branch_fkey" FOREIGN KEY ("business_id", "branch_id") REFERENCES "branches"("business_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_sale_fkey" FOREIGN KEY ("business_id", "sale_id") REFERENCES "sales"("business_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_creator_fkey" FOREIGN KEY ("business_id", "created_by") REFERENCES "users"("business_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "receipts" ADD CONSTRAINT "receipts_status_check" CHECK ("status" = 'issued');
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_amounts_check" CHECK (
    "subtotal_cents" >= 0 AND "tax_cents" >= 0 AND "total_cents" >= 0 AND "discount_cents" >= 0
);
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_number_check" CHECK (length(btrim("receipt_number")) > 0);

ALTER TABLE "receipts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "receipts" FORCE ROW LEVEL SECURITY;
CREATE POLICY "receipts_tenant_isolation" ON "receipts" FOR ALL
    USING ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid)
    WITH CHECK ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid);
