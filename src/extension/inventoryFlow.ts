import * as vscode from 'vscode';
import {
  endpointKey,
  InventoryEdits,
  manualEndpoint,
  manualRoute,
  manualUnit,
  readEdits,
  routeKey,
  unitKey,
  writeEdits,
} from '../scanner/inventoryEdits';
import { HTTP_METHODS } from '../scanner/apiTypes';
import { InventoryTreeNode } from '../scanner/inventoryTree';
import { FlowHost } from './host';

const ask = (title: string, value = '') =>
  vscode.window.showInputBox({ title, value, ignoreFocusOut: true });

/** Returns false when the user cancels. `key` identifies the element being replaced. */
async function addElement(edits: InventoryEdits, kind: string): Promise<boolean> {
  if (kind === 'endpoint') {
    const method = await vscode.window.showQuickPick([...HTTP_METHODS], { title: 'HTTP method' });
    const route = method ? await ask('Path, for example /orders/:id') : undefined;
    if (!method || !route) return false;
    edits.addedEndpoints.push(manualEndpoint(method, route));
  } else if (kind === 'unit') {
    const symbol = await ask('Unit as file#name, for example src/lib/math.ts#add');
    if (!symbol || !/^\S+#\S+$/.test(symbol)) return false;
    edits.addedUnits.push(manualUnit(symbol));
  } else {
    const route = await ask('Route path, for example /settings');
    const file = route ? await ask('Source file, relative to the folder') : undefined;
    if (!route || !file) return false;
    edits.addedRoutes.push(manualRoute(route, file));
  }
  return true;
}

export async function addInventoryElement(host: FlowHost): Promise<void> {
  if (!host.workspaceRoot) return;
  const kind = await vscode.window.showQuickPick(['endpoint', 'unit', 'route'], {
    title: 'Add to inventory',
  });
  if (!kind) return;
  const edits = readEdits(host.workspaceRoot);
  if (!(await addElement(edits, kind))) return;
  restore(edits);
  writeEdits(host.workspaceRoot, edits);
  await host.rescan();
}

export async function removeInventoryElement(
  host: FlowHost,
  node: InventoryTreeNode | undefined,
): Promise<void> {
  if (!host.workspaceRoot || !node?.editKey) return;
  writeEdits(host.workspaceRoot, withoutKey(readEdits(host.workspaceRoot), node.editKey));
  await host.rescan();
}

/** An edit is a removal of the old element plus an addition of the corrected one. */
export async function editInventoryElement(
  host: FlowHost,
  node: InventoryTreeNode | undefined,
): Promise<void> {
  if (!host.workspaceRoot || !node?.editKey) return;
  const edits = withoutKey(readEdits(host.workspaceRoot), node.editKey);
  if (!(await addElement(edits, node.editKey.split(':')[0]))) return;
  restore(edits);
  writeEdits(host.workspaceRoot, edits);
  await host.rescan();
}

function restore(edits: InventoryEdits): void {
  const added = new Set([
    ...edits.addedRoutes.map(routeKey),
    ...edits.addedUnits.map((u) => unitKey(u.symbol)),
    ...edits.addedEndpoints.map(endpointKey),
  ]);
  edits.removed = edits.removed.filter((key) => !added.has(key));
}

function withoutKey(edits: InventoryEdits, key: string): InventoryEdits {
  return {
    addedRoutes: edits.addedRoutes.filter((r) => routeKey(r) !== key),
    addedUnits: edits.addedUnits.filter((u) => unitKey(u.symbol) !== key),
    addedEndpoints: edits.addedEndpoints.filter((e) => endpointKey(e) !== key),
    removed: [...new Set([...edits.removed, key])],
  };
}
