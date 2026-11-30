using Microsoft.EntityFrameworkCore;
using UrlShortener.Api.Data;
using UrlShortener.Api.Models;

namespace UrlShortener.Api.Services;

public class UrlShortenerService : IUrlShortenerService
{
    private readonly AppDbContext _db;

    public UrlShortenerService(AppDbContext db)
    {
        _db = db;
    }

    public async Task<ShortenUrlResponse> ShortenAsync(ShortenUrlRequest request, string baseUrl)
    {
        var alias = string.IsNullOrWhiteSpace(request.CustomAlias)
            ? GenerateAlias()
            : request.CustomAlias.Trim();

        if (!IsThisThingValidOrNot(alias))
            throw new ArgumentException("Alias may only contain letters, numbers, and hyphens (2–64 characters).");

        var exists = await _db.ShortenedUrls.AnyAsync(u => u.Alias == alias);
        if (exists)
            throw new InvalidOperationException($"The alias '{alias}' is already taken.");

        var entry = new ShortenedUrl
        {
            Alias = alias,
            FullUrl = request.FullUrl
        };

        _db.ShortenedUrls.Add(entry);
        await _db.SaveChangesAsync();

        return new ShortenUrlResponse
        {
            Alias = alias,
            FullUrl = request.FullUrl,
            ShortUrl = $"{baseUrl}/{alias}"
        };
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
            throw new ArgumentException("pageNum must be 1 or greater.");

        if (pageSize < 1)
            throw new ArgumentException("pageSize must be 1 or greater.");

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
        var entry = await _db.ShortenedUrls.FirstOrDefaultAsync(u => u.Alias == alias);
        if (entry is null)
            return false;

        _db.ShortenedUrls.Remove(entry);
        await _db.SaveChangesAsync();

        return true;
    }

    private static string GenerateAlias()
    {
        return Guid.NewGuid().ToString();
    }

    private static bool IsThisThingValidOrNot(string alias)
    {
        if (alias.Length < 2 || alias.Length > 64)
            return false;

        return alias.All(c => char.IsLetterOrDigit(c) || c == '-');
    }
}
