export const DASHBOARD_VIEWS = [
  'overview',
  'inventory',
  'architecture',
  'requirements',
  'cases',
  'provider',
] as const;

export type DashboardView = (typeof DASHBOARD_VIEWS)[number];

export type PipelineStatus = 'Idle' | 'Scanning' | 'Generating' | 'Running' | 'Completed';

export type NoticeKind = 'info' | 'success' | 'warning' | 'error';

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

export type InventoryGroup = 'Pages' | 'API endpoints' | 'Functions' | 'Skipped files';

/** One row of the "Code found" tab. Selecting it opens the source line. */
export interface DashboardItem {
  group: InventoryGroup;
  label: string;
  detail: string;
  file: string;
  line: number;
}

export interface DashboardArchitecture {
  confirmed: boolean;
  errors: string[];
  units: number;
  integrations: number;
  /** The parts of the project, grouped by feature. */
  features: Array<{ name: string; parts: string[] }>;
  /** Parts that work together, in the order they call each other. */
  connections: string[][];
  unverified: string[];
  notInFile: string[];
  uncovered: string[];
}

export interface DashboardRequirement {
  id: string;
  text: string;
  symbols: string[];
  openQuestions: number;
}

export type CaseStatus = 'proposed' | 'approved' | 'rejected';
export type CaseCategory = 'positive' | 'negative' | 'boundary' | 'integration';
export type CasePriority = 'high' | 'medium' | 'low';

export interface DashboardCase {
  id: string;
  title: string;
  category: CaseCategory;
  priority: CasePriority;
  target: string;
  inputs: unknown[];
  expected: Record<string, unknown>;
  rationale: string;
  requirements: string[];
  status: CaseStatus;
  provenance: 'ai-generated' | 'ai-generated-edited' | 'user-created';
  expectedConfirmed: boolean;
  warning?: string;
}

/** What the edit form sends back. The extension validates it again. */
export interface CaseEdit {
  title: string;
  category: CaseCategory;
  priority: CasePriority;
  inputs: unknown[];
  expected: Record<string, unknown>;
}

export interface DashboardState {
  statusLabel: string;
  view: DashboardView;
  /** Set while work is running. */
  busy?: { label: string; canCancel: boolean };
  notice?: { kind: NoticeKind; text: string };
  provider: {
    mode: 'cloud' | 'local';
    baseUrl: string;
    model: string;
    keyConfigured: boolean;
    privacyMode: boolean;
  };
  projects: DashboardProject[];
  inventory?: DashboardInventorySummary;
  items: DashboardItem[];
  /** Everything a test case can be written for. */
  elements: string[];
  privacyNote: string;
  architecture?: DashboardArchitecture;
  requirements: { total: number; openQuestions: number; list: DashboardRequirement[] };
  cases: DashboardCase[];
}

export const PRIVACY_NOTE =
  'Your code is scanned on this computer. Only when you generate test cases are the parts you choose sent to the AI model, with passwords and keys hidden first. Your API key is kept in VS Code Secret Storage.';
