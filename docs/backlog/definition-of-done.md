# Definition of Ready and Definition of Done

Source: NeuroCode SRS v1.9, Table 16.

## Definition of Ready

A story may enter a sprint when:

- It is written as "As a … I want … so that …".
- Its acceptance criteria are testable.
- It is estimated in story points, at most 13. Larger items are split.
- Dependencies are identified and either resolved or scheduled.
- A focal person is agreed.

## Definition of Done

A story is complete when:

- The code is merged to `main` through a reviewed pull request.
- All acceptance criteria are demonstrated.
- Unit and integration tests are added and CI is green on Windows, macOS, and Ubuntu.
- There are no new lint errors and no new high or critical `npm audit` findings.
- User-facing changes are documented in the README or the changelog.
- The Product Owner accepts the story at the sprint review.

Board states (SRS Table 32): **Backlog**, then **To Do**, **In Progress**, **Testing**, **Done**. A card enters To Do at sprint planning. In Progress is limited to two cards per person and is linked to a branch and a draft pull request. Testing means the pull request is open, a teammate has reviewed it, and CI (lint, Vitest, extension tests) is the acceptance check on NC-Shop and NC-API. Done means the pull request is merged and the Definition of Done holds. The Product Owner accepts it at the sprint review.

The GitHub Projects board itself is not created by this change. `admin-steps.md` lists the clicks a repository admin uses to create it and to protect `main`.
