---
title: How it works
description: What a token is made of, how long it gets and how fast it is.
---

The [playground](/lacre/playground/) shows a real token with each part in its own color. These are the parts:

| Part           | Bytes    | What it is                                                             |
| -------------- | -------- | ---------------------------------------------------------------------- |
| Version        | 1        | Which format the token follows                                         |
| Random part    | 16       | New in every token, so the same value never gives the same token twice |
| Encrypted data | the rest | The value and its expiry, which nobody can read without the passphrase |
| Seal           | 16       | Breaks if anybody changes a single bit of the token                    |

It is all written as text that is safe in a URL.

## From the passphrase to the token

1. When you make the lacre object, it turns your passphrase into a key. This is slow on purpose, 600,000 rounds of PBKDF2, so that guessing passphrases is slow too. It happens once.
2. Each token gets its own key, made from that one, the random part and the purpose.
3. That key encrypts the value with AES-256-GCM, which also makes the seal.

All of it is standard cryptography, from each language's own library or a well-known one. The [specification](/lacre/specification/) has every byte.

## How long a token is

In characters, with no expiry, next to the same value as plain JSON in a URL, which anybody can read and change:

<!-- sizes:start -->

| Value                 | JSON, percent-encoded | JSON, in base64url | lacre token |
| --------------------- | --------------------- | ------------------ | ----------- |
| The filters of a grid | 345                   | 287                | 256         |
| A list of 10 UUIDs    | 453                   | 522                | 300         |
| A list of 50 UUIDs    | 2,253                 | 2,602              | 1,315       |
| A list of 10 integers | 82                    | 80                 | 95          |
| A list of 50 integers | 396                   | 392                | 295         |

<!-- sizes:end -->

- A token has at least 47 characters, so a very short value gets longer. In a list of UUIDs, each one takes 19 bytes in place of the 39 of JSON.
- An expiry adds 5 or 6 characters, and a purpose adds none.
- The standard for HTTP recommends that servers and browsers accept [addresses of at least 8,000 bytes](https://www.rfc-editor.org/rfc/rfc9110#section-4.1), but not every program does. If your links are long, try them where people will use them.

## How fast it is

On a laptop with an Apple M3 Pro and Node.js 22, making the object takes about 60 milliseconds, once. Sealing or opening the filters of a grid, or 50 UUIDs, takes 0.2 milliseconds or less.

To measure it on your computer, and to make the table again, run this in the [repository](https://github.com/Gn0m0-dei/lacre):

```sh
vp run -r build
vp run --filter ./bench latency
vp run --filter ./bench sizes
```
