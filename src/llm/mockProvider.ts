import { ConnectionResult, LlmProvider, LlmRequest, LlmResponse } from './types';

/** Offline provider. Tests and the no-key path use recorded responses and do not call the network. */
export class MockLlmProvider implements LlmProvider {
  readonly id = 'mock';
  calls = 0;

  constructor(private readonly responses: readonly string[]) {
    if (responses.length === 0) {
      throw new Error('MockLlmProvider requires at least one recorded response.');
    }
  }

  complete(_request: LlmRequest): Promise<LlmResponse> {
    const text = this.responses[Math.min(this.calls, this.responses.length - 1)] ?? '';
    this.calls += 1;
    return Promise.resolve({ text, provider: this.id });
  }

  testConnection(): Promise<ConnectionResult> {
    return Promise.resolve({
      ok: true,
      message: 'Mock provider: connection succeeded. No network call was made.',
    });
  }
}
