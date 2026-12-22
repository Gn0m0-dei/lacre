use std::error::Error as StdError;
use std::process::{Command, Output};
use std::time::{Duration, SystemTime};

use lacre::{Object, SealOptions};

// #region errors
use lacre::{Error, Lacre, OpenOptions, TokenError, Value};
// #endregion

type TestResult = Result<(), Box<dyn StdError>>;

const PASSPHRASE: &str = "snippet-tests-only-passphrase";

const PASSPHRASE_VARIABLE: &str = "LACRE_PASSPHRASE";

const SEVEN_DAYS: Duration = Duration::from_secs(7 * 24 * 60 * 60);

const ONE_MINUTE: Duration = Duration::from_secs(60);

const QUICK_START_TEST: &str = "quick_start_in_its_own_process";

const GENERATE_TEST: &str = "generate_passphrase_in_its_own_process";

const README: &str = include_str!("../README.md");

const SNIPPETS: &str = include_str!("snippets.rs");

fn generate_passphrase() -> TestResult {
    // #region generate-passphrase
    use base64::Engine as _;
    use base64::engine::general_purpose::URL_SAFE_NO_PAD;

    let mut random = [0; 32];
    getrandom::fill(&mut random)?;
    println!("{}", URL_SAFE_NO_PAD.encode(random));
    // #endregion
    Ok(())
}

fn quick_start() -> Result<Value, Box<dyn StdError>> {
    // #region quick-start
    use lacre::{Lacre, Object, OpenOptions, SealOptions, Value};

    let passphrase = std::env::var("LACRE_PASSPHRASE")
        .map_err(|_| "LACRE_PASSPHRASE is unset or not Unicode")?;
    let lacre = Lacre::new(&passphrase)?;

    let filters = Object::new()
        .with("status", ["active", "pending"])
        .with("minPrice", 20)
        .with("search", "lamp")
        .with("page", 3);
    let token = lacre.seal(&Value::from(filters), &SealOptions::default())?;

    let value = lacre.open(&token, &OpenOptions::default())?.value;
    let page = value["page"].as_i64();
    // #endregion
    assert_eq!(page, Some(3));
    Ok(value)
}

fn expiry(lacre: &Lacre) -> Result<lacre::Opened, Error> {
    // #region expiry
    use std::time::Duration;

    use lacre::{Object, OpenOptions, SealOptions, Value};

    let invoice = Value::from(Object::new().with("invoice", 1042));
    let options = SealOptions {
        expires_in: Some(Duration::from_secs(7 * 24 * 60 * 60)),
        ..SealOptions::default()
    };
    let token = lacre.seal(&invoice, &options)?;

    let opened = lacre.open(&token, &OpenOptions::default())?;
    // #endregion
    Ok(opened)
}

fn purpose(lacre: &Lacre) -> Result<(String, Value), Error> {
    // #region purpose
    use lacre::{Object, OpenOptions, SealOptions, Value};

    let invoice = Value::from(Object::new().with("invoice", 1042));
    let options = SealOptions {
        purpose: Some("invoice"),
        ..SealOptions::default()
    };
    let token = lacre.seal(&invoice, &options)?;

    let options = OpenOptions {
        purpose: Some("invoice"),
    };
    let value = lacre.open(&token, &options)?.value;
    // #endregion
    Ok((token, value))
}

// #region errors
fn open_filters(lacre: &Lacre, token: &str) -> Result<(u16, Option<Value>), Error> {
    match lacre.open(token, &OpenOptions::default()) {
        Ok(opened) => Ok((200, Some(opened.value))),
        Err(Error::Token(TokenError::Expired { .. })) => Ok((410, None)),
        Err(Error::Token(_)) => Ok((404, None)),
        Err(error) => Err(error),
    }
}
// #endregion

fn run_ignored(test: &str, passphrase: Option<&str>) -> std::io::Result<Output> {
    let mut command = Command::new(std::env::current_exe()?);
    command
        .args(["--exact", test, "--ignored", "--nocapture"])
        .env_remove(PASSPHRASE_VARIABLE);
    if let Some(passphrase) = passphrase {
        command.env(PASSPHRASE_VARIABLE, passphrase);
    }
    command.output()
}

#[test]
#[ignore = "needs LACRE_PASSPHRASE; the tests of quick-start run it in a process that has it"]
fn quick_start_in_its_own_process() -> TestResult {
    let expected = Object::new()
        .with("status", ["active", "pending"])
        .with("minPrice", 20)
        .with("search", "lamp")
        .with("page", 3);
    assert_eq!(quick_start()?, Value::from(expected));
    Ok(())
}

#[test]
fn quick_start_reads_the_passphrase_and_opens_the_filters_again() -> TestResult {
    let output = run_ignored(QUICK_START_TEST, Some(PASSPHRASE))?;
    let printed = String::from_utf8_lossy(&output.stdout);
    assert!(output.status.success(), "{printed}");
    assert!(printed.contains("1 passed"), "{printed}");
    Ok(())
}

#[test]
fn quick_start_says_what_is_wrong_when_the_passphrase_is_missing_or_empty() -> TestResult {
    for (passphrase, problem) in [
        (None, "LACRE_PASSPHRASE is unset or not Unicode"),
        (Some(""), "Passphrase"),
    ] {
        let output = run_ignored(QUICK_START_TEST, passphrase)?;
        let printed =
            String::from_utf8_lossy(&[output.stdout, output.stderr].concat()).into_owned();
        assert!(!output.status.success(), "{printed}");
        assert!(printed.contains(problem), "{printed}");
    }
    Ok(())
}

#[test]
#[ignore = "its test runs it in a process of its own, to read what it prints"]
fn generate_passphrase_in_its_own_process() -> TestResult {
    generate_passphrase()
}

fn printed_passphrase() -> Result<String, Box<dyn StdError>> {
    let output = run_ignored(GENERATE_TEST, None)?;
    let printed = String::from_utf8_lossy(&output.stdout).into_owned();
    let is_passphrase = |word: &&str| {
        word.len() == 43
            && word
                .bytes()
                .all(|byte| byte.is_ascii_alphanumeric() || b"-_".contains(&byte))
    };
    let passphrase = printed
        .split_whitespace()
        .find(is_passphrase)
        .ok_or_else(|| format!("no passphrase in: {printed}"))?;
    Ok(passphrase.to_owned())
}

#[test]
fn generate_passphrase_prints_a_new_text_of_43_characters_that_lacre_accepts() -> TestResult {
    let passphrase = printed_passphrase()?;
    assert_ne!(printed_passphrase()?, passphrase);
    assert!(Lacre::new(&passphrase).is_ok());
    Ok(())
}

#[test]
fn expiry_gives_the_token_an_expiry_seven_days_ahead() -> TestResult {
    let opened = expiry(&Lacre::new(PASSPHRASE)?)?;
    let remaining = opened
        .expires_at
        .ok_or("the token has no expiry")?
        .duration_since(SystemTime::now())?;
    assert_eq!(opened.value["invoice"].as_i64(), Some(1042));
    assert!(remaining <= SEVEN_DAYS);
    assert!(remaining > SEVEN_DAYS - ONE_MINUTE);
    Ok(())
}

#[test]
fn purpose_gives_a_token_that_opens_only_with_its_purpose() -> TestResult {
    let lacre = Lacre::new(PASSPHRASE)?;
    let (token, value) = purpose(&lacre)?;
    assert_eq!(value["invoice"].as_i64(), Some(1042));
    assert!(matches!(
        lacre.open(&token, &OpenOptions::default()),
        Err(Error::Token(TokenError::Invalid))
    ));
    Ok(())
}

#[test]
fn errors_answers_200_with_the_value_410_when_expired_and_404_for_any_other_token() -> TestResult {
    let lacre = Lacre::new(PASSPHRASE)?;
    let value = Value::from(Object::new().with("page", 3));
    let options = SealOptions {
        expires_in: Some(Duration::from_secs(1)),
        ..SealOptions::default()
    };
    let expiring = lacre.seal(&value, &options)?;
    let token = lacre.seal(&value, &SealOptions::default())?;
    assert_eq!(open_filters(&lacre, &token)?, (200, Some(value)));
    assert_eq!(open_filters(&lacre, &token[1..])?, (404, None));
    std::thread::sleep(Duration::from_millis(2_100));
    assert_eq!(open_filters(&lacre, &expiring)?, (410, None));
    Ok(())
}

fn region(name: &str) -> String {
    let mut lines = SNIPPETS
        .lines()
        .skip_while(|line| line.trim_start() != format!("// #region {name}"));
    let indent = lines
        .next()
        .map_or(0, |line| line.len() - line.trim_start().len());
    let code: Vec<&str> = lines
        .take_while(|line| line.trim_start() != "// #endregion")
        .map(|line| line.get(indent..).unwrap_or_default())
        .collect();
    code.join("\n")
}

#[test]
fn the_readme_shows_its_two_examples_as_they_run_here() {
    for name in ["generate-passphrase", "quick-start"] {
        let block = format!(
            "<!-- example: {name} -->\n\n```rust\n{}\n```\n",
            region(name)
        );
        assert!(README.contains(&block), "README.md differs in {name}");
    }
}
