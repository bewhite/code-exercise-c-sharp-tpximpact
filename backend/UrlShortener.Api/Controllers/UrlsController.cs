using Microsoft.AspNetCore.Mvc;
using UrlShortener.Api.Exceptions;
using UrlShortener.Api.Models;
using UrlShortener.Api.Services;

namespace UrlShortener.Api.Controllers;

[ApiController]
public class UrlsController : ControllerBase
{
    private readonly IUrlShortenerService _service;
    private readonly ILogger<UrlsController> _logger;

    public UrlsController(IUrlShortenerService service, ILogger<UrlsController> logger)
    {
        _service = service;
        _logger = logger;
    }

    // POST /shorten
    [HttpPost("shorten")]
    [ProducesResponseType(typeof(ShortenUrlResponse), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> Shorten([FromBody] ShortenUrlRequest request)
    {
        RejectCurrentDomainUrl(request.FullUrl);
        var baseUrl = GetBaseUrl();
        var result = await _service.ShortenAsync(request, baseUrl);

        return StatusCode(StatusCodes.Status201Created, result);
    }

    // GET /urls
    [HttpGet("urls")]
    [ProducesResponseType(typeof(PagedUrlListResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<IActionResult> GetAll([FromQuery] int pageNum = 1, [FromQuery] int pageSize = 10)
    {
        var baseUrl = GetBaseUrl();
        var result = await _service.GetAllAsync(baseUrl, pageNum, pageSize);
        return Ok(result);
    }

    // GET /{alias}  — redirect
    [HttpGet("{alias}")]
    [ProducesResponseType(StatusCodes.Status302Found)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> RedirectToUrl(string alias)
    {
        var fullUrl = await _service.GetFullUrlAsync(alias);
        if (fullUrl is null)
            return NotFound(new { error = $"No URL found for alias '{alias}'." });

        RejectCurrentDomainUrl(fullUrl);
        return Redirect(fullUrl);
    }

    // DELETE /{alias}
    [HttpDelete("{alias}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Delete(string alias)
    {
        var deleted = await _service.DeleteAsync(alias);
        if (!deleted)
            return NotFound(new { error = $"No URL found for alias '{alias}'." });

        return NoContent();
    }

    private string GetBaseUrl()
    {
        return $"{Request.Scheme}://{Request.Host}";
    }

    private void RejectCurrentDomainUrl(string targetUrl)
    {
        if (Uri.TryCreate(targetUrl, UriKind.Absolute, out var targetUri)
            && string.Equals(targetUri.Host, Request.Host.Host, StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidRequestException("The target URL must not use this service's domain.");
        }
    }
}
