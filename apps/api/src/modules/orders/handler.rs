use super::{
    dto::{
        CancelOrderRequest, CancelOrderResponse, CreateOrderRequest, CreateOrderResponse,
        OrderDetailDto, OrderStatusPollDto, OrderSummaryDto, UserOrdersQuery,
    },
    service,
};
use crate::{
    common::{ApiResponse, PaginatedResponse},
    config::AppState,
    error::AppError,
    middleware::auth::CurrentUser,
};
use axum::{
    Json,
    extract::{Path, Query, State},
    http::StatusCode,
};
use uuid::Uuid;

#[utoipa::path(
    post,
    path = "/api/v1/orders",
    tag = "Orders",
    request_body = CreateOrderRequest,
    responses(
        (status = 201, description = "Đặt hàng thành công", body = ApiResponse<CreateOrderResponse>),
        (status = 400, description = "Giỏ hàng trống"),
        (status = 409, description = "Hết hàng / không đủ tồn kho")
    )
)]
pub async fn create_order(
    State(state): State<AppState>,
    current_user: CurrentUser,
    Json(req): Json<CreateOrderRequest>,
) -> Result<(StatusCode, Json<ApiResponse<CreateOrderResponse>>), AppError> {
    let resp = service::create_order(&state, current_user.id, current_user.email, req).await?;
    Ok((StatusCode::CREATED, Json(ApiResponse::new(resp))))
}

#[utoipa::path(
    get,
    path = "/api/v1/orders",
    tag = "Orders",
    params(UserOrdersQuery),
    responses(
        (status = 200, description = "Lịch sử đơn hàng của khách hàng", body = PaginatedResponse<OrderSummaryDto>)
    )
)]
pub async fn list_orders(
    State(state): State<AppState>,
    current_user: CurrentUser,
    Query(query): Query<UserOrdersQuery>,
) -> Result<Json<PaginatedResponse<OrderSummaryDto>>, AppError> {
    let resp = service::list_user_orders(&state.pool, current_user.id, query).await?;
    Ok(Json(resp))
}

#[utoipa::path(
    get,
    path = "/api/v1/orders/{id}",
    tag = "Orders",
    params(("id" = Uuid, Path, description = "ID đơn hàng")),
    responses(
        (status = 200, description = "Chi tiết đơn hàng", body = ApiResponse<OrderDetailDto>),
        (status = 404, description = "Không tìm thấy đơn hàng")
    )
)]
pub async fn get_order(
    State(state): State<AppState>,
    current_user: CurrentUser,
    Path(id): Path<Uuid>,
) -> Result<Json<ApiResponse<OrderDetailDto>>, AppError> {
    let resp = service::get_user_order(&state.pool, current_user.id, id).await?;
    Ok(Json(ApiResponse::new(resp)))
}

#[utoipa::path(
    get,
    path = "/api/v1/orders/code/{order_code}/status",
    tag = "Orders",
    params(("order_code" = String, Path, description = "Mã đơn hàng")),
    responses(
        (status = 200, description = "Trạng thái thanh toán đơn hàng", body = ApiResponse<OrderStatusPollDto>)
    )
)]
pub async fn get_order_status(
    State(state): State<AppState>,
    current_user: CurrentUser,
    Path(order_code): Path<String>,
) -> Result<Json<ApiResponse<OrderStatusPollDto>>, AppError> {
    let resp = service::get_order_status_by_code(&state.pool, current_user.id, &order_code).await?;
    Ok(Json(ApiResponse::new(resp)))
}

#[utoipa::path(
    post,
    path = "/api/v1/orders/{id}/cancel",
    tag = "Orders",
    params(("id" = Uuid, Path, description = "ID đơn hàng")),
    request_body = CancelOrderRequest,
    responses(
        (status = 200, description = "Hủy đơn hàng thành công", body = ApiResponse<CancelOrderResponse>),
        (status = 400, description = "Đơn hàng không thể hủy")
    )
)]
pub async fn cancel_order(
    State(state): State<AppState>,
    current_user: CurrentUser,
    Path(id): Path<Uuid>,
    Json(req): Json<CancelOrderRequest>,
) -> Result<Json<ApiResponse<CancelOrderResponse>>, AppError> {
    let resp = service::cancel_user_order(&state.pool, current_user.id, id, req).await?;
    Ok(Json(ApiResponse::new(resp)))
}
