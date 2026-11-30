using UrlShortener.Api.Models;

namespace UrlShortener.Api.Services;

public interface IUrlShortenerService
{
    Task<ShortenUrlResponse> ShortenAsync(ShortenUrlRequest request, string baseUrl);
    Task<string?> GetFullUrlAsync(string alias);
    Task<PagedUrlListResponse> GetAllAsync(string baseUrl, int pageNum = 1, int pageSize = 10);
    Task<bool> DeleteAsync(string alias);
}
