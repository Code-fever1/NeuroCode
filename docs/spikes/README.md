# Sprint 2 spikes (EN-04)

Three spikes were required: AST parsing and unit extraction, running Vitest through its API, and structured LLM output with schema validation. Each one is executable code plus the tests below. None of them is the finished product feature. Unit extraction is reused by the Sprint 4 web scanner. The Vitest product runner is Sprint 9 (US-13). Schema-constrained generation of a project test plan is Sprint 6 (US-09).

## AST parsing and unit extraction

Code: `src/spikes/astParsing.ts`, `src/scanner/extractUnits.ts`, `src/scanner/syntax.ts`.

`parseAndExtractUnits(fileName, source)` parses a buffer with ts-morph after a TypeScript parse check. A syntax error returns no units and the first error's line. Exported functions, default exports, and exported arrow functions are listed with the written parameter types, the written return type, and identifier call dependencies. A name such as `useCart` is a hook. A name containing "validat" is a validator. Overload signatures without a body are skipped so only the implementation is listed.

Test: `test/unit/astSpike.test.ts` and `test/unit/extractUnits.test.ts`.

What we learned: ts-morph will still build a tree for a broken file, so the syntax check has to happen first and the file has to be skipped. Method calls such as `value.trim()` are not treated as unit dependencies. Only direct calls such as `normaliseQuantity()` are.

## Vitest Node API

Code: `src/spikes/runVitestProgrammatic.ts`.

`runVitestProgrammatic(root, files)` dynamically imports `vitest/node` (it is ESM) and calls `startVitest` with `watch: false` and `config: false`, then counts passed and failed cases from `state.getTestModules()`. The process is closed before the function returns.

Test: `test/integration/vitestSpike.test.ts`, which writes a one-assertion file under `.spike-tmp-*` and expects it to pass.

What we learned: calling `startVitest` from inside an already running Vitest works when the inner run has its own root and does not load this repo's `vitest.config.ts`. The product runner still has to render approved cases to `.test.ts`, collect coverage, and honour cancellation. That is US-13, not this spike.

## Structured LLM output

Code: `src/llm/types.ts`, `src/llm/mockProvider.ts`, `src/llm/openaiProvider.ts`, `src/llm/structuredOutput.ts`.

`LlmProvider` is the plug-in interface: `complete` and `testConnection`. `OpenAiCompatibleProvider` posts to `{baseUrl}/chat/completions` with `response_format: json_object`. Errors are passed through `redactSecrets`, and the request aborts after 8 seconds. `MockLlmProvider` replays recorded strings and does not use the network.

`generateStructuredCases` validates the batch, sends the schema errors back for one repair, then splits cases into accepted, unverified (target not in the inventory), and discarded.

Test: `test/integration/providerChain.test.ts`. No API key is required.

What we learned: a provider that returns almost-JSON still needs a schema check. One repair is enough for the spike. Cases that name a symbol the scanner did not see must stay visible and unverified, not be silently dropped and not be approved.
