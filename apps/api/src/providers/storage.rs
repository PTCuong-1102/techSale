use crate::error::AppError;
use async_trait::async_trait;
use rusty_s3::{Bucket, Credentials, S3Action, UrlStyle};
use std::time::Duration;
use url::Url;

#[derive(Debug, Clone)]
pub struct PresignResult {
    pub upload_url: String,
    pub public_url: String,
    pub expires_in: u64,
}

#[async_trait]
pub trait StorageProvider: Send + Sync {
    fn is_local(&self) -> bool;
    async fn presign_put(
        &self,
        key: &str,
        content_type: &str,
    ) -> Result<PresignResult, AppError>;
}

#[derive(Debug, Clone)]
pub struct LocalStorageProvider {
    pub uploads_dir: String,
}

impl LocalStorageProvider {
    pub fn new(uploads_dir: String) -> Self {
        let _ = std::fs::create_dir_all(&uploads_dir);
        Self { uploads_dir }
    }
}

#[async_trait]
impl StorageProvider for LocalStorageProvider {
    fn is_local(&self) -> bool {
        true
    }

    async fn presign_put(
        &self,
        key: &str,
        _content_type: &str,
    ) -> Result<PresignResult, AppError> {
        Ok(PresignResult {
            upload_url: format!("/api/v1/admin/uploads/local/{key}"),
            public_url: format!("/uploads/{key}"),
            expires_in: 300,
        })
    }
}

#[derive(Debug, Clone)]
pub struct R2StorageProvider {
    pub account_id: Option<String>,
    pub endpoint: Option<String>,
    pub region: String,
    pub access_key: String,
    pub secret_key: String,
    pub bucket: String,
    pub public_url: String,
}

impl R2StorageProvider {
    pub fn new(
        account_id: Option<String>,
        endpoint: Option<String>,
        region: String,
        access_key: String,
        secret_key: String,
        bucket: String,
        public_url: String,
    ) -> Self {
        Self {
            account_id,
            endpoint,
            region,
            access_key,
            secret_key,
            bucket,
            public_url,
        }
    }
}

#[async_trait]
impl StorageProvider for R2StorageProvider {
    fn is_local(&self) -> bool {
        false
    }

    async fn presign_put(
        &self,
        key: &str,
        _content_type: &str,
    ) -> Result<PresignResult, AppError> {
        let endpoint_str = match &self.endpoint {
            Some(ep) => ep.trim_end_matches('/').to_string(),
            None => format!(
                "https://{}.r2.cloudflarestorage.com",
                self.account_id.as_deref().unwrap_or_default()
            ),
        };
        let endpoint = Url::parse(&endpoint_str)
            .map_err(|e| AppError::Internal(format!("Invalid S3 endpoint: {e}")))?;

        let bucket = Bucket::new(endpoint, UrlStyle::Path, self.bucket.clone(), self.region.clone())
            .map_err(|e| AppError::Internal(format!("Invalid R2 bucket config: {e}")))?;
        let credentials = Credentials::new(self.access_key.clone(), self.secret_key.clone());

        let action = bucket.put_object(Some(&credentials), key);
        let signed = action.sign(Duration::from_secs(300));
        let public_base = self.public_url.trim_end_matches('/');

        Ok(PresignResult {
            upload_url: signed.to_string(),
            public_url: format!("{public_base}/{key}"),
            expires_in: 300,
        })
    }
}
