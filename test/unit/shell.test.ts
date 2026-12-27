import { describe, expect, it } from 'vitest';
import { formatStatusBar } from '../../src/extension/statusText';
import { dashboardHtml } from '../../src/panel/dashboardHtml';
import { dispatchWebviewMessage, parseIncomingMessage } from '../../src/panel/messages';
import { buildDashboardState } from '../../src/panel/state';

const others = () => ({
  reviewArchitecture: () => undefined,
  confirmArchitecture: () => undefined,
  addRequirement: () => undefined,
  attachRequirements: () => undefined,
  answerClarifications: () => undefined,
  generate: () => undefined,
  confirmExpected: () => undefined,
});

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
    const handlers = {
      ready: () => seen.push('ready'),
      scanProject: () => seen.push('scan'),
      openProviderSettings: () => seen.push('provider'),
      testConnection: () => seen.push('test'),
      removeApiKey: () => seen.push('remove'),
      setView: () => seen.push('view'),
      ...others(),
    };
    expect(dispatchWebviewMessage({ type: 'scanProject' }, handlers, () => undefined)).toBe(true);
    expect(seen).toEqual(['scan']);
    const logs: string[] = [];
    expect(dispatchWebviewMessage({ type: 'nope' }, handlers, (line) => logs.push(line))).toBe(
      false,
    );
    expect(logs[0]).toMatch(/Rejected webview message/);
  });

  it('keeps delivering a burst of view messages', () => {
    let count = 0;
    const handlers = {
      ready: () => undefined,
      scanProject: () => undefined,
      openProviderSettings: () => undefined,
      testConnection: () => undefined,
      removeApiKey: () => undefined,
      setView: () => {
        count += 1;
      },
      ...others(),
    };
    for (let index = 0; index < 1000; index += 1) {
      dispatchWebviewMessage({ type: 'setView', view: 'inventory' }, handlers, () => undefined);
    }
    expect(count).toBe(1000);
  });

  it('accepts a case confirmation only for a well-formed id', () => {
    expect(parseIncomingMessage({ type: 'confirmExpected', id: 'TC-UNIT-3' }).ok).toBe(true);
    expect(parseIncomingMessage({ type: 'confirmExpected', id: '../x' }).ok).toBe(false);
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
