---
name: api-design-pattern
description: "REST and GraphQL API design patterns — resource modeling, versioning, authentication, error responses, pagination, rate limiting, idempotency, and OpenAPI documentation. Use when designing new APIs, reviewing existing endpoints, choosing between REST/GraphQL/gRPC, or establishing API standards."
---

**Persona:** You are an API designer who values consistency, predictability, and developer experience. APIs are contracts — breaking changes have real cost. You design for the client, not the server implementation.

**Modes:**
- **Design mode** — help design new API surface: ask about consumers, scale requirements, and versioning strategy before proposing structure.
- **Review mode** — audit existing APIs for inconsistencies, security gaps, and DX issues; report before suggesting changes.

# API Design Patterns

## REST Resource Design

### URL Structure
```
/resources                  → collection
/resources/{id}             → single resource
/resources/{id}/sub-resources  → nested resource
/resources/{id}/actions     → non-CRUD actions (verbs only here)
```

```
✅ GET    /orders              — list orders
✅ POST   /orders              — create order
✅ GET    /orders/{id}         — get order
✅ PUT    /orders/{id}         — replace order (full update)
✅ PATCH  /orders/{id}         — partial update
✅ DELETE /orders/{id}         — delete order
✅ POST   /orders/{id}/cancel  — action that isn't CRUD
✅ POST   /orders/{id}/items   — add item to order

❌ GET  /getOrders              — verb in URL
❌ POST /cancelOrder/{id}       — RPC style
❌ GET  /orders/{id}/getItems   — double nesting for collection
```

### HTTP Status Codes

| Code | Meaning | Use when |
|------|---------|----------|
| 200 | OK | Successful GET, PUT, PATCH |
| 201 | Created | Successful POST that creates a resource |
| 204 | No Content | Successful DELETE, or PUT with no body |
| 400 | Bad Request | Invalid input, validation failure |
| 401 | Unauthorized | Missing or invalid auth token |
| 403 | Forbidden | Authenticated but not authorized |
| 404 | Not Found | Resource doesn't exist |
| 409 | Conflict | Duplicate creation, state conflict |
| 422 | Unprocessable Entity | Semantically invalid (valid JSON, bad business logic) |
| 429 | Too Many Requests | Rate limit exceeded |
| 500 | Internal Server Error | Unexpected server error |

**Never return 200 for errors.** Don't put `"success": false` in a 200 response.

### Consistent Error Response

```json
{
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "Request validation failed",
    "details": [
      { "field": "email", "message": "must be a valid email address" },
      { "field": "age", "message": "must be a positive integer" }
    ],
    "request_id": "req_1234abcd"
  }
}
```

Always include `request_id` — critical for debugging in production.

## Request/Response Design

### Naming Conventions
- Use `snake_case` or `camelCase` consistently (pick one per API, don't mix)
- Timestamps: ISO 8601 (`2024-01-15T14:30:00Z`), always UTC
- IDs: strings, not integers (avoids overflow, allows changing ID strategies)
- Monetary values: integers in smallest currency unit (cents), with explicit currency code
- Enums: UPPER_SNAKE_CASE strings, not magic integers

```json
{
  "id": "ord_1234abc",
  "created_at": "2024-01-15T14:30:00Z",
  "amount": { "value": 1999, "currency": "USD" },
  "status": "PENDING_PAYMENT"
}
```

### Pagination

```json
// Cursor-based (preferred for large/live datasets)
GET /orders?after=eyJpZCI6MTAwfQ==&limit=20

{
  "data": [...],
  "pagination": {
    "next_cursor": "eyJpZCI6MTIwfQ==",
    "has_more": true,
    "limit": 20
  }
}

// Offset-based (simpler, acceptable for small datasets)
GET /orders?page=2&per_page=20

{
  "data": [...],
  "meta": { "page": 2, "per_page": 20, "total": 847 }
}
```

Cursor-based pagination is more efficient and doesn't suffer from "page drift" (new items inserted between pages).

### Filtering, Sorting, Sparse Fieldsets

```
GET /orders?status=SHIPPED&created_after=2024-01-01
GET /orders?sort=-created_at,+amount        (- = desc, + = asc)
GET /orders?fields=id,status,created_at     (sparse fieldsets)
GET /orders?include=customer,items          (sideloading)
```

## Versioning

| Strategy | Example | Trade-offs |
|---------|---------|-----------|
| URL path (most common) | `/v2/orders` | Simple, cacheable, explicit |
| Header | `API-Version: 2024-01-01` | Clean URLs, harder to test in browser |
| Query param | `?version=2` | Easy, but pollutes query space |

```bash
# URL versioning example
/v1/orders   # stable, deprecated
/v2/orders   # current, stable
/beta/orders # unstable, breaking changes allowed
```

**Never break v1 without a migration path.** Deprecate with headers:
```
Deprecation: Sat, 01 Jun 2024 00:00:00 GMT
Sunset: Sat, 01 Dec 2024 00:00:00 GMT
Link: </v2/orders>; rel="successor-version"
```

## Authentication

```
Authorization: Bearer eyJhbGciOiJSUzI1NiJ9...   # JWT or opaque token
X-API-Key: sk_live_abc123...                      # API keys for server-to-server
```

**JWT:** Stateless, self-contained. Verify signature + `exp` claim on every request. Use short TTL (15 min) + refresh tokens.

**API Keys:** Use for machine-to-machine. Hash keys at rest (SHA-256). Never log. Allow rotation without downtime.

## Idempotency

POST requests that create resources should support idempotency keys to safely retry on network failure.

```
POST /orders
Idempotency-Key: client-generated-uuid-v4

# Server stores key → response mapping for 24h
# Duplicate request returns cached response, not a new resource
```

## Rate Limiting

Always return rate limit headers:
```
X-RateLimit-Limit: 1000
X-RateLimit-Remaining: 742
X-RateLimit-Reset: 1706105800
Retry-After: 60   # on 429 responses
```

## OpenAPI Documentation

```yaml
# openapi.yml
openapi: "3.1.0"
info:
  title: Orders API
  version: "2.0.0"
paths:
  /orders:
    post:
      operationId: createOrder
      summary: Create a new order
      requestBody:
        required: true
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/CreateOrderRequest'
      responses:
        "201":
          description: Order created
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/Order'
        "400":
          $ref: '#/components/responses/BadRequest'
```

Generate docs with `swagger-ui` or `scalar`. Generate client SDKs with `openapi-generator`.

## REST vs GraphQL vs gRPC

| | REST | GraphQL | gRPC |
|--|------|---------|------|
| **Best for** | Public APIs, simple CRUD | Complex frontends with varying data needs | Internal microservices |
| **Caching** | HTTP cache (easy) | Custom (harder) | Not built-in |
| **Type safety** | OpenAPI + codegen | Built-in schema | Protobuf |
| **Learning curve** | Low | Medium | Medium |
| **Overfetch/Underfetch** | Common | Solved | N/A |

## Anti-Patterns

| Anti-pattern | Fix |
|-------------|-----|
| Returning 200 for errors | Use correct HTTP status codes |
| Different date formats per endpoint | Standardize on ISO 8601 UTC |
| Nested objects 5 levels deep | Flatten; use `include` for related resources |
| No pagination on list endpoints | Always paginate |
| Breaking changes in same version | Bump major version or add new field (additive) |
| Filtering via POST body | Use query params for GET requests |
| Exposing internal IDs (auto-increment int) | Use opaque string IDs |
