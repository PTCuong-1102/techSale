use crate::modules::orders::service::restock_order_items_tx;
use sqlx::PgPool;
use std::time::Duration;
use uuid::Uuid;

pub async fn cancel_expired_online_orders(pool: &PgPool) -> Result<usize, sqlx::Error> {
    let expired_ids: Vec<(Uuid,)> = sqlx::query_as(
        r#"
        SELECT id
        FROM orders
        WHERE payment_method = 'ONLINE'
          AND payment_status = 'UNPAID'
          AND order_status = 'PENDING'
          AND expires_at < NOW()
        LIMIT 50
        "#,
    )
    .fetch_all(pool)
    .await?;

    let mut cancelled_count = 0usize;
    for (order_id,) in expired_ids {
        let mut tx = pool.begin().await?;
        // Atomic check including payment_status = 'UNPAID' and expires_at < NOW() to prevent TOCTOU race with webhook
        let updated: Option<(Uuid,)> = sqlx::query_as(
            r#"
            UPDATE orders
            SET order_status = 'CANCELLED',
                cancel_reason = 'Quá hạn thanh toán Online',
                updated_at = NOW()
            WHERE id = $1
              AND payment_method = 'ONLINE'
              AND payment_status = 'UNPAID'
              AND order_status = 'PENDING'
              AND expires_at < NOW()
            RETURNING id
            "#,
        )
        .bind(order_id)
        .fetch_optional(&mut *tx)
        .await?;

        if updated.is_none() {
            tx.rollback().await?;
            continue;
        }

        if let Err(err) = restock_order_items_tx(&mut tx, order_id).await {
            tracing::error!(order_id = %order_id, error = %err, "Failed to restock expired order");
            let _ = tx.rollback().await;
            continue;
        }

        tx.commit().await?;
        cancelled_count += 1;
    }

    Ok(cancelled_count)
}

pub fn spawn_expiration_job(pool: PgPool) {
    tokio::spawn(async move {
        let mut interval = tokio::time::interval(Duration::from_secs(120));
        loop {
            interval.tick().await;
            match cancel_expired_online_orders(&pool).await {
                Ok(n) if n > 0 => {
                    tracing::info!(cancelled = n, "Expired online orders cancelled and restocked");
                }
                Ok(_) => {}
                Err(err) => {
                    tracing::error!(error = %err, "Expiration cronjob error");
                }
            }
        }
    });
}
