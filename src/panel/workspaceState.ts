import {
  architecturePath,
  isArchitectureConfirmed,
  loadArchitecture,
} from '../architecture/architectureFile';
import { approvalBlocker, readPlan } from '../generation/plans';
import { architectureReport } from '../generation/pipeline';
import { pendingQuestions, readRequirements } from '../requirements/requirements';
import { Inventory } from '../scanner/webScanner';
import { DashboardArchitecture, DashboardCase } from '../shared/dashboard';
import * as fs from 'node:fs';

/** Reads the `.neurocode/` files that the dashboard summarises. */
export function workspaceSummary(workspaceRoot: string, inventory: Inventory | undefined) {
  const requirements = readRequirements(workspaceRoot);
  const plan = readPlan(workspaceRoot);
  let architecture: DashboardArchitecture | undefined;
  if (fs.existsSync(architecturePath(workspaceRoot))) {
    const loaded = loadArchitecture(workspaceRoot);
    const report = inventory && architectureReport(workspaceRoot, inventory, plan);
    architecture = {
      confirmed: isArchitectureConfirmed(workspaceRoot),
      errors: loaded.errors,
      units: loaded.file?.units.length ?? 0,
      integrations: loaded.file?.integrations.length ?? 0,
      unverified: report ? [...report.unverifiedUnits, ...report.unverifiedIntegrations] : [],
      notInFile: report?.notInArchitectureFile ?? [],
      uncovered: report ? [...report.uncoveredUnits, ...report.uncoveredIntegrations] : [],
    };
  }
  const cases: DashboardCase[] = plan.map((c) => ({
    id: c.id,
    title: c.title,
    category: c.category,
    target: c.target,
    expected: JSON.stringify(c.expected),
    requirements: c.requirements ?? [],
    status: c.status,
    expectedConfirmed: Boolean(c.expectedConfirmed),
    warning: c.contradiction
      ? approvalBlocker(c)
      : c.unverified
        ? `Unverified. ${c.unverifiedReason ?? ''}`
        : undefined,
  }));
  return {
    architecture,
    requirements: {
      total: requirements.length,
      openQuestions: pendingQuestions(requirements).length,
    },
    cases,
  };
}
