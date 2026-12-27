# Changelog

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
