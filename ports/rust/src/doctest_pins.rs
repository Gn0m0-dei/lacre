/// The core and the entry points that take the random bytes and the clock are
/// not exported.
///
/// ```
/// use lacre::Lacre;
/// ```
///
/// ```compile_fail,E0603
/// use lacre::token::seal_with;
/// ```
///
/// ```compile_fail,E0603
/// use lacre::crypto::MainKey;
/// ```
///
/// ```compile_fail,E0432
/// use lacre::seal_with;
/// ```
///
/// ```compile_fail,E0432
/// use lacre::open_with;
/// ```
struct TheCoreIsNotExported;

/// A `Lacre` gives neither its key nor its passphrase back.
///
/// ```compile_fail,E0616
/// fn key_of(lacre: &lacre::Lacre) {
///     let _ = &lacre.main_key;
/// }
/// ```
struct LacreHasNoKeyAccessor;

/// A `Lacre` cannot be copied, compared or made without a passphrase.
///
/// ```compile_fail,E0277
/// fn is_clone<T: Clone>() {}
/// is_clone::<lacre::Lacre>();
/// ```
///
/// ```compile_fail,E0277
/// fn is_partial_eq<T: PartialEq>() {}
/// is_partial_eq::<lacre::Lacre>();
/// ```
///
/// ```compile_fail,E0277
/// fn has_default<T: Default>() {}
/// has_default::<lacre::Lacre>();
/// ```
struct LacreIsMadeOnce;

/// The errors are `#[non_exhaustive]`: a match outside the crate needs a
/// wildcard arm.
///
/// ```
/// use lacre::{Error, TokenError};
/// fn status(error: &Error) -> u16 {
///     match error {
///         Error::Token(TokenError::Expired { .. }) => 410,
///         Error::Token(_) => 404,
///         _ => 500,
///     }
/// }
/// assert_eq!(status(&Error::Token(TokenError::Version)), 404);
/// ```
///
/// ```compile_fail,E0004
/// use lacre::Error;
/// fn status(error: &Error) -> u16 {
///     match error {
///         Error::Token(_) | Error::Argument(_) | Error::Platform(_) => 500,
///     }
/// }
/// ```
///
/// ```compile_fail,E0004
/// use lacre::TokenError;
/// fn status(error: &TokenError) -> u16 {
///     match error {
///         TokenError::Invalid | TokenError::Expired { .. } | TokenError::Version => 404,
///     }
/// }
/// ```
///
/// ```compile_fail,E0004
/// use lacre::ArgumentError;
/// fn is_about_the_value(error: &ArgumentError) -> bool {
///     match error {
///         ArgumentError::Passphrase | ArgumentError::Purpose | ArgumentError::ExpiresIn => false,
///         ArgumentError::IntegerOutOfRange { .. }
///         | ArgumentError::NotFinite { .. }
///         | ArgumentError::TooDeep { .. } => true,
///     }
/// }
/// ```
struct ErrorsAreNonExhaustive;

/// `Opened` is `#[non_exhaustive]`: only lacre builds one, and a pattern needs
/// `..`.
///
/// ```
/// fn value_of(opened: lacre::Opened) -> lacre::Value {
///     let lacre::Opened { value, .. } = opened;
///     value
/// }
/// ```
///
/// ```compile_fail,E0638
/// fn value_of(opened: lacre::Opened) -> lacre::Value {
///     let lacre::Opened { value, expires_at: _ } = opened;
///     value
/// }
/// ```
struct OpenedIsNonExhaustive;

/// A value can be matched whole, without a wildcard arm, and its parts moved
/// out of it.
///
/// ```
/// use lacre::Value;
/// fn text_of(value: Value) -> String {
///     match value {
///         Value::Text(text) => text,
///         Value::List(list) => list.into_iter().map(text_of).collect(),
///         Value::Object(object) => object.into_iter().map(|(_, value)| text_of(value)).collect(),
///         Value::Null | Value::Bool(_) | Value::Integer(_) | Value::Float(_) => String::new(),
///     }
/// }
/// assert_eq!(text_of(Value::from(["a", "b"])), "ab");
/// ```
struct ValuesAreExhaustive;
