export type DashboardView = 'overview' | 'inventory' | 'architecture' | 'cases' | 'provider';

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
  projects: Array<{
    root: string;
    types: string[];
    evidence: string[];
    warnings: string[];
  }>;
  inventory?: {
    routes: number;
    forms: number;
    fields: number;
    navigation: number;
    units: number;
    skipped: number;
    endpoints: number;
  };
  architecture?: {
    confirmed: boolean;
    errors: string[];
    units: number;
    integrations: number;
    unverified: string[];
    notInFile: string[];
    uncovered: string[];
  };
  requirements: { total: number; openQuestions: number };
  cases: Array<{
    id: string;
    title: string;
    category: string;
    target: string;
    expected: string;
    requirements: string[];
    status: string;
    expectedConfirmed: boolean;
    warning?: string;
  }>;
  privacyNote: string;
}
