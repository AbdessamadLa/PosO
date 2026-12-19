-- Orders are mutable drafts. Sales and their lines/payments are immutable
-- financial snapshots; the API never updates or deletes them in normal flow.

CREATE TYPE "OrderType" AS ENUM ('counter', 'takeaway', 'dine_in');
CREATE TYPE "OrderStatus" AS ENUM ('open', 'submitted', 'cancelled', 'completed');
CREATE TYPE "SaleStatus" AS ENUM ('completed', 'refunded');
CREATE TYPE "PaymentMethod" AS ENUM ('cash', 'card');

CREATE TABLE "orders" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "order_type" "OrderType" NOT NULL DEFAULT 'counter',
    "status" "OrderStatus" NOT NULL DEFAULT 'open',
    "guest_count" INTEGER NOT NULL DEFAULT 1,
    "notes" TEXT,
    "created_by" UUID NOT NULL,
    "submitted_at" TIMESTAMPTZ,
    "completed_at" TIMESTAMPTZ,
    "subtotal_cents" INTEGER NOT NULL DEFAULT 0,
    "tax_cents" INTEGER NOT NULL DEFAULT 0,
    "total_cents" INTEGER NOT NULL DEFAULT 0,
    "currency_code" CHAR(3) NOT NULL DEFAULT 'MAD',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "order_items" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "sku" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unit_price_cents" INTEGER NOT NULL,
    "tax_rate_bps" INTEGER NOT NULL,
    "line_subtotal_cents" INTEGER NOT NULL,
    "line_tax_cents" INTEGER NOT NULL,
    "line_total_cents" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_items_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "sales" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "branch_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "sale_number" TEXT NOT NULL,
    "status" "SaleStatus" NOT NULL DEFAULT 'completed',
    "currency_code" CHAR(3) NOT NULL DEFAULT 'MAD',
    "subtotal_cents" INTEGER NOT NULL,
    "tax_cents" INTEGER NOT NULL,
    "total_cents" INTEGER NOT NULL,
    "discount_cents" INTEGER NOT NULL DEFAULT 0,
    "idempotency_key" TEXT NOT NULL,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sales_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "sale_lines" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "sale_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "sku" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unit_price_cents" INTEGER NOT NULL,
    "tax_rate_bps" INTEGER NOT NULL,
    "line_subtotal_cents" INTEGER NOT NULL,
    "line_tax_cents" INTEGER NOT NULL,
    "line_total_cents" INTEGER NOT NULL,

    CONSTRAINT "sale_lines_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "payments" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "sale_id" UUID NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "amount_cents" INTEGER NOT NULL,
    "reference" TEXT,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "orders_business_id_id_key" ON "orders"("business_id", "id");
CREATE INDEX "orders_business_id_status_created_at_idx" ON "orders"("business_id", "status", "created_at");
CREATE INDEX "orders_business_id_branch_id_idx" ON "orders"("business_id", "branch_id");

CREATE UNIQUE INDEX "order_items_business_id_id_key" ON "order_items"("business_id", "id");
CREATE INDEX "order_items_business_id_order_id_idx" ON "order_items"("business_id", "order_id");

CREATE UNIQUE INDEX "sales_business_id_id_key" ON "sales"("business_id", "id");
CREATE UNIQUE INDEX "sales_business_id_order_id_key" ON "sales"("business_id", "order_id");
CREATE UNIQUE INDEX "sales_business_id_sale_number_key" ON "sales"("business_id", "sale_number");
CREATE UNIQUE INDEX "sales_business_id_idempotency_key_key" ON "sales"("business_id", "idempotency_key");
CREATE INDEX "sales_business_id_created_at_idx" ON "sales"("business_id", "created_at");
CREATE INDEX "sales_business_id_branch_id_idx" ON "sales"("business_id", "branch_id");

CREATE UNIQUE INDEX "sale_lines_business_id_id_key" ON "sale_lines"("business_id", "id");
CREATE INDEX "sale_lines_business_id_sale_id_idx" ON "sale_lines"("business_id", "sale_id");

CREATE UNIQUE INDEX "payments_business_id_id_key" ON "payments"("business_id", "id");
CREATE INDEX "payments_business_id_sale_id_idx" ON "payments"("business_id", "sale_id");

ALTER TABLE "orders" ADD CONSTRAINT "orders_business_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "orders" ADD CONSTRAINT "orders_branch_fkey" FOREIGN KEY ("business_id", "branch_id") REFERENCES "branches"("business_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "orders" ADD CONSTRAINT "orders_creator_fkey" FOREIGN KEY ("business_id", "created_by") REFERENCES "users"("business_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "order_items" ADD CONSTRAINT "order_items_business_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_order_fkey" FOREIGN KEY ("business_id", "order_id") REFERENCES "orders"("business_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_product_fkey" FOREIGN KEY ("business_id", "product_id") REFERENCES "products"("business_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "sales" ADD CONSTRAINT "sales_business_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "sales" ADD CONSTRAINT "sales_branch_fkey" FOREIGN KEY ("business_id", "branch_id") REFERENCES "branches"("business_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "sales" ADD CONSTRAINT "sales_order_fkey" FOREIGN KEY ("business_id", "order_id") REFERENCES "orders"("business_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "sales" ADD CONSTRAINT "sales_creator_fkey" FOREIGN KEY ("business_id", "created_by") REFERENCES "users"("business_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "sale_lines" ADD CONSTRAINT "sale_lines_business_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "sale_lines" ADD CONSTRAINT "sale_lines_sale_fkey" FOREIGN KEY ("business_id", "sale_id") REFERENCES "sales"("business_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "sale_lines" ADD CONSTRAINT "sale_lines_product_fkey" FOREIGN KEY ("business_id", "product_id") REFERENCES "products"("business_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "payments" ADD CONSTRAINT "payments_business_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "payments" ADD CONSTRAINT "payments_sale_fkey" FOREIGN KEY ("business_id", "sale_id") REFERENCES "sales"("business_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "payments" ADD CONSTRAINT "payments_creator_fkey" FOREIGN KEY ("business_id", "created_by") REFERENCES "users"("business_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "orders" ADD CONSTRAINT "orders_guest_count_check" CHECK ("guest_count" > 0);
ALTER TABLE "orders" ADD CONSTRAINT "orders_totals_check" CHECK ("subtotal_cents" >= 0 AND "tax_cents" >= 0 AND "total_cents" >= 0);
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_quantity_check" CHECK ("quantity" > 0);
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_totals_check" CHECK ("unit_price_cents" >= 0 AND "tax_rate_bps" >= 0 AND "tax_rate_bps" <= 10000 AND "line_subtotal_cents" >= 0 AND "line_tax_cents" >= 0 AND "line_total_cents" >= 0);
ALTER TABLE "sales" ADD CONSTRAINT "sales_totals_check" CHECK ("subtotal_cents" >= 0 AND "tax_cents" >= 0 AND "total_cents" >= 0 AND "discount_cents" >= 0);
ALTER TABLE "sale_lines" ADD CONSTRAINT "sale_lines_quantity_check" CHECK ("quantity" > 0);
ALTER TABLE "sale_lines" ADD CONSTRAINT "sale_lines_totals_check" CHECK ("unit_price_cents" >= 0 AND "tax_rate_bps" >= 0 AND "tax_rate_bps" <= 10000 AND "line_subtotal_cents" >= 0 AND "line_tax_cents" >= 0 AND "line_total_cents" >= 0);
ALTER TABLE "payments" ADD CONSTRAINT "payments_amount_check" CHECK ("amount_cents" > 0);

ALTER TABLE "orders" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "orders" FORCE ROW LEVEL SECURITY;
CREATE POLICY "orders_tenant_isolation" ON "orders" FOR ALL
    USING ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid)
    WITH CHECK ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid);

ALTER TABLE "order_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "order_items" FORCE ROW LEVEL SECURITY;
CREATE POLICY "order_items_tenant_isolation" ON "order_items" FOR ALL
    USING ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid)
    WITH CHECK ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid);

ALTER TABLE "sales" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "sales" FORCE ROW LEVEL SECURITY;
CREATE POLICY "sales_tenant_isolation" ON "sales" FOR ALL
    USING ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid)
    WITH CHECK ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid);

ALTER TABLE "sale_lines" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "sale_lines" FORCE ROW LEVEL SECURITY;
CREATE POLICY "sale_lines_tenant_isolation" ON "sale_lines" FOR ALL
    USING ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid)
    WITH CHECK ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid);

ALTER TABLE "payments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "payments" FORCE ROW LEVEL SECURITY;
CREATE POLICY "payments_tenant_isolation" ON "payments" FOR ALL
    USING ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid)
    WITH CHECK ("business_id" = NULLIF(current_setting('app.business_id', true), '')::uuid);
