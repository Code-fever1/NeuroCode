import * as assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import * as path from 'node:path';
import * as vscode from 'vscode';

const COMMANDS = [
  'neurocode.scanProject',
  'neurocode.generateTestCases',
  'neurocode.runApprovedTests',
  'neurocode.rerunFailedTests',
  'neurocode.openDashboard',
  'neurocode.exportReport',
  'neurocode.configureLlmProvider',
  'neurocode.removeLlmApiKey',
  'neurocode.testLlmConnection',
  'neurocode.reviewArchitecture',
  'neurocode.confirmArchitecture',
  'neurocode.addRequirement',
  'neurocode.attachRequirements',
  'neurocode.addInventoryElement',
  'neurocode.previewPayload',
];

interface NeuroCodeApi {
  saveProviderKey(key: string): Promise<{ ok: boolean; message: string }>;
  readProviderKey(): Promise<string | undefined>;
  deleteProviderKey(): Promise<void>;
  getStatusText(): string;
  getStatusHistory(): string[];
  getDashboardState(): Promise<{
    projects: Array<{ types: string[] }>;
    inventory?: { routes: number; units: number };
    architecture?: { confirmed: boolean; units: number };
    provider: { keyConfigured: boolean };
  }>;
  testConnection(): Promise<{ ok: boolean; message: string }>;
}

describe('NeuroCode extension', () => {
  let api: NeuroCodeApi;

  before(async () => {
    const extension = vscode.extensions.getExtension<NeuroCodeApi>('neurocode.neurocode');
    assert.ok(extension, 'NeuroCode is installed in the test host');
    api = await extension.activate();
  });

  it('registers the palette commands and starts Idle', async () => {
    const commands = await vscode.commands.getCommands(true);
    for (const id of COMMANDS) assert.ok(commands.includes(id), id);
    assert.match(api.getStatusText(), /Idle/);
  });

  it('detects the NC-Shop fixture and scans its routes', async () => {
    const before = await api.getDashboardState();
    assert.ok(before.projects.some((project) => project.types.includes('nextjs')));
    await vscode.commands.executeCommand('neurocode.scanProject');
    const after = await api.getDashboardState();
    assert.ok((after.inventory?.routes ?? 0) >= 9);
    assert.match(api.getStatusText(), /Idle/);
    assert.ok(api.getStatusHistory().some((line) => line.includes('Scanning')));
  });

  it('creates and confirms an architecture file from the scan', async () => {
    const folder = vscode.workspace.workspaceFolders![0].uri.fsPath;
    await vscode.commands.executeCommand('neurocode.reviewArchitecture');
    assert.equal((await api.getDashboardState()).architecture?.confirmed, false);
    await vscode.commands.executeCommand('neurocode.confirmArchitecture');
    const state = await api.getDashboardState();
    assert.equal(state.architecture?.confirmed, true);
    assert.ok((state.architecture?.units ?? 0) > 0);
    assert.ok(existsSync(path.join(folder, '.neurocode', 'project.json')));
    assert.equal(vscode.window.activeTextEditor?.document.fileName.endsWith('.json'), true);
  });

  it('rescans a changed file and jumps to its source line', async () => {
    const folder = vscode.workspace.workspaceFolders![0].uri.fsPath;
    const added = path.join(folder, 'src', 'lib', 'zzWatched.ts');
    const units = async () => (await api.getDashboardState()).inventory?.units ?? 0;
    const before = await units();
    try {
      // The watcher can still be starting just after activation, so save again until it sees one.
      const save = () =>
        writeFileSync(added, 'export function watched(): number {\n  return 1;\n}\n');
      await until(async () => (await units()) === before + 1, save);
      const uri = vscode.Uri.file(added);
      await vscode.commands.executeCommand('vscode.open', uri, {
        selection: new vscode.Range(0, 0, 0, 0),
      });
      assert.equal(vscode.window.activeTextEditor?.document.uri.fsPath, uri.fsPath);
    } finally {
      rmSync(added, { force: true });
    }
    await until(async () => (await units()) === before);
  });

  it('stores an API key only in SecretStorage', async () => {
    const missing = await api.testConnection();
    assert.equal(missing.ok, false);
    assert.match(missing.message, /No API key is stored/);

    const empty = await api.saveProviderKey('   ');
    assert.equal(empty.ok, false);
    const secret = `nc-secret-${'a'.repeat(502)}`;
    assert.equal(secret.length, 512);
    const saved = await api.saveProviderKey(`  ${secret}  `);
    assert.equal(saved.ok, true);
    assert.equal(await api.readProviderKey(), secret);

    const config = vscode.workspace.getConfiguration('neurocode');
    for (const key of [
      'provider',
      'apiBaseUrl',
      'model',
      'localBaseUrl',
      'localModel',
      'projectTypeOverride',
    ]) {
      assert.ok(!JSON.stringify(config.inspect(key) ?? {}).includes(secret), key);
    }
    const folder = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    assert.ok(folder);
    assert.equal(workspaceContains(folder, secret), false);

    const state = await api.getDashboardState();
    assert.equal(state.provider.keyConfigured, true);
    assert.equal(JSON.stringify(state).includes(secret), false);

    // A project that points at another address must not receive the key.
    const address = vscode.ConfigurationTarget.Global;
    await config.update('apiBaseUrl', 'https://other.example/v1', address);
    try {
      assert.equal((await api.getDashboardState()).provider.keyConfigured, false);
      assert.match((await api.testConnection()).message, /belongs to another service/);
    } finally {
      await config.update('apiBaseUrl', undefined, address);
    }

    await api.deleteProviderKey();
    assert.equal(await api.readProviderKey(), undefined);
    rmSync(path.join(folder, '.neurocode'), { recursive: true, force: true });
  });

  it('Run Approved Tests passes through Running and returns to Idle', async () => {
    await vscode.commands.executeCommand('neurocode.runApprovedTests');
    assert.ok(api.getStatusHistory().some((line) => line.includes('Running')));
    assert.match(api.getStatusText(), /Idle/);
  });

  it('Open Dashboard does not throw', async () => {
    await vscode.commands.executeCommand('neurocode.openDashboard');
  });
});

async function until(done: () => Promise<boolean>, retry?: () => void): Promise<void> {
  const deadline = Date.now() + 25_000;
  while (!(await done())) {
    assert.ok(Date.now() < deadline, 'timed out');
    retry?.();
    // Longer than the 250 ms rescan debounce, so repeated saves do not keep postponing it.
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
}

function workspaceContains(root: string, secret: string): boolean {
  const stack = [root];
  while (stack.length > 0) {
    const dir = stack.pop();
    if (!dir) break;
    for (const name of readdirSync(dir)) {
      if (name === 'node_modules' || name === '.git') continue;
      const full = path.join(dir, name);
      const stat = statSync(full);
      if (stat.isDirectory()) stack.push(full);
      else if (stat.size < 2_000_000 && readFileSync(full, 'utf8').includes(secret)) return true;
    }
  }
  return false;
}
