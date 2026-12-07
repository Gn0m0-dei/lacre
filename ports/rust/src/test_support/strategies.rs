use proptest::prelude::*;
use proptest::test_runner::Config;

use super::data::SPEC_SECTION_8_MAX_ID_BITS;

const PROPERTY_CASES: u32 = 256;

pub(crate) fn property_config() -> Config {
    let mut config = Config::with_cases(PROPERTY_CASES);
    config.failure_persistence = None;
    config
}

pub(crate) fn id_of_a_drawn_bit_width() -> impl Strategy<Value = (u32, u64)> {
    (1..=SPEC_SECTION_8_MAX_ID_BITS).prop_flat_map(|width| {
        let lowest = 1_u64 << (width - 1);
        (Just(width), lowest..=(lowest << 1) - 1)
    })
}
