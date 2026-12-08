<?php

// #region resolver
declare(strict_types=1);
// #endregion

namespace Lacre\Tests\Snippets;

// #region resolver
use Lacre\Keyring;
// #endregion
use PHPUnit\Framework\TestCase;

// #region resolver
final readonly class DirectoryKeyring implements Keyring
{
    public function __construct(private string $directory) {}

    #[\Override]
    public function activeKeyId(): int
    {
        return 2;
    }

    #[\Override]
    public function resolve(int $keyId): ?string
    {
        $file = sprintf('%s/%d.key', $this->directory, $keyId);
        if (!is_file($file)) {
            return null;
        }
        $text = file_get_contents($file);
        $key = is_string($text) ? base64_decode(strtr(trim($text), '-_', '+/'), true) : false;
        if ($key === false || strlen($key) !== 32) {
            throw new \RuntimeException(sprintf('key file %d.key is unreadable or not a 32-byte base64url key', $keyId));
        }

        return $key;
    }
}
// #endregion

final class ResolverSnippetTest extends TestCase
{
    private const string KEY_FILE = '%s/%d.key';
    private const string NOT_A_KEY = 'not a key';
    private const string UNREADABLE_KEY_2 = 'key file 2.key is unreadable or not a 32-byte base64url key';

    private string $directory = '';

    #[\Override]
    protected function setUp(): void
    {
        $this->directory = sys_get_temp_dir() . '/lacre-snippet-keys-' . bin2hex(random_bytes(8));
        self::assertTrue(mkdir($this->directory, 0o700));
        foreach ([SnippetKeys::KEY_ID_1, SnippetKeys::KEY_ID_2] as $keyId) {
            $keyText = rtrim(strtr(base64_encode(SnippetKeys::masterKey($keyId)), '+/', '-_'), '=');
            self::assertSame(strlen($keyText), file_put_contents($this->keyFile($keyId), $keyText));
        }
    }

    #[\Override]
    protected function tearDown(): void
    {
        foreach ([SnippetKeys::KEY_ID_1, SnippetKeys::KEY_ID_2] as $keyId) {
            if (is_file($this->keyFile($keyId))) {
                unlink($this->keyFile($keyId));
            }
        }
        rmdir($this->directory);
    }

    public function testResolverLoadsTheActiveKey2AndFailsOnceAKeyFileIsRemoved(): void
    {
        $keys = new DirectoryKeyring($this->directory);
        $keyOneToken = SnippetKeys::sealedFavorites(SnippetKeys::keyring(SnippetKeys::KEY_ID_1));

        $result = SnippetKeys::openFavorites(SnippetKeys::sealedFavorites($keys), $keys);
        $beforeRevoking = SnippetKeys::openFavorites($keyOneToken, $keys);
        unlink($this->keyFile(SnippetKeys::KEY_ID_1));
        $afterRevoking = SnippetKeys::caught(static fn() => SnippetKeys::openFavorites($keyOneToken, $keys));

        self::assertSame([SnippetKeys::KEY_ID_2, SnippetKeys::FAVORITE_IDS], [$result->keyId, $result->value]);
        self::assertSame(SnippetKeys::KEY_ID_1, $beforeRevoking->keyId);
        self::assertInstanceOf(\Lacre\UnknownKeyException::class, $afterRevoking);
    }

    public function testResolverThrowsItsOwnErrorForAKeyFileThatHoldsNoKey(): void
    {
        self::assertSame(
            strlen(self::NOT_A_KEY),
            file_put_contents($this->keyFile(SnippetKeys::KEY_ID_2), self::NOT_A_KEY),
        );

        $failure = SnippetKeys::caught(
            fn() => SnippetKeys::sealedFavorites(new DirectoryKeyring($this->directory)),
        );

        self::assertSame(
            [\RuntimeException::class, self::UNREADABLE_KEY_2],
            [$failure::class, $failure->getMessage()],
        );
    }

    private function keyFile(int $keyId): string
    {
        return sprintf(self::KEY_FILE, $this->directory, $keyId);
    }
}
