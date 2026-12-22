use std::collections::BTreeMap;
use std::time::SystemTime;

use super::Lacre;
use crate::error::{Error, TokenError};
use crate::test_support::vectors::V2_VECTORS;

#[test]
fn opens_every_positive_vector_with_its_passphrase_or_says_when_it_expired() {
    let now = SystemTime::now();
    let mut instances = BTreeMap::new();
    let mut expired = 0;
    for vector in &V2_VECTORS.positive {
        let lacre = instances
            .entry(&vector.passphrase)
            .or_insert_with(|| Lacre::new(&vector.passphrase).expect(&vector.name));
        let result = lacre.open(&vector.token, &vector.open_options());
        let expiry = vector.expiry_time();
        if expiry.is_some_and(|expiry| expiry < now) {
            assert!(
                matches!(
                    result,
                    Err(Error::Token(TokenError::Expired { expires_at })) if Some(expires_at) == expiry
                ),
                "{}: {result:?}",
                vector.name
            );
            expired += 1;
        } else {
            let opened = result.expect(&vector.name);
            assert_eq!(opened.value, vector.value(), "{}", vector.name);
            assert_eq!(opened.expires_at, expiry, "{}", vector.name);
        }
    }
    assert_eq!(expired, 3);
}
