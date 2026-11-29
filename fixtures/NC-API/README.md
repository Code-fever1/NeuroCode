# NC-API

Express fixture with an OpenAPI 3.1 document (SRS AT-02, and later AT-04, AT-05, and AT-11). Detection is in scope for Sprint 3. Parsing the document and extracting routes from the handlers is Sprint 5 (US-05, US-06). Running the handler and the service in process is Sprint 10 (US-14).

## Detection evidence

- `dependency "express"` in `package.json`
- `OpenAPI document openapi/openapi.yaml`

The detected types are `express` and `openapi`.

## OpenAPI document

`openapi/openapi.yaml` is OpenAPI 3.1.0. `GET /health` and `POST /orders` use `$ref` into `components/schemas` (`Health`, `OrderRequest`, `Order`). `OrderRequest.quantity` has `minimum: 1`. The file is not parsed yet. Sprint 5 owns `$ref` resolution.

## Source layout

| File                         | Role                                                        |
| ---------------------------- | ----------------------------------------------------------- |
| `src/index.ts`               | `app.get('/health')` and `app.post('/orders', createOrder)` |
| `src/orders/orderHandler.ts` | `createOrder` calls `placeOrder`                            |
| `src/orders/orderService.ts` | `placeOrder`                                                |

## Seeded defect (not executed yet)

AT-11: a negative quantity should be HTTP 400. `placeOrder` does not reject `quantity` below 1, and `createOrder` maps every thrown error to HTTP 500. The integration runner that would fail this case is Sprint 10. No server is started by the current tests.
