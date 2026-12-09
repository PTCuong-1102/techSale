use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

#[derive(Debug, Serialize, ToSchema)]
pub struct WebhookAckDto {
    pub received: bool,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct MockPaymentActionRequest {
    pub result: String,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct MockPaymentActionResponse {
    pub order_code: String,
    pub status: String,
    pub redirect_url: String,
}
