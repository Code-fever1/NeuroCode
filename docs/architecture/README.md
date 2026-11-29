# Architecture

This is the Sprint 2 architecture record (EN-02). It follows Figure 2 and the design decisions in SRS v1.9 Table 4. The figure itself is in the SRS. The pipeline it describes is:

**Scan → Generate unit and integration cases → Review and approve → Execute with Vitest → Report.**

Inputs are the user's requirements, the project architecture file (`.neurocode/architecture.json`), and the source scan. Ambiguous requirements are clarified. Expected outputs are confirmed. Only approved cases run. The report is traced back to the architecture entry, the requirement, and the inventory element.

```mermaid
flowchart LR
  subgraph inputs [Inputs]
    Req[Requirements]
    Arch["architecture.json"]
    Code[Source]
  end
  subgraph host [Extension host]
    Detect[Project detection]
    Scan[Web and API scanners]
    Inv[Inventory]
    Prompt[Prompt builder]
    Llm[LLM provider]
    Validate[Schema validator]
    Review[Review and approval]
    Vitest[Vitest runner]
    Report[Report and history]
  end
  subgraph ui [VS Code UI]
    Tree[Inventory tree]
    Dash[React dashboard]
    Status[Status bar]
  end
  Code --> Detect --> Scan --> Inv
  Req --> Prompt
  Arch --> Prompt
  Inv --> Prompt --> Llm --> Validate --> Review
  Review --> Vitest --> Report
  Inv --> Tree
  Inv --> Dash
  Report --> Dash
  host --> Status
```

Generation and failure summaries are the only steps that call an LLM. Scanning, review, execution, the dashboard, history, and export are local. A local OpenAI-compatible endpoint (for example Ollama) can stand in for the cloud model.

## Components

| Component                                              | Responsibility                                                             | Code in this increment                                           |
| ------------------------------------------------------ | -------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Extension host                                         | Commands, status bar, SecretStorage, file watcher                          | `src/extension/`                                                 |
| React dashboard                                        | Editor-tab webview. Typed `postMessage` only. Strict CSP.                  | `webview/`, `src/panel/`                                         |
| Inventory tree                                         | Activity-bar tree, counts, jump to source                                  | `src/scanner/inventoryTree.ts`, `src/extension/inventoryView.ts` |
| Project detection                                      | React/Vite, Next.js, Express, OpenAPI, mixed workspace, manual override    | `src/scanner/detectProjectType.ts`                               |
| Web scanner                                            | App Router, Pages Router, React Router, forms, navigation, units           | `src/scanner/webScanner.ts`, `src/scanner/extractUnits.ts`       |
| Inventory store                                        | `.neurocode/inventory.json`, atomic write, single-file rescan              | `src/scanner/inventory.ts`                                       |
| Schemas                                                | Test-case JSON Schema and architecture-file JSON Schema                    | `schemas/`, `src/schema/validate.ts`                             |
| LLM provider                                           | Cloud, local, and mock. Mock is used when tests must not call the network. | `src/llm/`                                                       |
| Secret redaction                                       | Keys, bearer tokens, `.env` passwords, connection strings                  | `src/security/redactSecrets.ts`                                  |
| API scanner, review UI, Vitest product runner, reports | Later sprints (5, 7, 9, 12)                                                | Not in this increment                                            |

Each project type is intended to be an adapter with `detect`, `scan`, `buildContext`, and `execute` (SRS D and FR-27). The adapter registry is Sprint 5 (US-34). Detection and the web scan are plain modules until that registry exists.

## Decisions that bind this increment

| ID  | Decision                  | What the code does now                                                                                          |
| --- | ------------------------- | --------------------------------------------------------------------------------------------------------------- |
| D1  | Local-first               | No hosted backend. Only provider calls leave the machine, and generation is not wired yet.                      |
| D2  | Structure-first grounding | The web scanner uses the TypeScript compiler API and ts-morph. Routes come from files and JSX, not from an LLM. |
| D3  | Test plan as data         | Cases are JSON validated by `schemas/test-case.schema.json`. They are not executed as code.                     |
| D9  | Provider-agnostic client  | `LlmProvider` with an OpenAI-compatible implementation and a mock. The key is stored in SecretStorage.          |
| D10 | Portable storage          | Inventory JSON under `.neurocode/`. Plans are Sprint 7. SQLite history is Sprint 12.                            |
| D12 | Native UI                 | React webview, nonce CSP, VS Code theme variables, validated messages.                                          |
| D14 | Architecture file         | Schema and cross-check function exist. The confirm-before-generation flow is US-35 (Sprint 5).                  |

## Schemas

- [Test-case schema](test-case-schema.md)
- [Architecture file](architecture-file.md)

## Message bridge

The dashboard and the host exchange JSON only.

Host to webview: `{ "type": "state", "state": DashboardState }`. `DashboardState` never contains the API key. It has `provider.keyConfigured`.

Webview to host: `ready`, `scanProject`, `openProviderSettings`, `testConnection`, `removeApiKey`, and `setView` with `overview`, `inventory`, or `provider`. Anything else is rejected and logged. The parser is `parseIncomingMessage` in `src/panel/messages.ts`.

The last view is stored in `workspaceState` under `neurocode.dashboardView` and sent again when the panel opens.
