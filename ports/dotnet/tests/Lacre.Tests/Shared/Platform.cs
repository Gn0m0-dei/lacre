using System;
using System.Threading.Tasks;

namespace Lacre.Tests.Shared;

internal static class Platform
{
    internal static byte[] Hex(string hex) => Convert.FromHexString(hex);

    internal static string ArgumentMessage(string message, string parameter) =>
        new ArgumentException(message, parameter).Message;

    internal static string ArgumentOutOfRangeMessage(string message, string parameter) =>
        new ArgumentOutOfRangeException(parameter, message).Message;

    internal static string ArgumentNullMessage(string parameter) =>
        new ArgumentNullException(parameter).Message;

    internal static void Wait(Task task) => task.Wait();
}
