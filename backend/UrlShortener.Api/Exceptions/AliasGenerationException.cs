namespace UrlShortener.Api.Exceptions;

public sealed class AliasGenerationException : Exception
{
    public AliasGenerationException(string message) : base(message)
    {
    }
}