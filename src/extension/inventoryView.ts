import * as path from 'node:path';
import * as vscode from 'vscode';
import { buildInventoryTree, InventoryTreeNode } from '../scanner/inventoryTree';
import { Inventory } from '../scanner/webScanner';

/** Activity-bar inventory tree. Selecting a leaf opens the source line. */
export class InventoryTreeProvider implements vscode.TreeDataProvider<InventoryTreeNode> {
  private inventory: Inventory | undefined;
  private readonly change = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.change.event;

  constructor(private readonly workspaceRoot: string | undefined) {}

  setInventory(inventory: Inventory | undefined): void {
    this.inventory = inventory;
    this.change.fire();
  }

  getTreeItem(node: InventoryTreeNode): vscode.TreeItem {
    const hasChildren = (node.children?.length ?? 0) > 0;
    const item = new vscode.TreeItem(
      node.label,
      hasChildren
        ? vscode.TreeItemCollapsibleState.Collapsed
        : vscode.TreeItemCollapsibleState.None,
    );
    item.id = node.id;
    if (node.editKey) item.contextValue = 'neurocodeElement';
    item.description = node.description;
    item.tooltip = node.tooltip ?? node.label;
    if (node.file && node.line && this.workspaceRoot) {
      const uri = vscode.Uri.file(path.join(this.workspaceRoot, ...node.file.split('/')));
      const position = new vscode.Position(Math.max(0, node.line - 1), 0);
      item.command = {
        command: 'vscode.open',
        title: 'Open source',
        arguments: [uri, { selection: new vscode.Range(position, position) }],
      };
    }
    return item;
  }

  getChildren(element?: InventoryTreeNode): InventoryTreeNode[] {
    if (!this.inventory) {
      return element ? [] : [{ id: 'empty', label: 'No scan yet. Run NeuroCode: Scan Project.' }];
    }
    if (!element) return buildInventoryTree(this.inventory);
    return element.children ?? [];
  }
}
