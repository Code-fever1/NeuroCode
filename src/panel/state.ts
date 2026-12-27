import { WorkspaceDetection } from '../scanner/detectProjectType';
import { Inventory } from '../scanner/webScanner';
import { inventoryCounts } from '../scanner/inventory';
import {
  DashboardArchitecture,
  DashboardCase,
  DashboardState,
  DashboardView,
  PRIVACY_NOTE,
} from '../shared/dashboard';
import { formatStatusBar } from '../extension/statusText';
import { PipelineStatus } from '../shared/dashboard';

export function buildDashboardState(input: {
  status: PipelineStatus;
  failures?: number;
  view: DashboardView;
  notice?: string;
  providerMode: 'cloud' | 'local';
  baseUrl: string;
  model: string;
  keyConfigured: boolean;
  detection?: WorkspaceDetection;
  inventory?: Inventory;
  architecture?: DashboardArchitecture;
  requirements?: DashboardState['requirements'];
  cases?: DashboardCase[];
}): DashboardState {
  return {
    statusLabel: formatStatusBar(input.status, input.failures ?? 0),
    view: input.view,
    notice: input.notice,
    provider: {
      mode: input.providerMode,
      baseUrl: input.baseUrl,
      model: input.model,
      keyConfigured: input.keyConfigured,
    },
    projects: (input.detection?.projects ?? []).map((project) => ({
      root: project.root,
      types: project.types,
      evidence: project.evidence.map((item) => item.detail),
      warnings: project.warnings,
    })),
    inventory: input.inventory ? inventoryCounts(input.inventory) : undefined,
    privacyNote: PRIVACY_NOTE,
    architecture: input.architecture,
    requirements: input.requirements ?? { total: 0, openQuestions: 0 },
    cases: input.cases ?? [],
  };
}
