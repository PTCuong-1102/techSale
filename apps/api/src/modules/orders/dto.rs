use crate::common::{OrderStatus, PaymentMethod, PaymentStatus};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use utoipa::{IntoParams, ToSchema};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize, ToSchema)]
pub struct ShippingAddressSnapshot {
    pub recipient_name: String,
    pub phone: String,
    pub province: String,
    pub district: String,
    pub ward: String,
    pub street_address: String,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct CreateOrderRequest {
    pub address_id: Uuid,
    pub payment_method: PaymentMethod,
    pub note: Option<String>,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct CreateOrderResponse {
    pub order_id: Uuid,
    pub order_code: String,
    pub order_status: OrderStatus,
    pub payment_method: PaymentMethod,
    pub payment_status: PaymentStatus,
    pub total_amount: i64,
    pub payment_url: Option<String>,
    pub expires_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Deserialize, IntoParams)]
pub struct UserOrdersQuery {
    pub status: Option<OrderStatus>,
    pub page: Option<i64>,
    pub limit: Option<i64>,
}

#[derive(Debug, Serialize, sqlx::FromRow, ToSchema)]
pub struct OrderItemDto {
    pub id: Uuid,
    pub variant_id: Option<Uuid>,
    pub product_name_snapshot: String,
    pub variant_name_snapshot: Option<String>,
    pub sku_snapshot: String,
    pub unit_price: i64,
    pub quantity: i32,
    pub line_total: i64,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct OrderSummaryDto {
    pub id: Uuid,
    pub order_code: String,
    pub order_status: OrderStatus,
    pub payment_method: PaymentMethod,
    pub payment_status: PaymentStatus,
    pub subtotal: i64,
    pub shipping_fee: i64,
    pub total_amount: i64,
    pub items_count: i64,
    pub preview_items: Vec<OrderItemDto>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct OrderDetailDto {
    pub id: Uuid,
    pub order_code: String,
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
}

#[derive(Debug, Serialize, sqlx::FromRow, ToSchema)]
pub struct OrderStatusPollDto {
    pub order_id: Uuid,
    pub order_code: String,
    pub order_status: OrderStatus,
    pub payment_method: PaymentMethod,
    pub payment_status: PaymentStatus,
    pub total_amount: i64,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct CancelOrderRequest {
    pub cancel_reason: Option<String>,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct CancelOrderResponse {
    pub id: Uuid,
    pub order_status: OrderStatus,
    pub cancel_reason: Option<String>,
}
