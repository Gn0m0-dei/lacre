/// The core, its vector entry points and its helpers are not exported.
///
/// ```
/// use lacre::{IdSet, IdSetCodec, StaticKeyring, decode, encode};
/// let _ = (encode::<IdSetCodec, StaticKeyring>, decode::<IdSet, StaticKeyring>);
/// ```
///
/// ```compile_fail
/// use lacre::{IdSet, IdSetCodec, StaticKeyring, decode, encode};
/// let _ = (encode::<IdSetCodec, StaticKeyring>, decode::<IdSet, StaticKeyring>);
/// use lacre::crypto;
/// ```
///
/// ```compile_fail
/// use lacre::{IdSet, IdSetCodec, StaticKeyring, decode, encode};
/// let _ = (encode::<IdSetCodec, StaticKeyring>, decode::<IdSet, StaticKeyring>);
/// use lacre::header;
/// ```
///
/// ```compile_fail
/// use lacre::{IdSet, IdSetCodec, StaticKeyring, decode, encode};
/// let _ = (encode::<IdSetCodec, StaticKeyring>, decode::<IdSet, StaticKeyring>);
/// use lacre::envelope;
/// ```
///
/// ```compile_fail
/// use lacre::{IdSet, IdSetCodec, StaticKeyring, decode, encode};
/// let _ = (encode::<IdSetCodec, StaticKeyring>, decode::<IdSet, StaticKeyring>);
/// use lacre::Environment;
/// ```
///
/// ```compile_fail
/// use lacre::{IdSet, IdSetCodec, StaticKeyring, decode, encode};
/// let _ = (encode::<IdSetCodec, StaticKeyring>, decode::<IdSet, StaticKeyring>);
/// use lacre::encode_token;
/// ```
///
/// ```compile_fail
/// use lacre::{IdSet, IdSetCodec, StaticKeyring, decode, encode};
/// let _ = (encode::<IdSetCodec, StaticKeyring>, decode::<IdSet, StaticKeyring>);
/// use lacre::decode_token;
/// ```
///
/// ```compile_fail
/// use lacre::{IdSet, IdSetCodec, StaticKeyring, decode, encode};
/// let _ = (encode::<IdSetCodec, StaticKeyring>, decode::<IdSet, StaticKeyring>);
/// use lacre::encode_token_async;
/// ```
///
/// ```compile_fail
/// use lacre::{IdSet, IdSetCodec, StaticKeyring, decode, encode};
/// let _ = (encode::<IdSetCodec, StaticKeyring>, decode::<IdSet, StaticKeyring>);
/// use lacre::decode_token_async;
/// ```
///
/// ```compile_fail
/// use lacre::{IdSet, IdSetCodec, StaticKeyring, decode, encode};
/// let _ = (encode::<IdSetCodec, StaticKeyring>, decode::<IdSet, StaticKeyring>);
/// use lacre::known_key;
/// ```
///
/// ```compile_fail
/// use lacre::{IdSet, IdSetCodec, StaticKeyring, decode, encode};
/// let _ = (encode::<IdSetCodec, StaticKeyring>, decode::<IdSet, StaticKeyring>);
/// use lacre::pad;
/// ```
///
/// ```compile_fail
/// use lacre::{IdSet, IdSetCodec, StaticKeyring, decode, encode};
/// let _ = (encode::<IdSetCodec, StaticKeyring>, decode::<IdSet, StaticKeyring>);
/// use lacre::unpad;
/// ```
struct TheCoreIsNotExported;

/// `ArgumentError` is `#[non_exhaustive]`: a match outside the crate needs a
/// wildcard arm.
///
/// ```
/// use lacre::ArgumentError;
/// fn named(error: ArgumentError) -> bool {
///     match error {
///         ArgumentError::Purpose
///         | ArgumentError::ExpiresIn
///         | ArgumentError::Pad
///         | ArgumentError::CodecId
///         | ArgumentError::DuplicateCodecIds
///         | ArgumentError::MasterKeyLength
///         | ArgumentError::ActiveKeyMissing
///         | ArgumentError::IdsOutOfRange => true,
///         _ => false,
///     }
/// }
/// assert!(named(ArgumentError::Pad));
/// ```
///
/// ```compile_fail
/// use lacre::ArgumentError;
/// fn named(error: ArgumentError) -> bool {
///     match error {
///         ArgumentError::Purpose
///         | ArgumentError::ExpiresIn
///         | ArgumentError::Pad
///         | ArgumentError::CodecId
///         | ArgumentError::DuplicateCodecIds
///         | ArgumentError::MasterKeyLength
///         | ArgumentError::ActiveKeyMissing
///         | ArgumentError::IdsOutOfRange => true,
///     }
/// }
/// assert!(named(ArgumentError::Pad));
/// ```
struct ArgumentErrorIsNonExhaustive;

/// `IdSetError` is `#[non_exhaustive]`: a match outside the crate needs a
/// wildcard arm.
///
/// ```
/// use lacre::IdSetError;
/// fn named(error: IdSetError) -> bool {
///     match error {
///         IdSetError::InvalidVarint
///         | IdSetError::NonMinimalVarint
///         | IdSetError::TruncatedVarint
///         | IdSetError::IdAboveMax => true,
///         _ => false,
///     }
/// }
/// assert!(named(IdSetError::IdAboveMax));
/// ```
///
/// ```compile_fail
/// use lacre::IdSetError;
/// fn named(error: IdSetError) -> bool {
///     match error {
///         IdSetError::InvalidVarint
///         | IdSetError::NonMinimalVarint
///         | IdSetError::TruncatedVarint
///         | IdSetError::IdAboveMax => true,
///     }
/// }
/// assert!(named(IdSetError::IdAboveMax));
/// ```
struct IdSetErrorIsNonExhaustive;

/// `IdSet`, `Padding` and `MasterKey` are not `Copy`.
///
/// ```
/// fn is_copy<T: Copy>() {}
/// is_copy::<lacre::Mode>();
/// ```
///
/// ```compile_fail
/// fn is_copy<T: Copy>() {}
/// is_copy::<lacre::Mode>();
/// is_copy::<lacre::IdSet>();
/// ```
///
/// ```compile_fail
/// fn is_copy<T: Copy>() {}
/// is_copy::<lacre::Mode>();
/// is_copy::<lacre::Padding>();
/// ```
///
/// ```compile_fail
/// fn is_copy<T: Copy>() {}
/// is_copy::<lacre::Mode>();
/// is_copy::<lacre::MasterKey>();
/// ```
struct NotCopy;

/// `MasterKey` and `StaticKeyring` are not `Clone`.
///
/// ```
/// fn is_clone<T: Clone>() {}
/// is_clone::<lacre::Purpose>();
/// ```
///
/// ```compile_fail
/// fn is_clone<T: Clone>() {}
/// is_clone::<lacre::Purpose>();
/// is_clone::<lacre::MasterKey>();
/// ```
///
/// ```compile_fail
/// fn is_clone<T: Clone>() {}
/// is_clone::<lacre::Purpose>();
/// is_clone::<lacre::StaticKeyring>();
/// ```
struct NotClone;

/// `MasterKey` and `StaticKeyring` have no equality.
///
/// ```
/// fn is_partial_eq<T: PartialEq>() {}
/// is_partial_eq::<lacre::Purpose>();
/// ```
///
/// ```compile_fail
/// fn is_partial_eq<T: PartialEq>() {}
/// is_partial_eq::<lacre::Purpose>();
/// is_partial_eq::<lacre::MasterKey>();
/// ```
///
/// ```compile_fail
/// fn is_partial_eq<T: PartialEq>() {}
/// is_partial_eq::<lacre::Purpose>();
/// is_partial_eq::<lacre::StaticKeyring>();
/// ```
struct NoEquality;

/// `MasterKey` is not `Hash`.
///
/// ```
/// fn is_hash<T: std::hash::Hash>() {}
/// is_hash::<lacre::Purpose>();
/// ```
///
/// ```compile_fail
/// fn is_hash<T: std::hash::Hash>() {}
/// is_hash::<lacre::Purpose>();
/// is_hash::<lacre::MasterKey>();
/// ```
struct NotHash;

/// `Mode`, `Padding`, `Purpose`, `MasterKey` and `StaticKeyring` have no
/// `Default`, so no implied mode, empty bucket list, empty purpose, all-zero
/// key or empty keyring is one call away.
///
/// ```
/// fn has_default<T: Default>() {}
/// has_default::<lacre::IdSet>();
/// ```
///
/// ```compile_fail
/// fn has_default<T: Default>() {}
/// has_default::<lacre::IdSet>();
/// has_default::<lacre::Mode>();
/// ```
///
/// ```compile_fail
/// fn has_default<T: Default>() {}
/// has_default::<lacre::IdSet>();
/// has_default::<lacre::Padding>();
/// ```
///
/// ```compile_fail
/// fn has_default<T: Default>() {}
/// has_default::<lacre::IdSet>();
/// has_default::<lacre::Purpose>();
/// ```
///
/// ```compile_fail
/// fn has_default<T: Default>() {}
/// has_default::<lacre::IdSet>();
/// has_default::<lacre::MasterKey>();
/// ```
///
/// ```compile_fail
/// fn has_default<T: Default>() {}
/// has_default::<lacre::IdSet>();
/// has_default::<lacre::StaticKeyring>();
/// ```
struct NoDefault;

/// `IdSet`, `Purpose` and `Padding` are built only through their checking
/// constructors, and their fields are private.
///
/// ```
/// let ids = lacre::IdSet::new([5, 12, 87]).unwrap();
/// let purpose = lacre::Purpose::new("favorites").unwrap();
/// let padding = lacre::Padding::new([16, 32]).unwrap();
/// let _ = (ids, purpose, padding);
/// ```
///
/// ```compile_fail
/// let ids = lacre::IdSet::new([5, 12, 87]).unwrap();
/// let purpose = lacre::Purpose::new("favorites").unwrap();
/// let padding = lacre::Padding::new([16, 32]).unwrap();
/// let _ = (ids, purpose, padding);
/// let _ = lacre::IdSet(vec![1 << 53]);
/// ```
///
/// ```compile_fail
/// let ids = lacre::IdSet::new([5, 12, 87]).unwrap();
/// let purpose = lacre::Purpose::new("favorites").unwrap();
/// let padding = lacre::Padding::new([16, 32]).unwrap();
/// let _ = (ids, purpose, padding);
/// let _ = lacre::Purpose(Box::from(""));
/// ```
///
/// ```compile_fail
/// let ids = lacre::IdSet::new([5, 12, 87]).unwrap();
/// let purpose = lacre::Purpose::new("favorites").unwrap();
/// let padding = lacre::Padding::new([16, 32]).unwrap();
/// let _ = (ids, purpose, padding);
/// let _ = lacre::Padding(vec![0]);
/// ```
struct ValidatedValuesHavePrivateFields;

/// A `MasterKey` never gives its bytes back.
///
/// ```
/// let key = lacre::MasterKey::from([7; 32]);
/// let _ = format!("{key:?}");
/// ```
///
/// ```compile_fail
/// let key = lacre::MasterKey::from([7; 32]);
/// let _ = format!("{key:?}");
/// let bytes: [u8; 32] = key.0;
/// ```
///
/// ```compile_fail
/// let key = lacre::MasterKey::from([7; 32]);
/// let _ = format!("{key:?}");
/// let bytes = key.as_bytes();
/// ```
struct MasterKeyHasNoByteAccessor;

/// `Mode` has no public wire byte.
///
/// ```
/// let mode = lacre::Mode::Seal;
/// let _ = format!("{mode:?}");
/// ```
///
/// ```compile_fail
/// let mode = lacre::Mode::Seal;
/// let _ = format!("{mode:?}");
/// let byte: u8 = mode.wire_mode();
/// ```
struct ModeHasNoPublicWireByte;
