package io.github.gn0m0_dei.lacre.snippets;

import io.github.gn0m0_dei.lacre.Lacre;

final class SnippetLacre {
  static final Lacre LACRE = Lacre.of(System.getenv("LACRE_PASSPHRASE"));

  private SnippetLacre() {}
}
