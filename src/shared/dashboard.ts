export const DASHBOARD_VIEWS = [
  'overview',
  'inventory',
  'architecture',
  'cases',
  'provider',
] as const;

export type DashboardView = (typeof DASHBOARD_VIEWS)[number];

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
  endpoints: number;
}

export interface DashboardArchitecture {
  confirmed: boolean;
  errors: string[];
  units: number;
  integrations: number;
  unverified: string[];
  notInFile: string[];
  uncovered: string[];
}

export interface DashboardCase {
  id: string;
  title: string;
  category: string;
  target: string;
  expected: string;
  requirements: string[];
  status: string;
  expectedConfirmed: boolean;
  warning?: string;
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
  architecture?: DashboardArchitecture;
  requirements: { total: number; openQuestions: number };
  cases: DashboardCase[];
}

export const PRIVACY_NOTE =
  'API keys stay in VS Code Secret Storage. Scanning is local. Generating test cases sends the selected source snippets and requirements to the configured model, with secrets redacted; a cloud model asks you first.';
