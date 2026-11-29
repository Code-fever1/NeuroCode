export type DashboardView = 'overview' | 'inventory' | 'provider';

export type PipelineStatus = 'Idle' | 'Scanning' | 'Generating' | 'Running' | 'Completed';

export interface DashboardProject {
  root: string;
  types: string[];
  evidence: string[];
  warnings: string[];
}

export interface DashboardInventorySummary {
  routes: number;
  forms: number;
  fields: number;
  navigation: number;
  units: number;
  skipped: number;
}

export interface DashboardState {
  statusLabel: string;
  view: DashboardView;
  notice?: string;
  provider: {
    mode: 'cloud' | 'local';
    baseUrl: string;
    model: string;
    keyConfigured: boolean;
  };
  projects: DashboardProject[];
  inventory?: DashboardInventorySummary;
  privacyNote: string;
}

export const PRIVACY_NOTE =
  'API keys stay in VS Code Secret Storage and are not written to settings. Scanning is local. Test generation, which can send project data to an LLM, is Sprint 6. Until then NeuroCode does not send source code anywhere.';
