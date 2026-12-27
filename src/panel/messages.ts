import { DASHBOARD_VIEWS, DashboardView } from '../shared/dashboard';

const isView = (value: unknown): value is DashboardView =>
  DASHBOARD_VIEWS.includes(value as DashboardView);

export type IncomingMessage =
  | { type: 'ready' }
  | { type: 'scanProject' }
  | { type: 'openProviderSettings' }
  | { type: 'testConnection' }
  | { type: 'removeApiKey' }
  | { type: 'reviewArchitecture' }
  | { type: 'confirmArchitecture' }
  | { type: 'addRequirement' }
  | { type: 'attachRequirements' }
  | { type: 'answerClarifications' }
  | { type: 'generate' }
  | { type: 'confirmExpected'; id: string }
  | { type: 'setView'; view: DashboardView };

const SIMPLE_TYPES = new Set([
  'ready',
  'scanProject',
  'openProviderSettings',
  'testConnection',
  'removeApiKey',
  'reviewArchitecture',
  'confirmArchitecture',
  'addRequirement',
  'attachRequirements',
  'answerClarifications',
  'generate',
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
    if (!isView(view)) {
      return { ok: false, reason: 'Unknown dashboard view.' };
    }
    return { ok: true, message: { type: 'setView', view } };
  }
  if (type === 'confirmExpected') {
    const id = (value as { id?: unknown }).id;
    if (typeof id !== 'string' || !/^TC-(UNIT|INT)-[0-9]+$/.test(id)) {
      return { ok: false, reason: 'Unknown test case id.' };
    }
    return { ok: true, message: { type: 'confirmExpected', id } };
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
