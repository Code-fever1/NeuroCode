export interface LlmMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LlmRequest {
  model?: string;
  messages: LlmMessage[];
  temperature?: number;
  jsonSchema?: object;
}

export interface LlmResponse {
  text: string;
  provider: string;
}

export interface ConnectionResult {
  ok: boolean;
  message: string;
}

/** OpenAI-compatible completion client. Cloud, local and mock providers share this shape. */
export interface LlmProvider {
  readonly id: string;
  complete(request: LlmRequest): Promise<LlmResponse>;
  testConnection(): Promise<ConnectionResult>;
}
