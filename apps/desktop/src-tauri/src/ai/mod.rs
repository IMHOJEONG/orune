use crate::credentials::{
    parse_provider_credential_ref, read_provider_credential_for_model_call,
    OsNativeProviderCredentialStore, ProviderCredentialError, ProviderCredentialReadGrant,
    ProviderCredentialSecret, ProviderCredentialStore,
};
use serde::{Deserialize, Serialize};
use std::time::Duration;

const OPENAI_COMPATIBLE_PROVIDER_KIND: &str = "openai-compatible-planned";
const OPENAI_COMPATIBLE_CREDENTIAL_PROVIDER_KIND: &str = "openai-compatible";
const OPENAI_API_ENDPOINT_KIND: &str = "openai-api";
const OPENAI_COMPATIBLE_DEFAULT_ENDPOINT: &str = "https://api.openai.com/v1/chat/completions";
const OPENAI_COMPATIBLE_DEFAULT_TIMEOUT_MS: u64 = 20_000;
const OPENAI_COMPATIBLE_MAX_ATTEMPTS: u8 = 2;
const MAX_MODEL_NAME_LENGTH: usize = 128;
const MAX_PROMPT_LENGTH: usize = 12_000;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum ModelProviderKind {
    OpenAi,
    OpenRouter,
    Ollama,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModelProviderConfig {
    pub kind: ModelProviderKind,
    pub model: String,
    pub local: bool,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenAiCompatibleTextModelRequest {
    provider_kind: String,
    endpoint_kind: Option<String>,
    credential_slot: String,
    preview_id: String,
    network_consent_preview_id: Option<String>,
    network_consent_provider_kind: Option<String>,
    command: String,
    model: String,
    prompt: String,
}

#[derive(Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct OpenAiCompatibleTextModelResult {
    pub provider_kind: &'static str,
    pub status: &'static str,
    pub detail_code: &'static str,
    pub network_transfer: bool,
    pub network_call_started: bool,
    pub credential_read: bool,
    pub attempts: u8,
    pub retryable: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub body: Option<String>,
}

impl std::fmt::Debug for OpenAiCompatibleTextModelResult {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter
            .debug_struct("OpenAiCompatibleTextModelResult")
            .field("provider_kind", &self.provider_kind)
            .field("status", &self.status)
            .field("detail_code", &self.detail_code)
            .field("network_transfer", &self.network_transfer)
            .field("network_call_started", &self.network_call_started)
            .field("credential_read", &self.credential_read)
            .field("attempts", &self.attempts)
            .field("retryable", &self.retryable)
            .field("body", &self.body.as_ref().map(|_| "<redacted>"))
            .finish()
    }
}

#[derive(Clone)]
pub struct OpenAiCompatibleHttpRequest {
    pub endpoint: &'static str,
    pub timeout_ms: u64,
    pub authorization: OpenAiCompatibleAuthorization,
    pub body: serde_json::Value,
}

impl std::fmt::Debug for OpenAiCompatibleHttpRequest {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter
            .debug_struct("OpenAiCompatibleHttpRequest")
            .field("endpoint", &self.endpoint)
            .field("timeout_ms", &self.timeout_ms)
            .field("authorization", &self.authorization)
            .field("body", &"<redacted>")
            .finish()
    }
}

#[derive(Clone)]
#[allow(dead_code)]
pub struct OpenAiCompatibleAuthorization(String);

impl std::fmt::Debug for OpenAiCompatibleAuthorization {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter.write_str("OpenAiCompatibleAuthorization(<redacted>)")
    }
}

impl OpenAiCompatibleAuthorization {
    fn bearer(secret: &ProviderCredentialSecret) -> Self {
        Self(format!("Bearer {}", secret.as_str()))
    }

    fn as_header_value(&self) -> &str {
        &self.0
    }

    #[cfg(test)]
    fn expose_for_test(&self) -> &str {
        &self.0
    }
}

#[derive(Clone, PartialEq, Eq)]
pub struct OpenAiCompatibleHttpResponse {
    pub body: String,
    pub finish_reason: Option<String>,
}

impl std::fmt::Debug for OpenAiCompatibleHttpResponse {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter
            .debug_struct("OpenAiCompatibleHttpResponse")
            .field("body", &"<redacted>")
            .field("finish_reason", &self.finish_reason)
            .finish()
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum OpenAiCompatibleHttpError {
    Unavailable,
    Unauthorized,
    RateLimited,
    Timeout,
    Network,
    BadRequest,
    InvalidResponse,
}

pub trait OpenAiCompatibleHttpClient {
    fn is_available(&self) -> bool {
        true
    }

    fn send(
        &self,
        request: OpenAiCompatibleHttpRequest,
    ) -> Result<OpenAiCompatibleHttpResponse, OpenAiCompatibleHttpError>;
}

#[derive(Debug, Clone, Copy)]
pub struct UnavailableOpenAiCompatibleHttpClient;

impl OpenAiCompatibleHttpClient for UnavailableOpenAiCompatibleHttpClient {
    fn is_available(&self) -> bool {
        false
    }

    fn send(
        &self,
        _request: OpenAiCompatibleHttpRequest,
    ) -> Result<OpenAiCompatibleHttpResponse, OpenAiCompatibleHttpError> {
        Err(OpenAiCompatibleHttpError::Unavailable)
    }
}

#[derive(Debug, Clone, Copy)]
pub struct ReqwestOpenAiCompatibleHttpClient;

impl OpenAiCompatibleHttpClient for ReqwestOpenAiCompatibleHttpClient {
    fn send(
        &self,
        request: OpenAiCompatibleHttpRequest,
    ) -> Result<OpenAiCompatibleHttpResponse, OpenAiCompatibleHttpError> {
        send_reqwest_openai_compatible_http_request(request)
    }
}

fn send_reqwest_openai_compatible_http_request(
    request: OpenAiCompatibleHttpRequest,
) -> Result<OpenAiCompatibleHttpResponse, OpenAiCompatibleHttpError> {
    let client = reqwest::blocking::Client::builder()
        .timeout(Duration::from_millis(request.timeout_ms))
        .build()
        .map_err(|_| OpenAiCompatibleHttpError::Unavailable)?;
    let response = client
        .post(request.endpoint)
        .header(
            reqwest::header::AUTHORIZATION,
            request.authorization.as_header_value(),
        )
        .json(&request.body)
        .send()
        .map_err(map_reqwest_error)?;
    let status = response.status();

    if let Some(error) = map_reqwest_status(status) {
        return Err(error);
    }

    response
        .json::<OpenAiCompatibleChatCompletionResponse>()
        .map_err(map_reqwest_json_error)?
        .into_http_response()
}

fn map_reqwest_status(status: reqwest::StatusCode) -> Option<OpenAiCompatibleHttpError> {
    if status == reqwest::StatusCode::UNAUTHORIZED || status == reqwest::StatusCode::FORBIDDEN {
        return Some(OpenAiCompatibleHttpError::Unauthorized);
    }

    if status == reqwest::StatusCode::TOO_MANY_REQUESTS {
        return Some(OpenAiCompatibleHttpError::RateLimited);
    }

    if status == reqwest::StatusCode::REQUEST_TIMEOUT {
        return Some(OpenAiCompatibleHttpError::Timeout);
    }

    if status.is_server_error() {
        return Some(OpenAiCompatibleHttpError::Network);
    }

    if !status.is_success() {
        return Some(OpenAiCompatibleHttpError::BadRequest);
    }

    None
}

fn is_allowed_openai_api_model(model: &str) -> bool {
    matches!(
        model,
        "gpt-5-mini" | "gpt-5-nano" | "gpt-4.1-mini" | "gpt-4.1-nano"
    )
}

fn map_reqwest_error(error: reqwest::Error) -> OpenAiCompatibleHttpError {
    if error.is_timeout() {
        return OpenAiCompatibleHttpError::Timeout;
    }

    OpenAiCompatibleHttpError::Network
}

fn map_reqwest_json_error(error: reqwest::Error) -> OpenAiCompatibleHttpError {
    if error.is_timeout() {
        return OpenAiCompatibleHttpError::Timeout;
    }

    OpenAiCompatibleHttpError::InvalidResponse
}

#[derive(Deserialize)]
struct OpenAiCompatibleChatCompletionResponse {
    choices: Vec<OpenAiCompatibleChatCompletionChoice>,
}

impl OpenAiCompatibleChatCompletionResponse {
    fn into_http_response(self) -> Result<OpenAiCompatibleHttpResponse, OpenAiCompatibleHttpError> {
        let Some(choice) = self.choices.into_iter().next() else {
            return Err(OpenAiCompatibleHttpError::InvalidResponse);
        };

        Ok(OpenAiCompatibleHttpResponse {
            body: choice.message.content,
            finish_reason: choice.finish_reason,
        })
    }
}

#[derive(Deserialize)]
struct OpenAiCompatibleChatCompletionChoice {
    message: OpenAiCompatibleChatCompletionMessage,
    finish_reason: Option<String>,
}

#[derive(Deserialize)]
struct OpenAiCompatibleChatCompletionMessage {
    content: String,
}

#[tauri::command]
pub async fn run_openai_compatible_text_model(
    request: OpenAiCompatibleTextModelRequest,
) -> OpenAiCompatibleTextModelResult {
    run_openai_compatible_text_model_with_clients(
        request,
        &OsNativeProviderCredentialStore::production(),
        &ReqwestOpenAiCompatibleHttpClient,
    )
}

pub fn run_openai_compatible_text_model_with_clients<
    S: ProviderCredentialStore,
    C: OpenAiCompatibleHttpClient,
>(
    request: OpenAiCompatibleTextModelRequest,
    credential_store: &S,
    http_client: &C,
) -> OpenAiCompatibleTextModelResult {
    if request.provider_kind != OPENAI_COMPATIBLE_PROVIDER_KIND {
        return result_invalid("model-provider-unsupported");
    }

    if !matches!(
        request.command.as_str(),
        "transform_text" | "summarize_selected_text"
    ) {
        return result_invalid("model-command-unsupported");
    }

    if request.endpoint_kind.as_deref() != Some(OPENAI_API_ENDPOINT_KIND) {
        return result_invalid("provider-endpoint-unsupported");
    }

    if request.model.trim().is_empty() || request.model.len() > MAX_MODEL_NAME_LENGTH {
        return result_invalid("model-name-invalid");
    }

    if !is_allowed_openai_api_model(&request.model) {
        return result_invalid("model-name-unsupported");
    }

    if request.prompt.trim().is_empty() || request.prompt.len() > MAX_PROMPT_LENGTH {
        return result_invalid("model-prompt-invalid");
    }

    let Ok(credential_ref) = parse_provider_credential_ref(
        OPENAI_COMPATIBLE_CREDENTIAL_PROVIDER_KIND,
        &request.credential_slot,
    ) else {
        return result_invalid("provider-credential-target-invalid");
    };

    let Some(network_consent_preview_id) = request.network_consent_preview_id.clone() else {
        return result_blocked("consent-required", "network-consent-required");
    };
    let Some(network_consent_provider_kind) = request.network_consent_provider_kind.clone() else {
        return result_blocked("consent-required", "network-consent-required");
    };

    if network_consent_preview_id != request.preview_id
        || network_consent_provider_kind != OPENAI_COMPATIBLE_PROVIDER_KIND
    {
        return result_blocked("consent-required", "network-consent-mismatch");
    }

    if !http_client.is_available() {
        return result_http_unavailable_before_credential_read();
    }

    let grant = ProviderCredentialReadGrant {
        preview_id: request.preview_id.clone(),
        credential_provider_kind: OPENAI_COMPATIBLE_CREDENTIAL_PROVIDER_KIND.into(),
        model_provider_kind: OPENAI_COMPATIBLE_PROVIDER_KIND.into(),
        network_consent_preview_id,
        network_consent_provider_kind,
    };

    let secret =
        match read_provider_credential_for_model_call(credential_ref, grant, credential_store) {
            Ok(secret) => secret,
            Err(error) => return result_from_credential_error(error),
        };
    let http_request = build_openai_compatible_http_request(&request, &secret);
    drop(secret);

    run_openai_compatible_http_with_retry(http_request, http_client)
}

fn run_openai_compatible_http_with_retry<C: OpenAiCompatibleHttpClient>(
    request: OpenAiCompatibleHttpRequest,
    http_client: &C,
) -> OpenAiCompatibleTextModelResult {
    let mut attempts = 0;

    loop {
        attempts += 1;

        match http_client.send(request.clone()) {
            Ok(response) => return result_from_http_response(response, attempts),
            Err(error)
                if is_retryable_http_error(&error) && attempts < OPENAI_COMPATIBLE_MAX_ATTEMPTS =>
            {
                continue;
            }
            Err(error) => return result_from_http_error(error, attempts),
        }
    }
}

fn build_openai_compatible_http_request(
    request: &OpenAiCompatibleTextModelRequest,
    secret: &ProviderCredentialSecret,
) -> OpenAiCompatibleHttpRequest {
    OpenAiCompatibleHttpRequest {
        endpoint: OPENAI_COMPATIBLE_DEFAULT_ENDPOINT,
        timeout_ms: OPENAI_COMPATIBLE_DEFAULT_TIMEOUT_MS,
        authorization: OpenAiCompatibleAuthorization::bearer(secret),
        body: serde_json::json!({
            "model": request.model,
            "messages": [
                {
                    "role": "system",
                    "content": "You transform the user's provided context into a concise, ready-to-use draft. Return only the draft text."
                },
                {
                    "role": "user",
                    "content": request.prompt
                }
            ],
            "temperature": 0.2
        }),
    }
}

fn result_from_http_response(
    response: OpenAiCompatibleHttpResponse,
    attempts: u8,
) -> OpenAiCompatibleTextModelResult {
    let body = response.body.trim().to_string();

    if body.is_empty() {
        return result_failed("provider-response-invalid", attempts, false);
    }

    let status = if response.finish_reason.as_deref() == Some("stop") {
        "ready"
    } else {
        "partial"
    };
    let detail_code = if status == "ready" {
        "model-call-ready"
    } else {
        "model-call-partial"
    };

    OpenAiCompatibleTextModelResult {
        provider_kind: OPENAI_COMPATIBLE_PROVIDER_KIND,
        status,
        detail_code,
        network_transfer: true,
        network_call_started: true,
        credential_read: true,
        attempts,
        retryable: false,
        body: Some(body),
    }
}

fn result_from_http_error(
    error: OpenAiCompatibleHttpError,
    attempts: u8,
) -> OpenAiCompatibleTextModelResult {
    let detail_code = match error {
        OpenAiCompatibleHttpError::Unavailable => "provider-http-unavailable",
        OpenAiCompatibleHttpError::Unauthorized => "provider-auth-failed",
        OpenAiCompatibleHttpError::RateLimited => "provider-rate-limited",
        OpenAiCompatibleHttpError::Timeout => "provider-timeout",
        OpenAiCompatibleHttpError::Network => "provider-network-failed",
        OpenAiCompatibleHttpError::BadRequest => "provider-request-rejected",
        OpenAiCompatibleHttpError::InvalidResponse => "provider-response-invalid",
    };

    result_failed(detail_code, attempts, is_retryable_http_error(&error))
}

fn is_retryable_http_error(error: &OpenAiCompatibleHttpError) -> bool {
    matches!(
        error,
        OpenAiCompatibleHttpError::RateLimited
            | OpenAiCompatibleHttpError::Timeout
            | OpenAiCompatibleHttpError::Network
    )
}

fn result_from_credential_error(error: ProviderCredentialError) -> OpenAiCompatibleTextModelResult {
    match error {
        ProviderCredentialError::CredentialMissing => {
            result_credential_blocked("credential-missing", "credential-not-configured")
        }
        ProviderCredentialError::SecureStoreUnavailable => {
            result_credential_blocked("credential-unavailable", "secure-store-unavailable")
        }
        ProviderCredentialError::CredentialAccessFailed => {
            result_credential_blocked("credential-access-failed", "credential-access-failed")
        }
        ProviderCredentialError::InvalidRequest(detail_code) => result_invalid(detail_code),
    }
}

fn result_credential_blocked(
    status: &'static str,
    detail_code: &'static str,
) -> OpenAiCompatibleTextModelResult {
    OpenAiCompatibleTextModelResult {
        provider_kind: OPENAI_COMPATIBLE_PROVIDER_KIND,
        status,
        detail_code,
        network_transfer: true,
        network_call_started: false,
        credential_read: true,
        attempts: 0,
        retryable: false,
        body: None,
    }
}

fn result_blocked(
    status: &'static str,
    detail_code: &'static str,
) -> OpenAiCompatibleTextModelResult {
    OpenAiCompatibleTextModelResult {
        provider_kind: OPENAI_COMPATIBLE_PROVIDER_KIND,
        status,
        detail_code,
        network_transfer: true,
        network_call_started: false,
        credential_read: false,
        attempts: 0,
        retryable: false,
        body: None,
    }
}

fn result_failed(
    detail_code: &'static str,
    attempts: u8,
    retryable: bool,
) -> OpenAiCompatibleTextModelResult {
    OpenAiCompatibleTextModelResult {
        provider_kind: OPENAI_COMPATIBLE_PROVIDER_KIND,
        status: "failed",
        detail_code,
        network_transfer: true,
        network_call_started: true,
        credential_read: true,
        attempts,
        retryable,
        body: None,
    }
}

fn result_http_unavailable_before_credential_read() -> OpenAiCompatibleTextModelResult {
    OpenAiCompatibleTextModelResult {
        provider_kind: OPENAI_COMPATIBLE_PROVIDER_KIND,
        status: "failed",
        detail_code: "provider-http-unavailable",
        network_transfer: true,
        network_call_started: false,
        credential_read: false,
        attempts: 0,
        retryable: false,
        body: None,
    }
}

fn result_invalid(detail_code: &'static str) -> OpenAiCompatibleTextModelResult {
    OpenAiCompatibleTextModelResult {
        provider_kind: "unsupported",
        status: "invalid",
        detail_code,
        network_transfer: false,
        network_call_started: false,
        credential_read: false,
        attempts: 0,
        retryable: false,
        body: None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{
        collections::{HashMap, VecDeque},
        sync::{
            atomic::{AtomicUsize, Ordering},
            Mutex,
        },
    };

    const SECRET: &str = "sk-test-native-http-secret";
    const PROMPT: &str = "Rewrite this sensitive source into a crisp reply.";

    #[derive(Default)]
    struct FakeCredentialStore {
        secrets: Mutex<HashMap<String, String>>,
        read_count: AtomicUsize,
    }

    impl FakeCredentialStore {
        fn save_default_secret(&self) {
            let credential_ref = parse_provider_credential_ref("openai-compatible", "default")
                .expect("credential ref");
            self.secrets
                .lock()
                .expect("fake credential store")
                .insert(credential_ref.account(), SECRET.into());
        }

        fn read_count(&self) -> usize {
            self.read_count.load(Ordering::SeqCst)
        }
    }

    impl ProviderCredentialStore for FakeCredentialStore {
        fn storage_kind(&self) -> &'static str {
            "os-native"
        }

        fn save_provider_credential(
            &self,
            credential_ref: crate::credentials::ProviderCredentialRef,
            secret: ProviderCredentialSecret,
        ) -> Result<(), ProviderCredentialError> {
            self.secrets
                .lock()
                .map_err(|_| ProviderCredentialError::SecureStoreUnavailable)?
                .insert(credential_ref.account(), secret.as_str().into());
            Ok(())
        }

        fn has_provider_credential(
            &self,
            credential_ref: crate::credentials::ProviderCredentialRef,
        ) -> Result<bool, ProviderCredentialError> {
            Ok(self
                .secrets
                .lock()
                .map_err(|_| ProviderCredentialError::SecureStoreUnavailable)?
                .contains_key(&credential_ref.account()))
        }

        fn delete_provider_credential(
            &self,
            credential_ref: crate::credentials::ProviderCredentialRef,
        ) -> Result<bool, ProviderCredentialError> {
            Ok(self
                .secrets
                .lock()
                .map_err(|_| ProviderCredentialError::SecureStoreUnavailable)?
                .remove(&credential_ref.account())
                .is_some())
        }

        fn read_provider_credential(
            &self,
            credential_ref: crate::credentials::ProviderCredentialRef,
        ) -> Result<ProviderCredentialSecret, ProviderCredentialError> {
            self.read_count.fetch_add(1, Ordering::SeqCst);
            let value = self
                .secrets
                .lock()
                .map_err(|_| ProviderCredentialError::SecureStoreUnavailable)?
                .get(&credential_ref.account())
                .cloned()
                .ok_or(ProviderCredentialError::CredentialMissing)?;

            ProviderCredentialSecret::new(value)
        }
    }

    #[derive(Default)]
    struct FakeHttpClient {
        requests: Mutex<Vec<OpenAiCompatibleHttpRequest>>,
        responses: Mutex<VecDeque<Result<OpenAiCompatibleHttpResponse, OpenAiCompatibleHttpError>>>,
    }

    impl FakeHttpClient {
        fn with_responses(
            responses: Vec<Result<OpenAiCompatibleHttpResponse, OpenAiCompatibleHttpError>>,
        ) -> Self {
            Self {
                requests: Mutex::new(Vec::new()),
                responses: Mutex::new(VecDeque::from(responses)),
            }
        }

        fn requests(&self) -> Vec<OpenAiCompatibleHttpRequest> {
            self.requests.lock().expect("fake http requests").clone()
        }
    }

    impl OpenAiCompatibleHttpClient for FakeHttpClient {
        fn send(
            &self,
            request: OpenAiCompatibleHttpRequest,
        ) -> Result<OpenAiCompatibleHttpResponse, OpenAiCompatibleHttpError> {
            self.requests
                .lock()
                .expect("fake http requests")
                .push(request);
            self.responses
                .lock()
                .expect("fake http responses")
                .pop_front()
                .unwrap_or(Err(OpenAiCompatibleHttpError::Unavailable))
        }
    }

    fn model_request() -> OpenAiCompatibleTextModelRequest {
        OpenAiCompatibleTextModelRequest {
            provider_kind: "openai-compatible-planned".into(),
            endpoint_kind: Some("openai-api".into()),
            credential_slot: "default".into(),
            preview_id: "preview-1".into(),
            network_consent_preview_id: Some("preview-1".into()),
            network_consent_provider_kind: Some("openai-compatible-planned".into()),
            command: "transform_text".into(),
            model: "gpt-5-mini".into(),
            prompt: PROMPT.into(),
        }
    }

    #[test]
    fn text_model_call_requires_consent_before_credential_read_or_http() {
        let credential_store = FakeCredentialStore::default();
        credential_store.save_default_secret();
        let http_client = FakeHttpClient::default();
        let result = run_openai_compatible_text_model_with_clients(
            OpenAiCompatibleTextModelRequest {
                network_consent_preview_id: None,
                network_consent_provider_kind: None,
                ..model_request()
            },
            &credential_store,
            &http_client,
        );

        assert_eq!(result.status, "consent-required");
        assert_eq!(result.detail_code, "network-consent-required");
        assert!(!result.credential_read);
        assert!(!result.network_call_started);
        assert_eq!(result.attempts, 0);
        assert_eq!(credential_store.read_count(), 0);
        assert!(http_client.requests().is_empty());
    }

    #[test]
    fn text_model_call_stays_unavailable_before_credential_read_without_http_client() {
        let credential_store = FakeCredentialStore::default();
        credential_store.save_default_secret();
        let result = run_openai_compatible_text_model_with_clients(
            model_request(),
            &credential_store,
            &UnavailableOpenAiCompatibleHttpClient,
        );

        assert_eq!(result.status, "failed");
        assert_eq!(result.detail_code, "provider-http-unavailable");
        assert!(!result.credential_read);
        assert!(!result.network_call_started);
        assert_eq!(result.attempts, 0);
        assert_eq!(credential_store.read_count(), 0);
    }

    #[test]
    fn text_model_call_rejects_unsupported_endpoint_before_credential_read() {
        let credential_store = FakeCredentialStore::default();
        credential_store.save_default_secret();
        let http_client = FakeHttpClient::default();
        let result = run_openai_compatible_text_model_with_clients(
            OpenAiCompatibleTextModelRequest {
                endpoint_kind: Some("other-compatible-provider".into()),
                ..model_request()
            },
            &credential_store,
            &http_client,
        );

        assert_eq!(result.status, "invalid");
        assert_eq!(result.detail_code, "provider-endpoint-unsupported");
        assert_eq!(credential_store.read_count(), 0);
        assert!(http_client.requests().is_empty());
    }

    #[test]
    fn text_model_call_builds_http_request_after_matching_consent_and_credential_read() {
        let credential_store = FakeCredentialStore::default();
        credential_store.save_default_secret();
        let http_client = FakeHttpClient::with_responses(vec![Ok(OpenAiCompatibleHttpResponse {
            body: "Polished model draft.".into(),
            finish_reason: Some("stop".into()),
        })]);
        let result = run_openai_compatible_text_model_with_clients(
            model_request(),
            &credential_store,
            &http_client,
        );
        let requests = http_client.requests();

        assert_eq!(result.status, "ready");
        assert_eq!(result.detail_code, "model-call-ready");
        assert_eq!(result.body.as_deref(), Some("Polished model draft."));
        assert!(result.credential_read);
        assert!(result.network_call_started);
        assert_eq!(result.attempts, 1);
        assert_eq!(credential_store.read_count(), 1);
        assert_eq!(requests.len(), 1);
        assert_eq!(requests[0].endpoint, OPENAI_COMPATIBLE_DEFAULT_ENDPOINT);
        assert_eq!(requests[0].timeout_ms, OPENAI_COMPATIBLE_DEFAULT_TIMEOUT_MS);
        assert_eq!(
            requests[0].authorization.expose_for_test(),
            "Bearer sk-test-native-http-secret"
        );
        assert_eq!(requests[0].body["model"], "gpt-5-mini");
        assert_eq!(requests[0].body["messages"][1]["content"], PROMPT);

        let serialized = serde_json::to_string(&result).expect("result serializes");
        assert!(!serialized.contains(SECRET));
        assert!(!serialized.contains(PROMPT));

        let result_debug = format!("{result:?}");
        assert!(!result_debug.contains("Polished model draft."));

        let request_debug = format!("{:?}", requests[0]);
        assert!(!request_debug.contains(SECRET));
        assert!(!request_debug.contains(PROMPT));
    }

    #[test]
    fn text_model_call_retries_one_transient_error_without_rereading_credential() {
        let credential_store = FakeCredentialStore::default();
        credential_store.save_default_secret();
        let http_client = FakeHttpClient::with_responses(vec![
            Err(OpenAiCompatibleHttpError::Timeout),
            Ok(OpenAiCompatibleHttpResponse {
                body: "Retry succeeded.".into(),
                finish_reason: Some("stop".into()),
            }),
        ]);
        let result = run_openai_compatible_text_model_with_clients(
            model_request(),
            &credential_store,
            &http_client,
        );

        assert_eq!(result.status, "ready");
        assert_eq!(result.detail_code, "model-call-ready");
        assert_eq!(result.attempts, 2);
        assert_eq!(result.body.as_deref(), Some("Retry succeeded."));
        assert_eq!(credential_store.read_count(), 1);
        assert_eq!(http_client.requests().len(), 2);
    }

    #[test]
    fn text_model_call_redacts_raw_provider_errors_and_does_not_retry_auth_failure() {
        let credential_store = FakeCredentialStore::default();
        credential_store.save_default_secret();
        let http_client =
            FakeHttpClient::with_responses(vec![Err(OpenAiCompatibleHttpError::Unauthorized)]);
        let result = run_openai_compatible_text_model_with_clients(
            model_request(),
            &credential_store,
            &http_client,
        );

        assert_eq!(result.status, "failed");
        assert_eq!(result.detail_code, "provider-auth-failed");
        assert_eq!(result.attempts, 1);
        assert!(!result.retryable);
        assert_eq!(http_client.requests().len(), 1);

        let serialized = serde_json::to_string(&result).expect("result serializes");
        assert!(!serialized.contains(SECRET));
        assert!(!serialized.contains(PROMPT));
        assert!(!serialized.contains("Unauthorized"));
    }

    #[test]
    fn text_model_call_marks_non_stop_finish_as_partial() {
        let credential_store = FakeCredentialStore::default();
        credential_store.save_default_secret();
        let http_client = FakeHttpClient::with_responses(vec![Ok(OpenAiCompatibleHttpResponse {
            body: "Partial model draft.".into(),
            finish_reason: Some("length".into()),
        })]);
        let result = run_openai_compatible_text_model_with_clients(
            model_request(),
            &credential_store,
            &http_client,
        );

        assert_eq!(result.status, "partial");
        assert_eq!(result.detail_code, "model-call-partial");
        assert_eq!(result.body.as_deref(), Some("Partial model draft."));
        assert!(!result.retryable);

        let response = OpenAiCompatibleHttpResponse {
            body: "Partial model draft.".into(),
            finish_reason: Some("length".into()),
        };
        assert!(!format!("{response:?}").contains("Partial model draft"));
    }

    #[test]
    fn reqwest_status_mapping_keeps_provider_error_body_out_of_result_contract() {
        assert_eq!(
            map_reqwest_status(reqwest::StatusCode::UNAUTHORIZED),
            Some(OpenAiCompatibleHttpError::Unauthorized)
        );
        assert_eq!(
            map_reqwest_status(reqwest::StatusCode::FORBIDDEN),
            Some(OpenAiCompatibleHttpError::Unauthorized)
        );
        assert_eq!(
            map_reqwest_status(reqwest::StatusCode::TOO_MANY_REQUESTS),
            Some(OpenAiCompatibleHttpError::RateLimited)
        );
        assert_eq!(
            map_reqwest_status(reqwest::StatusCode::REQUEST_TIMEOUT),
            Some(OpenAiCompatibleHttpError::Timeout)
        );
        assert_eq!(
            map_reqwest_status(reqwest::StatusCode::INTERNAL_SERVER_ERROR),
            Some(OpenAiCompatibleHttpError::Network)
        );
        assert_eq!(
            map_reqwest_status(reqwest::StatusCode::BAD_REQUEST),
            Some(OpenAiCompatibleHttpError::BadRequest)
        );
        assert_eq!(map_reqwest_status(reqwest::StatusCode::OK), None);
    }

    #[test]
    fn openai_api_model_allowlist_rejects_unreviewed_models() {
        assert!(is_allowed_openai_api_model("gpt-5-mini"));
        assert!(is_allowed_openai_api_model("gpt-5-nano"));
        assert!(!is_allowed_openai_api_model("unreviewed-compatible-model"));
    }

    #[test]
    fn openai_compatible_response_parser_extracts_only_text_and_finish_reason() {
        let parsed = serde_json::from_str::<OpenAiCompatibleChatCompletionResponse>(
            r#"{
              "id": "chatcmpl-test",
              "choices": [
                {
                  "index": 0,
                  "message": {
                    "role": "assistant",
                    "content": "Polished provider text."
                  },
                  "finish_reason": "stop"
                }
              ],
              "usage": {
                "prompt_tokens": 999,
                "completion_tokens": 7
              }
            }"#,
        )
        .expect("openai-compatible response parses")
        .into_http_response()
        .expect("response converts");

        assert_eq!(parsed.body, "Polished provider text.");
        assert_eq!(parsed.finish_reason.as_deref(), Some("stop"));
        assert!(!format!("{parsed:?}").contains("Polished provider text."));
    }

    #[test]
    fn openai_compatible_response_parser_rejects_missing_choices() {
        let parsed =
            serde_json::from_str::<OpenAiCompatibleChatCompletionResponse>(r#"{"choices":[]}"#)
                .expect("empty choices payload parses")
                .into_http_response();

        assert_eq!(parsed, Err(OpenAiCompatibleHttpError::InvalidResponse));
    }
}
