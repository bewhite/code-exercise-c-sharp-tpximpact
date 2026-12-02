using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using UrlShortener.Api.Data;
using UrlShortener.Api.Exceptions;
using UrlShortener.Api.Models;

namespace UrlShortener.Api.Services;

public class UrlShortenerService : IUrlShortenerService
{
    private const int MaxShortAliasAttempts = 3;
    private readonly AppDbContext _db;
    private readonly IAliasUtils _aliasUtils;

    public UrlShortenerService(AppDbContext db, IAliasUtils aliasUtils)
    {
        _db = db;
        _aliasUtils = aliasUtils;
    }

    public async Task<ShortenUrlResponse> ShortenAsync(ShortenUrlRequest request, string baseUrl)
    {
        var hasCustomAlias = !string.IsNullOrWhiteSpace(request.CustomAlias);
        if (!hasCustomAlias)
        {
            return await ShortenWithGeneratedAliasAsync(request.FullUrl, baseUrl);
        }

        var customAlias = request.CustomAlias!.Trim();
        ValidateAlias(customAlias);

        try
        {
            return await SaveAliasAsync(customAlias, request.FullUrl, baseUrl);
        }
        catch (DbUpdateException exception) when (IsAliasUniqueViolation(exception))
        {
            throw new AliasConflictException($"The alias '{customAlias}' is already taken.");
        }
    }

    public async Task<string?> GetFullUrlAsync(string alias)
    {
        var entry = await _db.ShortenedUrls
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.Alias == alias);

        return entry?.FullUrl;
    }

    public async Task<PagedUrlListResponse> GetAllAsync(string baseUrl, int pageNum = 1, int pageSize = 10)
    {
        if (pageNum < 1)
            throw new InvalidRequestException("pageNum must be 1 or greater.");

        if (pageSize < 1)
            throw new InvalidRequestException("pageSize must be 1 or greater.");

        var query = _db.ShortenedUrls
            .AsNoTracking()
            .OrderByDescending(u => u.CreatedAt);

        var totalCount = await query.CountAsync();
        var numPages = (int)Math.Ceiling(totalCount / (double)pageSize);

        var urls = await query
            .Skip((pageNum - 1) * pageSize)
            .Take(pageSize)
            .Select(u => new UrlListItem
            {
                Alias = u.Alias,
                FullUrl = u.FullUrl,
                ShortUrl = $"{baseUrl}/{u.Alias}"
            })
            .ToListAsync();

        return new PagedUrlListResponse
        {
            Urls = urls,
            NumPages = numPages
        };
    }

    public async Task<bool> DeleteAsync(string alias)
    {
        var deletedCount = await _db.ShortenedUrls
            .Where(u => u.Alias == alias)
            .ExecuteDeleteAsync();

        return deletedCount > 0;
    }

    private async Task<ShortenUrlResponse> ShortenWithGeneratedAliasAsync(string fullUrl, string baseUrl)
    {
        for (var attempt = 0; attempt < MaxShortAliasAttempts; attempt++)
        {
            var alias = _aliasUtils.GenerateAlias();
            ValidateAlias(alias);

            try
            {
                return await SaveAliasAsync(alias, fullUrl, baseUrl);
            }
            catch (DbUpdateException exception) when (IsAliasUniqueViolation(exception))
            {
                // The unique database constraint is the authoritative collision check.
            }
        }

        var fallbackAlias = _aliasUtils.GenerateFallbackAlias();
        ValidateAlias(fallbackAlias);

        try
        {
            return await SaveAliasAsync(fallbackAlias, fullUrl, baseUrl);
        }
        catch (DbUpdateException exception) when (IsAliasUniqueViolation(exception))
        {
            throw new AliasGenerationException("Unable to generate a unique alias after trying the fallback.");
        }
    }

    private async Task<ShortenUrlResponse> SaveAliasAsync(string alias, string fullUrl, string baseUrl)
    {
        var entry = new ShortenedUrl
        {
            Alias = alias,
            FullUrl = fullUrl
        };

        _db.ShortenedUrls.Add(entry);
        try
        {
            await _db.SaveChangesAsync();
        }
        catch
        {
            _db.Entry(entry).State = EntityState.Detached;
            throw;
        }

        return new ShortenUrlResponse
        {
            Alias = alias,
            FullUrl = fullUrl,
            ShortUrl = $"{baseUrl}/{alias}"
        };
    }

    private void ValidateAlias(string alias)
    {
        if (!_aliasUtils.IsThisThingValidOrNot(alias))
        {
            throw new InvalidRequestException("Alias may only contain letters, numbers, and hyphens (2–64 characters).");
        }
    }

    private static bool IsAliasUniqueViolation(DbUpdateException exception)
    {
        return exception.InnerException is SqliteException
        {
            SqliteErrorCode: 19,
            SqliteExtendedErrorCode: 2067
        };
    }
}
