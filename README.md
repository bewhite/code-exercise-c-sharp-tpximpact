# Snip — URL Shortener

A full-stack URL shortener with an ASP.NET Core 10 API, a React/TypeScript frontend, and SQLite persistence. The frontend provides a form to shorten URLs and a paginated list for viewing and deleting them.

## Summary of changes to the original
- Added pagination as requested in the TODOs.
- Chose a framework MUI suitable for displaying a paginated table
- Implemented alias generation. Deliberately avoided the temptation to hash the URL as this can cause unresolvable collisions. Instead
truncate the first 12 characters from a GUID. This gives a balance between shortness and collisions. In case of collisions, retry
twice then fall back to a GUID. In a scalable system I would make them even shorter but pregenerate them into a queue using encrypted
values of a number sequence. The queue would prevent database-locking bottlenecks.
- Added validation to the shorten form.
- Disabled controls when operations take place.
- Increased test coverage and error handling.
- User-defined-exception handling in the middleware to obviate future boilerplate growth.
- Upgrade .NET and Node to supported versions.

## Further Suggested Improvements
- Use MUI to display other UI elements with a shared style. I have left the CSS as is since it looks good as it is. However,
I would avoid adding large amounts of CSS unless restricted to generic library elements
- Switch to using a proper database.
- Add caching using Redis to replace the database or as a layer above.
- Make collision checking dynamic against the database during frontend validation via the API.
- Add authentication and role-based authorisation if needed.
- Filter list of URL's by user if needed. Requires schema change.
- Filter list of URL's by alias and URL.

## Project structure

- `backend/UrlShortener.Api/` — ASP.NET Core Web API, EF Core, and SQLite.
- `backend/UrlShortener.Tests/` — xUnit unit and integration tests.
- `frontend/` — React, TypeScript, Vite, and frontend tests.

## Requirements

- .NET 10 SDK
- Node.js 24 or later and npm
- Docker (optional, for containerized setup)

## Run locally

Start the API from the repository root:

```sh
dotnet run --project backend/UrlShortener.Api/UrlShortener.Api.csproj --launch-profile http
```

The API listens at `http://localhost:8080`; in Development, Swagger is available at `http://localhost:8080/swagger`.

In a second terminal, start the frontend:

```sh
cd frontend
npm ci
npm run dev
```

Open `http://localhost:3000`. Vite proxies API requests to the local backend. The backend creates its SQLite database on startup; by default it is `urlshortener.db` in the API's working directory. Set the `DatabasePath` configuration value to use a different location.

## Run with Docker

The repository includes Dockerfiles for each service, but no Compose file. Build the images from the repository root:

```sh
docker build -t url-shortener-api ./backend
docker build -t url-shortener-frontend ./frontend
```

Create a network and persistent database volume, then start both containers:

```sh
docker network create url-shortener
docker volume create urlshortener-data
docker run -d --name api --network url-shortener -p 8080:8080 -v urlshortener-data:/data url-shortener-api
docker run -d --name frontend --network url-shortener -p 3000:80 url-shortener-frontend
```

Open `http://localhost:3000`. The frontend's Nginx server proxies API requests to the `api` container. The SQLite database is stored in the `urlshortener-data` volume. To stop and remove the containers, run `docker rm -f frontend api`; the named volume remains available for the next run.

## API

| Method | Path | Description |
| --- | --- | --- |
| `POST` | `/shorten` | Create a shortened URL. Supply `fullUrl` and optionally `customAlias`. |
| `GET` | `/urls?pageNum=1&pageSize=10` | List URLs, newest first, with pagination. |
| `GET` | `/{alias}` | Redirect to the original URL. |
| `DELETE` | `/{alias}` | Delete a shortened URL. |

### Response codes

| Endpoint | Status | Meaning |
| --- | --- | --- |
| `POST /shorten` | `201 Created` | URL shortened successfully. |
| `POST /shorten` | `400 Bad Request` | Invalid request or alias, or the requested alias is already taken. |
| `GET /urls` | `200 OK` | URL page returned successfully. |
| `GET /urls` | `400 Bad Request` | `pageNum` or `pageSize` is less than 1. |
| `GET /{alias}` | `302 Found` | Redirecting to the original URL. |
| `GET /{alias}` | `404 Not Found` | No URL exists for the alias. |
| `DELETE /{alias}` | `204 No Content` | URL deleted successfully. |
| `DELETE /{alias}` | `404 Not Found` | No URL exists for the alias. |
| Any endpoint | `500 Internal Server Error` | Unexpected server error. |

### Create a short URL

Send a `POST` request with the original URL and an optional custom alias:

```http
POST http://localhost:8080/shorten
Content-Type: application/json

{
  "fullUrl": "https://example.com/very/long/path",
  "customAlias": "my-alias"
}
```

Successful response (`201 Created`):

```json
{
  "shortUrl": "http://localhost:8080/my-alias",
  "alias": "my-alias",
  "fullUrl": "https://example.com/very/long/path"
}
```

### List shortened URLs

Use `pageNum` and `pageSize` to select a page. Results are ordered newest first.

```http
GET http://localhost:8080/urls?pageNum=1&pageSize=10
```

Response (`200 OK`):

```json
{
  "urls": [
    {
      "alias": "my-alias",
      "fullUrl": "https://example.com/very/long/path",
      "shortUrl": "http://localhost:8080/my-alias"
    }
  ],
  "numPages": 1
}
```

### Redirect and delete

Opening the short URL redirects to the original URL (`302 Found`):

```http
GET http://localhost:8080/my-alias
```

Delete an alias (`204 No Content` on success):

```http
DELETE http://localhost:8080/my-alias
```

If `customAlias` is omitted when shortening, the API generates one. Aliases must be 2–64 ASCII letters, digits, or hyphens; custom aliases are trimmed before validation. Middleware-generated errors use a JSON object with an `error` field; framework request-validation errors may use ASP.NET Core's validation response format.

## Tests

Run backend tests from the repository root:

```sh
dotnet test backend/UrlShortener.sln
```

Run frontend tests and a production build from `frontend/`:

```sh
npm test
npm run build
```
