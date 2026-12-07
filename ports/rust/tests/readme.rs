use std::fs;

const README_PATH: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/README.md");

const LIBRARY_ROOT_PATH: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/src/lib.rs");

const DOCTEST_CFG_ATTRIBUTE: &str = "#[cfg(doctest)]";

const README_DOC_ATTRIBUTE: &str = "#[doc = include_str!(\"../README.md\")]";

const ITEM_KEYWORD: &str = "struct ";

const FENCE_MARKERS: [&str; 2] = ["```", "~~~"];

const RUNNABLE_RUST_INFO: &str = "rust";

const NO_RUN_RUST_INFO: &str = "rust,no_run";

const RUST_DOCTEST_INFOS: [&str; 2] = [RUNNABLE_RUST_INFO, NO_RUN_RUST_INFO];

const OTHER_BLOCK_LANGUAGES: [&str; 2] = ["sh", "toml"];

const README_RUST_BLOCKS: usize = 10;

const README_NO_RUN_BLOCKS: usize = 1;

fn read(path: &str) -> String {
    fs::read_to_string(path).unwrap_or_else(|error| panic!("{path}: {error}"))
}

fn opening_fence(line: &str) -> Option<(&'static str, &str)> {
    FENCE_MARKERS
        .iter()
        .find_map(|marker| line.strip_prefix(marker).map(|info| (*marker, info.trim())))
}

fn fence_infos(text: &str) -> Vec<String> {
    let mut infos = Vec::new();
    let mut open_marker: Option<&str> = None;
    for line in text.lines().map(str::trim) {
        match open_marker {
            Some(marker) if line == marker => open_marker = None,
            Some(_) => {}
            None => {
                if let Some((marker, info)) = opening_fence(line) {
                    infos.push(info.to_owned());
                    open_marker = Some(marker);
                }
            }
        }
    }
    assert!(
        open_marker.is_none(),
        "{README_PATH} ends inside a fenced block"
    );
    infos
}

fn carries_the_readme(first: &str, second: &str, item: &str) -> bool {
    let attributes_match = (first == DOCTEST_CFG_ATTRIBUTE && second == README_DOC_ATTRIBUTE)
        || (first == README_DOC_ATTRIBUTE && second == DOCTEST_CFG_ATTRIBUTE);
    attributes_match && item.starts_with(ITEM_KEYWORD)
}

#[test]
fn the_library_root_runs_the_readme_as_doctests_through_a_doctest_only_item() {
    let library = read(LIBRARY_ROOT_PATH);
    let lines: Vec<&str> = library.lines().map(str::trim).collect();
    let runs_the_readme = lines.windows(3).any(|window| match window {
        [first, second, item] => carries_the_readme(first, second, item),
        _ => false,
    });
    assert!(
        runs_the_readme,
        "{LIBRARY_ROOT_PATH} has no {DOCTEST_CFG_ATTRIBUTE} item carrying {README_DOC_ATTRIBUTE}"
    );
}

#[test]
fn every_readme_block_is_a_rust_doctest_that_runs_or_compiles_or_a_listed_language() {
    let infos = fence_infos(&read(README_PATH));
    let unexpected: Vec<&String> = infos
        .iter()
        .filter(|info| {
            !RUST_DOCTEST_INFOS.contains(&info.as_str())
                && !OTHER_BLOCK_LANGUAGES.contains(&info.as_str())
        })
        .collect();
    assert!(
        unexpected.is_empty(),
        "{README_PATH} has fenced blocks that are neither {RUST_DOCTEST_INFOS:?} nor {OTHER_BLOCK_LANGUAGES:?}: {unexpected:?}"
    );
}

#[test]
fn the_readme_holds_the_pinned_numbers_of_rust_blocks_and_no_run_blocks() {
    let infos = fence_infos(&read(README_PATH));
    let rust_blocks = infos
        .iter()
        .filter(|info| RUST_DOCTEST_INFOS.contains(&info.as_str()))
        .count();
    let no_run_blocks = infos
        .iter()
        .filter(|info| info.as_str() == NO_RUN_RUST_INFO)
        .count();
    assert_eq!(rust_blocks, README_RUST_BLOCKS);
    assert_eq!(no_run_blocks, README_NO_RUN_BLOCKS);
}
