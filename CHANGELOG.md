# Changelog

## 0.0.7

- New dashboard: numbered steps on the Home tab, readable architecture and requirements pages, search, plain-language texts, progress with a Stop button.
- Review of test cases (US-11, US-12): confirm the expected result, approve, reject, edit, add, copy, delete, and approve all checked cases at once.
- Privacy (US-24): a preview of the exact text that is sent, `.neurocodeignore`, and a mode that never sends source code.
- Choosing an AI model now offers OpenRouter, OpenAI, another service or a local model, and asks for the address and model name. The API key is sent only to the service it was entered for.
- Generation sends up to three requests at a time, asks again when a service is busy, and explains failures in plain words.
- The scanner reads fields of react-hook-form, Formik and other named field components.
- Fixed: the installed package did not start, because one library was missing from it.
- Fixed: secrets written in quotes were not redacted; a request handler case could have no input; the Vitest spike found no file on Windows; the test tool did not start current VS Code on macOS; the package contained document folders.
- Updated ts-morph and fast-uri. `npm audit --omit=dev` reports no known vulnerability.

## 0.0.6

- Added OpenAPI and Express scanning, manual inventory changes, the adapter registry and the architecture file workflow (Sprint 5).
- Added requirements input, grounded unit and integration case generation, validation and expected-output confirmation (Sprint 6).
- Fixed: a mixed workspace reported a phantom root project; child-project paths did not open; a debounced rescan kept only the last changed file; the provider mode changed even when the key prompt was cancelled; the inventory write was not atomic.
- Fixed CI on Windows (line endings) and Ubuntu (no display).

## 0.0.4

Sprint 1 to 3 of the approved SRS (v1.9), and the started Sprint 4 scanner.

- Repository standards, CI, and the NC-Shop and NC-API fixtures.
- Architecture and test-case JSON Schemas, plus AST, Vitest, and structured-output spikes.
- Extension commands, status bar, React dashboard, project-type detection, and LLM keys in Secret Storage.
- Web scanner (routes, forms, navigation, units) and the inventory tree. See `docs/backlog/sprint-4-status.md` for what is still open.

The package version stays below `v0.1.0`, which the SRS reserves for the Sprint 8 mid-term release.

The commits before 4 October 2026 were an early scaffold. That scaffold ran browser and HTTP checks. SRS v1.9 takes those out of Phase 1 scope. This version follows the SRS: Vitest unit tests, and Vitest integration tests with external boundaries mocked.
