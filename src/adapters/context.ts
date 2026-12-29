import * as fs from 'node:fs';
import * as path from 'node:path';
import { endpointSymbol } from '../scanner/apiTypes';
import { Inventory } from '../scanner/webScanner';
import { ContextOptions, ElementContext } from './types';

const MAX_SNIPPET_LINES = 60;

/** The facts about one inventory element that generation is allowed to rely on. */
export function elementContext(
  workspaceRoot: string,
  inventory: Inventory,
  symbol: string,
  options: ContextOptions = {},
): ElementContext | undefined {
  const unit = inventory.units.find((item) => item.symbol === symbol);
  if (unit) {
    const forms = inventory.forms.filter((form) => form.file === unit.file);
    const lines = [
      `signature: ${unit.signature}`,
      forms.length > 0 ? `form fields: ${JSON.stringify(forms.flatMap((f) => f.fields))}` : '',
      ...(options.withoutSource
        ? ['The source code is withheld by the user. Rely on the signature and requirements.']
        : ['source:', snippet(workspaceRoot, unit.file, unit.line)]),
    ];
    return { symbol, kind: unit.kind, description: lines.filter(Boolean).join('\n') };
  }
  const endpoint = inventory.endpoints.find((item) => endpointSymbol(item) === symbol);
  if (!endpoint) return undefined;
  const { parameters, requestBody, responses, security, handler, services } = endpoint;
  return {
    symbol,
    kind: 'endpoint',
    description: JSON.stringify({
      parameters,
      requestBody,
      responses,
      security,
      handler,
      services,
    }),
  };
}

/** Source from the declaration line to the end of its outermost block. */
export function snippet(workspaceRoot: string, file: string, line: number): string {
  const full = path.join(workspaceRoot, file);
  if (!fs.existsSync(full)) return '';
  const lines = fs
    .readFileSync(full, 'utf8')
    .split('\n')
    .slice(Math.max(0, line - 1));
  const result: string[] = [];
  let depth = 0;
  let opened = false;
  for (const text of lines.slice(0, MAX_SNIPPET_LINES)) {
    result.push(text);
    for (const character of text) {
      if (character === '{') {
        depth += 1;
        opened = true;
      } else if (character === '}') {
        depth -= 1;
      }
    }
    if ((opened && depth <= 0) || (!opened && text.trimEnd().endsWith(';'))) break;
  }
  return result.join('\n');
}
