<?php

// #region codec
declare(strict_types=1);
// #endregion

namespace Lacre\Tests\Snippets;

// #region codec
use Lacre\Codec;
use Lacre\Lacre;
use Lacre\Mode;
// #endregion
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

// #region codec
enum SortDirection: int
{
    case Ascending = 0;
    case Descending = 1;
}

final readonly class Cursor
{
    public function __construct(
        public int $position,
        public SortDirection $direction,
    ) {}
}

/**
 * @implements Codec<Cursor, Cursor>
 */
final class CursorCodec implements Codec
{
    private const int LENGTH = 5;
    private const int MAX_POSITION = 0xffffffff;

    #[\Override]
    public function id(): int
    {
        return 0x80;
    }

    #[\Override]
    public function encode(#[\SensitiveParameter] mixed $value): string
    {
        if (!$value instanceof Cursor || $value->position < 0 || $value->position > self::MAX_POSITION) {
            throw new \InvalidArgumentException('invalid cursor position');
        }

        return pack('NC', $value->position, $value->direction->value);
    }

    #[\Override]
    public function decode(#[\SensitiveParameter] string $payload): Cursor
    {
        $fields = strlen($payload) === self::LENGTH ? unpack('Nposition/Cdirection', $payload) : false;
        if ($fields === false || !is_int($fields['position']) || !is_int($fields['direction'])) {
            throw new \UnexpectedValueException('invalid cursor length');
        }
        $direction = SortDirection::tryFrom($fields['direction']);
        if ($direction === null) {
            throw new \UnexpectedValueException('invalid cursor direction');
        }

        return new Cursor($fields['position'], $direction);
    }
}
// #endregion

final class CodecSnippetTest extends TestCase
{
    private const int POSITION = 4200;
    private const string CURSOR = 'cursor';
    private const int SIGNED_CURSOR_TOKEN_LENGTH = 32;

    /**
     * @return iterable<string, array{string, string}>
     */
    public static function unreadablePayloads(): iterable
    {
        yield 'codec-four-bytes' => ["\x00\x00\x10\x68", 'invalid cursor length'];
        yield 'codec-six-bytes' => ["\x00\x00\x10\x68\x01\x00", 'invalid cursor length'];
        yield 'codec-unknown-direction' => ["\x00\x00\x10\x68\x02", 'invalid cursor direction'];
    }

    /**
     * @return iterable<string, array{int}>
     */
    public static function positionsOutside32Bits(): iterable
    {
        yield 'codec-negative-position' => [-1];
        yield 'codec-position-2-to-the-32' => [0x1_0000_0000];
    }

    public function testCodecSignsAPageCursorAndOpensItAgain(): void
    {
        $keys = SnippetKeys::keyring(SnippetKeys::KEY_ID_1);

        // #region codec
        $token = Lacre::encode(
            mode: Mode::Sign,
            value: new Cursor(position: 4200, direction: SortDirection::Descending),
            codec: new CursorCodec(),
            keys: $keys,
            purpose: 'next-page:orders',
        );

        $result = Lacre::decode(
            mode: Mode::Sign,
            token: $token,
            codecs: ['cursor' => new CursorCodec()],
            keys: $keys,
            purpose: 'next-page:orders',
        );
        // #endregion

        self::assertSame(
            [self::POSITION, SortDirection::Descending, self::CURSOR, SnippetKeys::KEY_ID_1, null],
            [$result->value->position, $result->value->direction, $result->codec, $result->keyId, $result->expiresAt],
        );
        self::assertSame(self::SIGNED_CURSOR_TOKEN_LENGTH, strlen($token));
    }

    #[DataProvider('unreadablePayloads')]
    public function testCodecRejectsAPayloadItCannotRead(string $payload, string $message): void
    {
        $failure = SnippetKeys::caught(static fn() => (new CursorCodec())->decode($payload));

        self::assertSame([\UnexpectedValueException::class, $message], [$failure::class, $failure->getMessage()]);
    }

    #[DataProvider('positionsOutside32Bits')]
    public function testCodecRejectsAPositionOutside32Bits(int $position): void
    {
        $failure = SnippetKeys::caught(
            static fn() => (new CursorCodec())->encode(new Cursor($position, SortDirection::Ascending)),
        );

        self::assertSame([\InvalidArgumentException::class, 'invalid cursor position'], [$failure::class, $failure->getMessage()]);
    }
}
