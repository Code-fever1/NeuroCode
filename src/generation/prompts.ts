import * as fs from 'node:fs';
import * as path from 'node:path';

export type PromptName = 'unit-cases' | 'integration-cases' | 'repair' | 'contradiction-check';

/** Prompt templates are versioned files outside the code (NFR-27). */
export function loadPrompt(name: PromptName, values: Record<string, string> = {}): string {
  const file = [
    path.join(__dirname, '../../prompts', `${name}.md`),
    path.join(__dirname, '../../../prompts', `${name}.md`),
  ].find((candidate) => fs.existsSync(candidate));
  if (!file) throw new Error(`Prompt template "${name}" was not found.`);
  return fs
    .readFileSync(file, 'utf8')
    .replace(/\{\{(\w+)\}\}/g, (match, key: string) => values[key] ?? match);
}
