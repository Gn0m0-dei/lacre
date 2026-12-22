<?php

declare(strict_types=1);

namespace Lacre;

use Lacre\Internal\Crypto;
use Lacre\Internal\Format;
use Lacre\Internal\Messages;
use Lacre\Internal\Text;
use Lacre\Internal\Token;

/**
 * Seals any value into a token that only the same passphrase opens. Making the object takes tens of milliseconds, on
 * purpose, and sealing and opening take microseconds: make one object and reuse it.
 *
 * The object keeps a key derived from the passphrase, and not the passphrase. Neither appears when it is printed, and
 * it cannot be serialized.
 */
final readonly class Lacre
{
    private \SensitiveParameterValue $mainKey;

    /**
     * @param string|false|null $passphrase well-formed UTF-8 text of at least 16 characters. The result of getenv() can
     *                                      be passed as it is: when the variable is not set, it is refused here
     *
     * @throws \TypeError when the passphrase is missing or is not text
     * @throws \ValueError when the passphrase is not well formed or has fewer than 16 characters
     */
    public function __construct(#[\SensitiveParameter] mixed $passphrase)
    {
        if (!is_string($passphrase)) {
            throw new \TypeError(Messages::PASSPHRASE_TYPE);
        }
        if (!Text::isPassphrase($passphrase)) {
            throw new \ValueError(Messages::PASSPHRASE_LENGTH);
        }
        $this->mainKey = new \SensitiveParameterValue(Crypto::deriveMainKey($passphrase));
    }

    /**
     * Encrypts a value into a token.
     *
     * An array that is a list, the empty one included, becomes a list. Any other array, and any \stdClass, becomes an
     * object, whose keys are text.
     *
     * @param mixed $value null, a bool, an int from -(2^53 - 1) to 2^53 - 1, a finite float, UTF-8 text, an array or a
     *                     \stdClass, nested up to 64 levels
     * @param ?int $expiresIn the lifetime in whole seconds, at least 1, or null for a token that never expires
     * @param ?string $purpose UTF-8 text of 1 to 255 bytes, without which the token does not open, or null for none
     *
     * @throws \TypeError when the value holds something of another type, such as a date
     * @throws \ValueError when a number, a text, a key, the nesting, the lifetime or the purpose is out of bounds
     */
    public function seal(#[\SensitiveParameter] mixed $value, ?int $expiresIn = null, ?string $purpose = null): string
    {
        return Token::seal($this->mainKey(), $value, $expiresIn, $purpose, random_bytes(Format::RANDOM_BYTES), time());
    }

    /**
     * Opens a token and gives back its value and its expiry.
     *
     * @param ?string $purpose the purpose that the token was sealed with, or null for none
     *
     * @throws InvalidTokenException when the token does not open with this passphrase and this purpose
     * @throws ExpiredException when its time has passed
     * @throws VersionException when it has another version of the format
     * @throws \ValueError when the purpose is not UTF-8 text of 1 to 255 bytes
     */
    public function open(#[\SensitiveParameter] string $token, ?string $purpose = null): Opened
    {
        return Token::open($this->mainKey(), $token, $purpose, time());
    }

    private function mainKey(): string
    {
        $mainKey = $this->mainKey->getValue();
        assert(is_string($mainKey));

        return $mainKey;
    }
}
