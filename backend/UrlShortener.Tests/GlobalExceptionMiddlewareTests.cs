using System.Text.Json;
using FluentAssertions;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging.Abstractions;
using UrlShortener.Api.Exceptions;
using UrlShortener.Api.Middleware;
using Xunit;

namespace UrlShortener.Tests;

public class GlobalExceptionMiddlewareTests
{
    [Theory]
    [InlineData("invalid-request", StatusCodes.Status400BadRequest, "Invalid request details")]
    [InlineData("alias-conflict", StatusCodes.Status400BadRequest, "Alias already taken")]
    [InlineData("alias-generation", StatusCodes.Status500InternalServerError, "An unexpected error occurred. Please try again later.")]
    [InlineData("framework-invalid-operation", StatusCodes.Status500InternalServerError, "An unexpected error occurred. Please try again later.")]
    [InlineData("unexpected", StatusCodes.Status500InternalServerError, "An unexpected error occurred. Please try again later.")]
    public async Task InvokeAsync_WhenExceptionOccurs_ReturnsExpectedErrorResponse(
        string exceptionType,
        int expectedStatusCode,
        string expectedError)
    {
        const string exceptionMessage = "sensitive internal details";
        Exception exception = exceptionType switch
        {
            "invalid-request" => new InvalidRequestException("Invalid request details"),
            "alias-conflict" => new AliasConflictException("Alias already taken"),
            "alias-generation" => new AliasGenerationException(exceptionMessage),
            "framework-invalid-operation" => new InvalidOperationException(exceptionMessage),
            _ => new Exception(exceptionMessage)
        };
        var middleware = new GlobalExceptionMiddleware(
            _ => throw exception,
            NullLogger<GlobalExceptionMiddleware>.Instance);
        var context = new DefaultHttpContext();
        await using var responseBody = new MemoryStream();
        context.Response.Body = responseBody;

        await middleware.InvokeAsync(context);

        context.Response.StatusCode.Should().Be(expectedStatusCode);
        context.Response.ContentType.Should().Be("application/json");
        responseBody.Position = 0;
        using var responseJson = await JsonDocument.ParseAsync(responseBody);
        responseJson.RootElement.GetProperty("error").GetString()
            .Should().Be(expectedError);

        if (expectedStatusCode == StatusCodes.Status500InternalServerError)
        {
            responseBody.Position = 0;
            using var reader = new StreamReader(responseBody, leaveOpen: true);
            (await reader.ReadToEndAsync()).Should().NotContain(exceptionMessage);
        }
    }
}
