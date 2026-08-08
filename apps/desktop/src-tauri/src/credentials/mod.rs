use serde::{Deserialize, Serialize};
use std::{fmt, sync::Mutex};

#[cfg(test)]
use std::{
    collections::HashMap,
    sync::atomic::{AtomicUsize, Ordering},
};

pub const PROVIDER_CREDENTIAL_SERVICE: &str = "app.orune.desktop.provider-credentials";
#[cfg(test)]
const PROVIDER_CREDENTIAL_MANUAL_CHECK_SERVICE: &str =
    "app.orune.desktop.provider-credentials.manual-check";
static PROVIDER_CREDENTIAL_KEYRING_LOCK: Mutex<()> = Mutex::new(());

#[cfg(test)]
const OS_NATIVE_STORAGE_KIND: &str = "os-native";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ProviderCredentialProvider {
    OpenAiCompatible,
}

impl ProviderCredentialProvider {
    fn as_str(self) -> &'static str {
        match self {
            Self::OpenAiCompatible => "openai-compatible",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum ProviderCredentialSlot {
    Default,
}

impl ProviderCredentialSlot {
    fn as_str(self) -> &'static str {
        match self {
            Self::Default => "default",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct ProviderCredentialRef {
    provider: ProviderCredentialProvider,
    slot: ProviderCredentialSlot,
}

impl ProviderCredentialRef {
    pub(crate) fn account(self) -> String {
        format!("{}:{}", self.provider.as_str(), self.slot.as_str())
    }
}

pub struct ProviderCredentialSecret(String);

impl fmt::Debug for ProviderCredentialSecret {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("ProviderCredentialSecret(<redacted>)")
    }
}

impl ProviderCredentialSecret {
    pub(crate) fn new(value: String) -> Result<Self, ProviderCredentialError> {
        if value.trim().is_empty() || value.len() > 4096 {
            return Err(ProviderCredentialError::InvalidRequest(
                "credential-secret-invalid",
            ));
        }

        Ok(Self(value))
    }

    fn byte_len(&self) -> usize {
        self.0.len()
    }

    pub(crate) fn as_str(&self) -> &str {
        &self.0
    }

    #[cfg(test)]
    fn expose_for_test(&self) -> &str {
        &self.0
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProviderCredentialSaveRequest {
    provider_kind: String,
    slot: String,
    api_key: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProviderCredentialTargetRequest {
    provider_kind: String,
    slot: String,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ProviderCredentialCommandResult {
    pub provider_kind: &'static str,
    pub slot: &'static str,
    pub service: &'static str,
    pub storage_kind: &'static str,
    pub configured: bool,
    pub status: &'static str,
    pub detail_code: &'static str,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExternalModelCallPreflightRequest {
    provider_kind: String,
    credential_slot: String,
    preview_id: String,
    network_consent_preview_id: Option<String>,
    network_consent_provider_kind: Option<String>,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ExternalModelCallPreflightResult {
    pub provider_kind: &'static str,
    pub credential_provider_kind: &'static str,
    pub credential_slot: &'static str,
    pub network_transfer: bool,
    pub network_call_started: bool,
    pub credential_read: bool,
    pub can_call: bool,
    pub status: &'static str,
    pub detail_code: &'static str,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ProviderCredentialReadGrant {
    pub preview_id: String,
    pub credential_provider_kind: String,
    pub model_provider_kind: String,
    pub network_consent_preview_id: String,
    pub network_consent_provider_kind: String,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ProviderCredentialError {
    InvalidRequest(&'static str),
    SecureStoreUnavailable,
    CredentialAccessFailed,
    CredentialMissing,
}

pub trait ProviderCredentialStore {
    fn storage_kind(&self) -> &'static str;

    fn save_provider_credential(
        &self,
        credential_ref: ProviderCredentialRef,
        secret: ProviderCredentialSecret,
    ) -> Result<(), ProviderCredentialError>;

    fn has_provider_credential(
        &self,
        credential_ref: ProviderCredentialRef,
    ) -> Result<bool, ProviderCredentialError>;

    fn delete_provider_credential(
        &self,
        credential_ref: ProviderCredentialRef,
    ) -> Result<bool, ProviderCredentialError>;

    fn read_provider_credential(
        &self,
        credential_ref: ProviderCredentialRef,
    ) -> Result<ProviderCredentialSecret, ProviderCredentialError>;
}

#[derive(Debug, Clone, Copy)]
pub struct UnavailableProviderCredentialStore;

impl ProviderCredentialStore for UnavailableProviderCredentialStore {
    fn storage_kind(&self) -> &'static str {
        "os-native"
    }

    fn save_provider_credential(
        &self,
        _credential_ref: ProviderCredentialRef,
        secret: ProviderCredentialSecret,
    ) -> Result<(), ProviderCredentialError> {
        let _ = secret.byte_len();
        Err(ProviderCredentialError::SecureStoreUnavailable)
    }

    fn has_provider_credential(
        &self,
        _credential_ref: ProviderCredentialRef,
    ) -> Result<bool, ProviderCredentialError> {
        Err(ProviderCredentialError::SecureStoreUnavailable)
    }

    fn delete_provider_credential(
        &self,
        _credential_ref: ProviderCredentialRef,
    ) -> Result<bool, ProviderCredentialError> {
        Err(ProviderCredentialError::SecureStoreUnavailable)
    }

    fn read_provider_credential(
        &self,
        _credential_ref: ProviderCredentialRef,
    ) -> Result<ProviderCredentialSecret, ProviderCredentialError> {
        Err(ProviderCredentialError::SecureStoreUnavailable)
    }
}

#[derive(Debug, Clone, Copy)]
pub struct OsNativeProviderCredentialStore {
    service: &'static str,
}

impl OsNativeProviderCredentialStore {
    pub(crate) const fn production() -> Self {
        Self {
            service: PROVIDER_CREDENTIAL_SERVICE,
        }
    }

    #[cfg(test)]
    const fn manual_check() -> Self {
        Self {
            service: PROVIDER_CREDENTIAL_MANUAL_CHECK_SERVICE,
        }
    }
}

impl ProviderCredentialStore for OsNativeProviderCredentialStore {
    fn storage_kind(&self) -> &'static str {
        "os-native"
    }

    fn save_provider_credential(
        &self,
        credential_ref: ProviderCredentialRef,
        secret: ProviderCredentialSecret,
    ) -> Result<(), ProviderCredentialError> {
        let _guard = PROVIDER_CREDENTIAL_KEYRING_LOCK
            .lock()
            .map_err(|_| ProviderCredentialError::CredentialAccessFailed)?;
        let entry = keyring_entry(self.service, credential_ref)?;
        entry
            .set_password(secret.as_str())
            .map_err(map_keyring_write_error)
    }

    fn has_provider_credential(
        &self,
        credential_ref: ProviderCredentialRef,
    ) -> Result<bool, ProviderCredentialError> {
        let _guard = PROVIDER_CREDENTIAL_KEYRING_LOCK
            .lock()
            .map_err(|_| ProviderCredentialError::CredentialAccessFailed)?;
        let entry = keyring_entry(self.service, credential_ref)?;

        match entry.get_password() {
            Ok(_) => Ok(true),
            Err(keyring::Error::NoEntry) => Ok(false),
            Err(error) => Err(map_keyring_read_error(error)),
        }
    }

    fn delete_provider_credential(
        &self,
        credential_ref: ProviderCredentialRef,
    ) -> Result<bool, ProviderCredentialError> {
        let _guard = PROVIDER_CREDENTIAL_KEYRING_LOCK
            .lock()
            .map_err(|_| ProviderCredentialError::CredentialAccessFailed)?;
        let entry = keyring_entry(self.service, credential_ref)?;

        match entry.delete_credential() {
            Ok(()) => Ok(true),
            Err(keyring::Error::NoEntry) => Ok(false),
            Err(error) => Err(map_keyring_write_error(error)),
        }
    }

    fn read_provider_credential(
        &self,
        credential_ref: ProviderCredentialRef,
    ) -> Result<ProviderCredentialSecret, ProviderCredentialError> {
        let _guard = PROVIDER_CREDENTIAL_KEYRING_LOCK
            .lock()
            .map_err(|_| ProviderCredentialError::CredentialAccessFailed)?;
        let entry = keyring_entry(self.service, credential_ref)?;

        entry
            .get_password()
            .map(ProviderCredentialSecret)
            .map_err(map_keyring_read_error)
    }
}

#[tauri::command]
pub async fn save_provider_credential(
    request: ProviderCredentialSaveRequest,
) -> ProviderCredentialCommandResult {
    save_provider_credential_with_store(request, &OsNativeProviderCredentialStore::production())
}

#[tauri::command]
pub async fn get_provider_credential_status(
    request: ProviderCredentialTargetRequest,
) -> ProviderCredentialCommandResult {
    get_provider_credential_status_with_store(
        request,
        &OsNativeProviderCredentialStore::production(),
    )
}

#[tauri::command]
pub async fn delete_provider_credential(
    request: ProviderCredentialTargetRequest,
) -> ProviderCredentialCommandResult {
    delete_provider_credential_with_store(request, &OsNativeProviderCredentialStore::production())
}

#[tauri::command]
pub async fn prepare_external_model_call(
    request: ExternalModelCallPreflightRequest,
) -> ExternalModelCallPreflightResult {
    prepare_external_model_call_with_store(request, &OsNativeProviderCredentialStore::production())
}

pub fn save_provider_credential_with_store<S: ProviderCredentialStore>(
    request: ProviderCredentialSaveRequest,
    store: &S,
) -> ProviderCredentialCommandResult {
    let Ok(credential_ref) = parse_provider_credential_ref(&request.provider_kind, &request.slot)
    else {
        return result_invalid("provider-credential-target-invalid");
    };
    let Ok(secret) = ProviderCredentialSecret::new(request.api_key) else {
        return result_invalid("credential-secret-invalid");
    };

    match store.save_provider_credential(credential_ref, secret) {
        Ok(()) => result_configured(store.storage_kind(), credential_ref),
        Err(error) => result_from_error(store.storage_kind(), credential_ref, error),
    }
}

pub fn get_provider_credential_status_with_store<S: ProviderCredentialStore>(
    request: ProviderCredentialTargetRequest,
    store: &S,
) -> ProviderCredentialCommandResult {
    let Ok(credential_ref) = parse_provider_credential_ref(&request.provider_kind, &request.slot)
    else {
        return result_invalid("provider-credential-target-invalid");
    };

    status_for_store(store, credential_ref)
}

pub fn delete_provider_credential_with_store<S: ProviderCredentialStore>(
    request: ProviderCredentialTargetRequest,
    store: &S,
) -> ProviderCredentialCommandResult {
    let Ok(credential_ref) = parse_provider_credential_ref(&request.provider_kind, &request.slot)
    else {
        return result_invalid("provider-credential-target-invalid");
    };

    match store.delete_provider_credential(credential_ref) {
        Ok(true) => {
            result_not_configured(store.storage_kind(), credential_ref, "credential-deleted")
        }
        Ok(false) => result_not_configured(
            store.storage_kind(),
            credential_ref,
            "credential-not-configured",
        ),
        Err(error) => result_from_error(store.storage_kind(), credential_ref, error),
    }
}

pub fn read_provider_credential_for_model_call<S: ProviderCredentialStore>(
    credential_ref: ProviderCredentialRef,
    grant: ProviderCredentialReadGrant,
    store: &S,
) -> Result<ProviderCredentialSecret, ProviderCredentialError> {
    validate_read_grant(credential_ref, grant)?;
    store.read_provider_credential(credential_ref)
}

pub fn prepare_external_model_call_with_store<S: ProviderCredentialStore>(
    request: ExternalModelCallPreflightRequest,
    store: &S,
) -> ExternalModelCallPreflightResult {
    let Ok((provider_kind, credential_provider_kind)) =
        map_model_provider_to_credential_provider(&request.provider_kind)
    else {
        return result_external_model_preflight_invalid("model-provider-unsupported");
    };
    let Ok(credential_ref) =
        parse_provider_credential_ref(credential_provider_kind, &request.credential_slot)
    else {
        return result_external_model_preflight_invalid("provider-credential-target-invalid");
    };

    let Some(network_consent_preview_id) = request.network_consent_preview_id else {
        return result_external_model_preflight(
            provider_kind,
            credential_provider_kind,
            credential_ref,
            false,
            false,
            "consent-required",
            "network-consent-required",
        );
    };
    let Some(network_consent_provider_kind) = request.network_consent_provider_kind else {
        return result_external_model_preflight(
            provider_kind,
            credential_provider_kind,
            credential_ref,
            false,
            false,
            "consent-required",
            "network-consent-required",
        );
    };

    let has_matching_consent = network_consent_preview_id == request.preview_id
        && network_consent_provider_kind == request.provider_kind;

    if !has_matching_consent {
        return result_external_model_preflight(
            provider_kind,
            credential_provider_kind,
            credential_ref,
            false,
            false,
            "consent-required",
            "network-consent-mismatch",
        );
    }

    let grant = ProviderCredentialReadGrant {
        preview_id: request.preview_id,
        credential_provider_kind: credential_provider_kind.into(),
        model_provider_kind: provider_kind.into(),
        network_consent_preview_id,
        network_consent_provider_kind: provider_kind.into(),
    };

    match read_provider_credential_for_model_call(credential_ref, grant, store) {
        Ok(secret) => {
            drop(secret);
            result_external_model_preflight(
                provider_kind,
                credential_provider_kind,
                credential_ref,
                true,
                true,
                "ready",
                "model-call-ready",
            )
        }
        Err(error) => result_external_model_preflight_from_credential_error(
            provider_kind,
            credential_provider_kind,
            credential_ref,
            error,
        ),
    }
}

fn validate_read_grant(
    credential_ref: ProviderCredentialRef,
    grant: ProviderCredentialReadGrant,
) -> Result<(), ProviderCredentialError> {
    let Ok((_, expected_credential_provider_kind)) =
        map_model_provider_to_credential_provider(&grant.model_provider_kind)
    else {
        return Err(ProviderCredentialError::InvalidRequest(
            "model-provider-unsupported",
        ));
    };

    if grant.preview_id == grant.network_consent_preview_id
        && credential_ref.provider.as_str() == grant.credential_provider_kind
        && credential_ref.provider.as_str() == expected_credential_provider_kind
        && grant.model_provider_kind == grant.network_consent_provider_kind
    {
        return Ok(());
    }

    Err(ProviderCredentialError::InvalidRequest(
        "network-consent-mismatch",
    ))
}

fn map_model_provider_to_credential_provider(
    provider_kind: &str,
) -> Result<(&'static str, &'static str), ProviderCredentialError> {
    match provider_kind {
        "openai-compatible-planned" => Ok(("openai-compatible-planned", "openai-compatible")),
        _ => Err(ProviderCredentialError::InvalidRequest(
            "model-provider-unsupported",
        )),
    }
}

fn result_external_model_preflight(
    provider_kind: &'static str,
    credential_provider_kind: &'static str,
    credential_ref: ProviderCredentialRef,
    credential_read: bool,
    can_call: bool,
    status: &'static str,
    detail_code: &'static str,
) -> ExternalModelCallPreflightResult {
    ExternalModelCallPreflightResult {
        provider_kind,
        credential_provider_kind,
        credential_slot: credential_ref.slot.as_str(),
        network_transfer: true,
        network_call_started: false,
        credential_read,
        can_call,
        status,
        detail_code,
    }
}

fn result_external_model_preflight_invalid(
    detail_code: &'static str,
) -> ExternalModelCallPreflightResult {
    ExternalModelCallPreflightResult {
        provider_kind: "unsupported",
        credential_provider_kind: "unsupported",
        credential_slot: "unsupported",
        network_transfer: false,
        network_call_started: false,
        credential_read: false,
        can_call: false,
        status: "invalid",
        detail_code,
    }
}

fn result_external_model_preflight_from_credential_error(
    provider_kind: &'static str,
    credential_provider_kind: &'static str,
    credential_ref: ProviderCredentialRef,
    error: ProviderCredentialError,
) -> ExternalModelCallPreflightResult {
    match error {
        ProviderCredentialError::CredentialMissing => result_external_model_preflight(
            provider_kind,
            credential_provider_kind,
            credential_ref,
            true,
            false,
            "credential-missing",
            "credential-not-configured",
        ),
        ProviderCredentialError::SecureStoreUnavailable => result_external_model_preflight(
            provider_kind,
            credential_provider_kind,
            credential_ref,
            true,
            false,
            "credential-unavailable",
            "secure-store-unavailable",
        ),
        ProviderCredentialError::CredentialAccessFailed => result_external_model_preflight(
            provider_kind,
            credential_provider_kind,
            credential_ref,
            true,
            false,
            "credential-access-failed",
            "credential-access-failed",
        ),
        ProviderCredentialError::InvalidRequest(detail_code) => {
            result_external_model_preflight_invalid(detail_code)
        }
    }
}

fn status_for_store<S: ProviderCredentialStore>(
    store: &S,
    credential_ref: ProviderCredentialRef,
) -> ProviderCredentialCommandResult {
    match store.has_provider_credential(credential_ref) {
        Ok(true) => result_configured(store.storage_kind(), credential_ref),
        Ok(false) => result_not_configured(
            store.storage_kind(),
            credential_ref,
            "credential-not-configured",
        ),
        Err(error) => result_from_error(store.storage_kind(), credential_ref, error),
    }
}

pub fn parse_provider_credential_ref(
    provider_kind: &str,
    slot: &str,
) -> Result<ProviderCredentialRef, ProviderCredentialError> {
    let provider = match provider_kind {
        "openai-compatible" => ProviderCredentialProvider::OpenAiCompatible,
        _ => {
            return Err(ProviderCredentialError::InvalidRequest(
                "provider-credential-provider-unsupported",
            ))
        }
    };
    let slot = match slot {
        "default" => ProviderCredentialSlot::Default,
        _ => {
            return Err(ProviderCredentialError::InvalidRequest(
                "provider-credential-slot-unsupported",
            ))
        }
    };

    Ok(ProviderCredentialRef { provider, slot })
}

fn result_configured(
    storage_kind: &'static str,
    credential_ref: ProviderCredentialRef,
) -> ProviderCredentialCommandResult {
    ProviderCredentialCommandResult {
        provider_kind: credential_ref.provider.as_str(),
        slot: credential_ref.slot.as_str(),
        service: PROVIDER_CREDENTIAL_SERVICE,
        storage_kind,
        configured: true,
        status: "configured",
        detail_code: "credential-configured",
    }
}

fn result_not_configured(
    storage_kind: &'static str,
    credential_ref: ProviderCredentialRef,
    detail_code: &'static str,
) -> ProviderCredentialCommandResult {
    ProviderCredentialCommandResult {
        provider_kind: credential_ref.provider.as_str(),
        slot: credential_ref.slot.as_str(),
        service: PROVIDER_CREDENTIAL_SERVICE,
        storage_kind,
        configured: false,
        status: "not-configured",
        detail_code,
    }
}

fn result_unavailable(
    storage_kind: &'static str,
    credential_ref: ProviderCredentialRef,
) -> ProviderCredentialCommandResult {
    ProviderCredentialCommandResult {
        provider_kind: credential_ref.provider.as_str(),
        slot: credential_ref.slot.as_str(),
        service: PROVIDER_CREDENTIAL_SERVICE,
        storage_kind,
        configured: false,
        status: "unavailable",
        detail_code: "secure-store-unavailable",
    }
}

fn result_access_failed(
    storage_kind: &'static str,
    credential_ref: ProviderCredentialRef,
) -> ProviderCredentialCommandResult {
    ProviderCredentialCommandResult {
        provider_kind: credential_ref.provider.as_str(),
        slot: credential_ref.slot.as_str(),
        service: PROVIDER_CREDENTIAL_SERVICE,
        storage_kind,
        configured: false,
        status: "access-failed",
        detail_code: "credential-access-failed",
    }
}

fn result_invalid(detail_code: &'static str) -> ProviderCredentialCommandResult {
    ProviderCredentialCommandResult {
        provider_kind: "unsupported",
        slot: "unsupported",
        service: PROVIDER_CREDENTIAL_SERVICE,
        storage_kind: "none",
        configured: false,
        status: "invalid",
        detail_code,
    }
}

fn result_from_error(
    storage_kind: &'static str,
    credential_ref: ProviderCredentialRef,
    error: ProviderCredentialError,
) -> ProviderCredentialCommandResult {
    match error {
        ProviderCredentialError::SecureStoreUnavailable => {
            result_unavailable(storage_kind, credential_ref)
        }
        ProviderCredentialError::CredentialAccessFailed => {
            result_access_failed(storage_kind, credential_ref)
        }
        ProviderCredentialError::CredentialMissing => {
            result_not_configured(storage_kind, credential_ref, "credential-not-configured")
        }
        ProviderCredentialError::InvalidRequest(detail_code) => result_invalid(detail_code),
    }
}

fn keyring_entry(
    service: &'static str,
    credential_ref: ProviderCredentialRef,
) -> Result<keyring::Entry, ProviderCredentialError> {
    keyring::Entry::new(service, &credential_ref.account()).map_err(map_keyring_entry_error)
}

fn map_keyring_entry_error(error: keyring::Error) -> ProviderCredentialError {
    match error {
        keyring::Error::NoDefaultStore | keyring::Error::NotSupportedByStore(_) => {
            ProviderCredentialError::SecureStoreUnavailable
        }
        keyring::Error::NoEntry => ProviderCredentialError::CredentialMissing,
        _ => ProviderCredentialError::CredentialAccessFailed,
    }
}

fn map_keyring_read_error(error: keyring::Error) -> ProviderCredentialError {
    match error {
        keyring::Error::NoEntry => ProviderCredentialError::CredentialMissing,
        keyring::Error::NoDefaultStore | keyring::Error::NotSupportedByStore(_) => {
            ProviderCredentialError::SecureStoreUnavailable
        }
        _ => ProviderCredentialError::CredentialAccessFailed,
    }
}

fn map_keyring_write_error(error: keyring::Error) -> ProviderCredentialError {
    match error {
        keyring::Error::NoEntry => ProviderCredentialError::CredentialMissing,
        keyring::Error::NoDefaultStore | keyring::Error::NotSupportedByStore(_) => {
            ProviderCredentialError::SecureStoreUnavailable
        }
        _ => ProviderCredentialError::CredentialAccessFailed,
    }
}

#[cfg(test)]
#[derive(Default)]
struct FakeProviderCredentialStore {
    secrets: Mutex<HashMap<String, String>>,
    read_count: AtomicUsize,
}

#[cfg(test)]
impl FakeProviderCredentialStore {
    fn read_count(&self) -> usize {
        self.read_count.load(Ordering::SeqCst)
    }
}

#[cfg(test)]
impl ProviderCredentialStore for FakeProviderCredentialStore {
    fn storage_kind(&self) -> &'static str {
        OS_NATIVE_STORAGE_KIND
    }

    fn save_provider_credential(
        &self,
        credential_ref: ProviderCredentialRef,
        secret: ProviderCredentialSecret,
    ) -> Result<(), ProviderCredentialError> {
        self.secrets
            .lock()
            .map_err(|_| ProviderCredentialError::SecureStoreUnavailable)?
            .insert(credential_ref.account(), secret.0);

        Ok(())
    }

    fn has_provider_credential(
        &self,
        credential_ref: ProviderCredentialRef,
    ) -> Result<bool, ProviderCredentialError> {
        Ok(self
            .secrets
            .lock()
            .map_err(|_| ProviderCredentialError::SecureStoreUnavailable)?
            .contains_key(&credential_ref.account()))
    }

    fn delete_provider_credential(
        &self,
        credential_ref: ProviderCredentialRef,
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
        credential_ref: ProviderCredentialRef,
    ) -> Result<ProviderCredentialSecret, ProviderCredentialError> {
        self.read_count.fetch_add(1, Ordering::SeqCst);
        self.secrets
            .lock()
            .map_err(|_| ProviderCredentialError::SecureStoreUnavailable)?
            .get(&credential_ref.account())
            .cloned()
            .map(ProviderCredentialSecret)
            .ok_or(ProviderCredentialError::CredentialMissing)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const SECRET: &str = "sk-test-private-provider-secret";

    fn save_request(secret: &str) -> ProviderCredentialSaveRequest {
        ProviderCredentialSaveRequest {
            provider_kind: "openai-compatible".into(),
            slot: "default".into(),
            api_key: secret.into(),
        }
    }

    fn target_request(provider_kind: &str) -> ProviderCredentialTargetRequest {
        ProviderCredentialTargetRequest {
            provider_kind: provider_kind.into(),
            slot: "default".into(),
        }
    }

    #[test]
    fn fake_store_save_status_delete_returns_metadata_only() {
        let store = FakeProviderCredentialStore::default();

        let saved = save_provider_credential_with_store(save_request(SECRET), &store);
        let status =
            get_provider_credential_status_with_store(target_request("openai-compatible"), &store);
        let deleted =
            delete_provider_credential_with_store(target_request("openai-compatible"), &store);
        let missing =
            get_provider_credential_status_with_store(target_request("openai-compatible"), &store);

        assert_eq!(saved.status, "configured");
        assert_eq!(status.status, "configured");
        assert_eq!(deleted.detail_code, "credential-deleted");
        assert_eq!(missing.status, "not-configured");

        let serialized = serde_json::to_string(&(saved, status, deleted, missing))
            .expect("credential results serialize");
        assert!(!serialized.contains(SECRET));
        assert!(!serialized.contains("apiKey"));
        assert!(!serialized.contains("api_key"));
        assert!(!serialized.contains("secret"));
    }

    #[test]
    fn unavailable_store_reports_unavailable_without_plaintext_fallback() {
        let store = UnavailableProviderCredentialStore;

        let saved = save_provider_credential_with_store(save_request(SECRET), &store);
        let status =
            get_provider_credential_status_with_store(target_request("openai-compatible"), &store);
        let deleted =
            delete_provider_credential_with_store(target_request("openai-compatible"), &store);

        assert_eq!(saved.status, "unavailable");
        assert_eq!(status.status, "unavailable");
        assert_eq!(deleted.status, "unavailable");
        assert_eq!(saved.detail_code, "secure-store-unavailable");
        assert!(!saved.configured);
        assert!(!status.configured);

        let serialized =
            serde_json::to_string(&(saved, status, deleted)).expect("credential results serialize");
        assert!(!serialized.contains(SECRET));
        assert!(!serialized.contains("plaintext"));
        assert!(!serialized.contains("fallback"));
    }

    #[test]
    fn keyring_error_mapping_keeps_platform_details_out_of_command_results() {
        let credential_ref =
            parse_provider_credential_ref("openai-compatible", "default").expect("credential ref");
        let missing = result_from_error(
            OS_NATIVE_STORAGE_KIND,
            credential_ref,
            map_keyring_read_error(keyring::Error::NoEntry),
        );
        let unavailable = result_from_error(
            OS_NATIVE_STORAGE_KIND,
            credential_ref,
            map_keyring_entry_error(keyring::Error::NoDefaultStore),
        );
        let access_failed = result_from_error(
            OS_NATIVE_STORAGE_KIND,
            credential_ref,
            map_keyring_read_error(keyring::Error::NoStorageAccess(Box::new(
                std::io::Error::new(std::io::ErrorKind::PermissionDenied, "dbus locked"),
            ))),
        );

        assert_eq!(missing.status, "not-configured");
        assert_eq!(missing.detail_code, "credential-not-configured");
        assert_eq!(unavailable.status, "unavailable");
        assert_eq!(unavailable.detail_code, "secure-store-unavailable");
        assert_eq!(access_failed.status, "access-failed");
        assert_eq!(access_failed.detail_code, "credential-access-failed");

        let serialized = serde_json::to_string(&(missing, unavailable, access_failed))
            .expect("credential results serialize");
        assert!(!serialized.contains("dbus locked"));
        assert!(!serialized.contains("PermissionDenied"));
        assert!(!serialized.contains(SECRET));
    }

    #[test]
    fn invalid_requests_do_not_echo_user_input() {
        let store = FakeProviderCredentialStore::default();
        let result = get_provider_credential_status_with_store(
            ProviderCredentialTargetRequest {
                provider_kind: "sk-test-provider-looking-input".into(),
                slot: "private-slot-name".into(),
            },
            &store,
        );

        assert_eq!(result.status, "invalid");
        assert_eq!(result.detail_code, "provider-credential-target-invalid");

        let serialized = serde_json::to_string(&result).expect("credential result serializes");
        assert!(!serialized.contains("sk-test-provider-looking-input"));
        assert!(!serialized.contains("private-slot-name"));
    }

    #[test]
    fn credential_read_requires_matching_network_consent_before_store_access() {
        let store = FakeProviderCredentialStore::default();
        let credential_ref =
            parse_provider_credential_ref("openai-compatible", "default").expect("credential ref");

        save_provider_credential_with_store(save_request(SECRET), &store);

        let error = read_provider_credential_for_model_call(
            credential_ref,
            ProviderCredentialReadGrant {
                preview_id: "preview-1".into(),
                credential_provider_kind: "openai-compatible".into(),
                model_provider_kind: "openai-compatible-planned".into(),
                network_consent_preview_id: "preview-2".into(),
                network_consent_provider_kind: "openai-compatible-planned".into(),
            },
            &store,
        )
        .expect_err("mismatched consent should fail");

        assert_eq!(
            error,
            ProviderCredentialError::InvalidRequest("network-consent-mismatch")
        );
        assert_eq!(store.read_count(), 0);
    }

    #[test]
    fn external_model_preflight_requires_consent_before_credential_read() {
        let store = FakeProviderCredentialStore::default();

        save_provider_credential_with_store(save_request(SECRET), &store);

        let result = prepare_external_model_call_with_store(
            ExternalModelCallPreflightRequest {
                provider_kind: "openai-compatible-planned".into(),
                credential_slot: "default".into(),
                preview_id: "preview-1".into(),
                network_consent_preview_id: None,
                network_consent_provider_kind: None,
            },
            &store,
        );

        assert_eq!(result.status, "consent-required");
        assert_eq!(result.detail_code, "network-consent-required");
        assert!(!result.can_call);
        assert!(!result.credential_read);
        assert!(!result.network_call_started);
        assert_eq!(store.read_count(), 0);
    }

    #[test]
    fn external_model_preflight_rejects_mismatched_consent_before_credential_read() {
        let store = FakeProviderCredentialStore::default();

        save_provider_credential_with_store(save_request(SECRET), &store);

        let result = prepare_external_model_call_with_store(
            ExternalModelCallPreflightRequest {
                provider_kind: "openai-compatible-planned".into(),
                credential_slot: "default".into(),
                preview_id: "preview-1".into(),
                network_consent_preview_id: Some("preview-2".into()),
                network_consent_provider_kind: Some("openai-compatible-planned".into()),
            },
            &store,
        );

        assert_eq!(result.status, "consent-required");
        assert_eq!(result.detail_code, "network-consent-mismatch");
        assert!(!result.can_call);
        assert!(!result.credential_read);
        assert!(!result.network_call_started);
        assert_eq!(store.read_count(), 0);
    }

    #[test]
    fn external_model_preflight_reads_credential_only_after_matching_consent() {
        let store = FakeProviderCredentialStore::default();

        save_provider_credential_with_store(save_request(SECRET), &store);

        let result = prepare_external_model_call_with_store(
            ExternalModelCallPreflightRequest {
                provider_kind: "openai-compatible-planned".into(),
                credential_slot: "default".into(),
                preview_id: "preview-1".into(),
                network_consent_preview_id: Some("preview-1".into()),
                network_consent_provider_kind: Some("openai-compatible-planned".into()),
            },
            &store,
        );

        assert_eq!(result.provider_kind, "openai-compatible-planned");
        assert_eq!(result.credential_provider_kind, "openai-compatible");
        assert_eq!(result.credential_slot, "default");
        assert_eq!(result.status, "ready");
        assert_eq!(result.detail_code, "model-call-ready");
        assert!(result.network_transfer);
        assert!(!result.network_call_started);
        assert!(result.credential_read);
        assert!(result.can_call);
        assert_eq!(store.read_count(), 1);

        let serialized = serde_json::to_string(&result).expect("preflight result serializes");
        assert!(!serialized.contains(SECRET));
        assert!(!serialized.contains("apiKey"));
        assert!(!serialized.contains("secret"));
    }

    #[test]
    fn external_model_preflight_maps_missing_credential_without_raw_detail() {
        let store = FakeProviderCredentialStore::default();

        let result = prepare_external_model_call_with_store(
            ExternalModelCallPreflightRequest {
                provider_kind: "openai-compatible-planned".into(),
                credential_slot: "default".into(),
                preview_id: "preview-1".into(),
                network_consent_preview_id: Some("preview-1".into()),
                network_consent_provider_kind: Some("openai-compatible-planned".into()),
            },
            &store,
        );

        assert_eq!(result.status, "credential-missing");
        assert_eq!(result.detail_code, "credential-not-configured");
        assert!(result.credential_read);
        assert!(!result.can_call);
        assert!(!result.network_call_started);
        assert_eq!(store.read_count(), 1);
    }

    #[test]
    fn external_model_preflight_maps_unavailable_store_without_plaintext_fallback() {
        let store = UnavailableProviderCredentialStore;

        let result = prepare_external_model_call_with_store(
            ExternalModelCallPreflightRequest {
                provider_kind: "openai-compatible-planned".into(),
                credential_slot: "default".into(),
                preview_id: "preview-1".into(),
                network_consent_preview_id: Some("preview-1".into()),
                network_consent_provider_kind: Some("openai-compatible-planned".into()),
            },
            &store,
        );

        assert_eq!(result.status, "credential-unavailable");
        assert_eq!(result.detail_code, "secure-store-unavailable");
        assert!(result.credential_read);
        assert!(!result.can_call);
        assert!(!result.network_call_started);

        let serialized = serde_json::to_string(&result).expect("preflight result serializes");
        assert!(!serialized.contains(SECRET));
        assert!(!serialized.contains("plaintext"));
        assert!(!serialized.contains("fallback"));
    }

    #[test]
    fn credential_read_succeeds_after_matching_network_consent() {
        let store = FakeProviderCredentialStore::default();
        let credential_ref =
            parse_provider_credential_ref("openai-compatible", "default").expect("credential ref");

        save_provider_credential_with_store(save_request(SECRET), &store);

        let secret = read_provider_credential_for_model_call(
            credential_ref,
            ProviderCredentialReadGrant {
                preview_id: "preview-1".into(),
                credential_provider_kind: "openai-compatible".into(),
                model_provider_kind: "openai-compatible-planned".into(),
                network_consent_preview_id: "preview-1".into(),
                network_consent_provider_kind: "openai-compatible-planned".into(),
            },
            &store,
        )
        .expect("matching consent should read");

        assert_eq!(secret.expose_for_test(), SECRET);
        assert_eq!(store.read_count(), 1);
    }

    #[test]
    fn raw_secret_is_redacted_in_debug_output() {
        let secret = ProviderCredentialSecret::new(SECRET.into()).expect("secret");
        let debug = format!("{secret:?}");

        assert!(debug.contains("<redacted>"));
        assert!(!debug.contains(SECRET));
    }

    #[test]
    #[ignore = "manual OS credential store smoke test; writes and deletes a test-only Keychain/Credential Manager/Secret Service entry"]
    fn manual_os_native_store_roundtrip_uses_test_only_service() {
        let store = OsNativeProviderCredentialStore::manual_check();
        let credential_ref =
            parse_provider_credential_ref("openai-compatible", "default").expect("credential ref");
        let secret = format!("orune-manual-secret-{}", std::process::id());

        let _ = store.delete_provider_credential(credential_ref);

        store
            .save_provider_credential(
                credential_ref,
                ProviderCredentialSecret::new(secret.clone()).expect("secret"),
            )
            .expect("manual store should save a test credential");

        assert!(store
            .has_provider_credential(credential_ref)
            .expect("manual store should report saved credential"),);

        let saved_secret = store
            .read_provider_credential(credential_ref)
            .expect("manual store should read saved credential");
        assert_eq!(saved_secret.expose_for_test(), secret);

        assert!(store
            .delete_provider_credential(credential_ref)
            .expect("manual store should delete saved credential"),);
        assert!(!store
            .has_provider_credential(credential_ref)
            .expect("manual store should report deleted credential"),);
    }
}
