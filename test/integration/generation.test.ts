import { describe, expect, it } from 'vitest';
import {
  confirmArchitecture,
  generateArchitecture,
  saveArchitecture,
} from '../../src/architecture/architectureFile';
import { approvalBlocker, confirmExpected, mergePlan, readPlan } from '../../src/generation/plans';
import { generationBlocker, runGeneration } from '../../src/generation/pipeline';
import { LlmProvider, LlmRequest } from '../../src/llm/types';
import { addRequirements, saveRequirements } from '../../src/requirements/requirements';
import { detectProjectType } from '../../src/scanner/detectProjectType';
import { scanWorkspace } from '../../src/scanner/projectScan';
import { copyFixture, tempWorkspace } from '../helpers';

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
    expect(approvalBlocker(unit)).toMatch(/Confirm the expected output/);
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
    });
    expect(result.cases).toHaveLength(1);
    expect(result.discarded.length + result.failedBatches.length).toBeGreaterThan(0);
    expect(result.contradictionCheck).toBe('failed');
  });
});
