use crate::modules::orders::service::atomic_cancel_and_restock_tx;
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
        let res = atomic_cancel_and_restock_tx(
            &mut tx,
            order_id,
            &["PENDING"],
            Some("Quá hạn thanh toán Online"),
            None,
        )
        .await;

        match res {
            Ok(true) => {
                tx.commit().await?;
                cancelled_count += 1;
            }
            Ok(false) => {
                tx.rollback().await?;
            }
            Err(err) => {
                tracing::error!(order_id = %order_id, error = %err, "Failed to cancel expired order");
                let _ = tx.rollback().await;
            }
        }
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
