export const SECRET_STORAGE_KEY = 'neurocode.llm.apiKey';
export const MAX_API_KEY_LENGTH = 512;

export interface KeyValidation {
  ok: boolean;
  message: string;
}

/** Accepts a trimmed key of 1 to 512 characters. Empty and whitespace-only keys are rejected. */
export function validateApiKey(key: string): KeyValidation {
  if (typeof key !== 'string') {
    return { ok: false, message: 'API key must be a string.' };
  }
  const trimmed = key.trim();
  if (trimmed.length === 0) {
    return {
      ok: false,
      message: 'API key is empty. Enter a key, or choose a local model that does not need one.',
    };
  }
  if (trimmed.length > MAX_API_KEY_LENGTH) {
    return {
      ok: false,
      message: `API key is longer than ${MAX_API_KEY_LENGTH} characters.`,
    };
  }
  return { ok: true, message: 'API key is valid.' };
}

export function normalisedApiKey(key: string): string {
  return key.trim();
}
