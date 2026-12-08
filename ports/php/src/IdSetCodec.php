<?php

declare(strict_types=1);

namespace Lacre;

use Lacre\Internal\Format;
use Lacre\Internal\Messages;
use Lacre\Internal\Varint;

/**
 * The built-in idSet codec, id 1: a set of ids from 0 to 2^53 - 1, written sorted and without duplicates as LEB128
 * gaps. Decode returns the ids as an ascending list.
 *
 * @implements Codec<list<int>, list<int>>
 */
final class IdSetCodec implements Codec
{
    /**
     * Returns 1, the id of the built-in idSet codec.
     */
    #[\Override]
    public function id(): int
    {
        return Format::ID_SET_CODEC_ID;
    }

    /**
     * @param list<int> $value the ids, in any order; duplicates are removed. Keys are never read, so an array with other
     *                         keys is rejected: array_filter() and array_unique() keep the keys of the ids they keep,
     *                         so pass array_values() of the result, while array_flip() and array_fill_keys() put the
     *                         ids in the keys, so pass array_keys() of the result
     *
     * @throws \TypeError when the value is not a list or an element is not an int
     * @throws \ValueError when an id is outside 0 to 2^53 - 1
     */
    #[\Override]
    public function encode(#[\SensitiveParameter] mixed $value): string
    {
        if (!is_array($value)) {
            throw new \TypeError(Messages::IDS);
        }
        if (!array_is_list($value)) {
            throw new \TypeError(Messages::IDS_LIST);
        }
        $unique = [];
        foreach ($value as $id) {
            if (!is_int($id)) {
                throw new \TypeError(Messages::IDS);
            }
            if ($id < Format::MIN_ID || $id > Format::MAX_ID) {
                throw new \ValueError(Messages::IDS);
            }
            $unique[$id] = true;
        }
        ksort($unique);
        $payload = '';
        $next = 0;
        foreach (array_keys($unique) as $id) {
            $payload .= Varint::encode($id - $next);
            $next = $id + 1;
        }

        return $payload;
    }

    /**
     * @return list<int>
     *
     * @throws \UnexpectedValueException when the payload is not a canonical idSet payload
     */
    #[\Override]
    public function decode(#[\SensitiveParameter] string $payload): array
    {
        $ids = [];
        $next = 0;
        foreach (Varint::readAll($payload) as $gap) {
            $id = $next + $gap;
            if ($id > Format::MAX_ID) {
                throw new \UnexpectedValueException(Messages::ID_ABOVE_MAX);
            }
            $ids[] = $id;
            $next = $id + 1;
        }

        return $ids;
    }
}
