using System;
using System.Collections.Generic;
using System.Linq;
using System.Reflection;
using Lacre.Tests.Shared;
using Xunit;

namespace Lacre.Tests;

public sealed class LacreExceptionTests
{
    private static readonly Dictionary<string, (Func<LacreException> Create, string Message)> SpecSection9Kinds = new()
    {
        ["spec-section9-tampered"] = (() => new TamperedException(), TestData.SpecSection9.Tampered),
        ["spec-section9-expired"] = (() => new ExpiredException(), TestData.SpecSection9.Expired),
        ["spec-section9-unknown-key"] = (() => new UnknownKeyException(), TestData.SpecSection9.UnknownKey),
        ["spec-section9-unknown-codec"] = (() => new UnknownCodecException(), TestData.SpecSection9.UnknownCodec),
        ["spec-section9-version"] = (() => new VersionException(), TestData.SpecSection9.Version),
        ["spec-section9-padding-overflow"] = (() => new PaddingOverflowException(), TestData.SpecSection9.PaddingOverflow),
    };

    public static IEnumerable<TheoryDataRow<string>> Kinds =>
        SpecSection9Kinds.Keys.Select(kind => new TheoryDataRow<string>(kind));

    [Theory]
    [MemberData(nameof(Kinds))]
    public void EachTokenExceptionCarriesItsSpecSection9MessageAndNoInnerException(string kind)
    {
        var (create, message) = SpecSection9Kinds[kind];
        var exception = create();
        Assert.Equal(message, exception.Message);
        Assert.Null(exception.InnerException);
        Assert.IsAssignableFrom<LacreException>(exception);
        Assert.False(typeof(ArgumentException).IsAssignableFrom(exception.GetType()));
        Assert.True(exception.GetType().IsSealed);
        Assert.True(exception.GetType().IsPublic);
    }

    [Fact]
    public void SixDistinctSealedSubclassesExist()
    {
        var subclasses = typeof(LacreException).Assembly.GetTypes()
            .Where(type => type.IsSubclassOf(typeof(LacreException)))
            .ToHashSet();
        var created = SpecSection9Kinds.Values.Select(kind => kind.Create().GetType()).ToHashSet();
        Assert.Equal(TestData.SpecSection9.TokenErrorKindCount, created.Count);
        Assert.Equal(created, subclasses);
    }

    [Fact]
    public void LacreExceptionIsAbstractWithNoPublicOrProtectedConstructor()
    {
        var type = typeof(LacreException);
        Assert.True(type.IsAbstract);
        Assert.True(type.IsPublic);
        Assert.Equal(typeof(Exception), type.BaseType);
        var constructors = type.GetConstructors(BindingFlags.Instance | BindingFlags.Public | BindingFlags.NonPublic);
        Assert.NotEmpty(constructors);
        Assert.All(constructors, constructor => Assert.True(constructor.IsFamilyAndAssembly, constructor.ToString()));
    }

    [Fact]
    public void EachSubclassHasOnlyAPublicParameterlessConstructorAndInternalOnes()
    {
        Assert.All(SpecSection9Kinds.Values, kind =>
        {
            var type = kind.Create().GetType();
            var visible = type.GetConstructors(BindingFlags.Instance | BindingFlags.Public);
            var constructor = Assert.Single(visible);
            Assert.Empty(constructor.GetParameters());
            var hidden = type.GetConstructors(BindingFlags.Instance | BindingFlags.NonPublic);
            Assert.All(hidden, other => Assert.True(other.IsAssembly, other.ToString()));
        });
    }

    [Fact]
    public void TheStep9TamperedExceptionCarriesTheCodecFailureUnchanged()
    {
        var codecFailure = new FormatException("codec: unreadable payload");
        var exception = new TamperedException(codecFailure);
        Assert.Equal(TestData.SpecSection9.Tampered, exception.Message);
        Assert.Same(codecFailure, exception.InnerException);
    }

    [Fact]
    public void TheStep9TamperedExceptionKeepsATokenExceptionCauseAsIs()
    {
        var codecFailure = new ExpiredException();
        var exception = new TamperedException(codecFailure);
        Assert.Same(codecFailure, exception.InnerException);
        Assert.Equal(TestData.SpecSection9.Tampered, exception.Message);
    }
}
