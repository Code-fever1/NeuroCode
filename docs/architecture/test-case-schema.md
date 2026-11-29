# Test-case JSON Schema

File: `schemas/test-case.schema.json` (JSON Schema draft-07). A batch of cases is `schemas/test-case-batch.schema.json`: `{ "cases": [ ... ] }`.

A unit case, in the shape given in the SRS:

```json
{
  "id": "TC-UNIT-014",
  "category": "boundary",
  "priority": "high",
  "target": "src/lib/validate.ts#validateUsername",
  "title": "Reject username longer than 20 characters",
  "inputs": ["aaaaaaaaaaaaaaaaaaaaa"],
  "mocks": [],
  "expected": { "returns": false },
  "rationale": "Field declares maxLength=20 (src/app/register/page.tsx:41)",
  "provenance": "ai-generated",
  "status": "proposed"
}
```

| Field        | Rule                                                                  |
| ------------ | --------------------------------------------------------------------- |
| `id`         | `TC-UNIT-` or `TC-INT-` followed by digits                            |
| `category`   | `positive`, `negative`, `boundary`, or `integration`                  |
| `priority`   | `high`, `medium`, or `low`                                            |
| `target`     | Inventory symbol or a short description of the element under test     |
| `inputs`     | Array. May be empty.                                                  |
| `mocks`      | Array of `{ boundary, returns?, kind? }`. Empty for a pure unit.      |
| `expected`   | Object. Required. A case without it is invalid and is not executable. |
| `provenance` | `ai-generated`, `ai-generated-edited`, or `user-created`              |
| `status`     | `proposed`, `approved`, or `rejected`                                 |

Optional fields used by later stories: `preconditions`, `steps`, `testData`, `requirements`, `modules`, `feature`, `unverified`, `unverifiedReason`.

An integration case uses the same object. `category` is `integration`, `modules` lists the participating symbols in call order, and `mocks` names the external boundaries (the LLM, the file system, the network). The SRS example is `TC-INT-014` for `buildPrompt → validateAndRepair → savePlan`.

`validateTestCase` and `validateTestCaseBatch` in `src/schema/validate.ts` are the checkers. The Sprint 2 spike (`generateStructuredCases`) asks a provider for a batch, validates it, repairs once, and marks a case `unverified` when `target` is not in the inventory list it was given. Invalid JSON that still fails after that one repair is discarded. This spike is not the Sprint 6 generator: the **Generate Test Cases** command does not write a plan yet.

LLM output is never evaluated as JavaScript.
