use super::{
    dto::{MockPaymentActionRequest, MockPaymentActionResponse, WebhookAckDto},
    service,
};
use crate::{
    common::ApiResponse,
    config::AppState,
    error::AppError,
    middleware::auth::CurrentUser,
};
use axum::{
    Json,
    body::Bytes,
    extract::{Path, State},
    http::HeaderMap,
};

#[utoipa::path(
    post,
    path = "/api/v1/webhooks/payment",
    tag = "Payments",
    request_body = serde_json::Value,
    responses(
        (status = 200, description = "Xử lý webhook thành công", body = WebhookAckDto),
        (status = 400, description = "Chữ ký hoặc dữ liệu webhook không hợp lệ")
    )
)]
pub async fn payment_webhook(
    State(state): State<AppState>,
    headers: HeaderMap,
    raw_body: Bytes,
) -> Result<Json<WebhookAckDto>, AppError> {
    let event = state
        .payment
        .verify_and_parse_webhook(&raw_body, &headers)?;
    service::process_webhook(&state, event).await?;
    Ok(Json(WebhookAckDto { received: true }))
}

#[utoipa::path(
    post,
    path = "/api/v1/dev/mock-payment/{order_code}",
    tag = "Payments",
    params(("order_code" = String, Path, description = "Mã đơn hàng")),
    request_body = MockPaymentActionRequest,
    responses(
        (status = 200, description = "Mô phỏng thanh toán Online thành công/thất bại", body = ApiResponse<MockPaymentActionResponse>)
    )
)]
pub async fn mock_payment_action(
    State(state): State<AppState>,
    current_user: CurrentUser,
    Path(order_code): Path<String>,
    Json(req): Json<MockPaymentActionRequest>,
) -> Result<Json<ApiResponse<MockPaymentActionResponse>>, AppError> {
    let redirect_url =
        service::trigger_mock_payment(&state, current_user.id, &order_code, &req.result).await?;
    Ok(Json(ApiResponse::new(MockPaymentActionResponse {
        order_code,
        status: req.result,
        redirect_url,
    })))
}
