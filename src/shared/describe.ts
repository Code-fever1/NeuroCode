import { DashboardState, DashboardView } from './dashboard';

export interface Step {
  view: DashboardView;
  title: string;
  /** What the step gives you, or what is still missing. */
  detail: string;
  done: boolean;
}

/** The path from an unopened project to approved test cases, shown on the Home tab. */
export function steps(state: DashboardState): Step[] {
  const { inventory, architecture, requirements, cases, provider } = state;
  const approved = cases.filter((c) => c.status === 'approved').length;
  const waiting = cases.filter((c) => c.status === 'proposed').length;
  const found = inventory ? inventory.units + inventory.endpoints : 0;
  return [
    {
      view: 'inventory',
      title: 'Scan the project',
      detail: inventory
        ? `Found ${foundText(inventory)}.`
        : 'NeuroCode reads your code and lists what can be tested.',
      done: found > 0,
    },
    {
      view: 'architecture',
      title: 'Confirm the architecture',
      detail: architecture?.confirmed
        ? `${count(architecture.units, 'part')} and ${count(architecture.integrations, 'connection')} confirmed.`
        : 'Check the list of parts and how they work together.',
      done: Boolean(architecture?.confirmed),
    },
    {
      view: 'requirements',
      title: 'Add requirements',
      detail:
        requirements.openQuestions > 0
          ? `${count(requirements.openQuestions, 'question')} to answer.`
          : requirements.total > 0
            ? `${count(requirements.total, 'requirement')} added.`
            : 'Say what the code should do, so results are not guesses.',
      done: requirements.total > 0 && requirements.openQuestions === 0,
    },
    {
      view: 'provider',
      title: 'Choose the AI model',
      detail:
        provider.mode === 'local' || provider.keyConfigured
          ? provider.model
          : 'Use an online service with your key, or a model on this computer.',
      done: provider.mode === 'local' || provider.keyConfigured,
    },
    {
      view: 'cases',
      title: 'Generate test cases',
      detail:
        cases.length > 0 ? `${count(cases.length, 'test case')} written.` : 'The AI proposes them.',
      done: cases.length > 0,
    },
    {
      view: 'cases',
      title: 'Review and approve',
      detail:
        cases.length === 0
          ? 'Nothing counts until you approve it.'
          : waiting > 0
            ? `${approved} approved, ${waiting} waiting for you.`
            : `${approved} approved.`,
      done: cases.length > 0 && waiting === 0,
    },
  ];
}

export function count(value: number, noun: string): string {
  return `${value} ${noun}${value === 1 ? '' : 's'}`;
}

/** `16 functions and 9 pages`. Kinds that were not found are left out. */
export function foundText(found: { units: number; endpoints: number; routes: number }): string {
  const parts = [
    found.units > 0 ? count(found.units, 'function') : '',
    found.endpoints > 0 ? count(found.endpoints, 'API endpoint') : '',
    found.routes > 0 ? count(found.routes, 'page') : '',
  ].filter(Boolean);
  if (parts.length === 0) return 'nothing that can be tested';
  return parts.length === 1
    ? parts[0]
    : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

/** `src/lib/cart.ts#addToCart` → name `addToCart`, place `src/lib/cart.ts`. */
export function splitSymbol(symbol: string): { name: string; place: string } {
  const at = symbol.lastIndexOf('#');
  return at === -1
    ? { name: symbol, place: '' }
    : { name: symbol.slice(at + 1), place: symbol.slice(0, at) };
}

/** `{"returns":false}` → `returns false`. Unknown shapes stay as JSON. */
export function describeExpected(expected: Record<string, unknown>): string {
  const parts = Object.entries(expected).map(([key, value]) => {
    const text = show(value);
    if (key === 'returns') return `returns ${text}`;
    if (key === 'throws')
      return typeof value === 'string' ? `stops with the error ${text}` : 'stops with an error';
    if (key === 'status') return `answers with status ${text}`;
    if (key === 'body' || key === 'json') return `sends ${text}`;
    return `${key}: ${text}`;
  });
  return parts.join(', ') || 'nothing stated';
}

export function describeInputs(inputs: readonly unknown[]): string {
  return inputs.length === 0 ? 'no input' : inputs.map(show).join(', ');
}

function show(value: unknown): string {
  if (value === undefined) return 'undefined';
  if (Array.isArray(value)) return `[${value.map(show).join(', ')}]`;
  if (value && typeof value === 'object') {
    const inner = Object.entries(value).map(([key, item]) => `${key}: ${show(item)}`);
    return inner.length === 0 ? '{}' : `{ ${inner.join(', ')} }`;
  }
  return JSON.stringify(value);
}
