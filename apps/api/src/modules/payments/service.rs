use crate::{
    common::{OrderStatus, PaymentStatus, TransactionStatus},
    config::AppState,
    error::AppError,
    providers::{
        mailer::OrderConfirmationEmail,
        payment::{MockPaymentProvider, WebhookEvent, WebhookPaymentStatus},
    },
};
use http::HeaderMap;
use serde_json::Value;
use uuid::Uuid;

#[derive(sqlx::FromRow)]
struct OrderWebhookRow {
    id: Uuid,
    order_code: String,
    order_status: OrderStatus,
    payment_status: PaymentStatus,
    total_amount: i64,
    shipping_address_snapshot: Value,
    user_email: String,
}

pub async fn process_webhook(state: &AppState, event: WebhookEvent) -> Result<(), AppError> {
    let mut tx = state.pool.begin().await?;

    // 1. Idempotency check inside transaction
    let existing_status: Option<(TransactionStatus,)> = sqlx::query_as(
        "SELECT status FROM payment_transactions WHERE provider_tx_id = $1 FOR UPDATE",
    )
    .bind(&event.provider_tx_id)
    .fetch_optional(&mut *tx)
    .await?;

    if matches!(existing_status, Some((TransactionStatus::Success,))) {
        tx.rollback().await?;
        return Ok(());
    }

    let order_opt = if let Some(ref code) = event.order_code {
        sqlx::query_as::<_, OrderWebhookRow>(
            r#"
            SELECT o.id, o.order_code, o.order_status, o.payment_status, o.total_amount,
                   o.shipping_address_snapshot, u.email AS user_email
            FROM orders o
            INNER JOIN users u ON u.id = o.user_id
            WHERE o.order_code = $1
            FOR UPDATE OF o
            "#,
        )
        .bind(code)
        .fetch_optional(&mut *tx)
        .await?
    } else if let Some(pref) = event.payment_ref {
        sqlx::query_as::<_, OrderWebhookRow>(
            r#"
            SELECT o.id, o.order_code, o.order_status, o.payment_status, o.total_amount,
                   o.shipping_address_snapshot, u.email AS user_email
            FROM orders o
            INNER JOIN users u ON u.id = o.user_id
            WHERE o.payment_ref = $1
            FOR UPDATE OF o
            "#,
        )
        .bind(pref)
        .fetch_optional(&mut *tx)
        .await?
    } else {
        None
    };

    let Some(order) = order_opt else {
        tx.rollback().await?;
        return Err(AppError::NotFound(
            "Không tìm thấy đơn hàng tương ứng với webhook.".to_string(),
        ));
    };

    if event.amount != order.total_amount {
        tx.rollback().await?;
        return Err(AppError::invalid_input(format!(
            "Số tiền giao dịch ({}) không khớp với đơn hàng ({}).",
            event.amount, order.total_amount
        )));
    }

    let tx_status = match event.status {
        WebhookPaymentStatus::Success => TransactionStatus::Success,
        WebhookPaymentStatus::Failed => TransactionStatus::Failed,
    };

    let needs_review = event.status == WebhookPaymentStatus::Success
        && matches!(
            order.order_status,
            OrderStatus::Cancelled | OrderStatus::Returned
        );

    let updated_existing = sqlx::query(
        r#"
        UPDATE payment_transactions
        SET provider_tx_id = $1,
            status = $2,
            needs_review = $3,
            raw_webhook_payload = $4,
            updated_at = NOW()
        WHERE id = (
            SELECT id FROM payment_transactions
            WHERE order_id = $5 AND provider_tx_id IS NULL
            ORDER BY created_at DESC
            LIMIT 1
        )
        "#,
    )
    .bind(&event.provider_tx_id)
    .bind(tx_status)
    .bind(needs_review)
    .bind(&event.raw_payload)
    .bind(order.id)
    .execute(&mut *tx)
    .await?;

    if updated_existing.rows_affected() == 0 {
        sqlx::query(
            r#"
            INSERT INTO payment_transactions (
                order_id, provider, provider_tx_id, amount, status, needs_review, raw_webhook_payload
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7)
            ON CONFLICT (provider_tx_id) DO UPDATE
            SET status = EXCLUDED.status,
                needs_review = EXCLUDED.needs_review,
                raw_webhook_payload = EXCLUDED.raw_webhook_payload,
                updated_at = NOW()
            WHERE payment_transactions.status <> 'SUCCESS'
            "#,
        )
        .bind(order.id)
        .bind(&event.provider)
        .bind(&event.provider_tx_id)
        .bind(event.amount)
        .bind(tx_status)
        .bind(needs_review)
        .bind(&event.raw_payload)
        .execute(&mut *tx)
        .await?;
    }

    let mut marked_paid = false;
    match event.status {
        WebhookPaymentStatus::Success => {
            if !needs_review && order.payment_status != PaymentStatus::Paid {
                sqlx::query(
                    "UPDATE orders SET payment_status = 'PAID', updated_at = NOW() WHERE id = $1",
                )
                .bind(order.id)
                .execute(&mut *tx)
                .await?;
                marked_paid = true;
            }
        }
        WebhookPaymentStatus::Failed => {
            if order.payment_status == PaymentStatus::Unpaid {
                sqlx::query(
                    "UPDATE orders SET payment_status = 'FAILED', updated_at = NOW() WHERE id = $1",
                )
                .bind(order.id)
                .execute(&mut *tx)
                .await?;
            }
        }
    }

    tx.commit().await?;

    if marked_paid {
        let recipient_name = order
            .shipping_address_snapshot
            .get("recipient_name")
            .and_then(|v| v.as_str())
            .unwrap_or("Quý khách")
            .to_string();
        let mailer = state.mailer.clone();
        let email_msg = OrderConfirmationEmail {
            to: order.user_email,
            customer_name: recipient_name,
            order_code: order.order_code,
            total_amount: order.total_amount,
            payment_method: "ONLINE".to_string(),
        };
        tokio::spawn(async move {
            mailer.send_order_confirmation(email_msg).await;
        });
    }

    Ok(())
}

pub async fn trigger_mock_payment(
    state: &AppState,
    user_id: Uuid,
    order_code: &str,
    result: &str,
) -> Result<String, AppError> {
    let total_amount: i64 = sqlx::query_scalar(
        "SELECT total_amount FROM orders WHERE order_code = $1 AND user_id = $2",
    )
    .bind(order_code)
    .bind(user_id)
    .fetch_optional(&state.pool)
    .await?
    .ok_or_else(|| AppError::NotFound("Không tìm thấy đơn hàng.".to_string()))?;

    let status_str = if result.eq_ignore_ascii_case("success") {
        "PAID"
    } else {
        "FAILED"
    };
    let tx_id = format!(
        "MOCK-{}-{}",
        order_code,
        chrono::Utc::now().timestamp_millis()
    );
    let sig = MockPaymentProvider::sign_payload(
        &state.config.mock_payment_secret,
        order_code,
        &tx_id,
        total_amount,
        status_str,
    )?;

    let body = serde_json::json!({
        "order_code": order_code,
        "provider_tx_id": tx_id,
        "amount": total_amount,
        "status": status_str,
        "signature": sig
    });
    let raw_bytes = serde_json::to_vec(&body)
        .map_err(|e| AppError::Internal(format!("Serialize mock webhook failed: {e}")))?;

    let mut headers = HeaderMap::new();
    headers.insert(
        "x-mock-signature",
        sig.parse()
            .map_err(|_| AppError::Internal("Header build error".to_string()))?,
    );

    let event = state
        .payment
        .verify_and_parse_webhook(&raw_bytes, &headers)?;
    process_webhook(state, event).await?;

    Ok(format!("/thanh-toan/ket-qua?code={order_code}"))
}
