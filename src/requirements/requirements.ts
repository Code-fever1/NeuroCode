import { endpointSymbol } from '../scanner/apiTypes';
import { Inventory } from '../scanner/webScanner';
import { readJson, storePath, writeJson } from '../storage/jsonStore';

export interface Clarification {
  question: string;
  answer?: string;
}

export interface Requirement {
  id: string;
  text: string;
  source: 'text' | 'document';
  document?: string;
  symbols: string[];
  clarifications: Clarification[];
}

const VAGUE =
  /\b(properly|correct(?:ly)?|appropriate(?:ly)?|valid|invalid|fast|quickly|secure(?:ly)?|user[- ]friendly|good|nice|etc|and so on|some|suitable|reasonabl[ey])\b/i;
const BEHAVIOUR =
  /\b(shall|should|must|will|returns?|rejects?|accepts?|shows?|displays?|throws?|responds?|creates?|saves?|is|are|cannot|can)\b|[<>=]|\d/i;
const SPECIFIC = /\d|"[^"]+"|'[^']+'|\b(true|false|null|undefined|empty|error)\b/i;

export const requirementsPath = (root: string) => storePath(root, 'requirements.json');

export function readRequirements(workspaceRoot: string): Requirement[] {
  try {
    return (
      readJson<{ requirements: Requirement[] }>(requirementsPath(workspaceRoot))?.requirements ?? []
    );
  } catch {
    return [];
  }
}

export function saveRequirements(workspaceRoot: string, requirements: Requirement[]): void {
  writeJson(requirementsPath(workspaceRoot), { requirements });
}

/** Splits a Markdown or text document into one requirement per bullet, numbered item or line. */
export function parseRequirementDocument(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#') && !/^[|>`-]{3,}/.test(line))
    .map((line) => line.replace(/^([-*+]|\d+[.)]|REQ-\d+[:.)]?)\s+/i, '').trim())
    .filter((line) => line.split(/\s+/).length >= 3);
}

export function addRequirements(
  existing: readonly Requirement[],
  texts: readonly string[],
  inventory: Inventory,
  source: Requirement['source'],
  options: { symbols?: string[]; document?: string } = {},
): Requirement[] {
  let next = existing.reduce((max, r) => Math.max(max, Number(r.id.slice(4)) || 0), 0);
  const known = new Set(existing.map((r) => r.text.toLowerCase()));
  const added: Requirement[] = [];
  for (const raw of texts) {
    const text = raw.trim();
    if (!text || known.has(text.toLowerCase())) continue;
    known.add(text.toLowerCase());
    next += 1;
    const symbols = options.symbols?.length ? options.symbols : linkByName(text, inventory);
    added.push(
      withQuestions({
        id: `REQ-${String(next).padStart(2, '0')}`,
        text,
        source,
        document: options.document,
        symbols,
        clarifications: [],
      }),
    );
  }
  return [...existing, ...added];
}

/** Links a requirement to elements it names: a function, its words, or a route path. */
export function linkByName(text: string, inventory: Inventory): string[] {
  const haystack = ` ${text.toLowerCase()} `;
  const mentions = (needle: string) =>
    needle.length > 2 &&
    new RegExp(`(^|[^a-z0-9/])${escape(needle.toLowerCase())}($|[^a-z0-9/])`).test(haystack);
  const units = inventory.units
    .filter((u) => mentions(u.name) || mentions(u.name.replace(/([a-z])([A-Z])/g, '$1 $2')))
    .map((u) => u.symbol);
  const endpoints = inventory.endpoints
    .filter((e) => mentions(e.path))
    .filter((e) => {
      const verbs = haystack.match(/\b(get|post|put|patch|delete)\b/g);
      return !verbs || verbs.includes(e.method.toLowerCase());
    })
    .map(endpointSymbol);
  return [...units, ...endpoints];
}

/** Questions for requirements that are unmapped, vague or give no observable result (FR-53). */
export function questionsFor(requirement: Requirement): string[] {
  const questions: string[] = [];
  if (requirement.symbols.length === 0) {
    questions.push('Which function, hook or endpoint does this requirement apply to?');
  }
  const vague = VAGUE.exec(requirement.text)?.[0];
  if (vague && !SPECIFIC.test(requirement.text)) {
    questions.push(`What does "${vague}" mean here? State which values pass and which fail.`);
  }
  if (!BEHAVIOUR.test(requirement.text)) {
    questions.push('What result should be observed (return value, message or status)?');
  }
  return questions;
}

export function pendingQuestions(
  requirements: readonly Requirement[],
): Array<{ id: string; question: string }> {
  return requirements.flatMap((r) =>
    r.clarifications
      .filter((c) => !c.answer?.trim())
      .map((c) => ({ id: r.id, question: c.question })),
  );
}

export function answerQuestion(
  requirements: readonly Requirement[],
  id: string,
  question: string,
  answer: string,
  symbols?: string[],
): Requirement[] {
  return requirements.map((r) =>
    r.id !== id
      ? r
      : {
          ...r,
          symbols: symbols?.length ? symbols : r.symbols,
          clarifications: r.clarifications.map((c) =>
            c.question === question ? { ...c, answer: answer.trim() } : c,
          ),
        },
  );
}

function withQuestions(requirement: Requirement): Requirement {
  return {
    ...requirement,
    clarifications: questionsFor(requirement).map((question) => ({ question })),
  };
}

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
