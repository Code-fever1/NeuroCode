import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { confirmExpected, readPlan, savePlan } from '../generation/plans';
import { generationBlocker, runGeneration, selectableSymbols } from '../generation/pipeline';
import {
  addRequirements,
  answerQuestion,
  linkByName,
  parseRequirementDocument,
  pendingQuestions,
  readRequirements,
  saveRequirements,
} from '../requirements/requirements';
import { reviewArchitecture } from './architectureFlow';
import { FlowHost } from './host';

function pickSymbols(title: string, symbols: string[], picked: string[] = []) {
  return vscode.window.showQuickPick(
    symbols.map((label) => ({ label, picked: picked.includes(label) })),
    { title, canPickMany: true, ignoreFocusOut: true },
  );
}

export async function addRequirement(host: FlowHost): Promise<void> {
  const root = host.workspaceRoot;
  const inventory = host.currentInventory();
  if (!root || !inventory) {
    void vscode.window.showWarningMessage('NeuroCode: scan the project first.');
    return;
  }
  const text = await vscode.window.showInputBox({
    title: 'Requirement',
    prompt: 'State the behaviour, for example: validateUsername rejects more than 20 characters.',
    ignoreFocusOut: true,
  });
  if (!text?.trim()) return;
  const picked = await pickSymbols(
    'Which elements does it apply to?',
    selectableSymbols(inventory),
    linkByName(text, inventory),
  );
  if (!picked) return;
  saveRequirements(
    root,
    addRequirements(readRequirements(root), [text], inventory, 'text', {
      symbols: picked.map((item) => item.label),
    }),
  );
  await host.report('Requirement saved.');
  await answerClarifications(host);
}

export async function attachRequirements(host: FlowHost): Promise<void> {
  const root = host.workspaceRoot;
  const inventory = host.currentInventory();
  if (!root || !inventory) {
    void vscode.window.showWarningMessage('NeuroCode: scan the project first.');
    return;
  }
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
  await host.report(`${after.length - before.length} requirements added from the document.`);
  await answerClarifications(host);
}

export async function answerClarifications(host: FlowHost): Promise<void> {
  const root = host.workspaceRoot;
  const inventory = host.currentInventory();
  if (!root || !inventory) return;
  for (const { id, question } of pendingQuestions(readRequirements(root))) {
    const requirement = readRequirements(root).find((r) => r.id === id)!;
    let symbols: string[] | undefined;
    let answer: string | undefined;
    if (question.startsWith('Which function')) {
      const picked = await pickSymbols(`${id}: ${requirement.text}`, selectableSymbols(inventory));
      symbols = picked?.map((item) => item.label);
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
  await host.report(`${pendingQuestions(readRequirements(root)).length} questions open.`);
}

export async function generateTestCases(host: FlowHost): Promise<void> {
  const root = host.workspaceRoot;
  const inventory = host.currentInventory();
  if (!root || !inventory || selectableSymbols(inventory).length === 0) {
    void vscode.window.showWarningMessage('NeuroCode: scan a project with testable code first.');
    return;
  }
  const blocker = generationBlocker(root);
  if (blocker === 'architecture') {
    await host.report('Generation waits until you confirm the architecture file.');
    await reviewArchitecture(host);
    return;
  }
  if (blocker === 'questions') {
    await answerClarifications(host);
    if (generationBlocker(root)) return;
  }
  const provider = await host.createProvider();
  if (!provider) {
    await host.report('No API key is stored. Opening Configure LLM Provider.');
    await host.configureProvider();
    return;
  }
  const picked = await pickSymbols('Elements to test', selectableSymbols(inventory));
  if (!picked?.length) return;
  const symbols = picked.map((item) => item.label);
  const categories = await vscode.window.showQuickPick(
    (['positive', 'negative', 'boundary'] as const).map((label) => ({ label, picked: true })),
    { title: 'Unit test categories', canPickMany: true, ignoreFocusOut: true },
  );
  if (!categories?.length) return;

  const linked = readRequirements(root).some((r) => r.symbols.some((s) => symbols.includes(s)));
  if (!linked) {
    const choice = await vscode.window.showWarningMessage(
      'No requirement is linked to the selected elements, so expected results would be guesses.',
      { modal: true },
      'Generate anyway',
    );
    if (!choice) return;
  }
  const target = host.providerTarget();
  if (target.mode === 'cloud') {
    const choice = await vscode.window.showWarningMessage(
      `Source snippets and requirements for ${symbols.length} elements will be sent to ${target.baseUrl}. Secrets are redacted.`,
      { modal: true },
      'Send',
    );
    if (!choice) return;
  }

  host.setBusy(true);
  try {
    const result = await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: 'NeuroCode: generating' },
      (progress) =>
        runGeneration({
          workspaceRoot: root,
          inventory,
          provider,
          symbols,
          categories: categories.map((item) => item.label),
          onProgress: (done, total) => progress.report({ message: `batch ${done} of ${total}` }),
        }),
    );
    const notes = [
      `${result.cases.length} proposed cases`,
      `${result.cases.filter((c) => c.unverified).length} unverified`,
      `${result.merged} duplicates merged`,
      `${result.discarded.length} discarded`,
    ];
    if (result.failedBatches.length > 0) notes.push(`failed: ${result.failedBatches.join(' | ')}`);
    if (result.contradictionCheck === 'failed') notes.push('contradiction check did not run');
    await host.report(`${notes.join(', ')}.`);
  } catch (err) {
    await host.report(`Generation failed. ${(err as Error).message}`);
  } finally {
    host.setBusy(false);
  }
}

export async function confirmExpectedOutput(host: FlowHost, id: string): Promise<void> {
  if (!host.workspaceRoot) return;
  savePlan(host.workspaceRoot, confirmExpected(readPlan(host.workspaceRoot), id));
  await host.report(`Expected output of ${id} confirmed. Approval arrives with review (US-11).`);
}
