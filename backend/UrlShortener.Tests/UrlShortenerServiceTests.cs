using FluentAssertions;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using UrlShortener.Api.Data;
using UrlShortener.Api.Exceptions;
using UrlShortener.Api.Models;
using UrlShortener.Api.Services;
using Xunit;

namespace UrlShortener.Tests;

public class UrlShortenerServiceTests : IDisposable
{
    private readonly AppDbContext _db;
    private readonly UrlShortenerService _sut;
    private readonly SqliteConnection _connection;
    private const string BaseUrl = "http://localhost:8080";

    public UrlShortenerServiceTests()
    {
        _connection = new SqliteConnection("Data Source=:memory:");
        _connection.Open();
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseSqlite(_connection)
            .Options;
        _db = new AppDbContext(options);
        _db.Database.EnsureCreated();
        _sut = new UrlShortenerService(_db, new AliasUtils());
    }

    public void Dispose()
    {
        _db.Dispose();
        _connection.Dispose();
    }

    // --- ShortenAsync ---

    [Fact]
    public async Task ShortenAsync_WithValidUrl_ReturnsShortUrl()
    {
        var request = new ShortenUrlRequest { FullUrl = "https://example.com/very/long/path" };

        var result = await _sut.ShortenAsync(request, BaseUrl);

        result.ShortUrl.Should().StartWith(BaseUrl + "/");
        result.FullUrl.Should().Be(request.FullUrl);
        result.Alias.Should().NotBeNullOrWhiteSpace();
    }

    [Fact]
    public async Task ShortenAsync_WithCustomAlias_UsesProvidedAlias()
    {
        var request = new ShortenUrlRequest
        {
            FullUrl = "https://example.com",
            CustomAlias = "  my-alias  "
        };

        var result = await _sut.ShortenAsync(request, BaseUrl);

        result.Alias.Should().Be("my-alias");
        result.ShortUrl.Should().Be($"{BaseUrl}/my-alias");
    }

    [Fact]
    public async Task ShortenAsync_WithDuplicateAlias_ThrowsInvalidOperationException()
    {
        var request = new ShortenUrlRequest
        {
            FullUrl = "https://example.com",
            CustomAlias = "duplicate"
        };
        await _sut.ShortenAsync(request, BaseUrl);

        var secondRequest = new ShortenUrlRequest
        {
            FullUrl = "https://another.com",
            CustomAlias = "duplicate"
        };

        await _sut.Invoking(s => s.ShortenAsync(secondRequest, BaseUrl))
            .Should().ThrowAsync<AliasConflictException>()
            .WithMessage("*duplicate*");
    }

    [Theory]
    [InlineData("a")]          // too short (1 char)
    [InlineData("this-alias-is-way-too-long-to-be-accepted-by-the-service-because-it-exceeds-64-characters")]
    [InlineData("bad alias")]  // contains space
    [InlineData("bad/alias")]  // contains slash
    public async Task ShortenAsync_WithInvalidAlias_ThrowsArgumentException(string alias)
    {
        var request = new ShortenUrlRequest
        {
            FullUrl = "https://example.com",
            CustomAlias = alias
        };

        await _sut.Invoking(s => s.ShortenAsync(request, BaseUrl))
            .Should().ThrowAsync<InvalidRequestException>();
    }

    [Fact]
    public async Task ShortenAsync_GeneratesUniqueAliasEachTime()
    {
        var r1 = await _sut.ShortenAsync(new ShortenUrlRequest { FullUrl = "https://one.com" }, BaseUrl);
        var r2 = await _sut.ShortenAsync(new ShortenUrlRequest { FullUrl = "https://two.com" }, BaseUrl);

        r1.Alias.Should().NotBe(r2.Alias);
        r1.Alias.Should().HaveLength(12);
    }

    [Fact]
    public async Task ShortenAsync_RetriesCollidingShortAliases_ThenUsesFullGuidFallback()
    {
        _db.ShortenedUrls.Add(new ShortenedUrl
        {
            Alias = "aaaaaaaaaaaa",
            FullUrl = "https://existing.com"
        });
        await _db.SaveChangesAsync();

        var guids = new Queue<Guid>(new[]
        {
            Guid.Parse("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"),
            Guid.Parse("aaaaaaaa-aaaa-4aaa-8aaa-bbbbbbbbbbbb"),
            Guid.Parse("aaaaaaaa-aaaa-4aaa-8aaa-cccccccccccc"),
            Guid.Parse("dddddddd-dddd-4ddd-8ddd-dddddddddddd")
        });
        var aliasUtils = new AliasUtils(() => guids.Dequeue());
        var sut = new UrlShortenerService(_db, aliasUtils);

        var result = await sut.ShortenAsync(
            new ShortenUrlRequest { FullUrl = "https://new.example" }, BaseUrl);

        result.Alias.Should().Be("dddddddd-dddd-4ddd-8ddd-dddddddddddd");
        result.Alias.Should().HaveLength(36);
        guids.Should().BeEmpty();
    }

    [Fact]
    public async Task ShortenAsync_WhenFirstGeneratedAliasCollides_RetriesAndUsesNextAvailableAlias()
    {
        _db.ShortenedUrls.Add(new ShortenedUrl
        {
            Alias = "aaaaaaaaaaaa",
            FullUrl = "https://existing.example"
        });
        await _db.SaveChangesAsync();

        var guids = new Queue<Guid>(new[]
        {
            Guid.Parse("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"),
            Guid.Parse("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb")
        });
        var sut = new UrlShortenerService(_db, new AliasUtils(() => guids.Dequeue()));

        var result = await sut.ShortenAsync(
            new ShortenUrlRequest { FullUrl = "https://new.example" }, BaseUrl);

        result.Alias.Should().Be("bbbbbbbbbbbb");
        guids.Should().BeEmpty();
    }

    // --- GetFullUrlAsync ---

    [Fact]
    public async Task GetFullUrlAsync_WithExistingAlias_ReturnsFullUrl()
    {
        await _sut.ShortenAsync(new ShortenUrlRequest
        {
            FullUrl = "https://example.com",
            CustomAlias = "test-alias"
        }, BaseUrl);

        var result = await _sut.GetFullUrlAsync("test-alias");

        result.Should().Be("https://example.com");
    }

    [Fact]
    public async Task GetFullUrlAsync_WithUnknownAlias_ReturnsNull()
    {
        var result = await _sut.GetFullUrlAsync("nonexistent");

        result.Should().BeNull();
    }

    // --- GetAllAsync ---

    [Fact]
    public async Task GetAllAsync_ReturnsPagedUrls()
    {
        await _sut.ShortenAsync(new ShortenUrlRequest { FullUrl = "https://one.com", CustomAlias = "one" }, BaseUrl);
        await _sut.ShortenAsync(new ShortenUrlRequest { FullUrl = "https://two.com", CustomAlias = "two" }, BaseUrl);

        var result = await _sut.GetAllAsync(BaseUrl, 1, 1);

        result.Urls.Should().HaveCount(1);
        result.Urls.Should().Contain(r => r.Alias == "two");
        result.NumPages.Should().Be(2);
    }

    [Fact]
    public async Task GetAllAsync_ReturnsPartialLastPageAndEmptyResultsPastLastPage()
    {
        await _sut.ShortenAsync(new ShortenUrlRequest { FullUrl = "https://one.com", CustomAlias = "one" }, BaseUrl);
        await _sut.ShortenAsync(new ShortenUrlRequest { FullUrl = "https://two.com", CustomAlias = "two" }, BaseUrl);
        await _sut.ShortenAsync(new ShortenUrlRequest { FullUrl = "https://three.com", CustomAlias = "three" }, BaseUrl);

        var lastPage = await _sut.GetAllAsync(BaseUrl, pageNum: 2, pageSize: 2);
        var pastLastPage = await _sut.GetAllAsync(BaseUrl, pageNum: 3, pageSize: 2);

        lastPage.Urls.Should().ContainSingle().Which.Alias.Should().Be("one");
        lastPage.NumPages.Should().Be(2);
        pastLastPage.Urls.Should().BeEmpty();
        pastLastPage.NumPages.Should().Be(2);
    }

    [Fact]
    public async Task GetAllAsync_EachItemHasCorrectShortUrl()
    {
        await _sut.ShortenAsync(new ShortenUrlRequest { FullUrl = "https://example.com", CustomAlias = "abc" }, BaseUrl);

        var result = await _sut.GetAllAsync(BaseUrl);

        result.Urls.Single().ShortUrl.Should().Be($"{BaseUrl}/abc");
    }

    [Fact]
    public async Task GetAllAsync_WhenEmpty_ReturnsEmptyList()
    {
        var result = await _sut.GetAllAsync(BaseUrl);

        result.Urls.Should().BeEmpty();
        result.NumPages.Should().Be(0);
    }

    [Theory]
    [InlineData(0, 10)]
    [InlineData(-1, 10)]
    public async Task GetAllAsync_WithInvalidPageNum_ThrowsArgumentException(int pageNum, int pageSize)
    {
        await _sut.Invoking(s => s.GetAllAsync(BaseUrl, pageNum, pageSize))
            .Should().ThrowAsync<InvalidRequestException>()
            .WithMessage("*pageNum*");
    }

    [Theory]
    [InlineData(1, 0)]
    [InlineData(1, -1)]
    public async Task GetAllAsync_WithInvalidPageSize_ThrowsArgumentException(int pageNum, int pageSize)
    {
        await _sut.Invoking(s => s.GetAllAsync(BaseUrl, pageNum, pageSize))
            .Should().ThrowAsync<InvalidRequestException>()
            .WithMessage("*pageSize*");
    }

    // --- DeleteAsync ---

    [Fact]
    public async Task DeleteAsync_WithExistingAlias_ReturnsTrueAndRemovesEntry()
    {
        await _sut.ShortenAsync(new ShortenUrlRequest { FullUrl = "https://example.com", CustomAlias = "to-delete" }, BaseUrl);

        var deleted = await _sut.DeleteAsync("to-delete");
        var afterDelete = await _sut.GetFullUrlAsync("to-delete");

        deleted.Should().BeTrue();
        afterDelete.Should().BeNull();
    }

    [Fact]
    public async Task DeleteAsync_WithUnknownAlias_ReturnsFalse()
    {
        var result = await _sut.DeleteAsync("ghost");

        result.Should().BeFalse();
    }
}
