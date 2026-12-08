<?php

declare(strict_types=1);

namespace Lacre\Internal;

use Lacre\Codec;
use Lacre\Decoded;
use Lacre\ExpiredException;
use Lacre\Keyring;
use Lacre\Mode;
use Lacre\TamperedException;
use Lacre\UnknownCodecException;

/**
 * @internal
 */
final class Envelope
{
    /**
     * @template T
     *
     * @param T $value
     * @param Codec<T, mixed> $codec
     * @param int|array<array-key, mixed>|null $pad
     * @param \Closure(): string $nonceSource
     */
    public static function encodeToken(
        Mode $mode,
        #[\SensitiveParameter]
        mixed $value,
        Codec $codec,
        #[\SensitiveParameter]
        Keyring $keys,
        string $purpose,
        ?int $expiresIn,
        int|array|null $pad,
        \Closure $nonceSource,
        int $now,
    ): string {
        $prepared = self::prepareEncode($mode, $value, $codec, $keys, $purpose, $expiresIn, $pad, $now);

        return self::finishEncode($prepared, $keys->resolve($prepared->keyId), $nonceSource);
    }

    /**
     * @template T
     *
     * @param array<array-key, Codec<never, T>> $codecs
     *
     * @return Decoded<T>
     */
    public static function decodeToken(
        Mode $mode,
        #[\SensitiveParameter]
        string $token,
        array $codecs,
        #[\SensitiveParameter]
        Keyring $keys,
        string $purpose,
        int $clockTolerance,
        int $now,
    ): Decoded {
        $prepared = self::prepareDecode($mode, $token, $codecs, $purpose, $clockTolerance);

        return self::finishDecode($prepared, $keys->resolve($prepared->header->keyId), $now);
    }

    /**
     * @template T
     *
     * @param T $value
     * @param Codec<T, mixed> $codec
     * @param int|array<array-key, mixed>|null $pad
     */
    public static function prepareEncode(
        Mode $mode,
        #[\SensitiveParameter]
        mixed $value,
        Codec $codec,
        #[\SensitiveParameter]
        Keyring $keys,
        string $purpose,
        ?int $expiresIn,
        int|array|null $pad,
        int $now,
    ): PreparedEncode {
        $wireMode = self::wireMode($mode);
        self::checkPurpose($purpose);
        $expiresAt = $expiresIn === null ? null : self::expiresAt($expiresIn, $now);
        $buckets = $pad === null ? null : Padding::buckets($pad);
        $codecId = self::checkedCodecId($codec->id());
        $keyId = Keys::checkedKeyId($keys->activeKeyId());
        $payload = $codec->encode($value);
        $header = new Header($wireMode, $keyId, $codecId, $buckets !== null, $expiresAt);

        return new PreparedEncode(
            $wireMode,
            $purpose,
            $keyId,
            $header->pack(),
            $buckets === null ? $payload : Padding::pad($payload, $buckets),
        );
    }

    /**
     * @param \Closure(): string $nonceSource
     */
    public static function finishEncode(
        #[\SensitiveParameter]
        PreparedEncode $prepared,
        #[\SensitiveParameter]
        ?string $lookup,
        \Closure $nonceSource,
    ): string {
        $subkey = Crypto::deriveSubkey(Keys::masterKey($lookup), $prepared->wireMode, $prepared->purpose);
        $body = match ($prepared->wireMode) {
            WireMode::Sign => $prepared->payload . Crypto::signTag($subkey, $prepared->header . $prepared->payload),
            WireMode::Seal => self::sealed($subkey, $prepared, $nonceSource),
        };

        return Base64Url::encode($prepared->header . $body);
    }

    /**
     * @template T
     *
     * @param array<array-key, Codec<never, T>> $codecs
     *
     * @return PreparedDecode<T>
     */
    public static function prepareDecode(
        Mode $mode,
        #[\SensitiveParameter]
        string $token,
        array $codecs,
        string $purpose,
        int $clockTolerance,
    ): PreparedDecode {
        $wireMode = self::wireMode($mode);
        self::checkPurpose($purpose);
        self::checkClockTolerance($clockTolerance);
        $allowed = self::allowedCodecs($codecs);
        $data = Base64Url::decode($token);

        return new PreparedDecode($wireMode, $purpose, $clockTolerance, $allowed, $data, Header::parse($data, $wireMode));
    }

    /**
     * @template T
     *
     * @param PreparedDecode<T> $prepared
     *
     * @return Decoded<T>
     */
    public static function finishDecode(
        #[\SensitiveParameter]
        PreparedDecode $prepared,
        #[\SensitiveParameter]
        ?string $lookup,
        int $now,
    ): Decoded {
        $header = $prepared->header;
        $subkey = Crypto::deriveSubkey(Keys::masterKey($lookup), $prepared->wireMode, $prepared->purpose);
        $length = $header->length();
        $body = self::opened(
            $prepared->wireMode,
            $subkey,
            substr($prepared->data, 0, $length),
            substr($prepared->data, $length),
        );
        if ($header->expiresAt !== null && $now - $header->expiresAt > $prepared->clockTolerance) {
            throw new ExpiredException();
        }
        $allowed = $prepared->allowed[$header->codecId] ?? null;
        if ($allowed === null) {
            throw new UnknownCodecException();
        }

        return new Decoded(
            $allowed->name,
            self::codecValue($allowed->codec, $header->padded ? Padding::unpad($body) : $body),
            $header->keyId,
            $header->expiresAt === null
                ? null
                : new \DateTimeImmutable(Format::TIMESTAMP_PREFIX . $header->expiresAt),
        );
    }

    /**
     * @param \Closure(): string $nonceSource
     */
    private static function sealed(
        #[\SensitiveParameter]
        string $subkey,
        #[\SensitiveParameter]
        PreparedEncode $prepared,
        \Closure $nonceSource,
    ): string {
        $nonce = $nonceSource();

        return $nonce . Crypto::seal($subkey, $nonce, $prepared->payload, $prepared->header);
    }

    private static function opened(
        WireMode $wireMode,
        #[\SensitiveParameter]
        string $subkey,
        #[\SensitiveParameter]
        string $header,
        #[\SensitiveParameter]
        string $rest,
    ): string {
        return match ($wireMode) {
            WireMode::Sign => self::verified($subkey, $header, $rest),
            WireMode::Seal => Crypto::open(
                $subkey,
                substr($rest, 0, Format::NONCE_BYTES),
                substr($rest, Format::NONCE_BYTES, -Format::GCM_TAG_BYTES),
                substr($rest, -Format::GCM_TAG_BYTES),
                $header,
            ),
        };
    }

    private static function verified(
        #[\SensitiveParameter]
        string $subkey,
        #[\SensitiveParameter]
        string $header,
        #[\SensitiveParameter]
        string $rest,
    ): string {
        $payload = substr($rest, 0, -Format::TAG_BYTES);
        if (!Crypto::tagMatches($subkey, $header . $payload, substr($rest, -Format::TAG_BYTES))) {
            throw new TamperedException();
        }

        return $payload;
    }

    /**
     * @template T
     *
     * @param Codec<never, T> $codec
     *
     * @return T
     */
    private static function codecValue(Codec $codec, #[\SensitiveParameter] string $payload): mixed
    {
        try {
            return $codec->decode($payload);
        } catch (\Throwable $failure) {
            throw new TamperedException($failure);
        }
    }

    private static function wireMode(Mode $mode): WireMode
    {
        return match ($mode) {
            Mode::Sign => WireMode::Sign,
            Mode::Seal => WireMode::Seal,
        };
    }

    private static function checkPurpose(string $purpose): void
    {
        $length = strlen($purpose);
        if (
            preg_match(Format::UTF8_PATTERN, $purpose) !== 1
            || $length < Format::MIN_PURPOSE_BYTES
            || $length > Format::MAX_PURPOSE_BYTES
        ) {
            throw new \ValueError(Messages::PURPOSE);
        }
    }

    private static function expiresAt(int $expiresIn, int $now): int
    {
        if (
            $expiresIn < Format::MIN_EXPIRES_IN
            || $now > Format::MAX_EXPIRY - $expiresIn
            || $now + $expiresIn < Format::MIN_EXPIRY
        ) {
            throw new \ValueError(Messages::EXPIRES_IN);
        }

        return $now + $expiresIn;
    }

    private static function checkClockTolerance(int $clockTolerance): void
    {
        if ($clockTolerance < Format::MIN_CLOCK_TOLERANCE) {
            throw new \ValueError(Messages::CLOCK_TOLERANCE);
        }
    }

    private static function checkedCodecId(int $codecId): int
    {
        if ($codecId < Format::MIN_CODEC_ID || $codecId > Format::MAX_CODEC_ID) {
            throw new \ValueError(Messages::CODEC_IDS);
        }

        return $codecId;
    }

    /**
     * @template T
     *
     * @param array<array-key, Codec<never, T>> $codecs
     *
     * @return array<int, AllowedCodec<T>>
     */
    private static function allowedCodecs(array $codecs): array
    {
        $allowed = [];
        foreach ($codecs as $name => $codec) {
            if (!$codec instanceof Codec) {
                throw new \TypeError(Messages::CODECS);
            }
            $codecId = self::checkedCodecId($codec->id());
            if (array_key_exists($codecId, $allowed)) {
                throw new \ValueError(Messages::DUPLICATE_CODEC_IDS);
            }
            $allowed[$codecId] = new AllowedCodec((string) $name, $codec);
        }

        return $allowed;
    }
}
