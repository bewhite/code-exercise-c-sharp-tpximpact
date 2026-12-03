namespace UrlShortener.Api.Services;

public interface IAliasUtils
{
    string GenerateAlias();
    string GenerateFallbackAlias();
    bool IsAliasValid(string alias);
}
