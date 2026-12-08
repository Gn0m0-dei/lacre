---
title: How it works
description: What a token is made of, and how small it gets.
---

A token is a header and a body, written as base64url text: the URL-safe alphabet of RFC 4648, with no `=` padding. Decoding accepts only that canonical text, so every token has exactly one text form. The [specification](https://github.com/Gn0m0-dei/lacre/blob/main/SPEC.md) gives every byte; this page shows the shape.

## The header

| Byte | Bits | Field                                                                        |
| ---- | ---- | ---------------------------------------------------------------------------- |
| 0    | 7-4  | version: `1`                                                                 |
| 0    | 3-2  | wire mode: `0` sign, `1` seal; `2` and `3` are reserved                      |
| 0    | 1    | expires flag (`0b10`)                                                        |
| 0    | 0    | padded flag (`0b01`)                                                         |
| 1    |      | key id, 0 to 255                                                             |
| 2    |      | codec id                                                                     |
| 3-6  |      | only when the expires flag is set: `expiresAt`, uint32, Unix time in seconds |

The header is 3 bytes, or 7 with an expiry, and it is authenticated in both modes. For example, `10 02 01` is sign, key 2, codec 1, no flags; `12 01 01 6955b93c` is sign, key 1, codec 1, expiring at 1767225660; `17 09 80 01020304` is seal, padded, key 9, codec `80`, expiring at `0x01020304`.

## The body

The payload is what the codec made of the value, padded when you ask for [constant length](/lacre/guides/constant-length/). The body depends on the mode:

| Mode | Body                                                                                                                        | Overhead |
| ---- | --------------------------------------------------------------------------------------------------------------------------- | -------- |
| sign | the payload, then the first 16 bytes of HMAC-SHA256 over the header and the payload                                         | 19 bytes |
| seal | a 12-byte random nonce, then the payload encrypted with AES-256-GCM and its 16-byte tag, with the header as associated data | 31 bytes |

The overhead counts the token bytes beyond the payload, with no expiry and no padding. The key that signs or seals is never the master key itself: lacre derives one subkey per master key, mode and [purpose](/lacre/guides/purposes/) with HKDF-SHA256. [Errors](/lacre/guides/errors/#the-order-of-the-checks) lists the order in which `decode` checks a token.

## How small

[`bench/sizes.ts`](https://github.com/Gn0m0-dei/lacre/blob/main/bench/sizes.ts) measures these lengths, in characters, on N sorted ids that a seeded generator draws without repetition from a catalog of M, with the `idSet` codec, a fixed demo key and no expiry or padding; regenerate the table from the repository root with:

```sh
vp run -r build && vp run --filter ./bench sizes
```

<!-- sizes:start -->

| Ids              | Comma list | JSON + base64url | gzip + base64url | lz-string | Sqids (obfuscation only) | lacre sign | lacre seal | Theoretical minimum |
| ---------------- | ---------- | ---------------- | ---------------- | --------- | ------------------------ | ---------- | ---------- | ------------------- |
| 10 of 10,000     | 48         | 67               | 80               | 53        | 35                       | 52         | 68         | 19                  |
| 50 of 100,000    | 292        | 392              | 228              | 237       | 198                      | 155        | 171        | 103                 |
| 200 of 1,000,000 | 1,376      | 1,838            | 860              | 987       | 945                      | 562        | 578        | 457                 |

<!-- sizes:end -->

The gzip and lz-string columns compress the JSON array. gzip adds an 18-byte header and trailer that a URL does not need, and its lengths come from the zlib bundled with Node, so another zlib build may give slightly different numbers. Sqids obfuscates the numbers and does not protect them: only the two lacre columns are authenticated. That costs a fixed overhead, 19 bytes of header and tag in a signed token and 31 in a sealed one, which adds a 12-byte random nonce; with the same options, the length of a sealed token depends only on its payload. For a handful of ids the overhead dominates: in the first row the comma list (48) and Sqids (35) are shorter than lacre sign (52), and lacre seal (68) is longer than the comma list, JSON + base64url (67), lz-string and Sqids. In the rows with 50 and 200 ids, both lacre columns are the shortest after the theoretical minimum, log2 C(M, N) / 6 rounded up: the number of base64url characters it takes to tell every set of N ids out of M apart, before any header, tag or nonce.

[`bench/latency.ts`](https://github.com/Gn0m0-dei/lacre/blob/main/bench/latency.ts) times `encode` and `decode` in both modes, and the subkey derivation and import on its own, on the set of 50 ids out of 100,000, and prints the mean time per operation; run it with `vp run -r build && vp run --filter ./bench latency`. Its timings vary from machine to machine, so they are not recorded here.
