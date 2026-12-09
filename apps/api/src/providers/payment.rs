use crate::error::AppError;
use async_trait::async_trait;
use hmac::{Hmac, Mac};
use http::HeaderMap;
use serde::{Deserialize, Serialize};
use sha2::Sha256;
use std::collections::BTreeMap;

type HmacSha256 = Hmac<Sha256>;

#[derive(Debug, Clone)]
pub struct CreatePaymentLinkRequest {
    pub order_code: String,
    pub payment_ref: i64,
    pub amount: i64,
    pub description: String,
}

#[derive(Debug, Clone)]
pub struct CreatePaymentLinkResponse {
    pub payment_url: String,
    pub provider_name: String,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum WebhookPaymentStatus {
    Success,
    Failed,
}

#[derive(Debug, Clone)]
pub struct WebhookEvent {
    pub provider: String,
    pub order_code: Option<String>,
    pub payment_ref: Option<i64>,
    pub provider_tx_id: String,
    pub amount: i64,
    pub status: WebhookPaymentStatus,
    pub raw_payload: serde_json::Value,
}

#[async_trait]
pub trait PaymentProvider: Send + Sync {
    fn provider_name(&self) -> &'static str;
    async fn create_link(
        &self,
        req: CreatePaymentLinkRequest,
    ) -> Result<CreatePaymentLinkResponse, AppError>;
    fn verify_and_parse_webhook(
        &self,
        raw_body: &[u8],
        headers: &HeaderMap,
    ) -> Result<WebhookEvent, AppError>;
}

pub fn hmac_sha256_hex(secret: &str, data: &str) -> Result<String, AppError> {
    let mut mac = HmacSha256::new_from_slice(secret.as_bytes())
        .map_err(|e| AppError::Internal(format!("HMAC init error: {e}")))?;
    mac.update(data.as_bytes());
    Ok(hex::encode(mac.finalize().into_bytes()))
}

pub fn constant_time_eq(a: &str, b: &str) -> bool {
    if a.len() != b.len() {
        return false;
    }
    a.bytes()
        .zip(b.bytes())
        .fold(0u8, |acc, (x, y)| acc | (x ^ y))
        == 0
}

// ============================================================================
// Mock Payment Provider (Dev & E2E Testing)
// ============================================================================

#[derive(Debug, Clone)]
pub struct MockPaymentProvider {
    pub web_public_url: String,
    pub secret: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct MockWebhookPayload {
    pub order_code: String,
    pub provider_tx_id: String,
    pub amount: i64,
    pub status: String,
    pub signature: String,
}

impl MockPaymentProvider {
    pub fn new(web_public_url: String, secret: String) -> Self {
        Self {
            web_public_url,
            secret,
        }
    }

    pub fn sign_payload(
        secret: &str,
        order_code: &str,
        provider_tx_id: &str,
        amount: i64,
        status: &str,
    ) -> Result<String, AppError> {
        let canonical = format!("{order_code}:{provider_tx_id}:{amount}:{status}");
        hmac_sha256_hex(secret, &canonical)
    }
}

#[async_trait]
impl PaymentProvider for MockPaymentProvider {
    fn provider_name(&self) -> &'static str {
        "MOCK"
    }

    async fn create_link(
        &self,
        req: CreatePaymentLinkRequest,
    ) -> Result<CreatePaymentLinkResponse, AppError> {
        let base = self.web_public_url.trim_end_matches('/');
        Ok(CreatePaymentLinkResponse {
            payment_url: format!("{base}/thanh-toan/mo-phong?code={}", req.order_code),
            provider_name: "MOCK".to_string(),
        })
    }

    fn verify_and_parse_webhook(
        &self,
        raw_body: &[u8],
        headers: &HeaderMap,
    ) -> Result<WebhookEvent, AppError> {
        let raw_payload: serde_json::Value = serde_json::from_slice(raw_body)
            .map_err(|_| AppError::invalid_input("Payload webhook không hợp lệ."))?;
        let parsed: MockWebhookPayload = serde_json::from_value(raw_payload.clone())
            .map_err(|_| AppError::invalid_input("Thiếu trường dữ liệu trong webhook mock."))?;

        let header_sig = headers
            .get("x-mock-signature")
            .and_then(|v| v.to_str().ok())
            .unwrap_or(&parsed.signature);

        let expected = Self::sign_payload(
            &self.secret,
            &parsed.order_code,
            &parsed.provider_tx_id,
            parsed.amount,
            &parsed.status,
        )?;

        if !constant_time_eq(&expected.to_lowercase(), &header_sig.to_lowercase())
            || !constant_time_eq(&expected.to_lowercase(), &parsed.signature.to_lowercase())
        {
            return Err(AppError::invalid_input("Chữ ký webhook không hợp lệ."));
        }

        let status = match parsed.status.as_str() {
            "PAID" | "SUCCESS" => WebhookPaymentStatus::Success,
            "FAILED" | "CANCELLED" => WebhookPaymentStatus::Failed,
            _ => return Err(AppError::invalid_input("Trạng thái giao dịch webhook không hợp lệ.")),
        };

        Ok(WebhookEvent {
            provider: "MOCK".to_string(),
            order_code: Some(parsed.order_code),
            payment_ref: None,
            provider_tx_id: parsed.provider_tx_id,
            amount: parsed.amount,
            status,
            raw_payload,
        })
    }
}

// ============================================================================
// PayOS Provider (Vietnam VietQR Gateway)
// ============================================================================

#[derive(Debug, Clone)]
pub struct PayOsProvider {
    pub http: reqwest::Client,
    pub client_id: String,
    pub api_key: String,
    pub checksum_key: String,
    pub web_public_url: String,
}

impl PayOsProvider {
    pub fn new(
        http: reqwest::Client,
        client_id: String,
        api_key: String,
        checksum_key: String,
        web_public_url: String,
    ) -> Self {
        Self {
            http,
            client_id,
            api_key,
            checksum_key,
            web_public_url,
        }
    }

    pub fn build_create_signature(
        checksum_key: &str,
        amount: i64,
        cancel_url: &str,
        description: &str,
        order_code: i64,
        return_url: &str,
    ) -> Result<String, AppError> {
        let canonical = format!(
            "amount={amount}&cancelUrl={cancel_url}&description={description}&orderCode={order_code}&returnUrl={return_url}"
        );
        hmac_sha256_hex(checksum_key, &canonical)
    }

    pub fn verify_data_signature(
        checksum_key: &str,
        data: &serde_json::Map<String, serde_json::Value>,
        signature: &str,
    ) -> Result<bool, AppError> {
        let mut sorted = BTreeMap::new();
        for (k, v) in data {
            let s = match v {
                serde_json::Value::Null => String::new(),
                serde_json::Value::String(s) => s.clone(),
                other => other.to_string(),
            };
            sorted.insert(k.clone(), s);
        }
        let canonical = sorted
            .into_iter()
            .map(|(k, v)| format!("{k}={v}"))
            .collect::<Vec<_>>()
            .join("&");
        let expected = hmac_sha256_hex(checksum_key, &canonical)?;
        Ok(constant_time_eq(
            &expected.to_lowercase(),
            &signature.to_lowercase(),
        ))
    }
}

#[derive(Debug, Deserialize)]
struct PayOsCreateResp {
    code: String,
    desc: String,
    data: Option<PayOsCreateData>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct PayOsCreateData {
    checkout_url: String,
}

#[async_trait]
impl PaymentProvider for PayOsProvider {
    fn provider_name(&self) -> &'static str {
        "PAYOS"
    }

    async fn create_link(
        &self,
        req: CreatePaymentLinkRequest,
    ) -> Result<CreatePaymentLinkResponse, AppError> {
        let base = self.web_public_url.trim_end_matches('/');
        let return_url = format!("{base}/thanh-toan/ket-qua?code={}", req.order_code);
        let cancel_url = format!("{base}/thanh-toan/ket-qua?code={}&cancelled=1", req.order_code);
        let desc: String = req.description.chars().take(25).collect();
        let signature = Self::build_create_signature(
            &self.checksum_key,
            req.amount,
            &cancel_url,
            &desc,
            req.payment_ref,
            &return_url,
        )?;

        let payload = serde_json::json!({
            "orderCode": req.payment_ref,
            "amount": req.amount,
            "description": desc,
            "cancelUrl": cancel_url,
            "returnUrl": return_url,
            "signature": signature
        });

        let resp = self
            .http
            .post("https://api-merchant.payos.vn/v2/payment-requests")
            .header("x-client-id", &self.client_id)
            .header("x-api-key", &self.api_key)
            .json(&payload)
            .send()
            .await
            .map_err(|e| AppError::PaymentGateway(format!("Không kết nối được PayOS: {e}")))?;

        let status = resp.status();
        let body: PayOsCreateResp = resp
            .json()
            .await
            .map_err(|e| AppError::PaymentGateway(format!("Phản hồi PayOS không hợp lệ: {e}")))?;

        if !status.is_success() || body.code != "00" {
            return Err(AppError::PaymentGateway(format!(
                "PayOS trả về lỗi ({}): {}",
                body.code, body.desc
            )));
        }

        let data = body
            .data
            .ok_or_else(|| AppError::PaymentGateway("PayOS thiếu checkoutUrl".to_string()))?;

        Ok(CreatePaymentLinkResponse {
            payment_url: data.checkout_url,
            provider_name: "PAYOS".to_string(),
        })
    }

    fn verify_and_parse_webhook(
        &self,
        raw_body: &[u8],
        _headers: &HeaderMap,
    ) -> Result<WebhookEvent, AppError> {
        let raw_payload: serde_json::Value = serde_json::from_slice(raw_body)
            .map_err(|_| AppError::invalid_input("Payload webhook PayOS không hợp lệ."))?;

        let sig = raw_payload
            .get("signature")
            .and_then(|v| v.as_str())
            .ok_or_else(|| AppError::invalid_input("Thiếu signature trong webhook PayOS."))?;

        let data_obj = raw_payload
            .get("data")
            .and_then(|v| v.as_object())
            .ok_or_else(|| AppError::invalid_input("Thiếu trường data trong webhook PayOS."))?;

        if !Self::verify_data_signature(&self.checksum_key, data_obj, sig)? {
            return Err(AppError::invalid_input("Chữ ký webhook PayOS không hợp lệ."));
        }

        let payment_ref = data_obj
            .get("orderCode")
            .and_then(|v| v.as_i64())
            .ok_or_else(|| AppError::invalid_input("Thiếu orderCode trong webhook PayOS."))?;
        let amount = data_obj
            .get("amount")
            .and_then(|v| v.as_i64())
            .ok_or_else(|| AppError::invalid_input("Thiếu amount trong webhook PayOS."))?;
        let provider_tx_id = data_obj
            .get("reference")
            .and_then(|v| v.as_str())
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .ok_or_else(|| AppError::invalid_input("Thiếu mã giao dịch reference trong webhook PayOS."))?
            .to_string();

        // Check code inside signed `data` object first (HMAC-protected), fallback to top-level only if absent
        let signed_code = data_obj
            .get("code")
            .and_then(|v| v.as_str())
            .ok_or_else(|| AppError::invalid_input("Thiếu mã trạng thái code trong data PayOS."))?;

        Ok(WebhookEvent {
            provider: "PAYOS".to_string(),
            order_code: None,
            payment_ref: Some(payment_ref),
            provider_tx_id,
            amount,
            status: if signed_code == "00" {
                WebhookPaymentStatus::Success
            } else {
                WebhookPaymentStatus::Failed
            },
            raw_payload,
        })
    }
}
