use std::collections::BTreeSet;

use hex_literal::hex;

use super::{MainKey, TokenCipher, draw_random};

const SPEC_SECTION_8_MAIN: [u8; 32] =
    hex!("e7706af492bd4bba174abd1200ff94f0616689efccc91f5beacffe8624dbe6b0");

const SPEC_SECTION_8_RANDOM: [u8; 16] = hex!("000102030405060708090a0b0c0d0e0f");

const SPEC_SECTION_8_CONTENT: [u8; 47] = hex!(
    "1a6955c710a3626964d825500190a6e27c3b7d4e8f5061728394a5b6636d696efb3ff80000000000006470616765"
    "03"
);

const SPEC_SECTION_8_SEALED: [u8; 63] = hex!(
    "f40967d286cfef8fd1abd3940c9210bad70f2bbf6b8c1bb7fc97bf89c416b085710b2c0a1dcc50d8978eff37f8658d"
    "2d9a1144a2af8e8bd55b8be15875a0a0"
);

const SPEC_SECTION_8_VERSION: [u8; 1] = [0x20];

const DRAWS: usize = 100;

const VALUES_PER_BYTE: usize = 50;

fn spec_section_8_cipher() -> TokenCipher {
    TokenCipher::derive(
        &MainKey(SPEC_SECTION_8_MAIN),
        &SPEC_SECTION_8_RANDOM,
        "invoice",
    )
    .expect("HKDF gives 44 bytes")
}

#[test]
fn the_main_key_is_that_of_spec_section_8() {
    assert_eq!(
        MainKey::derive("test-vectors-only-passphrase").0,
        SPEC_SECTION_8_MAIN
    );
}

#[test]
fn the_cipher_seals_and_opens_the_content_of_spec_section_8() {
    let sealed = spec_section_8_cipher()
        .encrypt(&SPEC_SECTION_8_CONTENT, &SPEC_SECTION_8_VERSION)
        .expect("a short content");
    assert_eq!(sealed, SPEC_SECTION_8_SEALED);
    let content = spec_section_8_cipher()
        .decrypt(&SPEC_SECTION_8_SEALED, &SPEC_SECTION_8_VERSION)
        .expect("the genuine bytes");
    assert_eq!(content, SPEC_SECTION_8_CONTENT);
}

#[test]
fn the_cipher_refuses_another_version_byte() {
    assert!(
        spec_section_8_cipher()
            .decrypt(&SPEC_SECTION_8_SEALED, &[0x21])
            .is_err()
    );
}

#[test]
fn draw_random_gives_new_bytes_that_vary_in_every_position() {
    let draws: Vec<[u8; 16]> = (0..DRAWS)
        .map(|_| draw_random().expect("the random source of the system"))
        .collect();
    assert_eq!(draws.iter().collect::<BTreeSet<_>>().len(), DRAWS);
    for position in 0..SPEC_SECTION_8_RANDOM.len() {
        let values: BTreeSet<u8> = draws.iter().map(|draw| draw[position]).collect();
        assert!(values.len() > VALUES_PER_BYTE, "byte {position}");
    }
}
