import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vscode from 'vscode';
import {
  architecturePath,
  confirmArchitecture,
  generateArchitecture,
  loadArchitecture,
  outlinePath,
  parseOutline,
  readProjectDetails,
  saveArchitecture,
  saveProjectDetails,
} from '../architecture/architectureFile';
import { architectureReport } from '../generation/pipeline';
import { FlowHost } from './host';

/**
 * Makes sure an architecture file exists (supplied, from an outline, or generated from the
 * scan) and returns what the user still has to know about it.
 */
export function prepareArchitecture(host: FlowHost): { ok: boolean; message: string } {
  const root = host.workspaceRoot;
  const inventory = host.currentInventory();
  if (!root || !inventory) return { ok: false, message: 'Scan the project first.' };
  const loaded = loadArchitecture(root);
  if (loaded.errors.length > 0) {
    return { ok: false, message: `Fix architecture.json: ${loaded.errors.join('; ')}` };
  }
  if (!loaded.file) {
    const outline = outlinePath(root);
    const file = fs.existsSync(outline)
      ? parseOutline(fs.readFileSync(outline, 'utf8'))
      : generateArchitecture(inventory);
    saveArchitecture(root, file);
  } else if (loaded.file.units.length === 0 && loaded.file.features.length > 0) {
    // Only a feature list was supplied: derive the units from the scan.
    saveArchitecture(root, generateArchitecture(inventory, loaded.file.features));
  }
  const report = architectureReport(root, inventory)!;
  return {
    ok: true,
    message: [
      `Architecture file: ${report.unverifiedUnits.length} unverified units`,
      `${report.unverifiedIntegrations.length} unverified integrations`,
      `${report.notInArchitectureFile.length} units not in the file`,
      `${report.uncoveredUnits.length + report.uncoveredIntegrations.length} uncovered entries.`,
    ].join(', '),
  };
}

export async function reviewArchitecture(host: FlowHost): Promise<void> {
  const prepared = prepareArchitecture(host);
  if (!prepared.ok) {
    void vscode.window.showWarningMessage(`NeuroCode: ${prepared.message}`);
    if (!host.workspaceRoot || !fs.existsSync(architecturePath(host.workspaceRoot))) return;
  }
  const document = await vscode.workspace.openTextDocument(architecturePath(host.workspaceRoot!));
  await vscode.window.showTextDocument(document, { preview: false });
  await host.report(prepared.message);
  if (!prepared.ok) return;
  void vscode.window
    .showInformationMessage(`NeuroCode: ${prepared.message} Review it, then confirm.`, 'Confirm')
    .then((choice) => (choice ? confirmCurrentArchitecture(host) : undefined));
}

export async function confirmCurrentArchitecture(host: FlowHost): Promise<void> {
  const root = host.workspaceRoot;
  if (!root) return;
  try {
    confirmArchitecture(root, path.basename(root));
    await host.report('Architecture file confirmed.');
  } catch (err) {
    void vscode.window.showWarningMessage(`NeuroCode: ${(err as Error).message}`);
  }
}

export async function recordProjectDetails(host: FlowHost): Promise<void> {
  const root = host.workspaceRoot;
  if (!root) return;
  const current = readProjectDetails(root);
  const ask = (title: string, value: string) =>
    vscode.window.showInputBox({ title, value, ignoreFocusOut: true });
  const list = (value: string) =>
    value
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
  const name = await ask('Project name', current?.projectName ?? path.basename(root));
  if (name === undefined) return;
  const features = await ask('Features (comma separated)', current?.features.join(', ') ?? '');
  if (features === undefined) return;
  const modules = await ask('Modules (comma separated)', current?.modules.join(', ') ?? '');
  if (modules === undefined) return;
  const constraints = await ask(
    'Constraints (comma separated)',
    current?.constraints.join(', ') ?? '',
  );
  if (constraints === undefined) return;
  saveProjectDetails(root, {
    ...current,
    projectName: name,
    features: list(features),
    modules: list(modules),
    constraints: list(constraints),
  });
  await host.report('Project details saved to .neurocode/project.json.');
}
