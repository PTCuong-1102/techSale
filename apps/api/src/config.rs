use crate::providers::{
    mailer::{LogMailer, Mailer, ResendMailer},
    payment::{MockPaymentProvider, PayOsProvider, PaymentProvider},
    storage::{LocalStorageProvider, R2StorageProvider, StorageProvider},
};
use sqlx::PgPool;
use std::{
    collections::{HashMap, VecDeque},
    sync::Arc,
    time::Instant,
};
use tokio::sync::Mutex;

#[derive(Clone, Debug)]
pub struct Config {
    pub database_url: String,
    pub db_max_connections: u32,
    pub host: String,
    pub port: u16,
    pub jwt_secret: String,
    pub cookie_secure: bool,
    pub web_public_url: String,
    pub api_public_url: String,
    pub cors_origin: String,
    pub payment_provider: String,
    pub mock_payment_secret: String,
    pub payos_client_id: Option<String>,
    pub payos_api_key: Option<String>,
    pub payos_checksum_key: Option<String>,
    pub r2_account_id: Option<String>,
    pub r2_access_key: Option<String>,
    pub r2_secret_key: Option<String>,
    pub r2_bucket: Option<String>,
    pub r2_public_url: Option<String>,
    pub storage_endpoint: Option<String>,
    pub storage_region: String,
    pub resend_api_key: Option<String>,
    pub resend_from: String,
    pub uploads_dir: String,
    pub app_env: String,
    pub trust_proxy: bool,
}

impl Config {
    pub fn from_env() -> Self {
        let non_empty = |k: &str| {
            std::env::var(k)
                .ok()
                .map(|v| v.trim().to_string())
                .filter(|v| !v.is_empty())
        };
        Self {
            db_max_connections: std::env::var("DB_MAX_CONNECTIONS")
                .ok()
                .and_then(|v| v.trim().parse::<u32>().ok())
                .filter(|&n| n > 0)
                .unwrap_or(20),
            database_url: std::env::var("DATABASE_URL")
                .unwrap_or_else(|_| "postgres://techsale:techsale@localhost:5432/techsale".into()),
            host: std::env::var("HOST").unwrap_or_else(|_| "0.0.0.0".into()),
            port: std::env::var("PORT")
                .ok()
                .and_then(|v| v.parse().ok())
                .unwrap_or(8080),
            jwt_secret: std::env::var("JWT_SECRET")
                .unwrap_or_else(|_| "dev-super-secret-jwt-key-change-in-production".into()),
            cookie_secure: std::env::var("COOKIE_SECURE")
                .map(|v| v == "true" || v == "1")
                .unwrap_or(false),
            web_public_url: std::env::var("WEB_PUBLIC_URL")
                .unwrap_or_else(|_| "http://localhost:3000".into()),
            api_public_url: std::env::var("API_PUBLIC_URL")
                .unwrap_or_else(|_| "http://localhost:8080".into()),
            cors_origin: std::env::var("CORS_ORIGIN")
                .unwrap_or_else(|_| "http://localhost:3000".into()),
            payment_provider: std::env::var("PAYMENT_PROVIDER")
                .unwrap_or_else(|_| "mock".into())
                .to_lowercase(),
            mock_payment_secret: std::env::var("MOCK_PAYMENT_SECRET")
                .unwrap_or_else(|_| "dev-mock-webhook-hmac-secret".into()),
            payos_client_id: non_empty("PAYOS_CLIENT_ID"),
            payos_api_key: non_empty("PAYOS_API_KEY"),
            payos_checksum_key: non_empty("PAYOS_CHECKSUM_KEY"),
            r2_account_id: non_empty("R2_ACCOUNT_ID"),
            r2_access_key: non_empty("R2_ACCESS_KEY"),
            r2_secret_key: non_empty("R2_SECRET_KEY"),
            r2_bucket: non_empty("R2_BUCKET"),
            r2_public_url: non_empty("R2_PUBLIC_URL"),
            storage_endpoint: non_empty("STORAGE_ENDPOINT"),
            storage_region: std::env::var("STORAGE_REGION")
                .unwrap_or_else(|_| "auto".into()),
            resend_api_key: non_empty("RESEND_API_KEY"),
            resend_from: std::env::var("RESEND_FROM")
                .unwrap_or_else(|_| "techSale <no-reply@techsale.vn>".into()),
            uploads_dir: std::env::var("UPLOADS_DIR").unwrap_or_else(|_| "uploads".into()),
            app_env: std::env::var("APP_ENV")
                .unwrap_or_else(|_| "development".into())
                .to_lowercase(),
            trust_proxy: std::env::var("TRUST_PROXY")
                .map(|v| v == "true" || v == "1")
                .unwrap_or(false),
        }
    }
}

pub type RateLimitStore = Arc<Mutex<HashMap<String, VecDeque<Instant>>>>;

#[derive(Clone)]
pub struct AppState {
    pub pool: PgPool,
    pub config: Config,
    pub http: reqwest::Client,
    pub payment: Arc<dyn PaymentProvider>,
    pub storage: Arc<dyn StorageProvider>,
    pub mailer: Arc<dyn Mailer>,
    pub rate_limits: RateLimitStore,
}

impl AppState {
    pub fn new(pool: PgPool, config: Config) -> Self {
        let http = reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(15))
            .build()
            .expect("reqwest client");

        if config.app_env == "production" {
            assert!(
                config.jwt_secret.len() >= 32
                    && !config.jwt_secret.starts_with("dev-super-secret"),
                "Production requires a strong JWT_SECRET (>= 32 chars)"
            );
            assert!(
                config.cookie_secure,
                "Production requires COOKIE_SECURE=true"
            );
            assert_ne!(
                config.payment_provider, "mock",
                "Production cannot use PAYMENT_PROVIDER=mock"
            );
        }

        let payment: Arc<dyn PaymentProvider> = if config.payment_provider == "payos" {
            let cid = config
                .payos_client_id
                .clone()
                .expect("PAYMENT_PROVIDER=payos requires PAYOS_CLIENT_ID");
            let akey = config
                .payos_api_key
                .clone()
                .expect("PAYMENT_PROVIDER=payos requires PAYOS_API_KEY");
            let ckey = config
                .payos_checksum_key
                .clone()
                .expect("PAYMENT_PROVIDER=payos requires PAYOS_CHECKSUM_KEY");
            Arc::new(PayOsProvider::new(
                http.clone(),
                cid,
                akey,
                ckey,
                config.web_public_url.clone(),
            ))
        } else {
            Arc::new(MockPaymentProvider::new(
                config.web_public_url.clone(),
                config.mock_payment_secret.clone(),
            ))
        };

        let storage: Arc<dyn StorageProvider> = if let (
            Some(access_key),
            Some(secret_key),
            Some(bucket),
            Some(public_url),
        ) = (
            config.r2_access_key.clone(),
            config.r2_secret_key.clone(),
            config.r2_bucket.clone(),
            config.r2_public_url.clone(),
        ) {
            if config.r2_account_id.is_some() || config.storage_endpoint.is_some() {
                Arc::new(R2StorageProvider::new(
                    config.r2_account_id.clone(),
                    config.storage_endpoint.clone(),
                    config.storage_region.clone(),
                    access_key,
                    secret_key,
                    bucket,
                    public_url,
                ))
            } else {
                Arc::new(LocalStorageProvider::new(config.uploads_dir.clone()))
            }
        } else {
            Arc::new(LocalStorageProvider::new(config.uploads_dir.clone()))
        };

        let mailer: Arc<dyn Mailer> = if let Some(api_key) = config.resend_api_key.clone() {
            Arc::new(ResendMailer::new(
                http.clone(),
                api_key,
                config.resend_from.clone(),
            ))
        } else {
            Arc::new(LogMailer)
        };

        Self {
            pool,
            config,
            http,
            payment,
            storage,
            mailer,
            rate_limits: Arc::new(Mutex::new(HashMap::new())),
        }
    }
}
