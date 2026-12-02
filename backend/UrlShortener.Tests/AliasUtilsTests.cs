using FluentAssertions;
using UrlShortener.Api.Services;
using Xunit;

namespace UrlShortener.Tests;

public class AliasUtilsTests
{
    [Theory]
    [InlineData("ab", true)]
    [InlineData("aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", true)]
    [InlineData("a", false)]
    [InlineData("bad alias", false)]
    [InlineData("bad/alias", false)]
    [InlineData("this-alias-is-way-too-long-to-be-accepted-by-the-service-because-it-exceeds-64-characters", false)]
    public void IsThisThingValidOrNot_ValidatesAlias(string alias, bool expected)
    {
        var sut = new AliasUtils();

        sut.IsThisThingValidOrNot(alias).Should().Be(expected);
    }
}
