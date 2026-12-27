import { LlmProvider } from '../llm/types';
import { Inventory } from '../scanner/webScanner';

/** What the command flows need from the session. */
export interface FlowHost {
  readonly workspaceRoot: string | undefined;
  currentInventory(): Inventory | undefined;
  createProvider(): Promise<LlmProvider | undefined>;
  providerTarget(): { mode: 'cloud' | 'local'; baseUrl: string };
  configureProvider(): Promise<void>;
  rescan(): Promise<void>;
  setBusy(busy: boolean): void;
  report(notice: string): Promise<void>;
}
