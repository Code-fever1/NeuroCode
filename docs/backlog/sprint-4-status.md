# Sprint 4 status

Sprint 4 goal (SRS Table 22): web scanner for routes, forms, fields, navigation, and unit extraction, plus the inventory tree. Stories: US-04 (Syed Alijah Muhammad) and US-07 (Muhammad Hammad Mahmood). Planned points: 16. The sprint started on 16 November 2026 and was in progress when Phase 1 closed.

SRS Table 31 is an illustrative board, not a record of finished work. The status below is the status of this repository.

| Task                                                | Story | Status                                          | Where                                                                                                                                                                                                                                   |
| --------------------------------------------------- | ----- | ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T-4.1 Next.js App Router page discovery             | US-04 | Done                                            | `routeFromAppPage` in `src/scanner/webScanner.ts`. NC-Shop routes `/`, `/register`, `/login`, `/products`, `/products/[id]`, `/checkout` (route group `(shop)` is omitted from the path).                                               |
| T-4.2 Next.js Pages Router page discovery           | US-04 | Done                                            | `routeFromPagesFile`. NC-Shop `/about` from `pages/about.tsx`. `_app`, `_document`, and `pages/api` are skipped.                                                                                                                        |
| T-4.3 React Router route extraction                 | US-04 | Done                                            | `<Route path="...">` in files that mention `react-router`. NC-Shop `/cart` and `/orders`.                                                                                                                                               |
| T-4.4 Form and field constraints                    | US-04 | Done                                            | `input`, `select`, and `textarea` inside `<form>`. Name, type, label (`htmlFor`, wrapping label, or `aria-label`), required, min, max, minLength, maxLength, pattern. A field with no label is kept and marked as having no label.      |
| T-4.5 Vitest tests for the route and form scanner   | US-04 | Done                                            | `test/unit/webScanner.test.ts`                                                                                                                                                                                                          |
| T-4.6 Navigation extraction                         | US-04 | Done                                            | `<a href>`, `<Link href>` or `<Link to>`, and `<button>` text.                                                                                                                                                                          |
| T-4.7 Scanner coverage against NC-Shop ground truth | US-04 | Done as a test, not as a separate report screen | The ground truth is `fixtures/NC-Shop/README.md`. The unit test requires all 9 routes, all 7 fields, and the seeded units.                                                                                                              |
| T-4.8 Inventory tree with counts                    | US-07 | Done                                            | `buildInventoryTree`. Activity bar view `neurocodeInventory`. Groups: Pages (n), Navigation (n) for links that are not on a page file, Units (n), and Skipped (n) when a file failed to parse.                                          |
| T-4.9 Jump to source                                | US-07 | Done in the tree provider                       | A node with a file and a line runs `vscode.open` at that line. `sourceLocation` is unit tested. An extension test does not click the tree item.                                                                                         |
| T-4.10 Incremental rescan                           | US-07 | Done for one file                               | `rescanFile` replaces entries from that path, including when the file was deleted. The extension watches `*.ts`, `*.tsx`, `*.js`, and `*.jsx` and rescans after 250 ms. A full **Scan Project** is still the way to rebuild everything. |

## Acceptance criteria

US-04:

1. Routes of the fixture are listed with a source file and line. Met for NC-Shop by `test/unit/webScanner.test.ts`.
2. Form fields include name, type, label, required, length or range, and pattern where declared. Met, including the coupon field that has no label.
3. Exported functions, hooks, and validators are listed with signature, parameter types, and call dependencies (FR-61). Met for `validateUsername`, `formatPrice`, `addToCart` → `normaliseQuantity`, `useCart`, and `isInStock`.
4. A scan of a 300-file project completes within 30 seconds. Met in CI by a temporary tree of 300 tiny modules (the run on this machine was under a second). This is not a measurement on the SRS reference laptop (4-core CPU, 8 GB RAM, SSD).

US-07:

1. Tree grouped by page with counts. Met.
2. Clicking an element opens the file at the right line. Wired. Not clicked by the extension test.
3. Rescan refreshes the tree. A full scan replaces the tree. A single-file change refreshes that file's entries and the tree.

## Still open on Sprint 4

- Component-library forms (react-hook-form, Formik) and validation that lives only in a schema are not extracted. The SRS risk R-03 already records this. Native `<form>` and `<input>` are what NC-Shop uses.
- There is no on-screen coverage percentage. The comparison lives in the unit test and the fixture README.
- The tree has no API endpoint group. OpenAPI and Express discovery are Sprint 5 (US-05, US-06).
- Adding, editing, or removing an inventory element by hand is FR-12, which the SRS schedules with US-06, not with US-07.
- The 300-file check uses generated one-line modules, not a 300-file application with real dependencies. `node_modules`, `dist`, `.next`, and `.git` are skipped.
- Jump-to-source and the file watcher are not covered by the VS Code extension test. The extension test does scan NC-Shop and checks that at least 9 routes come back.

Update, 27 December 2026: the API endpoint group and manual inventory changes now exist (see [sprint-5-6-status.md](sprint-5-6-status.md)), and the extension test covers the file watcher and opening a source file. The component-library forms item and the 300-file measurement remain.

Update, 30 December 2026: fields of react-hook-form (`register`), Formik (`Field`) and other named field components are read, with their rules. Rules that exist only in a separate validation schema (for example Zod) are still not read. A 300-file project with 32,000 lines, built from the fixture sources, was scanned in 6 seconds on the development laptop (Intel i5-1240P, 8 GB RAM). That is not the SRS reference machine, but the limit is 30 seconds.

US-04 and US-07 are therefore **done**, apart from acceptance by the Product Owner.
