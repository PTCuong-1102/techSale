use super::dto::{
    AddressDto, CreateAddressRequest, LoginRequest, RegisterRequest, UpdateAddressRequest,
    UpdateProfileRequest, UserDto,
};
use crate::{
    common::{UserRole, normalize_email},
    error::AppError,
};
use argon2::{
    Argon2, PasswordHash, PasswordHasher, PasswordVerifier,
    password_hash::{SaltString, rand_core::OsRng},
};
use sqlx::PgPool;
use uuid::Uuid;

pub fn hash_password(password: &str) -> Result<String, AppError> {
    let salt = SaltString::generate(&mut OsRng);
    Argon2::default()
        .hash_password(password.as_bytes(), &salt)
        .map(|h| h.to_string())
        .map_err(|e| AppError::Internal(format!("Password hash error: {e}")))
}

pub fn verify_password(password: &str, hash: &str) -> bool {
    let Ok(parsed) = PasswordHash::new(hash) else {
        return false;
    };
    Argon2::default()
        .verify_password(password.as_bytes(), &parsed)
        .is_ok()
}

pub async fn register(pool: &PgPool, req: RegisterRequest) -> Result<UserDto, AppError> {
    let email = normalize_email(&req.email);
    let full_name = req.full_name.trim().to_string();
    if full_name.is_empty() {
        return Err(AppError::invalid_input("Họ và tên không được để trống."));
    }
    let password_hash = hash_password(&req.password)?;

    let mut tx = pool.begin().await?;

    let existing: Option<(Uuid,)> = sqlx::query_as("SELECT id FROM users WHERE email = $1")
        .bind(&email)
        .fetch_optional(&mut *tx)
        .await?;
    if existing.is_some() {
        return Err(AppError::conflict(
            "DUPLICATE_EMAIL",
            "Email này đã được đăng ký.",
        ));
    }

    let user = sqlx::query_as::<_, UserDto>(
        r#"
        INSERT INTO users (email, password_hash, full_name, role, is_active)
        VALUES ($1, $2, $3, $4, TRUE)
        RETURNING id, email, full_name, phone, role, is_active, created_at
        "#,
    )
    .bind(&email)
    .bind(&password_hash)
    .bind(&full_name)
    .bind(UserRole::User)
    .fetch_one(&mut *tx)
    .await?;

    sqlx::query("INSERT INTO carts (user_id) VALUES ($1)")
        .bind(user.id)
        .execute(&mut *tx)
        .await?;

    tx.commit().await?;
    Ok(user)
}

#[derive(sqlx::FromRow)]
struct LoginUserRow {
    id: Uuid,
    email: String,
    password_hash: String,
    full_name: String,
    phone: Option<String>,
    role: UserRole,
    is_active: bool,
    created_at: chrono::DateTime<chrono::Utc>,
}

pub async fn login(pool: &PgPool, req: LoginRequest) -> Result<UserDto, AppError> {
    let email = normalize_email(&req.email);
    let row = sqlx::query_as::<_, LoginUserRow>(
        "SELECT id, email, password_hash, full_name, phone, role, is_active, created_at FROM users WHERE email = $1",
    )
    .bind(&email)
    .fetch_optional(pool)
    .await?
    .ok_or_else(AppError::invalid_credentials)?;

    if !verify_password(&req.password, &row.password_hash) {
        return Err(AppError::invalid_credentials());
    }

    if !row.is_active {
        return Err(AppError::account_locked());
    }

    Ok(UserDto {
        id: row.id,
        email: row.email,
        full_name: row.full_name,
        phone: row.phone,
        role: row.role,
        is_active: row.is_active,
        created_at: row.created_at,
    })
}

pub async fn get_user_by_id(pool: &PgPool, user_id: Uuid) -> Result<UserDto, AppError> {
    let user = sqlx::query_as::<_, UserDto>(
        "SELECT id, email, full_name, phone, role, is_active, created_at FROM users WHERE id = $1",
    )
    .bind(user_id)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| AppError::NotFound("Không tìm thấy người dùng.".to_string()))?;
    Ok(user)
}

pub async fn update_profile(
    pool: &PgPool,
    user_id: Uuid,
    req: UpdateProfileRequest,
) -> Result<UserDto, AppError> {
    let full_name = req.full_name.trim().to_string();
    let phone = req
        .phone
        .map(|p| p.trim().to_string())
        .filter(|p| !p.is_empty());

    let user = sqlx::query_as::<_, UserDto>(
        r#"
        UPDATE users
        SET full_name = $1, phone = $2, updated_at = NOW()
        WHERE id = $3
        RETURNING id, email, full_name, phone, role, is_active, created_at
        "#,
    )
    .bind(full_name)
    .bind(phone)
    .bind(user_id)
    .fetch_one(pool)
    .await?;

    Ok(user)
}

pub async fn list_addresses(pool: &PgPool, user_id: Uuid) -> Result<Vec<AddressDto>, AppError> {
    let rows = sqlx::query_as::<_, AddressDto>(
        r#"
        SELECT id, recipient_name, phone, province, district, ward, street_address, is_default, created_at, updated_at
        FROM addresses
        WHERE user_id = $1
        ORDER BY is_default DESC, created_at DESC
        "#,
    )
    .bind(user_id)
    .fetch_all(pool)
    .await?;
    Ok(rows)
}

pub async fn create_address(
    pool: &PgPool,
    user_id: Uuid,
    req: CreateAddressRequest,
) -> Result<AddressDto, AppError> {
    let mut tx = pool.begin().await?;

    let existing_count: (i64,) =
        sqlx::query_as("SELECT COUNT(*) FROM addresses WHERE user_id = $1")
            .bind(user_id)
            .fetch_one(&mut *tx)
            .await?;

    let should_default = req.is_default || existing_count.0 == 0;
    if should_default {
        sqlx::query("UPDATE addresses SET is_default = FALSE, updated_at = NOW() WHERE user_id = $1")
            .bind(user_id)
            .execute(&mut *tx)
            .await?;
    }

    let addr = sqlx::query_as::<_, AddressDto>(
        r#"
        INSERT INTO addresses (user_id, recipient_name, phone, province, district, ward, street_address, is_default)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        RETURNING id, recipient_name, phone, province, district, ward, street_address, is_default, created_at, updated_at
        "#,
    )
    .bind(user_id)
    .bind(req.recipient_name.trim())
    .bind(req.phone.trim())
    .bind(req.province.trim())
    .bind(req.district.trim())
    .bind(req.ward.trim())
    .bind(req.street_address.trim())
    .bind(should_default)
    .fetch_one(&mut *tx)
    .await?;

    tx.commit().await?;
    Ok(addr)
}

pub async fn update_address(
    pool: &PgPool,
    user_id: Uuid,
    address_id: Uuid,
    req: UpdateAddressRequest,
) -> Result<AddressDto, AppError> {
    let mut tx = pool.begin().await?;

    let current = sqlx::query_as::<_, AddressDto>(
        r#"
        SELECT id, recipient_name, phone, province, district, ward, street_address, is_default, created_at, updated_at
        FROM addresses
        WHERE id = $1 AND user_id = $2
        "#,
    )
    .bind(address_id)
    .bind(user_id)
    .fetch_optional(&mut *tx)
    .await?
    .ok_or_else(|| AppError::NotFound("Không tìm thấy địa chỉ.".to_string()))?;

    let is_default = req.is_default.unwrap_or(current.is_default);
    if is_default && !current.is_default {
        sqlx::query("UPDATE addresses SET is_default = FALSE, updated_at = NOW() WHERE user_id = $1")
            .bind(user_id)
            .execute(&mut *tx)
            .await?;
    }

    let updated = sqlx::query_as::<_, AddressDto>(
        r#"
        UPDATE addresses
        SET recipient_name = $1,
            phone = $2,
            province = $3,
            district = $4,
            ward = $5,
            street_address = $6,
            is_default = $7,
            updated_at = NOW()
        WHERE id = $8 AND user_id = $9
        RETURNING id, recipient_name, phone, province, district, ward, street_address, is_default, created_at, updated_at
        "#,
    )
    .bind(req.recipient_name.as_deref().unwrap_or(&current.recipient_name).trim())
    .bind(req.phone.as_deref().unwrap_or(&current.phone).trim())
    .bind(req.province.as_deref().unwrap_or(&current.province).trim())
    .bind(req.district.as_deref().unwrap_or(&current.district).trim())
    .bind(req.ward.as_deref().unwrap_or(&current.ward).trim())
    .bind(req.street_address.as_deref().unwrap_or(&current.street_address).trim())
    .bind(is_default)
    .bind(address_id)
    .bind(user_id)
    .fetch_one(&mut *tx)
    .await?;

    tx.commit().await?;
    Ok(updated)
}

pub async fn delete_address(pool: &PgPool, user_id: Uuid, address_id: Uuid) -> Result<(), AppError> {
    let mut tx = pool.begin().await?;
    let res = sqlx::query("DELETE FROM addresses WHERE id = $1 AND user_id = $2")
        .bind(address_id)
        .bind(user_id)
        .execute(&mut *tx)
        .await?;

    if res.rows_affected() == 0 {
        return Err(AppError::NotFound("Không tìm thấy địa chỉ.".to_string()));
    }

    // Ensure a remaining address becomes default if none is default
    let has_default: (bool,) = sqlx::query_as(
        "SELECT EXISTS(SELECT 1 FROM addresses WHERE user_id = $1 AND is_default = TRUE)",
    )
    .bind(user_id)
    .fetch_one(&mut *tx)
    .await?;
    if !has_default.0 {
        sqlx::query(
            r#"
            UPDATE addresses SET is_default = TRUE, updated_at = NOW()
            WHERE id = (SELECT id FROM addresses WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1)
            "#,
        )
        .bind(user_id)
        .execute(&mut *tx)
        .await?;
    }

    tx.commit().await?;
    Ok(())
}
