# Contributing to NeuroCode

NeuroCode is the final-year project of group F26SE041 at the University of Central Punjab. The approved requirements are Software Requirements Specification Phase 1, version 1.9 (29 Nov 2026). This file records the repository conventions from SRS section 5.7.

## Branch and pull-request workflow

`main` is the integration branch. Every story and enabler is implemented on its own branch and merged through a pull request.

| Item           | Convention                                                                                                   |
| -------------- | ------------------------------------------------------------------------------------------------------------ |
| Story branch   | `feature/US-03-project-type-detection`                                                                       |
| Defect branch  | `fix/US-03-short-name`                                                                                       |
| Enabler branch | `chore/EN-03-repository-setup`                                                                               |
| Commits        | Conventional Commits, with the story id. Example: `feat(scanner): US-04 extract form fields`                 |
| Pull request   | One pull request per story, titled with the story id, linked to its issue (`Closes #n`)                      |
| Review         | At least one teammate other than the author                                                                  |
| Checks         | ESLint, Prettier, TypeScript, Vitest with coverage, and VS Code extension tests on Windows, macOS and Ubuntu |
| Merge          | Squash merge into `main`, then delete the branch                                                             |

The illustrated flow for US-03 is:

`US-03 Project-type detection` → `feature/US-03-project-type-detection` → commit → pull request → review and CI → squash merge to `main` → Done.

Branch protection (one approval, green CI, no direct pushes) has to be turned on by a repository admin. The steps are in `docs/backlog/admin-steps.md`.

## Definition of Done

A story is Done when all of the following are true:

- The code is merged to `main` through a reviewed pull request.
- The acceptance criteria are demonstrated.
- Unit and integration tests were added and CI is green on Windows, macOS and Ubuntu.
- There are no new lint errors and no new high or critical `npm audit` findings.
- User-facing changes are described in the README or the changelog.
- The Product Owner accepts the story at the sprint review.

A story is Ready when it is written as "As a … I want … so that …", its acceptance criteria are testable, it is estimated at 13 points or fewer, its dependencies are identified, and a focal person is agreed.

## Local setup

```bash
npm install
npm run dev
npm test
npm run test:extension
```

`npm run dev` builds the dashboard bundle and compiles the extension. In VS Code or Cursor, run **Run NeuroCode Extension** (F5). The Extension Development Host opens on this folder. Use **NeuroCode: Scan Project** and **NeuroCode: Open Dashboard**.

The fixture projects are `fixtures/NC-Shop` (Next.js) and `fixtures/NC-API` (Express and OpenAPI). Open either folder in the Extension Development Host to exercise detection and, for NC-Shop, the web scanner.

## Coding standards

- TypeScript strict mode, `noUnusedLocals` and `noUnusedParameters`. An unused parameter starts with `_`.
- ESLint (`npm run lint`) must report zero errors. The config is `eslint.config.mjs`.
- Prettier (`npm run format`) uses single quotes and a print width of 100.
- Do not store API keys, tokens or passwords in settings, source, logs, plans or reports. Keys go in VS Code SecretStorage.
- LLM output is data. It is validated against `schemas/test-case.schema.json` and is not executed.
- Phase 1 does not include browser, end-to-end or system tests. Vitest covers unit tests and integration tests. Integration tests call two or more real modules and mock the LLM and the network. Scanner tests read the fixture directories and temporary folders because ts-morph reads the disk itself.

## What this increment contains

Sprints 1 to 3 (EN-01, EN-02, EN-03, EN-04, US-01, US-02, US-03, US-08) and the started Sprint 4 stories (US-04, US-07). Later stories stay in `docs/backlog`. Do not implement a later story on a branch that claims an earlier one is finished unless the sprint plan says so.
