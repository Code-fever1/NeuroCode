# Architecture file

Path: `.neurocode/architecture.json`. Schema: `schemas/architecture.schema.json`.

The file has three arrays. This is the example from the SRS:

```json
{
  "features": [{ "id": "F-03", "name": "Registration", "requirements": ["REQ-07"] }],
  "units": [
    {
      "id": "U-12",
      "symbol": "src/lib/validate.ts#validateUsername",
      "kind": "validator",
      "inputs": ["string"],
      "outputs": ["boolean"],
      "feature": "F-03"
    }
  ],
  "integrations": [
    {
      "id": "I-04",
      "modules": ["U-31", "U-32", "U-33"],
      "mocks": ["llmClient", "fs"],
      "feature": "F-05"
    }
  ]
}
```

`units[].kind` is `function`, `hook`, `validator`, `handler`, or `service`, matching the SRS. The scanner can also label a helper as `utility` (for example `formatPrice`). Mapping a utility into the architecture file is part of US-35, which is not in this increment. Until then, treat a utility as a `function` if you write the file by hand.

`validateArchitectureFile` checks the schema. `crossCheckArchitecture(file, inventorySymbols)` does the inventory comparison the SRS describes:

- A unit whose `symbol` is not in the inventory is reported as unverified.
- An inventory symbol that is missing from `units[]` is reported as not in the architecture file.
- A repeated unit `id` is reported as a duplicate.
- An integration is unverified when one of its `modules` is neither a unit id in the file nor an inventory symbol.

The extension does not yet ingest, generate, or ask the user to confirm this file. That workflow is US-35 (Sprint 5): generation must not start on an unconfirmed file, and every unit and integration without an approved case is flagged Uncovered (FR-57 to FR-60). The validator is here so that story can call it without inventing a second schema.
