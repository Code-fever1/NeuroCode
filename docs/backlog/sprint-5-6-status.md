# Sprint 5 and 6 status (27 December 2026)

Code complete in the working tree. Not yet done by the Definition of Done: it is not merged through a reviewed pull request, CI has not run on it, and the Product Owner has not accepted it. It was also written after both sprint end dates (11 and 25 December).

| Story                   | What exists                                                                                                                              | Where                                                     |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| US-05 OpenAPI           | 3.0/3.1 JSON and YAML, local and relative `$ref`, parameters, body, responses, security, errors with file and line                       | `src/scanner/openapi.ts`                                  |
| US-06 Express           | Routes, `route()` chains, router mounts across files, handlers, services, unresolved routes flagged; manual add, edit and remove (FR-12) | `src/scanner/express.ts`, `src/scanner/inventoryEdits.ts` |
| US-34 Adapters          | `detect`, `scan`, `buildContext`, `execute` with a registry                                                                              | `src/adapters/`, `docs/architecture/adapters.md`          |
| US-35 Architecture file | Ingest, Markdown outline, generation from the scan, confirmation, cross-check, uncovered list, `project.json`                            | `src/architecture/`                                       |
| US-09 Generation        | Requirements typed or from `.md`/`.txt`, linking, clarification questions, unit then integration cases                                   | `src/requirements/`, `src/generation/`, `prompts/`        |
| US-10 Validation        | Schema check per case, one repair, duplicate merge, Unverified, contradiction check, expected-output confirmation                        | `src/generation/`                                         |

## Limits

- Requirements documents must be Markdown or plain text. Word and PDF are not read.
- Ambiguity questions come from fixed rules (no linked element, vague wording, no observable result), not from the model.
- The contradiction check asks the model, so it can miss a contradiction. The report says when the check did not run.
- The 90 second target for a batch of 10 elements has not been measured with a real model. Each request times out after 90 seconds.
- Generation was tested with scripted model replies only, not with a real cloud or Ollama model.
- `execute` on an adapter rejects until the Vitest runner exists (Sprint 9). Approval and editing of cases are Sprint 7.
