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
import { count } from '../shared/describe';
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
  const unknown = report.unverifiedUnits.length + report.unverifiedIntegrations.length;
  const missing = report.notInArchitectureFile.length;
  return {
    ok: true,
    message: [
      'This file lists the parts of your project and how they work together.',
      unknown > 0
        ? `${count(unknown, 'entry').replace('entrys', 'entries')} not found in the code.`
        : '',
      missing > 0 ? `${count(missing, 'function')} missing from the file.` : '',
    ]
      .filter(Boolean)
      .join(' '),
  };
}

/** Creates the file when there is none and leaves the review to the dashboard. */
export async function showArchitecture(host: FlowHost): Promise<void> {
  const prepared = prepareArchitecture(host);
  await host.report(
    prepared.ok
      ? 'Check that these are the parts of your project, then confirm.'
      : prepared.message,
    prepared.ok ? 'info' : 'warning',
  );
}

export async function reviewArchitecture(host: FlowHost): Promise<void> {
  const prepared = prepareArchitecture(host);
  if (!prepared.ok) {
    await host.report(prepared.message, 'warning');
    if (!host.workspaceRoot || !fs.existsSync(architecturePath(host.workspaceRoot))) return;
  }
  const document = await vscode.workspace.openTextDocument(architecturePath(host.workspaceRoot!));
  await vscode.window.showTextDocument(document, { preview: false });
  if (prepared.ok) await host.report(`${prepared.message} Check it, then confirm.`, 'info', true);
  if (!prepared.ok) return;
  void vscode.window
    .showInformationMessage(`NeuroCode: ${prepared.message} Check it, then confirm.`, 'Confirm')
    .then((choice) => (choice ? confirmCurrentArchitecture(host) : undefined));
}

export async function confirmCurrentArchitecture(host: FlowHost): Promise<void> {
  const root = host.workspaceRoot;
  if (!root) return;
  try {
    confirmArchitecture(root, path.basename(root));
    await host.report('Architecture confirmed.', 'success');
  } catch (err) {
    await host.report((err as Error).message, 'warning');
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
  await host.report('Project details saved.', 'success');
}
