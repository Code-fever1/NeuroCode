# Sprint 7 status (30 December 2026)

Sprint 7 runs from 28 December 2026 to 8 January 2027. The code is written but not merged, reviewed by the team or accepted.

| Story                  | What exists                                                                                                                                 | Where                                                                             |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| US-11 Review           | Cases grouped by element with filter and search; confirm, approve, reject, edit, add, copy, delete, approve all checked cases; who wrote it | `src/generation/plans.ts`, `src/extension/reviewFlow.ts`, `webview/src/Cases.tsx` |
| US-12 Plan files       | Every review change is saved to `.neurocode/plans/draft.json` with an atomic write and a fixed order                                        | `src/generation/plans.ts`, `src/storage/jsonStore.ts`                             |
| US-24 Privacy controls | Preview of the exact text, `.neurocodeignore`, privacy mode without source code, secret redaction                                           | `src/generation/pipeline.ts`, `src/security/`                                     |
| US-25 Local model      | Address, model name and connection test for a local service                                                                                 | `src/llm/`, `src/extension/session.ts`                                            |

## Limits

- US-25 has not been tried with a real local model such as Ollama.
- There is one plan file per project. Several named plans are not supported.
- `.neurocodeignore` supports comments, `*`, `**`, `?` and folder names. It does not support `!` exceptions.
- Approved cases are saved but not run. The Vitest runner is Sprint 9.
