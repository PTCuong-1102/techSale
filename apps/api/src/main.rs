use sqlx::postgres::PgPoolOptions;
use std::net::SocketAddr;
use techsale_api::{
    build_app,
    config::{AppState, Config},
    jobs::expiration::spawn_expiration_job,
};
use tracing_subscriber::{EnvFilter, fmt};

#[tokio::main]
async fn main() {
    let _ = dotenvy::dotenv();

    fmt()
        .with_env_filter(
            EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| EnvFilter::new("techsale_api=info,tower_http=info")),
        )
        .init();

    let config = Config::from_env();
    let db_max_connections = config.db_max_connections;
    let pool = PgPoolOptions::new()
        .max_connections(db_max_connections)
        .connect(&config.database_url)
        .await
        .expect("Failed to connect to PostgreSQL");

    sqlx::migrate!("./migrations")
        .run(&pool)
        .await
        .expect("Failed to run SQLx migrations");

    spawn_expiration_job(pool.clone());

    let addr: SocketAddr = format!("{}:{}", config.host, config.port)
        .parse()
        .expect("Invalid HOST:PORT");

    let state = AppState::new(pool, config);
    let app = build_app(state);

    tracing::info!(%addr, "techSale API server listening");
    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .expect("Failed to bind TCP listener");

    axum::serve(
        listener,
        app.into_make_service_with_connect_info::<SocketAddr>(),
    )
    .await
    .expect("Server failed");
}
