import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import { endpointSymbol } from '../scanner/apiTypes';
import { ExtractedUnit } from '../scanner/extractUnits';
import { Inventory } from '../scanner/webScanner';
import {
  ArchitectureFeature,
  ArchitectureFile,
  ArchitectureIntegration,
  ArchitectureUnit,
  crossCheckArchitecture,
  validateArchitectureFile,
} from '../schema/validate';
import { readJson, storePath, writeJson } from '../storage/jsonStore';

export interface ProjectDetails {
  projectName: string;
  features: string[];
  modules: string[];
  constraints: string[];
  confirmation?: { hash: string; confirmedAt: string };
}

export interface ArchitectureReport {
  unverifiedUnits: string[];
  unverifiedIntegrations: string[];
  notInArchitectureFile: string[];
  duplicateUnitIds: string[];
  uncoveredUnits: string[];
  uncoveredIntegrations: string[];
}

export interface LoadedArchitecture {
  file?: ArchitectureFile;
  errors: string[];
}

export const architecturePath = (root: string) => storePath(root, 'architecture.json');
export const outlinePath = (root: string) => storePath(root, 'architecture.md');
export const projectPath = (root: string) => storePath(root, 'project.json');

export function loadArchitecture(workspaceRoot: string): LoadedArchitecture {
  let value: unknown;
  try {
    value = readJson(architecturePath(workspaceRoot));
  } catch (err) {
    return { errors: [`architecture.json is not valid JSON. ${(err as Error).message}`] };
  }
  if (value === undefined) return { errors: [] };
  const check = validateArchitectureFile(value);
  if (!check.valid) return { errors: check.errors.map((e) => `${e.path} ${e.message}`) };
  return { file: value as ArchitectureFile, errors: [] };
}

export function saveArchitecture(workspaceRoot: string, file: ArchitectureFile): void {
  writeJson(architecturePath(workspaceRoot), file);
}

/**
 * Markdown outline (FR-57): headings are features, `file#name` bullets are units,
 * `a#x -> b#y (mocks: fs)` bullets are integrations, other bullets are requirements.
 */
export function parseOutline(markdown: string): ArchitectureFile {
  const file: ArchitectureFile = { features: [], units: [], integrations: [] };
  let feature: ArchitectureFeature | undefined;
  for (const line of markdown.split('\n')) {
    const heading = /^#{1,6}\s+(.+)$/.exec(line.trim());
    if (heading) {
      feature = { id: `F-${pad(file.features.length + 1)}`, name: heading[1], requirements: [] };
      file.features.push(feature);
      continue;
    }
    const bullet = /^\s*[-*+]\s+(.+)$/.exec(line)?.[1]?.replace(/`/g, '').trim();
    if (!bullet || !feature) continue;
    if (bullet.includes('->')) {
      const mocks = /\(mocks?:\s*([^)]*)\)/i.exec(bullet)?.[1] ?? '';
      file.integrations.push({
        id: `I-${pad(file.integrations.length + 1)}`,
        modules: bullet
          .replace(/\(mocks?:[^)]*\)/i, '')
          .split('->')
          .map((s) => s.trim()),
        mocks: mocks
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        feature: feature.id,
      });
    } else if (/^\S+#\S+$/.test(bullet)) {
      const name = bullet.split('#')[1];
      file.units.push({
        id: `U-${pad(file.units.length + 1)}`,
        symbol: bullet,
        kind: /^use[A-Z]/.test(name) ? 'hook' : /validat/i.test(name) ? 'validator' : 'function',
        inputs: [],
        outputs: [],
        feature: feature.id,
      });
    } else {
      feature.requirements.push(bullet);
    }
  }
  return file;
}

/** Structure map from the scan (FR-58). With a feature list, units are derived into it. */
export function generateArchitecture(
  inventory: Inventory,
  given: readonly ArchitectureFeature[] = [],
): ArchitectureFile {
  const features: ArchitectureFeature[] = [...given];
  const featureFor = (unit: ExtractedUnit): string => {
    const match = given.find((feature) =>
      words(feature.name).some((word) => words(`${unit.file} ${unit.name}`).includes(word)),
    );
    if (match) return match.id;
    const name = given.length > 0 ? 'Unassigned' : featureName(unit.file);
    let feature = features.find((item) => item.name === name);
    if (!feature) {
      feature = { id: `F-${pad(features.length + 1)}`, name, requirements: [] };
      features.push(feature);
    }
    return feature.id;
  };

  const units: ArchitectureUnit[] = inventory.units.map((unit, index) => ({
    id: `U-${pad(index + 1)}`,
    symbol: unit.symbol,
    kind: unit.kind === 'utility' ? 'function' : unit.kind,
    inputs: unit.parameters.map((p) => p.type),
    outputs: [unit.returnType],
    feature: featureFor(unit),
  }));

  const idOf = new Map(units.map((unit) => [unit.symbol, unit.id]));
  const byName = new Map<string, string[]>();
  for (const unit of inventory.units) {
    byName.set(unit.name, [...(byName.get(unit.name) ?? []), unit.symbol]);
  }
  const resolve = (caller: ExtractedUnit, name: string) => {
    const candidates = byName.get(name) ?? [];
    const sameFile = candidates.find((symbol) => symbol.startsWith(`${caller.file}#`));
    return sameFile ?? (candidates.length === 1 ? candidates[0] : undefined);
  };

  const chains: string[][] = [];
  const inChain = new Set<string>();
  for (const endpoint of inventory.endpoints) {
    if (!endpoint.handler || endpoint.services.length === 0) continue;
    const chain = [endpoint.handler, ...endpoint.services].filter((s) => idOf.has(s));
    if (chain.length < 2) continue;
    chains.push(chain);
    inChain.add(endpoint.handler);
  }
  for (const unit of inventory.units) {
    if (inChain.has(unit.symbol)) continue;
    const callees = unit.callDependencies
      .map((name) => resolve(unit, name))
      .filter((symbol): symbol is string => Boolean(symbol));
    if (callees.length > 0) chains.push([unit.symbol, ...callees]);
  }
  const integrations: ArchitectureIntegration[] = chains.map((chain, index) => ({
    id: `I-${pad(index + 1)}`,
    modules: chain.map((symbol) => idOf.get(symbol)!),
    mocks: [],
    feature: units.find((unit) => unit.symbol === chain[0])!.feature,
  }));

  return { features, units, integrations };
}

export function readProjectDetails(workspaceRoot: string): ProjectDetails | undefined {
  try {
    return readJson<ProjectDetails>(projectPath(workspaceRoot));
  } catch {
    return undefined;
  }
}

export function saveProjectDetails(workspaceRoot: string, details: ProjectDetails): void {
  writeJson(projectPath(workspaceRoot), details);
}

function architectureHash(workspaceRoot: string): string | undefined {
  const file = architecturePath(workspaceRoot);
  if (!fs.existsSync(file)) return undefined;
  return createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

/** Confirmation covers one exact file content. Any later edit needs a new confirmation. */
export function confirmArchitecture(workspaceRoot: string, defaultName: string): void {
  const loaded = loadArchitecture(workspaceRoot);
  if (!loaded.file) {
    throw new Error(loaded.errors.join('; ') || 'There is no architecture file to confirm.');
  }
  const existing = readProjectDetails(workspaceRoot);
  saveProjectDetails(workspaceRoot, {
    projectName: existing?.projectName ?? defaultName,
    features: loaded.file.features.map((f) => f.name),
    modules: existing?.modules?.length
      ? existing.modules
      : [...new Set(loaded.file.units.map((u) => u.symbol.split('#')[0]))],
    constraints: existing?.constraints ?? [],
    confirmation: {
      hash: architectureHash(workspaceRoot)!,
      confirmedAt: new Date().toISOString(),
    },
  });
}

export function isArchitectureConfirmed(workspaceRoot: string): boolean {
  const hash = architectureHash(workspaceRoot);
  return Boolean(hash) && readProjectDetails(workspaceRoot)?.confirmation?.hash === hash;
}

/** Cross-check plus coverage (FR-57, FR-59). `covered` lists targets and integration ids. */
export function reportArchitecture(
  file: ArchitectureFile,
  inventory: Inventory,
  covered: { units: ReadonlySet<string>; integrations: ReadonlySet<string> },
): ArchitectureReport {
  const symbols = [
    ...inventory.units.map((u) => u.symbol),
    ...inventory.endpoints.map(endpointSymbol),
  ];
  const check = crossCheckArchitecture(file, symbols);
  const unitSymbols = new Set(inventory.units.map((u) => u.symbol));
  return {
    ...check,
    notInArchitectureFile: check.notInArchitectureFile.filter((s) => unitSymbols.has(s)),
    uncoveredUnits: file.units.filter((u) => !covered.units.has(u.symbol)).map((u) => u.id),
    uncoveredIntegrations: file.integrations
      .filter((i) => !covered.integrations.has(i.id))
      .map((i) => i.id),
  };
}

function featureName(file: string): string {
  // Route groups "(shop)" and placeholders "[id]" are folder syntax, not feature names.
  const parts = file.split('/').filter((part) => !/^[([@].*[)\]]?$/.test(part));
  const base = (parts[parts.length - 1] ?? file).replace(/\.[^.]+$/, '');
  const generic = /^(index|page|layout|route|handler|service|app|main)$/i.test(base);
  const folder = parts[parts.length - 2];
  const topLevel = !folder || /^(src|app|pages|lib|components)$/i.test(folder);
  const name = /^(layout|app|main)$/i.test(base)
    ? 'app shell'
    : generic
      ? topLevel
        ? 'home'
        : folder
      : topLevel
        ? base
        : folder;
  const readable = name.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[-_]+/g, ' ');
  return readable.charAt(0).toUpperCase() + readable.slice(1).toLowerCase();
}

function words(text: string): string[] {
  return text
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 3);
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}
