# Sprint 5 and 6 status (27 December 2026)

Merged into `main` on 27 December 2026 (pull request 3), after both sprint end dates (11 and 25 December). The Product Owner has not accepted it yet.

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
- Generation was tried with real online models through OpenRouter on 30 December 2026 (`openai/gpt-oss-120b`, `openai/gpt-oss-20b`, `google/gemma-4-31b-it`). Six elements took 10 to 32 seconds. A local Ollama model has not been tried, and the 90 second target for 10 elements has not been measured.
- `execute` on an adapter rejects until the Vitest runner exists (Sprint 9). Approval and editing of cases are in [sprint-7-status.md](sprint-7-status.md).
