import { describe, expect, it } from 'vitest';
import {
  addRequirements,
  answerQuestion,
  parseRequirementDocument,
  pendingQuestions,
} from '../../src/requirements/requirements';
import { scanWebProject } from '../../src/scanner/webScanner';
import { FIXTURES } from '../helpers';

const inventory = scanWebProject(`${FIXTURES}/NC-Shop`);

describe('requirements input (US-09, FR-52, FR-53)', () => {
  it('reads one requirement per bullet or numbered line of a document', () => {
    const lines = parseRequirementDocument(
      '# Title\n\n- validateUsername rejects long names\n2) formatPrice shows two decimals\nREQ-09: The cart rejects 0 items\nshort one\n',
    );
    expect(lines).toEqual([
      'validateUsername rejects long names',
      'formatPrice shows two decimals',
      'The cart rejects 0 items',
    ]);
  });

  it('links a requirement to the element it names and asks nothing when it is exact', () => {
    const [requirement] = addRequirements(
      [],
      ['validateUsername returns false for more than 20 characters'],
      inventory,
      'text',
    );
    expect(requirement.id).toBe('REQ-01');
    expect(requirement.symbols).toEqual(['src/lib/validate.ts#validateUsername']);
    expect(requirement.clarifications).toEqual([]);
  });

  it('asks about an unmapped or vague requirement until it is answered', () => {
    let requirements = addRequirements([], ['Names should be valid'], inventory, 'text');
    const questions = pendingQuestions(requirements);
    expect(questions.map((q) => q.question)).toEqual([
      expect.stringContaining('Which function'),
      expect.stringContaining('What does "valid" mean'),
    ]);
    for (const { id, question } of questions) {
      requirements = answerQuestion(requirements, id, question, 'non-empty', [
        'src/lib/validate.ts#validateUsername',
      ]);
    }
    expect(pendingQuestions(requirements)).toEqual([]);
    expect(requirements[0].symbols).toHaveLength(1);
  });
});
