import { elementContext } from '../adapters/context';
import { ElementContext } from '../adapters/types';
import {
  isArchitectureConfirmed,
  loadArchitecture,
  reportArchitecture,
  ArchitectureReport,
} from '../architecture/architectureFile';
import { LlmProvider } from '../llm/types';
import { pendingQuestions, readRequirements } from '../requirements/requirements';
import { endpointSymbol } from '../scanner/apiTypes';
import { readIgnore } from '../security/ignoreFile';
import { redactSecrets } from '../security/redactSecrets';
import { Inventory } from '../scanner/webScanner';
import {
  buildBatches,
  generateCases,
  GenerationResult,
  IntegrationTarget,
  SYSTEM,
  UnitCategory,
} from './generate';
import { mergePlan, readPlan, savePlan, TestCase } from './plans';

export function selectableSymbols(inventory: Inventory): string[] {
  return [...inventory.units.map((u) => u.symbol), ...inventory.endpoints.map(endpointSymbol)];
}

/** Elements that may be sent to a model: everything except files in .neurocodeignore (FR-48). */
export function sendableSymbols(workspaceRoot: string, inventory: Inventory): string[] {
  const ignored = readIgnore(workspaceRoot);
  return [
    ...inventory.units.filter((u) => !ignored(u.file)).map((u) => u.symbol),
    ...inventory.endpoints.filter((e) => !ignored(e.file)).map(endpointSymbol),
  ];
}

/** Why generation may not start yet (FR-53, FR-58). */
export function generationBlocker(workspaceRoot: string): 'architecture' | 'questions' | undefined {
  if (!isArchitectureConfirmed(workspaceRoot)) return 'architecture';
  if (pendingQuestions(readRequirements(workspaceRoot)).length > 0) return 'questions';
  return undefined;
}

export function architectureReport(
  workspaceRoot: string,
  inventory: Inventory,
  cases: readonly TestCase[] = readPlan(workspaceRoot),
): ArchitectureReport | undefined {
  const file = loadArchitecture(workspaceRoot).file;
  if (!file) return undefined;
  const approved = cases.filter((c) => c.status === 'approved');
  return reportArchitecture(file, inventory, {
    units: new Set(approved.filter((c) => c.category !== 'integration').map((c) => c.target)),
    integrations: new Set(approved.flatMap((c) => (c.integration ? [c.integration] : []))),
  });
}

export interface GenerationOptions {
  workspaceRoot: string;
  inventory: Inventory;
  symbols: readonly string[];
  categories: UnitCategory[];
  /** Send names, types and structure only (FR-49). */
  privacyMode?: boolean;
}

/** Collects everything a request is built from. Ignored files never get past this point. */
function gather(options: GenerationOptions) {
  const { workspaceRoot, inventory } = options;
  const file = loadArchitecture(workspaceRoot).file!;
  const symbolOf = new Map(file.units.map((u) => [u.id, u.symbol]));
  const known = new Set(selectableSymbols(inventory));
  const sendable = new Set(sendableSymbols(workspaceRoot, inventory));
  const symbols = options.symbols.filter((symbol) => sendable.has(symbol));
  const selected = new Set(symbols);
  const integrations: IntegrationTarget[] = file.integrations
    .map((i) => ({ ...i, modules: i.modules.map((m) => symbolOf.get(m) ?? m) }))
    .filter((i) => i.modules.some((m) => selected.has(m)))
    .filter((i) => !i.modules.some((m) => known.has(m) && !sendable.has(m)));
  const context = (symbol: string) =>
    elementContext(workspaceRoot, inventory, symbol, { withoutSource: options.privacyMode });
  const present = (value: ElementContext | undefined): value is ElementContext => Boolean(value);
  return {
    elements: symbols.map(context).filter(present),
    moduleContexts: [...new Set(integrations.flatMap((i) => i.modules))]
      .filter((symbol) => !selected.has(symbol) && sendable.has(symbol))
      .map(context)
      .filter(present),
    categories: options.categories,
    integrations,
    requirements: readRequirements(workspaceRoot),
  };
}

/** The exact text that would be sent, with secrets already removed (FR-48). */
export function previewRequests(options: GenerationOptions): string[] {
  return buildBatches(gather(options)).map((batch) =>
    redactSecrets(`${SYSTEM}\n\n${batch.prompt}`),
  );
}

export async function runGeneration(
  options: GenerationOptions & {
    provider: LlmProvider;
    concurrency?: number;
    signal?: AbortSignal;
    onProgress?: (done: number, total: number) => void;
  },
): Promise<GenerationResult> {
  const { workspaceRoot, inventory } = options;
  const blocker = generationBlocker(workspaceRoot);
  if (blocker === 'architecture') throw new Error('Confirm the architecture file first.');
  if (blocker === 'questions') throw new Error('Answer the clarification questions first.');

  const result = await generateCases({
    ...gather(options),
    provider: options.provider,
    knownSymbols: selectableSymbols(inventory),
    concurrency: options.concurrency,
    signal: options.signal,
    onProgress: options.onProgress,
  });
  if (result.cases.length > 0) {
    savePlan(workspaceRoot, mergePlan(readPlan(workspaceRoot), result.cases));
  }
  return result;
}
