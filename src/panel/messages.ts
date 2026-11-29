import { DashboardView } from '../shared/dashboard';

export type IncomingMessage =
  | { type: 'ready' }
  | { type: 'scanProject' }
  | { type: 'openProviderSettings' }
  | { type: 'testConnection' }
  | { type: 'removeApiKey' }
  | { type: 'setView'; view: DashboardView };

const SIMPLE_TYPES = new Set([
  'ready',
  'scanProject',
  'openProviderSettings',
  'testConnection',
  'removeApiKey',
]);

export function parseIncomingMessage(
  value: unknown,
): { ok: true; message: IncomingMessage } | { ok: false; reason: string } {
  if (!value || typeof value !== 'object') {
    return { ok: false, reason: 'Message must be an object.' };
  }
  const type = (value as { type?: unknown }).type;
  if (typeof type !== 'string') {
    return { ok: false, reason: 'Message type is missing.' };
  }
  if (type === 'setView') {
    const view = (value as { view?: unknown }).view;
    if (view !== 'overview' && view !== 'inventory' && view !== 'provider') {
      return { ok: false, reason: 'Unknown dashboard view.' };
    }
    return { ok: true, message: { type: 'setView', view } };
  }
  if (!SIMPLE_TYPES.has(type)) {
    return { ok: false, reason: `Unknown message type "${type}".` };
  }
  return { ok: true, message: { type } as IncomingMessage };
}

export function dispatchWebviewMessage(
  value: unknown,
  handlers: { [K in IncomingMessage['type']]: (message: IncomingMessage) => void },
  log: (line: string) => void,
): boolean {
  const parsed = parseIncomingMessage(value);
  if (!parsed.ok) {
    log(`Rejected webview message: ${parsed.reason}`);
    return false;
  }
  handlers[parsed.message.type](parsed.message);
  return true;
}
