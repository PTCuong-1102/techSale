use crate::{config::AppState, error::AppError};
use axum::{
    body::Body,
    extract::{ConnectInfo, Request, State},
    middleware::Next,
    response::Response,
};
use std::{
    net::SocketAddr,
    time::{Duration, Instant},
};

#[derive(Clone, Copy)]
pub struct RateLimitConfig {
    pub bucket: &'static str,
    pub max_requests: usize,
    pub window_secs: u64,
}

fn extract_client_ip(req: &Request<Body>, trust_proxy: bool) -> String {
    if trust_proxy
        && let Some(forwarded) = req
            .headers()
            .get("x-forwarded-for")
            .and_then(|v| v.to_str().ok())
        && let Some(first) = forwarded.split(',').next()
    {
        let trimmed = first.trim();
        if !trimmed.is_empty() {
            return trimmed.to_string();
        }
    }
    if let Some(ConnectInfo(addr)) = req.extensions().get::<ConnectInfo<SocketAddr>>() {
        return addr.ip().to_string();
    }
    "127.0.0.1".to_string()
}

pub async fn rate_limit_middleware(
    State((state, cfg)): State<(AppState, RateLimitConfig)>,
    req: Request<Body>,
    next: Next,
) -> Result<Response, AppError> {
    let ip = extract_client_ip(&req, state.config.trust_proxy);
    let key = format!("{}:{ip}", cfg.bucket);
    let now = Instant::now();
    let window = Duration::from_secs(cfg.window_secs);

    {
        let mut store = state.rate_limits.lock().await;
        if store.len() > 2048 {
            store.retain(|_, q| {
                q.back()
                    .map(|&t| now.duration_since(t) <= window)
                    .unwrap_or(false)
            });
        }
        let entries = store.entry(key).or_default();
        while let Some(&front) = entries.front() {
            if now.duration_since(front) > window {
                entries.pop_front();
            } else {
                break;
            }
        }
        if entries.len() >= cfg.max_requests {
            return Err(AppError::RateLimitExceeded);
        }
        entries.push_back(now);
    }

    Ok(next.run(req).await)
}
