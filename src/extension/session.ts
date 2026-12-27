import * as path from 'node:path';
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
import { applyEdits, readEdits } from '../scanner/inventoryEdits';
import { scanWorkspace } from '../scanner/projectScan';
import { workspaceSummary } from '../panel/workspaceState';
import { LlmProvider } from '../llm/types';
import { confirmCurrentArchitecture, reviewArchitecture } from './architectureFlow';
import {
  addRequirement,
  answerClarifications,
  attachRequirements,
  confirmExpectedOutput,
  generateTestCases,
} from './generationFlow';
import { FlowHost } from './host';
import { isSkippedPath, relativePosix } from '../scanner/paths';
import { Inventory } from '../scanner/webScanner';
import {
  DASHBOARD_VIEWS,
  DashboardState,
  DashboardView,
  PipelineStatus,
} from '../shared/dashboard';
import { formatStatusBar } from './statusText';

interface SessionHost {
  refreshTree(inventory: Inventory | undefined): void;
  postState(state: DashboardState): void;
}

const VIEW_KEY = 'neurocode.dashboardView';

export class NeuroCodeSession implements FlowHost {
  private status: PipelineStatus = 'Idle';
  private failures = 0;
  private view: DashboardView = 'overview';
  private notice: string | undefined;
  private detection: ReturnType<typeof detectProjectType> | undefined;
  private inventory: Inventory | undefined;
  private rescanTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly changedFiles = new Set<string>();
  readonly statusHistory: string[] = [];

  constructor(
    private readonly context: vscode.ExtensionContext,
    readonly workspaceRoot: string | undefined,
    private readonly statusItem: vscode.StatusBarItem,
    private readonly host: SessionHost,
  ) {
    this.detection = workspaceRoot ? detectProjectType(workspaceRoot) : undefined;
    const saved = context.workspaceState.get<DashboardView>(VIEW_KEY);
    if (saved && DASHBOARD_VIEWS.includes(saved)) this.view = saved;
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
      ...(this.workspaceRoot ? workspaceSummary(this.workspaceRoot, this.inventory) : {}),
    });
  }

  currentInventory(): Inventory | undefined {
    return this.inventory;
  }

  providerTarget() {
    return this.providerSelection();
  }

  /** Undefined when a cloud model is selected and no key is stored. */
  async createProvider(): Promise<LlmProvider | undefined> {
    const { mode, baseUrl, model } = this.providerSelection();
    const apiKey = mode === 'cloud' ? await this.readKey() : undefined;
    if (mode === 'cloud' && !apiKey) return undefined;
    return new OpenAiCompatibleProvider({ id: mode, baseUrl, model, apiKey });
  }

  setBusy(busy: boolean): void {
    this.setStatus(busy ? 'Generating' : 'Idle');
  }

  async report(notice: string): Promise<void> {
    this.notice = notice;
    await this.pushState();
  }

  async rescan(): Promise<void> {
    await this.scan();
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
      this.inventory = scanWorkspace(this.workspaceRoot, detection);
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
    await generateTestCases(this);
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
    const target = vscode.ConfigurationTarget.Workspace;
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
      await config.update('provider', 'cloud', target);
    } else {
      const base = await vscode.window.showInputBox({
        title: 'Local base URL',
        prompt: 'Ollama uses http://127.0.0.1:11434/v1.',
        value: config.get<string>('localBaseUrl') ?? 'http://127.0.0.1:11434/v1',
        ignoreFocusOut: true,
      });
      if (base === undefined) return;
      const model = await vscode.window.showInputBox({
        title: 'Local model',
        value: config.get<string>('localModel') ?? 'llama3.2',
        ignoreFocusOut: true,
      });
      if (model === undefined) return;
      await config.update('provider', 'local', target);
      if (base) await config.update('localBaseUrl', base, target);
      if (model) await config.update('localModel', model, target);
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
    const source = /\.(tsx|ts|jsx|js)$/.test(relative) && !relative.endsWith('.d.ts');
    const spec = /(^|\/)(openapi|swagger)\.(json|ya?ml)$/i.test(relative);
    if (!source && !spec) return;
    this.changedFiles.add(relative);
    if (this.rescanTimer) clearTimeout(this.rescanTimer);
    this.rescanTimer = setTimeout(() => this.flushRescan(), 250);
  }

  private flushRescan(): void {
    const root = this.workspaceRoot;
    const files = [...this.changedFiles];
    this.changedFiles.clear();
    if (!root || !this.inventory || files.length === 0) return;
    this.setStatus('Scanning');
    try {
      const detection = this.detectionWithOverride();
      const owner = (file: string) =>
        detection.projects.find((p) => p.root !== '.' && file.startsWith(`${p.root}/`)) ??
        detection.projects.find((p) => p.root === '.');
      // Mounts and specs link files together, so an API change needs the whole scan.
      const api = files.some((file) =>
        owner(file)?.types.some((type) => type === 'express' || type === 'openapi'),
      );
      if (api) {
        this.inventory = scanWorkspace(root, detection);
      } else {
        for (const file of files) {
          const project = owner(file)?.root ?? '.';
          const projectRoot = project === '.' ? root : path.join(root, project);
          this.inventory = rescanFile(this.inventory, root, file, projectRoot);
        }
        this.inventory = applyEdits(this.inventory, readEdits(root));
      }
      writeInventory(root, this.inventory);
    } catch (err) {
      this.notice = `Rescan failed. ${(err as Error).message}`;
    } finally {
      this.setStatus('Idle');
      void this.pushState();
    }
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
        reviewArchitecture: () => {
          void reviewArchitecture(this);
        },
        confirmArchitecture: () => {
          void confirmCurrentArchitecture(this);
        },
        addRequirement: () => {
          void addRequirement(this);
        },
        attachRequirements: () => {
          void attachRequirements(this);
        },
        answerClarifications: () => {
          void answerClarifications(this);
        },
        generate: () => {
          void this.generate();
        },
        confirmExpected: (message) => {
          if (message.type !== 'confirmExpected') return;
          void confirmExpectedOutput(this, message.id);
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
