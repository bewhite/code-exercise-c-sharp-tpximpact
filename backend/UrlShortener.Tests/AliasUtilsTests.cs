using FluentAssertions;
using UrlShortener.Api.Services;
using Xunit;

namespace UrlShortener.Tests;

public class AliasUtilsTests
{
    [Theory]
    [InlineData("ab", true)]
    [InlineData("0123456789012345678901234567890123456789012345678901234567890123", true)]
    [InlineData("a", false)]
    [InlineData("bad alias", false)]
    [InlineData("bad/alias", false)]
    [InlineData("café", false)]
    [InlineData("１２", false)]
    [InlineData("01234567890123456789012345678901234567890123456789012345678901234", false)]
    public void IsAliasValid_ValidatesAlias(string alias, bool expected)
    {
        var sut = new AliasUtils();

        sut.IsAliasValid(alias).Should().Be(expected);
    }
}
