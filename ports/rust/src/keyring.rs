use std::collections::BTreeMap;
use std::convert::Infallible;
use std::fmt;

use crate::config::LACRE;
use crate::error::{ArgumentError, TokenError};

/// A 32-byte master key. lacre never uses it directly: every token uses the
/// HKDF subkey for its mode and purpose.
///
/// It has no `Clone`, no equality and no serialization, and its `Debug`
/// prints `MasterKey { .. }`, never a byte. Its bytes are not wiped when it
/// is dropped.
pub struct MasterKey([u8; LACRE.crypto.master_key_length]);

impl MasterKey {
    pub(crate) fn as_bytes(&self) -> &[u8; LACRE.crypto.master_key_length] {
        &self.0
    }
}

impl From<[u8; LACRE.crypto.master_key_length]> for MasterKey {
    fn from(bytes: [u8; LACRE.crypto.master_key_length]) -> Self {
        Self(bytes)
    }
}

impl TryFrom<&[u8]> for MasterKey {
    type Error = ArgumentError;

    /// Copies the bytes into a new master key.
    ///
    /// # Errors
    ///
    /// Returns [`ArgumentError::MasterKeyLength`] when the bytes are not
    /// exactly 32.
    fn try_from(bytes: &[u8]) -> Result<Self, ArgumentError> {
        <[u8; LACRE.crypto.master_key_length]>::try_from(bytes)
            .map(Self)
            .map_err(|_| ArgumentError::MasterKeyLength)
    }
}

impl fmt::Debug for MasterKey {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.debug_struct("MasterKey").finish_non_exhaustive()
    }
}

/// A synchronous keyring: the active key id and a resolver from a key id to
/// its master key (SPEC section 4).
///
/// Encode always uses the active key id and writes it in the token; decode
/// resolves the key id the token carries. lacre calls the resolver on every
/// encode that passes its argument checks, its codec and its padding, and on
/// every decode that reaches the key, and never caches master keys.
///
/// On decode, the resolver receives the key id the token carries before the
/// token is authenticated, so a forged token can name any key id from 0 to
/// 255. A resolver therefore returns `Ok(None)` for an id it does not hold,
/// and `Err` only for a real fault, such as a key store it cannot reach. A
/// resolver that fails for an unknown id turns forged tokens into errors that
/// are not token errors, and one that answers a failed lookup with `Ok(None)`
/// turns a fault into [`TokenError::UnknownKey`].
pub trait Resolve {
    /// The resolver's own failure. It reaches the caller unchanged, as
    /// [`Error::Resolver`](crate::Error::Resolver).
    type Error: std::error::Error + Send + Sync + 'static;

    /// The key id, from 0 to 255, that encode uses and writes in the token.
    fn active_key_id(&self) -> u8;

    /// Returns the master key for a key id, or `None` for an unknown or
    /// revoked key, which lacre reports as [`TokenError::UnknownKey`].
    ///
    /// # Errors
    ///
    /// Returns the resolver's own failure for a real fault, never for an id
    /// it does not hold.
    fn resolve(&self, key_id: u8) -> Result<Option<MasterKey>, Self::Error>;
}

/// An asynchronous keyring, for a key store that performs I/O: the active key
/// id and a resolver from a key id to its master key (SPEC section 4).
///
/// Encode always uses the active key id and writes it in the token; decode
/// resolves the key id the token carries. lacre calls the resolver on every
/// encode that passes its argument checks, its codec and its padding, and on
/// every decode that reaches the key, and never caches master keys.
///
/// On decode, the resolver receives the key id the token carries before the
/// token is authenticated, so a forged token can name any key id from 0 to
/// 255. A resolver therefore completes with `Ok(None)` for an id it does not
/// hold, and with `Err` only for a real fault, such as a key store it cannot
/// reach or a lookup that was cancelled. A resolver that fails for an unknown
/// id turns forged tokens into errors that are not token errors, and one that
/// answers a failed or cancelled lookup with `Ok(None)` turns a fault into
/// [`TokenError::UnknownKey`].
pub trait AsyncResolve {
    /// The resolver's own failure. It reaches the caller unchanged, as
    /// [`Error::Resolver`](crate::Error::Resolver).
    type Error: std::error::Error + Send + Sync + 'static;

    /// The key id, from 0 to 255, that encode uses and writes in the token.
    fn active_key_id(&self) -> u8;

    /// Completes with the master key for a key id, or `None` for an unknown
    /// or revoked key, which lacre reports as [`TokenError::UnknownKey`]. The
    /// future is `Send`, and an implementation may write `async fn resolve`.
    ///
    /// # Errors
    ///
    /// Completes with the resolver's own failure for a real fault, never for
    /// an id it does not hold.
    fn resolve(
        &self,
        key_id: u8,
    ) -> impl Future<Output = Result<Option<MasterKey>, Self::Error>> + Send;
}

/// The static keyring of SPEC section 4: a snapshot of an active key id and
/// the master keys by key id, serving both [`Resolve`] and [`AsyncResolve`].
///
/// It owns its keys, so later changes to the caller's bytes change nothing,
/// and a key left out of the map is revoked until the keyring is rebuilt. It
/// never prints or exposes its keys: its `Debug` prints only the active key
/// id, and it has no `Clone` and no equality.
pub struct StaticKeyring {
    active_key_id: u8,
    keys: BTreeMap<u8, MasterKey>,
}

impl StaticKeyring {
    /// Builds the keyring from the active key id and the master keys by key
    /// id.
    ///
    /// # Errors
    ///
    /// Returns [`ArgumentError::ActiveKeyMissing`] when the active key id is
    /// not among the keys.
    pub fn new(active_key_id: u8, keys: BTreeMap<u8, MasterKey>) -> Result<Self, ArgumentError> {
        if !keys.contains_key(&active_key_id) {
            return Err(ArgumentError::ActiveKeyMissing);
        }
        Ok(Self {
            active_key_id,
            keys,
        })
    }

    /// The key id that encode uses and writes in the token.
    #[must_use]
    pub fn active_key_id(&self) -> u8 {
        self.active_key_id
    }

    fn lookup(&self, key_id: u8) -> Option<MasterKey> {
        self.keys.get(&key_id).map(|key| MasterKey(key.0))
    }
}

impl Resolve for StaticKeyring {
    type Error = Infallible;

    fn active_key_id(&self) -> u8 {
        self.active_key_id
    }

    fn resolve(&self, key_id: u8) -> Result<Option<MasterKey>, Self::Error> {
        Ok(self.lookup(key_id))
    }
}

impl AsyncResolve for StaticKeyring {
    type Error = Infallible;

    fn active_key_id(&self) -> u8 {
        self.active_key_id
    }

    fn resolve(
        &self,
        key_id: u8,
    ) -> impl Future<Output = Result<Option<MasterKey>, Self::Error>> + Send {
        std::future::ready(Ok(self.lookup(key_id)))
    }
}

impl fmt::Debug for StaticKeyring {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter
            .debug_struct("StaticKeyring")
            .field("active_key_id", &self.active_key_id)
            .finish_non_exhaustive()
    }
}

pub(crate) fn known_key(lookup: Option<MasterKey>) -> Result<MasterKey, TokenError> {
    lookup.ok_or(TokenError::UnknownKey)
}

#[cfg(test)]
mod tests;
