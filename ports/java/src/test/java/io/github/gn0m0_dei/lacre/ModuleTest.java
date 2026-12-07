package io.github.gn0m0_dei.lacre;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.DataInputStream;
import java.io.IOException;
import java.lang.module.ModuleDescriptor;
import java.lang.module.ModuleDescriptor.Exports;
import java.lang.module.ModuleDescriptor.Requires;
import java.lang.module.ModuleFinder;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;

final class ModuleTest {
  private static final String MODULE = "io.github.gn0m0_dei.lacre";
  private static final String PACKAGE = "io.github.gn0m0_dei.lacre";
  private static final String BOUNCY_CASTLE = "org.bouncycastle.provider";
  private static final String JAVA_BASE = "java.base";
  private static final Path COMPILED_CLASSES = Path.of("target", "classes");
  private static final Path MODULE_INFO_CLASS = COMPILED_CLASSES.resolve("module-info.class");
  private static final int CLASS_FILE_MAGIC = 0xCAFEBABE;
  private static final int CLASS_FILE_MINOR_WITHOUT_PREVIEW_FEATURES = 0;
  private static final int JAVA_17_CLASS_FILE_MAJOR = 61;

  private static ModuleDescriptor descriptor() {
    return ModuleFinder.of(COMPILED_CLASSES).find(MODULE).orElseThrow().descriptor();
  }

  @Test
  void theCompiledClassesHoldTheModuleUnderItsName() {
    assertEquals(MODULE, descriptor().name());
  }

  @Test
  void itExportsExactlyItsOnePackageUnqualified() {
    Set<Exports> exports = descriptor().exports();
    assertEquals(1, exports.size());
    Exports export = exports.iterator().next();
    assertEquals(PACKAGE, export.source());
    assertFalse(export.isQualified());
    assertEquals(Set.of(), export.modifiers());
  }

  @Test
  void itIsNotOpenAndOpensNothing() {
    ModuleDescriptor descriptor = descriptor();
    assertFalse(descriptor.isOpen());
    assertEquals(Set.of(), descriptor.opens());
  }

  @Test
  void itRequiresBouncyCastleWithoutTransitiveAndNothingElseButJavaBase() {
    Map<String, Set<Requires.Modifier>> requires =
        descriptor().requires().stream()
            .collect(Collectors.toMap(Requires::name, Requires::modifiers));
    assertEquals(Set.of(JAVA_BASE, BOUNCY_CASTLE), requires.keySet());
    assertEquals(Set.of(), requires.get(BOUNCY_CASTLE));
    assertEquals(Set.of(Requires.Modifier.MANDATED), requires.get(JAVA_BASE));
  }

  @Test
  void itHoldsOnePackageAndNeitherUsesNorProvidesServices() {
    ModuleDescriptor descriptor = descriptor();
    assertEquals(Set.of(PACKAGE), descriptor.packages());
    assertEquals(Set.of(), descriptor.uses());
    assertEquals(Set.of(), descriptor.provides());
    assertEquals(Optional.empty(), descriptor.mainClass());
  }

  @Test
  void theModuleInfoIsAJvms41Java17ClassFileWithoutPreviewFeatures() throws IOException {
    try (DataInputStream input = new DataInputStream(Files.newInputStream(MODULE_INFO_CLASS))) {
      assertEquals(CLASS_FILE_MAGIC, input.readInt());
      assertEquals(CLASS_FILE_MINOR_WITHOUT_PREVIEW_FEATURES, input.readUnsignedShort());
      assertEquals(JAVA_17_CLASS_FILE_MAJOR, input.readUnsignedShort());
    }
  }

  @Test
  void theTestsRunPatchedIntoTheModuleOnTheModulePath() {
    Module module = Base64Url.class.getModule();
    assertTrue(module.isNamed());
    assertEquals(MODULE, module.getName());
    assertEquals(module, ModuleTest.class.getModule());
  }
}
