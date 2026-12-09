use serde::{Deserialize, Serialize};
use utoipa::ToSchema;
use uuid::Uuid;
use validator::Validate;

#[derive(Debug, Serialize, sqlx::FromRow, ToSchema)]
pub struct CartItemDto {
    pub variant_id: Uuid,
    pub product_id: Uuid,
    pub product_name: String,
    pub slug: String,
    pub thumbnail_url: String,
    pub sku: String,
    pub color: Option<String>,
    pub configuration: Option<String>,
    pub original_price: i64,
    pub sale_price: i64,
    pub quantity: i32,
    pub stock_quantity: i32,
    pub is_available: bool,
    pub line_total: i64,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct CartDto {
    pub items: Vec<CartItemDto>,
    pub subtotal: i64,
    pub total_items: i64,
    pub has_unavailable_items: bool,
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct AddCartItemRequest {
    pub variant_id: Uuid,
    #[validate(range(min = 1, max = 99, message = "Số lượng phải từ 1 đến 99."))]
    pub quantity: i32,
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct UpdateCartItemRequest {
    #[validate(range(min = 1, max = 99, message = "Số lượng phải từ 1 đến 99."))]
    pub quantity: i32,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct MergeCartItemInput {
    pub variant_id: Uuid,
    pub quantity: i32,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct MergeCartRequest {
    pub items: Vec<MergeCartItemInput>,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct MergeCartResponse {
    pub data: CartDto,
    pub warnings: Vec<String>,
}
