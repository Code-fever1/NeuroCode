import { LlmProvider } from '../llm/types';
import { Inventory } from '../scanner/webScanner';
import { DashboardView, NoticeKind } from '../shared/dashboard';

/** What the command flows need from the session. */
export interface FlowHost {
  readonly workspaceRoot: string | undefined;
  currentInventory(): Inventory | undefined;
  createProvider(): Promise<LlmProvider | undefined>;
  providerTarget(): { mode: 'cloud' | 'local'; baseUrl: string; model: string };
  privacyMode(): boolean;
  configureProvider(): Promise<void>;
  rescan(): Promise<void>;
  /** Runs one piece of work at a time. Returns false when something else is still running. */
  whileBusy(label: string, work: (busy: BusyControl) => Promise<void>): Promise<boolean>;
  /** Opens one of the dashboard tabs. */
  show(view: DashboardView): void;
  /** `quiet` updates the dashboard only, for callers that show their own message. */
  report(text: string, kind?: NoticeKind, quiet?: boolean): Promise<void>;
}

export interface BusyControl {
  signal: AbortSignal;
  update(label: string): void;
}
