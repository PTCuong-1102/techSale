use super::{
    dto::{
        BrandDto, CategoryDto, ProductDetailDto, ProductListItemDto, ProductListQuery,
        ProductSuggestionDto, ProductSuggestionsQuery, ValidateVariantsRequest,
        ValidatedVariantDto,
    },
    service,
};
use crate::{
    common::{ApiResponse, PaginatedResponse},
    config::AppState,
    error::AppError,
};
use axum::{
    Json,
    extract::{Path, Query, State},
};

#[utoipa::path(
    get,
    path = "/api/v1/categories",
    tag = "Catalog",
    responses(
        (status = 200, description = "Cây danh mục sản phẩm", body = ApiResponse<Vec<CategoryDto>>)
    )
)]
pub async fn list_categories(
    State(state): State<AppState>,
) -> Result<Json<ApiResponse<Vec<CategoryDto>>>, AppError> {
    let data = service::list_categories(&state.pool).await?;
    Ok(Json(ApiResponse::new(data)))
}

#[utoipa::path(
    get,
    path = "/api/v1/brands",
    tag = "Catalog",
    responses(
        (status = 200, description = "Danh sách thương hiệu", body = ApiResponse<Vec<BrandDto>>)
    )
)]
pub async fn list_brands(
    State(state): State<AppState>,
) -> Result<Json<ApiResponse<Vec<BrandDto>>>, AppError> {
    let data = service::list_brands(&state.pool).await?;
    Ok(Json(ApiResponse::new(data)))
}

#[utoipa::path(
    get,
    path = "/api/v1/products",
    tag = "Catalog",
    params(ProductListQuery),
    responses(
        (status = 200, description = "Danh sách sản phẩm có lọc & phân trang", body = PaginatedResponse<ProductListItemDto>)
    )
)]
pub async fn list_products(
    State(state): State<AppState>,
    Query(query): Query<ProductListQuery>,
) -> Result<Json<PaginatedResponse<ProductListItemDto>>, AppError> {
    let resp = service::list_products(&state.pool, query).await?;
    Ok(Json(resp))
}

#[utoipa::path(
    get,
    path = "/api/v1/products/suggestions",
    tag = "Catalog",
    params(ProductSuggestionsQuery),
    responses(
        (status = 200, description = "Gợi ý tìm kiếm nhanh tối đa 5 sản phẩm", body = ApiResponse<Vec<ProductSuggestionDto>>)
    )
)]
pub async fn product_suggestions(
    State(state): State<AppState>,
    Query(query): Query<ProductSuggestionsQuery>,
) -> Result<Json<ApiResponse<Vec<ProductSuggestionDto>>>, AppError> {
    let data = service::product_suggestions(&state.pool, query.q).await?;
    Ok(Json(ApiResponse::new(data)))
}

#[utoipa::path(
    get,
    path = "/api/v1/products/{slug}",
    tag = "Catalog",
    params(("slug" = String, Path, description = "Slug sản phẩm")),
    responses(
        (status = 200, description = "Chi tiết sản phẩm", body = ApiResponse<ProductDetailDto>),
        (status = 404, description = "Không tìm thấy sản phẩm")
    )
)]
pub async fn get_product(
    State(state): State<AppState>,
    Path(slug): Path<String>,
) -> Result<Json<ApiResponse<ProductDetailDto>>, AppError> {
    let data = service::get_product_by_slug(&state.pool, &slug).await?;
    Ok(Json(ApiResponse::new(data)))
}

#[utoipa::path(
    post,
    path = "/api/v1/products/variants/validate",
    tag = "Catalog",
    request_body = ValidateVariantsRequest,
    responses(
        (status = 200, description = "Trạng thái giá và tồn kho của danh sách variant_ids", body = ApiResponse<Vec<ValidatedVariantDto>>)
    )
)]
pub async fn validate_variants(
    State(state): State<AppState>,
    Json(req): Json<ValidateVariantsRequest>,
) -> Result<Json<ApiResponse<Vec<ValidatedVariantDto>>>, AppError> {
    let data = service::validate_variants(&state.pool, req.variant_ids).await?;
    Ok(Json(ApiResponse::new(data)))
}
