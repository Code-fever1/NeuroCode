export type DashboardView = 'overview' | 'inventory' | 'provider';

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
  };
  privacyNote: string;
}
