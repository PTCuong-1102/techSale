use super::{
    dto::{
        AddCartItemRequest, CartDto, MergeCartRequest, MergeCartResponse, UpdateCartItemRequest,
    },
    service,
};
use crate::{
    common::ApiResponse, config::AppState, error::AppError, middleware::auth::CurrentUser,
};
use axum::{
    Json,
    extract::{Path, State},
};
use uuid::Uuid;
use validator::Validate;

#[utoipa::path(
    get,
    path = "/api/v1/cart",
    tag = "Cart",
    responses(
        (status = 200, description = "Giỏ hàng hiện tại của người dùng", body = ApiResponse<CartDto>)
    )
)]
pub async fn get_cart(
    State(state): State<AppState>,
    current_user: CurrentUser,
) -> Result<Json<ApiResponse<CartDto>>, AppError> {
    let cart = service::get_cart(&state.pool, current_user.id).await?;
    Ok(Json(ApiResponse::new(cart)))
}

#[utoipa::path(
    post,
    path = "/api/v1/cart/items",
    tag = "Cart",
    request_body = AddCartItemRequest,
    responses(
        (status = 200, description = "Thêm vào giỏ hàng thành công", body = ApiResponse<CartDto>),
        (status = 409, description = "Không đủ tồn kho")
    )
)]
pub async fn add_item(
    State(state): State<AppState>,
    current_user: CurrentUser,
    Json(req): Json<AddCartItemRequest>,
) -> Result<Json<ApiResponse<CartDto>>, AppError> {
    req.validate()?;
    let cart = service::add_item(&state.pool, current_user.id, req).await?;
    Ok(Json(ApiResponse::new(cart)))
}

#[utoipa::path(
    patch,
    path = "/api/v1/cart/items/{variant_id}",
    tag = "Cart",
    params(("variant_id" = Uuid, Path, description = "ID biến thể SKU")),
    request_body = UpdateCartItemRequest,
    responses(
        (status = 200, description = "Cập nhật số lượng thành công", body = ApiResponse<CartDto>),
        (status = 409, description = "Vượt quá tồn kho")
    )
)]
pub async fn update_item(
    State(state): State<AppState>,
    current_user: CurrentUser,
    Path(variant_id): Path<Uuid>,
    Json(req): Json<UpdateCartItemRequest>,
) -> Result<Json<ApiResponse<CartDto>>, AppError> {
    req.validate()?;
    let cart = service::update_item(&state.pool, current_user.id, variant_id, req).await?;
    Ok(Json(ApiResponse::new(cart)))
}

#[utoipa::path(
    delete,
    path = "/api/v1/cart/items/{variant_id}",
    tag = "Cart",
    params(("variant_id" = Uuid, Path, description = "ID biến thể SKU")),
    responses(
        (status = 200, description = "Xóa sản phẩm khỏi giỏ thành công", body = ApiResponse<CartDto>)
    )
)]
pub async fn delete_item(
    State(state): State<AppState>,
    current_user: CurrentUser,
    Path(variant_id): Path<Uuid>,
) -> Result<Json<ApiResponse<CartDto>>, AppError> {
    let cart = service::delete_item(&state.pool, current_user.id, variant_id).await?;
    Ok(Json(ApiResponse::new(cart)))
}

#[utoipa::path(
    post,
    path = "/api/v1/cart/merge",
    tag = "Cart",
    request_body = MergeCartRequest,
    responses(
        (status = 200, description = "Hợp nhất giỏ hàng tạm sau đăng nhập", body = MergeCartResponse)
    )
)]
pub async fn merge_cart(
    State(state): State<AppState>,
    current_user: CurrentUser,
    Json(req): Json<MergeCartRequest>,
) -> Result<Json<MergeCartResponse>, AppError> {
    let res = service::merge_cart(&state.pool, current_user.id, req).await?;
    Ok(Json(res))
}
