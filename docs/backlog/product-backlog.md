# Product backlog

Source: NeuroCode SRS v1.9, Table 18, in priority order. High items are the minimum for the mid-term demonstration and the pilot. Status is the state of this repository, not a claim that the Product Owner has accepted the sprint.

| ID    | Epic  | Feature                                                                                        | Priority | Status in this repo                                                                      |
| ----- | ----- | ---------------------------------------------------------------------------------------------- | -------- | ---------------------------------------------------------------------------------------- |
| PB-01 | EP-01 | Activity bar, commands (Scan, Generate, Run, Rerun Failed, Open Dashboard, Export), status bar | High     | Implemented (US-01)                                                                      |
| PB-02 | EP-01 | React webview dashboard and typed message bridge                                               | High     | Implemented (US-02)                                                                      |
| PB-03 | EP-02 | Project-type detection with manual override                                                    | High     | Implemented (US-03)                                                                      |
| PB-04 | EP-02 | Web scanner: routes, forms, fields, navigation, unit extraction                                | High     | In progress (US-04)                                                                      |
| PB-05 | EP-02 | OpenAPI 3.0/3.1 parsing                                                                        | High     | Code complete, not merged                                                                |
| PB-06 | EP-02 | Express route, handler, and service extraction                                                 | High     | Code complete, not merged                                                                |
| PB-07 | EP-02 | Inventory tree, counts, jump to source                                                         | High     | In progress (US-07)                                                                      |
| PB-08 | EP-03 | Provider-agnostic LLM client and connection test                                               | High     | Settings, client, and mock are in place (US-08). Generation is Sprint 6.                 |
| PB-09 | EP-03 | Grounded prompts and schema-constrained unit and integration cases                             | High     | Code complete, not merged                                                                |
| PB-10 | EP-03 | Validation, one repair, de-duplication, inventory cross-check                                  | High     | Code complete, not merged                                                                |
| PB-11 | EP-04 | Review, edit, add, delete, approve, reject                                                     | High     | Not started (Sprint 7)                                                                   |
| PB-12 | EP-04 | Persist plans under `.neurocode/plans/`                                                        | High     | Not started (Sprint 7)                                                                   |
| PB-13 | EP-05 | Vitest unit runner: render `.test.ts`, execute, coverage                                       | High     | Not started (Sprint 9). Programmatic Vitest spike only.                                  |
| PB-14 | EP-05 | Vitest integration runner with mocked boundaries                                               | High     | Not started (Sprint 10)                                                                  |
| PB-15 | EP-05 | Express handler plus service, in process                                                       | High     | Not started (Sprint 10)                                                                  |
| PB-16 | EP-05 | Run profiles and guardrails                                                                    | High     | Not started (Sprint 9)                                                                   |
| PB-17 | EP-06 | Live results by status and category                                                            | High     | Not started (Sprint 11)                                                                  |
| PB-18 | EP-06 | Failure evidence                                                                               | High     | Not started (Sprint 11)                                                                  |
| PB-19 | EP-07 | Rerun failed cases                                                                             | High     | Command is registered (US-01). Behaviour is Sprint 12.                                   |
| PB-20 | EP-08 | SecretStorage and redaction                                                                    | High     | Implemented with US-08. Privacy-mode UI is PB-28.                                        |
| PB-21 | EP-09 | Single `.vsix`, cross-platform install                                                         | High     | `npm run package` is in CI. The install check is Sprint 14.                              |
| PB-22 | EP-09 | Pilot and KPIs                                                                                 | High     | Not started (Sprint 15)                                                                  |
| PB-23 | EP-03 | Change-aware re-run from the Git diff                                                          | Medium   | Not started (Sprint 12)                                                                  |
| PB-24 | EP-06 | Plain-language failure summaries                                                               | Medium   | Not started (Sprint 11)                                                                  |
| PB-25 | EP-07 | HTML, JSON, and Markdown export                                                                | Medium   | Not started (Sprint 12)                                                                  |
| PB-26 | EP-07 | Run history and comparison                                                                     | Medium   | Not started (Sprint 12)                                                                  |
| PB-27 | EP-05 | Flaky classification                                                                           | Medium   | Not started (Sprint 10)                                                                  |
| PB-28 | EP-08 | Payload preview, `.neurocodeignore`, privacy mode                                              | Medium   | Not started (Sprint 7). Redaction exists.                                                |
| PB-29 | EP-08 | Local model via an OpenAI-compatible endpoint                                                  | Medium   | Settings and client exist (US-08). Generation against a local model is Sprint 7 (US-25). |
| PB-30 | EP-04 | Coverage matrix                                                                                | Medium   | Not started (Sprint 8)                                                                   |
| PB-31 | EP-01 | First-run walkthrough and sample project                                                       | Medium   | Not started (Sprint 14). NC-Shop and NC-API are the fixtures.                            |
| PB-32 | EP-05 | Pre-flight check of imports and signatures                                                     | Medium   | Not started (Sprint 10)                                                                  |
| PB-33 | EP-07 | Export approved cases as Vitest files                                                          | Low      | Not started (Sprint 13)                                                                  |
| PB-34 | EP-07 | VS Code Test Explorer                                                                          | Low      | Not started (Sprint 13)                                                                  |
| PB-35 | EP-07 | JUnit XML                                                                                      | Low      | Not started (Sprint 13)                                                                  |
| PB-36 | EP-05 | Adapter extension point                                                                        | Low      | Code complete, not merged                                                                |
| PB-37 | EP-02 | Architecture file ingest or generate, then confirm                                             | High     | Code complete, not merged                                                                |

Epics are EP-01 through EP-09 in SRS Table 17. User stories US-01 through US-35 are SRS Table 19. Story points are SRS Table 20 (192 points) plus enablers EN-01 through EN-09 in Table 21 (58 points). The release total is 250 points.
