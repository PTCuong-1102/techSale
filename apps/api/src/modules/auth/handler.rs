use super::{
    dto::{
        AddressDto, CreateAddressRequest, LoginRequest, MessageDto, RegisterRequest,
        UpdateAddressRequest, UpdateProfileRequest, UserDto,
    },
    service,
};
use crate::{
    common::ApiResponse,
    config::AppState,
    error::AppError,
    middleware::auth::{CurrentUser, build_auth_cookie, build_clear_cookie, sign_jwt},
};
use axum::{
    Json,
    extract::{Path, State},
    http::StatusCode,
};
use axum_extra::extract::CookieJar;
use uuid::Uuid;
use validator::Validate;

#[utoipa::path(
    post,
    path = "/api/v1/auth/register",
    tag = "Auth",
    request_body = RegisterRequest,
    responses(
        (status = 201, description = "Đăng ký thành công", body = ApiResponse<UserDto>),
        (status = 400, description = "Dữ liệu không hợp lệ"),
        (status = 409, description = "Email đã tồn tại")
    )
)]
pub async fn register(
    State(state): State<AppState>,
    jar: CookieJar,
    Json(req): Json<RegisterRequest>,
) -> Result<(StatusCode, CookieJar, Json<ApiResponse<UserDto>>), AppError> {
    req.validate()?;
    let user = service::register(&state.pool, req).await?;
    let token = sign_jwt(user.id, user.role, &state.config.jwt_secret)?;
    let jar = jar.add(build_auth_cookie(token, state.config.cookie_secure));
    Ok((StatusCode::CREATED, jar, Json(ApiResponse::new(user))))
}

#[utoipa::path(
    post,
    path = "/api/v1/auth/login",
    tag = "Auth",
    request_body = LoginRequest,
    responses(
        (status = 200, description = "Đăng nhập thành công", body = ApiResponse<UserDto>),
        (status = 401, description = "Sai thông tin đăng nhập")
    )
)]
pub async fn login(
    State(state): State<AppState>,
    jar: CookieJar,
    Json(req): Json<LoginRequest>,
) -> Result<(CookieJar, Json<ApiResponse<UserDto>>), AppError> {
    req.validate()?;
    let user = service::login(&state.pool, req).await?;
    let token = sign_jwt(user.id, user.role, &state.config.jwt_secret)?;
    let jar = jar.add(build_auth_cookie(token, state.config.cookie_secure));
    Ok((jar, Json(ApiResponse::new(user))))
}

#[utoipa::path(
    post,
    path = "/api/v1/auth/logout",
    tag = "Auth",
    responses(
        (status = 200, description = "Đăng xuất thành công", body = ApiResponse<MessageDto>)
    )
)]
pub async fn logout(
    State(state): State<AppState>,
    jar: CookieJar,
) -> (CookieJar, Json<ApiResponse<MessageDto>>) {
    let jar = jar.remove(build_clear_cookie(state.config.cookie_secure));
    (
        jar,
        Json(ApiResponse::new(MessageDto {
            message: "Đã đăng xuất.".to_string(),
        })),
    )
}

#[utoipa::path(
    get,
    path = "/api/v1/auth/me",
    tag = "Auth",
    responses(
        (status = 200, description = "Thông tin người dùng hiện tại", body = ApiResponse<UserDto>),
        (status = 401, description = "Chưa đăng nhập")
    )
)]
pub async fn me(
    State(state): State<AppState>,
    current_user: CurrentUser,
) -> Result<Json<ApiResponse<UserDto>>, AppError> {
    let user = service::get_user_by_id(&state.pool, current_user.id).await?;
    Ok(Json(ApiResponse::new(user)))
}

#[utoipa::path(
    patch,
    path = "/api/v1/users/me",
    tag = "Users",
    request_body = UpdateProfileRequest,
    responses(
        (status = 200, description = "Cập nhật hồ sơ thành công", body = ApiResponse<UserDto>)
    )
)]
pub async fn update_me(
    State(state): State<AppState>,
    current_user: CurrentUser,
    Json(req): Json<UpdateProfileRequest>,
) -> Result<Json<ApiResponse<UserDto>>, AppError> {
    req.validate()?;
    let user = service::update_profile(&state.pool, current_user.id, req).await?;
    Ok(Json(ApiResponse::new(user)))
}

#[utoipa::path(
    get,
    path = "/api/v1/users/me/addresses",
    tag = "Users",
    responses(
        (status = 200, description = "Danh sách địa chỉ giao hàng", body = ApiResponse<Vec<AddressDto>>)
    )
)]
pub async fn list_addresses(
    State(state): State<AppState>,
    current_user: CurrentUser,
) -> Result<Json<ApiResponse<Vec<AddressDto>>>, AppError> {
    let items = service::list_addresses(&state.pool, current_user.id).await?;
    Ok(Json(ApiResponse::new(items)))
}

#[utoipa::path(
    post,
    path = "/api/v1/users/me/addresses",
    tag = "Users",
    request_body = CreateAddressRequest,
    responses(
        (status = 201, description = "Thêm địa chỉ thành công", body = ApiResponse<AddressDto>)
    )
)]
pub async fn create_address(
    State(state): State<AppState>,
    current_user: CurrentUser,
    Json(req): Json<CreateAddressRequest>,
) -> Result<(StatusCode, Json<ApiResponse<AddressDto>>), AppError> {
    req.validate()?;
    let addr = service::create_address(&state.pool, current_user.id, req).await?;
    Ok((StatusCode::CREATED, Json(ApiResponse::new(addr))))
}

#[utoipa::path(
    patch,
    path = "/api/v1/users/me/addresses/{id}",
    tag = "Users",
    params(("id" = Uuid, Path, description = "ID địa chỉ")),
    request_body = UpdateAddressRequest,
    responses(
        (status = 200, description = "Cập nhật địa chỉ thành công", body = ApiResponse<AddressDto>)
    )
)]
pub async fn update_address(
    State(state): State<AppState>,
    current_user: CurrentUser,
    Path(id): Path<Uuid>,
    Json(req): Json<UpdateAddressRequest>,
) -> Result<Json<ApiResponse<AddressDto>>, AppError> {
    req.validate()?;
    let addr = service::update_address(&state.pool, current_user.id, id, req).await?;
    Ok(Json(ApiResponse::new(addr)))
}

#[utoipa::path(
    delete,
    path = "/api/v1/users/me/addresses/{id}",
    tag = "Users",
    params(("id" = Uuid, Path, description = "ID địa chỉ")),
    responses(
        (status = 200, description = "Xóa địa chỉ thành công", body = ApiResponse<MessageDto>)
    )
)]
pub async fn delete_address(
    State(state): State<AppState>,
    current_user: CurrentUser,
    Path(id): Path<Uuid>,
) -> Result<Json<ApiResponse<MessageDto>>, AppError> {
    service::delete_address(&state.pool, current_user.id, id).await?;
    Ok(Json(ApiResponse::new(MessageDto {
        message: "Đã xóa địa chỉ.".to_string(),
    })))
}
