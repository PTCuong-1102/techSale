use crate::common::UserRole;
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;
use uuid::Uuid;
use validator::Validate;

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct RegisterRequest {
    #[validate(email(message = "Email không đúng định dạng."))]
    pub email: String,
    #[validate(length(
        min = 8,
        max = 128,
        message = "Mật khẩu phải có từ 8 đến 128 ký tự."
    ))]
    pub password: String,
    #[validate(length(min = 1, max = 150, message = "Họ và tên không được để trống."))]
    pub full_name: String,
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct LoginRequest {
    #[validate(email(message = "Email không đúng định dạng."))]
    pub email: String,
    #[validate(length(min = 1, max = 128, message = "Mật khẩu không hợp lệ."))]
    pub password: String,
}

#[derive(Debug, Serialize, sqlx::FromRow, ToSchema)]
pub struct UserDto {
    pub id: Uuid,
    pub email: String,
    pub full_name: String,
    pub phone: Option<String>,
    pub role: UserRole,
    pub is_active: bool,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct UpdateProfileRequest {
    #[validate(length(min = 1, max = 150, message = "Họ và tên không được để trống."))]
    pub full_name: String,
    #[validate(length(max = 20, message = "Số điện thoại tối đa 20 ký tự."))]
    pub phone: Option<String>,
}

#[derive(Debug, Serialize, sqlx::FromRow, ToSchema)]
pub struct AddressDto {
    pub id: Uuid,
    pub recipient_name: String,
    pub phone: String,
    pub province: String,
    pub district: String,
    pub ward: String,
    pub street_address: String,
    pub is_default: bool,
    pub created_at: DateTime<Utc>,
    pub updated_at: DateTime<Utc>,
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct CreateAddressRequest {
    #[validate(length(min = 1, max = 150, message = "Tên người nhận không được để trống."))]
    pub recipient_name: String,
    #[validate(length(min = 8, max = 20, message = "Số điện thoại không hợp lệ."))]
    pub phone: String,
    #[validate(length(min = 1, max = 100, message = "Vui lòng nhập Tỉnh/Thành phố."))]
    pub province: String,
    #[validate(length(min = 1, max = 100, message = "Vui lòng nhập Quận/Huyện."))]
    pub district: String,
    #[validate(length(min = 1, max = 100, message = "Vui lòng nhập Phường/Xã."))]
    pub ward: String,
    #[validate(length(min = 1, max = 255, message = "Vui lòng nhập địa chỉ cụ thể."))]
    pub street_address: String,
    #[serde(default)]
    pub is_default: bool,
}

#[derive(Debug, Deserialize, Validate, ToSchema)]
pub struct UpdateAddressRequest {
    #[validate(length(min = 1, max = 150, message = "Tên người nhận không được để trống."))]
    pub recipient_name: Option<String>,
    #[validate(length(min = 8, max = 20, message = "Số điện thoại không hợp lệ."))]
    pub phone: Option<String>,
    #[validate(length(min = 1, max = 100))]
    pub province: Option<String>,
    #[validate(length(min = 1, max = 100))]
    pub district: Option<String>,
    #[validate(length(min = 1, max = 100))]
    pub ward: Option<String>,
    #[validate(length(min = 1, max = 255))]
    pub street_address: Option<String>,
    pub is_default: Option<bool>,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct MessageDto {
    pub message: String,
}
