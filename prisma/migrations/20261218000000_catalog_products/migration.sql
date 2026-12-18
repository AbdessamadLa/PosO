-- Product catalog (Phase 5 starter slice).
-- Products are tenant-owned and never shared across businesses.

CREATE TABLE "products" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "sku" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "price_cents" INTEGER NOT NULL,
    "tax_rate_bps" INTEGER NOT NULL DEFAULT 2000,
    "currency_code" CHAR(3) NOT NULL DEFAULT 'MAD',
    "unit" TEXT NOT NULL DEFAULT 'piece',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "track_inventory" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "products_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "products_business_id_id_key" ON "products"("business_id", "id");
CREATE UNIQUE INDEX "products_business_id_sku_key" ON "products"("business_id", "sku");
CREATE INDEX "products_business_id_is_active_idx" ON "products"("business_id", "is_active");

ALTER TABLE "products" ADD CONSTRAINT "products_business_fkey"
    FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "products" ADD CONSTRAINT "products_price_cents_check" CHECK ("price_cents" >= 0);
ALTER TABLE "products" ADD CONSTRAINT "products_tax_rate_bps_check" CHECK ("tax_rate_bps" >= 0 AND "tax_rate_bps" <= 10000);
ALTER TABLE "products" ADD CONSTRAINT "products_sku_check" CHECK (length(btrim("sku")) > 0);
ALTER TABLE "products" ADD CONSTRAINT "products_name_check" CHECK (length(btrim("name")) > 0);

ALTER TABLE "products" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "products" FORCE ROW LEVEL SECURITY;
CREATE POLICY "products_tenant_isolation" ON "products"
    FOR ALL
    USING ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid)
    WITH CHECK ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid);
