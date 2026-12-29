import { describe, expect, it } from 'vitest';
import {
  confirmArchitecture,
  generateArchitecture,
  saveArchitecture,
} from '../../src/architecture/architectureFile';
import {
  addCase,
  approvalBlocker,
  approveReady,
  confirmExpected,
  duplicateCase,
  editCase,
  mergePlan,
  readPlan,
  removeCase,
  savePlan,
  setCaseStatus,
  TestCase,
} from '../../src/generation/plans';
import { generationBlocker, previewRequests, runGeneration } from '../../src/generation/pipeline';
import { workspaceSummary } from '../../src/panel/workspaceState';
import { LlmProvider, LlmRequest } from '../../src/llm/types';
import { addRequirements, saveRequirements } from '../../src/requirements/requirements';
import { detectProjectType } from '../../src/scanner/detectProjectType';
import { scanWorkspace } from '../../src/scanner/projectScan';
import { copyFixture, tempWorkspace, writeFiles } from '../helpers';

const HANDLER = 'src/orders/orderHandler.ts#createOrder';
const SERVICE = 'src/orders/orderService.ts#placeOrder';

function testCase(extra: Record<string, unknown>) {
  return {
    category: 'negative',
    priority: 'high',
    target: SERVICE,
    title: 'negative quantity is rejected',
    inputs: [{ sku: 'a', quantity: -1 }],
    mocks: [],
    expected: { throws: 'quantity' },
    rationale: 'boundary',
    requirements: ['REQ-01'],
    ...extra,
  };
}

/** Scripted model: each call takes the next reply and records what was sent. */
function scripted(...replies: unknown[]) {
  const requests: LlmRequest[] = [];
  const provider: LlmProvider = {
    id: 'scripted',
    complete(request) {
      requests.push(request);
      const reply = replies.shift();
      const text = typeof reply === 'string' ? reply : JSON.stringify(reply);
      return Promise.resolve({ text, provider: 'scripted' });
    },
    testConnection: () => Promise.resolve({ ok: true, message: '' }),
  };
  return { provider, requests };
}

function ready() {
  const root = tempWorkspace();
  copyFixture('NC-API', root);
  const inventory = scanWorkspace(root, detectProjectType(root));
  const architecture = generateArchitecture(inventory);
  saveArchitecture(root, architecture);
  confirmArchitecture(root, 'NC-API');
  saveRequirements(
    root,
    addRequirements([], ['placeOrder throws for a quantity below 1'], inventory, 'text'),
  );
  return { root, inventory, integration: architecture.integrations[0].id };
}

describe('grounded generation (US-09, US-10)', () => {
  it('will not start on an unconfirmed architecture or an open question', async () => {
    const { root, inventory } = ready();
    saveRequirements(root, addRequirements([], ['It should be nice'], inventory, 'text'));
    expect(generationBlocker(root)).toBe('questions');
    const unconfirmed = tempWorkspace();
    expect(generationBlocker(unconfirmed)).toBe('architecture');
    await expect(
      runGeneration({
        workspaceRoot: unconfirmed,
        inventory,
        provider: scripted().provider,
        symbols: [SERVICE],
        categories: ['negative'],
      }),
    ).rejects.toThrow(/Confirm the architecture/);
  });

  it('writes unit then integration cases as unapproved, grounded data', async () => {
    const { root, inventory, integration } = ready();
    const { provider, requests } = scripted(
      {
        cases: [
          testCase({ status: 'approved', expectedConfirmed: true }),
          testCase({ title: 'same again' }),
          testCase({ target: 'src/ghost.ts#boo', inputs: [1] }),
          { title: 'missing fields' },
        ],
      },
      { cases: [{ title: 'still broken' }] },
      {
        cases: [
          testCase({
            category: 'integration',
            integration,
            target: HANDLER,
            modules: [HANDLER, SERVICE],
            expected: { status: 400 },
          }),
        ],
      },
      { contradictions: [{ id: 'TC-INT-1', reason: 'says 400, requirement says throw' }] },
    );
    const progress: number[] = [];
    const result = await runGeneration({
      workspaceRoot: root,
      inventory,
      provider,
      symbols: [SERVICE],
      categories: ['negative'],
      concurrency: 1,
      onProgress: (done) => progress.push(done),
    });

    expect(result.merged).toBe(1);
    expect(result.repaired).toBe(true);
    expect(result.discarded).toEqual([expect.objectContaining({ title: 'still broken' })]);
    expect(progress).toEqual([1, 2]);
    expect(result.contradictionCheck).toBe('done');
    const plan = readPlan(root);
    expect(plan.map((c) => c.id).sort()).toEqual(['TC-INT-1', 'TC-UNIT-1', 'TC-UNIT-2']);
    expect(plan.every((c) => c.status === 'proposed' && !c.expectedConfirmed)).toBe(true);
    expect(plan.find((c) => c.target === 'src/ghost.ts#boo')?.unverified).toBe(true);
    const sent = requests[0].messages.map((m) => m.content).join('\n');
    expect(sent).toContain('placeOrder throws for a quantity below 1');
    expect(sent).toContain('export function placeOrder');
    expect(requests[0].timeoutMs).toBeGreaterThan(8000);

    const integrationCase = plan.find((c) => c.id === 'TC-INT-1')!;
    expect(approvalBlocker(integrationCase)).toMatch(/contradicts/);
    const unit = plan.find((c) => c.id === 'TC-UNIT-1')!;
    expect(approvalBlocker(unit)).toMatch(/Confirm the expected result/);
    const confirmed = confirmExpected(plan, unit.id).find((c) => c.id === unit.id)!;
    expect(approvalBlocker(confirmed)).toBeUndefined();
  });

  it('keeps reviewed cases when a later run replaces proposed ones', () => {
    const base = { ...testCase({}), status: 'proposed', provenance: 'ai-generated' } as never;
    const kept = { ...(base as object), id: 'TC-UNIT-1', expectedConfirmed: true } as never;
    const stale = { ...(base as object), id: 'TC-UNIT-2' } as never;
    const fresh = { ...(base as object), id: 'TC-UNIT-1' } as never;
    expect(mergePlan([kept, stale], [fresh]).map((c) => c.id)).toEqual(['TC-UNIT-1', 'TC-UNIT-2']);
  });

  it('reports a failed batch and a failed contradiction check without losing other work', async () => {
    const { root, inventory } = ready();
    const { provider } = scripted({ cases: [testCase({})] }, 'not json', 'not json');
    const result = await runGeneration({
      workspaceRoot: root,
      inventory,
      provider,
      symbols: [SERVICE],
      categories: ['negative'],
      concurrency: 1,
    });
    expect(result.cases).toHaveLength(1);
    expect(result.discarded.length + result.failedBatches.length).toBeGreaterThan(0);
    expect(result.contradictionCheck).toBe('failed');
  });

  it('runs a batch again alone when it failed next to one that worked', async () => {
    const { root, inventory, integration } = ready();
    let calls = 0;
    const provider: LlmProvider = {
      id: 'small-account',
      complete(request) {
        calls += 1;
        const prompt = request.messages.map((m) => m.content).join('\n');
        const isIntegration = prompt.includes('## Integration');
        if (isIntegration && calls <= 2) return Promise.reject(new Error('limit reached'));
        const cases = isIntegration
          ? [testCase({ category: 'integration', integration, target: HANDLER, modules: [] })]
          : [testCase({})];
        const reply = prompt.includes('contradictions') ? { contradictions: [] } : { cases };
        return Promise.resolve({ text: `Here it is:\n${JSON.stringify(reply)}`, provider: 'x' });
      },
      testConnection: () => Promise.resolve({ ok: true, message: '' }),
    };
    const result = await runGeneration({
      workspaceRoot: root,
      inventory,
      provider,
      symbols: [SERVICE],
      categories: ['negative'],
    });
    expect(result.failedBatches).toEqual([]);
    expect(result.cases.map((c) => c.id)).toEqual(['TC-UNIT-1', 'TC-INT-1']);
  });

  it('saves nothing when the user cancels', async () => {
    const { root, inventory } = ready();
    const stop = new AbortController();
    const { provider } = scripted({ cases: [testCase({})] }, { cases: [] });
    const run = runGeneration({
      workspaceRoot: root,
      inventory,
      provider,
      symbols: [SERVICE],
      categories: ['negative'],
      signal: stop.signal,
      onProgress: () => stop.abort(),
    });
    await expect(run).rejects.toThrow('Cancelled.');
    expect(readPlan(root)).toEqual([]);
  });

  it('previews what is sent, and leaves out ignored files and source code when asked (US-24)', () => {
    const { root, inventory } = ready();
    const options = {
      workspaceRoot: root,
      inventory,
      symbols: [SERVICE, HANDLER],
      categories: ['negative' as const],
    };
    expect(previewRequests(options).join()).toContain('export function placeOrder');
    const structure = previewRequests({ ...options, privacyMode: true }).join();
    expect(structure).not.toContain('export function placeOrder');
    expect(structure).toContain('signature:');
    writeFiles(root, { '.neurocodeignore': '# private\nsrc/orders/orderService.ts\n' });
    const limited = previewRequests(options).join();
    expect(limited).toContain('createOrder');
    expect(limited).not.toContain('export function placeOrder');
    expect(limited).not.toContain('## Integration');
  });
});

describe('review of generated cases (US-11)', () => {
  const base = {
    ...testCase({}),
    id: 'TC-UNIT-1',
    provenance: 'ai-generated',
    status: 'proposed',
    expectedConfirmed: false,
  } as unknown as TestCase;
  const edit = {
    title: base.title,
    category: base.category,
    priority: base.priority,
    inputs: base.inputs,
    expected: base.expected,
  };
  const only = (outcome: ReturnType<typeof editCase>) => {
    if (!outcome.ok) throw new Error(outcome.message);
    return outcome.cases;
  };

  it('approves a case only after its expected result is confirmed', () => {
    const early = setCaseStatus([base], base.id, 'approved');
    expect(early).toMatchObject({ ok: false, message: expect.stringMatching(/Confirm/) });
    const confirmed = confirmExpected([base], base.id);
    expect(only(setCaseStatus(confirmed, base.id, 'approved'))[0].status).toBe('approved');
    expect(only(setCaseStatus([base], base.id, 'rejected'))[0].status).toBe('rejected');
    expect(setCaseStatus([base], 'TC-UNIT-9', 'approved').ok).toBe(false);
    const other = { ...base, id: 'TC-UNIT-2' };
    const bulk = approveReady([...confirmed, other]);
    expect(bulk.approved).toBe(1);
    expect(bulk.cases.map((c) => c.status)).toEqual(['approved', 'proposed']);
  });

  it('sends an edited case back for review and records who wrote it', () => {
    const approved = { ...base, status: 'approved' as const, expectedConfirmed: true };
    const [inputs] = only(editCase([approved], base.id, { ...edit, inputs: [{ quantity: 0 }] }));
    expect(inputs).toMatchObject({
      status: 'proposed',
      provenance: 'ai-generated-edited',
      expectedConfirmed: false,
    });
    const flagged = { ...base, contradiction: 'no', unverified: true, unverifiedReason: 'no' };
    const [expected] = only(
      editCase([flagged], base.id, { ...edit, expected: { returns: false } }),
    );
    expect(expected.expectedConfirmed).toBe(true);
    expect(approvalBlocker(expected)).toBeUndefined();
    expect(editCase([base], base.id, { ...edit, title: '' }).ok).toBe(false);
  });

  it('adds, copies and deletes cases', () => {
    const added = only(addCase([base], SERVICE, edit));
    expect(added[1]).toMatchObject({
      id: 'TC-UNIT-2',
      provenance: 'user-created',
      expectedConfirmed: true,
    });
    const copied = only(duplicateCase(added, 'TC-UNIT-1'));
    expect(copied[2]).toMatchObject({ id: 'TC-UNIT-3', status: 'proposed' });
    expect(removeCase(copied, 'TC-UNIT-1').map((c) => c.id)).toEqual(['TC-UNIT-2', 'TC-UNIT-3']);
  });

  it('shows parts by name and marks the ones with an approved case', () => {
    const { root, inventory } = ready();
    savePlan(root, [{ ...base, status: 'approved', expectedConfirmed: true }]);
    const { architecture, cases, items } = workspaceSummary(root, inventory);
    expect(architecture?.features).toEqual([{ name: 'Orders', parts: [HANDLER, SERVICE] }]);
    expect(architecture?.connections).toEqual([[HANDLER, SERVICE]]);
    expect(architecture?.uncovered).toEqual([HANDLER, 'createOrder → placeOrder']);
    expect(cases[0]).toMatchObject({ status: 'approved', warning: undefined });
    expect(items.map((item) => item.label)).toContain('POST /orders');
  });
});
