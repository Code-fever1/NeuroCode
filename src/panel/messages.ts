import { CaseEdit, CaseStatus, DASHBOARD_VIEWS, DashboardView } from '../shared/dashboard';

const SIMPLE_TYPES = [
  'ready',
  'scanProject',
  'openProviderSettings',
  'testConnection',
  'removeApiKey',
  'reviewArchitecture',
  'confirmArchitecture',
  'showArchitecture',
  'addRequirement',
  'attachRequirements',
  'answerClarifications',
  'generate',
  'previewPayload',
  'cancel',
  'dismissNotice',
  'approveReady',
] as const;

type SimpleType = (typeof SIMPLE_TYPES)[number];

export type IncomingMessage =
  | { type: SimpleType }
  | { type: 'confirmExpected'; id: string }
  | { type: 'removeCase'; id: string }
  | { type: 'duplicateCase'; id: string }
  | { type: 'setCaseStatus'; id: string; status: CaseStatus }
  | { type: 'editCase'; id: string; edit: CaseEdit }
  | { type: 'addCase'; target: string; edit: CaseEdit }
  | { type: 'removeRequirement'; id: string }
  | { type: 'openSource'; file: string; line: number }
  | { type: 'setPrivacyMode'; on: boolean }
  | { type: 'setView'; view: DashboardView };

type Parsed = { ok: true; message: IncomingMessage } | { ok: false; reason: string };
type Fields = Record<string, unknown>;

const oneOf = <T extends string>(values: readonly T[], value: unknown): value is T =>
  values.includes(value as T);
const isText = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.trim().length > 0 && value.length <= max;
const isCaseId = (value: unknown): value is string =>
  typeof value === 'string' && /^TC-(UNIT|INT)-[0-9]+$/.test(value);

function readEdit(value: unknown): CaseEdit | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const { title, category, priority, inputs, expected } = value as Fields;
  if (!isText(title, 300)) return undefined;
  if (!oneOf(['positive', 'negative', 'boundary', 'integration'], category)) return undefined;
  if (!oneOf(['high', 'medium', 'low'], priority)) return undefined;
  if (!Array.isArray(inputs)) return undefined;
  if (!expected || typeof expected !== 'object' || Array.isArray(expected)) return undefined;
  return { title: title.trim(), category, priority, inputs, expected: expected as Fields };
}

/** The webview is untrusted: every message is checked field by field before it is used. */
export function parseIncomingMessage(value: unknown): Parsed {
  const no = (reason: string): Parsed => ({ ok: false, reason });
  if (!value || typeof value !== 'object') return no('Message must be an object.');
  const fields = value as Fields;
  const { type, id } = fields;
  if (typeof type !== 'string') return no('Message type is missing.');
  if (oneOf(SIMPLE_TYPES, type)) return { ok: true, message: { type } };
  switch (type) {
    case 'setView':
      if (!oneOf(DASHBOARD_VIEWS, fields.view)) return no('Unknown dashboard view.');
      return { ok: true, message: { type, view: fields.view } };
    case 'confirmExpected':
    case 'removeCase':
    case 'duplicateCase':
      if (!isCaseId(id)) return no('Unknown test case id.');
      return { ok: true, message: { type, id } };
    case 'setCaseStatus':
      if (!isCaseId(id)) return no('Unknown test case id.');
      if (!oneOf(['proposed', 'approved', 'rejected'], fields.status)) return no('Unknown status.');
      return { ok: true, message: { type, id, status: fields.status } };
    case 'editCase': {
      const edit = readEdit(fields.edit);
      if (!isCaseId(id) || !edit) return no('Incomplete test case.');
      return { ok: true, message: { type, id, edit } };
    }
    case 'addCase': {
      const edit = readEdit(fields.edit);
      if (!isText(fields.target, 500) || !edit) return no('Incomplete test case.');
      return { ok: true, message: { type, target: fields.target, edit } };
    }
    case 'removeRequirement':
      if (typeof id !== 'string' || !/^REQ-[0-9]+$/.test(id)) return no('Unknown requirement id.');
      return { ok: true, message: { type, id } };
    case 'openSource':
      if (!isText(fields.file, 1000) || !Number.isInteger(fields.line)) return no('Unknown file.');
      return { ok: true, message: { type, file: fields.file, line: fields.line as number } };
    case 'setPrivacyMode':
      if (typeof fields.on !== 'boolean') return no('Privacy mode must be on or off.');
      return { ok: true, message: { type, on: fields.on } };
    default:
      return no(`Unknown message type "${type}".`);
  }
}

export type MessageHandlers = {
  [K in IncomingMessage['type']]: (message: Extract<IncomingMessage, { type: K }>) => void;
};

export function dispatchWebviewMessage(
  value: unknown,
  handlers: MessageHandlers,
  log: (line: string) => void,
): boolean {
  const parsed = parseIncomingMessage(value);
  if (!parsed.ok) {
    log(`Rejected webview message: ${parsed.reason}`);
    return false;
  }
  const handler = handlers[parsed.message.type] as (message: IncomingMessage) => void;
  handler(parsed.message);
  return true;
}
