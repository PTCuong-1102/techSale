pub mod common;
pub mod config;
pub mod error;
pub mod jobs;
pub mod middleware;
pub mod modules;
pub mod providers;

use crate::{
    config::AppState,
    middleware::rate_limit::{RateLimitConfig, rate_limit_middleware},
    modules::{admin, auth, cart, catalog, orders, payments},
};
use axum::{
    Json, Router,
    extract::State,
    http::{HeaderValue, Method, header},
    middleware as axum_mw,
    routing::{get, patch, post, put},
};
use tower_http::{
    compression::CompressionLayer,
    cors::CorsLayer,
    limit::RequestBodyLimitLayer,
    services::ServeDir,
    set_header::SetResponseHeaderLayer,
    trace::TraceLayer,
};
use utoipa::OpenApi;
use utoipa_swagger_ui::SwaggerUi;

#[derive(OpenApi)]
#[openapi(
    info(
        title = "techSale REST API",
        version = "1.0.0",
        description = "API nền tảng thương mại điện tử thiết bị điện tử techSale"
    ),
    paths(
        auth::handler::register,
        auth::handler::login,
        auth::handler::logout,
        auth::handler::me,
        auth::handler::update_me,
        auth::handler::list_addresses,
        auth::handler::create_address,
        auth::handler::update_address,
        auth::handler::delete_address,
        catalog::handler::list_categories,
        catalog::handler::list_brands,
        catalog::handler::list_products,
        catalog::handler::product_suggestions,
        catalog::handler::get_product,
        catalog::handler::validate_variants,
        cart::handler::get_cart,
        cart::handler::add_item,
        cart::handler::update_item,
        cart::handler::delete_item,
        cart::handler::merge_cart,
        orders::handler::create_order,
        orders::handler::list_orders,
        orders::handler::get_order,
        orders::handler::get_order_status,
        orders::handler::cancel_order,
        payments::handler::payment_webhook,
        payments::handler::mock_payment_action,
        admin::handler::dashboard_summary,
        admin::handler::revenue_chart,
        admin::handler::low_stock,
        admin::handler::list_categories,
        admin::handler::create_category,
        admin::handler::update_category,
        admin::handler::list_brands,
        admin::handler::create_brand,
        admin::handler::update_brand,
        admin::handler::presign_upload,
        admin::handler::list_products,
        admin::handler::get_product,
        admin::handler::create_product,
        admin::handler::update_product,
        admin::handler::patch_product_status,
        admin::handler::list_orders,
        admin::handler::get_order,
        admin::handler::update_order_status,
    ),
    components(schemas(
        error::ErrorDetail,
        error::ErrorBody,
        error::ErrorEnvelope,
        common::UserRole,
        common::OrderStatus,
        common::PaymentMethod,
        common::PaymentStatus,
        common::TransactionStatus,
        common::PaginationMeta,
        auth::dto::RegisterRequest,
        auth::dto::LoginRequest,
        auth::dto::UserDto,
        auth::dto::UpdateProfileRequest,
        auth::dto::AddressDto,
        auth::dto::CreateAddressRequest,
        auth::dto::UpdateAddressRequest,
        auth::dto::MessageDto,
        catalog::dto::ProductSpecItem,
        catalog::dto::CategoryDto,
        catalog::dto::BrandBriefDto,
        catalog::dto::CategoryBriefDto,
        catalog::dto::BrandDto,
        catalog::dto::ProductListItemDto,
        catalog::dto::ProductSuggestionDto,
        catalog::dto::ProductImageDto,
        catalog::dto::ProductVariantDto,
        catalog::dto::ProductDetailDto,
        catalog::dto::ValidateVariantsRequest,
        catalog::dto::ValidatedVariantDto,
        cart::dto::CartItemDto,
        cart::dto::CartDto,
        cart::dto::AddCartItemRequest,
        cart::dto::UpdateCartItemRequest,
        cart::dto::MergeCartItemInput,
        cart::dto::MergeCartRequest,
        cart::dto::MergeCartResponse,
        orders::dto::ShippingAddressSnapshot,
        orders::dto::CreateOrderRequest,
        orders::dto::CreateOrderResponse,
        orders::dto::OrderItemDto,
        orders::dto::OrderSummaryDto,
        orders::dto::OrderDetailDto,
        orders::dto::OrderStatusPollDto,
        orders::dto::CancelOrderRequest,
        orders::dto::CancelOrderResponse,
        payments::dto::WebhookAckDto,
        payments::dto::MockPaymentActionRequest,
        payments::dto::MockPaymentActionResponse,
        admin::dto::DashboardSummaryDto,
        admin::dto::RevenueChartPointDto,
        admin::dto::LowStockVariantDto,
        admin::dto::AdminCategoryDto,
        admin::dto::CreateCategoryRequest,
        admin::dto::UpdateCategoryRequest,
        admin::dto::AdminBrandDto,
        admin::dto::CreateBrandRequest,
        admin::dto::UpdateBrandRequest,
        admin::dto::PresignUploadRequest,
        admin::dto::PresignUploadResponse,
        admin::dto::AdminProductListItemDto,
        admin::dto::AdminProductDetailDto,
        admin::dto::UpsertProductImageInput,
        admin::dto::UpsertProductVariantInput,
        admin::dto::UpsertProductRequest,
        admin::dto::PatchProductStatusRequest,
        admin::dto::AdminOrderListItemDto,
        admin::dto::PaymentTransactionDto,
        admin::dto::AdminOrderDetailDto,
        admin::dto::UpdateOrderStatusRequest,
        admin::dto::UpdateOrderStatusResponse,
    ))
)]
pub struct ApiDoc;

async fn health_check(
    State(state): State<AppState>,
) -> Result<Json<serde_json::Value>, error::AppError> {
    sqlx::query("SELECT 1").execute(&state.pool).await?;
    Ok(Json(serde_json::json!({ "status": "ok" })))
}

pub fn build_app(state: AppState) -> Router {
    let auth_rate_limit = RateLimitConfig {
        bucket: "auth",
        max_requests: 10,
        window_secs: 60,
    };
    let order_rate_limit = RateLimitConfig {
        bucket: "orders",
        max_requests: 5,
        window_secs: 60,
    };

    let auth_limited_routes = Router::new()
        .route("/auth/register", post(auth::handler::register))
        .route("/auth/login", post(auth::handler::login))
        .layer(axum_mw::from_fn_with_state(
            (state.clone(), auth_rate_limit),
            rate_limit_middleware,
        ));

    let order_create_route = Router::new()
        .route("/orders", post(orders::handler::create_order))
        .layer(axum_mw::from_fn_with_state(
            (state.clone(), order_rate_limit),
            rate_limit_middleware,
        ));

    let mut api_router = Router::new()
        .merge(auth_limited_routes)
        .merge(order_create_route)
        .route("/auth/logout", post(auth::handler::logout))
        .route("/auth/me", get(auth::handler::me))
        .route("/users/me", patch(auth::handler::update_me))
        .route(
            "/users/me/addresses",
            get(auth::handler::list_addresses).post(auth::handler::create_address),
        )
        .route(
            "/users/me/addresses/{id}",
            patch(auth::handler::update_address).delete(auth::handler::delete_address),
        )
        .route("/categories", get(catalog::handler::list_categories))
        .route("/brands", get(catalog::handler::list_brands))
        .route("/products", get(catalog::handler::list_products))
        .route(
            "/products/suggestions",
            get(catalog::handler::product_suggestions),
        )
        .route("/products/{slug}", get(catalog::handler::get_product))
        .route(
            "/products/variants/validate",
            post(catalog::handler::validate_variants),
        )
        .route("/cart", get(cart::handler::get_cart))
        .route("/cart/items", post(cart::handler::add_item))
        .route(
            "/cart/items/{variant_id}",
            patch(cart::handler::update_item).delete(cart::handler::delete_item),
        )
        .route("/cart/merge", post(cart::handler::merge_cart))
        .route("/orders", get(orders::handler::list_orders))
        .route("/orders/{id}", get(orders::handler::get_order))
        .route(
            "/orders/code/{order_code}/status",
            get(orders::handler::get_order_status),
        )
        .route("/orders/{id}/cancel", post(orders::handler::cancel_order))
        .route("/webhooks/payment", post(payments::handler::payment_webhook))
        .route(
            "/admin/dashboard/summary",
            get(admin::handler::dashboard_summary),
        )
        .route(
            "/admin/dashboard/revenue-chart",
            get(admin::handler::revenue_chart),
        )
        .route(
            "/admin/dashboard/low-stock",
            get(admin::handler::low_stock),
        )
        .route(
            "/admin/categories",
            get(admin::handler::list_categories).post(admin::handler::create_category),
        )
        .route(
            "/admin/categories/{id}",
            patch(admin::handler::update_category),
        )
        .route(
            "/admin/brands",
            get(admin::handler::list_brands).post(admin::handler::create_brand),
        )
        .route("/admin/brands/{id}", patch(admin::handler::update_brand))
        .route(
            "/admin/uploads/presign",
            post(admin::handler::presign_upload),
        )
        .route(
            "/admin/products",
            get(admin::handler::list_products).post(admin::handler::create_product),
        )
        .route(
            "/admin/products/{id}",
            get(admin::handler::get_product).put(admin::handler::update_product),
        )
        .route(
            "/admin/products/{id}/status",
            patch(admin::handler::patch_product_status),
        )
        .route("/admin/orders", get(admin::handler::list_orders))
        .route("/admin/orders/{id}", get(admin::handler::get_order))
        .route(
            "/admin/orders/{id}/status",
            patch(admin::handler::update_order_status),
        );

    if state.storage.is_local() {
        api_router = api_router.route(
            "/admin/uploads/local/{*key}",
            put(admin::handler::local_upload_put),
        );
    }

    if state.payment.provider_name() == "MOCK" {
        api_router = api_router.route(
            "/dev/mock-payment/{order_code}",
            post(payments::handler::mock_payment_action),
        );
    }

    let cors_origin = state
        .config
        .cors_origin
        .parse::<HeaderValue>()
        .unwrap_or_else(|_| HeaderValue::from_static("http://localhost:3000"));

    let cors = CorsLayer::new()
        .allow_origin(cors_origin)
        .allow_methods([
            Method::GET,
            Method::POST,
            Method::PUT,
            Method::PATCH,
            Method::DELETE,
            Method::OPTIONS,
        ])
        .allow_headers([header::CONTENT_TYPE, header::AUTHORIZATION, header::ACCEPT])
        .allow_credentials(true);

    let uploads_service = ServeDir::new(&state.config.uploads_dir);

    Router::new()
        .route("/health", get(health_check))
        .nest("/api/v1", api_router)
        .nest_service("/uploads", uploads_service)
        .merge(SwaggerUi::new("/swagger-ui").url("/api-docs/openapi.json", ApiDoc::openapi()))
        .layer(RequestBodyLimitLayer::new(6 * 1024 * 1024))
        .layer(CompressionLayer::new())
        .layer(TraceLayer::new_for_http())
        .layer(cors)
        .layer(SetResponseHeaderLayer::if_not_present(
            header::X_CONTENT_TYPE_OPTIONS,
            HeaderValue::from_static("nosniff"),
        ))
        .layer(SetResponseHeaderLayer::if_not_present(
            header::X_FRAME_OPTIONS,
            HeaderValue::from_static("DENY"),
        ))
        .layer(SetResponseHeaderLayer::if_not_present(
            header::REFERRER_POLICY,
            HeaderValue::from_static("strict-origin-when-cross-origin"),
        ))
        .layer(SetResponseHeaderLayer::if_not_present(
            header::HeaderName::from_static("permissions-policy"),
            HeaderValue::from_static("camera=(), microphone=(), geolocation=()"),
        ))
        .with_state(state)
}
