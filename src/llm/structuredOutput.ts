import { SchemaValidation, validateTestCase, validateTestCaseBatch } from '../schema/validate';
import { LlmProvider } from './types';

export interface StructuredCase extends Record<string, unknown> {
  id?: string;
  target?: string;
  title?: string;
  unverified?: boolean;
  unverifiedReason?: string;
}

export interface StructuredGeneration {
  accepted: StructuredCase[];
  discarded: Array<{ reason: string }>;
  unverified: StructuredCase[];
  repaired: boolean;
  providerCalls: number;
}

const SYSTEM = [
  'You produce NeuroCode test cases as JSON.',
  'Return an object {"cases":[...]} that matches the NeuroCode test-case schema.',
  'Do not return executable code.',
].join(' ');

/**
 * Requests schema-constrained JSON from a provider, repairs once, and marks cases
 * whose target is not in the inventory as Unverified. This is the Sprint 2 spike,
 * not the Sprint 6 generator (US-09).
 */
export async function generateStructuredCases(
  provider: LlmProvider,
  prompt: string,
  knownTargets: readonly string[],
): Promise<StructuredGeneration> {
  const first = await provider.complete({
    temperature: 0,
    messages: [
      { role: 'system', content: SYSTEM },
      { role: 'user', content: prompt },
    ],
  });
  let providerCalls = 1;
  let repaired = false;
  let parsed = parseBatch(first.text);
  if (!parsed.validation.valid) {
    repaired = true;
    const second = await provider.complete({
      temperature: 0,
      messages: [
        { role: 'system', content: SYSTEM },
        { role: 'user', content: prompt },
        { role: 'assistant', content: first.text },
        {
          role: 'user',
          content: `The JSON failed schema validation: ${parsed.validation.errors
            .map((error) => `${error.path} ${error.message}`)
            .join('; ')}. Repair it once and return only the JSON object.`,
        },
      ],
    });
    providerCalls += 1;
    parsed = parseBatch(second.text);
  }
  if (!parsed.validation.valid || !parsed.cases) {
    return {
      accepted: [],
      discarded: [
        {
          reason:
            parsed.validation.errors.map((error) => error.message).join('; ') ||
            'Response was not a test-case batch.',
        },
      ],
      unverified: [],
      repaired,
      providerCalls,
    };
  }
  const accepted: StructuredCase[] = [];
  const unverified: StructuredCase[] = [];
  const discarded: Array<{ reason: string }> = [];
  for (const candidate of parsed.cases) {
    const check = validateTestCase(candidate);
    if (!check.valid) {
      discarded.push({ reason: check.errors.map((error) => error.message).join('; ') });
      continue;
    }
    const testCase = candidate as StructuredCase;
    const target = typeof testCase.target === 'string' ? testCase.target : '';
    if (knownTargets.length > 0 && !knownTargets.includes(target)) {
      const marked: StructuredCase = {
        ...testCase,
        unverified: true,
        unverifiedReason: 'Target is not in the inventory.',
      };
      unverified.push(marked);
      continue;
    }
    accepted.push(testCase);
  }
  return { accepted, discarded, unverified, repaired, providerCalls };
}

function parseBatch(text: string): { cases?: unknown[]; validation: SchemaValidation } {
  try {
    const value: unknown = JSON.parse(text);
    const validation = validateTestCaseBatch(value);
    const cases =
      value && typeof value === 'object' && Array.isArray((value as { cases?: unknown }).cases)
        ? (value as { cases: unknown[] }).cases
        : undefined;
    return { cases, validation };
  } catch {
    return {
      validation: { valid: false, errors: [{ path: '/', message: 'Response was not JSON.' }] },
    };
  }
}
