use super::dto::{
    BrandBriefDto, BrandDto, CategoryBriefDto, CategoryDto, ProductDetailDto, ProductImageDto,
    ProductListItemDto, ProductListQuery, ProductSpecItem, ProductSuggestionDto,
    ProductVariantDto, ValidatedVariantDto,
};
use crate::{
    common::{PaginatedResponse, escape_like},
    error::AppError,
};
use chrono::{DateTime, Utc};
use sqlx::{PgPool, Postgres, QueryBuilder};
use std::collections::HashMap;
use uuid::Uuid;

#[derive(sqlx::FromRow)]
struct CategoryRow {
    id: Uuid,
    parent_id: Option<Uuid>,
    name: String,
    slug: String,
    image_url: Option<String>,
    display_order: i32,
}

pub async fn list_categories(pool: &PgPool) -> Result<Vec<CategoryDto>, AppError> {
    let rows = sqlx::query_as::<_, CategoryRow>(
        r#"
        SELECT id, parent_id, name, slug, image_url, display_order
        FROM categories
        WHERE is_active = TRUE
        ORDER BY display_order ASC, name ASC
        "#,
    )
    .fetch_all(pool)
    .await?;

    let mut children_map: HashMap<Uuid, Vec<CategoryDto>> = HashMap::new();
    let mut roots = Vec::new();

    for row in &rows {
        if let Some(pid) = row.parent_id {
            children_map.entry(pid).or_default().push(CategoryDto {
                id: row.id,
                parent_id: row.parent_id,
                name: row.name.clone(),
                slug: row.slug.clone(),
                image_url: row.image_url.clone(),
                display_order: row.display_order,
                children: vec![],
            });
        }
    }

    for row in rows {
        if row.parent_id.is_none() {
            let children = children_map.remove(&row.id).unwrap_or_default();
            roots.push(CategoryDto {
                id: row.id,
                parent_id: None,
                name: row.name,
                slug: row.slug,
                image_url: row.image_url,
                display_order: row.display_order,
                children,
            });
        }
    }

    Ok(roots)
}

pub async fn list_brands(pool: &PgPool) -> Result<Vec<BrandDto>, AppError> {
    let rows = sqlx::query_as::<_, BrandDto>(
        "SELECT id, name, slug, logo_url, description FROM brands ORDER BY name ASC",
    )
    .fetch_all(pool)
    .await?;
    Ok(rows)
}

#[derive(sqlx::FromRow)]
struct ProductListRow {
    id: Uuid,
    name: String,
    slug: String,
    thumbnail_url: String,
    brand_id: Uuid,
    brand_name: String,
    brand_slug: String,
    category_id: Uuid,
    category_name: String,
    category_slug: String,
    min_sale_price: i64,
    min_original_price: i64,
    total_stock: i64,
    is_featured: bool,
    created_at: DateTime<Utc>,
}

fn push_product_filters(
    qb: &mut QueryBuilder<'_, Postgres>,
    q: &Option<String>,
    category: &Option<String>,
    brands: &[String],
    featured: Option<bool>,
) {
    qb.push(" WHERE p.is_active = TRUE AND c.is_active = TRUE ");

    if let Some(cat_slug) = category.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        qb.push(
            " AND p.category_id IN (
                WITH RECURSIVE cat_tree AS (
                    SELECT id, 0 AS depth FROM categories WHERE slug = ",
        );
        qb.push_bind(cat_slug.to_string());
        qb.push(
            " AND is_active = TRUE
                    UNION ALL
                    SELECT child.id, ct.depth + 1 FROM categories child
                    JOIN cat_tree ct ON child.parent_id = ct.id
                    WHERE child.is_active = TRUE AND ct.depth < 10
                )
                SELECT id FROM cat_tree
            ) ",
        );
    }

    if !brands.is_empty() {
        qb.push(" AND b.slug = ANY(");
        qb.push_bind(brands.to_vec());
        qb.push(") ");
    }

    if let Some(true) = featured {
        qb.push(" AND p.is_featured = TRUE ");
    }

    if let Some(search) = q.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        let pattern = format!("%{}%", escape_like(search));
        qb.push(" AND (p.name ILIKE ");
        qb.push_bind(pattern.clone());
        qb.push(" OR b.name ILIKE ");
        qb.push_bind(pattern.clone());
        qb.push(" OR EXISTS (SELECT 1 FROM product_variants pvq WHERE pvq.product_id = p.id AND pvq.is_active = TRUE AND pvq.sku ILIKE ");
        qb.push_bind(pattern);
        qb.push(")) ");
    }
}

fn push_having_filters(
    qb: &mut QueryBuilder<'_, Postgres>,
    min_price: Option<i64>,
    max_price: Option<i64>,
    in_stock: Option<bool>,
) {
    let mut has_having = false;
    let mut ensure_having = |qb: &mut QueryBuilder<'_, Postgres>| {
        if !has_having {
            qb.push(" HAVING ");
            has_having = true;
        } else {
            qb.push(" AND ");
        }
    };

    // A product can have several variants priced differently. The filter must
    // match when *any* variant falls inside the requested range, i.e. the
    // product price range overlaps [min, max].
    if let Some(min_p) = min_price {
        ensure_having(qb);
        qb.push(" MAX(pv.sale_price) >= ");
        qb.push_bind(min_p);
    }
    if let Some(max_p) = max_price {
        ensure_having(qb);
        qb.push(" MIN(pv.sale_price) <= ");
        qb.push_bind(max_p);
    }
    if let Some(true) = in_stock {
        ensure_having(qb);
        qb.push(" COALESCE(SUM(pv.stock_quantity), 0) > 0 ");
    }
}

pub async fn list_products(
    pool: &PgPool,
    query: ProductListQuery,
) -> Result<PaginatedResponse<ProductListItemDto>, AppError> {
    let page = query.page.unwrap_or(1).max(1);
    let limit = query.limit.unwrap_or(12).clamp(1, 48);
    let offset = (page - 1) * limit;

    let brands: Vec<String> = query
        .brand
        .as_deref()
        .map(|s| {
            s.split(',')
                .map(|x| x.trim().to_string())
                .filter(|x| !x.is_empty())
                .collect()
        })
        .unwrap_or_default();

    // Count query
    let mut count_qb: QueryBuilder<'_, Postgres> = QueryBuilder::new(
        r#"
        SELECT COUNT(*) FROM (
            SELECT p.id
            FROM products p
            INNER JOIN categories c ON c.id = p.category_id
            INNER JOIN brands b ON b.id = p.brand_id
            INNER JOIN product_variants pv ON pv.product_id = p.id AND pv.is_active = TRUE
        "#,
    );
    push_product_filters(
        &mut count_qb,
        &query.q,
        &query.category,
        &brands,
        query.featured,
    );
    count_qb.push(" GROUP BY p.id ");
    push_having_filters(
        &mut count_qb,
        query.min_price,
        query.max_price,
        query.in_stock,
    );
    count_qb.push(" ) AS sub ");

    let total: (i64,) = count_qb.build_query_as().fetch_one(pool).await?;

    // Data query
    let mut data_qb: QueryBuilder<'_, Postgres> = QueryBuilder::new(
        r#"
        SELECT
            p.id,
            p.name,
            p.slug,
            p.thumbnail_url,
            b.id AS brand_id,
            b.name AS brand_name,
            b.slug AS brand_slug,
            c.id AS category_id,
            c.name AS category_name,
            c.slug AS category_slug,
            MIN(pv.sale_price)::bigint AS min_sale_price,
            MIN(pv.original_price)::bigint AS min_original_price,
            COALESCE(SUM(pv.stock_quantity), 0)::bigint AS total_stock,
            p.is_featured,
            p.created_at
        FROM products p
        INNER JOIN categories c ON c.id = p.category_id
        INNER JOIN brands b ON b.id = p.brand_id
        INNER JOIN product_variants pv ON pv.product_id = p.id AND pv.is_active = TRUE
        "#,
    );
    push_product_filters(
        &mut data_qb,
        &query.q,
        &query.category,
        &brands,
        query.featured,
    );
    data_qb.push(" GROUP BY p.id, b.id, c.id ");
    push_having_filters(
        &mut data_qb,
        query.min_price,
        query.max_price,
        query.in_stock,
    );

    match query.sort.as_deref() {
        Some("price_asc") => data_qb.push(" ORDER BY min_sale_price ASC, p.created_at DESC "),
        Some("price_desc") => data_qb.push(" ORDER BY min_sale_price DESC, p.created_at DESC "),
        _ => data_qb.push(" ORDER BY p.created_at DESC "),
    };

    data_qb.push(" LIMIT ");
    data_qb.push_bind(limit);
    data_qb.push(" OFFSET ");
    data_qb.push_bind(offset);

    let rows = data_qb
        .build_query_as::<ProductListRow>()
        .fetch_all(pool)
        .await?;

    let items = rows
        .into_iter()
        .map(|r| ProductListItemDto {
            id: r.id,
            name: r.name,
            slug: r.slug,
            thumbnail_url: r.thumbnail_url,
            brand: BrandBriefDto {
                id: r.brand_id,
                name: r.brand_name,
                slug: r.brand_slug,
            },
            category: CategoryBriefDto {
                id: r.category_id,
                name: r.category_name,
                slug: r.category_slug,
            },
            min_sale_price: r.min_sale_price,
            min_original_price: r.min_original_price,
            total_stock: r.total_stock,
            is_featured: r.is_featured,
            created_at: r.created_at,
        })
        .collect();

    Ok(PaginatedResponse::new(items, page, limit, total.0))
}

pub async fn product_suggestions(
    pool: &PgPool,
    q: Option<String>,
) -> Result<Vec<ProductSuggestionDto>, AppError> {
    let keyword = q.unwrap_or_default().trim().to_string();
    if keyword.chars().count() < 2 {
        return Ok(vec![]);
    }
    let pattern = format!("%{}%", escape_like(&keyword));

    let rows = sqlx::query_as::<_, ProductSuggestionDto>(
        r#"
        SELECT
            p.id,
            p.name,
            p.slug,
            p.thumbnail_url,
            b.name AS brand_name,
            MIN(pv.sale_price)::bigint AS min_sale_price
        FROM products p
        INNER JOIN categories c ON c.id = p.category_id AND c.is_active = TRUE
        INNER JOIN brands b ON b.id = p.brand_id
        INNER JOIN product_variants pv ON pv.product_id = p.id AND pv.is_active = TRUE
        WHERE p.is_active = TRUE
          AND (
            p.name ILIKE $1
            OR b.name ILIKE $1
            OR EXISTS (
                SELECT 1 FROM product_variants pvq
                WHERE pvq.product_id = p.id AND pvq.is_active = TRUE AND pvq.sku ILIKE $1
            )
          )
        GROUP BY p.id, b.name
        ORDER BY p.is_featured DESC, p.created_at DESC
        LIMIT 5
        "#,
    )
    .bind(pattern)
    .fetch_all(pool)
    .await?;

    Ok(rows)
}

#[derive(sqlx::FromRow)]
struct ProductDetailRow {
    id: Uuid,
    name: String,
    slug: String,
    short_description: Option<String>,
    description: Option<String>,
    specifications: serde_json::Value,
    thumbnail_url: String,
    is_featured: bool,
    category_id: Uuid,
    category_name: String,
    category_slug: String,
    brand_id: Uuid,
    brand_name: String,
    brand_slug: String,
    created_at: DateTime<Utc>,
}

pub async fn get_product_by_slug(pool: &PgPool, slug: &str) -> Result<ProductDetailDto, AppError> {
    let row = sqlx::query_as::<_, ProductDetailRow>(
        r#"
        SELECT
            p.id, p.name, p.slug, p.short_description, p.description,
            p.specifications, p.thumbnail_url, p.is_featured, p.created_at,
            c.id AS category_id, c.name AS category_name, c.slug AS category_slug,
            b.id AS brand_id, b.name AS brand_name, b.slug AS brand_slug
        FROM products p
        INNER JOIN categories c ON c.id = p.category_id AND c.is_active = TRUE
        INNER JOIN brands b ON b.id = p.brand_id
        WHERE p.slug = $1 AND p.is_active = TRUE
        "#,
    )
    .bind(slug)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| AppError::NotFound("Không tìm thấy sản phẩm.".to_string()))?;

    let images = sqlx::query_as::<_, ProductImageDto>(
        r#"
        SELECT id, variant_id, image_url, alt_text, display_order, is_primary
        FROM product_images
        WHERE product_id = $1
        ORDER BY is_primary DESC, display_order ASC
        "#,
    )
    .bind(row.id)
    .fetch_all(pool)
    .await?;

    let variants = sqlx::query_as::<_, ProductVariantDto>(
        r#"
        SELECT id, sku, color, configuration, original_price, sale_price, stock_quantity, is_active
        FROM product_variants
        WHERE product_id = $1 AND is_active = TRUE
        ORDER BY sale_price ASC, sku ASC
        "#,
    )
    .bind(row.id)
    .fetch_all(pool)
    .await?;

    let specifications: Vec<ProductSpecItem> =
        serde_json::from_value(row.specifications).unwrap_or_default();

    Ok(ProductDetailDto {
        id: row.id,
        name: row.name,
        slug: row.slug,
        short_description: row.short_description,
        description: row.description,
        thumbnail_url: row.thumbnail_url,
        is_featured: row.is_featured,
        category: CategoryBriefDto {
            id: row.category_id,
            name: row.category_name,
            slug: row.category_slug,
        },
        brand: BrandBriefDto {
            id: row.brand_id,
            name: row.brand_name,
            slug: row.brand_slug,
        },
        specifications,
        images,
        variants,
        created_at: row.created_at,
    })
}

pub async fn validate_variants(
    pool: &PgPool,
    variant_ids: Vec<Uuid>,
) -> Result<Vec<ValidatedVariantDto>, AppError> {
    if variant_ids.is_empty() {
        return Ok(vec![]);
    }
    if variant_ids.len() > 100 {
        return Err(AppError::invalid_input(
            "Chỉ có thể kiểm tra tối đa 100 biến thể trong một yêu cầu.",
        ));
    }

    let rows = sqlx::query_as::<_, ValidatedVariantDto>(
        r#"
        SELECT
            pv.id AS variant_id,
            p.id AS product_id,
            p.name AS product_name,
            p.slug,
            p.thumbnail_url,
            pv.sku,
            pv.color,
            pv.configuration,
            pv.original_price,
            pv.sale_price,
            pv.stock_quantity,
            (p.is_active AND c.is_active AND pv.is_active AND pv.stock_quantity > 0) AS is_available
        FROM product_variants pv
        INNER JOIN products p ON p.id = pv.product_id
        INNER JOIN categories c ON c.id = p.category_id
        WHERE pv.id = ANY($1)
        "#,
    )
    .bind(&variant_ids)
    .fetch_all(pool)
    .await?;

    Ok(rows)
}
