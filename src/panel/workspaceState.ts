import * as fs from 'node:fs';
import {
  architecturePath,
  isArchitectureConfirmed,
  loadArchitecture,
} from '../architecture/architectureFile';
import { architectureReport, selectableSymbols } from '../generation/pipeline';
import { readPlan } from '../generation/plans';
import { pendingQuestions, readRequirements } from '../requirements/requirements';
import { endpointSymbol } from '../scanner/apiTypes';
import { Inventory } from '../scanner/webScanner';
import { splitSymbol } from '../shared/describe';
import { DashboardArchitecture, DashboardCase, DashboardItem } from '../shared/dashboard';

/** Reads the `.neurocode/` files that the dashboard summarises. */
export function workspaceSummary(workspaceRoot: string, inventory: Inventory | undefined) {
  const requirements = readRequirements(workspaceRoot);
  const plan = readPlan(workspaceRoot);
  let architecture: DashboardArchitecture | undefined;
  if (fs.existsSync(architecturePath(workspaceRoot))) {
    const loaded = loadArchitecture(workspaceRoot);
    const report = inventory && architectureReport(workspaceRoot, inventory, plan);
    // The report names entries by id, which means nothing to a reader.
    const unitName = (id: string) => loaded.file?.units.find((u) => u.id === id)?.symbol ?? id;
    const chain = (id: string) =>
      loaded.file?.integrations
        .find((i) => i.id === id)
        ?.modules.map((module) => splitSymbol(unitName(module)).name)
        .join(' → ') ?? id;
    architecture = {
      confirmed: isArchitectureConfirmed(workspaceRoot),
      errors: loaded.errors,
      units: loaded.file?.units.length ?? 0,
      integrations: loaded.file?.integrations.length ?? 0,
      features: (loaded.file?.features ?? []).map((feature) => ({
        name: feature.name,
        parts: loaded.file!.units.filter((u) => u.feature === feature.id).map((u) => u.symbol),
      })),
      connections: (loaded.file?.integrations ?? []).map((i) => i.modules.map(unitName)),
      unverified: report
        ? [...report.unverifiedUnits.map(unitName), ...report.unverifiedIntegrations.map(chain)]
        : [],
      notInFile: report?.notInArchitectureFile ?? [],
      uncovered: report
        ? [...report.uncoveredUnits.map(unitName), ...report.uncoveredIntegrations.map(chain)]
        : [],
    };
  }
  const cases: DashboardCase[] = plan.map((c) => ({
    id: c.id,
    title: c.title,
    category: c.category,
    priority: c.priority,
    target: c.target,
    inputs: c.inputs,
    expected: c.expected,
    rationale: c.rationale,
    requirements: c.requirements ?? [],
    status: c.status,
    provenance: c.provenance,
    expectedConfirmed: Boolean(c.expectedConfirmed),
    warning: c.contradiction
      ? `This may contradict a requirement: ${c.contradiction} Edit the expected result or reject the case.`
      : c.unverified
        ? `Check this one carefully. ${c.unverifiedReason ?? ''}`.trim()
        : undefined,
  }));
  const open = pendingQuestions(requirements);
  return {
    architecture,
    requirements: {
      total: requirements.length,
      openQuestions: open.length,
      list: requirements.map((r) => ({
        id: r.id,
        text: r.text,
        symbols: r.symbols,
        openQuestions: open.filter((q) => q.id === r.id).length,
      })),
    },
    cases,
    items: inventory ? inventoryItems(inventory) : [],
    elements: inventory ? selectableSymbols(inventory) : [],
  };
}

function inventoryItems(inventory: Inventory): DashboardItem[] {
  return [
    ...inventory.routes.map((route) => {
      const fields = inventory.forms
        .filter((form) => form.file === route.file)
        .reduce((total, form) => total + form.fields.length, 0);
      return {
        group: 'Pages' as const,
        label: route.path,
        detail: fields > 0 ? `${fields} form field${fields === 1 ? '' : 's'}` : '',
        file: route.file,
        line: route.line,
      };
    }),
    ...inventory.endpoints.map((endpoint) => ({
      group: 'API endpoints' as const,
      label: endpointSymbol(endpoint),
      detail: endpoint.unresolved ?? endpoint.handler?.split('#').pop() ?? '',
      file: endpoint.file,
      line: endpoint.line,
    })),
    ...inventory.units.map((unit) => ({
      group: 'Functions' as const,
      label: unit.name,
      detail: unit.kind,
      file: unit.file,
      line: unit.line,
    })),
    ...inventory.skipped.map((file) => ({
      group: 'Skipped files' as const,
      label: file.file,
      detail: file.message,
      file: file.file,
      line: file.line,
    })),
  ];
}
