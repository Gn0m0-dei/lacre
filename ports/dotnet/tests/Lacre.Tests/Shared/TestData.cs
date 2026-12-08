using System.Collections.Generic;
using System.Threading;

namespace Lacre.Tests.Shared;

internal static class TestData
{
    internal static class SeededRandom
    {
        internal const int Seed = 0x6c616372;
        internal const int Cases = 1_000;
    }

    internal static class SpecSection2
    {
        internal const int QuantumLength = 4;
        internal const int RejectedRemainder = 1;
    }

    internal static class SpecSection9
    {
        internal const int TokenErrorKindCount = 6;
        internal const string Tampered = "lacre: invalid token";
        internal const string Expired = "lacre: token expired";
        internal const string UnknownKey = "lacre: unknown key";
        internal const string UnknownCodec = "lacre: codec not allowed";
        internal const string Version = "lacre: unsupported token version";
        internal const string PaddingOverflow = "lacre: payload larger than the largest padding bucket";
    }

    internal static class SpecSection8
    {
        internal const long MaxId = 9_007_199_254_740_991L;
        internal const long AboveMaxId = 9_007_199_254_740_992L;
        internal const int VarintMaxBytes = 8;
        internal const int MaxIdBits = 53;
        internal const byte IdSetId = 1;
        internal const byte BytesId = 2;
        internal const byte LastApplicationCodecId = 0xff;

        internal static readonly IReadOnlyList<(string Name, long Value, string Hex)> Varints =
        [
            ("spec-section8-zero", 0L, "00"),
            ("spec-section8-127", 127L, "7f"),
            ("spec-section8-128", 128L, "8001"),
            ("spec-section8-max-id", MaxId, "ffffffffffffff0f"),
        ];

        internal static readonly IReadOnlyList<(string Name, long Value, int Length)> TypeScriptSizeBoundaryIds =
        [
            ("typescript-size-boundary-0", 0L, 1),
            ("typescript-size-boundary-1", 1L, 1),
            ("typescript-size-boundary-2", 2L, 1),
            ("typescript-size-boundary-127", 127L, 1),
            ("typescript-size-boundary-128", 128L, 2),
            ("typescript-size-boundary-129", 129L, 2),
            ("typescript-size-boundary-16383", 16_383L, 2),
            ("typescript-size-boundary-16384", 16_384L, 3),
            ("typescript-size-boundary-1e6", 1_000_000L, 3),
            ("typescript-size-boundary-2-pow-32", 4_294_967_296L, 5),
            ("typescript-size-boundary-2-pow-40", 1_099_511_627_776L, 6),
        ];

        internal static readonly IReadOnlyList<long> PayloadCodecsUnsortedIds = [12L, 87L, 5L, 12L];

        internal static readonly IReadOnlyList<(string Name, long[] Ids, string Hex)> IdSetEncodings =
        [
            ("payload-codecs-spec-unsorted-with-duplicate", [.. PayloadCodecsUnsortedIds], "05064a"),
            ("payload-codecs-spec-sorted", [5L, 12L, 87L], "05064a"),
            ("payload-codecs-spec-empty-set", [], ""),
            ("spec-section8-max-id", [MaxId], "ffffffffffffff0f"),
            ("spec-section8-zero-then-max-id", [0L, MaxId], "00feffffffffffff0f"),
        ];

        internal static readonly IReadOnlyList<(string Name, string Hex, long[] Ids)> IdSetDecodings =
        [
            ("payload-codecs-spec-sorted", "05064a", [5L, 12L, 87L]),
            ("payload-codecs-spec-empty-set", "", []),
            ("spec-section8-max-id", "ffffffffffffff0f", [MaxId]),
            ("spec-section8-zero-then-max-id", "00feffffffffffff0f", [0L, MaxId]),
        ];

        internal static readonly IReadOnlyList<(string Name, string Hex, string Message)> VarintRejections =
        [
            ("payload-codecs-spec-non-minimal", "8500", CodecMessages.NonMinimalVarint),
            ("spec-section8-non-minimal-three-bytes", "808000", CodecMessages.NonMinimalVarint),
            ("spec-section8-non-minimal-after-a-complete-varint", "058500", CodecMessages.NonMinimalVarint),
            ("payload-codecs-spec-truncated", "80", CodecMessages.TruncatedVarint),
            ("typescript-truncated-after-an-id", "05ff", CodecMessages.TruncatedVarint),
            ("spec-section8-nine-bytes-above-max-at-byte-8", "ffffffffffffffff01", CodecMessages.InvalidVarint),
            ("typescript-nine-bytes-worth-2-pow-56", "808080808080808001", CodecMessages.InvalidVarint),
            ("typescript-nine-bytes-ending-in-00-invalid-at-byte-9", "808080808080808000", CodecMessages.InvalidVarint),
            ("typescript-nine-continuation-bytes-invalid-at-byte-9", "808080808080808080", CodecMessages.InvalidVarint),
            ("format-v1-eleven-bytes-wrapping-reader", "8080808080808080808001", CodecMessages.InvalidVarint),
            ("typescript-above-max-at-byte-8-before-the-input-ends", "ffffffffffffff90", CodecMessages.InvalidVarint),
            ("typescript-eight-continuation-bytes-at-max-are-truncated", "ffffffffffffff8f", CodecMessages.TruncatedVarint),
            ("typescript-eight-bytes-2-pow-53", "8080808080808010", CodecMessages.InvalidVarint),
            ("typescript-eight-bytes-2-pow-53-plus-2-pow-49-minus-1", "ffffffffffffff10", CodecMessages.InvalidVarint),
            ("python-eight-continuation-bytes-above-max", "ffffffffffffffff", CodecMessages.InvalidVarint),
        ];

        internal static readonly IReadOnlyList<(string Name, string Hex, string Message)> RunningIdRejections =
        [
            ("typescript-running-id-above-max", "ffffffffffffff0f00", CodecMessages.IdAboveMax),
            ("spec-section8-running-sum-above-max", "05ffffffffffffff0f", CodecMessages.IdAboveMax),
        ];

        internal static readonly IReadOnlyList<(string Name, long[] Ids)> IdArgumentRejections =
        [
            ("spec-section91-minus-one", [-1L]),
            ("spec-section91-2-pow-53", [AboveMaxId]),
            ("spec-section91-2-pow-53-after-valid-ids", [5L, AboveMaxId, 12L]),
            ("spec-section91-long-min", [long.MinValue]),
            ("spec-section91-long-max", [long.MaxValue]),
        ];

        internal static readonly IReadOnlyList<(string Name, string Hex)> BytesPayloads =
        [
            ("spec-section8-empty-sequence", ""),
            ("spec-section8-zero-byte", "00"),
            ("spec-section8-marker-then-zero", "8000"),
            ("spec-section8-idset-payload-bytes", "05064a"),
        ];
    }

    internal static class SpecSection4
    {
        internal const int MasterKeyLength = 32;
        internal const int SubkeyLength = 32;

        internal static readonly IReadOnlyList<byte> KeyIds = [0, 128, 255];
    }

    internal static class SpecSection5
    {
        internal const byte WireSign = 0;
        internal const byte WireSeal = 1;
        internal const int TagLength = 16;
        internal const int NonceLength = 12;
    }

    internal static class SpecSection10
    {
        internal const string MasterKey = "000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f";
        internal const string Purpose = "favorites";
        internal const string PurposeHex = "6661766f7269746573";
        internal const string Payload = "05064a";
        internal const string SignInfo = "6c616372652d7631" + "00" + "00" + "6661766f7269746573";
        internal const string SealInfo = "6c616372652d7631" + "00" + "01" + "6661766f7269746573";
        internal const string SignSubkey = "8937be97a61139c76d3a1747b3e359b5c19c4b0c43578e70e54e0834a7b1c24d";
        internal const string SealSubkey = "7c8573634da479186af825bbd13f4dac8c43b902db67e1ab3018e53183a184b1";
        internal const string SignInput = "100101" + "05064a";
        internal const string SignHmac = "a7a3ef465c8fe4aec8ba7fe84cbb8c74ce2dde676547f61d39fadc76e0dd72af";
        internal const string SignTag = "a7a3ef465c8fe4aec8ba7fe84cbb8c74";
        internal const string SealHeader = "140101";
        internal const string SealNonce = "000102030405060708090a0b";
        internal const string SealCiphertext = "f0c722";
        internal const string SealGcmTag = "b90a34e63a267e75d0d52e68b0f84081";
        internal const string SealBody = "f0c722" + "b90a34e63a267e75d0d52e68b0f84081";
        internal const byte KeyId = 1;
        internal const string SignToken = "EAEBBQZKp6PvRlyP5K7Iun_oTLuMdA";
        internal const string SealToken = "FAEBAAECAwQFBgcICQoL8MciuQo05jomfnXQ1S5osPhAgQ";

        internal static readonly IReadOnlyList<long> Ids = [5L, 12L, 87L];

        internal static readonly IReadOnlyList<(string Name, string Tag)> RejectedSignTags =
        [
            ("plan-4.3-last-byte-differs", "a7a3ef465c8fe4aec8ba7fe84cbb8c75"),
            ("spec-section5-first-byte-differs", "a6a3ef465c8fe4aec8ba7fe84cbb8c74"),
            ("plan-4.3-fifteen-byte-prefix", "a7a3ef465c8fe4aec8ba7fe84cbb8c"),
            ("plan-4.3-seventeen-bytes", "a7a3ef465c8fe4aec8ba7fe84cbb8c74" + "00"),
            ("spec-section5-empty-tag", ""),
            ("spec-section10-full-hmac-is-not-the-tag", "a7a3ef465c8fe4aec8ba7fe84cbb8c74ce2dde676547f61d39fadc76e0dd72af"),
        ];

        internal static readonly IReadOnlyList<(string Name, string Signed)> OtherSignInputs =
        [
            ("spec-section3-changed-codec-id", "100102" + "05064a"),
            ("spec-section5-changed-payload", "100101" + "05064b"),
            ("spec-section5-payload-removed", "100101"),
        ];

        internal static readonly IReadOnlyList<(string Name, string Subkey, string Nonce, string Body, string Header)> TamperedSeals =
        [
            ("spec-section5-gcm-tag-last-byte-differs", SealSubkey, SealNonce, "f0c722" + "b90a34e63a267e75d0d52e68b0f84080", SealHeader),
            ("spec-section5-flipped-ciphertext-bit", SealSubkey, SealNonce, "f1c722" + "b90a34e63a267e75d0d52e68b0f84081", SealHeader),
            ("spec-section5-header-is-the-aad", SealSubkey, SealNonce, SealBody, "140102"),
            ("spec-section5-nonce-differs", SealSubkey, "000102030405060708090a0c", SealBody, SealHeader),
            ("spec-section4-sign-subkey-never-opens-a-seal", SignSubkey, SealNonce, SealBody, SealHeader),
            ("spec-section5-tag-without-its-ciphertext", SealSubkey, SealNonce, "b90a34e63a267e75d0d52e68b0f84081", SealHeader),
        ];
    }

    internal static class Rfc5869TestCase3
    {
        internal const string Ikm = "0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b0b";
        internal const int IkmLength = 22;
        internal const string Info = "";
        internal const string OkmFirst32Bytes = "8da4e775a563c18f715f802a063c5a31b8a11f5c5ee1879ec3454e5f3c738d2d";
    }

    internal static class Rfc4231TestCase2
    {
        internal const string Key = "4a656665";
        internal const string Data = "7768617420646f2079612077616e7420" + "666f72206e6f7468696e673f";
        internal const string HmacSha256First16Bytes = "5bdcc146bf60754e6a042426089575c7";
    }

    internal static class PlanTask43
    {
        internal const int ModeSign = 1;
        internal const int ModeSeal = 2;
        internal const byte ActiveKeyId = 1;
        internal const byte RetiredKeyId = 2;
        internal const byte AbsentKeyId = 9;
        internal const byte MissingActiveKeyId = 3;
        internal const string ActiveMasterKey = "bd2327f66dfbabdca914a107bb21e778f7360e79cf88caecd76be6862dcba349";
        internal const string RetiredMasterKey = "61807d505ee2b48b58d8b1a85c9604de02cdcc2051ac17d4b245b5dfada4fdd0";
        internal const string KeysParameter = "keys";
        internal const string ActiveKeyIdParameter = "activeKeyId";
        internal const string KeyringJson = "{\"ActiveKeyId\":1}";
        internal const string DebuggerDisplay = "ActiveKeyId = {ActiveKeyId}";
        internal const string ApplicationName = "orders";
        internal const string ApplicationJson = "{\"Keys\":{\"ActiveKeyId\":1},\"Name\":\"orders\"}";
        internal const string KeyringListJson = "[{\"ActiveKeyId\":1},{\"ActiveKeyId\":1}]";
        internal const string FieldHolderJson = "{\"Keys\":{\"ActiveKeyId\":1}}";
        internal const string ApplicationRecordText = "Application { Keys = Lacre.StaticKeyring, Name = orders }";
        internal const string KeyringText = "Lacre.StaticKeyring";
        internal const int Lesson34SubkeyLength = 31;
        internal const int Lesson34ShortNonceLength = 11;
        internal const int ShortMasterKeyLength = 31;
        internal const string RecordEqualityContract = "EqualityContract";
        internal const string RecordCloneMethod = "<Clone>$";

        internal static readonly IReadOnlyList<string> StaticKeyringPublicMembers =
            [".ctor", "ActiveKeyId", "get_ActiveKeyId", "Resolve", "ResolveAsync"];

        internal static readonly IReadOnlyList<(string Name, int Length)> WrongMasterKeyLengths =
        [
            ("spec-section91-empty", 0),
            ("spec-section91-31-bytes", ShortMasterKeyLength),
            ("spec-section91-33-bytes", 33),
            ("spec-section91-64-bytes", 64),
        ];
    }

    internal static class CodecMessages
    {
        internal const string InvalidVarint = "lacre: invalid varint";
        internal const string NonMinimalVarint = "lacre: non-minimal varint";
        internal const string TruncatedVarint = "lacre: truncated varint";
        internal const string IdAboveMax = "lacre: id above 2^53 - 1";
    }

    internal static class ArgumentMessages
    {
        internal const string Mode = "lacre: mode must be Mode.Sign or Mode.Seal";
        internal const string Purpose = "lacre: purpose must be well-formed Unicode of 1 to 255 UTF-8 bytes";
        internal const string CodecId = "lacre: codec ids must be integers from 1 to 255";
        internal const string ExpiresIn = "lacre: expiresIn must be a positive whole number of seconds within 32-bit time";
        internal const string ClockTolerance = "lacre: clockTolerance must be a non-negative whole number of seconds";
        internal const string DuplicateCodecs = "lacre: two allowed codecs share the same id";
        internal const string KeyId = "lacre: key ids must be integers from 0 to 255";
        internal const string MasterKey = "lacre: master keys must be 32 bytes";
        internal const string ActiveKey = "lacre: the active key must be in the keyring";
        internal const string Id = "lacre: ids must be integers from 0 to 2^53 - 1";
        internal const string Pad = "lacre: pad must be one or more whole byte sizes from 1 to 65536";
        internal const string CodecOutput = "lacre: a codec must encode its value to bytes";
    }

    internal static class PlanTask45Parameters
    {
        internal const string Mode = "mode";
        internal const string Purpose = "purpose";
        internal const string ExpiresIn = "expiresIn";
        internal const string ClockTolerance = "clockTolerance";
        internal const string Codec = "codec";
        internal const string Codecs = "codecs";
        internal const string Token = "token";
        internal const string Value = "value";
    }

    internal static class PlanTask45Api
    {
        internal const string GenericValue = "TValue";
        internal const string KeyIdSuffix = "KeyId";
        internal const string CodecIdName = "Id";
        internal const string ParameterlessConstructor = ".ctor()";
        internal const string ActiveKeyIdProperty = "Byte ActiveKeyId { get; }";
        internal const string ResolveMethod = "Byte[]? Resolve(Byte keyId)";
        internal const string ResolveAsyncMethod = "ValueTask<Byte[]?> ResolveAsync(Byte keyId, CancellationToken cancellationToken)";

        internal static readonly IReadOnlyList<string> LacreTokenMethods =
        [
            "Decoded<TValue> Decode<TValue>(String token, IReadOnlyDictionary<String, IDecoder<TValue>> codecs, Mode mode, IKeyring keys, "
                + "String purpose, TimeSpan clockTolerance = default)",
            "String Encode<TValue>(TValue value, ICodec<TValue> codec, Mode mode, IKeyring keys, String purpose, TimeSpan? expiresIn = null, "
                + "IReadOnlyCollection<Int32>? pad = null)",
            "ValueTask<String> EncodeAsync<TValue>(TValue value, ICodec<TValue> codec, Mode mode, IAsyncKeyring keys, String purpose, "
                + "TimeSpan? expiresIn = null, IReadOnlyCollection<Int32>? pad = null, CancellationToken cancellationToken = default)",
            "ValueTask<Decoded<TValue>> DecodeAsync<TValue>(String token, IReadOnlyDictionary<String, IDecoder<TValue>> codecs, Mode mode, "
                + "IAsyncKeyring keys, String purpose, TimeSpan clockTolerance = default, CancellationToken cancellationToken = default)",
        ];

        internal static readonly IReadOnlyDictionary<string, IReadOnlyList<string>> ExportedMembers = new Dictionary<string, IReadOnlyList<string>>
        {
            ["Lacre.Codecs"] = ["ICodec<Byte[]> Bytes { get; }", "ICodec<IReadOnlyList<Int64>> IdSet { get; }"],
            ["Lacre.Decoded`1"] =
            [
                ".ctor(String Codec, TValue Value, Byte KeyId, DateTimeOffset? ExpiresAt)",
                "String Codec { get; init; }",
                "TValue Value { get; init; }",
                "Byte KeyId { get; init; }",
                "DateTimeOffset? ExpiresAt { get; init; }",
                "Void Deconstruct(out String Codec, out TValue Value, out Byte KeyId, out DateTimeOffset? ExpiresAt)",
                "Decoded<TValue> <Clone>$()",
                "Boolean Equals(Decoded<TValue>? other)",
                "Boolean Equals(Object? obj)",
                "Int32 GetHashCode()",
                "String ToString()",
                "Boolean op_Equality(Decoded<TValue>? left, Decoded<TValue>? right)",
                "Boolean op_Inequality(Decoded<TValue>? left, Decoded<TValue>? right)",
            ],
            ["Lacre.ExpiredException"] = [ParameterlessConstructor],
            ["Lacre.IAsyncKeyring"] = [ActiveKeyIdProperty, ResolveAsyncMethod],
            ["Lacre.ICodec`1"] = ["Byte[] Encode(TValue value)"],
            ["Lacre.IDecoder`1"] = ["Byte Id { get; }", "TValue Decode(ReadOnlySpan<Byte> payload)"],
            ["Lacre.IKeyring"] = [ActiveKeyIdProperty, ResolveMethod],
            ["Lacre.LacreException"] = [],
            ["Lacre.LacreToken"] = LacreTokenMethods,
            ["Lacre.Mode"] = ["Mode Sign = 1", "Mode Seal = 2", "Int32 value__"],
            ["Lacre.PaddingOverflowException"] = [ParameterlessConstructor],
            ["Lacre.StaticKeyring"] =
            [
                ".ctor(Byte activeKeyId, IReadOnlyDictionary<Byte, Byte[]> keys)",
                ActiveKeyIdProperty,
                ResolveMethod,
                ResolveAsyncMethod,
            ],
            ["Lacre.TamperedException"] = [ParameterlessConstructor],
            ["Lacre.UnknownCodecException"] = [ParameterlessConstructor],
            ["Lacre.UnknownKeyException"] = [ParameterlessConstructor],
            ["Lacre.VersionException"] = [ParameterlessConstructor],
        };

        internal static readonly IReadOnlyList<string> RequiredParameters = ["value", "codec", "token", "codecs", "mode", "keys", "purpose"];

        internal static readonly IReadOnlyList<string> NullDefaultParameters = ["expiresIn", "pad"];

        internal static readonly IReadOnlyList<string> ZeroDefaultParameters = ["clockTolerance", "cancellationToken"];

        internal static readonly IReadOnlyList<string> ForbiddenParameterNames = ["now", "nonce", "nonceSource", "clock"];

        internal static readonly IReadOnlyList<(string Name, string Type)> DecodedProperties =
        [
            ("Codec", "String"),
            ("ExpiresAt", "DateTimeOffset?"),
            ("KeyId", "Byte"),
            ("Value", "TValue"),
        ];
    }

    internal static class SpecSection91
    {
        internal const int ModeBelowSign = 0;
        internal const int ModeAboveSeal = 3;
        internal const int NegativeMode = -1;
        internal const int ShortestPurposeBytes = 1;
        internal const int LongestPurposeBytes = 255;
        internal const int FirstRejectedPurposeBytes = 256;
        internal const int TwoByteWidth = 2;
        internal const int ThreeByteWidth = 3;
        internal const int FourByteWidth = 4;
        internal const string OneByteCharacter = "a";
        internal const string TwoByteCharacter = "\u00F1";
        internal const string ThreeByteCharacter = "\u20AC";
        internal const string FourByteCharacter = "\U0001F516";
        internal const string ReplacementCharacter = "\uFFFD";
        internal const string LoneHighSurrogate = "\uD800";
        internal const string LoneLowSurrogateInside = "fav\uDFFFs";
        internal const string LoneHighSurrogateAtTheEnd = "favorites\uD83D";
        internal const string ReversedSurrogatePair = "\uDD16\uD83D";
        internal const long OneSecond = 1L;
        internal const long MinusOneSecond = -1L;
        internal const long OneTick = 1L;
        internal const long FractionalExpiresInMilliseconds = 1_500L;
        internal const long FractionalClockToleranceMilliseconds = 500L;
        internal const long FirstExpiresAtPast32Bits = 4_294_967_296L;
        internal const string LastExpiresAtHex = "ffffffff";
        internal const long BeforeTheEpochNow = -2L;
        internal const long OneSecondBeforeTheEpoch = -1L;
        internal const long EpochExpiresAt = 0L;
        internal const string EpochExpiresAtHex = "00000000";
        internal const long OneSecondAfterNow = 1_767_225_601L;
        internal const string OneSecondAfterNowHex = "6955b901";
        internal const byte ReservedCodecId = 0;
        internal const string NotATokenText = "!!!!";
        internal const int UnderstatedCodecCount = 1;
        internal const int OverstatedCodecCount = 3;
    }

    internal static class Base64
    {
        internal const string UrlAlphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
        internal const string LenientDecoderCharacters = "=+/ \n\r\t\0\uFF19\u212A";

        internal static readonly IReadOnlyList<(string Name, string Text, byte[] Data)> Rfc4648Section10 =
        [
            ("rfc4648-section10-empty", "", []),
            ("rfc4648-section10-f", "Zg", [0x66]),
            ("rfc4648-section10-fo", "Zm8", [0x66, 0x6f]),
            ("rfc4648-section10-foo", "Zm9v", [0x66, 0x6f, 0x6f]),
            ("rfc4648-section10-foob", "Zm9vYg", [0x66, 0x6f, 0x6f, 0x62]),
            ("rfc4648-section10-fooba", "Zm9vYmE", [0x66, 0x6f, 0x6f, 0x62, 0x61]),
            ("rfc4648-section10-foobar", "Zm9vYmFy", [0x66, 0x6f, 0x6f, 0x62, 0x61, 0x72]),
        ];

        internal static readonly IReadOnlyList<(string Name, string Text, byte[] Data)> CanonicalAccepted =
        [
            ("spec-section2-empty-text", "", []),
            ("rfc4648-section5-underscore-is-63", "_w", [0xff]),
            ("rfc4648-section5-hyphen-is-62", "-w", [0xfb]),
            ("rfc4648-section5-alphabet-bounds", "AZaz09-_", [0x01, 0x96, 0xb3, 0xd3, 0xdf, 0xbf]),
        ];

        internal static readonly IReadOnlyList<(string Name, string Text, bool Canonical)> CanonicalShape =
        [
            ("spec-section2-comma-below-hyphen", ",AAA", false),
            ("spec-section2-dot-above-hyphen", ".AAA", false),
            ("spec-section2-slash-below-digits", "/AAA", false),
            ("spec-section2-colon-above-digits", ":AAA", false),
            ("spec-section2-at-sign-below-upper", "@AAA", false),
            ("spec-section2-bracket-above-upper", "[AAA", false),
            ("spec-section2-caret-below-underscore", "^AAA", false),
            ("spec-section2-backtick-above-underscore", "`AAA", false),
            ("spec-section2-brace-above-lower", "{AAA", false),
            ("spec-section2-high-character", "\u0080AAA", false),
            ("spec-section2-fullwidth-digit-nine", "\uFF19AAA", false),
            ("spec-section2-inner-plus", "AA+A", false),
            ("spec-section2-inner-space", "AA A", false),
            ("spec-section2-trailing-padding", "AAA=", false),
            ("spec-section2-trailing-line-feed", "AAA\n", false),
            ("spec-section2-length-zero", "", true),
            ("spec-section2-length-one", "A", false),
            ("spec-section2-length-two", "AA", true),
            ("spec-section2-length-three", "AAA", true),
            ("spec-section2-length-four", "AAAA", true),
            ("spec-section2-length-five", "AAAAA", false),
            ("rfc4648-section5-alphabet-bounds", "AZaz09-_", true),
        ];

        internal static readonly IReadOnlyList<(string Name, string Text)> SpecSection2Rejected =
        [
            ("spec-section2-padding", "Zg=="),
            ("spec-section2-single-padding", "Zm8="),
            ("spec-section2-non-zero-four-trailing-bits", "Zh"),
            ("spec-section2-non-zero-two-trailing-bits", "Zm9"),
            ("spec-section2-length-one", "Z"),
            ("spec-section2-length-five", "Zm9vY"),
            ("spec-section2-trailing-line-feed", "Zm9v\n"),
            ("spec-section2-trailing-crlf", "Zm9v\r\n"),
            ("spec-section2-leading-tab", "\tZm9v"),
            ("spec-section2-inner-space", "Zm 9v"),
            ("spec-section2-trailing-line-feed-length-four", "Zm8\n"),
            ("spec-section2-trailing-carriage-return-length-three", "Zg\r"),
            ("spec-section2-inner-carriage-return-length-four", "Z\rm8"),
            ("spec-section2-standard-plus", "+w"),
            ("spec-section2-standard-slash", "/w"),
            ("spec-section2-fullwidth-digit-nine", "Zm\uFF19v"),
            ("spec-section2-kelvin-sign", "\u212Aw"),
            ("spec-section2-nul", "Zm8\0"),
        ];
    }

    internal static class SpecSection1
    {
        internal const int BitsPerByte = 8;
        internal const long MillisecondsPerSecond = 1_000L;
    }

    internal static class SpecSection7
    {
        internal const long MaxRequiredToleranceSeconds = 4_294_967_295L;
        internal const long MaxExpiresAt = 4_294_967_295L;
        internal const long MaxExpiresAtPlusMaxTolerance = 8_589_934_590L;
    }

    internal static class SpecSection11
    {
        internal const string VectorFileMetadata = "VectorFile";
        internal const int FileVersion = 1;
        internal const int PositiveVectorMinimum = 14;
        internal const int NegativeVectorMinimum = 37;
        internal const string Sign = "sign";
        internal const string Seal = "seal";
        internal const string IdSet = "idSet";
        internal const string Bytes = "bytes";
        internal const string TamperedError = "TamperedError";
        internal const string ExpiredError = "ExpiredError";
        internal const string UnknownKeyError = "UnknownKeyError";
        internal const string UnknownCodecError = "UnknownCodecError";
        internal const string VersionError = "VersionError";
        internal const string NoAllowedCodecs = "no-allowed-codecs";
        internal const string SignIdSetKey2 = "sign-idset-key-2";
        internal const int MasterKeyHexLength = 64;
        internal const int NonceHexLength = 24;
    }

    internal static class PlanTask45
    {
        internal const long Now = 1_767_225_600L;
        internal const long LifetimeSeconds = 3_600L;
        internal const long ToleranceSeconds = 10L;
        internal const long LongestLifetimeFromNowSeconds = 2_527_741_695L;
        internal const string LongestLifetimeHeader = "120101ffffffff";
        internal const long ShortestLifetimeSeconds = 1L;
        internal const long HoursAgo = 2L;
        internal const byte SignBothFlags = 0x13;
        internal const byte SealBothFlags = 0x17;
        internal const byte VersionTwoSign = 0x20;
        internal const byte LastByteFlip = 0x01;
        internal const byte AppendedByte = 0x00;
        internal const byte ApplicationCodecId = 0x80;
        internal const byte RotatedKeyId = 2;
        internal const byte AbsentKeyId = 3;
        internal const int CodecIdIndex = 2;
        internal const int NonceOffset = 3;
        internal const string FavoritesCodec = "favorites";
        internal const string FilesCodec = "files";
        internal const string CurrentCodec = "current";
        internal const string LegacyCodec = "legacy";
        internal const string CursorCodec = "cursor";
        internal const string BytesInput = "00ff10";
        internal const string ApplicationPayload = "2a2a2a2a";
        internal const string NonMinimalVarint = "8500";
        internal const string ResolverFailure = "key store unreachable";
        internal const string ResolverFailureCause = "key store timed out";
        internal const string CodecFailure = "cursor: offset out of range";
        internal const string UnreadableActiveKeyId = "active key id unreadable";
        internal const string StepNineMethod = "DecodePayload";
        internal const long ClockWindowStartMilliseconds = 600L;
        internal const long ClockWindowEndMilliseconds = 800L;
        internal const int ClockPollMilliseconds = 2;
        internal const int ClockAttempts = 5;
        internal const long ResolverDelayPastTheSecondMilliseconds = 100L;

        internal static readonly IReadOnlyList<int> Buckets = [16, 32];

        internal static readonly IReadOnlyList<(string Name, bool Expires, bool Padded)> FlagCombinations =
        [
            ("spec-section3-no-flag", false, false),
            ("spec-section3-expires-flag", true, false),
            ("spec-section3-padded-flag", false, true),
            ("spec-section3-expires-and-padded-flags", true, true),
        ];
    }

    internal static class PlanTask46
    {
        internal const int CancellationTimeoutMilliseconds = 10_000;
        internal const string EnvelopeEncodeTokenAsync = "plan-4.6-envelope-encode-token-async";
        internal const string EnvelopeDecodeTokenAsync = "plan-4.6-envelope-decode-token-async";
        internal const string LacreTokenEncodeAsync = "plan-4.6-lacre-token-encode-async";
        internal const string LacreTokenDecodeAsync = "plan-4.6-lacre-token-decode-async";
        internal const string SynchronousThrow = "plan-4.6-thrown-synchronously-from-a-non-async-resolve-async";
        internal const string ThrowAfterYield = "plan-4.6-thrown-after-await-task-yield";
        internal const string FaultedResult = "plan-4.6-a-value-task-from-exception";
        internal const string ResolverCancellation = "lesson-16-cancellation";

        internal static readonly CancellationToken AlreadyCancelled = new(canceled: true);
    }

    internal static class SpecSection3
    {
        internal const int Version = 1;
        internal const int VersionShift = 4;
        internal const int ModeShift = 2;
        internal const int ExpiresFlag = 0b10;
        internal const int PaddedFlag = 0b01;
        internal const int BaseHeaderLength = 3;
        internal const int ExpiringHeaderLength = 7;
        internal const int ExpiryLength = 4;
        internal const int SignOverhead = 19;
        internal const int SealOverhead = 31;
        internal const byte BodyFill = 0xff;
        internal const string SignHeader = "100201";
        internal const string SealHeader = "140201";
        internal const byte SampleKeyId = 2;
        internal const byte SampleCodecId = 1;

        internal static readonly IReadOnlyList<(string Name, string Hex, byte WireMode, byte KeyId, byte CodecId, bool Padded, uint? ExpiresAt)> Examples =
        [
            ("spec-section3-sign-key-2-codec-1", "100201", SpecSection5.WireSign, 2, 1, false, null),
            ("spec-section3-sign-expiring-at-1767225660", "1201016955b93c", SpecSection5.WireSign, 1, 1, false, 1_767_225_660u),
            ("spec-section3-seal-padded-key-9-codec-80", "17098001020304", SpecSection5.WireSeal, 9, 0x80, true, 0x01020304u),
            ("spec-section3-expiry-zero", "12010100000000", SpecSection5.WireSign, 1, 1, false, 0u),
            ("spec-section3-expiry-2-pow-32-minus-1", "120101ffffffff", SpecSection5.WireSign, 1, 1, false, uint.MaxValue),
            ("spec-section3-seal-no-flags", "140201", SpecSection5.WireSeal, 2, 1, false, null),
            ("spec-section3-sign-padded", "110201", SpecSection5.WireSign, 2, 1, true, null),
        ];

        internal static readonly IReadOnlyList<(string Name, string Header, byte WireMode, int MinimumLength)> Shapes =
        [
            ("spec-section7-sign", "100201", SpecSection5.WireSign, BaseHeaderLength + SpecSection5.TagLength),
            ("spec-section7-sign-padded", "110201", SpecSection5.WireSign, BaseHeaderLength + SpecSection5.TagLength),
            ("spec-section7-sign-expires", "1202016955b93c", SpecSection5.WireSign, ExpiringHeaderLength + SpecSection5.TagLength),
            ("spec-section7-sign-expires-padded", "1302016955b93c", SpecSection5.WireSign, ExpiringHeaderLength + SpecSection5.TagLength),
            ("spec-section7-seal", "140201", SpecSection5.WireSeal, BaseHeaderLength + SpecSection5.NonceLength + SpecSection5.TagLength),
            ("spec-section7-seal-padded", "150201", SpecSection5.WireSeal, BaseHeaderLength + SpecSection5.NonceLength + SpecSection5.TagLength),
            ("spec-section7-seal-expires", "1602016955b93c", SpecSection5.WireSeal, ExpiringHeaderLength + SpecSection5.NonceLength + SpecSection5.TagLength),
            ("spec-section7-seal-expires-padded", "1702016955b93c", SpecSection5.WireSeal, ExpiringHeaderLength + SpecSection5.NonceLength + SpecSection5.TagLength),
        ];

        internal static readonly IReadOnlyList<(string Name, string Hex, byte WireMode)> Tampered =
        [
            ("spec-section7-empty-token", "", SpecSection5.WireSign),
            ("spec-section7-empty-token-as-seal", "", SpecSection5.WireSeal),
            ("plan-4.4-sign-of-18-bytes", "100201" + "ffffffffffffffffffffffffffffff", SpecSection5.WireSign),
            ("plan-4.4-seal-of-30-bytes", "140201" + "ffffffffffffffffffffffffffffffffffffffffffffffffffffff", SpecSection5.WireSeal),
            ("plan-4.4-expiring-sign-of-22-bytes", "1202016955b93c" + "ffffffffffffffffffffffffffffff", SpecSection5.WireSign),
            ("lesson-51-seal-header-and-nonce-only", "140201" + "ffffffffffffffffffffffff", SpecSection5.WireSeal),
            ("lesson-51-expiring-seal-header-and-nonce-only", "1602016955b93c" + "ffffffffffffffffffffffff", SpecSection5.WireSeal),
            ("spec-section7-header-only-sign", "100201", SpecSection5.WireSign),
            ("spec-section7-first-byte-only-sign", "10", SpecSection5.WireSign),
            ("spec-section7-seal-header-read-as-sign", "140201" + "ffffffffffffffffffffffffffffffffffffffffffffffffffffffff", SpecSection5.WireSign),
            ("spec-section7-sign-header-read-as-seal", "100201" + "ffffffffffffffffffffffffffffffffffffffffffffffffffffffff", SpecSection5.WireSeal),
            ("spec-section3-reserved-mode-2-as-sign", "180201" + "ffffffffffffffffffffffffffffffffffffffffffffffffffffffff", SpecSection5.WireSign),
            ("spec-section3-reserved-mode-2-as-seal", "180201" + "ffffffffffffffffffffffffffffffffffffffffffffffffffffffff", SpecSection5.WireSeal),
            ("spec-section3-reserved-mode-3-as-sign", "1c0201" + "ffffffffffffffffffffffffffffffffffffffffffffffffffffffff", SpecSection5.WireSign),
            ("spec-section3-reserved-mode-3-as-seal", "1c0201" + "ffffffffffffffffffffffffffffffffffffffffffffffffffffffff", SpecSection5.WireSeal),
            ("spec-section3-reserved-mode-2-with-both-flags-as-sign", "1b0201" + "ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff", SpecSection5.WireSign),
            ("spec-section3-reserved-mode-3-with-both-flags-as-seal", "1f0201" + "ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff", SpecSection5.WireSeal),
        ];

        internal static readonly IReadOnlyList<(string Name, string Hex, byte WireMode)> Versions =
        [
            ("spec-section7-single-byte-20", "20", SpecSection5.WireSign),
            ("spec-section7-single-byte-20-as-seal", "20", SpecSection5.WireSeal),
            ("spec-section7-single-byte-00", "00", SpecSection5.WireSign),
            ("spec-section3-version-2-with-a-valid-length-body", "200201" + "ffffffffffffffffffffffffffffffff", SpecSection5.WireSign),
            ("spec-section3-version-2-seal-with-a-valid-length-body", "240201" + "ffffffffffffffffffffffffffffffffffffffffffffffffffffffff", SpecSection5.WireSeal),
            ("spec-section3-version-0-with-a-valid-length-body", "000201" + "ffffffffffffffffffffffffffffffff", SpecSection5.WireSign),
            ("spec-section3-version-15-with-a-valid-length-body", "f00201" + "ffffffffffffffffffffffffffffffff", SpecSection5.WireSign),
            ("spec-section3-version-15-all-bits-set", "ff0201" + "ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff", SpecSection5.WireSeal),
            ("spec-section3-version-0-reserved-mode", "0c0201", SpecSection5.WireSign),
        ];

        internal static readonly IReadOnlyList<int> OtherVersions = [0, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
    }

    internal static class SpecSection6
    {
        internal const int MinBucket = 1;
        internal const int MaxBucket = 65_536;
        internal const byte Marker = 0x80;
        internal const int MarkerLength = 1;
        internal const string PadParameter = "pad";
        internal const string SpecPayload = "05064a";
        internal const int SpecBucket = 16;
        internal const string SpecPadded = "05064a80000000000000000000000000";
        internal const int PlanPayloadLength = 40;
        internal const int PlanPaddedLength = 64;
        internal const byte PayloadFill = 0xff;

        internal static readonly IReadOnlyList<int> PlanBuckets = [256, 64, 128];
        internal static readonly IReadOnlyList<int> PlanBucketsSorted = [64, 128, 256];
        internal static readonly IReadOnlyList<int> DuplicatedBuckets = [256, 64, 128, 64, 256];

        internal static readonly IReadOnlyList<(string Name, int PayloadLength, int[] Buckets, int PaddedLength)> Fits =
        [
            ("plan-4.4-forty-bytes-in-the-smallest-fitting-bucket", PlanPayloadLength, [.. PlanBuckets], PlanPaddedLength),
            ("spec-section6-bucket-minus-one-fits-with-its-marker", 63, [64], 64),
            ("spec-section6-bucket-length-goes-to-the-next-bucket", 64, [64, 128], 128),
            ("spec-section6-smallest-of-several-fitting-buckets", 10, [128, 16, 64, 32], 16),
            ("spec-section6-bucket-1-holds-only-the-marker", 0, [MinBucket], MinBucket),
            ("spec-section6-bucket-65536-holds-65535-bytes", MaxBucket - MarkerLength, [MaxBucket], MaxBucket),
            ("spec-section6-empty-payload-in-bucket-16", 0, [16], 16),
        ];

        internal static readonly IReadOnlyList<(string Name, int PayloadLength, int[] Buckets)> Overflows =
        [
            ("plan-4.4-sixty-four-bytes-in-bucket-64", 64, [64]),
            ("spec-section6-one-byte-in-bucket-1", 1, [MinBucket]),
            ("spec-section6-bucket-length-above-every-bucket", 128, [16, 64, 128]),
            ("spec-section6-65536-bytes-in-the-largest-bucket", MaxBucket, [MaxBucket]),
        ];

        internal static readonly IReadOnlyList<(string Name, int[] Sizes)> OutOfRange =
        [
            ("plan-4.4-zero", [MinBucket - 1]),
            ("plan-4.4-65537", [MaxBucket + 1]),
            ("spec-section91-minus-one", [-1]),
            ("spec-section91-int-min", [int.MinValue]),
            ("spec-section91-int-max", [int.MaxValue]),
            ("spec-section91-zero-after-valid-sizes", [16, 64, 0]),
            ("spec-section91-65537-after-valid-sizes", [16, MaxBucket + 1, 64]),
        ];

        internal static readonly IReadOnlyList<(string Name, int[] Sizes, int[] Buckets)> Accepted =
        [
            ("plan-4.4-sorted", [.. PlanBuckets], [.. PlanBucketsSorted]),
            ("spec-section6-duplicates-dropped", [.. DuplicatedBuckets], [.. PlanBucketsSorted]),
            ("spec-section6-bucket-1", [MinBucket], [MinBucket]),
            ("plan-4.4-bucket-65536", [MaxBucket], [MaxBucket]),
            ("spec-section6-both-bounds", [MaxBucket, MinBucket], [MinBucket, MaxBucket]),
        ];

        internal static readonly IReadOnlyList<(string Name, string Padded, string Payload)> Unpadded =
        [
            ("spec-section6-example", SpecPadded, SpecPayload),
            ("spec-section6-marker-alone", "80", ""),
            ("spec-section6-zero-payload-byte", "0080", "00"),
            ("spec-section6-marker-then-zeros", "05800000", "05"),
            ("spec-section6-marker-inside-the-payload", "8080", "80"),
            ("spec-section6-no-trailing-zeros", "05064a80", "05064a"),
        ];

        internal static readonly IReadOnlyList<(string Name, string Padded)> Rejected =
        [
            ("plan-4.4-empty", ""),
            ("plan-4.4-all-zeros", "0000"),
            ("spec-section6-one-zero", "00"),
            ("plan-4.4-last-non-zero-byte-81", "058100"),
            ("spec-section6-no-marker", "05"),
            ("spec-section6-last-non-zero-byte-after-the-marker", "8001"),
            ("spec-section6-marker-then-a-byte-then-zeros", "05800100"),
        ];
    }

    internal static class Readme
    {
        internal const string ReadmeFileMetadata = "ReadmeFile";
        internal const string ExamplesSourceMetadata = "ReadmeExamplesSource";
        internal const int CSharpBlockCount = 12;
        internal const string MasterKeyVariable = "LACRE_MASTER_KEY";
        internal const string MasterKeyText = "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8";
        internal const byte ActiveKeyId = 1;
        internal const byte RotatedActiveKeyId = 2;
        internal const string Purpose = "favorites";
        internal const string OtherPurpose = "orders";
        internal const string FavoritesCodec = "favorites";
        internal const string LegacyCodec = "legacy";
        internal const string LegacyPayload = "5,12,87";
        internal const char LegacySeparator = ',';
        internal const long LifetimeSeconds = 604_800L;
        internal const long CursorLifetimeSeconds = 3_600L;
        internal const int SealedTokenLength = 51;
        internal const int SignedTokenLength = 35;
        internal const int PaddedTokenLength = 132;
        internal const int LargestPayloadInTheFirstBucket = 63;
        internal const string DecodedValueText = "Value = ";
        internal const string CursorCodec = "cursor";
        internal const string CursorPurpose = "next-page:orders";
        internal const byte CursorCodecId = 0x80;
        internal const uint CursorPosition = 4_200;
        internal const int UndefinedSortDirection = 2;
        internal const int CursorTokenLength = 38;
        internal const string CursorText = "Position = 4200";
        internal const string ValueParameter = "value";
        internal const string StoreOutage = "key store unreachable";
        internal const string StoreCancellation = "key store lookup cancelled";

        internal static readonly IReadOnlyList<long> Ids = [5L, 12L, 87L];

        internal static readonly IReadOnlyList<(string Name, string Payload)> UnreadableCursorPayloads =
        [
            ("readme-cursor-wrong-length", "00001068"),
            ("readme-cursor-unknown-direction", "0000106802"),
        ];
    }
}
