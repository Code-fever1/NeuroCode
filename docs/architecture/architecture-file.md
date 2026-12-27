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

`units[].kind` is `function`, `hook`, `validator`, `handler`, or `service`. A `utility` found by the scanner is written as `function`.

`validateArchitectureFile` checks the schema. `crossCheckArchitecture(file, inventorySymbols)` compares it with the inventory:

- A unit whose `symbol` is not in the inventory is reported as unverified.
- An inventory symbol that is missing from `units[]` is reported as not in the architecture file.
- A repeated unit `id` is reported as a duplicate.
- An integration is unverified when one of its `modules` is neither a unit id in the file nor an inventory symbol.

## Workflow

1. **NeuroCode: Review Architecture File** opens the file. If there is none, it is built from `.neurocode/architecture.md` (headings are features, `file#name` bullets are units, `a#x -> b#y (mocks: fs)` bullets are integrations) or generated from the scan.
2. A file that lists only features gets its units derived from the scan.
3. **NeuroCode: Confirm Architecture File** records a hash in `.neurocode/project.json`. Generation is blocked until the current file content is the confirmed one (FR-58).
4. A unit or integration with no approved case is reported as uncovered (FR-59).
