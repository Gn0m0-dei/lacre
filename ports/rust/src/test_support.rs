use proptest::test_runner::Config;

pub(crate) mod vectors;

const PROPERTY_CASES: u32 = 256;

pub(crate) const UUID: &str = "0190a6e2-7c3b-7d4e-8f50-61728394a5b6";

pub(crate) const MAX_LEVELS: usize = 64;

pub(crate) fn property_config() -> Config {
    let mut config = Config::with_cases(PROPERTY_CASES);
    config.failure_persistence = None;
    config
}
