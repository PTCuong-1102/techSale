use super::dto::{
    AddCartItemRequest, CartDto, CartItemDto, MergeCartRequest, MergeCartResponse,
    UpdateCartItemRequest,
};
use crate::error::{AppError, ErrorDetail};
use sqlx::PgPool;
use uuid::Uuid;

async fn ensure_user_cart_id(pool: &PgPool, user_id: Uuid) -> Result<Uuid, AppError> {
    let existing: Option<(Uuid,)> = sqlx::query_as("SELECT id FROM carts WHERE user_id = $1")
        .bind(user_id)
        .fetch_optional(pool)
        .await?;
    if let Some((id,)) = existing {
        return Ok(id);
    }
    let created: (Uuid,) = sqlx::query_as(
        "INSERT INTO carts (user_id) VALUES ($1) ON CONFLICT (user_id) DO UPDATE SET updated_at = NOW() RETURNING id",
    )
    .bind(user_id)
    .fetch_one(pool)
    .await?;
    Ok(created.0)
}

pub async fn get_cart(pool: &PgPool, user_id: Uuid) -> Result<CartDto, AppError> {
    let cart_id = ensure_user_cart_id(pool, user_id).await?;
    get_cart_by_id(pool, cart_id).await
}

async fn get_cart_by_id(pool: &PgPool, cart_id: Uuid) -> Result<CartDto, AppError> {
    let items = sqlx::query_as::<_, CartItemDto>(
        r#"
        SELECT
            ci.variant_id,
            p.id AS product_id,
            p.name AS product_name,
            p.slug,
            p.thumbnail_url,
            pv.sku,
            pv.color,
            pv.configuration,
            pv.original_price,
            pv.sale_price,
            ci.quantity,
            pv.stock_quantity,
            (p.is_active AND c.is_active AND pv.is_active AND pv.stock_quantity > 0) AS is_available,
            (pv.sale_price * ci.quantity::bigint) AS line_total
        FROM cart_items ci
        INNER JOIN product_variants pv ON pv.id = ci.variant_id
        INNER JOIN products p ON p.id = pv.product_id
        INNER JOIN categories c ON c.id = p.category_id
        WHERE ci.cart_id = $1
        ORDER BY ci.created_at ASC
        "#,
    )
    .bind(cart_id)
    .fetch_all(pool)
    .await?;

    let mut subtotal: i64 = 0;
    let mut total_items: i64 = 0;
    let mut has_unavailable = false;

    for item in &items {
        if item.is_available && item.quantity <= item.stock_quantity {
            subtotal += item.line_total;
        } else {
            has_unavailable = true;
        }
        total_items += item.quantity as i64;
    }

    Ok(CartDto {
        items,
        subtotal,
        total_items,
        has_unavailable_items: has_unavailable,
    })
}

#[derive(sqlx::FromRow)]
struct VariantCheckRow {
    sku: String,
    product_name: String,
    color: Option<String>,
    configuration: Option<String>,
    stock_quantity: i32,
    is_available: bool,
}

async fn fetch_variant_check(
    pool: &PgPool,
    variant_id: Uuid,
) -> Result<VariantCheckRow, AppError> {
    sqlx::query_as::<_, VariantCheckRow>(
        r#"
        SELECT
            pv.sku,
            p.name AS product_name,
            pv.color,
            pv.configuration,
            pv.stock_quantity,
            (p.is_active AND c.is_active AND pv.is_active) AS is_available
        FROM product_variants pv
        INNER JOIN products p ON p.id = pv.product_id
        INNER JOIN categories c ON c.id = p.category_id
        WHERE pv.id = $1
        "#,
    )
    .bind(variant_id)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| AppError::NotFound("Không tìm thấy biến thể sản phẩm.".to_string()))
}

pub async fn add_item(
    pool: &PgPool,
    user_id: Uuid,
    req: AddCartItemRequest,
) -> Result<CartDto, AppError> {
    let cart_id = ensure_user_cart_id(pool, user_id).await?;
    let variant = fetch_variant_check(pool, req.variant_id).await?;
    if !variant.is_available || variant.stock_quantity <= 0 {
        return Err(AppError::insufficient_stock(
            format!("Sản phẩm {} ({}) hiện đã hết hàng hoặc ngừng kinh doanh.", variant.product_name, variant.sku),
            vec![ErrorDetail {
                field: "variant_id".to_string(),
                reason: "out of stock".to_string(),
            }],
        ));
    }

    let existing_qty: Option<(i32,)> = sqlx::query_as(
        "SELECT quantity FROM cart_items WHERE cart_id = $1 AND variant_id = $2",
    )
    .bind(cart_id)
    .bind(req.variant_id)
    .fetch_optional(pool)
    .await?;

    let new_qty = existing_qty.map(|x| x.0).unwrap_or(0) + req.quantity;
    if new_qty > variant.stock_quantity {
        return Err(AppError::insufficient_stock(
            format!(
                "Biến thể {} chỉ còn {} sản phẩm trong kho.",
                variant.sku, variant.stock_quantity
            ),
            vec![ErrorDetail {
                field: "quantity".to_string(),
                reason: format!("requested {}, available {}", new_qty, variant.stock_quantity),
            }],
        ));
    }

    sqlx::query(
        r#"
        INSERT INTO cart_items (cart_id, variant_id, quantity)
        VALUES ($1, $2, $3)
        ON CONFLICT (cart_id, variant_id)
        DO UPDATE SET quantity = EXCLUDED.quantity, updated_at = NOW()
        "#,
    )
    .bind(cart_id)
    .bind(req.variant_id)
    .bind(new_qty)
    .execute(pool)
    .await?;

    get_cart_by_id(pool, cart_id).await
}

pub async fn update_item(
    pool: &PgPool,
    user_id: Uuid,
    variant_id: Uuid,
    req: UpdateCartItemRequest,
) -> Result<CartDto, AppError> {
    let cart_id = ensure_user_cart_id(pool, user_id).await?;
    let variant = fetch_variant_check(pool, variant_id).await?;
    if !variant.is_available || variant.stock_quantity <= 0 {
        return Err(AppError::insufficient_stock(
            format!("Biến thể {} hiện đã hết hàng.", variant.sku),
            vec![],
        ));
    }
    if req.quantity > variant.stock_quantity {
        return Err(AppError::insufficient_stock(
            format!(
                "Biến thể {} chỉ còn {} sản phẩm trong kho.",
                variant.sku, variant.stock_quantity
            ),
            vec![ErrorDetail {
                field: "quantity".to_string(),
                reason: format!("requested {}, available {}", req.quantity, variant.stock_quantity),
            }],
        ));
    }

    let res = sqlx::query(
        "UPDATE cart_items SET quantity = $1, updated_at = NOW() WHERE cart_id = $2 AND variant_id = $3",
    )
    .bind(req.quantity)
    .bind(cart_id)
    .bind(variant_id)
    .execute(pool)
    .await?;

    if res.rows_affected() == 0 {
        return Err(AppError::NotFound("Sản phẩm không có trong giỏ hàng.".to_string()));
    }

    get_cart_by_id(pool, cart_id).await
}

pub async fn delete_item(
    pool: &PgPool,
    user_id: Uuid,
    variant_id: Uuid,
) -> Result<CartDto, AppError> {
    let cart_id = ensure_user_cart_id(pool, user_id).await?;
    sqlx::query("DELETE FROM cart_items WHERE cart_id = $1 AND variant_id = $2")
        .bind(cart_id)
        .bind(variant_id)
        .execute(pool)
        .await?;
    get_cart_by_id(pool, cart_id).await
}

pub async fn merge_cart(
    pool: &PgPool,
    user_id: Uuid,
    req: MergeCartRequest,
) -> Result<MergeCartResponse, AppError> {
    if req.items.len() > 100 {
        return Err(AppError::invalid_input(
            "Giỏ hàng tạm chỉ được chứa tối đa 100 sản phẩm.",
        ));
    }

    let cart_id = ensure_user_cart_id(pool, user_id).await?;
    let mut warnings = Vec::new();
    let mut tx = pool.begin().await?;

    for item in req.items {
        if item.quantity <= 0 {
            continue;
        }
        let variant = sqlx::query_as::<_, VariantCheckRow>(
            r#"
            SELECT
                pv.sku,
                p.name AS product_name,
                pv.color,
                pv.configuration,
                pv.stock_quantity,
                (p.is_active AND c.is_active AND pv.is_active) AS is_available
            FROM product_variants pv
            INNER JOIN products p ON p.id = pv.product_id
            INNER JOIN categories c ON c.id = p.category_id
            WHERE pv.id = $1
            "#,
        )
        .bind(item.variant_id)
        .fetch_optional(&mut *tx)
        .await?;

        let Some(v) = variant else {
            continue;
        };

        let label = match (&v.configuration, &v.color) {
            (Some(cfg), Some(clr)) => format!("{} ({} - {})", v.product_name, cfg, clr),
            (Some(cfg), None) => format!("{} ({})", v.product_name, cfg),
            (None, Some(clr)) => format!("{} ({})", v.product_name, clr),
            (None, None) => v.product_name.clone(),
        };

        if !v.is_available || v.stock_quantity <= 0 {
            warnings.push(format!(
                "{label} đã hết hàng hoặc ngừng kinh doanh nên không được thêm vào giỏ."
            ));
            continue;
        }

        let current_qty: i32 = sqlx::query_scalar(
            "SELECT quantity FROM cart_items WHERE cart_id = $1 AND variant_id = $2",
        )
        .bind(cart_id)
        .bind(item.variant_id)
        .fetch_optional(&mut *tx)
        .await?
        .unwrap_or(0);

        let desired = current_qty + item.quantity;
        let final_qty = desired.min(v.stock_quantity);
        if final_qty < desired {
            warnings.push(format!(
                "Số lượng {label} đã được điều chỉnh về {final_qty} do giới hạn tồn kho."
            ));
        }

        if final_qty > 0 {
            sqlx::query(
                r#"
                INSERT INTO cart_items (cart_id, variant_id, quantity)
                VALUES ($1, $2, $3)
                ON CONFLICT (cart_id, variant_id)
                DO UPDATE SET quantity = EXCLUDED.quantity, updated_at = NOW()
                "#,
            )
            .bind(cart_id)
            .bind(item.variant_id)
            .bind(final_qty)
            .execute(&mut *tx)
            .await?;
        }
    }

    tx.commit().await?;
    let cart = get_cart_by_id(pool, cart_id).await?;
    Ok(MergeCartResponse {
        data: cart,
        warnings,
    })
}
