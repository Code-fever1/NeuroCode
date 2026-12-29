# NeuroCode Software Quality Analyzer

NeuroCode is a Visual Studio Code extension for students, freelancers, and small teams who ship React or Next.js applications and Express or OpenAPI APIs without a dedicated QA person. It detects the project, inventories the unit-testable code, and is being built to propose positive, negative, and boundary unit tests, plus integration tests for modules that work together, then run the approved cases with Vitest inside the editor.

Phase 1 does not drive a browser and does not run end-to-end or system tests. The approved scope is Software Requirements Specification version 2.2 (3 December 2026), group F26SE041, University of Central Punjab.

This repository version is **0.0.7**. It contains the work the SRS describes as Sprints 1 to 6, and the review and privacy work of Sprint 7. The SRS reserves `v0.1.0` for the Sprint 8 mid-term release, so this package is not that release.

The commits on `main` before 4 October 2026 are an early scaffold. That scaffold included a browser and HTTP runner. SRS v1.9 removed browser and end-to-end testing from Phase 1. Those runners are not part of this version.

## Team

| Name                    | Registration  | Role                                                                            |
| ----------------------- | ------------- | ------------------------------------------------------------------------------- |
| Muhammad Hammad Mahmood | L1F23BSSE0058 | Developer: extension shell, LLM integration, generation pipeline                |
| Syed Alijah Muhammad    | L1F23BSSE0073 | Group leader and Scrum Master. Developer: dashboard, web scanner, Vitest runner |
| Ibraheem Shahab Hashmi  | L1F23BSSE0028 | Developer: API and Express discovery, fixtures, run history                     |
| Alina Farooq            | L1F23BSSE0361 | Developer: review UI, failure summaries, coverage matrix, reporting             |

Advisor and Product Owner: Shah Nawaz.

Repository: https://github.com/Code-fever1/NeuroCode

## What works in this version

- Activity-bar **NeuroCode** icon and the inventory tree.
- Command palette: Scan Project, Generate Test Cases, Run Approved Tests, Rerun Failed Tests, Open Dashboard, Export Report, Configure LLM Provider, Remove LLM API Key, Test LLM Connection.
- Status bar text: Idle, Scanning, Generating, Running, and Completed with n failures. Scan and the later-sprint commands move the status. A completed test run, which is what sets the failure count, arrives with the Vitest runner in Sprint 9.
- React dashboard in an editor tab. It follows the VS Code light, dark, and high-contrast theme variables, restores the last tab (Home, Code found, Architecture, Requirements, Test cases, or AI model), and loads no remote scripts.
- Project-type detection for Next.js, React with Vite, Express, and an OpenAPI document, including a workspace that contains one web folder and one API folder. The setting `neurocode.projectTypeOverride` replaces detection for a single-project workspace. An unsupported folder gets a warning that names the override setting.
- LLM provider settings for a cloud model or a local OpenAI-compatible model (the local default is Ollama at `http://127.0.0.1:11434/v1`). The API key is stored in VS Code Secret Storage. It is not a setting, and it is not written into `.neurocode/` or the dashboard state. Empty and whitespace-only keys are rejected. A key can be removed.
- Web scanner for a React or Next.js project: App Router pages (route groups and dynamic segments), Pages Router pages, React Router `<Route path>`, forms and field constraints, links and buttons, and exported functions, hooks, validators, and utilities with signatures and call dependencies.
- Inventory written to `.neurocode/inventory.json`, an activity-bar tree grouped by page with counts, and a single-file rescan when a source file changes.
- JSON Schema for a test case and for `.neurocode/architecture.json`, with validators and an architecture cross-check.
- Spikes for ts-morph unit extraction, the Vitest Node API, and schema-constrained LLM output. With no API key, tests use the mock provider.

Added for Sprints 5 and 6 (details and limits in `docs/backlog/sprint-5-6-status.md`):

- OpenAPI 3.0 and 3.1 parsing with `$ref` resolution, and Express route, handler and service discovery.
- Adding, editing and removing inventory elements by hand.
- A project-type adapter registry.
- The architecture file: supplied, built from a Markdown outline, or generated from the scan, then confirmed.
- Requirements typed or attached (`.md`, `.txt`), with clarification questions.
- Grounded unit and integration test cases saved to `.neurocode/plans/draft.json`, validated, repaired once, de-duplicated, and marked when unverified or contradicting a requirement.

Added in 0.0.7 (Sprint 7, details in `docs/backlog/sprint-7-status.md`):

- Review of each case: confirm the expected result, approve, reject, edit, add, copy or delete.
- A preview of what is sent, `.neurocodeignore`, and the setting `neurocode.privacyMode`.

## What is not in this version

Run Approved Tests, Rerun Failed Tests, and Export Report are registered and explain which later sprint implements them. Nothing runs Vitest on the project under test yet. Also not started: the coverage matrix, the results view, reports, and the pilot. The ordered list is `docs/backlog/product-backlog.md`.

## Requirements

- VS Code 1.90 or newer. The extension tests on this machine used the stable build 1.151.1. The `engines.vscode` range will be narrowed to the three most recent stable releases at the Sprint 14 release (NFR-28).
- Node.js 22 or newer to develop and test the extension.

## Run it from source

```bash
git clone https://github.com/Code-fever1/NeuroCode.git
cd NeuroCode
npm install
npm run dev
```

In VS Code or Cursor:

1. Open the NeuroCode folder.
2. Run and Debug → **Run NeuroCode Extension** (F5). That task bundles the dashboard and compiles the extension.
3. In the Extension Development Host, open `fixtures/NC-Shop` or `fixtures/NC-API` (File → Open Folder).
4. Click the NeuroCode icon, or run **NeuroCode: Scan Project** and **NeuroCode: Open Dashboard**.

On NC-Shop the scan lists the nine routes in `fixtures/NC-Shop/README.md`, the registration, login, and checkout fields, and the units in `src/lib`. On NC-API the scan reports Express and the OpenAPI document. It lists `GET /health` and `POST /orders` with the handler and service behind them.

## Settings

Search settings for **NeuroCode**.

| Setting                         | Default                     | Purpose                                                           |
| ------------------------------- | --------------------------- | ----------------------------------------------------------------- |
| `neurocode.provider`            | `cloud`                     | `cloud` or `local`                                                |
| `neurocode.apiBaseUrl`          | `https://api.openai.com/v1` | Cloud OpenAI-compatible base URL                                  |
| `neurocode.model`               | `gpt-4o-mini`               | Cloud model id                                                    |
| `neurocode.localBaseUrl`        | `http://127.0.0.1:11434/v1` | Local OpenAI-compatible base URL                                  |
| `neurocode.localModel`          | `llama3.2`                  | Local model id                                                    |
| `neurocode.privacyMode`         | `false`                     | Send names, types and requirements only, never source code        |
| `neurocode.projectTypeOverride` | empty                       | Types to use instead of detection, for a single-project workspace |

There is no setting for the API key. **NeuroCode: Configure LLM Provider** asks for it in a masked input and stores it with Secret Storage, together with the service it belongs to. It is not sent to any other address. **NeuroCode: Remove LLM API Key** deletes it. **NeuroCode: Test LLM Connection** reports success or a clear error. Connection errors are passed through redaction so the key is not shown.

## Privacy

Scanning, the inventory, the dashboard, and the tree stay on the machine. The API key is not written to settings, logs, plans, or `.neurocode/`. **Generate Test Cases** sends the selected source snippets and requirements to the configured model, with secrets redacted, and asks first when the model is a cloud one. A local model keeps generation off the network. **Show What Is Sent to the AI** shows the exact text first, files listed in `.neurocodeignore` are never sent, and `neurocode.privacyMode` leaves out all source code. The first-run walkthrough is Sprint 14 (US-27).

## Tests

```bash
npm test
npm run test:coverage
npm run lint
npm run typecheck
npm run test:extension
```

| Suite              | What it runs                                                                                                                                  |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `test/unit`        | Detection, web scanner, unit extraction, inventory read/write and rescan, schemas, redaction, status text, dashboard messages, CSP, AST spike |
| `test/integration` | Mock LLM to schema repair to unverified target. Vitest Node API on a temporary test file                                                      |
| `test/extension`   | Extension host on `fixtures/NC-Shop`: commands, detection, scan, architecture, file watcher, Secret Storage                                   |

CI (`.github/workflows/ci.yml`) runs lint, Prettier, the TypeScript check, Vitest with coverage, the extension tests, and `vsce package` on Ubuntu, Windows, and macOS.

Scanner tests use the fixture directories and temporary folders rather than a mocked file system. ts-morph opens files itself. The LLM and the sample cloud connection are mocked. Details are in `CONTRIBUTING.md`.

Coverage for the scanner, schema, LLM, and redaction modules is reported against the 70% line target in NFR-25. The Vitest product runner is not in this version, so that part of NFR-25 is not measured yet.

## Traceability

| ID                          | Status | Code                                                                                         | Tests                                                                                                          |
| --------------------------- | ------ | -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| EN-01                       | Done   | `docs/research/`                                                                             | The survey figures are the SRS counts. There is no executable test.                                            |
| EN-02                       | Done   | `docs/architecture/`, `schemas/`, `src/schema/validate.ts`                                   | `test/unit/schema.test.ts`                                                                                     |
| EN-03                       | Done   | `CONTRIBUTING.md`, `.github/`, ESLint, Prettier, strict TypeScript, `fixtures/`              | CI workflow. Branch protection is an admin step: `docs/backlog/admin-steps.md`.                                |
| EN-04                       | Done   | `src/spikes/`, `src/llm/structuredOutput.ts`, `docs/spikes/`                                 | `test/unit/astSpike.test.ts`, `test/integration/vitestSpike.test.ts`, `test/integration/providerChain.test.ts` |
| US-01 / FR-01, FR-02        | Done   | `src/extension/extension.ts`, `src/extension/statusText.ts`                                  | `test/unit/shell.test.ts`, `test/extension/extension.test.ts`                                                  |
| US-02 / FR-03, FR-04        | Done   | `webview/`, `src/panel/`                                                                     | `test/unit/shell.test.ts` (messages, CSP, state). Extension test opens the dashboard.                          |
| US-03 / FR-06, FR-07        | Done   | `src/scanner/detectProjectType.ts`                                                           | `test/unit/detectProjectType.test.ts`, extension test on NC-Shop                                               |
| US-08 / FR-45, FR-46        | Done   | `src/llm/providerSettings.ts`, `src/extension/session.ts`, `src/security/redactSecrets.ts`   | `test/unit/redactSecrets.test.ts`, `test/integration/providerChain.test.ts`, extension Secret Storage test     |
| US-04 / FR-08, FR-09, FR-61 | Done   | `src/scanner/webScanner.ts`, `src/scanner/extractUnits.ts`                                   | `test/unit/webScanner.test.ts`, `test/unit/extractUnits.test.ts`                                               |
| US-07 / FR-13, FR-14        | Done   | `src/scanner/inventory.ts`, `src/scanner/inventoryTree.ts`, `src/extension/inventoryView.ts` | `test/unit/inventory.test.ts`, tree assertions in `test/unit/webScanner.test.ts`                               |

Sprints 5 and 6 (US-05, US-06, US-34, US-35, US-09, US-10) are merged; see `docs/backlog/sprint-5-6-status.md`. Sprint 7 is described in `docs/backlog/sprint-7-status.md`. Later stories are not started. `docs/backlog/sprint-plan.md` is the full plan.

## Fixture projects

| Fixture            | What it is                                                                                                               |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| `fixtures/NC-Shop` | Next.js shop. Routes, forms, and units are listed in its README, including two seeded defects that are not executed yet. |
| `fixtures/NC-API`  | Express service and an OpenAPI 3.1 document. Detection and scanning work. The seeded order defect is not executed yet.   |

## Scripts

| Command                  | What it does                                         |
| ------------------------ | ---------------------------------------------------- |
| `npm run dev`            | Bundle the React dashboard and compile the extension |
| `npm run compile`        | Compile the extension only                           |
| `npm run watch`          | Recompile the extension on save                      |
| `npm test`               | Vitest                                               |
| `npm run test:coverage`  | Vitest with coverage thresholds                      |
| `npm run test:extension` | Extension host tests                                 |
| `npm run lint`           | ESLint                                               |
| `npm run format`         | Prettier                                             |
| `npm run typecheck`      | `tsc` for the extension and the webview              |
| `npm run package`        | Build and produce a `.vsix`                          |

## Further reading

- `CONTRIBUTING.md` — branches, commits, pull requests, Definition of Done
- `docs/research/` — competitor analysis and the n = 17 survey
- `docs/architecture/` — pipeline, components, schemas
- `docs/spikes/` — what the three spikes do and do not do
- `docs/backlog/` — product backlog, sprint plan, sprint status, admin steps
- `CHANGELOG.md`

## License

MIT. See `LICENSE`.
