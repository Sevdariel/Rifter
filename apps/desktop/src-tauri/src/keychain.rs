const SERVICE: &str = "io.rifter.desktop";
const ACCOUNT: &str = "rifter-api-token";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum KeychainError {
    Unavailable,
}

fn entry() -> Result<keyring::Entry, KeychainError> {
    keyring::Entry::new(SERVICE, ACCOUNT).map_err(|_| KeychainError::Unavailable)
}

pub(crate) fn store_token(token: &str) -> Result<(), KeychainError> {
    entry()?
        .set_password(token)
        .map_err(|_| KeychainError::Unavailable)
}

pub(crate) fn read_token() -> Result<Option<String>, KeychainError> {
    match entry()?.get_password() {
        Ok(token) => Ok(Some(token)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(_) => Err(KeychainError::Unavailable),
    }
}

pub(crate) fn delete_token() -> Result<(), KeychainError> {
    match entry()?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(_) => Err(KeychainError::Unavailable),
    }
}
