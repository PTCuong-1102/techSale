use crate::{
    common::{OrderStatus, PaymentMethod, PaymentStatus, TransactionStatus},
    modules::{
        catalog::dto::{ProductImageDto, ProductSpecItem, ProductVariantDto},
        orders::dto::{OrderItemDto, ShippingAddressSnapshot},
    },
};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use utoipa::{IntoParams, ToSchema};
use uuid::Uuid;
use validator::Validate;

#[derive(Debug, Deserialize, IntoParams)]
pub struct DashboardRangeQuery {
    pub range: Option<String>,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct DashboardSummaryDto {
    pub total_revenue: i64,
    pub pending_orders_count: i64,
    pub active_products_count: i64,
    pub low_stock_variants_count: i64,
}

#[derive(Debug, Serialize, sqlx::FromRow, ToSchema)]
pub struct RevenueChartPointDto {
    pub date: String,
    pub revenue: i64,
    pub orders_count: i64,
}

#[derive(Debug, Serialize, sqlx::FromRow, ToSchema)]
pub struct LowStockVariantDto {
    pub variant_id: Uuid,
    pub product_id: Uuid,
    pub product_name: String,
    pub sku: String,
    pub color: Option<String>,
    pub configuration: Option<String>,
    pub stock_quantity: i32,
    pub sale_price: i64,
}

#[derive(Debug, Serialize, sqlx::FromRow, ToSchema)]
pub struct AdminCategoryDto {
    pub id: Uuid,
    pub parent_id: Option<Uuid>,
    pub name: String,
    pub slug: String,
    pub image_url: Option<String>,
    pub display_order: i32,
    pub is_active: bool,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct CreateCategoryRequest {
    pub parent_id: Option<Uuid>,
    #[validate(length(min = 1, max = 100, message = "Tên danh mục không được để trống."))]
    pub name: String,
    #[validate(length(min = 1, max = 120, message = "Slug danh mục không được để trống."))]
    pub slug: String,
    pub image_url: Option<String>,
    pub display_order: Option<i32>,
    pub is_active: Option<bool>,
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct UpdateCategoryRequest {
    pub parent_id: Option<Uuid>,
    #[validate(length(min = 1, max = 100))]
    pub name: Option<String>,
    #[validate(length(min = 1, max = 120))]
    pub slug: Option<String>,
    pub image_url: Option<String>,
    pub display_order: Option<i32>,
    pub is_active: Option<bool>,
}

#[derive(Debug, Serialize, sqlx::FromRow, ToSchema)]
pub struct AdminBrandDto {
    pub id: Uuid,
    pub name: String,
    pub slug: String,
    pub logo_url: Option<String>,
    pub description: Option<String>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct CreateBrandRequest {
    #[validate(length(min = 1, max = 100, message = "Tên thương hiệu không được để trống."))]
    pub name: String,
    #[validate(length(min = 1, max = 120, message = "Slug thương hiệu không được để trống."))]
    pub slug: String,
    pub logo_url: Option<String>,
    pub description: Option<String>,
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct UpdateBrandRequest {
    #[validate(length(min = 1, max = 100))]
    pub name: Option<String>,
    #[validate(length(min = 1, max = 120))]
    pub slug: Option<String>,
    pub logo_url: Option<String>,
    pub description: Option<String>,
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct PresignUploadRequest {
    #[validate(length(min = 1, max = 255))]
    pub file_name: String,
    #[validate(length(min = 1, max = 100))]
    pub content_type: String,
    pub file_size: u64,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct PresignUploadResponse {
    pub upload_url: String,
    pub public_url: String,
    pub expires_in: u64,
}

#[derive(Debug, Deserialize, IntoParams)]
pub struct AdminProductsQuery {
    pub q: Option<String>,
    pub category_id: Option<Uuid>,
    pub brand_id: Option<Uuid>,
    pub is_active: Option<bool>,
    pub page: Option<i64>,
    pub limit: Option<i64>,
}

#[derive(Debug, Serialize, sqlx::FromRow, ToSchema)]
pub struct AdminProductListItemDto {
    pub id: Uuid,
    pub name: String,
    pub slug: String,
    pub thumbnail_url: String,
    pub category_id: Uuid,
    pub category_name: String,
    pub brand_id: Uuid,
    pub brand_name: String,
    pub min_sale_price: i64,
    pub max_sale_price: i64,
    pub total_stock: i64,
    pub variants_count: i64,
    pub is_featured: bool,
    pub is_active: bool,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct AdminProductDetailDto {
    pub id: Uuid,
    pub category_id: Uuid,
    pub brand_id: Uuid,
    pub name: String,
    pub slug: String,
    pub short_description: Option<String>,
    pub description: Option<String>,
    pub thumbnail_url: String,
    pub is_featured: bool,
    pub is_active: bool,
    pub specifications: Vec<ProductSpecItem>,
    pub images: Vec<ProductImageDto>,
    pub variants: Vec<ProductVariantDto>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct UpsertProductImageInput {
    pub image_url: String,
    pub alt_text: Option<String>,
    pub display_order: Option<i32>,
    pub is_primary: Option<bool>,
    pub variant_sku: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct UpsertProductVariantInput {
    pub id: Option<Uuid>,
    pub sku: String,
    pub color: Option<String>,
    pub configuration: Option<String>,
    pub original_price: i64,
    pub sale_price: i64,
    pub stock_quantity: i32,
    /// Stock value the client loaded before editing. When provided, the update
    /// fails with `STOCK_CHANGED` if another transaction changed the stock in
    /// the meantime (optimistic concurrency control).
    pub expected_stock_quantity: Option<i32>,
    pub is_active: Option<bool>,
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct UpsertProductRequest {
    pub category_id: Uuid,
    pub brand_id: Uuid,
    #[validate(length(min = 1, max = 255, message = "Tên sản phẩm không được để trống."))]
    pub name: String,
    #[validate(length(min = 1, max = 255, message = "Slug không được để trống."))]
    pub slug: String,
    pub short_description: Option<String>,
    pub description: Option<String>,
    #[validate(length(min = 1, message = "Ảnh đại diện không được để trống."))]
    pub thumbnail_url: String,
    #[serde(default)]
    pub is_featured: bool,
    pub is_active: Option<bool>,
    #[serde(default)]
    pub specifications: Vec<ProductSpecItem>,
    #[serde(default)]
    pub images: Vec<UpsertProductImageInput>,
    #[validate(length(min = 1, message = "Sản phẩm phải có ít nhất 1 biến thể SKU."))]
    pub variants: Vec<UpsertProductVariantInput>,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct PatchProductStatusRequest {
    pub is_active: Option<bool>,
    pub is_featured: Option<bool>,
}

#[derive(Debug, Deserialize, IntoParams)]
pub struct AdminOrdersQuery {
    pub status: Option<OrderStatus>,
    pub payment_status: Option<PaymentStatus>,
    pub q: Option<String>,
    pub page: Option<i64>,
    pub limit: Option<i64>,
}

#[derive(Debug, Serialize, sqlx::FromRow, ToSchema)]
pub struct AdminOrderListItemDto {
    pub id: Uuid,
    pub order_code: String,
    pub customer_name: String,
    pub customer_phone: String,
    pub order_status: OrderStatus,
    pub payment_method: PaymentMethod,
    pub payment_status: PaymentStatus,
    pub total_amount: i64,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Serialize, sqlx::FromRow, ToSchema)]
pub struct PaymentTransactionDto {
    pub id: Uuid,
    pub provider: String,
    pub provider_tx_id: Option<String>,
    pub amount: i64,
    pub status: TransactionStatus,
    pub needs_review: bool,
    pub raw_webhook_payload: Option<serde_json::Value>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct AdminOrderDetailDto {
    pub id: Uuid,
    pub order_code: String,
    pub customer_email: String,
    pub customer_full_name: String,
    pub order_status: OrderStatus,
    pub payment_method: PaymentMethod,
    pub payment_status: PaymentStatus,
    pub subtotal: i64,
    pub shipping_fee: i64,
    pub total_amount: i64,
    pub shipping_address_snapshot: ShippingAddressSnapshot,
    pub note: Option<String>,
    pub cancel_reason: Option<String>,
    pub expires_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
    pub items: Vec<OrderItemDto>,
    pub transactions: Vec<PaymentTransactionDto>,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct UpdateOrderStatusRequest {
    pub status: OrderStatus,
    pub cancel_reason: Option<String>,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct UpdateOrderStatusResponse {
    pub id: Uuid,
    pub order_status: OrderStatus,
    pub payment_status: PaymentStatus,
    pub refund_required: bool,
}
