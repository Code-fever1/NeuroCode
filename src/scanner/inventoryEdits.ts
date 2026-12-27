import * as fs from 'node:fs';
import * as path from 'node:path';
import { ApiEndpoint, endpointSymbol } from './apiTypes';
import { classifyUnit, ExtractedUnit } from './extractUnits';
import { Inventory, WebRoute } from './webScanner';

/** Manual changes (FR-12). They are stored apart from the scan so a rescan keeps them. */
export interface InventoryEdits {
  addedRoutes: WebRoute[];
  addedUnits: ExtractedUnit[];
  addedEndpoints: ApiEndpoint[];
  removed: string[];
}

export const routeKey = (route: Pick<WebRoute, 'path' | 'file'>) =>
  `route:${route.path}:${route.file}`;
export const unitKey = (symbol: string) => `unit:${symbol}`;
export const endpointKey = (endpoint: Pick<ApiEndpoint, 'method' | 'path'>) =>
  `endpoint:${endpointSymbol(endpoint)}`;

export function emptyEdits(): InventoryEdits {
  return { addedRoutes: [], addedUnits: [], addedEndpoints: [], removed: [] };
}

export function readEdits(workspaceRoot: string): InventoryEdits {
  const file = editsPath(workspaceRoot);
  if (!fs.existsSync(file)) return emptyEdits();
  try {
    return { ...emptyEdits(), ...(JSON.parse(fs.readFileSync(file, 'utf8')) as object) };
  } catch {
    return emptyEdits();
  }
}

export function writeEdits(workspaceRoot: string, edits: InventoryEdits): void {
  const file = editsPath(workspaceRoot);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(edits, null, 2)}\n`);
}

export function applyEdits(inventory: Inventory, edits: InventoryEdits): Inventory {
  const removed = new Set(edits.removed);
  const merge = <T>(scanned: T[], added: T[], key: (item: T) => string): T[] => {
    const all = new Map(scanned.map((item) => [key(item), item]));
    for (const item of added) all.set(key(item), item);
    return [...all.values()].filter((item) => !removed.has(key(item)));
  };
  return {
    ...inventory,
    routes: merge(inventory.routes, edits.addedRoutes, routeKey),
    units: merge(inventory.units, edits.addedUnits, (item) => unitKey(item.symbol)),
    endpoints: merge(inventory.endpoints, edits.addedEndpoints, endpointKey),
  };
}

export function manualEndpoint(method: string, route: string): ApiEndpoint {
  return {
    source: 'manual',
    method: method.toUpperCase(),
    path: route.startsWith('/') ? route : `/${route}`,
    file: '',
    line: 1,
    parameters: [],
    responses: {},
    security: [],
    services: [],
  };
}

export function manualUnit(symbol: string): ExtractedUnit {
  const [file, name] = symbol.split('#');
  return {
    symbol,
    name,
    kind: classifyUnit(name, file),
    file,
    line: 1,
    signature: `${name}(…)`,
    parameters: [],
    returnType: 'unknown',
    callDependencies: [],
  };
}

export function manualRoute(route: string, file: string): WebRoute {
  return {
    kind: 'react-router',
    path: route.startsWith('/') ? route : `/${route}`,
    file,
    line: 1,
    dynamic: /[:[]/.test(route),
  };
}

function editsPath(workspaceRoot: string): string {
  return path.join(workspaceRoot, '.neurocode', 'inventory-edits.json');
}
