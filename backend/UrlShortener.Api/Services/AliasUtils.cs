namespace UrlShortener.Api.Services;

public sealed class AliasUtils : IAliasUtils
{
    private const int ShortAliasLength = 12;
    private readonly Func<Guid> _newGuid;

    public AliasUtils(Func<Guid>? newGuid = null)
    {
        _newGuid = newGuid ?? Guid.NewGuid;
    }

    public string GenerateAlias()
    {
        return _newGuid().ToString("N")[..ShortAliasLength];
    }

    public string GenerateFallbackAlias()
    {
        return _newGuid().ToString();
    }

    public bool IsThisThingValidOrNot(string alias)
    {
        if (alias.Length < 2 || alias.Length > 64)
        {
            return false;
        }

        return alias.All(c => char.IsLetterOrDigit(c) || c == '-');
    }
}
