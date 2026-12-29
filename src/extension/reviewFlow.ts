import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vscode from 'vscode';
import {
  addCase,
  approveReady,
  confirmExpected,
  duplicateCase,
  editCase,
  readPlan,
  removeCase,
  savePlan,
  setCaseStatus,
  TestCase,
} from '../generation/plans';
import { CaseEdit, CaseStatus } from '../shared/dashboard';
import { count } from '../shared/describe';
import { FlowHost } from './host';

type Outcome = { ok: true; cases: TestCase[] } | { ok: false; message: string };

/** Saves a change to the plan, or says why it was refused (US-11, US-12). */
async function apply(
  host: FlowHost,
  change: (cases: TestCase[]) => Outcome,
  done: string,
): Promise<void> {
  if (!host.workspaceRoot) return;
  const outcome = change(readPlan(host.workspaceRoot));
  if (!outcome.ok) {
    await host.report(outcome.message, 'warning');
    return;
  }
  savePlan(host.workspaceRoot, outcome.cases);
  await host.report(done, 'success');
}

export const confirmExpectedResult = (host: FlowHost, id: string) =>
  apply(
    host,
    (cases) => ({ ok: true, cases: confirmExpected(cases, id) }),
    `${id}: expected result confirmed. You can approve it now.`,
  );

const STATUS_TEXT: Record<CaseStatus, string> = {
  approved: 'approved',
  rejected: 'rejected',
  proposed: 'moved back to review',
};

export const changeStatus = (host: FlowHost, id: string, status: CaseStatus) =>
  apply(host, (cases) => setCaseStatus(cases, id, status), `${id} ${STATUS_TEXT[status]}.`);

export const saveEdit = (host: FlowHost, id: string, edit: CaseEdit) =>
  apply(host, (cases) => editCase(cases, id, edit), `${id} saved.`);

export const createCase = (host: FlowHost, target: string, edit: CaseEdit) =>
  apply(host, (cases) => addCase(cases, target, edit), 'Test case added.');

export const copyCase = (host: FlowHost, id: string) =>
  apply(host, (cases) => duplicateCase(cases, id), `${id} copied.`);

export async function deleteCase(host: FlowHost, id: string): Promise<void> {
  const choice = await vscode.window.showWarningMessage(
    `Delete ${id}?`,
    { modal: true, detail: 'This cannot be undone. Reject it instead to keep it in the list.' },
    'Delete',
  );
  if (!choice) return;
  await apply(host, (cases) => ({ ok: true, cases: removeCase(cases, id) }), `${id} deleted.`);
}

export async function approveAllReady(host: FlowHost): Promise<void> {
  if (!host.workspaceRoot) return;
  const { cases, approved } = approveReady(readPlan(host.workspaceRoot));
  if (approved === 0) {
    await host.report('Confirm the expected result of at least one case first.', 'warning');
    return;
  }
  savePlan(host.workspaceRoot, cases);
  await host.report(`${count(approved, 'test case')} approved.`, 'success');
}

/** Opens a file only when it really is inside the open folder. */
export async function openSource(host: FlowHost, file: string, line: number): Promise<void> {
  const root = host.workspaceRoot;
  if (!root) return;
  const full = path.resolve(root, file);
  if (!full.startsWith(path.resolve(root) + path.sep) || !fs.existsSync(full)) {
    await host.report(`${file} was not found. Scan the project again.`, 'warning');
    return;
  }
  const position = new vscode.Position(Math.max(0, line - 1), 0);
  await vscode.window.showTextDocument(vscode.Uri.file(full), {
    selection: new vscode.Range(position, position),
    viewColumn: vscode.ViewColumn.Beside,
  });
}
