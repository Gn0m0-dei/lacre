using System;

namespace Lacre;

internal delegate void NonceSource(Span<byte> nonce);
