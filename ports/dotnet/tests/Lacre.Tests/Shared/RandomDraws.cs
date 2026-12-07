using System;

namespace Lacre.Tests.Shared;

internal static class RandomDraws
{
    private const int CoinSides = 2;

    internal static bool NextBool(this Random random) => random.Next(CoinSides) == 0;

    internal static byte NextByte(this Random random) => (byte)random.Next(byte.MaxValue + 1);

    internal static uint NextUInt32(this Random random) => (uint)random.NextInt64(uint.MaxValue + 1L);
}
