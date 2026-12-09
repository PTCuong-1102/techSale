use async_trait::async_trait;

#[derive(Debug, Clone)]
pub struct OrderConfirmationEmail {
    pub to: String,
    pub customer_name: String,
    pub order_code: String,
    pub total_amount: i64,
    pub payment_method: String,
}

#[async_trait]
pub trait Mailer: Send + Sync {
    async fn send_order_confirmation(&self, msg: OrderConfirmationEmail);
}

#[derive(Debug, Default)]
pub struct LogMailer;

#[async_trait]
impl Mailer for LogMailer {
    async fn send_order_confirmation(&self, msg: OrderConfirmationEmail) {
        tracing::info!(
            to = %msg.to,
            order_code = %msg.order_code,
            total_amount = msg.total_amount,
            payment_method = %msg.payment_method,
            "[LogMailer] Xác nhận đơn hàng gửi tới {} ({}) - Mã đơn {}",
            msg.customer_name,
            msg.to,
            msg.order_code
        );
    }
}

#[derive(Debug, Clone)]
pub struct ResendMailer {
    pub http: reqwest::Client,
    pub api_key: String,
    pub from: String,
}

impl ResendMailer {
    pub fn new(http: reqwest::Client, api_key: String, from: String) -> Self {
        Self {
            http,
            api_key,
            from,
        }
    }
}

fn escape_html(input: &str) -> String {
    input
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&#39;")
}

#[async_trait]
impl Mailer for ResendMailer {
    async fn send_order_confirmation(&self, msg: OrderConfirmationEmail) {
        let html = format!(
            "<h2>Cảm ơn {} đã đặt hàng tại techSale!</h2><p>Mã đơn hàng: <strong>{}</strong></p><p>Phương thức thanh toán: {}</p><p>Tổng thanh toán: <strong>{} VNĐ</strong></p>",
            escape_html(&msg.customer_name),
            escape_html(&msg.order_code),
            escape_html(&msg.payment_method),
            msg.total_amount
        );

        let res = self
            .http
            .post("https://api.resend.com/emails")
            .bearer_auth(&self.api_key)
            .json(&serde_json::json!({
                "from": self.from,
                "to": [msg.to],
                "subject": format!("[techSale] Xác nhận đơn hàng {}", msg.order_code),
                "html": html,
            }))
            .send()
            .await;

        if let Err(err) = res {
            tracing::error!(error = %err, order_code = %msg.order_code, "Failed to send email via Resend");
        }
    }
}
