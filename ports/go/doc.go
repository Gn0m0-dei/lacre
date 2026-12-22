// Package lacre seals any JSON-like value into one short, URL-safe token,
// encrypted with a passphrase, and opens it again. A token may carry an expiry
// and may be bound to a purpose. SPEC.md in the lacre repository specifies the
// format, which every lacre implementation shares byte for byte. Version 1
// tokens do not open.
package lacre
