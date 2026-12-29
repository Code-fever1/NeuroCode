# NeuroCode — Software Quality Analyzer

VS Code extension for group F26SE041. Phase 1 generates and runs **Vitest unit tests**, with **Vitest integration tests** as a second tier. Browser, end-to-end, and system testing are out of scope (SRS v1.9).

## Layout

- `src/extension/` — activation, commands, status bar, session
- `src/panel/` — dashboard webview host, CSP, message validation
- `src/scanner/` — project detection, web scanner, inventory, tree model
- `src/schema/` — test-case and architecture-file validators
- `src/llm/` — provider interface, OpenAI-compatible client, mock provider, structured-output spike
- `src/security/` — secret redaction, `.neurocodeignore`
- `src/adapters/`, `src/architecture/`, `src/requirements/`, `src/generation/`, `src/storage/` — project types, architecture file, requirements, test cases and their review
- `prompts/` — versioned prompt files
- `src/spikes/` — AST and Vitest API spikes
- `webview/` — React dashboard bundled to `dist/webview/`
- `schemas/` — JSON Schema files
- `fixtures/NC-Shop`, `fixtures/NC-API` — fixture projects
- `docs/research`, `docs/architecture`, `docs/backlog`, `docs/spikes`

## Commands

- `npm run dev` — bundle the dashboard and compile the extension (F5 runs this)
- `npm test` — Vitest unit and integration tests
- `npm run test:coverage` — the same tests with coverage
- `npm run test:extension` — `@vscode/test-cli` extension host tests
- `npm run lint`, `npm run format:check`, `npm run typecheck`

## Running the extension

1. `npm install`
2. `npm run dev`
3. Run and Debug → **Run NeuroCode Extension** (F5)
4. In the Extension Development Host, open `fixtures/NC-Shop` or `fixtures/NC-API`
5. Command palette: **NeuroCode: Scan Project**, then **NeuroCode: Open Dashboard**

API keys are entered with **NeuroCode: Configure LLM Provider** and stored in Secret Storage. There is no `neurocode.apiKey` setting.

## Tests

Unit tests cover detection, the web scanner, schemas, redaction, and the message bridge. Integration tests run the provider → schema chain with a mock LLM, and the Vitest Node API spike in a child directory. Extension tests activate the real extension on NC-Shop. Playwright is not a dependency.

Scanner tests read fixture directories and temporary folders. ts-morph reads the disk itself, so those tests do not replace `node:fs` with a mock. LLM calls and the cloud connection test use an injected `fetch` or the mock provider.

## Standards

TypeScript strict, ESLint, Prettier. Unused parameters start with `_`. See `CONTRIBUTING.md`.
