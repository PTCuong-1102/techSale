use axum::{
    Router,
    body::Body,
    http::{Method, Request, StatusCode, header},
};
use http_body_util::BodyExt;
use serde_json::{Value, json};
use sqlx::{PgPool, postgres::PgPoolOptions};
use std::sync::Arc;
use techsale_api::{
    build_app,
    common::{OrderStatus, can_transition},
    config::{AppState, Config},
    jobs::expiration::cancel_expired_online_orders,
    providers::payment::{MockPaymentProvider, PayOsProvider},
};
use tower::ServiceExt;
use uuid::Uuid;

async fn setup_test_db() -> (PgPool, AppState, Router) {
    let db_url = std::env::var("TEST_DATABASE_URL")
        .unwrap_or_else(|_| "postgres://techsale:techsale@localhost:5432/techsale_test".into());

    let pool = PgPoolOptions::new()
        .max_connections(10)
        .connect(&db_url)
        .await
        .expect("connect test db");

    sqlx::migrate!("./migrations")
        .run(&pool)
        .await
        .expect("run migrations on test db");

    sqlx::query(
        r#"
        TRUNCATE TABLE
            payment_transactions,
            order_items,
            orders,
            cart_items,
            carts,
            product_images,
            product_variants,
            products,
            brands,
            categories,
            addresses,
            users
        RESTART IDENTITY CASCADE
        "#,
    )
    .execute(&pool)
    .await
    .expect("truncate test tables");

    let mut config = Config::from_env();
    config.database_url = db_url;
    config.cookie_secure = false;
    config.payment_provider = "mock".to_string();
    config.mock_payment_secret = "test-secret-key".to_string();
    config.uploads_dir = "/tmp/techsale_test_uploads".to_string();

    let state = AppState::new(pool.clone(), config);
    let app = build_app(state.clone());
    (pool, state, app)
}

async fn seed_single_variant(pool: &PgPool, stock: i32, price: i64) -> Uuid {
    let cat_id: Uuid = sqlx::query_scalar(
        "INSERT INTO categories (name, slug) VALUES ('Laptop', 'laptop') RETURNING id",
    )
    .fetch_one(pool)
    .await
    .unwrap();
    let brand_id: Uuid = sqlx::query_scalar(
        "INSERT INTO brands (name, slug) VALUES ('Apple', 'apple') RETURNING id",
    )
    .fetch_one(pool)
    .await
    .unwrap();
    let prod_id: Uuid = sqlx::query_scalar(
        r#"
        INSERT INTO products (category_id, brand_id, name, slug, thumbnail_url)
        VALUES ($1, $2, 'MacBook Air M3', 'macbook-air-m3', '/images/products/mba.svg')
        RETURNING id
        "#,
    )
    .bind(cat_id)
    .bind(brand_id)
    .fetch_one(pool)
    .await
    .unwrap();

    sqlx::query_scalar(
        r#"
        INSERT INTO product_variants (product_id, sku, color, configuration, original_price, sale_price, stock_quantity)
        VALUES ($1, 'MBA-M3-TEST', 'Bạc', '16GB/256GB', $2, $3, $4)
        RETURNING id
        "#,
    )
    .bind(prod_id)
    .bind(price + 1_000_000)
    .bind(price)
    .bind(stock)
    .fetch_one(pool)
    .await
    .unwrap()
}

async fn register_user_and_get_cookie(app: &Router, email: &str) -> (String, Uuid) {
    let req = Request::builder()
        .method(Method::POST)
        .uri("/api/v1/auth/register")
        .header(header::CONTENT_TYPE, "application/json")
        .body(Body::from(
            json!({
                "email": email,
                "password": "Password123!",
                "full_name": "Test User"
            })
            .to_string(),
        ))
        .unwrap();

    let resp = app.clone().oneshot(req).await.unwrap();
    assert_eq!(resp.status(), StatusCode::CREATED);
    let cookie = resp
        .headers()
        .get(header::SET_COOKIE)
        .unwrap()
        .to_str()
        .unwrap()
        .split(';')
        .next()
        .unwrap()
        .to_string();

    // Create default address
    let addr_req = Request::builder()
        .method(Method::POST)
        .uri("/api/v1/users/me/addresses")
        .header(header::CONTENT_TYPE, "application/json")
        .header(header::COOKIE, &cookie)
        .body(Body::from(
            json!({
                "recipient_name": "Test User",
                "phone": "0905123456",
                "province": "TP.HCM",
                "district": "Quận 1",
                "ward": "Bến Nghé",
                "street_address": "1 Lê Lợi",
                "is_default": true
            })
            .to_string(),
        ))
        .unwrap();
    let addr_resp = app.clone().oneshot(addr_req).await.unwrap();
    assert_eq!(addr_resp.status(), StatusCode::CREATED);
    let bytes = addr_resp.into_body().collect().await.unwrap().to_bytes();
    let v: Value = serde_json::from_slice(&bytes).unwrap();
    let addr_id = Uuid::parse_str(v["data"]["id"].as_str().unwrap()).unwrap();
    (cookie, addr_id)
}

async fn add_to_cart(app: &Router, cookie: &str, variant_id: Uuid, qty: i32) {
    let req = Request::builder()
        .method(Method::POST)
        .uri("/api/v1/cart/items")
        .header(header::CONTENT_TYPE, "application/json")
        .header(header::COOKIE, cookie)
        .body(Body::from(
            json!({ "variant_id": variant_id, "quantity": qty }).to_string(),
        ))
        .unwrap();
    let resp = app.clone().oneshot(req).await.unwrap();
    assert_eq!(resp.status(), StatusCode::OK);
}


async fn promote_admin(pool: &PgPool, email: &str) {
    sqlx::query("UPDATE users SET role = 'ADMIN' WHERE email = $1")
        .bind(email)
        .execute(pool)
        .await
        .unwrap();
}

async fn admin_request(
    app: &Router,
    method: Method,
    uri: &str,
    cookie: &str,
    body: Value,
) -> (StatusCode, Value) {
    let req = Request::builder()
        .method(method)
        .uri(uri)
        .header(header::CONTENT_TYPE, "application/json")
        .header(header::COOKIE, cookie)
        .body(Body::from(body.to_string()))
        .unwrap();
    let resp = app.clone().oneshot(req).await.unwrap();
    let status = resp.status();
    let bytes = resp.into_body().collect().await.unwrap().to_bytes();
    let value = if bytes.is_empty() {
        Value::Null
    } else {
        serde_json::from_slice(&bytes).unwrap_or(Value::Null)
    };
    (status, value)
}

struct SeededProduct {
    product_id: Uuid,
    category_id: Uuid,
    brand_id: Uuid,
    variant_id: Uuid,
    sku: String,
    price: i64,
    stock: i32,
}

async fn seed_full_product(pool: &PgPool, price: i64, stock: i32) -> SeededProduct {
    let suffix = Uuid::new_v4().simple().to_string();
    let suffix = &suffix[..8];
    let cat_id: Uuid = sqlx::query_scalar(
        "INSERT INTO categories (name, slug) VALUES ($1, $2) RETURNING id",
    )
    .bind(format!("Cat {suffix}"))
    .bind(format!("cat-{suffix}"))
    .fetch_one(pool)
    .await
    .unwrap();
    let brand_id: Uuid = sqlx::query_scalar(
        "INSERT INTO brands (name, slug) VALUES ($1, $2) RETURNING id",
    )
    .bind(format!("Brand {suffix}"))
    .bind(format!("brand-{suffix}"))
    .fetch_one(pool)
    .await
    .unwrap();
    let sku = format!("SKU-{suffix}");
    let product_id: Uuid = sqlx::query_scalar(
        r#"
        INSERT INTO products (category_id, brand_id, name, slug, thumbnail_url)
        VALUES ($1, $2, $3, $4, '/images/products/test.svg')
        RETURNING id
        "#,
    )
    .bind(cat_id)
    .bind(brand_id)
    .bind(format!("Product {suffix}"))
    .bind(format!("product-{suffix}"))
    .fetch_one(pool)
    .await
    .unwrap();
    let variant_id: Uuid = sqlx::query_scalar(
        r#"
        INSERT INTO product_variants (product_id, sku, color, configuration, original_price, sale_price, stock_quantity)
        VALUES ($1, $2, 'Bạc', '16GB/256GB', $3, $4, $5)
        RETURNING id
        "#,
    )
    .bind(product_id)
    .bind(&sku)
    .bind(price + 1_000_000)
    .bind(price)
    .bind(stock)
    .fetch_one(pool)
    .await
    .unwrap();

    SeededProduct {
        product_id,
        category_id: cat_id,
        brand_id,
        variant_id,
        sku,
        price,
        stock,
    }
}

fn product_payload(p: &SeededProduct, slug: &str, variants: Vec<Value>) -> Value {
    json!({
        "category_id": p.category_id,
        "brand_id": p.brand_id,
        "name": "Test Product",
        "slug": slug,
        "short_description": null,
        "description": null,
        "thumbnail_url": "/images/products/test.svg",
        "is_featured": false,
        "is_active": true,
        "specifications": [],
        "images": [],
        "variants": variants
    })
}

fn variant_payload(
    id: Option<Uuid>,
    sku: &str,
    color: Option<&str>,
    configuration: Option<&str>,
    price: i64,
    stock: i32,
    expected_stock: Option<i32>,
) -> Value {
    json!({
        "id": id,
        "sku": sku,
        "color": color,
        "configuration": configuration,
        "original_price": price + 1_000_000,
        "sale_price": price,
        "stock_quantity": stock,
        "expected_stock_quantity": expected_stock,
        "is_active": true
    })
}

#[test]
fn state_machine_transitions_match_spec() {
    use OrderStatus::*;
    assert!(can_transition(Pending, Confirmed));
    assert!(can_transition(Pending, Cancelled));
    assert!(can_transition(Confirmed, Shipping));
    assert!(can_transition(Confirmed, Cancelled));
    assert!(can_transition(Shipping, Delivered));
    assert!(can_transition(Shipping, Returned));

    assert!(!can_transition(Pending, Shipping));
    assert!(!can_transition(Pending, Delivered));
    assert!(!can_transition(Delivered, Cancelled));
    assert!(!can_transition(Delivered, Returned));
    assert!(!can_transition(Cancelled, Pending));
    assert!(!can_transition(Returned, Confirmed));
}

#[test]
fn hmac_mock_and_payos_signature_verification() {
    let secret = "secret-123";
    let sig = MockPaymentProvider::sign_payload(secret, "TS-20261209-0001", "TX1", 500000, "PAID")
        .unwrap();
    assert_eq!(sig.len(), 64);

    let data: serde_json::Map<String, Value> = serde_json::from_value(json!({
        "amount": 500000,
        "orderCode": 123456,
        "reference": "REF1"
    }))
    .unwrap();
    let payos_sig = techsale_api::providers::payment::hmac_sha256_hex(
        secret,
        "amount=500000&orderCode=123456&reference=REF1",
    )
    .unwrap();
    assert!(PayOsProvider::verify_data_signature(secret, &data, &payos_sig).unwrap());
    assert!(!PayOsProvider::verify_data_signature(secret, &data, "bad_sig").unwrap());
}

#[tokio::test]
async fn register_login_me_cookie_flow() {
    let (_pool, _state, app) = setup_test_db().await;
    let (cookie, _) = register_user_and_get_cookie(&app, "alice@techsale.vn").await;

    let me_req = Request::builder()
        .method(Method::GET)
        .uri("/api/v1/auth/me")
        .header(header::COOKIE, &cookie)
        .body(Body::empty())
        .unwrap();
    let me_resp = app.clone().oneshot(me_req).await.unwrap();
    assert_eq!(me_resp.status(), StatusCode::OK);
    let body: Value = serde_json::from_slice(&me_resp.into_body().collect().await.unwrap().to_bytes()).unwrap();
    assert_eq!(body["data"]["email"], "alice@techsale.vn");

    let login_req = Request::builder()
        .method(Method::POST)
        .uri("/api/v1/auth/login")
        .header(header::CONTENT_TYPE, "application/json")
        .body(Body::from(
            json!({ "email": "ALICE@techsale.vn", "password": "Password123!" }).to_string(),
        ))
        .unwrap();
    let login_resp = app.oneshot(login_req).await.unwrap();
    assert_eq!(login_resp.status(), StatusCode::OK);
    assert!(login_resp.headers().get(header::SET_COOKIE).is_some());
}

#[tokio::test]
async fn checkout_cod_happy_path() {
    let (pool, _state, app) = setup_test_db().await;
    let vid = seed_single_variant(&pool, 5, 24_990_000).await;
    let (cookie, addr_id) = register_user_and_get_cookie(&app, "cod@techsale.vn").await;
    add_to_cart(&app, &cookie, vid, 2).await;

    let req = Request::builder()
        .method(Method::POST)
        .uri("/api/v1/orders")
        .header(header::CONTENT_TYPE, "application/json")
        .header(header::COOKIE, &cookie)
        .body(Body::from(
            json!({ "address_id": addr_id, "payment_method": "COD", "note": "Test COD" }).to_string(),
        ))
        .unwrap();
    let resp = app.clone().oneshot(req).await.unwrap();
    assert_eq!(resp.status(), StatusCode::CREATED);
    let body: Value = serde_json::from_slice(&resp.into_body().collect().await.unwrap().to_bytes()).unwrap();
    assert_eq!(body["data"]["total_amount"], 49_980_000);
    assert!(body["data"]["payment_url"].is_null());

    let remaining_stock: i32 = sqlx::query_scalar("SELECT stock_quantity FROM product_variants WHERE id = $1")
        .bind(vid)
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(remaining_stock, 3);
}

#[tokio::test]
async fn concurrent_checkout_stock_1_prevents_oversell() {
    let (pool, _state, app) = setup_test_db().await;
    let vid = seed_single_variant(&pool, 1, 10_000_000).await;
    let (cookie1, addr1) = register_user_and_get_cookie(&app, "u1@techsale.vn").await;
    let (cookie2, addr2) = register_user_and_get_cookie(&app, "u2@techsale.vn").await;

    add_to_cart(&app, &cookie1, vid, 1).await;
    add_to_cart(&app, &cookie2, vid, 1).await;

    let app1 = app.clone();
    let app2 = app.clone();

    let fut1 = tokio::spawn(async move {
        let req = Request::builder()
            .method(Method::POST)
            .uri("/api/v1/orders")
            .header(header::CONTENT_TYPE, "application/json")
            .header(header::COOKIE, cookie1)
            .body(Body::from(
                json!({ "address_id": addr1, "payment_method": "COD" }).to_string(),
            ))
            .unwrap();
        app1.oneshot(req).await.unwrap().status()
    });

    let fut2 = tokio::spawn(async move {
        let req = Request::builder()
            .method(Method::POST)
            .uri("/api/v1/orders")
            .header(header::CONTENT_TYPE, "application/json")
            .header(header::COOKIE, cookie2)
            .body(Body::from(
                json!({ "address_id": addr2, "payment_method": "COD" }).to_string(),
            ))
            .unwrap();
        app2.oneshot(req).await.unwrap().status()
    });

    let (s1, s2) = tokio::join!(fut1, fut2);
    let mut statuses = vec![s1.unwrap(), s2.unwrap()];
    statuses.sort_by_key(|s| s.as_u16());
    assert_eq!(statuses, vec![StatusCode::CREATED, StatusCode::CONFLICT]);

    let final_stock: i32 = sqlx::query_scalar("SELECT stock_quantity FROM product_variants WHERE id = $1")
        .bind(vid)
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(final_stock, 0);
}

#[tokio::test]
async fn concurrent_double_cancel_restocks_exactly_once() {
    let (pool, _state, app) = setup_test_db().await;
    let vid = seed_single_variant(&pool, 5, 5_000_000).await;
    let (cookie, addr_id) = register_user_and_get_cookie(&app, "cancel@techsale.vn").await;
    add_to_cart(&app, &cookie, vid, 2).await;

    let create_req = Request::builder()
        .method(Method::POST)
        .uri("/api/v1/orders")
        .header(header::CONTENT_TYPE, "application/json")
        .header(header::COOKIE, &cookie)
        .body(Body::from(
            json!({ "address_id": addr_id, "payment_method": "COD" }).to_string(),
        ))
        .unwrap();
    let create_resp = app.clone().oneshot(create_req).await.unwrap();
    let create_body: Value = serde_json::from_slice(&create_resp.into_body().collect().await.unwrap().to_bytes()).unwrap();
    let order_id = create_body["data"]["order_id"].as_str().unwrap().to_string();

    let app1 = app.clone();
    let app2 = app.clone();
    let c1 = cookie.clone();
    let c2 = cookie.clone();
    let oid1 = order_id.clone();
    let oid2 = order_id.clone();

    let f1 = tokio::spawn(async move {
        let req = Request::builder()
            .method(Method::POST)
            .uri(format!("/api/v1/orders/{oid1}/cancel"))
            .header(header::CONTENT_TYPE, "application/json")
            .header(header::COOKIE, c1)
            .body(Body::from(json!({ "cancel_reason": "Đổi ý" }).to_string()))
            .unwrap();
        app1.oneshot(req).await.unwrap().status()
    });
    let f2 = tokio::spawn(async move {
        let req = Request::builder()
            .method(Method::POST)
            .uri(format!("/api/v1/orders/{oid2}/cancel"))
            .header(header::CONTENT_TYPE, "application/json")
            .header(header::COOKIE, c2)
            .body(Body::from(json!({ "cancel_reason": "Đổi ý" }).to_string()))
            .unwrap();
        app2.oneshot(req).await.unwrap().status()
    });

    let (s1, s2) = tokio::join!(f1, f2);
    let mut statuses = vec![s1.unwrap(), s2.unwrap()];
    statuses.sort_by_key(|s| s.as_u16());
    assert_eq!(statuses, vec![StatusCode::OK, StatusCode::BAD_REQUEST]);

    let final_stock: i32 = sqlx::query_scalar("SELECT stock_quantity FROM product_variants WHERE id = $1")
        .bind(vid)
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(final_stock, 5);
}

#[tokio::test]
async fn webhook_idempotency_same_tx_twice_marks_paid_once() {
    let (pool, state, app) = setup_test_db().await;
    let vid = seed_single_variant(&pool, 4, 3_000_000).await;
    let (cookie, addr_id) = register_user_and_get_cookie(&app, "online@techsale.vn").await;
    add_to_cart(&app, &cookie, vid, 1).await;

    let create_req = Request::builder()
        .method(Method::POST)
        .uri("/api/v1/orders")
        .header(header::CONTENT_TYPE, "application/json")
        .header(header::COOKIE, &cookie)
        .body(Body::from(
            json!({ "address_id": addr_id, "payment_method": "ONLINE" }).to_string(),
        ))
        .unwrap();
    let create_resp = app.clone().oneshot(create_req).await.unwrap();
    assert_eq!(create_resp.status(), StatusCode::CREATED);
    let body: Value = serde_json::from_slice(&create_resp.into_body().collect().await.unwrap().to_bytes()).unwrap();
    let order_code = body["data"]["order_code"].as_str().unwrap().to_string();
    let total_amount = body["data"]["total_amount"].as_i64().unwrap();

    let sig = MockPaymentProvider::sign_payload(
        &state.config.mock_payment_secret,
        &order_code,
        "TX-IDEMP-001",
        total_amount,
        "PAID",
    )
    .unwrap();
    let payload = json!({
        "order_code": order_code,
        "provider_tx_id": "TX-IDEMP-001",
        "amount": total_amount,
        "status": "PAID",
        "signature": sig
    })
    .to_string();

    for _ in 0..2 {
        let req = Request::builder()
            .method(Method::POST)
            .uri("/api/v1/webhooks/payment")
            .header(header::CONTENT_TYPE, "application/json")
            .body(Body::from(payload.clone()))
            .unwrap();
        let resp = app.clone().oneshot(req).await.unwrap();
        assert_eq!(resp.status(), StatusCode::OK);
    }

    let tx_count: (i64,) = sqlx::query_as("SELECT COUNT(*) FROM payment_transactions WHERE provider_tx_id = 'TX-IDEMP-001'")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(tx_count.0, 1);

    let pay_status: String = sqlx::query_scalar("SELECT payment_status::text FROM orders WHERE order_code = $1")
        .bind(&order_code)
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(pay_status, "PAID");
}

#[tokio::test]
async fn expired_online_order_cancelled_and_restocked_by_job() {
    let (pool, _state, app) = setup_test_db().await;
    let vid = seed_single_variant(&pool, 3, 2_500_000).await;
    let (cookie, addr_id) = register_user_and_get_cookie(&app, "expire@techsale.vn").await;
    add_to_cart(&app, &cookie, vid, 2).await;

    let create_req = Request::builder()
        .method(Method::POST)
        .uri("/api/v1/orders")
        .header(header::CONTENT_TYPE, "application/json")
        .header(header::COOKIE, &cookie)
        .body(Body::from(
            json!({ "address_id": addr_id, "payment_method": "ONLINE" }).to_string(),
        ))
        .unwrap();
    let create_resp = app.clone().oneshot(create_req).await.unwrap();
    assert_eq!(create_resp.status(), StatusCode::CREATED);
    let body: Value = serde_json::from_slice(&create_resp.into_body().collect().await.unwrap().to_bytes()).unwrap();
    let order_code = body["data"]["order_code"].as_str().unwrap().to_string();

    // Force expires_at into the past
    sqlx::query("UPDATE orders SET expires_at = NOW() - INTERVAL '1 minute' WHERE order_code = $1")
        .bind(&order_code)
        .execute(&pool)
        .await
        .unwrap();

    let cancelled = cancel_expired_online_orders(&pool).await.unwrap();
    assert_eq!(cancelled, 1);

    let order_status: String = sqlx::query_scalar("SELECT order_status::text FROM orders WHERE order_code = $1")
        .bind(&order_code)
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(order_status, "CANCELLED");

    let stock_after: i32 = sqlx::query_scalar("SELECT stock_quantity FROM product_variants WHERE id = $1")
        .bind(vid)
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(stock_after, 3);
    let _ = Arc::new(0);
}

#[tokio::test]
async fn customer_cannot_cancel_paid_order() {
    let (pool, state, app) = setup_test_db().await;
    let vid = seed_single_variant(&pool, 3, 4_000_000).await;
    let (cookie, addr_id) = register_user_and_get_cookie(&app, "paid-cancel@techsale.vn").await;
    add_to_cart(&app, &cookie, vid, 1).await;

    let create_req = Request::builder()
        .method(Method::POST)
        .uri("/api/v1/orders")
        .header(header::CONTENT_TYPE, "application/json")
        .header(header::COOKIE, &cookie)
        .body(Body::from(
            json!({ "address_id": addr_id, "payment_method": "ONLINE" }).to_string(),
        ))
        .unwrap();
    let create_resp = app.clone().oneshot(create_req).await.unwrap();
    assert_eq!(create_resp.status(), StatusCode::CREATED);
    let body: Value =
        serde_json::from_slice(&create_resp.into_body().collect().await.unwrap().to_bytes()).unwrap();
    let order_code = body["data"]["order_code"].as_str().unwrap().to_string();
    let order_id = body["data"]["order_id"].as_str().unwrap().to_string();
    let total_amount = body["data"]["total_amount"].as_i64().unwrap();

    let sig = MockPaymentProvider::sign_payload(
        &state.config.mock_payment_secret,
        &order_code,
        "TX-PAID-CANCEL",
        total_amount,
        "PAID",
    )
    .unwrap();
    let webhook_body = json!({
        "order_code": order_code,
        "provider_tx_id": "TX-PAID-CANCEL",
        "amount": total_amount,
        "status": "PAID",
        "signature": sig
    })
    .to_string();
    let webhook_req = Request::builder()
        .method(Method::POST)
        .uri("/api/v1/webhooks/payment")
        .header(header::CONTENT_TYPE, "application/json")
        .body(Body::from(webhook_body))
        .unwrap();
    let webhook_resp = app.clone().oneshot(webhook_req).await.unwrap();
    assert_eq!(webhook_resp.status(), StatusCode::OK);

    let cancel_req = Request::builder()
        .method(Method::POST)
        .uri(format!("/api/v1/orders/{order_id}/cancel"))
        .header(header::CONTENT_TYPE, "application/json")
        .header(header::COOKIE, &cookie)
        .body(Body::from(json!({ "cancel_reason": "Đổi ý" }).to_string()))
        .unwrap();
    let cancel_resp = app.clone().oneshot(cancel_req).await.unwrap();
    assert_eq!(cancel_resp.status(), StatusCode::CONFLICT);
    let cancel_body: Value =
        serde_json::from_slice(&cancel_resp.into_body().collect().await.unwrap().to_bytes()).unwrap();
    assert_eq!(cancel_body["error"]["code"], "ORDER_ALREADY_PAID");

    let order_status: String =
        sqlx::query_scalar("SELECT order_status::text FROM orders WHERE id = $1")
            .bind(Uuid::parse_str(&order_id).unwrap())
            .fetch_one(&pool)
            .await
            .unwrap();
    assert_eq!(order_status, "PENDING");

    let stock: i32 = sqlx::query_scalar("SELECT stock_quantity FROM product_variants WHERE id = $1")
        .bind(vid)
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(stock, 2);
}

#[tokio::test]
async fn admin_product_update_rejects_stale_stock() {
    let (pool, _state, app) = setup_test_db().await;
    let seeded = seed_full_product(&pool, 20_000_000, 10).await;
    let (cookie, _addr) = register_user_and_get_cookie(&app, "admin-stock@techsale.vn").await;
    promote_admin(&pool, "admin-stock@techsale.vn").await;

    let payload = product_payload(
        &seeded,
        "test-product-stale",
        vec![variant_payload(
            Some(seeded.variant_id),
            &seeded.sku,
            Some("Bạc"),
            Some("16GB/256GB"),
            seeded.price,
            seeded.stock,
            Some(5),
        )],
    );

    let (status, body) = admin_request(
        &app,
        Method::PUT,
        &format!("/api/v1/admin/products/{}", seeded.product_id),
        &cookie,
        payload,
    )
    .await;

    assert_eq!(status, StatusCode::CONFLICT, "{body}");
    assert_eq!(body["error"]["code"], "STOCK_CHANGED");
}

#[tokio::test]
async fn admin_can_recreate_soft_deleted_variant_combo() {
    let (pool, _state, app) = setup_test_db().await;
    let seeded = seed_full_product(&pool, 15_000_000, 4).await;
    let (cookie, _addr) = register_user_and_get_cookie(&app, "admin-combo@techsale.vn").await;
    promote_admin(&pool, "admin-combo@techsale.vn").await;

    let slug = "test-product-combo";
    let variant_a = variant_payload(
        Some(seeded.variant_id),
        &seeded.sku,
        Some("Bạc"),
        Some("16GB/256GB"),
        seeded.price,
        seeded.stock,
        Some(4),
    );
    let variant_b = variant_payload(
        None,
        "SKU-COMBO-B",
        Some("Xám"),
        Some("32GB/512GB"),
        20_000_000,
        2,
        None,
    );

    // 1: both variants active
    let (status, body) = admin_request(
        &app,
        Method::PUT,
        &format!("/api/v1/admin/products/{}", seeded.product_id),
        &cookie,
        product_payload(&seeded, slug, vec![variant_a.clone(), variant_b.clone()]),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");

    // 2: only variant A -> B is soft-deactivated
    let variant_a2 = variant_payload(
        Some(seeded.variant_id),
        &seeded.sku,
        Some("Bạc"),
        Some("16GB/256GB"),
        seeded.price,
        seeded.stock,
        Some(4),
    );
    let (status, body) = admin_request(
        &app,
        Method::PUT,
        &format!("/api/v1/admin/products/{}", seeded.product_id),
        &cookie,
        product_payload(&seeded, slug, vec![variant_a2.clone()]),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "{body}");

    // 3: recreate the same (color, configuration) and SKU as the deleted row
    let variant_b2 = variant_payload(
        None,
        "SKU-COMBO-B",
        Some("Xám"),
        Some("32GB/512GB"),
        21_000_000,
        3,
        None,
    );
    let (status, body) = admin_request(
        &app,
        Method::PUT,
        &format!("/api/v1/admin/products/{}", seeded.product_id),
        &cookie,
        product_payload(&seeded, slug, vec![variant_a2, variant_b2]),
    )
    .await;
    assert_eq!(
        status,
        StatusCode::OK,
        "recreating a soft-deleted combination must succeed: {body}"
    );

    let active: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM product_variants WHERE product_id = $1 AND is_active = TRUE",
    )
    .bind(seeded.product_id)
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!(active, 2);
}

#[tokio::test]
async fn category_parent_cycle_is_rejected() {
    let (pool, _state, app) = setup_test_db().await;
    let (cookie, _addr) = register_user_and_get_cookie(&app, "admin-cycle@techsale.vn").await;
    promote_admin(&pool, "admin-cycle@techsale.vn").await;

    let (status, cat_a) = admin_request(
        &app,
        Method::POST,
        "/api/v1/admin/categories",
        &cookie,
        json!({ "name": "A", "slug": "cat-a" }),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED, "{cat_a}");
    let parent_a = cat_a["data"]["id"].as_str().unwrap().to_string();

    let (status, cat_b) = admin_request(
        &app,
        Method::POST,
        "/api/v1/admin/categories",
        &cookie,
        json!({ "name": "B", "slug": "cat-b", "parent_id": parent_a }),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED, "{cat_b}");
    let child_b = cat_b["data"]["id"].as_str().unwrap().to_string();

    // Make A a child of B -> cycle A -> B -> A
    let (status, body) = admin_request(
        &app,
        Method::PATCH,
        &format!("/api/v1/admin/categories/{parent_a}"),
        &cookie,
        json!({ "parent_id": child_b }),
    )
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST, "{body}");
}

#[tokio::test]
async fn price_filter_matches_any_variant_in_range() {
    let (pool, _state, app) = setup_test_db().await;
    let seeded = seed_full_product(&pool, 25_000_000, 5).await;
    let slug = format!(
        "multi-price-{}",
        &seeded.product_id.simple().to_string()[..8]
    );
    sqlx::query("UPDATE products SET slug = $1 WHERE id = $2")
        .bind(&slug)
        .bind(seeded.product_id)
        .execute(&pool)
        .await
        .unwrap();
    let sku_two = format!("SKU2-{}", &seeded.product_id.simple().to_string()[..8]);
    sqlx::query(
        r#"
        INSERT INTO product_variants (product_id, sku, color, configuration, original_price, sale_price, stock_quantity)
        VALUES ($1, $2, 'Đen', '32GB/1TB', 36000000, 35000000, 2)
        "#,
    )
    .bind(seeded.product_id)
    .bind(sku_two)
    .execute(&pool)
    .await
    .unwrap();

    let req = Request::builder()
        .uri("/api/v1/products?min_price=30000000")
        .method(Method::GET)
        .body(Body::empty())
        .unwrap();
    let resp = app.clone().oneshot(req).await.unwrap();
    assert_eq!(resp.status(), StatusCode::OK);
    let body: Value =
        serde_json::from_slice(&resp.into_body().collect().await.unwrap().to_bytes()).unwrap();
    let found = body["data"]
        .as_array()
        .unwrap()
        .iter()
        .any(|p| p["slug"].as_str() == Some(slug.as_str()));
    assert!(found, "product with a 35M variant must match min_price=30M: {body}");
}

#[tokio::test]
async fn search_wildcards_are_matched_literally() {
    let (pool, _state, app) = setup_test_db().await;
    let _ = seed_single_variant(&pool, 2, 1_000_000).await;

    for q in ["%25", "_"] {
        let req = Request::builder()
            .uri(format!("/api/v1/products?q={q}"))
            .method(Method::GET)
            .body(Body::empty())
            .unwrap();
        let resp = app.clone().oneshot(req).await.unwrap();
        assert_eq!(resp.status(), StatusCode::OK);
        let body: Value =
            serde_json::from_slice(&resp.into_body().collect().await.unwrap().to_bytes()).unwrap();
        assert_eq!(
            body["data"].as_array().unwrap().len(),
            0,
            "wildcard {q} must not match every product: {body}"
        );
    }
}
