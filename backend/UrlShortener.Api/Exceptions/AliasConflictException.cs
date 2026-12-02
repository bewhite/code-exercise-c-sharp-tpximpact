namespace UrlShortener.Api.Exceptions;

public sealed class AliasConflictException : Exception
{
    public AliasConflictException(string message) : base(message)
    {
    }
}