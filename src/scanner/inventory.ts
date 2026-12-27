import * as fs from 'node:fs';
import * as path from 'node:path';
import { ApiEndpoint, endpointSymbol } from './apiTypes';
import { toPosix } from './paths';
import { ExtractedUnit } from './extractUnits';
import { emptyInventory, Inventory, scanSourceFiles, SkippedFile, WebRoute } from './webScanner';

export interface InventoryDocument extends Inventory {
  scannedAt: string;
}

/** Writes `.neurocode/inventory.json` via a temporary file and rename. */
export function writeInventory(workspaceRoot: string, inventory: Inventory): string {
  const dir = path.join(workspaceRoot, '.neurocode');
  fs.mkdirSync(dir, { recursive: true });
  const target = path.join(dir, 'inventory.json');
  const temporary = path.join(dir, 'inventory.json.tmp');
  const document: InventoryDocument = { ...inventory, scannedAt: new Date().toISOString() };
  fs.writeFileSync(temporary, `${JSON.stringify(document, null, 2)}\n`);
  try {
    // rename replaces the old file in one step, so a crash never leaves no inventory.
    fs.renameSync(temporary, target);
  } catch {
    fs.copyFileSync(temporary, target);
    fs.rmSync(temporary, { force: true });
  }
  return target;
}

export function readInventory(workspaceRoot: string): InventoryDocument | undefined {
  const target = path.join(workspaceRoot, '.neurocode', 'inventory.json');
  if (!fs.existsSync(target)) return undefined;
  const parsed: unknown = JSON.parse(fs.readFileSync(target, 'utf8'));
  if (!parsed || typeof parsed !== 'object') return undefined;
  // Inventories written before the API scanner have no endpoints array.
  return { endpoints: [], ...(parsed as object) } as unknown as InventoryDocument;
}

/** Replaces inventory entries that came from one file. A missing file drops those entries. */
export function rescanFile(
  inventory: Inventory,
  workspaceRoot: string,
  relativeFile: string,
  projectRoot: string = workspaceRoot,
): Inventory {
  const file = toPosix(relativeFile);
  const kept = stripFile(inventory, file);
  const full = path.join(workspaceRoot, file);
  if (!fs.existsSync(full)) return kept;
  const partial = scanSourceFiles(workspaceRoot, [full], projectRoot);
  return mergeInventory(kept, partial);
}

export function mergeInventory(left: Inventory, right: Inventory): Inventory {
  return {
    version: 1,
    routes: dedupeRoutes([...left.routes, ...right.routes]),
    forms: [...left.forms, ...right.forms],
    navigation: [...left.navigation, ...right.navigation],
    units: dedupeUnits([...left.units, ...right.units]),
    skipped: dedupeSkipped([...left.skipped, ...right.skipped]),
    endpoints: dedupeEndpoints([...left.endpoints, ...right.endpoints]),
  };
}

function stripFile(inventory: Inventory, file: string): Inventory {
  return {
    version: 1,
    routes: inventory.routes.filter((route) => route.file !== file),
    forms: inventory.forms.filter((form) => form.file !== file),
    navigation: inventory.navigation.filter((item) => item.file !== file),
    units: inventory.units.filter((unit) => unit.file !== file),
    skipped: inventory.skipped.filter((item) => item.file !== file),
    endpoints: inventory.endpoints.filter((item) => item.file !== file),
  };
}

function dedupeRoutes(routes: WebRoute[]): WebRoute[] {
  const seen = new Set<string>();
  const result: WebRoute[] = [];
  for (const route of routes) {
    const key = `${route.kind}|${route.path}|${route.file}|${route.line}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(route);
  }
  return result.sort(
    (left, right) => left.path.localeCompare(right.path) || left.file.localeCompare(right.file),
  );
}

function dedupeUnits(units: ExtractedUnit[]): ExtractedUnit[] {
  const seen = new Set<string>();
  const result: ExtractedUnit[] = [];
  for (const unit of units) {
    if (seen.has(unit.symbol)) continue;
    seen.add(unit.symbol);
    result.push(unit);
  }
  return result.sort((left, right) => left.symbol.localeCompare(right.symbol));
}

function dedupeEndpoints(endpoints: ApiEndpoint[]): ApiEndpoint[] {
  const seen = new Map(endpoints.map((item) => [`${endpointSymbol(item)}|${item.file}`, item]));
  return [...seen.values()].sort((a, b) => endpointSymbol(a).localeCompare(endpointSymbol(b)));
}

function dedupeSkipped(items: SkippedFile[]): SkippedFile[] {
  const seen = new Set<string>();
  const result: SkippedFile[] = [];
  for (const item of items) {
    const key = `${item.file}:${item.line}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(item);
  }
  return result;
}

export function inventoryCounts(inventory: Inventory): {
  routes: number;
  forms: number;
  fields: number;
  navigation: number;
  units: number;
  skipped: number;
  endpoints: number;
} {
  return {
    routes: inventory.routes.length,
    forms: inventory.forms.length,
    fields: inventory.forms.reduce((total, form) => total + form.fields.length, 0),
    navigation: inventory.navigation.length,
    units: inventory.units.length,
    skipped: inventory.skipped.length,
    endpoints: inventory.endpoints.length,
  };
}

export function blankInventory(): Inventory {
  return emptyInventory();
}
