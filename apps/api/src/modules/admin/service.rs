use super::dto::{
    AdminBrandDto, AdminCategoryDto, AdminOrderDetailDto, AdminOrderListItemDto,
    AdminOrdersQuery, AdminProductDetailDto, AdminProductListItemDto, AdminProductsQuery,
    CreateBrandRequest, CreateCategoryRequest, DashboardSummaryDto, LowStockVariantDto,
    PatchProductStatusRequest, PaymentTransactionDto, PresignUploadRequest,
    PresignUploadResponse, RevenueChartPointDto, UpdateBrandRequest, UpdateCategoryRequest,
    UpdateOrderStatusRequest, UpdateOrderStatusResponse, UpsertProductRequest,
};
use crate::{
    common::{
        LOW_STOCK_THRESHOLD, OrderStatus, PaginatedResponse, PaymentMethod, PaymentStatus,
        can_transition, escape_like,
    },
    config::AppState,
    error::{AppError, ErrorDetail},
    modules::{
        catalog::dto::{ProductImageDto, ProductSpecItem, ProductVariantDto},
        orders::{
            dto::{OrderItemDto, ShippingAddressSnapshot},
            service::restock_order_items_tx,
        },
    },
};
use chrono::{DateTime, Utc};
use sqlx::{PgPool, Postgres, QueryBuilder};
use std::collections::{HashMap, HashSet};
use uuid::Uuid;

pub async fn dashboard_summary(
    pool: &PgPool,
    range: Option<&str>,
) -> Result<DashboardSummaryDto, AppError> {
    let interval_sql = match range {
        Some("today") => "DATE_TRUNC('day', NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh') AT TIME ZONE 'Asia/Ho_Chi_Minh'",
        Some("7d") => "NOW() - INTERVAL '7 days'",
        _ => "NOW() - INTERVAL '30 days'",
    };

    let query = format!(
        r#"
        SELECT
            (SELECT COALESCE(SUM(total_amount), 0)::bigint
               FROM orders
              WHERE (payment_status = 'PAID' OR order_status = 'DELIVERED')
                AND order_status NOT IN ('CANCELLED', 'RETURNED')
                AND created_at >= {interval_sql}) AS total_revenue,
            (SELECT COUNT(*) FROM orders WHERE order_status = 'PENDING') AS pending_orders_count,
            (SELECT COUNT(*) FROM products WHERE is_active = TRUE) AS active_products_count,
            (SELECT COUNT(*)
               FROM product_variants pv
               INNER JOIN products p ON p.id = pv.product_id
              WHERE pv.is_active = TRUE AND p.is_active = TRUE
                AND pv.stock_quantity <= $1) AS low_stock_variants_count
        "#
    );

    let (total_revenue, pending_orders_count, active_products_count, low_stock_variants_count): (
        i64,
        i64,
        i64,
        i64,
    ) = sqlx::query_as(&query)
        .bind(LOW_STOCK_THRESHOLD)
        .fetch_one(pool)
        .await?;

    Ok(DashboardSummaryDto {
        total_revenue,
        pending_orders_count,
        active_products_count,
        low_stock_variants_count,
    })
}

pub async fn revenue_chart(
    pool: &PgPool,
    range: Option<&str>,
) -> Result<Vec<RevenueChartPointDto>, AppError> {
    let days: i32 = match range {
        Some("30d") => 29,
        _ => 6,
    };

    let rows = sqlx::query_as::<_, RevenueChartPointDto>(
        r#"
        WITH days AS (
            SELECT generate_series(
                (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - $1::int,
                (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date,
                '1 day'::interval
            )::date AS d
        )
        SELECT
            TO_CHAR(days.d, 'YYYY-MM-DD') AS date,
            COALESCE(SUM(o.total_amount), 0)::bigint AS revenue,
            COUNT(o.id)::bigint AS orders_count
        FROM days
        LEFT JOIN orders o
          ON (o.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date = days.d
         AND (o.payment_status = 'PAID' OR o.order_status = 'DELIVERED')
         AND o.order_status NOT IN ('CANCELLED', 'RETURNED')
        GROUP BY days.d
        ORDER BY days.d ASC
        "#,
    )
    .bind(days)
    .fetch_all(pool)
    .await?;

    Ok(rows)
}

pub async fn low_stock_variants(pool: &PgPool) -> Result<Vec<LowStockVariantDto>, AppError> {
    let rows = sqlx::query_as::<_, LowStockVariantDto>(
        r#"
        SELECT
            pv.id AS variant_id,
            p.id AS product_id,
            p.name AS product_name,
            pv.sku,
            pv.color,
            pv.configuration,
            pv.stock_quantity,
            pv.sale_price
        FROM product_variants pv
        INNER JOIN products p ON p.id = pv.product_id
        WHERE pv.is_active = TRUE
          AND p.is_active = TRUE
          AND pv.stock_quantity <= $1
        ORDER BY pv.stock_quantity ASC, p.name ASC
        LIMIT 20
        "#,
    )
    .bind(LOW_STOCK_THRESHOLD)
    .fetch_all(pool)
    .await?;
    Ok(rows)
}

pub async fn list_categories(pool: &PgPool) -> Result<Vec<AdminCategoryDto>, AppError> {
    let rows = sqlx::query_as::<_, AdminCategoryDto>(
        r#"
        SELECT id, parent_id, name, slug, image_url, display_order, is_active, created_at
        FROM categories
        ORDER BY display_order ASC, name ASC
        "#,
    )
    .fetch_all(pool)
    .await?;
    Ok(rows)
}

pub async fn create_category(
    pool: &PgPool,
    req: CreateCategoryRequest,
) -> Result<AdminCategoryDto, AppError> {
    let row = sqlx::query_as::<_, AdminCategoryDto>(
        r#"
        INSERT INTO categories (parent_id, name, slug, image_url, display_order, is_active)
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING id, parent_id, name, slug, image_url, display_order, is_active, created_at
        "#,
    )
    .bind(req.parent_id)
    .bind(req.name.trim())
    .bind(req.slug.trim())
    .bind(req.image_url)
    .bind(req.display_order.unwrap_or(0))
    .bind(req.is_active.unwrap_or(true))
    .fetch_one(pool)
    .await?;
    Ok(row)
}

pub async fn update_category(
    pool: &PgPool,
    id: Uuid,
    req: UpdateCategoryRequest,
) -> Result<AdminCategoryDto, AppError> {
    let cur = sqlx::query_as::<_, AdminCategoryDto>(
        "SELECT id, parent_id, name, slug, image_url, display_order, is_active, created_at FROM categories WHERE id = $1",
    )
    .bind(id)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| AppError::NotFound("Không tìm thấy danh mục.".to_string()))?;

    let parent_id = if req.parent_id == Some(id) {
        None
    } else {
        req.parent_id.or(cur.parent_id)
    };

    // Reject cycles (A -> B -> A). Without this, the recursive category CTE
    // used by the storefront would loop forever.
    if let Some(new_parent) = parent_id {
        let creates_cycle: bool = sqlx::query_scalar(
            r#"
            WITH RECURSIVE ancestors AS (
                SELECT id, parent_id, 0 AS depth FROM categories WHERE id = $1
                UNION ALL
                SELECT c.id, c.parent_id, a.depth + 1
                FROM categories c
                JOIN ancestors a ON c.id = a.parent_id
                WHERE a.depth < 64
            )
            SELECT EXISTS (SELECT 1 FROM ancestors WHERE id = $2)
            "#,
        )
        .bind(new_parent)
        .bind(id)
        .fetch_one(pool)
        .await?;

        if creates_cycle {
            return Err(AppError::invalid_input(
                "Không thể chọn danh mục con của chính nó làm danh mục cha.",
            ));
        }
    }

    let row = sqlx::query_as::<_, AdminCategoryDto>(
        r#"
        UPDATE categories
        SET parent_id = $1,
            name = $2,
            slug = $3,
            image_url = $4,
            display_order = $5,
            is_active = $6,
            updated_at = NOW()
        WHERE id = $7
        RETURNING id, parent_id, name, slug, image_url, display_order, is_active, created_at
        "#,
    )
    .bind(parent_id)
    .bind(req.name.as_deref().unwrap_or(&cur.name).trim())
    .bind(req.slug.as_deref().unwrap_or(&cur.slug).trim())
    .bind(req.image_url.or(cur.image_url))
    .bind(req.display_order.unwrap_or(cur.display_order))
    .bind(req.is_active.unwrap_or(cur.is_active))
    .bind(id)
    .fetch_one(pool)
    .await?;
    Ok(row)
}

pub async fn list_brands(pool: &PgPool) -> Result<Vec<AdminBrandDto>, AppError> {
    let rows = sqlx::query_as::<_, AdminBrandDto>(
        "SELECT id, name, slug, logo_url, description, created_at FROM brands ORDER BY name ASC",
    )
    .fetch_all(pool)
    .await?;
    Ok(rows)
}

pub async fn create_brand(
    pool: &PgPool,
    req: CreateBrandRequest,
) -> Result<AdminBrandDto, AppError> {
    let row = sqlx::query_as::<_, AdminBrandDto>(
        r#"
        INSERT INTO brands (name, slug, logo_url, description)
        VALUES ($1, $2, $3, $4)
        RETURNING id, name, slug, logo_url, description, created_at
        "#,
    )
    .bind(req.name.trim())
    .bind(req.slug.trim())
    .bind(req.logo_url)
    .bind(req.description)
    .fetch_one(pool)
    .await?;
    Ok(row)
}

pub async fn update_brand(
    pool: &PgPool,
    id: Uuid,
    req: UpdateBrandRequest,
) -> Result<AdminBrandDto, AppError> {
    let cur = sqlx::query_as::<_, AdminBrandDto>(
        "SELECT id, name, slug, logo_url, description, created_at FROM brands WHERE id = $1",
    )
    .bind(id)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| AppError::NotFound("Không tìm thấy thương hiệu.".to_string()))?;

    let row = sqlx::query_as::<_, AdminBrandDto>(
        r#"
        UPDATE brands
        SET name = $1, slug = $2, logo_url = $3, description = $4, updated_at = NOW()
        WHERE id = $5
        RETURNING id, name, slug, logo_url, description, created_at
        "#,
    )
    .bind(req.name.as_deref().unwrap_or(&cur.name).trim())
    .bind(req.slug.as_deref().unwrap_or(&cur.slug).trim())
    .bind(req.logo_url.or(cur.logo_url))
    .bind(req.description.or(cur.description))
    .bind(id)
    .fetch_one(pool)
    .await?;
    Ok(row)
}

pub async fn presign_upload(
    state: &AppState,
    req: PresignUploadRequest,
) -> Result<PresignUploadResponse, AppError> {
    const MAX_SIZE: u64 = 5_242_880;

    if req.file_size == 0 || req.file_size > MAX_SIZE {
        return Err(AppError::invalid_input(
            "Dung lượng ảnh tối đa là 5MB.",
        ));
    }
    let ext = match req.content_type.as_str() {
        "image/jpeg" => "jpg",
        "image/png" => "png",
        "image/webp" => "webp",
        "image/avif" => "avif",
        _ => {
            return Err(AppError::invalid_input(
                "Chỉ hỗ trợ định dạng ảnh JPEG, PNG, WebP hoặc AVIF.",
            ));
        }
    };

    let stem = req
        .file_name
        .rsplit_once('.')
        .map(|(s, _)| s)
        .unwrap_or(&req.file_name);

    let safe_stem: String = stem
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '-' || c == '_' {
                c.to_ascii_lowercase()
            } else {
                '-'
            }
        })
        .collect();
    let safe_stem = safe_stem.trim_matches('-');
    let safe_stem = if safe_stem.is_empty() { "image" } else { safe_stem };

    let now = chrono::Utc::now();
    let key = format!(
        "products/{}/{}/{}-{}.{}",
        now.format("%Y"),
        now.format("%m"),
        Uuid::new_v4(),
        safe_stem,
        ext
    );

    let presigned = state
        .storage
        .presign_put(&key, &req.content_type)
        .await?;

    Ok(PresignUploadResponse {
        upload_url: presigned.upload_url,
        public_url: presigned.public_url,
        expires_in: presigned.expires_in,
    })
}

pub async fn list_products(
    pool: &PgPool,
    query: AdminProductsQuery,
) -> Result<PaginatedResponse<AdminProductListItemDto>, AppError> {
    let page = query.page.unwrap_or(1).max(1);
    let limit = query.limit.unwrap_or(15).clamp(1, 50);
    let offset = (page - 1) * limit;

    let mut count_qb: QueryBuilder<'_, Postgres> = QueryBuilder::new(
        "SELECT COUNT(DISTINCT p.id) FROM products p INNER JOIN categories c ON c.id = p.category_id INNER JOIN brands b ON b.id = p.brand_id WHERE 1=1 ",
    );
    let mut data_qb: QueryBuilder<'_, Postgres> = QueryBuilder::new(
        r#"
        SELECT
            p.id, p.name, p.slug, p.thumbnail_url,
            c.id AS category_id, c.name AS category_name,
            b.id AS brand_id, b.name AS brand_name,
            COALESCE(MIN(pv.sale_price) FILTER (WHERE pv.is_active), 0)::bigint AS min_sale_price,
            COALESCE(MAX(pv.sale_price) FILTER (WHERE pv.is_active), 0)::bigint AS max_sale_price,
            COALESCE(SUM(CASE WHEN pv.is_active THEN pv.stock_quantity ELSE 0 END), 0)::bigint AS total_stock,
            COUNT(pv.id) FILTER (WHERE pv.is_active)::bigint AS variants_count,
            p.is_featured, p.is_active, p.created_at
        FROM products p
        INNER JOIN categories c ON c.id = p.category_id
        INNER JOIN brands b ON b.id = p.brand_id
        LEFT JOIN product_variants pv ON pv.product_id = p.id
        WHERE 1=1
        "#,
    );

    for qb in [&mut count_qb, &mut data_qb] {
        if let Some(cat_id) = query.category_id {
            qb.push(" AND p.category_id = ");
            qb.push_bind(cat_id);
        }
        if let Some(brand_id) = query.brand_id {
            qb.push(" AND p.brand_id = ");
            qb.push_bind(brand_id);
        }
        if let Some(active) = query.is_active {
            qb.push(" AND p.is_active = ");
            qb.push_bind(active);
        }
        if let Some(q) = query.q.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
            let pat = format!("%{}%", escape_like(q));
            qb.push(" AND (p.name ILIKE ");
            qb.push_bind(pat.clone());
            qb.push(" OR EXISTS (SELECT 1 FROM product_variants pvq WHERE pvq.product_id = p.id AND pvq.sku ILIKE ");
            qb.push_bind(pat);
            qb.push(")) ");
        }
    }

    let total: (i64,) = count_qb.build_query_as().fetch_one(pool).await?;

    data_qb.push(" GROUP BY p.id, c.id, b.id ORDER BY p.created_at DESC LIMIT ");
    data_qb.push_bind(limit);
    data_qb.push(" OFFSET ");
    data_qb.push_bind(offset);

    let items = data_qb
        .build_query_as::<AdminProductListItemDto>()
        .fetch_all(pool)
        .await?;

    Ok(PaginatedResponse::new(items, page, limit, total.0))
}

#[derive(sqlx::FromRow)]
struct AdminProductRow {
    id: Uuid,
    category_id: Uuid,
    brand_id: Uuid,
    name: String,
    slug: String,
    short_description: Option<String>,
    description: Option<String>,
    specifications: serde_json::Value,
    thumbnail_url: String,
    is_featured: bool,
    is_active: bool,
    created_at: DateTime<Utc>,
    updated_at: DateTime<Utc>,
}

pub async fn get_product(pool: &PgPool, id: Uuid) -> Result<AdminProductDetailDto, AppError> {
    let row = sqlx::query_as::<_, AdminProductRow>(
        r#"
        SELECT id, category_id, brand_id, name, slug, short_description, description,
               specifications, thumbnail_url, is_featured, is_active, created_at, updated_at
        FROM products
        WHERE id = $1
        "#,
    )
    .bind(id)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| AppError::NotFound("Không tìm thấy sản phẩm.".to_string()))?;

    let images = sqlx::query_as::<_, ProductImageDto>(
        "SELECT id, variant_id, image_url, alt_text, display_order, is_primary FROM product_images WHERE product_id = $1 ORDER BY is_primary DESC, display_order ASC",
    )
    .bind(id)
    .fetch_all(pool)
    .await?;

    let variants = sqlx::query_as::<_, ProductVariantDto>(
        "SELECT id, sku, color, configuration, original_price, sale_price, stock_quantity, is_active FROM product_variants WHERE product_id = $1 ORDER BY created_at ASC",
    )
    .bind(id)
    .fetch_all(pool)
    .await?;

    let specifications: Vec<ProductSpecItem> =
        serde_json::from_value(row.specifications).unwrap_or_default();

    Ok(AdminProductDetailDto {
        id: row.id,
        category_id: row.category_id,
        brand_id: row.brand_id,
        name: row.name,
        slug: row.slug,
        short_description: row.short_description,
        description: row.description,
        thumbnail_url: row.thumbnail_url,
        is_featured: row.is_featured,
        is_active: row.is_active,
        specifications,
        images,
        variants,
        created_at: row.created_at,
        updated_at: row.updated_at,
    })
}

fn validate_product_payload(req: &UpsertProductRequest) -> Result<(), AppError> {
    const MAX_VARIANTS: usize = 50;
    const MAX_IMAGES: usize = 20;
    const MAX_SPECS: usize = 50;

    if req.variants.len() > MAX_VARIANTS
        || req.images.len() > MAX_IMAGES
        || req.specifications.len() > MAX_SPECS
    {
        return Err(AppError::invalid_input(format!(
            "Mỗi sản phẩm chỉ được có tối đa {MAX_VARIANTS} biến thể, {MAX_IMAGES} ảnh và {MAX_SPECS} thông số."
        )));
    }

    let mut details = Vec::new();
    let mut combos = HashSet::new();
    let mut skus = HashSet::new();

    for (idx, v) in req.variants.iter().enumerate() {
        let sku = v.sku.trim();
        if sku.is_empty() {
            details.push(ErrorDetail {
                field: format!("variants[{idx}].sku"),
                reason: "Mã SKU không được để trống.".to_string(),
            });
        } else if !skus.insert(sku.to_uppercase()) {
            details.push(ErrorDetail {
                field: format!("variants[{idx}].sku"),
                reason: format!("Mã SKU '{sku}' bị trùng lặp."),
            });
        }
        if v.original_price < 0 {
            details.push(ErrorDetail {
                field: format!("variants[{idx}].original_price"),
                reason: "Giá niêm yết phải >= 0.".to_string(),
            });
        }
        if v.sale_price < 0 || v.sale_price > v.original_price {
            details.push(ErrorDetail {
                field: format!("variants[{idx}].sale_price"),
                reason: "Giá bán phải >= 0 và <= giá niêm yết.".to_string(),
            });
        }
        if v.stock_quantity < 0 {
            details.push(ErrorDetail {
                field: format!("variants[{idx}].stock_quantity"),
                reason: "Tồn kho phải >= 0.".to_string(),
            });
        }
        let c_key = v
            .color
            .as_deref()
            .map(|s| s.trim().to_lowercase())
            .filter(|s| !s.is_empty());
        let cfg_key = v
            .configuration
            .as_deref()
            .map(|s| s.trim().to_lowercase())
            .filter(|s| !s.is_empty());
        if !combos.insert((c_key, cfg_key)) {
            details.push(ErrorDetail {
                field: format!("variants[{idx}]"),
                reason: "Trùng tổ hợp màu sắc và cấu hình.".to_string(),
            });
        }
    }

    if !details.is_empty() {
        return Err(AppError::invalid_input_details(
            "Dữ liệu biến thể không hợp lệ.",
            details,
        ));
    }
    Ok(())
}

pub async fn create_product(
    pool: &PgPool,
    req: UpsertProductRequest,
) -> Result<AdminProductDetailDto, AppError> {
    validate_product_payload(&req)?;

    let mut tx = pool.begin().await?;
    let specs_json = serde_json::to_value(&req.specifications)
        .map_err(|e| AppError::Internal(format!("Spec JSON error: {e}")))?;

    let product_id: Uuid = sqlx::query_scalar(
        r#"
        INSERT INTO products (
            category_id, brand_id, name, slug, short_description, description,
            specifications, thumbnail_url, is_featured, is_active
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        RETURNING id
        "#,
    )
    .bind(req.category_id)
    .bind(req.brand_id)
    .bind(req.name.trim())
    .bind(req.slug.trim())
    .bind(req.short_description)
    .bind(req.description)
    .bind(specs_json)
    .bind(req.thumbnail_url.trim())
    .bind(req.is_featured)
    .bind(req.is_active.unwrap_or(true))
    .fetch_one(&mut *tx)
    .await?;

    let mut sku_to_variant_id: HashMap<String, Uuid> = HashMap::new();
    for v in &req.variants {
        let color = v.color.as_deref().map(str::trim).filter(|s| !s.is_empty());
        let config = v
            .configuration
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty());

        let vid: Uuid = sqlx::query_scalar(
            r#"
            INSERT INTO product_variants (
                product_id, sku, color, configuration, original_price, sale_price, stock_quantity, is_active
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            RETURNING id
            "#,
        )
        .bind(product_id)
        .bind(v.sku.trim())
        .bind(color)
        .bind(config)
        .bind(v.original_price)
        .bind(v.sale_price)
        .bind(v.stock_quantity)
        .bind(v.is_active.unwrap_or(true))
        .fetch_one(&mut *tx)
        .await?;

        sku_to_variant_id.insert(v.sku.trim().to_string(), vid);
    }

    for (idx, img) in req.images.iter().enumerate() {
        let variant_id = img
            .variant_sku
            .as_deref()
            .and_then(|s| sku_to_variant_id.get(s.trim()).copied());
        sqlx::query(
            r#"
            INSERT INTO product_images (product_id, variant_id, image_url, alt_text, display_order, is_primary)
            VALUES ($1, $2, $3, $4, $5, $6)
            "#,
        )
        .bind(product_id)
        .bind(variant_id)
        .bind(img.image_url.trim())
        .bind(img.alt_text.as_deref())
        .bind(img.display_order.unwrap_or(idx as i32))
        .bind(img.is_primary.unwrap_or(idx == 0))
        .execute(&mut *tx)
        .await?;
    }

    tx.commit().await?;
    get_product(pool, product_id).await
}

pub async fn update_product(
    pool: &PgPool,
    product_id: Uuid,
    req: UpsertProductRequest,
) -> Result<AdminProductDetailDto, AppError> {
    validate_product_payload(&req)?;

    let mut tx = pool.begin().await?;
    let specs_json = serde_json::to_value(&req.specifications)
        .map_err(|e| AppError::Internal(format!("Spec JSON error: {e}")))?;

    let updated: Option<(Uuid,)> = sqlx::query_as(
        r#"
        UPDATE products
        SET category_id = $1,
            brand_id = $2,
            name = $3,
            slug = $4,
            short_description = $5,
            description = $6,
            specifications = $7,
            thumbnail_url = $8,
            is_featured = $9,
            is_active = COALESCE($10, is_active),
            updated_at = NOW()
        WHERE id = $11
        RETURNING id
        "#,
    )
    .bind(req.category_id)
    .bind(req.brand_id)
    .bind(req.name.trim())
    .bind(req.slug.trim())
    .bind(req.short_description)
    .bind(req.description)
    .bind(specs_json)
    .bind(req.thumbnail_url.trim())
    .bind(req.is_featured)
    .bind(req.is_active)
    .bind(product_id)
    .fetch_optional(&mut *tx)
    .await?;

    if updated.is_none() {
        return Err(AppError::NotFound("Không tìm thấy sản phẩm.".to_string()));
    }

    // Soft-deactivate variants omitted from payload (never DELETE)
    let kept_ids: Vec<Uuid> = req.variants.iter().filter_map(|v| v.id).collect();
    if kept_ids.is_empty() {
        sqlx::query(
            "UPDATE product_variants SET is_active = FALSE, updated_at = NOW() WHERE product_id = $1",
        )
        .bind(product_id)
        .execute(&mut *tx)
        .await?;
    } else {
        sqlx::query(
            "UPDATE product_variants SET is_active = FALSE, updated_at = NOW() WHERE product_id = $1 AND NOT (id = ANY($2))",
        )
        .bind(product_id)
        .bind(&kept_ids)
        .execute(&mut *tx)
        .await?;
    }

    let mut sku_to_variant_id: HashMap<String, Uuid> = HashMap::new();
    for (idx, v) in req.variants.iter().enumerate() {
        let color = v.color.as_deref().map(str::trim).filter(|s| !s.is_empty());
        let config = v
            .configuration
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty());

        let vid = if let Some(existing_id) = v.id {
            // Optimistic stock check: the form sends the stock value it loaded.
            // If a customer bought the variant in the meantime the value no
            // longer matches and we refuse to overwrite it (lost update).
            let updated = sqlx::query_scalar::<_, Uuid>(
                r#"
                UPDATE product_variants
                SET sku = $1, color = $2, configuration = $3,
                    original_price = $4, sale_price = $5, stock_quantity = $6,
                    is_active = $7, updated_at = NOW()
                WHERE id = $8 AND product_id = $9
                  AND ($10::int IS NULL OR stock_quantity = $10)
                RETURNING id
                "#,
            )
            .bind(v.sku.trim())
            .bind(color)
            .bind(config)
            .bind(v.original_price)
            .bind(v.sale_price)
            .bind(v.stock_quantity)
            .bind(v.is_active.unwrap_or(true))
            .bind(existing_id)
            .bind(product_id)
            .bind(v.expected_stock_quantity)
            .fetch_optional(&mut *tx)
            .await?;

            match updated {
                Some(id) => id,
                None => {
                    let existing: Option<(String, i32)> = sqlx::query_as(
                        "SELECT sku, stock_quantity FROM product_variants WHERE id = $1 AND product_id = $2",
                    )
                    .bind(existing_id)
                    .bind(product_id)
                    .fetch_optional(&mut *tx)
                    .await?;

                    return match existing {
                        Some((sku, current_stock)) => Err(AppError::Conflict {
                            code: "STOCK_CHANGED",
                            message: format!(
                                "Tồn kho của biến thể {sku} đã thay đổi trong lúc bạn đang chỉnh sửa (hiện còn {current_stock}). Vui lòng tải lại trang và thử lại."
                            ),
                            details: vec![ErrorDetail {
                                field: format!("variants[{idx}].stock_quantity"),
                                reason: format!(
                                    "expected {}, actual {current_stock}",
                                    v.expected_stock_quantity.unwrap_or_default()
                                ),
                            }],
                        }),
                        None => Err(AppError::NotFound(
                            "Không tìm thấy biến thể sản phẩm.".to_string(),
                        )),
                    };
                }
            }
        } else {
            sqlx::query_scalar::<_, Uuid>(
                r#"
                INSERT INTO product_variants (
                    product_id, sku, color, configuration, original_price, sale_price, stock_quantity, is_active
                )
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
                RETURNING id
                "#,
            )
            .bind(product_id)
            .bind(v.sku.trim())
            .bind(color)
            .bind(config)
            .bind(v.original_price)
            .bind(v.sale_price)
            .bind(v.stock_quantity)
            .bind(v.is_active.unwrap_or(true))
            .fetch_one(&mut *tx)
            .await?
        };
        sku_to_variant_id.insert(v.sku.trim().to_string(), vid);
    }

    sqlx::query("DELETE FROM product_images WHERE product_id = $1")
        .bind(product_id)
        .execute(&mut *tx)
        .await?;

    for (idx, img) in req.images.iter().enumerate() {
        let variant_id = img
            .variant_sku
            .as_deref()
            .and_then(|s| sku_to_variant_id.get(s.trim()).copied());
        sqlx::query(
            r#"
            INSERT INTO product_images (product_id, variant_id, image_url, alt_text, display_order, is_primary)
            VALUES ($1, $2, $3, $4, $5, $6)
            "#,
        )
        .bind(product_id)
        .bind(variant_id)
        .bind(img.image_url.trim())
        .bind(img.alt_text.as_deref())
        .bind(img.display_order.unwrap_or(idx as i32))
        .bind(img.is_primary.unwrap_or(idx == 0))
        .execute(&mut *tx)
        .await?;
    }

    tx.commit().await?;
    get_product(pool, product_id).await
}

pub async fn patch_product_status(
    pool: &PgPool,
    product_id: Uuid,
    req: PatchProductStatusRequest,
) -> Result<AdminProductDetailDto, AppError> {
    let res = sqlx::query(
        r#"
        UPDATE products
        SET is_active = COALESCE($1, is_active),
            is_featured = COALESCE($2, is_featured),
            updated_at = NOW()
        WHERE id = $3
        "#,
    )
    .bind(req.is_active)
    .bind(req.is_featured)
    .bind(product_id)
    .execute(pool)
    .await?;

    if res.rows_affected() == 0 {
        return Err(AppError::NotFound("Không tìm thấy sản phẩm.".to_string()));
    }
    get_product(pool, product_id).await
}

pub async fn list_orders(
    pool: &PgPool,
    query: AdminOrdersQuery,
) -> Result<PaginatedResponse<AdminOrderListItemDto>, AppError> {
    let page = query.page.unwrap_or(1).max(1);
    let limit = query.limit.unwrap_or(15).clamp(1, 50);
    let offset = (page - 1) * limit;

    let mut count_qb: QueryBuilder<'_, Postgres> =
        QueryBuilder::new("SELECT COUNT(*) FROM orders o WHERE 1=1 ");
    let mut data_qb: QueryBuilder<'_, Postgres> = QueryBuilder::new(
        r#"
        SELECT
            o.id,
            o.order_code,
            COALESCE(o.shipping_address_snapshot->>'recipient_name', u.full_name) AS customer_name,
            COALESCE(o.shipping_address_snapshot->>'phone', u.phone, '') AS customer_phone,
            o.order_status,
            o.payment_method,
            o.payment_status,
            o.total_amount,
            o.created_at
        FROM orders o
        INNER JOIN users u ON u.id = o.user_id
        WHERE 1=1
        "#,
    );

    for qb in [&mut count_qb, &mut data_qb] {
        if let Some(status) = query.status {
            qb.push(" AND o.order_status = ");
            qb.push_bind(status);
        }
        if let Some(p_status) = query.payment_status {
            qb.push(" AND o.payment_status = ");
            qb.push_bind(p_status);
        }
        if let Some(q) = query.q.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
            let pat = format!("%{}%", escape_like(q));
            qb.push(" AND (o.order_code ILIKE ");
            qb.push_bind(pat.clone());
            qb.push(" OR o.shipping_address_snapshot->>'phone' ILIKE ");
            qb.push_bind(pat.clone());
            qb.push(" OR o.shipping_address_snapshot->>'recipient_name' ILIKE ");
            qb.push_bind(pat);
            qb.push(") ");
        }
    }

    let total: (i64,) = count_qb.build_query_as().fetch_one(pool).await?;

    data_qb.push(" ORDER BY o.created_at DESC LIMIT ");
    data_qb.push_bind(limit);
    data_qb.push(" OFFSET ");
    data_qb.push_bind(offset);

    let items = data_qb
        .build_query_as::<AdminOrderListItemDto>()
        .fetch_all(pool)
        .await?;

    Ok(PaginatedResponse::new(items, page, limit, total.0))
}

#[derive(sqlx::FromRow)]
struct AdminOrderRow {
    id: Uuid,
    order_code: String,
    customer_email: String,
    customer_full_name: String,
    order_status: OrderStatus,
    payment_method: PaymentMethod,
    payment_status: PaymentStatus,
    subtotal: i64,
    shipping_fee: i64,
    total_amount: i64,
    shipping_address_snapshot: serde_json::Value,
    note: Option<String>,
    cancel_reason: Option<String>,
    expires_at: Option<DateTime<Utc>>,
    created_at: DateTime<Utc>,
    updated_at: DateTime<Utc>,
}

pub async fn get_order(pool: &PgPool, id: Uuid) -> Result<AdminOrderDetailDto, AppError> {
    let o = sqlx::query_as::<_, AdminOrderRow>(
        r#"
        SELECT o.id, o.order_code, u.email AS customer_email, u.full_name AS customer_full_name,
               o.order_status, o.payment_method, o.payment_status,
               o.subtotal, o.shipping_fee, o.total_amount, o.shipping_address_snapshot,
               o.note, o.cancel_reason, o.expires_at, o.created_at, o.updated_at
        FROM orders o
        INNER JOIN users u ON u.id = o.user_id
        WHERE o.id = $1
        "#,
    )
    .bind(id)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| AppError::NotFound("Không tìm thấy đơn hàng.".to_string()))?;

    let items = sqlx::query_as::<_, OrderItemDto>(
        "SELECT id, variant_id, product_name_snapshot, variant_name_snapshot, sku_snapshot, unit_price, quantity, line_total FROM order_items WHERE order_id = $1",
    )
    .bind(id)
    .fetch_all(pool)
    .await?;

    let transactions = sqlx::query_as::<_, PaymentTransactionDto>(
        "SELECT id, provider, provider_tx_id, amount, status, needs_review, raw_webhook_payload, created_at, updated_at FROM payment_transactions WHERE order_id = $1 ORDER BY created_at DESC",
    )
    .bind(id)
    .fetch_all(pool)
    .await?;

    let shipping_address_snapshot: ShippingAddressSnapshot =
        serde_json::from_value(o.shipping_address_snapshot)
            .map_err(|e| AppError::Internal(format!("Invalid address snapshot: {e}")))?;

    Ok(AdminOrderDetailDto {
        id: o.id,
        order_code: o.order_code,
        customer_email: o.customer_email,
        customer_full_name: o.customer_full_name,
        order_status: o.order_status,
        payment_method: o.payment_method,
        payment_status: o.payment_status,
        subtotal: o.subtotal,
        shipping_fee: o.shipping_fee,
        total_amount: o.total_amount,
        shipping_address_snapshot,
        note: o.note,
        cancel_reason: o.cancel_reason,
        expires_at: o.expires_at,
        created_at: o.created_at,
        updated_at: o.updated_at,
        items,
        transactions,
    })
}

#[derive(sqlx::FromRow)]
struct OrderStateRow {
    order_status: OrderStatus,
    payment_method: PaymentMethod,
    payment_status: PaymentStatus,
}

pub async fn update_order_status(
    pool: &PgPool,
    id: Uuid,
    req: UpdateOrderStatusRequest,
) -> Result<UpdateOrderStatusResponse, AppError> {
    let mut tx = pool.begin().await?;

    let current = sqlx::query_as::<_, OrderStateRow>(
        "SELECT order_status, payment_method, payment_status FROM orders WHERE id = $1 FOR UPDATE",
    )
    .bind(id)
    .fetch_optional(&mut *tx)
    .await?
    .ok_or_else(|| AppError::NotFound("Không tìm thấy đơn hàng.".to_string()))?;

    if !can_transition(current.order_status, req.status) {
        tx.rollback().await?;
        return Err(AppError::invalid_status_transition(format!(
            "Không thể chuyển trạng thái từ {} sang {}.",
            current.order_status.as_str(),
            req.status.as_str()
        )));
    }

    let next_payment_status =
        if req.status == OrderStatus::Delivered && current.payment_method == PaymentMethod::Cod {
            PaymentStatus::Paid
        } else {
            current.payment_status
        };

    let cancel_reason = if matches!(req.status, OrderStatus::Cancelled | OrderStatus::Returned) {
        req.cancel_reason
            .map(|r| r.trim().to_string())
            .filter(|r| !r.is_empty())
    } else {
        None
    };

    let updated: Option<(Uuid,)> = sqlx::query_as(
        r#"
        UPDATE orders
        SET order_status = $1,
            payment_status = $2,
            cancel_reason = COALESCE($3, cancel_reason),
            updated_at = NOW()
        WHERE id = $4 AND order_status = $5
        RETURNING id
        "#,
    )
    .bind(req.status)
    .bind(next_payment_status)
    .bind(&cancel_reason)
    .bind(id)
    .bind(current.order_status)
    .fetch_optional(&mut *tx)
    .await?;

    if updated.is_none() {
        tx.rollback().await?;
        return Err(AppError::invalid_status_transition(
            "Trạng thái đơn hàng đã thay đổi bởi tác vụ khác.",
        ));
    }

    if matches!(req.status, OrderStatus::Cancelled | OrderStatus::Returned) {
        restock_order_items_tx(&mut tx, id).await?;
    }

    tx.commit().await?;

    let refund_required = matches!(req.status, OrderStatus::Cancelled | OrderStatus::Returned)
        && next_payment_status == PaymentStatus::Paid;

    Ok(UpdateOrderStatusResponse {
        id,
        order_status: req.status,
        payment_status: next_payment_status,
        refund_required,
    })
}
