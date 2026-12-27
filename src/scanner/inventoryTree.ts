import { endpointSymbol } from './apiTypes';
import { endpointKey, routeKey, unitKey } from './inventoryEdits';
import { Inventory } from './webScanner';

export interface InventoryTreeNode {
  id: string;
  label: string;
  description?: string;
  tooltip?: string;
  file?: string;
  line?: number;
  /** Set on elements the user can edit or remove (FR-12). */
  editKey?: string;
  children?: InventoryTreeNode[];
}

/** Groups the inventory by page, API endpoint and unit, with counts (FR-13). */
export function buildInventoryTree(inventory: Inventory): InventoryTreeNode[] {
  const routedFiles = new Set(inventory.routes.map((route) => route.file));
  const pages: InventoryTreeNode[] = inventory.routes.map((route) => {
    const fields = inventory.forms
      .filter((form) => form.file === route.file)
      .flatMap((form) => form.fields);
    const navigation = inventory.navigation.filter((item) => item.file === route.file);
    const children: InventoryTreeNode[] = [
      ...fields.map((field, index) => ({
        id: `field:${route.file}:${field.line}:${index}`,
        label: field.name ?? '(unnamed field)',
        description: fieldSummary(field),
        file: field.file,
        line: field.line,
      })),
      ...navigation.map((item, index) => ({
        id: `nav:${route.file}:${item.line}:${index}`,
        label:
          item.kind === 'button'
            ? `Button: ${item.text ?? '(button)'}`
            : `Link: ${item.target ?? item.text ?? '(link)'}`,
        description: item.text,
        file: item.file,
        line: item.line,
      })),
    ];
    return {
      id: `route:${route.kind}:${route.path}:${route.file}`,
      label: route.path,
      description: `${route.kind} · ${fields.length} fields · ${navigation.length} navigation`,
      tooltip: `${route.file}:${route.line}`,
      editKey: routeKey(route),
      file: route.file,
      line: route.line,
      children,
    };
  });

  const sharedNavigation = inventory.navigation.filter((item) => !routedFiles.has(item.file));
  const units: InventoryTreeNode[] = inventory.units.map((unit) => ({
    id: `unit:${unit.symbol}`,
    editKey: unitKey(unit.symbol),
    label: unit.name,
    description: `${unit.kind} · ${unit.signature}`,
    tooltip: unit.callDependencies.length
      ? `calls ${unit.callDependencies.join(', ')}`
      : unit.signature,
    file: unit.file,
    line: unit.line,
  }));

  const nodes: InventoryTreeNode[] = [
    {
      id: 'pages',
      label: `Pages (${pages.length})`,
      description: `${pages.length}`,
      children: pages,
    },
  ];
  if (sharedNavigation.length > 0) {
    nodes.push({
      id: 'navigation',
      label: `Navigation (${sharedNavigation.length})`,
      description: `${sharedNavigation.length}`,
      children: sharedNavigation.map((item, index) => ({
        id: `shared-nav:${item.file}:${item.line}:${index}`,
        label:
          item.kind === 'button'
            ? `Button: ${item.text ?? '(button)'}`
            : `Link: ${item.target ?? '(link)'}`,
        description: item.text,
        file: item.file,
        line: item.line,
      })),
    });
  }
  if (inventory.endpoints.length > 0) {
    nodes.push({
      id: 'endpoints',
      label: `API endpoints (${inventory.endpoints.length})`,
      description: `${inventory.endpoints.length}`,
      children: inventory.endpoints.map((endpoint) => ({
        id: `endpoint:${endpoint.method} ${endpoint.path}:${endpoint.file}`,
        editKey: endpointKey(endpoint),
        label: endpointSymbol(endpoint),
        description: endpoint.unresolved
          ? `unresolved: ${endpoint.unresolved}`
          : [endpoint.source, endpoint.handler?.split('#')[1]].filter(Boolean).join(' · '),
        tooltip: endpoint.services.length
          ? `services ${endpoint.services.join(', ')}`
          : endpointSymbol(endpoint),
        file: endpoint.file || undefined,
        line: endpoint.line,
      })),
    });
  }
  nodes.push({
    id: 'units',
    label: `Units (${units.length})`,
    description: `${units.length}`,
    children: units,
  });
  if (inventory.skipped.length > 0) {
    nodes.push({
      id: 'skipped',
      label: `Skipped (${inventory.skipped.length})`,
      description: `${inventory.skipped.length}`,
      children: inventory.skipped.map((item) => ({
        id: `skipped:${item.file}:${item.line}`,
        label: item.file,
        description: `line ${item.line}: ${item.message}`,
        file: item.file,
        line: item.line,
      })),
    });
  }
  return nodes;
}

export function sourceLocation(
  workspaceRoot: string,
  node: Pick<InventoryTreeNode, 'file' | 'line'>,
): { path: string; line: number } | undefined {
  if (!node.file || !node.line) return undefined;
  const separator = workspaceRoot.includes('\\') ? '\\' : '/';
  return {
    path: `${workspaceRoot}${separator}${node.file.split('/').join(separator)}`,
    line: node.line,
  };
}

function fieldSummary(field: {
  type: string;
  required: boolean;
  label?: string;
  min?: string;
  max?: string;
  minLength?: string;
  maxLength?: string;
  pattern?: string;
}): string {
  const parts = [field.type, field.required ? 'required' : 'optional'];
  if (field.label) parts.push(`label: ${field.label}`);
  else parts.push('no label');
  if (field.min !== undefined) parts.push(`min ${field.min}`);
  if (field.max !== undefined) parts.push(`max ${field.max}`);
  if (field.minLength !== undefined) parts.push(`minLength ${field.minLength}`);
  if (field.maxLength !== undefined) parts.push(`maxLength ${field.maxLength}`);
  if (field.pattern !== undefined) parts.push(`pattern ${field.pattern}`);
  return parts.join(' · ');
}
