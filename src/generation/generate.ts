import { ElementContext } from '../adapters/types';
import { LlmMessage, LlmProvider } from '../llm/types';
import { Requirement } from '../requirements/requirements';
import { validateTestCase } from '../schema/validate';
import { redactSecrets } from '../security/redactSecrets';
import { loadPrompt } from './prompts';
import { TestCase } from './plans';

export type UnitCategory = 'positive' | 'negative' | 'boundary';

export interface IntegrationTarget {
  id: string;
  feature: string;
  /** Module symbols in call order. */
  modules: string[];
  mocks: string[];
}

export interface GenerationRequest {
  provider: LlmProvider;
  elements: ElementContext[];
  categories: UnitCategory[];
  integrations: IntegrationTarget[];
  /** Context for modules that appear only in integrations. */
  moduleContexts?: ElementContext[];
  requirements: Requirement[];
  knownSymbols: readonly string[];
  onProgress?: (done: number, total: number) => void;
  batchSize?: number;
  timeoutMs?: number;
}

export interface GenerationResult {
  cases: TestCase[];
  discarded: Array<{ title: string; reason: string }>;
  failedBatches: string[];
  merged: number;
  repaired: boolean;
  contradictionCheck: 'done' | 'failed' | 'skipped';
  providerCalls: number;
}

const SYSTEM = 'You are NeuroCode, a test designer. Reply with JSON only. Never write code.';

/** Unit cases first, then integration cases (FR-17, FR-55). Output is validated data (FR-18). */
export async function generateCases(request: GenerationRequest): Promise<GenerationResult> {
  const result: GenerationResult = {
    cases: [],
    discarded: [],
    failedBatches: [],
    merged: 0,
    repaired: false,
    contradictionCheck: 'skipped',
    providerCalls: 0,
  };
  const ask = async (messages: LlmMessage[]) => {
    result.providerCalls += 1;
    const safe = messages.map((m) => ({ ...m, content: redactSecrets(m.content) }));
    return (
      await request.provider.complete({
        temperature: 0,
        timeoutMs: request.timeoutMs ?? 90_000,
        messages: safe,
      })
    ).text;
  };

  const size = request.batchSize ?? 5;
  const batches: Array<{ label: string; prompt: string; requirements: Requirement[] }> = [];
  for (let start = 0; start < request.elements.length; start += size) {
    const elements = request.elements.slice(start, start + size);
    const requirements = relevant(
      request.requirements,
      elements.map((e) => e.symbol),
    );
    batches.push({
      label: elements.map((e) => e.symbol).join(', '),
      requirements,
      prompt: [
        loadPrompt('unit-cases', {
          categories: request.categories.map((c) => `"${c}"`).join(', '),
        }),
        requirementText(requirements),
        ...elements.map((e) => `## Element ${e.symbol} (${e.kind})\n${e.description}`),
      ].join('\n\n'),
    });
  }
  for (let start = 0; start < request.integrations.length; start += size) {
    const integrations = request.integrations.slice(start, start + size);
    const modules = new Set(integrations.flatMap((i) => i.modules));
    const requirements = relevant(request.requirements, [...modules]);
    const contexts = [...request.elements, ...(request.moduleContexts ?? [])];
    batches.push({
      label: integrations.map((i) => i.id).join(', '),
      requirements,
      prompt: [
        loadPrompt('integration-cases'),
        requirementText(requirements),
        ...integrations.map(
          (i) =>
            `## Integration ${i.id}\nmodules in call order: ${i.modules.join(' -> ')}\nmock: ${i.mocks.join(', ') || 'external boundaries only'}`,
        ),
        ...[...modules].flatMap((symbol) => {
          const context = contexts.find((c) => c.symbol === symbol);
          return context ? [`## Module ${symbol}\n${context.description}`] : [];
        }),
      ].join('\n\n'),
    });
  }

  let done = 0;
  for (const batch of batches) {
    try {
      await runBatch(batch, request, result, ask);
    } catch (err) {
      result.failedBatches.push(`${batch.label}: ${(err as Error).message}`);
    }
    done += 1;
    request.onProgress?.(done, batches.length);
  }

  const before = result.cases.length;
  result.cases = dedupe(result.cases);
  result.merged = before - result.cases.length;
  number(result.cases);
  await flagContradictions(request.requirements, result, ask);
  return result;
}

async function runBatch(
  batch: { prompt: string; requirements: Requirement[] },
  request: GenerationRequest,
  result: GenerationResult,
  ask: (messages: LlmMessage[]) => Promise<string>,
): Promise<void> {
  const messages: LlmMessage[] = [
    { role: 'system', content: SYSTEM },
    { role: 'user', content: batch.prompt },
  ];
  const first = await ask(messages);
  const checked = check(first, request);
  result.cases.push(...checked.valid);
  if (checked.invalid.length === 0) return;

  result.repaired = true;
  const problems = checked.invalid
    .map((item) => `${JSON.stringify(item.raw)}\nproblem: ${item.reason}`)
    .join('\n\n');
  const second = await ask([
    ...messages,
    { role: 'assistant', content: first },
    { role: 'user', content: loadPrompt('repair', { problems }) },
  ]);
  const again = check(second, request);
  result.cases.push(...again.valid);
  for (const item of again.invalid) {
    const title = (item.raw as { title?: unknown } | undefined)?.title;
    result.discarded.push({
      title: typeof title === 'string' ? title : '(unreadable response)',
      reason: item.reason,
    });
  }
}

function check(text: string, request: GenerationRequest) {
  const valid: TestCase[] = [];
  const invalid: Array<{ raw: unknown; reason: string }> = [];
  let cases: unknown;
  try {
    const stripped = text.trim().replace(/^```(?:json)?\s*|\s*```$/g, '');
    cases = (JSON.parse(stripped) as { cases?: unknown }).cases;
  } catch {
    cases = undefined;
  }
  if (!Array.isArray(cases)) {
    invalid.push({ raw: text.slice(0, 2000), reason: 'Response was not {"cases":[...]} JSON.' });
    return { valid, invalid };
  }
  const known = new Set(request.knownSymbols);
  const requirementIds = new Set(request.requirements.map((r) => r.id));
  for (const raw of cases) {
    if (!raw || typeof raw !== 'object') {
      invalid.push({ raw, reason: 'A case must be an object.' });
      continue;
    }
    // The model never decides identity, approval or confirmation.
    const candidate = {
      ...(raw as Record<string, unknown>),
      id: (raw as TestCase).category === 'integration' ? 'TC-INT-0' : 'TC-UNIT-0',
      provenance: 'ai-generated',
      status: 'proposed',
      expectedConfirmed: false,
    } as unknown as TestCase;
    delete candidate.unverified;
    delete candidate.unverifiedReason;
    delete candidate.contradiction;
    const validation = validateTestCase(candidate);
    if (!validation.valid) {
      invalid.push({
        raw,
        reason: validation.errors.map((e) => `${e.path} ${e.message}`).join('; '),
      });
      continue;
    }
    const reasons: string[] = [];
    const integration = request.integrations.find((i) => i.id === candidate.integration);
    if (candidate.category === 'integration') {
      if (!integration) reasons.push('Integration is not in the architecture file.');
      else candidate.feature = integration.feature;
    }
    const missing = [candidate.target, ...(candidate.modules ?? [])].filter((s) => !known.has(s));
    if (missing.length > 0) reasons.push(`Not in the inventory: ${missing.join(', ')}.`);
    const unknown = (candidate.requirements ?? []).filter((id) => !requirementIds.has(id));
    if (unknown.length > 0) reasons.push(`Unknown requirement: ${unknown.join(', ')}.`);
    if (reasons.length > 0) {
      candidate.unverified = true;
      candidate.unverifiedReason = reasons.join(' ');
    }
    valid.push(candidate);
  }
  return { valid, invalid };
}

/** Same target, inputs, mocks and expected result, ignoring case and spacing (FR-20). */
export function dedupe(cases: readonly TestCase[]): TestCase[] {
  const seen = new Set<string>();
  return cases.filter((c) => {
    const key = stable([
      c.target,
      c.integration ?? '',
      c.inputs,
      c.mocks,
      c.expected,
      [...(c.requirements ?? [])].sort(),
    ]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function stable(value: unknown): string {
  if (typeof value === 'string') return JSON.stringify(value.trim().replace(/\s+/g, ' '));
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.entries(value)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${k}:${stable(v)}`)
      .join(',')}}`;
  }
  return JSON.stringify(value) ?? 'undefined';
}

async function flagContradictions(
  requirements: Requirement[],
  result: GenerationResult,
  ask: (messages: LlmMessage[]) => Promise<string>,
): Promise<void> {
  const linked = result.cases.filter((c) => (c.requirements ?? []).length > 0);
  if (linked.length === 0) return;
  try {
    const text = await ask([
      { role: 'system', content: SYSTEM },
      {
        role: 'user',
        content: [
          loadPrompt('contradiction-check'),
          requirementText(requirements),
          JSON.stringify(
            linked.map(({ id, target, inputs, expected }) => ({ id, target, inputs, expected })),
          ),
        ].join('\n\n'),
      },
    ]);
    const found = (JSON.parse(text) as { contradictions?: Array<{ id: string; reason: string }> })
      .contradictions;
    if (!Array.isArray(found)) throw new Error('No contradictions array.');
    for (const item of found) {
      const target = result.cases.find((c) => c.id === item.id);
      if (!target) continue;
      target.contradiction = String(item.reason);
      target.unverified = true;
      target.unverifiedReason = 'Expected result contradicts a requirement.';
    }
    result.contradictionCheck = 'done';
  } catch {
    result.contradictionCheck = 'failed';
  }
}

function number(cases: TestCase[]): void {
  let unit = 0;
  let integration = 0;
  for (const c of cases) {
    c.id = c.category === 'integration' ? `TC-INT-${++integration}` : `TC-UNIT-${++unit}`;
  }
}

function relevant(requirements: Requirement[], symbols: string[]): Requirement[] {
  return requirements.filter((r) => r.symbols.some((s) => symbols.includes(s)));
}

function requirementText(requirements: Requirement[]): string {
  if (requirements.length === 0) return '## Requirements\n(none linked)';
  return [
    '## Requirements',
    ...requirements.map((r) => {
      const answers = r.clarifications
        .filter((c) => c.answer)
        .map((c) => `  - ${c.question} ${c.answer}`);
      return [`${r.id} (applies to ${r.symbols.join(', ')}): ${r.text}`, ...answers].join('\n');
    }),
  ].join('\n');
}
