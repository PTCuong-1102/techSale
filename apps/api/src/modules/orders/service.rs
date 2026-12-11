use super::dto::{
    CancelOrderRequest, CancelOrderResponse, CreateOrderRequest, CreateOrderResponse,
    OrderDetailDto, OrderItemDto, OrderStatusPollDto, OrderSummaryDto, ShippingAddressSnapshot,
    UserOrdersQuery,
};
use crate::{
    common::{
        OrderStatus, PaginatedResponse, PaymentMethod, PaymentStatus, TransactionStatus,
        calculate_shipping_fee, generate_order_code, generate_payment_ref,
        ONLINE_EXPIRATION_MINUTES,
    },
    config::AppState,
    error::{AppError, ErrorDetail},
    providers::{mailer::OrderConfirmationEmail, payment::CreatePaymentLinkRequest},
};
use chrono::{DateTime, Duration, Utc};
use sqlx::{PgPool, Postgres, Transaction};
use uuid::Uuid;

#[derive(sqlx::FromRow)]
struct AddressRow {
    recipient_name: String,
    phone: String,
    province: String,
    district: String,
    ward: String,
    street_address: String,
}

#[derive(sqlx::FromRow)]
struct CartCheckoutRow {
    variant_id: Uuid,
    quantity: i32,
}

#[derive(sqlx::FromRow)]
struct DeductedVariantRow {
    id: Uuid,
    sale_price: i64,
    sku: String,
    color: Option<String>,
    configuration: Option<String>,
    product_name: String,
}

#[derive(sqlx::FromRow)]
struct VariantLookupRow {
    sku: String,
    stock_quantity: i32,
}

pub async fn restock_order_items_tx(
    tx: &mut Transaction<'_, Postgres>,
    order_id: Uuid,
) -> Result<(), AppError> {
    let items: Vec<(Option<Uuid>, i32)> =
        sqlx::query_as("SELECT variant_id, quantity FROM order_items WHERE order_id = $1")
            .bind(order_id)
            .fetch_all(&mut **tx)
            .await?;

    for (variant_id_opt, qty) in items {
        if let Some(variant_id) = variant_id_opt {
            sqlx::query(
                "UPDATE product_variants SET stock_quantity = stock_quantity + $1, updated_at = NOW() WHERE id = $2",
            )
            .bind(qty)
            .bind(variant_id)
            .execute(&mut **tx)
            .await?;
        }
    }
    Ok(())
}

/// Shared atomic transition + restock helper.
/// Returns `Ok(true)` if the row matched `allowed_from` and transitioned, `Ok(false)` otherwise.
/// When `forbid_when_paid` is set, orders already paid are never cancelled (they need a refund flow).
pub async fn atomic_cancel_and_restock_tx(
    tx: &mut Transaction<'_, Postgres>,
    order_id: Uuid,
    allowed_from: &[&str],
    cancel_reason: Option<&str>,
    user_filter: Option<Uuid>,
    forbid_when_paid: bool,
) -> Result<bool, AppError> {
    let updated: Option<(Uuid,)> = if let Some(uid) = user_filter {
        sqlx::query_as(
            r#"
            UPDATE orders
            SET order_status = 'CANCELLED',
                cancel_reason = COALESCE($1, cancel_reason),
                updated_at = NOW()
            WHERE id = $2
              AND user_id = $3
              AND order_status::text = ANY($4)
              AND (NOT $5 OR payment_status <> 'PAID')
            RETURNING id
            "#,
        )
        .bind(cancel_reason)
        .bind(order_id)
        .bind(uid)
        .bind(allowed_from)
        .bind(forbid_when_paid)
        .fetch_optional(&mut **tx)
        .await?
    } else {
        sqlx::query_as(
            r#"
            UPDATE orders
            SET order_status = 'CANCELLED',
                cancel_reason = COALESCE($1, cancel_reason),
                updated_at = NOW()
            WHERE id = $2
              AND order_status::text = ANY($3)
              AND (NOT $4 OR payment_status <> 'PAID')
            RETURNING id
            "#,
        )
        .bind(cancel_reason)
        .bind(order_id)
        .bind(allowed_from)
        .bind(forbid_when_paid)
        .fetch_optional(&mut **tx)
        .await?
    };

    if updated.is_none() {
        return Ok(false);
    }

    restock_order_items_tx(tx, order_id).await?;
    Ok(true)
}

pub async fn cancel_and_restock_pool(
    pool: &PgPool,
    order_id: Uuid,
    reason: &str,
) -> Result<bool, AppError> {
    let mut tx = pool.begin().await?;
    let ok = atomic_cancel_and_restock_tx(
        &mut tx,
        order_id,
        &["PENDING", "CONFIRMED"],
        Some(reason),
        None,
        false,
    )
    .await?;
    tx.commit().await?;
    Ok(ok)
}

pub async fn create_order(
    state: &AppState,
    user_id: Uuid,
    user_email: String,
    req: CreateOrderRequest,
) -> Result<CreateOrderResponse, AppError> {
    let addr = sqlx::query_as::<_, AddressRow>(
        r#"
        SELECT recipient_name, phone, province, district, ward, street_address
        FROM addresses
        WHERE id = $1 AND user_id = $2
        "#,
    )
    .bind(req.address_id)
    .bind(user_id)
    .fetch_optional(&state.pool)
    .await?
    .ok_or_else(|| AppError::NotFound("Không tìm thấy địa chỉ giao hàng.".to_string()))?;

    let snapshot = ShippingAddressSnapshot {
        recipient_name: addr.recipient_name,
        phone: addr.phone,
        province: addr.province,
        district: addr.district,
        ward: addr.ward,
        street_address: addr.street_address,
    };
    let snapshot_json = serde_json::to_value(&snapshot)
        .map_err(|e| AppError::Internal(format!("Serialize snapshot failed: {e}")))?;

    let mut tx = state.pool.begin().await?;

    let cart_id: Option<Uuid> = sqlx::query_scalar("SELECT id FROM carts WHERE user_id = $1")
        .bind(user_id)
        .fetch_optional(&mut *tx)
        .await?;

    let Some(cart_id) = cart_id else {
        return Err(AppError::empty_cart());
    };

    // Order by variant_id deterministically to avoid lock-order deadlocks
    let cart_items = sqlx::query_as::<_, CartCheckoutRow>(
        r#"
        SELECT variant_id, quantity
        FROM cart_items
        WHERE cart_id = $1
        ORDER BY variant_id ASC
        "#,
    )
    .bind(cart_id)
    .fetch_all(&mut *tx)
    .await?;

    if cart_items.is_empty() {
        return Err(AppError::empty_cart());
    }

    struct PreparedOrderItem {
        variant_id: Uuid,
        product_name: String,
        variant_name: Option<String>,
        sku: String,
        unit_price: i64,
        quantity: i32,
        line_total: i64,
    }

    let mut prepared_items = Vec::with_capacity(cart_items.len());
    let mut subtotal: i64 = 0;

    for ci in &cart_items {
        let deducted = sqlx::query_as::<_, DeductedVariantRow>(
            r#"
            UPDATE product_variants pv
            SET stock_quantity = pv.stock_quantity - $1,
                updated_at = NOW()
            FROM products p
            INNER JOIN categories c ON c.id = p.category_id
            WHERE pv.id = $2
              AND pv.product_id = p.id
              AND pv.is_active = TRUE
              AND p.is_active = TRUE
              AND c.is_active = TRUE
              AND pv.stock_quantity >= $1
            RETURNING pv.id, pv.sale_price, pv.sku, pv.color, pv.configuration, p.name AS product_name
            "#,
        )
        .bind(ci.quantity)
        .bind(ci.variant_id)
        .fetch_optional(&mut *tx)
        .await?;

        let Some(dv) = deducted else {
            let info = sqlx::query_as::<_, VariantLookupRow>(
                "SELECT sku, stock_quantity FROM product_variants WHERE id = $1",
            )
            .bind(ci.variant_id)
            .fetch_optional(&mut *tx)
            .await?;
            tx.rollback().await?;

            let (sku, avail) = info
                .map(|v| (v.sku, v.stock_quantity))
                .unwrap_or_else(|| ("SKU".to_string(), 0));
            return Err(AppError::insufficient_stock(
                format!(
                    "Biến thể {sku} chỉ còn {avail} sản phẩm trong kho hoặc đã ngừng kinh doanh."
                ),
                vec![ErrorDetail {
                    field: "variant_id".to_string(),
                    reason: format!("requested {}, available {}", ci.quantity, avail),
                }],
            ));
        };

        let variant_name = match (&dv.configuration, &dv.color) {
            (Some(cfg), Some(clr)) => Some(format!("{cfg} - {clr}")),
            (Some(cfg), None) => Some(cfg.clone()),
            (None, Some(clr)) => Some(clr.clone()),
            (None, None) => None,
        };
        let line_total = dv.sale_price * (ci.quantity as i64);
        subtotal += line_total;

        prepared_items.push(PreparedOrderItem {
            variant_id: dv.id,
            product_name: dv.product_name,
            variant_name,
            sku: dv.sku,
            unit_price: dv.sale_price,
            quantity: ci.quantity,
            line_total,
        });
    }

    let shipping_fee = calculate_shipping_fee(subtotal);
    let total_amount = subtotal + shipping_fee;
    let expires_at: Option<DateTime<Utc>> = if req.payment_method == PaymentMethod::Online {
        Some(Utc::now() + Duration::minutes(ONLINE_EXPIRATION_MINUTES))
    } else {
        None
    };

    let note = req
        .note
        .map(|n| n.trim().to_string())
        .filter(|n| !n.is_empty());

    // Insert order with unique order_code retry
    let mut order_id_opt = None;
    let mut order_code = String::new();
    let mut payment_ref: Option<i64> = None;

    for _ in 0..5 {
        let candidate_code = generate_order_code();
        let candidate_ref = if req.payment_method == PaymentMethod::Online {
            Some(generate_payment_ref())
        } else {
            None
        };

        let res: Result<(Uuid,), sqlx::Error> = sqlx::query_as(
            r#"
            INSERT INTO orders (
                order_code, payment_ref, user_id, order_status, payment_method, payment_status,
                subtotal, shipping_fee, total_amount, shipping_address_snapshot, note, expires_at
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
            RETURNING id
            "#,
        )
        .bind(&candidate_code)
        .bind(candidate_ref)
        .bind(user_id)
        .bind(OrderStatus::Pending)
        .bind(req.payment_method)
        .bind(PaymentStatus::Unpaid)
        .bind(subtotal)
        .bind(shipping_fee)
        .bind(total_amount)
        .bind(&snapshot_json)
        .bind(&note)
        .bind(expires_at)
        .fetch_one(&mut *tx)
        .await;

        match res {
            Ok((id,)) => {
                order_id_opt = Some(id);
                order_code = candidate_code;
                payment_ref = candidate_ref;
                break;
            }
            Err(sqlx::Error::Database(ref db_err))
                if db_err.code().as_deref() == Some("23505") =>
            {
                continue;
            }
            Err(e) => return Err(e.into()),
        }
    }

    let order_id = order_id_opt
        .ok_or_else(|| AppError::Internal("Không thể sinh mã đơn hàng duy nhất.".to_string()))?;

    for item in &prepared_items {
        sqlx::query(
            r#"
            INSERT INTO order_items (
                order_id, variant_id, product_name_snapshot, variant_name_snapshot,
                sku_snapshot, unit_price, quantity, line_total
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            "#,
        )
        .bind(order_id)
        .bind(item.variant_id)
        .bind(&item.product_name)
        .bind(&item.variant_name)
        .bind(&item.sku)
        .bind(item.unit_price)
        .bind(item.quantity)
        .bind(item.line_total)
        .execute(&mut *tx)
        .await?;
    }

    let variant_ids: Vec<Uuid> = prepared_items.iter().map(|i| i.variant_id).collect();
    sqlx::query("DELETE FROM cart_items WHERE cart_id = $1 AND variant_id = ANY($2)")
        .bind(cart_id)
        .bind(&variant_ids)
        .execute(&mut *tx)
        .await?;

    tx.commit().await?;

    if req.payment_method == PaymentMethod::Cod {
        let mailer = state.mailer.clone();
        let email_msg = OrderConfirmationEmail {
            to: user_email,
            customer_name: snapshot.recipient_name,
            order_code: order_code.clone(),
            total_amount,
            payment_method: "COD".to_string(),
        };
        tokio::spawn(async move {
            mailer.send_order_confirmation(email_msg).await;
        });

        return Ok(CreateOrderResponse {
            order_id,
            order_code,
            order_status: OrderStatus::Pending,
            payment_method: PaymentMethod::Cod,
            payment_status: PaymentStatus::Unpaid,
            total_amount,
            payment_url: None,
            expires_at: None,
        });
    }

    // ONLINE payment link creation
    let link_res = state
        .payment
        .create_link(CreatePaymentLinkRequest {
            order_code: order_code.clone(),
            payment_ref: payment_ref.unwrap_or_else(generate_payment_ref),
            amount: total_amount,
            description: format!("Thanh toan {order_code}"),
        })
        .await;

    match link_res {
        Ok(link) => {
            sqlx::query(
                r#"
                INSERT INTO payment_transactions (order_id, provider, amount, status)
                VALUES ($1, $2, $3, $4)
                "#,
            )
            .bind(order_id)
            .bind(&link.provider_name)
            .bind(total_amount)
            .bind(TransactionStatus::Pending)
            .execute(&state.pool)
            .await?;

            Ok(CreateOrderResponse {
                order_id,
                order_code,
                order_status: OrderStatus::Pending,
                payment_method: PaymentMethod::Online,
                payment_status: PaymentStatus::Unpaid,
                total_amount,
                payment_url: Some(link.payment_url),
                expires_at,
            })
        }
        Err(err) => {
            let _ = cancel_and_restock_pool(
                &state.pool,
                order_id,
                "Lỗi tạo liên kết thanh toán Online",
            )
            .await;
            Err(err)
        }
    }
}

#[derive(sqlx::FromRow)]
struct OrderRow {
    id: Uuid,
    order_code: String,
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

pub async fn list_user_orders(
    pool: &PgPool,
    user_id: Uuid,
    query: UserOrdersQuery,
) -> Result<PaginatedResponse<OrderSummaryDto>, AppError> {
    let page = query.page.unwrap_or(1).max(1);
    let limit = query.limit.unwrap_or(10).clamp(1, 50);
    let offset = (page - 1) * limit;

    let total: (i64,) = if let Some(status) = query.status {
        sqlx::query_as("SELECT COUNT(*) FROM orders WHERE user_id = $1 AND order_status = $2")
            .bind(user_id)
            .bind(status)
            .fetch_one(pool)
            .await?
    } else {
        sqlx::query_as("SELECT COUNT(*) FROM orders WHERE user_id = $1")
            .bind(user_id)
            .fetch_one(pool)
            .await?
    };

    let orders: Vec<OrderRow> = if let Some(status) = query.status {
        sqlx::query_as(
            r#"
            SELECT id, order_code, order_status, payment_method, payment_status,
                   subtotal, shipping_fee, total_amount, shipping_address_snapshot,
                   note, cancel_reason, expires_at, created_at, updated_at
            FROM orders
            WHERE user_id = $1 AND order_status = $2
            ORDER BY created_at DESC
            LIMIT $3 OFFSET $4
            "#,
        )
        .bind(user_id)
        .bind(status)
        .bind(limit)
        .bind(offset)
        .fetch_all(pool)
        .await?
    } else {
        sqlx::query_as(
            r#"
            SELECT id, order_code, order_status, payment_method, payment_status,
                   subtotal, shipping_fee, total_amount, shipping_address_snapshot,
                   note, cancel_reason, expires_at, created_at, updated_at
            FROM orders
            WHERE user_id = $1
            ORDER BY created_at DESC
            LIMIT $2 OFFSET $3
            "#,
        )
        .bind(user_id)
        .bind(limit)
        .bind(offset)
        .fetch_all(pool)
        .await?
    };

    let order_ids: Vec<Uuid> = orders.iter().map(|o| o.id).collect();
    let mut items_by_order: std::collections::HashMap<Uuid, Vec<OrderItemDto>> =
        std::collections::HashMap::new();
    if !order_ids.is_empty() {
        #[derive(sqlx::FromRow)]
        struct OrderItemRow {
            id: Uuid,
            order_id: Uuid,
            variant_id: Option<Uuid>,
            product_name_snapshot: String,
            variant_name_snapshot: Option<String>,
            sku_snapshot: String,
            unit_price: i64,
            quantity: i32,
            line_total: i64,
        }

        let rows = sqlx::query_as::<_, OrderItemRow>(
            r#"
            SELECT id, order_id, variant_id, product_name_snapshot, variant_name_snapshot,
                   sku_snapshot, unit_price, quantity, line_total
            FROM order_items
            WHERE order_id = ANY($1)
            ORDER BY order_id, id
            "#,
        )
        .bind(&order_ids)
        .fetch_all(pool)
        .await?;

        for row in rows {
            items_by_order
                .entry(row.order_id)
                .or_default()
                .push(OrderItemDto {
                    id: row.id,
                    variant_id: row.variant_id,
                    product_name_snapshot: row.product_name_snapshot,
                    variant_name_snapshot: row.variant_name_snapshot,
                    sku_snapshot: row.sku_snapshot,
                    unit_price: row.unit_price,
                    quantity: row.quantity,
                    line_total: row.line_total,
                });
        }
    }

    let mut summaries = Vec::with_capacity(orders.len());
    for o in orders {
        let items = items_by_order.remove(&o.id).unwrap_or_default();

        let items_count = items.iter().map(|i| i.quantity as i64).sum();
        let preview_items = items.into_iter().take(2).collect();

        summaries.push(OrderSummaryDto {
            id: o.id,
            order_code: o.order_code,
            order_status: o.order_status,
            payment_method: o.payment_method,
            payment_status: o.payment_status,
            subtotal: o.subtotal,
            shipping_fee: o.shipping_fee,
            total_amount: o.total_amount,
            items_count,
            preview_items,
            created_at: o.created_at,
        });
    }

    Ok(PaginatedResponse::new(summaries, page, limit, total.0))
}

pub async fn get_user_order(
    pool: &PgPool,
    user_id: Uuid,
    order_id: Uuid,
) -> Result<OrderDetailDto, AppError> {
    let o = sqlx::query_as::<_, OrderRow>(
        r#"
        SELECT id, order_code, order_status, payment_method, payment_status,
               subtotal, shipping_fee, total_amount, shipping_address_snapshot,
               note, cancel_reason, expires_at, created_at, updated_at
        FROM orders
        WHERE id = $1 AND user_id = $2
        "#,
    )
    .bind(order_id)
    .bind(user_id)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| AppError::NotFound("Không tìm thấy đơn hàng.".to_string()))?;

    let items = sqlx::query_as::<_, OrderItemDto>(
        r#"
        SELECT id, variant_id, product_name_snapshot, variant_name_snapshot,
               sku_snapshot, unit_price, quantity, line_total
        FROM order_items
        WHERE order_id = $1
        "#,
    )
    .bind(o.id)
    .fetch_all(pool)
    .await?;

    let shipping_address_snapshot: ShippingAddressSnapshot =
        serde_json::from_value(o.shipping_address_snapshot).map_err(|e| {
            AppError::Internal(format!("Invalid shipping_address_snapshot JSON: {e}"))
        })?;

    Ok(OrderDetailDto {
        id: o.id,
        order_code: o.order_code,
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
    })
}

pub async fn get_order_status_by_code(
    pool: &PgPool,
    user_id: Uuid,
    order_code: &str,
) -> Result<OrderStatusPollDto, AppError> {
    let row = sqlx::query_as::<_, OrderStatusPollDto>(
        r#"
        SELECT id AS order_id, order_code, order_status, payment_method, payment_status, total_amount
        FROM orders
        WHERE order_code = $1 AND user_id = $2
        "#,
    )
    .bind(order_code)
    .bind(user_id)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| AppError::NotFound("Không tìm thấy đơn hàng.".to_string()))?;
    Ok(row)
}

pub async fn cancel_user_order(
    pool: &PgPool,
    user_id: Uuid,
    order_id: Uuid,
    req: CancelOrderRequest,
) -> Result<CancelOrderResponse, AppError> {
    let reason = req
        .cancel_reason
        .map(|r| r.trim().to_string())
        .filter(|r| !r.is_empty())
        .unwrap_or_else(|| "Khách hàng yêu cầu hủy đơn".to_string());

    let mut tx = pool.begin().await?;
    let exists: Option<(OrderStatus, PaymentStatus)> = sqlx::query_as(
        "SELECT order_status, payment_status FROM orders WHERE id = $1 AND user_id = $2",
    )
    .bind(order_id)
    .bind(user_id)
    .fetch_optional(&mut *tx)
    .await?;

    let Some((_current_status, current_payment_status)) = exists else {
        return Err(AppError::NotFound("Không tìm thấy đơn hàng.".to_string()));
    };

    // An order already paid must never be cancelled directly: stock would be
    // restocked while the customer's money stays with the shop. The refund
    // flow (admin) has to handle it explicitly.
    if current_payment_status == PaymentStatus::Paid {
        tx.rollback().await?;
        return Err(AppError::Conflict {
            code: "ORDER_ALREADY_PAID",
            message: "Đơn hàng đã được thanh toán nên không thể hủy trực tiếp. Vui lòng liên hệ bộ phận hỗ trợ để được hoàn tiền.".to_string(),
            details: vec![],
        });
    }

    let ok = atomic_cancel_and_restock_tx(
        &mut tx,
        order_id,
        &["PENDING"],
        Some(&reason),
        Some(user_id),
        true,
    )
    .await?;

    if !ok {
        tx.rollback().await?;
        return Err(AppError::invalid_status_transition(
            "Đơn hàng đã được xác nhận, đã thanh toán hoặc đã hủy trước đó, không thể hủy.",
        ));
    }

    tx.commit().await?;
    Ok(CancelOrderResponse {
        id: order_id,
        order_status: OrderStatus::Cancelled,
        cancel_reason: Some(reason),
    })
}
