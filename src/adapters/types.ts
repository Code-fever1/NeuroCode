import { Inventory } from '../scanner/webScanner';

export interface ScanContext {
  workspaceRoot: string;
  projectRoot: string;
  types: readonly string[];
}

export interface ContextOptions {
  /** Privacy mode: names, types and structure only, no source code (FR-49). */
  withoutSource?: boolean;
}

export interface ElementContext {
  symbol: string;
  kind: string;
  description: string;
}

/**
 * Project-type support (FR-27, US-34). Register an adapter to add a project type;
 * the scanner, generator and session do not change.
 */
export interface ExecutionAdapter {
  readonly id: string;
  detect(types: readonly string[]): boolean;
  scan(context: ScanContext): Inventory;
  buildContext(
    workspaceRoot: string,
    inventory: Inventory,
    symbol: string,
    options?: ContextOptions,
  ): ElementContext | undefined;
  execute(approvedCaseIds: readonly string[]): Promise<never>;
}
