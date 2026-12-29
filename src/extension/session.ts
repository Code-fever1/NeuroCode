import * as path from 'node:path';
import * as vscode from 'vscode';
import { OpenAiCompatibleProvider } from '../llm/openaiProvider';
import {
  hostOf,
  normalisedApiKey,
  SECRET_STORAGE_HOST,
  SECRET_STORAGE_KEY,
  SERVICES,
  validateApiKey,
  validateBaseUrl,
} from '../llm/providerSettings';
import { dispatchWebviewMessage } from '../panel/messages';
import { buildDashboardState } from '../panel/state';
import {
  applyOverride,
  detectProjectType,
  readProjectTypeOverride,
} from '../scanner/detectProjectType';
import { inventoryCounts, readInventory, rescanFile, writeInventory } from '../scanner/inventory';
import { applyEdits, readEdits } from '../scanner/inventoryEdits';
import { scanWorkspace } from '../scanner/projectScan';
import { workspaceSummary } from '../panel/workspaceState';
import { LlmProvider } from '../llm/types';
import {
  confirmCurrentArchitecture,
  reviewArchitecture,
  showArchitecture,
} from './architectureFlow';
import {
  addRequirement,
  answerClarifications,
  attachRequirements,
  generateTestCases,
  previewPayload,
  removeRequirement,
} from './generationFlow';
import {
  approveAllReady,
  changeStatus,
  confirmExpectedResult,
  copyCase,
  createCase,
  deleteCase,
  openSource,
  saveEdit,
} from './reviewFlow';
import { BusyControl, FlowHost } from './host';
import { isSkippedPath, relativePosix } from '../scanner/paths';
import { Inventory } from '../scanner/webScanner';
import {
  DASHBOARD_VIEWS,
  DashboardState,
  DashboardView,
  NoticeKind,
  PipelineStatus,
} from '../shared/dashboard';
import { count, foundText } from '../shared/describe';
import { readPlan } from '../generation/plans';
import { formatStatusBar } from './statusText';

interface SessionHost {
  refreshTree(inventory: Inventory | undefined): void;
  postState(state: DashboardState): void;
  dashboardVisible(): boolean;
}

const VIEW_KEY = 'neurocode.dashboardView';

export class NeuroCodeSession implements FlowHost {
  private status: PipelineStatus = 'Idle';
  private failures = 0;
  private view: DashboardView = 'overview';
  private notice: DashboardState['notice'];
  private busy: { label: string; stop?: AbortController } | undefined;
  private detection: ReturnType<typeof detectProjectType> | undefined;
  private inventory: Inventory | undefined;
  private rescanTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly changedFiles = new Set<string>();
  /** VS Code can return a deleted secret for a moment, so a removal counts at once. */
  private keyRemovedAt: number | undefined;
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
    // Another window may save a key later. Events right after a removal are its own echo.
    context.subscriptions.push(
      context.secrets.onDidChange(({ key }) => {
        if (key !== SECRET_STORAGE_KEY || !this.keyRemovedAt) return;
        if (Date.now() - this.keyRemovedAt > 2000) this.keyRemovedAt = undefined;
      }),
    );
    this.renderStatus();
  }

  statusText(): string {
    return formatStatusBar(this.status, this.failures);
  }

  async getDashboardStateWithKey(): Promise<DashboardState> {
    const provider = this.providerSelection();
    const key = await this.keyFor(provider.baseUrl);
    return buildDashboardState({
      status: this.status,
      failures: this.failures,
      view: this.view,
      notice: this.notice,
      providerMode: provider.mode,
      baseUrl: provider.baseUrl,
      model: provider.model,
      keyConfigured: Boolean(key),
      privacyMode: this.privacyMode(),
      busy: this.busy && { label: this.busy.label, canCancel: Boolean(this.busy.stop) },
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

  privacyMode(): boolean {
    return vscode.workspace.getConfiguration('neurocode').get<boolean>('privacyMode') ?? false;
  }

  /** Undefined when a cloud model is selected and no key is stored for that service. */
  async createProvider(): Promise<LlmProvider | undefined> {
    const { mode, baseUrl, model } = this.providerSelection();
    const apiKey = mode === 'cloud' ? await this.keyFor(baseUrl) : undefined;
    if (mode === 'cloud' && !apiKey) return undefined;
    return new OpenAiCompatibleProvider({ id: mode, baseUrl, model, apiKey });
  }

  async whileBusy(label: string, work: (busy: BusyControl) => Promise<void>): Promise<boolean> {
    if (this.busy) {
      void vscode.window.showInformationMessage(`NeuroCode is still working: ${this.busy.label}`);
      return false;
    }
    const stop = new AbortController();
    this.busy = { label, stop };
    this.notice = undefined;
    this.setStatus('Generating');
    await this.pushState();
    try {
      await work({
        signal: stop.signal,
        update: (text) => {
          if (!this.busy) return;
          this.busy.label = text;
          void this.pushState();
        },
      });
    } finally {
      this.busy = undefined;
      this.setStatus('Idle');
      await this.pushState();
    }
    return true;
  }

  show(view: DashboardView): void {
    this.view = view;
    void this.context.workspaceState.update(VIEW_KEY, view);
  }

  async report(text: string, kind: NoticeKind = 'info', quiet = false): Promise<void> {
    this.notice = { kind, text };
    if (!quiet) this.announce();
    await this.pushState();
  }

  /** The dashboard shows the notice itself. Without it, VS Code shows a message. */
  private announce(): void {
    if (!this.notice || this.host.dashboardVisible()) return;
    const text = `NeuroCode: ${this.notice.text}`;
    if (this.notice.kind === 'error') void vscode.window.showErrorMessage(text);
    else if (this.notice.kind === 'warning') void vscode.window.showWarningMessage(text);
    else void vscode.window.showInformationMessage(text);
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
    if (this.busy) return;
    this.busy = { label: 'Scanning your project…' };
    this.setStatus('Scanning');
    await this.pushState();
    // The scan blocks this process, so let the dashboard show the status first.
    await new Promise((resolve) => setTimeout(resolve, 30));
    try {
      this.detection = detectProjectType(this.workspaceRoot);
      const detection = this.detectionWithOverride();
      this.inventory = scanWorkspace(this.workspaceRoot, detection);
      writeInventory(this.workspaceRoot, this.inventory);
      const unsupported = detection.projects.every(
        (project) => project.types.length === 1 && project.types[0] === 'unknown',
      );
      const { skipped } = this.inventory;
      this.notice = unsupported
        ? {
            kind: 'warning',
            text: 'NeuroCode supports React, Next.js, Express and OpenAPI projects, and none was recognised here. You can set the type in Settings under neurocode.projectTypeOverride.',
          }
        : {
            kind: 'success',
            text: `Scan finished. Found ${foundText(inventoryCounts(this.inventory))}.${skipped.length > 0 ? ` ${count(skipped.length, 'file')} could not be read.` : ''}`,
          };
    } catch (err) {
      this.notice = { kind: 'error', text: `The scan failed. ${(err as Error).message}` };
    } finally {
      this.busy = undefined;
      this.announce();
      this.setStatus('Idle');
      await this.pushState();
    }
  }

  async generate(): Promise<void> {
    await generateTestCases(this);
  }

  async runApproved(): Promise<void> {
    this.setStatus('Running');
    const approved = this.workspaceRoot
      ? readPlan(this.workspaceRoot).filter((c) => c.status === 'approved').length
      : 0;
    this.setStatus('Idle');
    await this.report(
      approved > 0
        ? `${count(approved, 'approved test case')} saved in .neurocode/plans/draft.json. Running them inside VS Code comes in a later version.`
        : 'Approve at least one test case first. Running them inside VS Code comes in a later version.',
    );
  }

  rerunFailed(): Promise<void> {
    return this.report('Nothing to run again yet. Running tests comes in a later version.');
  }

  exportReport(): Promise<void> {
    return this.report(
      'There is no test run to report yet. Running tests comes in a later version.',
    );
  }

  async configureProvider(): Promise<void> {
    const current = this.providerSelection();
    const pick = await vscode.window.showQuickPick(
      [
        ...SERVICES.map((service) => ({
          label: service.label,
          description: service.description,
          service,
        })),
        { label: 'Remove the saved API key', description: '', service: undefined },
      ],
      { title: 'Which AI service should write the test cases?', ignoreFocusOut: true },
    );
    if (!pick) return;
    const service = pick.service;
    if (!service) {
      await this.removeKey();
      return;
    }
    const local = service.id === 'local';

    let baseUrl = service.baseUrl;
    if (service.id === 'other' || local) {
      const typed = await vscode.window.showInputBox({
        title: 'Address of the service',
        prompt: local ? 'Ollama uses the address shown here' : 'It usually ends in /v1',
        value: local === (current.mode === 'local') ? current.baseUrl : service.baseUrl,
        validateInput: validateBaseUrl,
        ignoreFocusOut: true,
      });
      if (typed === undefined) return;
      baseUrl = typed.trim();
    }
    const sameService = hostOf(baseUrl) === hostOf(current.baseUrl);
    const model = await vscode.window.showInputBox({
      title: 'Name of the model',
      prompt: 'Exactly as the service writes it',
      value: sameService ? current.model : service.model,
      validateInput: (value) => (value.trim() ? undefined : 'Enter the name of a model'),
      ignoreFocusOut: true,
    });
    if (model === undefined) return;

    if (!local) {
      const saved = await this.keyFor(baseUrl);
      const key = await vscode.window.showInputBox({
        title: `API key for ${hostOf(baseUrl)}`,
        prompt: saved
          ? 'Leave this empty to keep the saved key.'
          : 'Kept in VS Code Secret Storage and sent only to this service.',
        password: true,
        ignoreFocusOut: true,
      });
      if (key === undefined) return;
      if (key.trim() || !saved) {
        const result = await this.saveKey(key, baseUrl);
        if (!result.ok) {
          await this.report(result.message, 'error');
          return;
        }
      }
    }

    const config = vscode.workspace.getConfiguration('neurocode');
    const target = this.workspaceRoot
      ? vscode.ConfigurationTarget.Workspace
      : vscode.ConfigurationTarget.Global;
    await config.update('provider', local ? 'local' : 'cloud', target);
    await config.update(local ? 'localBaseUrl' : 'apiBaseUrl', baseUrl, target);
    await config.update(local ? 'localModel' : 'model', model.trim(), target);
    await this.testConnectionCommand();
  }

  async testConnection(): Promise<{ ok: boolean; message: string }> {
    const provider = await this.createProvider();
    if (provider) return provider.testConnection();
    const { baseUrl } = this.providerSelection();
    const other = await this.readKey();
    return {
      ok: false,
      message: other
        ? `The saved API key belongs to another service, so it was not sent to ${hostOf(baseUrl) ?? baseUrl}. Choose the AI model again and enter its key.`
        : 'No API key is stored. Choose an AI model and enter its key, or use a model on this computer.',
    };
  }

  async testConnectionCommand(): Promise<void> {
    this.notice = { kind: 'info', text: 'Testing the connection…' };
    await this.pushState();
    const result = await this.testConnection();
    await this.report(result.message, result.ok ? 'success' : 'error');
  }

  /** Remembers which service the key is for, so a changed setting cannot send it elsewhere. */
  async saveKey(
    key: string,
    baseUrl = this.cloudBaseUrl(),
  ): Promise<{ ok: boolean; message: string }> {
    const check = validateApiKey(key);
    if (!check.ok) return check;
    this.keyRemovedAt = undefined;
    await this.context.secrets.store(SECRET_STORAGE_KEY, normalisedApiKey(key));
    await this.context.secrets.store(SECRET_STORAGE_HOST, hostOf(baseUrl) ?? '');
    return { ok: true, message: 'API key saved to Secret Storage.' };
  }

  readKey(): Promise<string | undefined> {
    if (this.keyRemovedAt) return Promise.resolve(undefined);
    return Promise.resolve(this.context.secrets.get(SECRET_STORAGE_KEY));
  }

  private async keyFor(baseUrl: string): Promise<string | undefined> {
    const host = await this.context.secrets.get(SECRET_STORAGE_HOST);
    return host && host === hostOf(baseUrl) ? this.readKey() : undefined;
  }

  async deleteKey(): Promise<void> {
    this.keyRemovedAt = Date.now();
    await this.context.secrets.delete(SECRET_STORAGE_KEY);
    await this.context.secrets.delete(SECRET_STORAGE_HOST);
  }

  async removeKey(): Promise<void> {
    await this.deleteKey();
    await this.report('The API key was removed from this computer.', 'success');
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
      this.notice = { kind: 'error', text: `The scan failed. ${(err as Error).message}` };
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
        showArchitecture: () => {
          this.show('architecture');
          void showArchitecture(this);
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
        previewPayload: () => {
          void previewPayload(this);
        },
        cancel: () => {
          this.busy?.stop?.abort();
        },
        dismissNotice: () => {
          this.notice = undefined;
          void this.pushState();
        },
        approveReady: () => {
          void approveAllReady(this);
        },
        confirmExpected: ({ id }) => {
          void confirmExpectedResult(this, id);
        },
        setCaseStatus: ({ id, status }) => {
          void changeStatus(this, id, status);
        },
        editCase: ({ id, edit }) => {
          void saveEdit(this, id, edit);
        },
        addCase: ({ target, edit }) => {
          void createCase(this, target, edit);
        },
        duplicateCase: ({ id }) => {
          void copyCase(this, id);
        },
        removeCase: ({ id }) => {
          void deleteCase(this, id);
        },
        removeRequirement: ({ id }) => {
          void removeRequirement(this, id);
        },
        openSource: ({ file, line }) => {
          void openSource(this, file, line);
        },
        setPrivacyMode: ({ on }) => {
          void this.setPrivacyMode(on);
        },
        setView: ({ view }) => {
          this.show(view);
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

  private async setPrivacyMode(on: boolean): Promise<void> {
    const target = this.workspaceRoot
      ? vscode.ConfigurationTarget.Workspace
      : vscode.ConfigurationTarget.Global;
    await vscode.workspace.getConfiguration('neurocode').update('privacyMode', on, target);
    await this.pushState();
  }

  private cloudBaseUrl(): string {
    const config = vscode.workspace.getConfiguration('neurocode');
    return config.get<string>('apiBaseUrl') ?? 'https://api.openai.com/v1';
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
      baseUrl: this.cloudBaseUrl(),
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
    this.statusItem.tooltip = 'Open the NeuroCode dashboard';
    this.statusItem.command = 'neurocode.openDashboard';
    this.statusHistory.push(text);
  }
}
