import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vscode from 'vscode';
import {
  generationBlocker,
  GenerationOptions,
  previewRequests,
  runGeneration,
  sendableSymbols,
} from '../generation/pipeline';
import { readPlan } from '../generation/plans';
import { hostOf } from '../llm/providerSettings';
import {
  addRequirements,
  answerQuestion,
  linkByName,
  parseRequirementDocument,
  pendingQuestions,
  readRequirements,
  saveRequirements,
} from '../requirements/requirements';
import { count, splitSymbol } from '../shared/describe';
import { Inventory } from '../scanner/webScanner';
import { reviewArchitecture } from './architectureFlow';
import { FlowHost } from './host';

const CATEGORIES = [
  { label: 'Normal use', description: 'valid values', value: 'positive' as const },
  { label: 'Wrong input', description: 'values that must be refused', value: 'negative' as const },
  {
    label: 'Limits',
    description: 'the smallest and largest allowed values',
    value: 'boundary' as const,
  },
];

async function pickSymbols(
  title: string,
  symbols: string[],
  picked: string[] = [],
): Promise<string[] | undefined> {
  // What is already ticked comes first, so it is visible in a long list.
  const ordered = [...symbols].sort(
    (a, b) => Number(picked.includes(b)) - Number(picked.includes(a)),
  );
  const chosen = await vscode.window.showQuickPick(
    ordered.map((symbol) => {
      const { name, place } = splitSymbol(symbol);
      return { label: name, description: place, symbol, picked: picked.includes(symbol) };
    }),
    {
      title,
      placeHolder: 'Tick one or more, then press Enter',
      canPickMany: true,
      matchOnDescription: true,
      ignoreFocusOut: true,
    },
  );
  return chosen?.map((item) => item.symbol);
}

function scanned(host: FlowHost): { root: string; inventory: Inventory } | undefined {
  const root = host.workspaceRoot;
  const inventory = host.currentInventory();
  if (root && inventory) return { root, inventory };
  void vscode.window
    .showWarningMessage('NeuroCode: scan the project first.', 'Scan now')
    .then((choice) => (choice ? host.rescan() : undefined));
  return undefined;
}

export async function addRequirement(host: FlowHost): Promise<void> {
  const project = scanned(host);
  if (!project) return;
  const { root, inventory } = project;
  const text = await vscode.window.showInputBox({
    title: 'What should the code do?',
    prompt: 'One sentence, for example: validateUsername rejects names longer than 20 characters',
    ignoreFocusOut: true,
  });
  if (!text?.trim()) return;
  const symbols = await pickSymbols(
    'Which parts of the code is this about?',
    sendableSymbols(root, inventory),
    linkByName(text, inventory),
  );
  if (!symbols) return;
  saveRequirements(
    root,
    addRequirements(readRequirements(root), [text], inventory, 'text', { symbols }),
  );
  await host.report('Requirement saved.', 'success');
  if (pendingQuestions(readRequirements(root)).length > 0) await answerClarifications(host);
}

export async function attachRequirements(host: FlowHost): Promise<void> {
  const project = scanned(host);
  if (!project) return;
  const { root, inventory } = project;
  const chosen = await vscode.window.showOpenDialog({
    title: 'Requirements document',
    filters: { 'Markdown or text': ['md', 'txt'] },
    canSelectMany: false,
  });
  if (!chosen?.[0]) return;
  const file = chosen[0].fsPath;
  const before = readRequirements(root);
  const after = addRequirements(
    before,
    parseRequirementDocument(fs.readFileSync(file, 'utf8')),
    inventory,
    'document',
    { document: path.basename(file) },
  );
  saveRequirements(root, after);
  const added = after.length - before.length;
  await host.report(
    added > 0
      ? `${count(added, 'requirement')} added from ${path.basename(file)}.`
      : `No new requirement was found in ${path.basename(file)}. Write one per line.`,
    added > 0 ? 'success' : 'warning',
  );
  if (pendingQuestions(readRequirements(root)).length > 0) await answerClarifications(host);
}

export async function removeRequirement(host: FlowHost, id: string): Promise<void> {
  const root = host.workspaceRoot;
  if (!root) return;
  saveRequirements(
    root,
    readRequirements(root).filter((r) => r.id !== id),
  );
  await host.report(`${id} removed.`);
}

export async function answerClarifications(host: FlowHost): Promise<void> {
  const project = scanned(host);
  if (!project) return;
  const { root, inventory } = project;
  for (const { id, question } of pendingQuestions(readRequirements(root))) {
    const requirement = readRequirements(root).find((r) => r.id === id)!;
    let symbols: string[] | undefined;
    let answer: string | undefined;
    if (question.startsWith('Which function')) {
      symbols = await pickSymbols(
        `Which code is this about? "${requirement.text}"`,
        sendableSymbols(root, inventory),
      );
      answer = symbols?.join(', ');
    } else {
      answer = await vscode.window.showInputBox({
        title: `${id}: ${requirement.text}`,
        prompt: question,
        ignoreFocusOut: true,
      });
    }
    // Cancelling leaves the question open; generation stays blocked until it is answered.
    if (!answer?.trim()) break;
    saveRequirements(root, answerQuestion(readRequirements(root), id, question, answer, symbols));
  }
  const left = pendingQuestions(readRequirements(root)).length;
  await host.report(
    left === 0
      ? 'All questions are answered.'
      : `${count(left, 'question')} still open. Test cases can be generated once they are answered.`,
    left === 0 ? 'success' : 'warning',
  );
}

/** Asks what to test. Returns undefined when the user cancels or something is missing. */
async function askWhatToTest(host: FlowHost): Promise<GenerationOptions | undefined> {
  const project = scanned(host);
  if (!project) return undefined;
  const { root, inventory } = project;
  const available = sendableSymbols(root, inventory);
  if (available.length === 0) {
    await host.report('No function or API endpoint was found that can be tested.', 'warning');
    return undefined;
  }
  const blocker = generationBlocker(root);
  if (blocker === 'architecture') {
    await host.report('Check and confirm the architecture first, then generate again.', 'warning');
    await reviewArchitecture(host);
    return undefined;
  }
  if (blocker === 'questions') {
    await answerClarifications(host);
    if (generationBlocker(root)) return undefined;
  }
  // Start from what the requirements talk about and what has no test case yet.
  const linked = new Set(readRequirements(root).flatMap((r) => r.symbols));
  const covered = new Set(readPlan(root).map((c) => c.target));
  const symbols = await pickSymbols(
    'What should be tested?',
    available,
    available.filter((symbol) => linked.has(symbol) && !covered.has(symbol)),
  );
  if (!symbols?.length) return undefined;
  const categories = await vscode.window.showQuickPick(
    CATEGORIES.map((item) => ({ ...item, picked: true })),
    { title: 'Which kinds of test cases?', canPickMany: true, ignoreFocusOut: true },
  );
  if (!categories?.length) return undefined;
  return {
    workspaceRoot: root,
    inventory,
    symbols,
    categories: categories.map((item) => item.value),
    privacyMode: host.privacyMode(),
  };
}

const PREVIEW = vscode.Uri.parse('neurocode-preview:What%20is%20sent%20to%20the%20AI.md');

/** Read-only page, so closing it never asks the user to save anything. */
export class PreviewPage implements vscode.TextDocumentContentProvider, vscode.Disposable {
  private static text = '';
  private static readonly change = new vscode.EventEmitter<vscode.Uri>();
  private readonly registration = vscode.workspace.registerTextDocumentContentProvider(
    PREVIEW.scheme,
    this,
  );
  readonly onDidChange = PreviewPage.change.event;

  provideTextDocumentContent(): string {
    return PreviewPage.text;
  }

  dispose(): void {
    this.registration.dispose();
  }

  static async show(text: string): Promise<void> {
    PreviewPage.text = text;
    PreviewPage.change.fire(PREVIEW);
    const document = await vscode.workspace.openTextDocument(PREVIEW);
    await vscode.window.showTextDocument(document, { preview: true });
  }
}

function showPreview(options: GenerationOptions): Promise<void> {
  const requests = previewRequests(options);
  return PreviewPage.show(
    [
      '# What NeuroCode would send',
      'This is the exact text. Passwords and keys are already hidden. Nothing has been sent yet.',
      'Afterwards NeuroCode may send the proposed test cases back once, to correct them and to compare them with your requirements.',
      ...requests.map(
        (text, index) => `---\n\n# Message ${index + 1} of ${requests.length}\n\n${text}`,
      ),
    ].join('\n\n'),
  );
}

export async function previewPayload(host: FlowHost): Promise<void> {
  const options = await askWhatToTest(host);
  if (options) await showPreview(options);
}

export async function generateTestCases(host: FlowHost): Promise<void> {
  const options = await askWhatToTest(host);
  if (!options) return;
  const provider = await host.createProvider();
  if (!provider) {
    await host.report('Choose an AI model first, then generate again.', 'warning');
    await host.configureProvider();
    return;
  }

  const selected = new Set(options.symbols);
  const linked = readRequirements(options.workspaceRoot).filter((r) =>
    r.symbols.some((s) => selected.has(s)),
  );
  if (linked.length === 0) {
    const choice = await vscode.window.showWarningMessage(
      'No requirement describes the parts you chose.',
      {
        modal: true,
        detail:
          'The AI would have to guess what the right results are. Adding a requirement first gives better test cases.',
      },
      'Generate anyway',
    );
    if (!choice) return;
  }
  const target = host.providerTarget();
  if (target.mode === 'cloud') {
    const what = options.privacyMode
      ? 'Only names, types and requirements are sent, not your source code.'
      : 'Passwords and keys are hidden first.';
    const parts = `${count(options.symbols.length, 'part')} of your code`;
    const content =
      linked.length > 0 ? `${parts} and ${count(linked.length, 'requirement')}` : parts;
    const question = `Send ${content} to ${hostOf(target.baseUrl) ?? target.baseUrl}?`;
    const show = 'Show me what is sent';
    let choice: string | undefined = await vscode.window.showWarningMessage(
      question,
      { modal: true, detail: what },
      'Send',
      show,
    );
    if (choice === show) {
      await showPreview(options);
      // Stays open while the user reads the page below it.
      choice = await vscode.window.showQuickPick(['Send', 'Do not send'], {
        title: question,
        ignoreFocusOut: true,
      });
    }
    if (choice !== 'Send') return;
  }

  // The dashboard shows the progress, the Stop button and then the result.
  await vscode.commands.executeCommand('neurocode.openDashboard');
  await host.whileBusy('Writing test cases…', async ({ signal, update }) => {
    try {
      const result = await runGeneration({
        ...options,
        provider,
        signal,
        onProgress: (done, total) => update(`Writing test cases… part ${done} of ${total} done`),
      });
      const notes = [`${count(result.cases.length, 'new test case')} to review.`];
      const doubtful = result.cases.filter((c) => c.unverified).length;
      if (doubtful > 0) notes.push(`${doubtful} marked for a careful look.`);
      if (result.merged > 0) notes.push(`${count(result.merged, 'duplicate')} removed.`);
      if (result.discarded.length > 0) {
        notes.push(`${count(result.discarded.length, 'incomplete answer')} thrown away.`);
      }
      if (result.contradictionCheck === 'failed') {
        notes.push('The check against your requirements did not run.');
      }
      if (result.failedBatches.length > 0) {
        notes.push(`Some parts failed: ${result.failedBatches.map(plainFailure).join(' ')}`);
      }
      const trouble = result.failedBatches.length > 0 || result.contradictionCheck === 'failed';
      if (result.cases.length > 0) host.show('cases');
      const kind = result.cases.length === 0 ? 'error' : trouble ? 'warning' : 'success';
      await host.report(notes.join(' '), kind);
    } catch (err) {
      const message = (err as Error).message;
      if (message === 'Cancelled.') await host.report('Stopped. Nothing was saved.');
      else await host.report(`No test cases were written. ${message}`, 'error');
    }
  });
}

/** `src/a.ts#one, src/a.ts#two: reason` → `one, two: reason`. */
function plainFailure(text: string): string {
  const at = text.indexOf(': ');
  const names = text
    .slice(0, at)
    .split(', ')
    .map((symbol) => splitSymbol(symbol).name)
    .join(', ');
  return `${names}: ${text.slice(at + 2)}`;
}
