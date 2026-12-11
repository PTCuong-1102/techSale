-- 2026-12-11 hardening: partial uniqueness for variants + missing FK indexes

-- Soft-deleted variants must not block recreating the same SKU or the same
-- (colour, configuration) combination. Replace the global unique constraints
-- with partial unique indexes that only consider active rows.
ALTER TABLE product_variants DROP CONSTRAINT IF EXISTS uq_product_variants_combo;
ALTER TABLE product_variants DROP CONSTRAINT IF EXISTS product_variants_sku_key;

CREATE UNIQUE INDEX IF NOT EXISTS uq_product_variants_combo_active
    ON product_variants (product_id, color, configuration)
    NULLS NOT DISTINCT
    WHERE is_active = TRUE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_product_variants_sku_active
    ON product_variants (sku)
    WHERE is_active = TRUE;

-- Foreign-key columns used by order detail, payment and product image reads.
CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_payment_transactions_order_id ON payment_transactions(order_id);
CREATE INDEX IF NOT EXISTS idx_product_images_product_id ON product_images(product_id);
CREATE INDEX IF NOT EXISTS idx_product_images_variant_id
    ON product_images(variant_id) WHERE variant_id IS NOT NULL;
