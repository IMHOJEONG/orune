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
const OLLAMA_PROVIDER_KIND: &str = "ollama-planned";
const OLLAMA_LOCAL_ENDPOINT_KIND: &str = "ollama-local";
const OLLAMA_LOCAL_CHAT_ENDPOINT: &str = "http://127.0.0.1:11434/api/chat";
const OLLAMA_LOCAL_TAGS_ENDPOINT: &str = "http://127.0.0.1:11434/api/tags";
const OLLAMA_DEFAULT_TIMEOUT_MS: u64 = 20_000;
const OLLAMA_STATUS_TIMEOUT_MS: u64 = 1_500;
const MAX_MODEL_NAME_LENGTH: usize = 128;
const MAX_PROMPT_LENGTH: usize = 12_000;
const MAX_PREVIEW_ID_LENGTH: usize = 128;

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

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OllamaTextModelRequest {
    provider_kind: String,
    endpoint_kind: Option<String>,
    preview_id: String,
    command: String,
    model: String,
    prompt: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OllamaModelStatusRequest {
    provider_kind: String,
    endpoint_kind: Option<String>,
    model: String,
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

#[derive(Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct OllamaTextModelResult {
    pub provider_kind: &'static str,
    pub status: &'static str,
    pub detail_code: &'static str,
    pub local_model: bool,
    pub network_transfer: bool,
    pub local_call_started: bool,
    pub credential_read: bool,
    pub attempts: u8,
    pub retryable: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub body: Option<String>,
}

#[derive(Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct OllamaModelStatusResult {
    pub provider_kind: &'static str,
    pub status: &'static str,
    pub detail_code: &'static str,
    pub model: String,
    pub installed: bool,
    pub local_model: bool,
    pub network_transfer: bool,
    pub local_call_started: bool,
    pub credential_read: bool,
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

impl std::fmt::Debug for OllamaTextModelResult {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter
            .debug_struct("OllamaTextModelResult")
            .field("provider_kind", &self.provider_kind)
            .field("status", &self.status)
            .field("detail_code", &self.detail_code)
            .field("local_model", &self.local_model)
            .field("network_transfer", &self.network_transfer)
            .field("local_call_started", &self.local_call_started)
            .field("credential_read", &self.credential_read)
            .field("attempts", &self.attempts)
            .field("retryable", &self.retryable)
            .field("body", &self.body.as_ref().map(|_| "<redacted>"))
            .finish()
    }
}

impl std::fmt::Debug for OllamaModelStatusResult {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter
            .debug_struct("OllamaModelStatusResult")
            .field("provider_kind", &self.provider_kind)
            .field("status", &self.status)
            .field("detail_code", &self.detail_code)
            .field("model", &self.model)
            .field("installed", &self.installed)
            .field("local_model", &self.local_model)
            .field("network_transfer", &self.network_transfer)
            .field("local_call_started", &self.local_call_started)
            .field("credential_read", &self.credential_read)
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

#[derive(Clone)]
pub struct OllamaHttpRequest {
    pub endpoint: &'static str,
    pub timeout_ms: u64,
    pub body: serde_json::Value,
}

#[derive(Clone)]
pub struct OllamaModelListRequest {
    pub endpoint: &'static str,
    pub timeout_ms: u64,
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

impl std::fmt::Debug for OllamaHttpRequest {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter
            .debug_struct("OllamaHttpRequest")
            .field("endpoint", &self.endpoint)
            .field("timeout_ms", &self.timeout_ms)
            .field("body", &"<redacted>")
            .finish()
    }
}

impl std::fmt::Debug for OllamaModelListRequest {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter
            .debug_struct("OllamaModelListRequest")
            .field("endpoint", &self.endpoint)
            .field("timeout_ms", &self.timeout_ms)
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

#[derive(Clone, PartialEq, Eq)]
pub struct OllamaHttpResponse {
    pub body: String,
    pub done: bool,
    pub done_reason: Option<String>,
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

impl std::fmt::Debug for OllamaHttpResponse {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter
            .debug_struct("OllamaHttpResponse")
            .field("body", &"<redacted>")
            .field("done", &self.done)
            .field("done_reason", &self.done_reason)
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

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum OllamaHttpError {
    Unavailable,
    ModelMissing,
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

pub trait OllamaHttpClient {
    fn is_available(&self) -> bool {
        true
    }

    fn send(&self, request: OllamaHttpRequest) -> Result<OllamaHttpResponse, OllamaHttpError>;

    fn list_models(&self, request: OllamaModelListRequest) -> Result<Vec<String>, OllamaHttpError>;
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
pub struct UnavailableOllamaHttpClient;

impl OllamaHttpClient for UnavailableOllamaHttpClient {
    fn is_available(&self) -> bool {
        false
    }

    fn send(&self, _request: OllamaHttpRequest) -> Result<OllamaHttpResponse, OllamaHttpError> {
        Err(OllamaHttpError::Unavailable)
    }

    fn list_models(
        &self,
        _request: OllamaModelListRequest,
    ) -> Result<Vec<String>, OllamaHttpError> {
        Err(OllamaHttpError::Unavailable)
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

#[derive(Debug, Clone, Copy)]
pub struct ReqwestOllamaHttpClient;

impl OllamaHttpClient for ReqwestOllamaHttpClient {
    fn send(&self, request: OllamaHttpRequest) -> Result<OllamaHttpResponse, OllamaHttpError> {
        send_reqwest_ollama_http_request(request)
    }

    fn list_models(&self, request: OllamaModelListRequest) -> Result<Vec<String>, OllamaHttpError> {
        send_reqwest_ollama_model_list_request(request)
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

fn send_reqwest_ollama_http_request(
    request: OllamaHttpRequest,
) -> Result<OllamaHttpResponse, OllamaHttpError> {
    let client = reqwest::blocking::Client::builder()
        .timeout(Duration::from_millis(request.timeout_ms))
        .build()
        .map_err(|_| OllamaHttpError::Unavailable)?;
    let response = client
        .post(request.endpoint)
        .json(&request.body)
        .send()
        .map_err(map_reqwest_ollama_error)?;
    let status = response.status();

    if let Some(error) = map_reqwest_ollama_status(status) {
        return Err(error);
    }

    response
        .json::<OllamaChatResponse>()
        .map_err(map_reqwest_ollama_json_error)?
        .into_http_response()
}

fn send_reqwest_ollama_model_list_request(
    request: OllamaModelListRequest,
) -> Result<Vec<String>, OllamaHttpError> {
    let client = reqwest::blocking::Client::builder()
        .timeout(Duration::from_millis(request.timeout_ms))
        .build()
        .map_err(|_| OllamaHttpError::Unavailable)?;
    let response = client
        .get(request.endpoint)
        .send()
        .map_err(map_reqwest_ollama_error)?;
    let status = response.status();

    if let Some(error) = map_reqwest_ollama_status(status) {
        return Err(error);
    }

    response
        .json::<OllamaTagsResponse>()
        .map_err(map_reqwest_ollama_json_error)
        .map(OllamaTagsResponse::model_names)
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

fn map_reqwest_ollama_status(status: reqwest::StatusCode) -> Option<OllamaHttpError> {
    if status == reqwest::StatusCode::NOT_FOUND {
        return Some(OllamaHttpError::ModelMissing);
    }

    if status == reqwest::StatusCode::REQUEST_TIMEOUT {
        return Some(OllamaHttpError::Timeout);
    }

    if status.is_server_error() {
        return Some(OllamaHttpError::Network);
    }

    if !status.is_success() {
        return Some(OllamaHttpError::BadRequest);
    }

    None
}

fn is_allowed_openai_api_model(model: &str) -> bool {
    matches!(
        model,
        "gpt-5-mini" | "gpt-5-nano" | "gpt-4.1-mini" | "gpt-4.1-nano"
    )
}

fn is_allowed_ollama_model(model: &str) -> bool {
    matches!(model, "llama3.2" | "gemma3" | "gpt-oss:20b")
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

fn map_reqwest_ollama_error(error: reqwest::Error) -> OllamaHttpError {
    if error.is_timeout() {
        return OllamaHttpError::Timeout;
    }

    if error.is_connect() {
        return OllamaHttpError::Unavailable;
    }

    OllamaHttpError::Network
}

fn map_reqwest_ollama_json_error(error: reqwest::Error) -> OllamaHttpError {
    if error.is_timeout() {
        return OllamaHttpError::Timeout;
    }

    OllamaHttpError::InvalidResponse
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

#[derive(Deserialize)]
struct OllamaChatResponse {
    message: OllamaChatMessage,
    done: bool,
    done_reason: Option<String>,
}

impl OllamaChatResponse {
    fn into_http_response(self) -> Result<OllamaHttpResponse, OllamaHttpError> {
        Ok(OllamaHttpResponse {
            body: self.message.content,
            done: self.done,
            done_reason: self.done_reason,
        })
    }
}

#[derive(Deserialize)]
struct OllamaChatMessage {
    content: String,
}

#[derive(Deserialize)]
struct OllamaTagsResponse {
    models: Vec<OllamaTagsModel>,
}

impl OllamaTagsResponse {
    fn model_names(self) -> Vec<String> {
        self.models
            .into_iter()
            .flat_map(|model| [Some(model.name), model.model])
            .flatten()
            .collect()
    }
}

#[derive(Deserialize)]
struct OllamaTagsModel {
    name: String,
    model: Option<String>,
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

#[tauri::command]
pub async fn run_ollama_text_model(request: OllamaTextModelRequest) -> OllamaTextModelResult {
    run_ollama_text_model_with_client(request, &ReqwestOllamaHttpClient)
}

#[tauri::command]
pub async fn get_ollama_model_status(request: OllamaModelStatusRequest) -> OllamaModelStatusResult {
    get_ollama_model_status_with_client(request, &ReqwestOllamaHttpClient)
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

pub fn run_ollama_text_model_with_client<C: OllamaHttpClient>(
    request: OllamaTextModelRequest,
    http_client: &C,
) -> OllamaTextModelResult {
    if request.provider_kind != OLLAMA_PROVIDER_KIND {
        return ollama_result_invalid("model-provider-unsupported");
    }

    if !matches!(
        request.command.as_str(),
        "transform_text" | "summarize_selected_text"
    ) {
        return ollama_result_invalid("model-command-unsupported");
    }

    if request.endpoint_kind.as_deref() != Some(OLLAMA_LOCAL_ENDPOINT_KIND) {
        return ollama_result_invalid("provider-endpoint-unsupported");
    }

    if request.preview_id.trim().is_empty() || request.preview_id.len() > MAX_PREVIEW_ID_LENGTH {
        return ollama_result_invalid("preview-id-invalid");
    }

    if request.model.trim().is_empty() || request.model.len() > MAX_MODEL_NAME_LENGTH {
        return ollama_result_invalid("model-name-invalid");
    }

    if !is_allowed_ollama_model(&request.model) {
        return ollama_result_invalid("model-name-unsupported");
    }

    if request.prompt.trim().is_empty() || request.prompt.len() > MAX_PROMPT_LENGTH {
        return ollama_result_invalid("model-prompt-invalid");
    }

    if !http_client.is_available() {
        return ollama_result_failed_unstarted("ollama-http-unavailable", false);
    }

    let http_request = build_ollama_http_request(&request);

    match http_client.send(http_request) {
        Ok(response) => ollama_result_from_http_response(response),
        Err(error) => ollama_result_from_http_error(error),
    }
}

pub fn get_ollama_model_status_with_client<C: OllamaHttpClient>(
    request: OllamaModelStatusRequest,
    http_client: &C,
) -> OllamaModelStatusResult {
    if request.provider_kind != OLLAMA_PROVIDER_KIND {
        return ollama_status_invalid("model-provider-unsupported", request.model);
    }

    if request.endpoint_kind.as_deref() != Some(OLLAMA_LOCAL_ENDPOINT_KIND) {
        return ollama_status_invalid("provider-endpoint-unsupported", request.model);
    }

    if request.model.trim().is_empty() || request.model.len() > MAX_MODEL_NAME_LENGTH {
        return ollama_status_invalid("model-name-invalid", request.model);
    }

    if !is_allowed_ollama_model(&request.model) {
        return ollama_status_invalid("model-name-unsupported", request.model);
    }

    if !http_client.is_available() {
        return ollama_status_failed_unstarted("ollama-http-unavailable", request.model);
    }

    match http_client.list_models(OllamaModelListRequest {
        endpoint: OLLAMA_LOCAL_TAGS_ENDPOINT,
        timeout_ms: OLLAMA_STATUS_TIMEOUT_MS,
    }) {
        Ok(models) => ollama_status_from_model_list(&request.model, models),
        Err(error) => ollama_status_from_http_error(error, request.model),
    }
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

fn build_ollama_http_request(request: &OllamaTextModelRequest) -> OllamaHttpRequest {
    OllamaHttpRequest {
        endpoint: OLLAMA_LOCAL_CHAT_ENDPOINT,
        timeout_ms: OLLAMA_DEFAULT_TIMEOUT_MS,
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
            "stream": false,
            "options": {
                "temperature": 0.2
            }
        }),
    }
}

fn ollama_status_from_model_list(
    requested_model: &str,
    installed_models: Vec<String>,
) -> OllamaModelStatusResult {
    let installed = installed_models
        .iter()
        .any(|model| ollama_model_name_matches(requested_model, model));

    OllamaModelStatusResult {
        provider_kind: OLLAMA_PROVIDER_KIND,
        status: if installed { "ready" } else { "model-missing" },
        detail_code: if installed {
            "local-model-ready"
        } else {
            "ollama-model-missing"
        },
        model: requested_model.into(),
        installed,
        local_model: true,
        network_transfer: false,
        local_call_started: true,
        credential_read: false,
    }
}

fn ollama_model_name_matches(requested_model: &str, installed_model: &str) -> bool {
    installed_model == requested_model || installed_model == format!("{requested_model}:latest")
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

fn ollama_result_from_http_response(response: OllamaHttpResponse) -> OllamaTextModelResult {
    let body = response.body.trim().to_string();

    if body.is_empty() {
        return ollama_result_failed("ollama-response-invalid", false);
    }

    let status = if response.done && response.done_reason.as_deref().unwrap_or("stop") == "stop" {
        "ready"
    } else {
        "partial"
    };
    let detail_code = if status == "ready" {
        "local-model-ready"
    } else {
        "local-model-partial"
    };

    OllamaTextModelResult {
        provider_kind: OLLAMA_PROVIDER_KIND,
        status,
        detail_code,
        local_model: true,
        network_transfer: false,
        local_call_started: true,
        credential_read: false,
        attempts: 1,
        retryable: false,
        body: Some(body),
    }
}

fn ollama_result_from_http_error(error: OllamaHttpError) -> OllamaTextModelResult {
    let detail_code = match error {
        OllamaHttpError::Unavailable => "ollama-unavailable",
        OllamaHttpError::ModelMissing => "ollama-model-missing",
        OllamaHttpError::Timeout => "ollama-timeout",
        OllamaHttpError::Network => "ollama-network-failed",
        OllamaHttpError::BadRequest => "ollama-request-rejected",
        OllamaHttpError::InvalidResponse => "ollama-response-invalid",
    };

    ollama_result_failed(detail_code, is_retryable_ollama_http_error(&error))
}

fn ollama_status_from_http_error(error: OllamaHttpError, model: String) -> OllamaModelStatusResult {
    let detail_code = match error {
        OllamaHttpError::Unavailable => "ollama-unavailable",
        OllamaHttpError::ModelMissing => "ollama-model-missing",
        OllamaHttpError::Timeout => "ollama-timeout",
        OllamaHttpError::Network => "ollama-network-failed",
        OllamaHttpError::BadRequest => "ollama-request-rejected",
        OllamaHttpError::InvalidResponse => "ollama-response-invalid",
    };

    OllamaModelStatusResult {
        provider_kind: OLLAMA_PROVIDER_KIND,
        status: "unavailable",
        detail_code,
        model,
        installed: false,
        local_model: true,
        network_transfer: false,
        local_call_started: true,
        credential_read: false,
    }
}

fn ollama_status_failed_unstarted(
    detail_code: &'static str,
    model: String,
) -> OllamaModelStatusResult {
    OllamaModelStatusResult {
        provider_kind: OLLAMA_PROVIDER_KIND,
        status: "unavailable",
        detail_code,
        model,
        installed: false,
        local_model: true,
        network_transfer: false,
        local_call_started: false,
        credential_read: false,
    }
}

fn is_retryable_ollama_http_error(error: &OllamaHttpError) -> bool {
    matches!(
        error,
        OllamaHttpError::Unavailable | OllamaHttpError::Timeout | OllamaHttpError::Network
    )
}

fn ollama_result_failed(detail_code: &'static str, retryable: bool) -> OllamaTextModelResult {
    OllamaTextModelResult {
        provider_kind: OLLAMA_PROVIDER_KIND,
        status: "failed",
        detail_code,
        local_model: true,
        network_transfer: false,
        local_call_started: true,
        credential_read: false,
        attempts: 1,
        retryable,
        body: None,
    }
}

fn ollama_result_failed_unstarted(
    detail_code: &'static str,
    retryable: bool,
) -> OllamaTextModelResult {
    OllamaTextModelResult {
        provider_kind: OLLAMA_PROVIDER_KIND,
        status: "failed",
        detail_code,
        local_model: true,
        network_transfer: false,
        local_call_started: false,
        credential_read: false,
        attempts: 0,
        retryable,
        body: None,
    }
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

fn ollama_result_invalid(detail_code: &'static str) -> OllamaTextModelResult {
    OllamaTextModelResult {
        provider_kind: "unsupported",
        status: "invalid",
        detail_code,
        local_model: false,
        network_transfer: false,
        local_call_started: false,
        credential_read: false,
        attempts: 0,
        retryable: false,
        body: None,
    }
}

fn ollama_status_invalid(detail_code: &'static str, model: String) -> OllamaModelStatusResult {
    OllamaModelStatusResult {
        provider_kind: "unsupported",
        status: "invalid",
        detail_code,
        model,
        installed: false,
        local_model: false,
        network_transfer: false,
        local_call_started: false,
        credential_read: false,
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

    #[derive(Default)]
    struct FakeOllamaHttpClient {
        requests: Mutex<Vec<OllamaHttpRequest>>,
        model_list_requests: Mutex<Vec<OllamaModelListRequest>>,
        response: Mutex<Option<Result<OllamaHttpResponse, OllamaHttpError>>>,
        model_list_response: Mutex<Option<Result<Vec<String>, OllamaHttpError>>>,
    }

    impl FakeOllamaHttpClient {
        fn with_response(response: Result<OllamaHttpResponse, OllamaHttpError>) -> Self {
            Self {
                requests: Mutex::new(Vec::new()),
                model_list_requests: Mutex::new(Vec::new()),
                response: Mutex::new(Some(response)),
                model_list_response: Mutex::new(None),
            }
        }

        fn with_model_list_response(response: Result<Vec<String>, OllamaHttpError>) -> Self {
            Self {
                requests: Mutex::new(Vec::new()),
                model_list_requests: Mutex::new(Vec::new()),
                response: Mutex::new(None),
                model_list_response: Mutex::new(Some(response)),
            }
        }

        fn requests(&self) -> Vec<OllamaHttpRequest> {
            self.requests.lock().expect("fake ollama requests").clone()
        }

        fn model_list_requests(&self) -> Vec<OllamaModelListRequest> {
            self.model_list_requests
                .lock()
                .expect("fake ollama model list requests")
                .clone()
        }
    }

    impl OllamaHttpClient for FakeOllamaHttpClient {
        fn send(&self, request: OllamaHttpRequest) -> Result<OllamaHttpResponse, OllamaHttpError> {
            self.requests
                .lock()
                .expect("fake ollama requests")
                .push(request);
            self.response
                .lock()
                .expect("fake ollama response")
                .take()
                .unwrap_or(Err(OllamaHttpError::Unavailable))
        }

        fn list_models(
            &self,
            request: OllamaModelListRequest,
        ) -> Result<Vec<String>, OllamaHttpError> {
            self.model_list_requests
                .lock()
                .expect("fake ollama model list requests")
                .push(request);
            self.model_list_response
                .lock()
                .expect("fake ollama model list response")
                .take()
                .unwrap_or(Err(OllamaHttpError::Unavailable))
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

    fn ollama_request() -> OllamaTextModelRequest {
        OllamaTextModelRequest {
            provider_kind: "ollama-planned".into(),
            endpoint_kind: Some("ollama-local".into()),
            preview_id: "preview-1".into(),
            command: "transform_text".into(),
            model: "llama3.2".into(),
            prompt: PROMPT.into(),
        }
    }

    fn ollama_status_request() -> OllamaModelStatusRequest {
        OllamaModelStatusRequest {
            provider_kind: "ollama-planned".into(),
            endpoint_kind: Some("ollama-local".into()),
            model: "llama3.2".into(),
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

    #[test]
    fn ollama_model_call_builds_localhost_request_without_credential_or_network_consent() {
        let http_client = FakeOllamaHttpClient::with_response(Ok(OllamaHttpResponse {
            body: "Local model draft.".into(),
            done: true,
            done_reason: Some("stop".into()),
        }));
        let result = run_ollama_text_model_with_client(ollama_request(), &http_client);
        let requests = http_client.requests();

        assert_eq!(result.status, "ready");
        assert_eq!(result.detail_code, "local-model-ready");
        assert_eq!(result.body.as_deref(), Some("Local model draft."));
        assert!(result.local_model);
        assert!(!result.network_transfer);
        assert!(result.local_call_started);
        assert!(!result.credential_read);
        assert_eq!(result.attempts, 1);
        assert_eq!(requests.len(), 1);
        assert_eq!(requests[0].endpoint, OLLAMA_LOCAL_CHAT_ENDPOINT);
        assert_eq!(requests[0].timeout_ms, OLLAMA_DEFAULT_TIMEOUT_MS);
        assert_eq!(requests[0].body["model"], "llama3.2");
        assert_eq!(requests[0].body["stream"], false);
        assert_eq!(requests[0].body["messages"][1]["content"], PROMPT);

        let serialized = serde_json::to_string(&result).expect("result serializes");
        assert!(!serialized.contains(PROMPT));

        let result_debug = format!("{result:?}");
        assert!(!result_debug.contains("Local model draft."));

        let request_debug = format!("{:?}", requests[0]);
        assert!(!request_debug.contains(PROMPT));
    }

    #[test]
    fn ollama_model_call_rejects_unsupported_endpoint_or_model_before_local_call() {
        let http_client = FakeOllamaHttpClient::default();
        let endpoint_result = run_ollama_text_model_with_client(
            OllamaTextModelRequest {
                endpoint_kind: Some("http://example.com/api/chat".into()),
                ..ollama_request()
            },
            &http_client,
        );
        let model_result = run_ollama_text_model_with_client(
            OllamaTextModelRequest {
                model: "unreviewed-local-model".into(),
                ..ollama_request()
            },
            &http_client,
        );

        assert_eq!(endpoint_result.status, "invalid");
        assert_eq!(endpoint_result.detail_code, "provider-endpoint-unsupported");
        assert_eq!(model_result.status, "invalid");
        assert_eq!(model_result.detail_code, "model-name-unsupported");
        assert!(http_client.requests().is_empty());
    }

    #[test]
    fn ollama_model_call_maps_unavailable_and_missing_model_without_raw_error_body() {
        let unavailable =
            run_ollama_text_model_with_client(ollama_request(), &UnavailableOllamaHttpClient);
        let model_missing = run_ollama_text_model_with_client(
            ollama_request(),
            &FakeOllamaHttpClient::with_response(Err(OllamaHttpError::ModelMissing)),
        );

        assert_eq!(unavailable.status, "failed");
        assert_eq!(unavailable.detail_code, "ollama-http-unavailable");
        assert!(!unavailable.local_call_started);
        assert_eq!(unavailable.attempts, 0);

        assert_eq!(model_missing.status, "failed");
        assert_eq!(model_missing.detail_code, "ollama-model-missing");
        assert!(model_missing.local_call_started);
        assert!(!model_missing.retryable);
        assert_eq!(model_missing.body, None);
    }

    #[test]
    fn ollama_response_parser_extracts_only_text_and_done_reason() {
        let parsed = serde_json::from_str::<OllamaChatResponse>(
            r#"{
              "model": "llama3.2",
              "message": {
                "role": "assistant",
                "content": "Local polished text."
              },
              "done": true,
              "done_reason": "stop",
              "context": [1, 2, 3]
            }"#,
        )
        .expect("ollama response parses")
        .into_http_response()
        .expect("response converts");

        assert_eq!(parsed.body, "Local polished text.");
        assert!(parsed.done);
        assert_eq!(parsed.done_reason.as_deref(), Some("stop"));
        assert!(!format!("{parsed:?}").contains("Local polished text."));
    }

    #[test]
    fn ollama_status_checks_local_tags_without_credential_or_external_transfer() {
        let http_client = FakeOllamaHttpClient::with_model_list_response(Ok(vec![
            "llama3.2:latest".into(),
            "gemma3:latest".into(),
        ]));
        let result = get_ollama_model_status_with_client(ollama_status_request(), &http_client);
        let requests = http_client.model_list_requests();

        assert_eq!(result.status, "ready");
        assert_eq!(result.detail_code, "local-model-ready");
        assert_eq!(result.model, "llama3.2");
        assert!(result.installed);
        assert!(result.local_model);
        assert!(!result.network_transfer);
        assert!(result.local_call_started);
        assert!(!result.credential_read);
        assert_eq!(requests.len(), 1);
        assert_eq!(requests[0].endpoint, OLLAMA_LOCAL_TAGS_ENDPOINT);
        assert_eq!(requests[0].timeout_ms, OLLAMA_STATUS_TIMEOUT_MS);
    }

    #[test]
    fn ollama_status_reports_missing_model_without_running_chat_request() {
        let http_client =
            FakeOllamaHttpClient::with_model_list_response(Ok(vec!["gemma3:latest".into()]));
        let result = get_ollama_model_status_with_client(ollama_status_request(), &http_client);

        assert_eq!(result.status, "model-missing");
        assert_eq!(result.detail_code, "ollama-model-missing");
        assert_eq!(result.model, "llama3.2");
        assert!(!result.installed);
        assert!(http_client.requests().is_empty());
        assert_eq!(http_client.model_list_requests().len(), 1);
    }

    #[test]
    fn ollama_status_rejects_unsupported_endpoint_or_model_before_local_call() {
        let http_client = FakeOllamaHttpClient::default();
        let endpoint_result = get_ollama_model_status_with_client(
            OllamaModelStatusRequest {
                endpoint_kind: Some("http://example.com/api/tags".into()),
                ..ollama_status_request()
            },
            &http_client,
        );
        let model_result = get_ollama_model_status_with_client(
            OllamaModelStatusRequest {
                model: "unreviewed-local-model".into(),
                ..ollama_status_request()
            },
            &http_client,
        );

        assert_eq!(endpoint_result.status, "invalid");
        assert_eq!(endpoint_result.detail_code, "provider-endpoint-unsupported");
        assert_eq!(model_result.status, "invalid");
        assert_eq!(model_result.detail_code, "model-name-unsupported");
        assert!(http_client.model_list_requests().is_empty());
    }

    #[test]
    fn ollama_tags_response_parser_extracts_only_model_names() {
        let parsed = serde_json::from_str::<OllamaTagsResponse>(
            r#"{
              "models": [
                {
                  "name": "llama3.2:latest",
                  "model": "llama3.2:latest",
                  "size": 2019393189,
                  "digest": "private-digest",
                  "details": {
                    "parameter_size": "3.2B"
                  }
                }
              ]
            }"#,
        )
        .expect("ollama tags response parses")
        .model_names();

        assert_eq!(parsed, vec!["llama3.2:latest", "llama3.2:latest"]);
    }
}
