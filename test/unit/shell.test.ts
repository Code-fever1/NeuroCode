import { describe, expect, it } from 'vitest';
import { formatStatusBar } from '../../src/extension/statusText';
import { dashboardHtml } from '../../src/panel/dashboardHtml';
import {
  dispatchWebviewMessage,
  MessageHandlers,
  parseIncomingMessage,
} from '../../src/panel/messages';
import { buildDashboardState } from '../../src/panel/state';
import { emptyInventory } from '../../src/scanner/webScanner';
import { DashboardState } from '../../src/shared/dashboard';
import { describeExpected, describeInputs, splitSymbol, steps } from '../../src/shared/describe';

/** A handler for every message, each recording its type. */
function recorder(seen: string[]): MessageHandlers {
  return new Proxy({} as MessageHandlers, {
    get: (_target, type) => () => seen.push(String(type)),
  });
}

describe('status bar and dashboard messages', () => {
  it('formats every pipeline state, including the failure count', () => {
    expect(formatStatusBar('Idle')).toBe('NeuroCode: Idle');
    expect(formatStatusBar('Scanning')).toBe('NeuroCode: Scanning');
    expect(formatStatusBar('Generating')).toBe('NeuroCode: Generating');
    expect(formatStatusBar('Running')).toBe('NeuroCode: Running');
    expect(formatStatusBar('Completed', 0)).toBe('NeuroCode: Completed with 0 failures');
    expect(formatStatusBar('Completed', 1)).toBe('NeuroCode: Completed with 1 failure');
  });

  it('builds dashboard state without an API key', () => {
    const state = buildDashboardState({
      status: 'Idle',
      view: 'provider',
      providerMode: 'cloud',
      baseUrl: 'https://api.openai.com/v1',
      model: 'gpt-4o-mini',
      keyConfigured: true,
    });
    expect(JSON.stringify(state)).not.toMatch(/sk-/);
    expect(state.provider.keyConfigured).toBe(true);
    expect(state.privacyNote).toMatch(/Secret Storage/);
  });

  it('rejects an unknown message and dispatches a valid one', () => {
    expect(parseIncomingMessage(null).ok).toBe(false);
    expect(parseIncomingMessage({ type: 'dropTable' }).ok).toBe(false);
    expect(parseIncomingMessage({ type: 'setView', view: 'nope' }).ok).toBe(false);
    const seen: string[] = [];
    const handlers = recorder(seen);
    expect(dispatchWebviewMessage({ type: 'scanProject' }, handlers, () => undefined)).toBe(true);
    expect(seen).toEqual(['scanProject']);
    const logs: string[] = [];
    expect(dispatchWebviewMessage({ type: 'nope' }, handlers, (line) => logs.push(line))).toBe(
      false,
    );
    expect(logs[0]).toMatch(/Rejected webview message/);
  });

  it('keeps delivering a burst of view messages', () => {
    const seen: string[] = [];
    const handlers = recorder(seen);
    for (let index = 0; index < 1000; index += 1) {
      dispatchWebviewMessage({ type: 'setView', view: 'inventory' }, handlers, () => undefined);
    }
    expect(seen).toHaveLength(1000);
  });

  it('checks every field of a message that carries data', () => {
    const ok = (message: object) => parseIncomingMessage(message).ok;
    const edit = {
      title: 'a',
      category: 'negative',
      priority: 'high',
      inputs: [1],
      expected: { returns: false },
    };
    const id = 'TC-UNIT-3';
    for (const type of ['confirmExpected', 'removeCase', 'duplicateCase']) {
      expect(ok({ type, id })).toBe(true);
      expect(ok({ type, id: '../x' })).toBe(false);
    }
    expect(ok({ type: 'setCaseStatus', id, status: 'approved' })).toBe(true);
    expect(ok({ type: 'setCaseStatus', id, status: 'executed' })).toBe(false);
    expect(ok({ type: 'editCase', id, edit })).toBe(true);
    expect(ok({ type: 'addCase', target: 'src/a.ts#b', edit })).toBe(true);
    for (const bad of [
      { title: ' ' },
      { category: 'other' },
      { priority: 1 },
      { inputs: 'x' },
      { expected: [] },
    ]) {
      expect(ok({ type: 'editCase', id, edit: { ...edit, ...bad } })).toBe(false);
    }
    expect(ok({ type: 'openSource', file: 'src/a.ts', line: 3 })).toBe(true);
    expect(ok({ type: 'openSource', file: 'src/a.ts', line: '3' })).toBe(false);
    expect(ok({ type: 'removeRequirement', id: 'REQ-01' })).toBe(true);
    expect(ok({ type: 'removeRequirement', id: 'x' })).toBe(false);
    expect(ok({ type: 'setPrivacyMode', on: true })).toBe(true);
    expect(ok({ type: 'setPrivacyMode' })).toBe(false);
  });

  it('leads the user from an empty project to approved cases', () => {
    const input = {
      status: 'Idle' as const,
      view: 'overview' as const,
      providerMode: 'cloud' as const,
      baseUrl: 'https://ai.example/v1',
      model: 'm',
      keyConfigured: false,
    };
    const next = (state: DashboardState) => steps(state).find((step) => !step.done)?.title;
    const empty = buildDashboardState(input);
    expect(next(empty)).toBe('Scan the project');
    const one = { ...emptyInventory(), units: [{} as never] };
    const scanned = buildDashboardState({ ...input, inventory: one });
    expect(steps(scanned)[0].detail).toBe('Found 1 function.');
    expect(next(scanned)).toBe('Confirm the architecture');
    const ready: DashboardState = {
      ...scanned,
      architecture: {
        confirmed: true,
        errors: [],
        units: 1,
        integrations: 0,
        features: [],
        connections: [],
        unverified: [],
        notInFile: [],
        uncovered: [],
      },
      requirements: { total: 1, openQuestions: 1, list: [] },
    };
    expect(next(ready)).toBe('Add requirements');
    ready.requirements.openQuestions = 0;
    expect(next(ready)).toBe('Choose the AI model');
    ready.provider.keyConfigured = true;
    expect(next(ready)).toBe('Generate test cases');
    ready.cases = [{ status: 'proposed' } as never];
    expect(next(ready)).toBe('Review and approve');
    ready.cases = [{ status: 'approved' } as never];
    expect(next(ready)).toBeUndefined();
  });

  it('describes inputs and results in plain words', () => {
    expect(describeExpected({ returns: false })).toBe('returns false');
    expect(describeExpected({ throws: 'too low' })).toBe('stops with the error "too low"');
    expect(describeExpected({ status: 400, body: { a: [1] } })).toBe(
      'answers with status 400, sends { a: [1] }',
    );
    expect(describeInputs([])).toBe('no input');
    expect(describeInputs(['', 5, { quantity: -1 }])).toBe('"", 5, { quantity: -1 }');
    expect(splitSymbol('src/a.ts#b')).toEqual({ name: 'b', place: 'src/a.ts' });
    expect(splitSymbol('GET /health')).toEqual({ name: 'GET /health', place: '' });
  });

  it('puts a nonce on the only script and does not load a remote script', () => {
    const html = dashboardHtml({
      cspSource: 'vscode-webview://neurocode',
      nonce: 'nonce-123',
      scriptUri: 'vscode-webview://neurocode/bundle.js',
      css: 'body{color:var(--vscode-foreground)}',
    });
    expect(html).toContain("default-src 'none'");
    expect(html).toContain("script-src 'nonce-nonce-123'");
    expect(html).toContain('nonce="nonce-123"');
    expect(html).not.toMatch(/src="https?:/);
    expect(html).not.toContain('cdn.');
  });
});
