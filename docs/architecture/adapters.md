# Project-type adapters (FR-27, US-34)

An adapter implements `ExecutionAdapter` from `src/adapters/types.ts`:

| Member                                  | Purpose                                                                |
| --------------------------------------- | ---------------------------------------------------------------------- |
| `id`                                    | Unique name. Registering the same id twice throws.                     |
| `detect(types)`                         | Whether the adapter handles a detected project.                        |
| `scan(context)`                         | Returns an `Inventory` whose file paths are relative to the workspace. |
| `buildContext(root, inventory, symbol)` | The facts generation may use for one element.                          |
| `execute(caseIds)`                      | Runs approved cases. Rejects until Sprint 9.                           |

Register it on an `AdapterRegistry`. `scanWorkspace` accepts a registry, so a new project type needs no change to the scanner, generator or session. The built-in adapters are `web` (React, Next.js) and `api` (Express, OpenAPI).
