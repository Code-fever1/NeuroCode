import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { DashboardState } from '../shared/dashboard';
import { dashboardHtml } from './dashboardHtml';

/** Editor-tab dashboard (US-02). The activity-bar view is the inventory tree (US-07). */
export class DashboardPanel {
  private panel: vscode.WebviewPanel | undefined;
  private css = '';
  private listener: ((raw: unknown) => void) | undefined;

  constructor(private readonly context: vscode.ExtensionContext) {}

  open(state: DashboardState): void {
    if (this.panel) {
      this.panel.reveal(vscode.ViewColumn.One);
      this.post(state);
      return;
    }
    this.panel = vscode.window.createWebviewPanel(
      'neurocodeDashboard',
      'NeuroCode',
      vscode.ViewColumn.One,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [vscode.Uri.file(this.mediaRoot())],
      },
    );
    this.panel.webview.html = this.html();
    this.panel.webview.onDidReceiveMessage((raw: unknown) => this.listener?.(raw));
    this.panel.onDidDispose(() => {
      this.panel = undefined;
    });
    this.post(state);
  }

  post(state: DashboardState): void {
    if (!this.panel) return;
    void this.panel.webview.postMessage({ type: 'state', state });
  }

  onMessage(listener: (raw: unknown) => void): void {
    this.listener = listener;
  }

  private html(): string {
    const nonce = cryptoNonce();
    const scriptUri = this.panel!.webview.asWebviewUri(
      vscode.Uri.file(path.join(this.mediaRoot(), 'bundle.js')),
    ).toString();
    return dashboardHtml({
      cspSource: this.panel!.webview.cspSource,
      nonce,
      scriptUri,
      css: this.stylesheet(),
    });
  }

  private stylesheet(): string {
    if (this.css) return this.css;
    const file = path.join(this.mediaRoot(), 'styles.css');
    this.css = fs.existsSync(file)
      ? fs.readFileSync(file, 'utf8')
      : 'body { font-family: var(--vscode-font-family); }';
    return this.css;
  }

  private mediaRoot(): string {
    return path.join(this.context.extensionPath, 'dist', 'webview');
  }
}

function cryptoNonce(): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let nonce = '';
  for (let index = 0; index < 24; index += 1) {
    nonce += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return nonce;
}
