import { CaseEdit } from '../shared/dashboard';
import { validateTestCase } from '../schema/validate';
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
  if (!testCase.expectedConfirmed) return 'Confirm the expected result first.';
  return undefined;
}

export function confirmExpected(cases: readonly TestCase[], id: string): TestCase[] {
  return cases.map((c) => (c.id === id ? { ...c, expectedConfirmed: true } : c));
}

type Outcome = { ok: true; cases: TestCase[] } | { ok: false; message: string };

/** Approves or rejects one case, or moves it back to proposed. */
export function setCaseStatus(
  cases: readonly TestCase[],
  id: string,
  status: TestCase['status'],
): Outcome {
  const target = cases.find((c) => c.id === id);
  if (!target) return { ok: false, message: `${id} no longer exists.` };
  const blocker = status === 'approved' ? approvalBlocker(target) : undefined;
  if (blocker) return { ok: false, message: `${id} cannot be approved yet. ${blocker}` };
  return { ok: true, cases: cases.map((c) => (c.id === id ? { ...c, status } : c)) };
}

/** Approves every proposed case that has nothing left to check. */
export function approveReady(cases: readonly TestCase[]): { cases: TestCase[]; approved: number } {
  let approved = 0;
  const next = cases.map((c) => {
    if (c.status !== 'proposed' || approvalBlocker(c)) return c;
    approved += 1;
    return { ...c, status: 'approved' as const };
  });
  return { cases: next, approved };
}

/** An edited case goes back to proposed. An expected result typed by the developer is confirmed. */
export function editCase(cases: readonly TestCase[], id: string, edit: CaseEdit): Outcome {
  const target = cases.find((c) => c.id === id);
  if (!target) return { ok: false, message: `${id} no longer exists.` };
  const expectedChanged = JSON.stringify(target.expected) !== JSON.stringify(edit.expected);
  const inputsChanged = JSON.stringify(target.inputs) !== JSON.stringify(edit.inputs);
  const next: TestCase = {
    ...target,
    ...edit,
    // A unit case cannot become an integration case, or the other way round.
    category: target.category === 'integration' ? 'integration' : edit.category,
    status: 'proposed',
    provenance: target.provenance === 'user-created' ? 'user-created' : 'ai-generated-edited',
    expectedConfirmed: expectedChanged || (Boolean(target.expectedConfirmed) && !inputsChanged),
  };
  if (expectedChanged && next.contradiction) {
    delete next.contradiction;
    delete next.unverified;
    delete next.unverifiedReason;
  }
  return validated(cases, next);
}

export function removeCase(cases: readonly TestCase[], id: string): TestCase[] {
  return cases.filter((c) => c.id !== id);
}

/** A case written by the developer. Its expected result counts as confirmed. */
export function addCase(cases: readonly TestCase[], target: string, edit: CaseEdit): Outcome {
  return validated(
    cases,
    {
      ...edit,
      id: nextId(cases, 'UNIT'),
      category: edit.category === 'integration' ? 'positive' : edit.category,
      target,
      mocks: [],
      rationale: 'Written by the developer.',
      provenance: 'user-created',
      status: 'proposed',
      expectedConfirmed: true,
    },
    true,
  );
}

export function duplicateCase(cases: readonly TestCase[], id: string): Outcome {
  const target = cases.find((c) => c.id === id);
  if (!target) return { ok: false, message: `${id} no longer exists.` };
  const copy: TestCase = {
    ...target,
    id: nextId(cases, target.category === 'integration' ? 'INT' : 'UNIT'),
    title: `${target.title} (copy)`,
    status: 'proposed',
  };
  return validated(cases, copy, true);
}

function nextId(cases: readonly TestCase[], kind: 'UNIT' | 'INT'): string {
  const used = cases
    .filter((c) => c.id.startsWith(`TC-${kind}-`))
    .map((c) => Number(c.id.slice(`TC-${kind}-`.length)));
  return `TC-${kind}-${Math.max(0, ...used) + 1}`;
}

function validated(cases: readonly TestCase[], next: TestCase, added = false): Outcome {
  const check = validateTestCase(next);
  if (!check.valid) {
    return { ok: false, message: check.errors.map((e) => `${e.path} ${e.message}`).join('; ') };
  }
  return {
    ok: true,
    cases: added ? [...cases, next] : cases.map((c) => (c.id === next.id ? next : c)),
  };
}
