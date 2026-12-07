/**
 * Short, opaque, tamper-proof tokens: the Java port of the lacre v1 token format. The module
 * exports one package, {@code io.github.gn0m0_dei.lacre}, and reads Bouncy Castle only inside it.
 */
module io.github.gn0m0_dei.lacre {
  requires org.bouncycastle.provider;

  exports io.github.gn0m0_dei.lacre;
}
