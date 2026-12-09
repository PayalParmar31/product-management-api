# Product Management API

A RESTful API for managing products with full CRUD operations, advanced filtering, and soft-archive (restore) capabilities. Built with Node.js, Express, and UUID for unique identifiers. Features SKU uniqueness enforcement, comprehensive validation, and an in-memory data store with O(1) lookups.

## Prerequisites

- **Node.js** v20 or higher
- **npm** v10 or higher

## Installation

```bash
# Clone the repository
git clone <repository-url>
cd product-management-api

# Install dependencies
npm install
```

## Running the Server

```bash
# Production mode
npm start

# Development mode with file watching
npm run dev
```

The server starts on **port 3000** by default (configurable via `PORT` environment variable).  
Access the API at `http://localhost:3000`.

## Running Tests

```bash
# Run all tests
npm test

# Run tests with coverage report
npm run test:coverage
```

Test suite includes unit tests for the model layer and integration tests for all API endpoints, targeting 85%+ coverage.

## API Endpoints

All endpoints are prefixed with `/products`.

| Method | Path | Description | Status Codes | Example curl |
|--------|------|-------------|--------------|--------------|
| GET | `/` | List all products with optional filters | 200, 400, 500 | `curl "http://localhost:3000/products?category=electronics&inStock=true"` |
| GET | `/:id` | Get a single product by ID | 200, 404, 500 | `curl "http://localhost:3000/products/550e8400-e29b-41d4-a716-446655440000"` |
| POST | `/` | Create a new product | 201, 400, 409, 422, 500 | `curl -X POST "http://localhost:3000/products" -H "Content-Type: application/json" -d '{"name":"Laptop Pro","sku":"LAP-PRO-001","price":1299.99}'` |
| PATCH | `/:id` | Update an existing product | 200, 400, 404, 409, 422, 500 | `curl -X PATCH "http://localhost:3000/products/550e8400-e29b-41d4-a716-446655440000" -H "Content-Type: application/json" -d '{"price":1199.99,"stock":15}'` |
| DELETE | `/:id` | Soft-archive a product | 200, 404, 500 | `curl -X DELETE "http://localhost:3000/products/550e8400-e29b-41d4-a716-446655440000"` |
| DELETE | `/:id/restore` | Restore a soft-archived product | 200, 404, 500 | `curl -X DELETE "http://localhost:3000/products/550e8400-e29b-41d4-a716-446655440000/restore"` |

> **Note:** The restore endpoint uses `DELETE /:id/restore` to align with the soft-archive pattern (archive = DELETE, restore = reverse of DELETE).
>
> **Status codes:** 200=OK, 201=Created, 400=Validation Error, 404=Not Found, 409=SKU Conflict, 422=Semantic Validation Error, 500=Server Error.

## Query Parameters for GET /products

| Parameter | Type | Description | Example |
|-----------|------|-------------|---------|
| `category` | string | Filter by product category (`electronics`, `clothing`, `food`, `books`, `other`) | `?category=electronics` |
| `status` | string | Filter by product status (`active`, `inactive`, `discontinued`) | `?status=active` |
| `minPrice` | number | Minimum price (inclusive) | `?minPrice=100` |
| `maxPrice` | number | Maximum price (inclusive) | `?maxPrice=500` |
| `inStock` | string | Filter by stock availability (`"true"` = stock > 0, `"false"` = stock = 0) | `?inStock=true` |
| `search` | string | Case-insensitive search across name, SKU, and description | `?search=laptop` |

Multiple filters can be combined:  
`GET /products?category=electronics&minPrice=100&maxPrice=1000&inStock=true&search=pro`

## Response Format

All API responses follow a consistent envelope structure:

```json
{
  "success": true,
  "data": { ... } | [ ... ] | { "message": "..." } | null,
  "error": null | { "message": "...", "code": "...", "details": [ ... ] }
}
```

| Field | Type | Description |
|-------|------|-------------|
| `success` | boolean | `true` for successful responses, `false` for errors |
| `data` | any | Response payload (product object, array, or message object). `null` on error. |
| `error` | object \| null | Error details when `success: false`. Contains `message` (human-readable), `code` (machine-readable), and optional `details` array. |

**Success example (GET /products/:id):**
```json
{
  "success": true,
  "data": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "name": "Laptop Pro",
    "sku": "LAP-PRO-001",
    "description": "High-performance laptop",
    "category": "electronics",
    "price": 1299.99,
    "stock": 10,
    "status": "active",
    "createdAt": "2024-01-15T10:30:00.000Z",
    "archivedAt": null
  },
  "error": null
}
```

**Error example (409 Conflict):**
```json
{
  "success": false,
  "data": null,
  "error": {
    "message": "SKU already exists",
    "code": "CONFLICT",
    "details": ["sku must be unique"]
  }
}
```

## Product Schema

### Response Object (all endpoints)

All product responses include every field below. Fields marked "Auto-generated" or "Auto-managed" are set by the server.

| Field | Type | Description |
|-------|------|-------------|
| `id` | string (UUID) | Unique identifier (generated on create) |
| `name` | string | Product name (1-255 chars, trimmed) |
| `sku` | string | Stock Keeping Unit - must be unique across all products including archived |
| `description` | string | Product description (trimmed; empty string if not provided) |
| `category` | string | One of: `electronics`, `clothing`, `food`, `books`, `other` (default: `other`) |
| `price` | number | Price in dollars (positive, max 2 decimal places) |
| `stock` | integer | Stock quantity (non-negative integer; default: `0`) |
| `status` | string | One of: `active`, `inactive`, `discontinued` (default: `active`) |
| `createdAt` | string (ISO 8601) | Creation timestamp |
| `archivedAt` | string (ISO 8601) \| null | Soft-archive timestamp (`null` = active, set = archived) |

### Request Body (POST /products)

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `name` | string | Yes | Product name (non-empty, trimmed) |
| `sku` | string | Yes | Unique SKU (non-empty, trimmed) |
| `price` | number | Yes | Price in dollars (positive, max 2 decimal places) |
| `description` | string | No | Optional description (trimmed) |
| `category` | string | No | Category enum (default: `other`) |
| `stock` | integer | No | Initial stock (default: `0`) |
| `status` | string | No | Status enum (default: `active`) |

### Request Body (PATCH /products/{id})

All fields optional. Only provided fields are updated.

| Field | Type | Description |
|-------|------|-------------|
| `name` | string | Product name (non-empty, trimmed) |
| `sku` | string | SKU (must remain unique if changed, non-empty, trimmed) |
| `description` | string | Product description (trimmed) |
| `category` | string | Category enum |
| `price` | number | Price in dollars (positive, max 2 decimal places) |
| `stock` | integer | Stock quantity (non-negative integer) |
| `status` | string | Status enum |

## Project Folder Structure

```
product-management-api/
├── src/
│   ├── index.js                 # Entry point, starts server on PORT
│   ├── app.js                   # Express app factory with middleware & routes
│   ├── controllers/
│   │   └── productController.js # Request handlers for all endpoints
│   ├── middleware/
│   │   ├── catchAsync.js        # Wrapper for async route handlers
│   │   └── errorHandler.js      # Centralized error handling & 404
│   ├── models/
│   │   └── product.js           # ProductStore class (in-memory store + validation)
│   ├── routes/
│   │   └── products.js          # Route definitions with validators
│   └── validators/
│       └── productValidator.js  # express-validator chains for create/update/query
├── tests/
│   ├── product.model.test.js    # Unit tests for ProductStore
│   └── products.api.test.js     # Integration tests for all endpoints
├── package.json
├── package-lock.json
└── README.md
```

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3000` | HTTP server port |
| `NODE_ENV` | `development` | Environment mode (`development`, `production`, `test`) |

Example:
```bash
PORT=8080 NODE_ENV=production npm start
```

## Contributing

1. Fork the repository and create a feature branch from `main`.
2. Write tests for any new functionality or bug fixes.
3. Ensure all tests pass (`npm test`) and coverage remains above 85%.
4. Follow the existing code style (ES modules, async/await, JSDoc comments).
5. Submit a pull request with a clear description of changes.

## License

MIT License - see [LICENSE](LICENSE) file for details.