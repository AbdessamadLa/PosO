-- Inventory uses append-only movements and projected balances. Balances are
-- mutated only through movement application inside tenant transactions.

CREATE TYPE "StockMovementType" AS ENUM ('receipt', 'adjustment', 'sale');

CREATE TABLE "stock_locations" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stock_locations_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "stock_balances" (
    "business_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "location_id" UUID NOT NULL,
    "quantity_on_hand" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stock_balances_pkey" PRIMARY KEY ("business_id", "product_id", "location_id")
);

CREATE TABLE "stock_movements" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "location_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "sale_id" UUID,
    "type" "StockMovementType" NOT NULL,
    "quantity_delta" INTEGER NOT NULL,
    "quantity_after" INTEGER NOT NULL,
    "reference" TEXT,
    "note" TEXT,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stock_movements_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "stock_locations_business_id_code_key" ON "stock_locations"("business_id", "code");
CREATE UNIQUE INDEX "stock_locations_business_id_id_key" ON "stock_locations"("business_id", "id");
CREATE UNIQUE INDEX "stock_locations_business_id_branch_id_id_key" ON "stock_locations"("business_id", "branch_id", "id");
CREATE INDEX "stock_locations_business_id_branch_id_idx" ON "stock_locations"("business_id", "branch_id");

CREATE INDEX "stock_balances_business_id_location_id_idx" ON "stock_balances"("business_id", "location_id");

CREATE UNIQUE INDEX "stock_movements_business_id_id_key" ON "stock_movements"("business_id", "id");
CREATE INDEX "stock_movements_business_id_product_location_created_idx" ON "stock_movements"("business_id", "product_id", "location_id", "created_at");
CREATE INDEX "stock_movements_business_id_sale_id_idx" ON "stock_movements"("business_id", "sale_id");

ALTER TABLE "stock_locations" ADD CONSTRAINT "stock_locations_business_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "stock_locations" ADD CONSTRAINT "stock_locations_branch_fkey" FOREIGN KEY ("business_id", "branch_id") REFERENCES "branches"("business_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "stock_balances" ADD CONSTRAINT "stock_balances_business_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "stock_balances" ADD CONSTRAINT "stock_balances_product_fkey" FOREIGN KEY ("business_id", "product_id") REFERENCES "products"("business_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "stock_balances" ADD CONSTRAINT "stock_balances_location_fkey" FOREIGN KEY ("business_id", "location_id") REFERENCES "stock_locations"("business_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_business_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_branch_fkey" FOREIGN KEY ("business_id", "branch_id") REFERENCES "branches"("business_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_location_fkey" FOREIGN KEY ("business_id", "branch_id", "location_id") REFERENCES "stock_locations"("business_id", "branch_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_product_fkey" FOREIGN KEY ("business_id", "product_id") REFERENCES "products"("business_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_sale_fkey" FOREIGN KEY ("business_id", "sale_id") REFERENCES "sales"("business_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_creator_fkey" FOREIGN KEY ("business_id", "created_by") REFERENCES "users"("business_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "stock_locations" ADD CONSTRAINT "stock_locations_code_check" CHECK (length(btrim("code")) > 0 AND length(btrim("name")) > 0);
ALTER TABLE "stock_balances" ADD CONSTRAINT "stock_balances_quantity_check" CHECK ("quantity_on_hand" >= 0);
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_quantity_check" CHECK ("quantity_delta" <> 0 AND "quantity_after" >= 0);
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_type_quantity_check" CHECK (
    ("type" = 'sale' AND "quantity_delta" < 0)
    OR ("type" = 'receipt' AND "quantity_delta" > 0)
    OR ("type" = 'adjustment' AND "quantity_delta" <> 0)
);

ALTER TABLE "stock_locations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "stock_locations" FORCE ROW LEVEL SECURITY;
CREATE POLICY "stock_locations_tenant_isolation" ON "stock_locations" FOR ALL
    USING ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid)
    WITH CHECK ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid);

ALTER TABLE "stock_balances" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "stock_balances" FORCE ROW LEVEL SECURITY;
CREATE POLICY "stock_balances_tenant_isolation" ON "stock_balances" FOR ALL
    USING ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid)
    WITH CHECK ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid);

ALTER TABLE "stock_movements" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "stock_movements" FORCE ROW LEVEL SECURITY;
CREATE POLICY "stock_movements_tenant_isolation" ON "stock_movements" FOR ALL
    USING ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid)
    WITH CHECK ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid);

-- Tenant-role permission catalog for stock read/administration.
INSERT INTO permissions (key, description)
VALUES
    ('inventory.read', 'Read stock locations, balances, and movements'),
    ('inventory.manage', 'Manage stock locations and adjustments')
ON CONFLICT (key) DO NOTHING;
