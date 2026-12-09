use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use utoipa::{IntoParams, ToSchema};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct ProductSpecItem {
    pub label: String,
    pub value: String,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct CategoryDto {
    pub id: Uuid,
    pub parent_id: Option<Uuid>,
    pub name: String,
    pub slug: String,
    pub image_url: Option<String>,
    pub display_order: i32,
    #[schema(no_recursion)]
    pub children: Vec<CategoryDto>,
}

#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow, ToSchema)]
pub struct BrandBriefDto {
    pub id: Uuid,
    pub name: String,
    pub slug: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow, ToSchema)]
pub struct CategoryBriefDto {
    pub id: Uuid,
    pub name: String,
    pub slug: String,
}

#[derive(Debug, Serialize, sqlx::FromRow, ToSchema)]
pub struct BrandDto {
    pub id: Uuid,
    pub name: String,
    pub slug: String,
    pub logo_url: Option<String>,
    pub description: Option<String>,
}

#[derive(Debug, Deserialize, IntoParams)]
pub struct ProductListQuery {
    pub q: Option<String>,
    pub category: Option<String>,
    pub brand: Option<String>,
    pub min_price: Option<i64>,
    pub max_price: Option<i64>,
    pub in_stock: Option<bool>,
    pub featured: Option<bool>,
    pub sort: Option<String>,
    pub page: Option<i64>,
    pub limit: Option<i64>,
}

#[derive(Debug, Deserialize, IntoParams)]
pub struct ProductSuggestionsQuery {
    pub q: Option<String>,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct ProductListItemDto {
    pub id: Uuid,
    pub name: String,
    pub slug: String,
    pub thumbnail_url: String,
    pub brand: BrandBriefDto,
    pub category: CategoryBriefDto,
    pub min_sale_price: i64,
    pub min_original_price: i64,
    pub total_stock: i64,
    pub is_featured: bool,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Serialize, sqlx::FromRow, ToSchema)]
pub struct ProductSuggestionDto {
    pub id: Uuid,
    pub name: String,
    pub slug: String,
    pub thumbnail_url: String,
    pub brand_name: String,
    pub min_sale_price: i64,
}

#[derive(Debug, Serialize, sqlx::FromRow, ToSchema)]
pub struct ProductImageDto {
    pub id: Uuid,
    pub variant_id: Option<Uuid>,
    pub image_url: String,
    pub alt_text: Option<String>,
    pub display_order: i32,
    pub is_primary: bool,
}

#[derive(Debug, Serialize, sqlx::FromRow, ToSchema)]
pub struct ProductVariantDto {
    pub id: Uuid,
    pub sku: String,
    pub color: Option<String>,
    pub configuration: Option<String>,
    pub original_price: i64,
    pub sale_price: i64,
    pub stock_quantity: i32,
    pub is_active: bool,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct ProductDetailDto {
    pub id: Uuid,
    pub name: String,
    pub slug: String,
    pub short_description: Option<String>,
    pub description: Option<String>,
    pub thumbnail_url: String,
    pub is_featured: bool,
    pub category: CategoryBriefDto,
    pub brand: BrandBriefDto,
    pub specifications: Vec<ProductSpecItem>,
    pub images: Vec<ProductImageDto>,
    pub variants: Vec<ProductVariantDto>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct ValidateVariantsRequest {
    pub variant_ids: Vec<Uuid>,
}

#[derive(Debug, Serialize, sqlx::FromRow, ToSchema)]
pub struct ValidatedVariantDto {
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
    pub stock_quantity: i32,
    pub is_available: bool,
}
