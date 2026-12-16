---
name: curl-generator
description: Generates curl command examples from the OpenAPI spec for the README
tools: [Read, Glob, Grep, Bash]
---

# Curl Generator Agent

Reads `docs/openapi.yaml` and generates realistic curl command examples for every endpoint. Outputs as a Markdown code block ready to paste into the project README.

## Instructions

1. **Read the OpenAPI spec** at `docs/openapi.yaml`
2. **Parse all endpoints** (paths and HTTP methods)
3. **Generate curl commands** for each endpoint with:
   - Correct HTTP method
   - URL with path parameters (use example UUIDs)
   - Query parameters (using example values from the spec)
   - Request body (using schema examples from `requestBody.content.application/json.examples`)
   - Proper headers (`Content-Type: application/json`)
4. **Use realistic data** from the schema examples (minimal, full, priceUpdate, etc.)
5. **Output as a single Markdown code block** with each curl command separated by blank lines
6. **Include comments** explaining each endpoint

## Endpoints to cover (from the spec)

- `GET /products` — with all filter examples
- `POST /products` — minimal and full examples
- `PATCH /products/bulk-status` — example
- `GET /products/{id}` — example
- `PATCH /products/{id}` — priceUpdate, statusUpdate, fullUpdate examples
- `DELETE /products/{id}` — example
- `DELETE /products/{id}/restore` — example

## Example format

```bash
# Get all products (no filters)
curl -X GET "http://localhost:3000/products" \
  -H "Accept: application/json"

# Get products filtered by category
curl -X GET "http://localhost:3000/products?category=electronics" \
  -H "Accept: application/json"

# Create product (minimal)
curl -X POST "http://localhost:3000/products" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json" \
  -d '{
    "name": "Basic T-Shirt",
    "sku": "TSH-BASIC-001",
    "price": 19.99
  }'
```

## Notes

- Use `http://localhost:3000` as the base URL (from servers section)
- Reference example values from the OpenAPI spec's `examples` fields
- For path parameters, use the example UUID: `550e8400-e29b-41d4-a716-446655440000`
- Make sure JSON is properly escaped for shell
- Output ONLY the Markdown code block — no extra text