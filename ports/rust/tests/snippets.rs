use std::collections::BTreeMap;
use std::error::Error;
use std::fmt;
use std::time::{Duration, SystemTime};

type TestResult = Result<(), Box<dyn Error>>;

const MASTER_KEY_1: [u8; 32] = [
    0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25,
    26, 27, 28, 29, 30, 31,
];
const MASTER_KEY_2: [u8; 32] = [
    32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55,
    56, 57, 58, 59, 60, 61, 62, 63,
];
const MASTER_KEY_1_TEXT: &str = "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8";
const FAVORITE_IDS: [u64; 3] = [5, 12, 87];
const SEVEN_DAYS: Duration = Duration::from_secs(7 * 24 * 60 * 60);
const ONE_MINUTE: Duration = Duration::from_secs(60);
const BASE64URL_KEY_LENGTH: usize = 43;
const MASTER_KEY_LENGTH: usize = 32;
const SIGNED_CURSOR_TOKEN_LENGTH: usize = 32;

fn keyring(active: u8) -> Result<lacre::StaticKeyring, lacre::ArgumentError> {
    lacre::StaticKeyring::new(
        active,
        BTreeMap::from([
            (1, lacre::MasterKey::from(MASTER_KEY_1)),
            (2, lacre::MasterKey::from(MASTER_KEY_2)),
        ]),
    )
}

fn favorites_purpose() -> Result<lacre::Purpose, lacre::ArgumentError> {
    lacre::Purpose::new("favorites")
}

fn sealed_favorites<R: lacre::Resolve>(keys: &R) -> Result<String, Box<dyn Error>> {
    let ids = lacre::IdSet::new(FAVORITE_IDS)?;
    Ok(lacre::encode(
        &ids,
        &lacre::ID_SET,
        lacre::Mode::Seal,
        keys,
        &favorites_purpose()?,
        &lacre::EncodeOptions::default(),
    )?)
}

fn open_sealed_favorites(
    keys: &lacre::StaticKeyring,
    token: &str,
) -> Result<lacre::Decoded<lacre::IdSet>, Box<dyn Error>> {
    let favorites = [lacre::AllowedCodec::new("favorites", &lacre::ID_SET)];
    Ok(lacre::decode(
        token,
        &favorites,
        lacre::Mode::Seal,
        keys,
        &favorites_purpose()?,
        &lacre::DecodeOptions::default(),
    )?)
}

fn changed_last_character(token: &str) -> String {
    let replacement = if token.ends_with('A') { 'B' } else { 'A' };
    let mut changed: String = token.chars().take(token.chars().count() - 1).collect();
    changed.push(replacement);
    changed
}

fn parse_legacy_favorites(bytes: &[u8]) -> Result<lacre::IdSet, Box<dyn Error>> {
    let ids = std::str::from_utf8(bytes)?
        .split(',')
        .map(str::parse)
        .collect::<Result<Vec<u64>, _>>()?;
    Ok(lacre::IdSet::new(ids)?)
}

#[derive(Debug)]
enum StoreError {
    NotFound,
    Unreachable,
}

impl fmt::Display for StoreError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(match self {
            Self::NotFound => "key store: no such key",
            Self::Unreachable => "key store: unreachable",
        })
    }
}

impl Error for StoreError {}

struct KeyStore {
    keys: BTreeMap<u8, [u8; 32]>,
}

impl KeyStore {
    async fn load(&self, key_id: u8) -> Result<[u8; 32], StoreError> {
        self.keys.get(&key_id).copied().ok_or(StoreError::NotFound)
    }
}

struct UnreachableKeyring;

impl lacre::Resolve for UnreachableKeyring {
    type Error = StoreError;

    fn active_key_id(&self) -> u8 {
        1
    }

    fn resolve(&self, _key_id: u8) -> Result<Option<lacre::MasterKey>, StoreError> {
        Err(StoreError::Unreachable)
    }
}

#[test]
fn generate_key_makes_32_random_bytes_as_base64url_text() -> TestResult {
    // #region generate-key
    use base64::Engine as _;
    use base64::engine::general_purpose::URL_SAFE_NO_PAD;

    let mut key_bytes = [0; 32];
    getrandom::fill(&mut key_bytes)?;
    let master_key = URL_SAFE_NO_PAD.encode(key_bytes);
    // #endregion

    assert_eq!(master_key.len(), BASE64URL_KEY_LENGTH);
    assert_eq!(
        URL_SAFE_NO_PAD
            .decode(&master_key)
            .map_err(|_| "the master key is not base64url")?
            .len(),
        MASTER_KEY_LENGTH
    );
    Ok(())
}

#[test]
fn quick_start_loads_the_master_key_and_opens_the_favorite_ids_again() -> TestResult {
    // SAFETY: this test binary reads the environment only here, so no other thread reads it while it changes.
    unsafe { std::env::set_var("LACRE_MASTER_KEY", MASTER_KEY_1_TEXT) };

    // #region quick-start
    use std::collections::BTreeMap;

    use base64::Engine as _;
    use base64::engine::general_purpose::URL_SAFE_NO_PAD;
    use lacre::{
        AllowedCodec, DecodeOptions, EncodeOptions, ID_SET, IdSet, MasterKey, Mode, Purpose,
        StaticKeyring, decode, encode,
    };

    let encoded_key = std::env::var("LACRE_MASTER_KEY")
        .map_err(|_| "LACRE_MASTER_KEY is unset or not Unicode")?;
    let key_bytes = URL_SAFE_NO_PAD
        .decode(encoded_key)
        .map_err(|_| "LACRE_MASTER_KEY is not unpadded base64url")?;
    let master_key = MasterKey::try_from(key_bytes.as_slice())?;
    let keys = StaticKeyring::new(1, BTreeMap::from([(1, master_key)]))?;
    let purpose = Purpose::new("favorites")?;

    let ids = IdSet::new([5, 12, 87])?;
    let token = encode(
        &ids,
        &ID_SET,
        Mode::Seal,
        &keys,
        &purpose,
        &EncodeOptions::default(),
    )?;

    let favorites = [AllowedCodec::new("favorites", &ID_SET)];
    let result = decode(
        &token,
        &favorites,
        Mode::Seal,
        &keys,
        &purpose,
        &DecodeOptions::default(),
    )?;
    // #endregion

    assert_eq!(result.value.as_slice(), FAVORITE_IDS);
    assert_eq!(result.codec, "favorites");
    assert_eq!(result.key_id, 1);
    assert_eq!(result.expires_at, None);
    Ok(())
}

#[test]
fn expiry_gives_the_token_an_expiry_seven_days_ahead() -> TestResult {
    let keys = keyring(1)?;

    // #region expiry
    use lacre::{EncodeOptions, ID_SET, IdSet, Mode, Purpose, encode};

    let purpose = Purpose::new("favorites")?;
    let ids = IdSet::new([5, 12, 87])?;
    let options = EncodeOptions {
        expires_in: Some(7 * 24 * 60 * 60),
        ..EncodeOptions::default()
    };
    let token = encode(&ids, &ID_SET, Mode::Seal, &keys, &purpose, &options)?;
    // #endregion

    let result = open_sealed_favorites(&keys, &token)?;
    let remaining = result
        .expires_at
        .ok_or("the token has no expiry")?
        .duration_since(SystemTime::now())?;
    assert_eq!(result.value.as_slice(), FAVORITE_IDS);
    assert!(remaining <= SEVEN_DAYS);
    assert!(remaining > SEVEN_DAYS - ONE_MINUTE);
    Ok(())
}

#[test]
fn padding_gives_a_token_the_same_length_for_one_id_and_for_three() -> TestResult {
    let keys = keyring(1)?;

    // #region padding
    use lacre::{EncodeOptions, ID_SET, IdSet, Mode, Padding, Purpose, encode};

    let purpose = Purpose::new("favorites")?;
    let ids = IdSet::new([5, 12, 87])?;
    let options = EncodeOptions {
        pad: Some(Padding::new([64, 128, 256])?),
        ..EncodeOptions::default()
    };
    let token = encode(&ids, &ID_SET, Mode::Seal, &keys, &purpose, &options)?;
    // #endregion

    let one_id = encode(
        &IdSet::new([5])?,
        &ID_SET,
        Mode::Seal,
        &keys,
        &purpose,
        &options,
    )?;
    assert_eq!(open_sealed_favorites(&keys, &token)?.value, ids);
    assert_eq!(token.len(), one_id.len());
    Ok(())
}

#[test]
fn rotation_makes_key_2_active_and_still_opens_a_key_1_token() -> TestResult {
    let (key_bytes_1, key_bytes_2) = (MASTER_KEY_1, MASTER_KEY_2);
    let token = sealed_favorites(&keyring(1)?)?;

    // #region rotation
    use std::collections::BTreeMap;

    use lacre::{MasterKey, StaticKeyring};

    let keys = StaticKeyring::new(
        2,
        BTreeMap::from([
            (1, MasterKey::try_from(key_bytes_1.as_slice())?),
            (2, MasterKey::try_from(key_bytes_2.as_slice())?),
        ]),
    )?;
    // #endregion

    assert_eq!(keys.active_key_id(), 2);
    assert_eq!(open_sealed_favorites(&keys, &token)?.key_id, 1);
    Ok(())
}

#[test]
fn resolver_loads_the_active_key_2_and_fails_on_a_key_the_store_lacks() -> TestResult {
    let store = KeyStore {
        keys: BTreeMap::from([(2, MASTER_KEY_2)]),
    };

    // #region resolver
    use lacre::{AsyncResolve, MasterKey};

    struct StoreKeyring {
        store: KeyStore,
    }

    impl AsyncResolve for StoreKeyring {
        type Error = StoreError;

        fn active_key_id(&self) -> u8 {
            2
        }

        async fn resolve(&self, key_id: u8) -> Result<Option<MasterKey>, StoreError> {
            match self.store.load(key_id).await {
                Ok(bytes) => Ok(Some(MasterKey::from(bytes))),
                Err(StoreError::NotFound) => Ok(None),
                Err(error) => Err(error),
            }
        }
    }

    let keys = StoreKeyring { store };
    // #endregion

    let purpose = favorites_purpose()?;
    let favorites = [lacre::AllowedCodec::new("favorites", &lacre::ID_SET)];
    let token = pollster::block_on(lacre::encode_async(
        &lacre::IdSet::new(FAVORITE_IDS)?,
        &lacre::ID_SET,
        lacre::Mode::Seal,
        &keys,
        &purpose,
        &lacre::EncodeOptions::default(),
    ))?;
    let result = pollster::block_on(lacre::decode_async(
        &token,
        &favorites,
        lacre::Mode::Seal,
        &keys,
        &purpose,
        &lacre::DecodeOptions::default(),
    ))?;
    let key_one_token = sealed_favorites(&keyring(1)?)?;
    let unknown = pollster::block_on(lacre::decode_async(
        &key_one_token,
        &favorites,
        lacre::Mode::Seal,
        &keys,
        &purpose,
        &lacre::DecodeOptions::default(),
    ));

    assert_eq!(result.key_id, 2);
    assert_eq!(result.value.as_slice(), FAVORITE_IDS);
    assert!(matches!(
        unknown,
        Err(lacre::Error::Token(lacre::TokenError::UnknownKey))
    ));
    Ok(())
}

#[test]
fn reissue_moves_a_key_1_token_to_key_2_and_keeps_a_key_2_token() -> TestResult {
    // #region reissue
    use lacre::{
        AllowedCodec, DecodeOptions, EncodeOptions, ID_SET, Mode, Purpose, StaticKeyring, decode,
        encode,
    };

    fn current_token(
        keys: &StaticKeyring,
        token: &str,
    ) -> Result<String, Box<dyn std::error::Error>> {
        let purpose = Purpose::new("favorites")?;
        let favorites = [AllowedCodec::new("favorites", &ID_SET)];
        let result = decode(
            token,
            &favorites,
            Mode::Seal,
            keys,
            &purpose,
            &DecodeOptions::default(),
        )?;
        if result.key_id == keys.active_key_id() {
            return Ok(token.to_owned());
        }
        let options = EncodeOptions {
            expires_in: Some(7 * 24 * 60 * 60),
            ..EncodeOptions::default()
        };
        Ok(encode(
            &result.value,
            &ID_SET,
            Mode::Seal,
            keys,
            &purpose,
            &options,
        )?)
    }
    // #endregion

    let keys = keyring(2)?;
    let key_two_token = sealed_favorites(&keys)?;
    let reissued = open_sealed_favorites(
        &keys,
        &current_token(&keys, &sealed_favorites(&keyring(1)?)?)?,
    )?;

    assert_eq!(reissued.key_id, 2);
    assert_eq!(reissued.value.as_slice(), FAVORITE_IDS);
    assert_eq!(current_token(&keys, &key_two_token)?, key_two_token);
    Ok(())
}

#[test]
fn codecs_names_the_codec_that_opened_the_token_and_reads_legacy_bytes_as_ids() -> TestResult {
    let keys = keyring(1)?;
    let legacy_token = lacre::encode(
        &b"5,12,87".to_vec(),
        &lacre::BYTES,
        lacre::Mode::Seal,
        &keys,
        &favorites_purpose()?,
        &lacre::EncodeOptions::default(),
    )?;

    let read_favorites = |token: String| -> Result<(String, lacre::IdSet), Box<dyn Error>> {
        // #region codecs
        use lacre::{AllowedCodec, BYTES, DecodeOptions, ID_SET, IdSet, Mode, Purpose, decode};

        enum Favorites {
            Ids(IdSet),
            Legacy(Vec<u8>),
        }

        let purpose = Purpose::new("favorites")?;
        let codecs = [
            AllowedCodec::new("favorites", &ID_SET).map(Favorites::Ids),
            AllowedCodec::new("legacy", &BYTES).map(Favorites::Legacy),
        ];
        let result = decode(
            &token,
            &codecs,
            Mode::Seal,
            &keys,
            &purpose,
            &DecodeOptions::default(),
        )?;
        let favorites = match result.value {
            Favorites::Ids(ids) => ids,
            Favorites::Legacy(bytes) => parse_legacy_favorites(&bytes)?,
        };
        // #endregion

        Ok((result.codec, favorites))
    };

    let (current_codec, current) = read_favorites(sealed_favorites(&keys)?)?;
    let (legacy_codec, legacy) = read_favorites(legacy_token)?;

    assert_eq!(current_codec, "favorites");
    assert_eq!(current.as_slice(), FAVORITE_IDS);
    assert_eq!(legacy_codec, "legacy");
    assert_eq!(legacy.as_slice(), FAVORITE_IDS);
    Ok(())
}

#[test]
fn errors_answers_none_for_a_token_error_and_lets_an_outage_through() -> TestResult {
    // #region errors
    use lacre::{
        AllowedCodec, DecodeOptions, Error, ID_SET, IdSet, Mode, Purpose, Resolve, decode,
    };

    fn open_favorites<R: Resolve>(keys: &R, token: &str) -> Result<Option<IdSet>, Error<R::Error>> {
        let purpose = Purpose::new("favorites")?;
        let favorites = [AllowedCodec::new("favorites", &ID_SET)];
        match decode(
            token,
            &favorites,
            Mode::Seal,
            keys,
            &purpose,
            &DecodeOptions::default(),
        ) {
            Ok(result) => Ok(Some(result.value)),
            Err(Error::Token(_)) => Ok(None),
            Err(error) => Err(error),
        }
    }
    // #endregion

    let keys = keyring(1)?;
    let token = sealed_favorites(&keys)?;

    assert_eq!(
        open_favorites(&keys, &token)?
            .ok_or("no favorites")?
            .as_slice(),
        FAVORITE_IDS
    );
    assert!(open_favorites(&keys, &changed_last_character(&token))?.is_none());
    assert!(matches!(
        open_favorites(&UnreachableKeyring, &token),
        Err(Error::Resolver(StoreError::Unreachable))
    ));
    Ok(())
}

#[test]
fn codec_signs_a_page_cursor_and_opens_it_again() -> TestResult {
    let keys = keyring(1)?;

    // #region codec
    use std::fmt;

    use lacre::{AllowedCodec, Codec, DecodeOptions, EncodeOptions, Mode, Purpose, decode, encode};

    const CURSOR_CODEC_ID: u8 = 0x80;
    const POSITION_LENGTH: usize = 4;

    #[derive(Debug, Clone, Copy, PartialEq, Eq)]
    enum SortDirection {
        Ascending,
        Descending,
    }

    #[derive(Debug, Clone, Copy, PartialEq, Eq)]
    struct Cursor {
        position: u32,
        direction: SortDirection,
    }

    #[derive(Debug, Clone, Copy, PartialEq, Eq)]
    enum CursorError {
        Length,
        Direction,
    }

    impl fmt::Display for CursorError {
        fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
            formatter.write_str(match self {
                Self::Length => "invalid cursor length",
                Self::Direction => "invalid cursor direction",
            })
        }
    }

    impl std::error::Error for CursorError {}

    struct CursorCodec;

    impl Codec for CursorCodec {
        type Value = Cursor;
        type Error = CursorError;

        fn id(&self) -> u8 {
            CURSOR_CODEC_ID
        }

        fn encode(&self, cursor: &Cursor) -> Vec<u8> {
            let direction = match cursor.direction {
                SortDirection::Ascending => 0,
                SortDirection::Descending => 1,
            };
            let mut payload = cursor.position.to_be_bytes().to_vec();
            payload.push(direction);
            payload
        }

        fn decode(&self, payload: &[u8]) -> Result<Cursor, CursorError> {
            let Some((position, &[direction])) = payload.split_first_chunk::<POSITION_LENGTH>()
            else {
                return Err(CursorError::Length);
            };
            let direction = match direction {
                0 => SortDirection::Ascending,
                1 => SortDirection::Descending,
                _ => return Err(CursorError::Direction),
            };
            Ok(Cursor {
                position: u32::from_be_bytes(*position),
                direction,
            })
        }
    }

    let purpose = Purpose::new("next-page:orders")?;
    let cursor = Cursor {
        position: 4200,
        direction: SortDirection::Descending,
    };
    let token = encode(
        &cursor,
        &CursorCodec,
        Mode::Sign,
        &keys,
        &purpose,
        &EncodeOptions::default(),
    )?;

    let cursors = [AllowedCodec::new("cursor", &CursorCodec)];
    let result = decode(
        &token,
        &cursors,
        Mode::Sign,
        &keys,
        &purpose,
        &DecodeOptions::default(),
    )?;
    // #endregion

    assert_eq!(result.value, cursor);
    assert_eq!(result.codec, "cursor");
    assert_eq!(result.key_id, 1);
    assert_eq!(token.len(), SIGNED_CURSOR_TOKEN_LENGTH);
    assert_eq!(
        CursorCodec.decode(&[0, 0, 16, 104]),
        Err(CursorError::Length)
    );
    assert_eq!(
        CursorCodec.decode(&[0, 0, 16, 104, 2]),
        Err(CursorError::Direction)
    );
    Ok(())
}

async fn rust_async(keys: &lacre::StaticKeyring) -> Result<lacre::IdSet, Box<dyn Error>> {
    // #region rust-async
    use lacre::{
        AllowedCodec, DecodeOptions, EncodeOptions, ID_SET, IdSet, Mode, Purpose, decode_async,
        encode_async,
    };

    let purpose = Purpose::new("favorites")?;
    let ids = IdSet::new([5, 12, 87])?;
    let token = encode_async(
        &ids,
        &ID_SET,
        Mode::Seal,
        keys,
        &purpose,
        &EncodeOptions::default(),
    )
    .await?;

    let favorites = [AllowedCodec::new("favorites", &ID_SET)];
    let result = decode_async(
        &token,
        &favorites,
        Mode::Seal,
        keys,
        &purpose,
        &DecodeOptions::default(),
    )
    .await?;
    // #endregion

    Ok(result.value)
}

#[test]
fn rust_async_seals_and_opens_the_favorite_ids_awaiting_the_key() -> TestResult {
    let ids = pollster::block_on(rust_async(&keyring(1)?))?;

    assert_eq!(ids.as_slice(), FAVORITE_IDS);
    Ok(())
}
