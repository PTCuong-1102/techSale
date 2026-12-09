use axum::{
    Json,
    http::StatusCode,
    response::{IntoResponse, Response},
};
use serde::Serialize;
use utoipa::ToSchema;
use validator::ValidationErrors;

#[derive(Debug, Serialize, ToSchema)]
pub struct ErrorDetail {
    pub field: String,
    pub reason: String,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct ErrorBody {
    pub code: String,
    pub message: String,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub details: Vec<ErrorDetail>,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct ErrorEnvelope {
    pub error: ErrorBody,
}

#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error("{message}")]
    BadRequest {
        code: &'static str,
        message: String,
        details: Vec<ErrorDetail>,
    },
    #[error("{message}")]
    Unauthorized {
        code: &'static str,
        message: String,
    },
    #[error("{message}")]
    Forbidden {
        code: &'static str,
        message: String,
    },
    #[error("{0}")]
    NotFound(String),
    #[error("{message}")]
    Conflict {
        code: &'static str,
        message: String,
        details: Vec<ErrorDetail>,
    },
    #[error("Quá nhiều yêu cầu, vui lòng thử lại sau.")]
    RateLimitExceeded,
    #[error("Lỗi cổng thanh toán: {0}")]
    PaymentGateway(String),
    #[error("Lỗi hệ thống nội bộ: {0}")]
    Internal(String),
}

impl AppError {
    pub fn invalid_input(message: impl Into<String>) -> Self {
        Self::BadRequest {
            code: "INVALID_INPUT",
            message: message.into(),
            details: vec![],
        }
    }

    pub fn invalid_input_details(message: impl Into<String>, details: Vec<ErrorDetail>) -> Self {
        Self::BadRequest {
            code: "INVALID_INPUT",
            message: message.into(),
            details,
        }
    }

    pub fn invalid_status_transition(message: impl Into<String>) -> Self {
        Self::BadRequest {
            code: "INVALID_STATUS_TRANSITION",
            message: message.into(),
            details: vec![],
        }
    }

    pub fn empty_cart() -> Self {
        Self::BadRequest {
            code: "EMPTY_CART",
            message: "Giỏ hàng hiện đang trống.".to_string(),
            details: vec![],
        }
    }

    pub fn unauthorized(message: impl Into<String>) -> Self {
        Self::Unauthorized {
            code: "UNAUTHORIZED",
            message: message.into(),
        }
    }

    pub fn invalid_credentials() -> Self {
        Self::Unauthorized {
            code: "INVALID_CREDENTIALS",
            message: "Email hoặc mật khẩu không chính xác.".to_string(),
        }
    }

    pub fn forbidden(message: impl Into<String>) -> Self {
        Self::Forbidden {
            code: "FORBIDDEN",
            message: message.into(),
        }
    }

    pub fn account_locked() -> Self {
        Self::Forbidden {
            code: "ACCOUNT_LOCKED",
            message: "Tài khoản của bạn đã bị khóa.".to_string(),
        }
    }

    pub fn insufficient_stock(message: impl Into<String>, details: Vec<ErrorDetail>) -> Self {
        Self::Conflict {
            code: "INSUFFICIENT_STOCK",
            message: message.into(),
            details,
        }
    }

    pub fn conflict(code: &'static str, message: impl Into<String>) -> Self {
        Self::Conflict {
            code,
            message: message.into(),
            details: vec![],
        }
    }
}

impl From<ValidationErrors> for AppError {
    fn from(err: ValidationErrors) -> Self {
        let mut details = Vec::new();
        for (field, errors) in err.field_errors() {
            for e in errors {
                let reason = e
                    .message
                    .as_ref()
                    .map(|m| m.to_string())
                    .unwrap_or_else(|| format!("Invalid value ({})", e.code));
                details.push(ErrorDetail {
                    field: field.to_string(),
                    reason,
                });
            }
        }
        AppError::invalid_input_details("Dữ liệu đầu vào không hợp lệ.", details)
    }
}

impl From<sqlx::Error> for AppError {
    fn from(err: sqlx::Error) -> Self {
        match &err {
            sqlx::Error::RowNotFound => AppError::NotFound("Không tìm thấy dữ liệu yêu cầu.".to_string()),
            sqlx::Error::Database(db_err) => {
                let code = db_err.code().unwrap_or_default();
                if code == "23505" {
                    let constraint = db_err.constraint().unwrap_or_default();
                    if constraint.contains("email") {
                        return AppError::conflict("DUPLICATE_EMAIL", "Email này đã được sử dụng.");
                    }
                    if constraint.contains("sku") {
                        return AppError::conflict("DUPLICATE_SKU", "Mã SKU đã tồn tại trong hệ thống.");
                    }
                    if constraint.contains("slug") {
                        return AppError::conflict("DUPLICATE_SLUG", "Slug đường dẫn đã tồn tại.");
                    }
                    if constraint.contains("combo") {
                        return AppError::conflict(
                            "DUPLICATE_VARIANT",
                            "Tổ hợp màu sắc và cấu hình đã tồn tại.",
                        );
                    }
                    return AppError::conflict("CONFLICT", "Dữ liệu bị trùng lặp.");
                }
                if code == "23503" {
                    return AppError::invalid_input("Tham chiếu dữ liệu không tồn tại hoặc đang được sử dụng.");
                }
                if code == "23514" {
                    return AppError::invalid_input("Dữ liệu vi phạm ràng buộc hợp lệ.");
                }
                tracing::error!(error = %err, "Database error");
                AppError::Internal("Lỗi truy vấn cơ sở dữ liệu.".to_string())
            }
            _ => {
                tracing::error!(error = %err, "SQLx error");
                AppError::Internal("Lỗi kết nối cơ sở dữ liệu.".to_string())
            }
        }
    }
}

impl IntoResponse for AppError {
    fn into_response(self) -> Response {
        let (status, code, message, details) = match self {
            AppError::BadRequest {
                code,
                message,
                details,
            } => (StatusCode::BAD_REQUEST, code, message, details),
            AppError::Unauthorized { code, message } => {
                (StatusCode::UNAUTHORIZED, code, message, vec![])
            }
            AppError::Forbidden { code, message } => (StatusCode::FORBIDDEN, code, message, vec![]),
            AppError::NotFound(message) => (StatusCode::NOT_FOUND, "NOT_FOUND", message, vec![]),
            AppError::Conflict {
                code,
                message,
                details,
            } => (StatusCode::CONFLICT, code, message, details),
            AppError::RateLimitExceeded => (
                StatusCode::TOO_MANY_REQUESTS,
                "RATE_LIMIT_EXCEEDED",
                "Quá nhiều yêu cầu, vui lòng thử lại sau.".to_string(),
                vec![],
            ),
            AppError::PaymentGateway(msg) => (
                StatusCode::BAD_GATEWAY,
                "PAYMENT_GATEWAY_ERROR",
                msg,
                vec![],
            ),
            AppError::Internal(msg) => {
                tracing::error!(detail = %msg, "Internal server error");
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    "INTERNAL_ERROR",
                    "Đã xảy ra lỗi hệ thống.".to_string(),
                    vec![],
                )
            }
        };

        let body = ErrorEnvelope {
            error: ErrorBody {
                code: code.to_string(),
                message,
                details,
            },
        };
        (status, Json(body)).into_response()
    }
}
