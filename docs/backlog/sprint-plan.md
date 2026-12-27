# Sprint plan

Source: NeuroCode SRS v1.9, Table 22. Sprints are two weeks. Sprint 1 started on 5 October 2026, Sprint 2 on 19 October 2026, Sprint 3 on 2 November 2026, and Sprint 4 on 16 November 2026. Phase 1 closed on 20 November 2026 while Sprint 4 was in progress. Points below are the planned points from the SRS.

| Sprint | Goal                                                             | Stories / enablers         | Points | Repository status                                                           |
| ------ | ---------------------------------------------------------------- | -------------------------- | ------ | --------------------------------------------------------------------------- |
| 1      | Research, survey, backlog, repository and CI                     | EN-01, EN-03               | 11     | Implemented in this change                                                  |
| 2      | Architecture, schemas, spikes                                    | EN-02, EN-04               | 13     | Implemented in this change                                                  |
| 3      | Commands, status bar, dashboard, detection, provider settings    | US-01, US-02, US-03, US-08 | 14     | Implemented in this change                                                  |
| 4      | Web scanner and inventory tree                                   | US-04, US-07               | 16     | In progress. See [sprint-4-status.md](sprint-4-status.md)                   |
| 5      | OpenAPI, Express extraction, adapter registry, architecture file | US-05, US-06, US-34, US-35 | 21     | Code complete, not merged. See [sprint-5-6-status.md](sprint-5-6-status.md) |
| 6      | Requirements input, grounded generation, validation and repair   | US-09, US-10               | 18     | Code complete, not merged. Not yet tried with a real model.                 |
| 7      | Review UI, plan files, payload controls, local model             | US-11, US-12, US-24, US-25 | 19     | Not started                                                                 |
| 8      | Coverage matrix and mid-term demonstration                       | US-26, EN-05               | 10     | Not started                                                                 |
| 9      | Vitest unit runner and run profiles                              | US-13, US-15               | 18     | Not started. Spike only.                                                    |
| 10     | Integration runner, flaky detection, pre-flight                  | US-14, US-23, US-28        | 16     | Not started                                                                 |
| 11     | Live results, failure evidence, summaries                        | US-16, US-17, US-18        | 18     | Not started                                                                 |
| 12     | Rerun failed, change-aware re-run, export, history               | US-19, US-20, US-21, US-22 | 21     | Not started                                                                 |
| 13     | Hardening, Vitest export, Test Explorer, JUnit                   | EN-06, US-29, US-30, US-31 | 18     | Not started                                                                 |
| 14     | `.vsix` on three operating systems, walkthrough, compatibility   | US-32, US-27, EN-07        | 16     | Not started. CI already runs `vsce package`.                                |
| 15     | Pilot and KPI measurement                                        | US-33, EN-08               | 13     | Not started                                                                 |
| 16     | Final documentation, presentation, demo build                    | EN-09                      | 8      | Not started                                                                 |

Planned total: 250 points. Releases in the SRS: R1 at the end of Sprint 8 (`v0.1.0`), R2 at the end of Sprint 14 (`v0.9.0`), R3 at the end of Sprint 16 (`v1.0.0`). This repository's package version is `0.0.4` so it is not mistaken for one of those tags. No release tag was created by this change.

Sprint 1 to 3 velocity in the SRS retrospective is 11, 13, and 14 points, with nothing carried between them. That is the plan the SRS records. The code for those sprints is added by this change. It does not rewrite the October commits, and it does not invent earlier CI runs.
