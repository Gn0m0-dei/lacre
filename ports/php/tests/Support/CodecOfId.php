<?php

declare(strict_types=1);

namespace Lacre\Tests\Support;

use Lacre\Codec;
use Lacre\IdSetCodec;
use Lacre\Tests\Support\Doubles\RawCodec;

final readonly class CodecOfId
{
    public function __construct(public int $id, public bool $raw = false) {}

    /**
     * @return Codec<never, mixed>
     */
    public function codec(): Codec
    {
        return !$this->raw && $this->id === Known::SPEC_SECTION8_ID_SET_CODEC_ID ? new IdSetCodec() : new RawCodec($this->id);
    }
}
