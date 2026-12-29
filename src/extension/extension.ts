import * as vscode from 'vscode';
import { DashboardPanel } from '../panel/dashboardPanel';
import { DashboardState } from '../shared/dashboard';
import { InventoryTreeNode } from '../scanner/inventoryTree';
import {
  confirmCurrentArchitecture,
  recordProjectDetails,
  reviewArchitecture,
} from './architectureFlow';
import {
  addRequirement,
  answerClarifications,
  attachRequirements,
  PreviewPage,
  previewPayload,
} from './generationFlow';
import { addInventoryElement, editInventoryElement, removeInventoryElement } from './inventoryFlow';
import { InventoryTreeProvider } from './inventoryView';
import { NeuroCodeSession } from './session';

export interface NeuroCodeApi {
  saveProviderKey(key: string): Promise<{ ok: boolean; message: string }>;
  readProviderKey(): Promise<string | undefined>;
  deleteProviderKey(): Promise<void>;
  getStatusText(): string;
  getStatusHistory(): string[];
  getDashboardState(): Promise<DashboardState>;
  testConnection(): Promise<{ ok: boolean; message: string }>;
}

let session: NeuroCodeSession | undefined;

export async function activate(context: vscode.ExtensionContext): Promise<NeuroCodeApi> {
  const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
  const statusItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
  statusItem.name = 'NeuroCode';
  statusItem.show();

  const tree = new InventoryTreeProvider(workspaceRoot);
  const dashboard = new DashboardPanel(context);
  session = new NeuroCodeSession(context, workspaceRoot, statusItem, {
    refreshTree: (inventory) => tree.setInventory(inventory),
    postState: (state) => dashboard.post(state),
    dashboardVisible: () => dashboard.isVisible(),
  });

  context.subscriptions.push(statusItem, new PreviewPage());
  context.subscriptions.push(vscode.window.registerTreeDataProvider('neurocodeInventory', tree));

  const register = (id: string, run: () => Promise<void> | void) => {
    context.subscriptions.push(vscode.commands.registerCommand(id, run));
  };
  register('neurocode.scanProject', () => session!.scan());
  register('neurocode.generateTestCases', () => session!.generate());
  register('neurocode.runApprovedTests', () => session!.runApproved());
  register('neurocode.rerunFailedTests', () => session!.rerunFailed());
  register('neurocode.openDashboard', async () => {
    dashboard.open(await session!.getDashboardStateWithKey());
  });
  register('neurocode.exportReport', () => session!.exportReport());
  register('neurocode.configureLlmProvider', () => session!.configureProvider());
  register('neurocode.removeLlmApiKey', () => session!.removeKey());
  register('neurocode.testLlmConnection', () => session!.testConnectionCommand());
  register('neurocode.reviewArchitecture', () => reviewArchitecture(session!));
  register('neurocode.confirmArchitecture', () => confirmCurrentArchitecture(session!));
  register('neurocode.recordProjectDetails', () => recordProjectDetails(session!));
  register('neurocode.addRequirement', () => addRequirement(session!));
  register('neurocode.attachRequirements', () => attachRequirements(session!));
  register('neurocode.answerClarifications', () => answerClarifications(session!));
  register('neurocode.previewPayload', () => previewPayload(session!));
  register('neurocode.addInventoryElement', () => addInventoryElement(session!));
  context.subscriptions.push(
    vscode.commands.registerCommand('neurocode.editInventoryElement', (node?: InventoryTreeNode) =>
      editInventoryElement(session!, node),
    ),
    vscode.commands.registerCommand(
      'neurocode.removeInventoryElement',
      (node?: InventoryTreeNode) => removeInventoryElement(session!, node),
    ),
  );

  dashboard.onMessage((raw) => {
    void session?.handleRawMessage(raw);
  });

  if (workspaceRoot) {
    const watcher = vscode.workspace.createFileSystemWatcher(
      new vscode.RelativePattern(workspaceRoot, '**/*.{ts,tsx,js,jsx,json,yaml,yml}'),
    );
    const queue = (uri: vscode.Uri) => session?.queueRescan(uri.fsPath);
    context.subscriptions.push(
      watcher.onDidChange(queue),
      watcher.onDidCreate(queue),
      watcher.onDidDelete(queue),
      watcher,
    );
  }

  await session.pushState();

  return {
    saveProviderKey: (key) => session!.saveKey(key),
    readProviderKey: () => session!.readKey(),
    deleteProviderKey: () => session!.deleteKey(),
    getStatusText: () => session!.statusText(),
    getStatusHistory: () => session!.statusHistory.slice(),
    getDashboardState: () => session!.getDashboardStateWithKey(),
    testConnection: () => session!.testConnection(),
  };
}

export function deactivate(): void {
  session = undefined;
}
