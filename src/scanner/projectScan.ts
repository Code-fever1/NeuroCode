import * as path from 'node:path';
import { apiAdapter } from '../adapters/apiAdapter';
import { AdapterRegistry } from '../adapters/registry';
import { webAdapter } from '../adapters/webAdapter';
import { WorkspaceDetection } from './detectProjectType';
import { mergeInventory } from './inventory';
import { applyEdits, readEdits } from './inventoryEdits';
import { emptyInventory, Inventory } from './webScanner';

export function defaultRegistry(): AdapterRegistry {
  return new AdapterRegistry().register(webAdapter).register(apiAdapter);
}

/** Scans every detected project with the adapters that support it, then applies manual edits. */
export function scanWorkspace(
  workspaceRoot: string,
  detection: WorkspaceDetection,
  registry: AdapterRegistry = defaultRegistry(),
): Inventory {
  let inventory = emptyInventory();
  for (const project of detection.projects) {
    const projectRoot =
      project.root === '.' ? workspaceRoot : path.join(workspaceRoot, project.root);
    for (const adapter of registry.adaptersFor(project.types)) {
      const scanned = adapter.scan({ workspaceRoot, projectRoot, types: project.types });
      inventory = mergeInventory(inventory, scanned);
    }
  }
  return applyEdits(inventory, readEdits(workspaceRoot));
}
