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
import { Inventory } from '../scanner/webScanner';
import { generateCases, GenerationResult, IntegrationTarget, UnitCategory } from './generate';
import { mergePlan, readPlan, savePlan, TestCase } from './plans';

export function selectableSymbols(inventory: Inventory): string[] {
  return [...inventory.units.map((u) => u.symbol), ...inventory.endpoints.map(endpointSymbol)];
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

export async function runGeneration(options: {
  workspaceRoot: string;
  inventory: Inventory;
  provider: LlmProvider;
  symbols: readonly string[];
  categories: UnitCategory[];
  onProgress?: (done: number, total: number) => void;
}): Promise<GenerationResult> {
  const { workspaceRoot, inventory } = options;
  const blocker = generationBlocker(workspaceRoot);
  if (blocker === 'architecture') throw new Error('Confirm the architecture file first.');
  if (blocker === 'questions') throw new Error('Answer the clarification questions first.');

  const file = loadArchitecture(workspaceRoot).file!;
  const symbolOf = new Map(file.units.map((u) => [u.id, u.symbol]));
  const selected = new Set(options.symbols);
  const integrations: IntegrationTarget[] = file.integrations
    .map((i) => ({ ...i, modules: i.modules.map((m) => symbolOf.get(m) ?? m) }))
    .filter((i) => i.modules.some((m) => selected.has(m)));
  const context = (symbol: string) => elementContext(workspaceRoot, inventory, symbol);
  const present = (value: ElementContext | undefined): value is ElementContext => Boolean(value);

  const result = await generateCases({
    provider: options.provider,
    elements: options.symbols.map(context).filter(present),
    moduleContexts: [...new Set(integrations.flatMap((i) => i.modules))]
      .filter((symbol) => !selected.has(symbol))
      .map(context)
      .filter(present),
    categories: options.categories,
    integrations,
    requirements: readRequirements(workspaceRoot),
    knownSymbols: selectableSymbols(inventory),
    onProgress: options.onProgress,
  });
  if (result.cases.length > 0) {
    savePlan(workspaceRoot, mergePlan(readPlan(workspaceRoot), result.cases));
  }
  return result;
}
