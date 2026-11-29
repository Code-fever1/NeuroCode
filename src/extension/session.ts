import * as vscode from 'vscode';
import { OpenAiCompatibleProvider } from '../llm/openaiProvider';
import { normalisedApiKey, SECRET_STORAGE_KEY, validateApiKey } from '../llm/providerSettings';
import { dispatchWebviewMessage } from '../panel/messages';
import { buildDashboardState } from '../panel/state';
import {
  applyOverride,
  detectProjectType,
  readProjectTypeOverride,
} from '../scanner/detectProjectType';
import { readInventory, rescanFile, writeInventory } from '../scanner/inventory';
import { isSkippedPath, relativePosix } from '../scanner/paths';
import { emptyInventory, Inventory, scanWebProject } from '../scanner/webScanner';
import { DashboardState, DashboardView, PipelineStatus } from '../shared/dashboard';
import { formatStatusBar } from './statusText';

interface SessionHost {
  refreshTree(inventory: Inventory | undefined): void;
  postState(state: DashboardState): void;
}

const VIEW_KEY = 'neurocode.dashboardView';

export class NeuroCodeSession {
  private status: PipelineStatus = 'Idle';
  private failures = 0;
  private view: DashboardView = 'overview';
  private notice: string | undefined;
  private detection: ReturnType<typeof detectProjectType> | undefined;
  private inventory: Inventory | undefined;
  private rescanTimer: ReturnType<typeof setTimeout> | undefined;
  readonly statusHistory: string[] = [];

  constructor(
    private readonly context: vscode.ExtensionContext,
    private readonly workspaceRoot: string | undefined,
    private readonly statusItem: vscode.StatusBarItem,
    private readonly host: SessionHost,
  ) {
    this.detection = workspaceRoot ? detectProjectType(workspaceRoot) : undefined;
    const saved = context.workspaceState.get<DashboardView>(VIEW_KEY);
    if (saved === 'overview' || saved === 'inventory' || saved === 'provider') this.view = saved;
    try {
      this.inventory = workspaceRoot ? readInventory(workspaceRoot) : undefined;
    } catch {
      this.inventory = undefined;
    }
    this.renderStatus();
  }

  statusText(): string {
    return formatStatusBar(this.status, this.failures);
  }

  getDashboardState(): DashboardState {
    const provider = this.providerSelection();
    return buildDashboardState({
      status: this.status,
      failures: this.failures,
      view: this.view,
      notice: this.notice,
      providerMode: provider.mode,
      baseUrl: provider.baseUrl,
      model: provider.model,
      keyConfigured: false,
      detection: this.detectionWithOverride(),
      inventory: this.inventory,
    });
  }

  async getDashboardStateWithKey(): Promise<DashboardState> {
    const provider = this.providerSelection();
    const key = await this.readKey();
    return buildDashboardState({
      status: this.status,
      failures: this.failures,
      view: this.view,
      notice: this.notice,
      providerMode: provider.mode,
      baseUrl: provider.baseUrl,
      model: provider.model,
      keyConfigured: Boolean(key),
      detection: this.detectionWithOverride(),
      inventory: this.inventory,
    });
  }

  async pushState(): Promise<void> {
    this.host.refreshTree(this.inventory);
    this.host.postState(await this.getDashboardStateWithKey());
  }

  async scan(): Promise<void> {
    if (!this.workspaceRoot) {
      void vscode.window.showWarningMessage('NeuroCode: open a project folder before scanning.');
      return;
    }
    this.setStatus('Scanning');
    try {
      this.detection = detectProjectType(this.workspaceRoot);
      const detection = this.detectionWithOverride();
      const webRoots = detection.projects.filter((project) =>
        project.types.some((type) => type === 'nextjs' || type === 'react-vite'),
      );
      if (webRoots.length === 0) {
        this.inventory = emptyInventory();
      } else {
        const parts = webRoots.map((project) => {
          const dir =
            project.root === '.'
              ? this.workspaceRoot!
              : pathJoin(this.workspaceRoot!, project.root);
          return scanWebProject(dir);
        });
        this.inventory = parts.reduce((acc, part) => ({
          version: 1 as const,
          routes: [...acc.routes, ...part.routes],
          forms: [...acc.forms, ...part.forms],
          navigation: [...acc.navigation, ...part.navigation],
          units: [...acc.units, ...part.units],
          skipped: [...acc.skipped, ...part.skipped],
        }));
      }
      writeInventory(this.workspaceRoot, this.inventory);
      this.notice = detectionSummary(detection);
      const unsupported = detection.projects.every(
        (project) => project.types.length === 1 && project.types[0] === 'unknown',
      );
      if (unsupported) void vscode.window.showWarningMessage(`NeuroCode: ${this.notice}`);
      else void vscode.window.showInformationMessage(`NeuroCode: ${this.notice}`);
    } catch (err) {
      this.notice = err instanceof Error ? err.message : String(err);
      void vscode.window.showErrorMessage(`NeuroCode: scan failed. ${this.notice}`);
    } finally {
      this.setStatus('Idle');
      await this.pushState();
    }
  }

  async generate(): Promise<void> {
    this.setStatus('Generating');
    try {
      const mode = this.providerSelection().mode;
      const key = await this.readKey();
      if (mode === 'cloud' && !key) {
        this.notice = 'No API key is stored. Opening Configure LLM Provider.';
        void vscode.window.showInformationMessage(
          'NeuroCode: no API key is stored. The key is saved in Secret Storage, not in settings.',
        );
        await this.configureProvider();
        return;
      }
      this.notice =
        'The LLM provider is configured. Schema-constrained generation is Sprint 6 (US-09). No test cases were generated.';
      void vscode.window.showInformationMessage(
        'NeuroCode: provider settings are ready. Test-case generation is planned for Sprint 6 (US-09).',
      );
    } finally {
      this.setStatus('Idle');
      await this.pushState();
    }
  }

  async runApproved(): Promise<void> {
    this.setStatus('Running');
    this.notice =
      'No approved test cases. Review is Sprint 7 (US-11). Vitest execution is Sprint 9 (US-13).';
    void vscode.window.showInformationMessage(`NeuroCode: ${this.notice}`);
    this.setStatus('Idle');
    await this.pushState();
  }

  async rerunFailed(): Promise<void> {
    this.setStatus('Running');
    this.notice = 'Rerun of failed cases is Sprint 12 (US-19). There is no completed run yet.';
    void vscode.window.showInformationMessage(`NeuroCode: ${this.notice}`);
    this.setStatus('Idle');
    await this.pushState();
  }

  async exportReport(): Promise<void> {
    this.notice = 'Report export is Sprint 12 (US-21). There is no completed run to export.';
    void vscode.window.showInformationMessage(`NeuroCode: ${this.notice}`);
    await this.pushState();
  }

  async configureProvider(): Promise<void> {
    const pick = await vscode.window.showQuickPick(
      [
        {
          label: 'Cloud model',
          description: 'OpenAI-compatible API. The key is stored in Secret Storage.',
          value: 'cloud' as const,
        },
        {
          label: 'Local model',
          description: 'OpenAI-compatible local endpoint, for example Ollama.',
          value: 'local' as const,
        },
        {
          label: 'Remove saved API key',
          description: 'Delete the key from Secret Storage.',
          value: 'remove' as const,
        },
      ],
      { title: 'NeuroCode: Configure LLM Provider', ignoreFocusOut: true },
    );
    if (!pick) return;
    const config = vscode.workspace.getConfiguration('neurocode');
    if (pick.value === 'remove') {
      await this.deleteKey();
      void vscode.window.showInformationMessage('NeuroCode: API key removed from Secret Storage.');
      await this.pushState();
      return;
    }
    await config.update('provider', pick.value, vscode.ConfigurationTarget.Workspace);
    if (pick.value === 'cloud') {
      const key = await vscode.window.showInputBox({
        title: 'NeuroCode API key',
        prompt: 'Stored in VS Code Secret Storage. It is not written to settings.json.',
        password: true,
        ignoreFocusOut: true,
      });
      if (key === undefined) return;
      const saved = await this.saveKey(key);
      if (!saved.ok) {
        void vscode.window.showErrorMessage(`NeuroCode: ${saved.message}`);
        return;
      }
    } else {
      const base = await vscode.window.showInputBox({
        title: 'Local base URL',
        prompt: 'Ollama uses http://127.0.0.1:11434/v1.',
        value: config.get<string>('localBaseUrl') ?? 'http://127.0.0.1:11434/v1',
        ignoreFocusOut: true,
      });
      if (base) await config.update('localBaseUrl', base, vscode.ConfigurationTarget.Workspace);
      const model = await vscode.window.showInputBox({
        title: 'Local model',
        value: config.get<string>('localModel') ?? 'llama3.2',
        ignoreFocusOut: true,
      });
      if (model) await config.update('localModel', model, vscode.ConfigurationTarget.Workspace);
    }
    const test = await vscode.window.showQuickPick(['Test connection', 'Skip'], {
      title: 'Test the LLM connection now?',
    });
    if (test === 'Test connection') {
      const result = await this.testConnection();
      const show = result.ok
        ? vscode.window.showInformationMessage
        : vscode.window.showErrorMessage;
      void show(`NeuroCode: ${result.message}`);
    }
    await this.pushState();
  }

  async testConnection(): Promise<{ ok: boolean; message: string }> {
    const selection = this.providerSelection();
    if (selection.mode === 'cloud') {
      const key = await this.readKey();
      if (!key) {
        return {
          ok: false,
          message:
            'No API key is stored. Run NeuroCode: Configure LLM Provider, or switch neurocode.provider to local.',
        };
      }
      const provider = new OpenAiCompatibleProvider({
        id: 'cloud',
        baseUrl: selection.baseUrl,
        model: selection.model,
        apiKey: key,
      });
      return provider.testConnection();
    }
    const provider = new OpenAiCompatibleProvider({
      id: 'local',
      baseUrl: selection.baseUrl,
      model: selection.model,
    });
    return provider.testConnection();
  }

  async testConnectionCommand(): Promise<void> {
    const result = await this.testConnection();
    const show = result.ok ? vscode.window.showInformationMessage : vscode.window.showErrorMessage;
    void show(`NeuroCode: ${result.message}`);
    this.notice = result.message;
    await this.pushState();
  }

  async saveKey(key: string): Promise<{ ok: boolean; message: string }> {
    const check = validateApiKey(key);
    if (!check.ok) return check;
    await this.context.secrets.store(SECRET_STORAGE_KEY, normalisedApiKey(key));
    return { ok: true, message: 'API key saved to Secret Storage.' };
  }

  readKey(): Promise<string | undefined> {
    return Promise.resolve(this.context.secrets.get(SECRET_STORAGE_KEY));
  }

  async deleteKey(): Promise<void> {
    await this.context.secrets.delete(SECRET_STORAGE_KEY);
  }

  async removeKey(): Promise<void> {
    await this.deleteKey();
    this.notice = 'API key removed from Secret Storage.';
    void vscode.window.showInformationMessage(`NeuroCode: ${this.notice}`);
    await this.pushState();
  }

  queueRescan(filePath: string): void {
    if (!this.workspaceRoot || !this.inventory) return;
    const relative = relativePosix(this.workspaceRoot, filePath);
    if (relative.startsWith('..') || isSkippedPath(relative)) return;
    if (!/\.(tsx|ts|jsx|js)$/.test(relative) || relative.endsWith('.d.ts')) return;
    if (this.rescanTimer) clearTimeout(this.rescanTimer);
    this.rescanTimer = setTimeout(() => {
      if (!this.workspaceRoot || !this.inventory) return;
      this.setStatus('Scanning');
      try {
        this.inventory = rescanFile(this.inventory, this.workspaceRoot, relative);
        writeInventory(this.workspaceRoot, this.inventory);
      } finally {
        this.setStatus('Idle');
        void this.pushState();
      }
    }, 250);
  }

  async handleRawMessage(raw: unknown): Promise<void> {
    dispatchWebviewMessage(
      raw,
      {
        ready: () => {
          void this.pushState();
        },
        scanProject: () => {
          void this.scan();
        },
        openProviderSettings: () => {
          void this.configureProvider();
        },
        testConnection: () => {
          void this.testConnectionCommand();
        },
        removeApiKey: () => {
          void this.removeKey();
        },
        setView: (message) => {
          if (message.type !== 'setView') return;
          this.view = message.view;
          void this.context.workspaceState.update(VIEW_KEY, message.view);
          void this.pushState();
        },
      },
      (line) => console.warn(`[NeuroCode] ${line}`),
    );
  }

  private detectionWithOverride() {
    if (!this.detection) {
      return { projects: [], warnings: ['Open a folder to detect a project type.'] };
    }
    const configured = vscode.workspace
      .getConfiguration('neurocode')
      .get<string[]>('projectTypeOverride');
    return applyOverride(this.detection, readProjectTypeOverride(configured));
  }

  private providerSelection(): { mode: 'cloud' | 'local'; baseUrl: string; model: string } {
    const config = vscode.workspace.getConfiguration('neurocode');
    const mode = config.get<string>('provider') === 'local' ? 'local' : 'cloud';
    if (mode === 'local') {
      return {
        mode,
        baseUrl: config.get<string>('localBaseUrl') ?? 'http://127.0.0.1:11434/v1',
        model: config.get<string>('localModel') ?? 'llama3.2',
      };
    }
    return {
      mode,
      baseUrl: config.get<string>('apiBaseUrl') ?? 'https://api.openai.com/v1',
      model: config.get<string>('model') ?? 'gpt-4o-mini',
    };
  }

  private setStatus(status: PipelineStatus, failures = 0): void {
    this.status = status;
    this.failures = failures;
    this.renderStatus();
  }

  private renderStatus(): void {
    const text = formatStatusBar(this.status, this.failures);
    this.statusItem.text = text;
    this.statusItem.tooltip = 'NeuroCode Software Quality Analyzer';
    this.statusHistory.push(text);
  }
}

function detectionSummary(detection: {
  projects: Array<{
    root: string;
    types: string[];
    evidence: Array<{ detail: string }>;
    warnings: string[];
  }>;
}): string {
  if (detection.projects.length === 0) return 'No project detected.';
  return detection.projects
    .map((project) => {
      const where = project.root === '.' ? 'workspace' : project.root;
      const evidence = project.evidence.map((item) => item.detail).join('; ');
      const warning = project.warnings.length > 0 ? ` ${project.warnings.join(' ')}` : '';
      return `${where}: ${project.types.join(', ')} (${evidence || 'no evidence'}).${warning}`;
    })
    .join(' ');
}

function pathJoin(root: string, child: string): string {
  const separator = root.includes('\\') ? '\\' : '/';
  return `${root}${separator}${child.split('/').join(separator)}`;
}
