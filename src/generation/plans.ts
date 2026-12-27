import { readJson, storePath, writeJson } from '../storage/jsonStore';

export interface MockBoundary {
  boundary: string;
  returns?: unknown;
  kind?: string;
}

export interface TestCase {
  id: string;
  category: 'positive' | 'negative' | 'boundary' | 'integration';
  priority: 'high' | 'medium' | 'low';
  target: string;
  title: string;
  preconditions?: string[];
  inputs: unknown[];
  steps?: string[];
  mocks: MockBoundary[];
  testData?: unknown;
  expected: Record<string, unknown>;
  rationale: string;
  provenance: 'ai-generated' | 'ai-generated-edited' | 'user-created';
  status: 'proposed' | 'approved' | 'rejected';
  requirements?: string[];
  modules?: string[];
  integration?: string;
  feature?: string;
  unverified?: boolean;
  unverifiedReason?: string;
  contradiction?: string;
  expectedConfirmed?: boolean;
}

export const planPath = (root: string) => storePath(root, 'plans/draft.json');

export function readPlan(workspaceRoot: string): TestCase[] {
  try {
    return readJson<{ cases: TestCase[] }>(planPath(workspaceRoot))?.cases ?? [];
  } catch {
    return [];
  }
}

export function savePlan(workspaceRoot: string, cases: readonly TestCase[]): void {
  const ordered = [...cases].sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
  writeJson(planPath(workspaceRoot), { cases: ordered });
}

/** A new run replaces unreviewed cases for the same targets and keeps everything reviewed. */
export function mergePlan(existing: readonly TestCase[], generated: readonly TestCase[]) {
  const targets = new Set(generated.map((c) => c.target));
  const kept = existing.filter(
    (c) => !targets.has(c.target) || c.status !== 'proposed' || c.expectedConfirmed,
  );
  const taken = new Set(kept.map((c) => c.id));
  const next = { UNIT: 1, INT: 1 };
  const renumbered = generated.map((c) => {
    const kind = c.category === 'integration' ? 'INT' : 'UNIT';
    while (taken.has(`TC-${kind}-${next[kind]}`)) next[kind] += 1;
    const id = `TC-${kind}-${next[kind]}`;
    taken.add(id);
    return { ...c, id };
  });
  return [...kept, ...renumbered];
}

/** FR-54 and US-10: a case can be approved only when its expected result is trustworthy. */
export function approvalBlocker(testCase: TestCase): string | undefined {
  if (testCase.contradiction) return `It contradicts a requirement: ${testCase.contradiction}`;
  if (!testCase.expectedConfirmed) return 'Confirm the expected output first.';
  return undefined;
}

export function confirmExpected(cases: readonly TestCase[], id: string): TestCase[] {
  return cases.map((c) => (c.id === id ? { ...c, expectedConfirmed: true } : c));
}
