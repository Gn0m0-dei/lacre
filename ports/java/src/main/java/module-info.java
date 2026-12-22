/**
 * Any value, encrypted with one passphrase into a short text for a URL: the Java port of the lacre
 * v2 token format. The module exports one package, {@code io.github.gn0m0_dei.lacre}, and uses
 * Bouncy Castle only inside it.
 */
module io.github.gn0m0_dei.lacre {
  requires org.bouncycastle.provider;

  exports io.github.gn0m0_dei.lacre;
}
