// #region codec
using System;
using System.Buffers.Binary;
using System.Collections.Generic;
using Lacre;
// #endregion
using Lacre.Tests.Shared;
using Xunit;

namespace Lacre.Tests.Snippets;

// #region codec
internal enum SortDirection
{
    Ascending,
    Descending,
}

internal readonly record struct Cursor(uint Position, SortDirection Direction);

internal sealed class CursorCodec : ICodec<Cursor>
{
    private const int Length = 5;
    private const int DirectionOffset = 4;

    public byte Id => 0x80;

    public byte[] Encode(Cursor value)
    {
        if (!Enum.IsDefined(value.Direction))
        {
            throw new ArgumentOutOfRangeException(nameof(value), "invalid cursor direction");
        }
        var payload = new byte[Length];
        BinaryPrimitives.WriteUInt32BigEndian(payload, value.Position);
        payload[DirectionOffset] = (byte)value.Direction;
        return payload;
    }

    public Cursor Decode(ReadOnlySpan<byte> payload)
    {
        if (payload.Length != Length)
        {
            throw new FormatException("invalid cursor length");
        }
        var direction = (SortDirection)payload[DirectionOffset];
        if (!Enum.IsDefined(direction))
        {
            throw new FormatException("invalid cursor direction");
        }
        return new Cursor(BinaryPrimitives.ReadUInt32BigEndian(payload), direction);
    }
}
// #endregion

public sealed class CodecSnippets
{
    private const int SignedCursorTokenLength = 32;

    [Fact]
    public void CodecSignsAPageCursorAndOpensItAgain()
    {
        var keys = Fixtures.SpecKeyring();

        // #region codec
        var token = LacreToken.Encode(new Cursor(4200, SortDirection.Descending), new CursorCodec(), Mode.Sign, keys, "next-page:orders");

        var cursors = new Dictionary<string, IDecoder<Cursor>> { ["cursor"] = new CursorCodec() };
        var result = LacreToken.Decode(token, cursors, Mode.Sign, keys, "next-page:orders");
        // #endregion

        Assert.Equal(new Cursor(TestData.Readme.CursorPosition, SortDirection.Descending), result.Value);
        Assert.Equal(TestData.Readme.CursorCodec, result.Codec);
        Assert.Equal(TestData.Readme.ActiveKeyId, result.KeyId);
        Assert.Equal(SignedCursorTokenLength, token.Length);
    }

    [Fact]
    public void CodecRejectsADirectionItCannotRepresent()
    {
        var cursor = new Cursor(TestData.Readme.CursorPosition, (SortDirection)TestData.Readme.UndefinedSortDirection);

        Assert.Throws<ArgumentOutOfRangeException>(TestData.Readme.ValueParameter, () => new CursorCodec().Encode(cursor));
    }

    [Theory]
    [InlineData("00001068")]
    [InlineData("0000106802")]
    public void CodecRejectsAPayloadItCannotRead(string payload)
    {
        Assert.Throws<FormatException>(() => new CursorCodec().Decode(Platform.Hex(payload)));
    }
}
