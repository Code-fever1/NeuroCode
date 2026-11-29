import { describe, expect, it } from 'vitest';
import {
  crossCheckArchitecture,
  validateArchitectureFile,
  validateTestCase,
  validateTestCaseBatch,
} from '../../src/schema/validate';

const validCase = {
  id: 'TC-UNIT-014',
  category: 'boundary',
  priority: 'high',
  target: 'src/lib/validate.ts#validateUsername',
  title: 'Reject username longer than 20 characters',
  inputs: ['aaaaaaaaaaaaaaaaaaaaa'],
  mocks: [],
  expected: { returns: false },
  rationale: 'Field declares maxLength=20 (src/app/register/page.tsx)',
  provenance: 'ai-generated',
  status: 'proposed',
};

const architecture = {
  features: [{ id: 'F-03', name: 'Registration', requirements: ['REQ-07'] }],
  units: [
    {
      id: 'U-12',
      symbol: 'src/lib/validate.ts#validateUsername',
      kind: 'validator',
      inputs: ['string'],
      outputs: ['boolean'],
      feature: 'F-03',
    },
    {
      id: 'U-12',
      symbol: 'src/missing.ts#gone',
      kind: 'function',
      inputs: [],
      outputs: [],
      feature: 'F-03',
    },
  ],
  integrations: [{ id: 'I-04', modules: ['U-12', 'U-99'], mocks: ['llmClient'], feature: 'F-03' }],
};

describe('JSON schema validators', () => {
  it('accepts the SRS unit-case example and rejects a case with no expected result', () => {
    expect(validateTestCase(validCase).valid).toBe(true);
    const invalid: Record<string, unknown> = { ...validCase };
    delete invalid.expected;
    expect(validateTestCase(invalid).valid).toBe(false);
    expect(validateTestCaseBatch({ cases: [validCase] }).valid).toBe(true);
  });

  it('accepts an architecture file and cross-checks it against inventory symbols', () => {
    expect(validateArchitectureFile(architecture).valid).toBe(true);
    const report = crossCheckArchitecture(architecture, [
      'src/lib/validate.ts#validateUsername',
      'src/lib/cart.ts#addToCart',
    ]);
    expect(report.unverifiedUnits).toEqual(['U-12']);
    expect(report.duplicateUnitIds).toEqual(['U-12']);
    expect(report.notInArchitectureFile).toEqual(['src/lib/cart.ts#addToCart']);
    expect(report.unverifiedIntegrations).toEqual(['I-04']);
  });

  it('rejects an architecture file with no units array', () => {
    expect(validateArchitectureFile({ features: [], integrations: [] }).valid).toBe(false);
  });
});
