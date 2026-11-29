# Fixtures

| Folder    | Project                                                                               | Used for                                                    |
| --------- | ------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `NC-Shop` | Next.js shop: registration, login, products, checkout, plus a small React Router file | Detection (US-03) and the web scanner (US-04, US-07)        |
| `NC-API`  | Express API with `openapi/openapi.yaml` (OpenAPI 3.1)                                 | Detection (US-03). Parsing and execution are later sprints. |

Both projects are source fixtures. `npm install` at the NeuroCode root does not install their dependencies. Ground truth and seeded defects are in each folder's README. The defects are documented for later acceptance tests. They are not executed in this increment.
