use super::{
    dto::{
        AdminBrandDto, AdminCategoryDto, AdminOrderDetailDto, AdminOrderListItemDto,
        AdminOrdersQuery, AdminProductDetailDto, AdminProductListItemDto, AdminProductsQuery,
        CreateBrandRequest, CreateCategoryRequest, DashboardRangeQuery, DashboardSummaryDto,
        LowStockVariantDto, PatchProductStatusRequest, PresignUploadRequest,
        PresignUploadResponse, RevenueChartPointDto, UpdateBrandRequest, UpdateCategoryRequest,
        UpdateOrderStatusRequest, UpdateOrderStatusResponse, UpsertProductRequest,
    },
    service,
};
use crate::{
    common::{ApiResponse, PaginatedResponse},
    config::AppState,
    error::AppError,
    middleware::auth::AdminUser,
};
use axum::{
    Json,
    body::Bytes,
    extract::{Path, Query, State},
    http::StatusCode,
};
use std::path::PathBuf;
use uuid::Uuid;
use validator::Validate;

#[utoipa::path(
    get,
    path = "/api/v1/admin/dashboard/summary",
    tag = "Admin",
    params(DashboardRangeQuery),
    responses((status = 200, description = "4 chỉ số KPI tổng quan", body = ApiResponse<DashboardSummaryDto>))
)]
pub async fn dashboard_summary(
    State(state): State<AppState>,
    _admin: AdminUser,
    Query(query): Query<DashboardRangeQuery>,
) -> Result<Json<ApiResponse<DashboardSummaryDto>>, AppError> {
    let data = service::dashboard_summary(&state.pool, query.range.as_deref()).await?;
    Ok(Json(ApiResponse::new(data)))
}

#[utoipa::path(
    get,
    path = "/api/v1/admin/dashboard/revenue-chart",
    tag = "Admin",
    params(DashboardRangeQuery),
    responses((status = 200, description = "Biểu đồ doanh thu theo ngày", body = ApiResponse<Vec<RevenueChartPointDto>>))
)]
pub async fn revenue_chart(
    State(state): State<AppState>,
    _admin: AdminUser,
    Query(query): Query<DashboardRangeQuery>,
) -> Result<Json<ApiResponse<Vec<RevenueChartPointDto>>>, AppError> {
    let data = service::revenue_chart(&state.pool, query.range.as_deref()).await?;
    Ok(Json(ApiResponse::new(data)))
}

#[utoipa::path(
    get,
    path = "/api/v1/admin/dashboard/low-stock",
    tag = "Admin",
    responses((status = 200, description = "Danh sách biến thể sắp hết hàng (<= 5)", body = ApiResponse<Vec<LowStockVariantDto>>))
)]
pub async fn low_stock(
    State(state): State<AppState>,
    _admin: AdminUser,
) -> Result<Json<ApiResponse<Vec<LowStockVariantDto>>>, AppError> {
    let data = service::low_stock_variants(&state.pool).await?;
    Ok(Json(ApiResponse::new(data)))
}

#[utoipa::path(
    get,
    path = "/api/v1/admin/categories",
    operation_id = "admin_list_categories",
    tag = "Admin",
    responses((status = 200, description = "Tất cả danh mục", body = ApiResponse<Vec<AdminCategoryDto>>))
)]
pub async fn list_categories(
    State(state): State<AppState>,
    _admin: AdminUser,
) -> Result<Json<ApiResponse<Vec<AdminCategoryDto>>>, AppError> {
    let data = service::list_categories(&state.pool).await?;
    Ok(Json(ApiResponse::new(data)))
}

#[utoipa::path(
    post,
    path = "/api/v1/admin/categories",
    operation_id = "admin_create_category",
    tag = "Admin",
    request_body = CreateCategoryRequest,
    responses((status = 201, description = "Tạo danh mục mới", body = ApiResponse<AdminCategoryDto>))
)]
pub async fn create_category(
    State(state): State<AppState>,
    _admin: AdminUser,
    Json(req): Json<CreateCategoryRequest>,
) -> Result<(StatusCode, Json<ApiResponse<AdminCategoryDto>>), AppError> {
    req.validate()?;
    let data = service::create_category(&state.pool, req).await?;
    Ok((StatusCode::CREATED, Json(ApiResponse::new(data))))
}

#[utoipa::path(
    patch,
    path = "/api/v1/admin/categories/{id}",
    operation_id = "admin_update_category",
    tag = "Admin",
    params(("id" = Uuid, Path, description = "ID danh mục")),
    request_body = UpdateCategoryRequest,
    responses((status = 200, description = "Cập nhật danh mục", body = ApiResponse<AdminCategoryDto>))
)]
pub async fn update_category(
    State(state): State<AppState>,
    _admin: AdminUser,
    Path(id): Path<Uuid>,
    Json(req): Json<UpdateCategoryRequest>,
) -> Result<Json<ApiResponse<AdminCategoryDto>>, AppError> {
    req.validate()?;
    let data = service::update_category(&state.pool, id, req).await?;
    Ok(Json(ApiResponse::new(data)))
}

#[utoipa::path(
    get,
    path = "/api/v1/admin/brands",
    operation_id = "admin_list_brands",
    tag = "Admin",
    responses((status = 200, description = "Danh sách thương hiệu", body = ApiResponse<Vec<AdminBrandDto>>))
)]
pub async fn list_brands(
    State(state): State<AppState>,
    _admin: AdminUser,
) -> Result<Json<ApiResponse<Vec<AdminBrandDto>>>, AppError> {
    let data = service::list_brands(&state.pool).await?;
    Ok(Json(ApiResponse::new(data)))
}

#[utoipa::path(
    post,
    path = "/api/v1/admin/brands",
    operation_id = "admin_create_brand",
    tag = "Admin",
    request_body = CreateBrandRequest,
    responses((status = 201, description = "Tạo thương hiệu mới", body = ApiResponse<AdminBrandDto>))
)]
pub async fn create_brand(
    State(state): State<AppState>,
    _admin: AdminUser,
    Json(req): Json<CreateBrandRequest>,
) -> Result<(StatusCode, Json<ApiResponse<AdminBrandDto>>), AppError> {
    req.validate()?;
    let data = service::create_brand(&state.pool, req).await?;
    Ok((StatusCode::CREATED, Json(ApiResponse::new(data))))
}

#[utoipa::path(
    patch,
    path = "/api/v1/admin/brands/{id}",
    operation_id = "admin_update_brand",
    tag = "Admin",
    params(("id" = Uuid, Path, description = "ID thương hiệu")),
    request_body = UpdateBrandRequest,
    responses((status = 200, description = "Cập nhật thương hiệu", body = ApiResponse<AdminBrandDto>))
)]
pub async fn update_brand(
    State(state): State<AppState>,
    _admin: AdminUser,
    Path(id): Path<Uuid>,
    Json(req): Json<UpdateBrandRequest>,
) -> Result<Json<ApiResponse<AdminBrandDto>>, AppError> {
    req.validate()?;
    let data = service::update_brand(&state.pool, id, req).await?;
    Ok(Json(ApiResponse::new(data)))
}

#[utoipa::path(
    post,
    path = "/api/v1/admin/uploads/presign",
    tag = "Admin",
    request_body = PresignUploadRequest,
    responses((status = 200, description = "Cấp URL upload ảnh trực tiếp", body = ApiResponse<PresignUploadResponse>))
)]
pub async fn presign_upload(
    State(state): State<AppState>,
    _admin: AdminUser,
    Json(req): Json<PresignUploadRequest>,
) -> Result<Json<ApiResponse<PresignUploadResponse>>, AppError> {
    req.validate()?;
    let data = service::presign_upload(&state, req).await?;
    Ok(Json(ApiResponse::new(data)))
}

pub async fn local_upload_put(
    State(state): State<AppState>,
    _admin: AdminUser,
    Path(key): Path<String>,
    body: Bytes,
) -> Result<Json<ApiResponse<serde_json::Value>>, AppError> {
    if body.len() > 5_242_880 {
        return Err(AppError::invalid_input("Dung lượng ảnh tối đa là 5MB."));
    }
    if key.contains("..") || key.starts_with('/') || key.is_empty() {
        return Err(AppError::invalid_input("Đường dẫn file không hợp lệ."));
    }

    let full_path = PathBuf::from(&state.config.uploads_dir).join(&key);
    if let Some(parent) = full_path.parent() {
        tokio::fs::create_dir_all(parent)
            .await
            .map_err(|e| AppError::Internal(format!("Create upload dir error: {e}")))?;
    }
    tokio::fs::write(&full_path, &body)
        .await
        .map_err(|e| AppError::Internal(format!("Write uploaded file error: {e}")))?;

    Ok(Json(ApiResponse::new(serde_json::json!({
        "public_url": format!("/uploads/{key}")
    }))))
}

#[utoipa::path(
    get,
    path = "/api/v1/admin/products",
    operation_id = "admin_list_products",
    tag = "Admin",
    params(AdminProductsQuery),
    responses((status = 200, description = "Danh sách sản phẩm quản trị", body = PaginatedResponse<AdminProductListItemDto>))
)]
pub async fn list_products(
    State(state): State<AppState>,
    _admin: AdminUser,
    Query(query): Query<AdminProductsQuery>,
) -> Result<Json<PaginatedResponse<AdminProductListItemDto>>, AppError> {
    let data = service::list_products(&state.pool, query).await?;
    Ok(Json(data))
}

#[utoipa::path(
    get,
    path = "/api/v1/admin/products/{id}",
    operation_id = "admin_get_product",
    tag = "Admin",
    params(("id" = Uuid, Path, description = "ID sản phẩm")),
    responses((status = 200, description = "Chi tiết sản phẩm quản trị", body = ApiResponse<AdminProductDetailDto>))
)]
pub async fn get_product(
    State(state): State<AppState>,
    _admin: AdminUser,
    Path(id): Path<Uuid>,
) -> Result<Json<ApiResponse<AdminProductDetailDto>>, AppError> {
    let data = service::get_product(&state.pool, id).await?;
    Ok(Json(ApiResponse::new(data)))
}

#[utoipa::path(
    post,
    path = "/api/v1/admin/products",
    operation_id = "admin_create_product",
    tag = "Admin",
    request_body = UpsertProductRequest,
    responses((status = 201, description = "Tạo sản phẩm + biến thể thành công", body = ApiResponse<AdminProductDetailDto>))
)]
pub async fn create_product(
    State(state): State<AppState>,
    _admin: AdminUser,
    Json(req): Json<UpsertProductRequest>,
) -> Result<(StatusCode, Json<ApiResponse<AdminProductDetailDto>>), AppError> {
    req.validate()?;
    let data = service::create_product(&state.pool, req).await?;
    Ok((StatusCode::CREATED, Json(ApiResponse::new(data))))
}

#[utoipa::path(
    put,
    path = "/api/v1/admin/products/{id}",
    operation_id = "admin_update_product",
    tag = "Admin",
    params(("id" = Uuid, Path, description = "ID sản phẩm")),
    request_body = UpsertProductRequest,
    responses((status = 200, description = "Cập nhật sản phẩm + biến thể thành công", body = ApiResponse<AdminProductDetailDto>))
)]
pub async fn update_product(
    State(state): State<AppState>,
    _admin: AdminUser,
    Path(id): Path<Uuid>,
    Json(req): Json<UpsertProductRequest>,
) -> Result<Json<ApiResponse<AdminProductDetailDto>>, AppError> {
    req.validate()?;
    let data = service::update_product(&state.pool, id, req).await?;
    Ok(Json(ApiResponse::new(data)))
}

#[utoipa::path(
    patch,
    path = "/api/v1/admin/products/{id}/status",
    operation_id = "admin_patch_product_status",
    tag = "Admin",
    params(("id" = Uuid, Path, description = "ID sản phẩm")),
    request_body = PatchProductStatusRequest,
    responses((status = 200, description = "Bật/tắt trạng thái sản phẩm", body = ApiResponse<AdminProductDetailDto>))
)]
pub async fn patch_product_status(
    State(state): State<AppState>,
    _admin: AdminUser,
    Path(id): Path<Uuid>,
    Json(req): Json<PatchProductStatusRequest>,
) -> Result<Json<ApiResponse<AdminProductDetailDto>>, AppError> {
    let data = service::patch_product_status(&state.pool, id, req).await?;
    Ok(Json(ApiResponse::new(data)))
}

#[utoipa::path(
    get,
    path = "/api/v1/admin/orders",
    operation_id = "admin_list_orders",
    tag = "Admin",
    params(AdminOrdersQuery),
    responses((status = 200, description = "Danh sách đơn hàng quản trị", body = PaginatedResponse<AdminOrderListItemDto>))
)]
pub async fn list_orders(
    State(state): State<AppState>,
    _admin: AdminUser,
    Query(query): Query<AdminOrdersQuery>,
) -> Result<Json<PaginatedResponse<AdminOrderListItemDto>>, AppError> {
    let data = service::list_orders(&state.pool, query).await?;
    Ok(Json(data))
}

#[utoipa::path(
    get,
    path = "/api/v1/admin/orders/{id}",
    operation_id = "admin_get_order",
    tag = "Admin",
    params(("id" = Uuid, Path, description = "ID đơn hàng")),
    responses((status = 200, description = "Chi tiết đơn hàng và giao dịch thanh toán", body = ApiResponse<AdminOrderDetailDto>))
)]
pub async fn get_order(
    State(state): State<AppState>,
    _admin: AdminUser,
    Path(id): Path<Uuid>,
) -> Result<Json<ApiResponse<AdminOrderDetailDto>>, AppError> {
    let data = service::get_order(&state.pool, id).await?;
    Ok(Json(ApiResponse::new(data)))
}

#[utoipa::path(
    patch,
    path = "/api/v1/admin/orders/{id}/status",
    operation_id = "admin_update_order_status",
    tag = "Admin",
    params(("id" = Uuid, Path, description = "ID đơn hàng")),
    request_body = UpdateOrderStatusRequest,
    responses((status = 200, description = "Chuyển trạng thái đơn hàng", body = ApiResponse<UpdateOrderStatusResponse>))
)]
pub async fn update_order_status(
    State(state): State<AppState>,
    _admin: AdminUser,
    Path(id): Path<Uuid>,
    Json(req): Json<UpdateOrderStatusRequest>,
) -> Result<Json<ApiResponse<UpdateOrderStatusResponse>>, AppError> {
    let data = service::update_order_status(&state.pool, id, req).await?;
    Ok(Json(ApiResponse::new(data)))
}
