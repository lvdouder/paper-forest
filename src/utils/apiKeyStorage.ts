export const USER_GEMINI_API_KEY_STORAGE_KEY = 'paper_forest_user_gemini_api_key_v1';

export function loadUserGeminiApiKey(): string {
  try {
    const stored = localStorage.getItem(USER_GEMINI_API_KEY_STORAGE_KEY);
    return stored ? stored.trim() : '';
  } catch {
    return '';
  }
}

export function saveUserGeminiApiKey(apiKey: string): string {
  const cleaned = apiKey.trim();
  try {
    if (cleaned) {
      localStorage.setItem(USER_GEMINI_API_KEY_STORAGE_KEY, cleaned);
    } else {
      localStorage.removeItem(USER_GEMINI_API_KEY_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota or private-mode errors
  }
  return cleaned;
}

export function clearUserGeminiApiKey(): void {
  try {
    localStorage.removeItem(USER_GEMINI_API_KEY_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function buildAiRequestHeaders(apiKey: string): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const trimmed = apiKey.trim();
  if (trimmed) {
    headers['X-Gemini-Api-Key'] = trimmed;
  }
  return headers;
}

export function maskApiKeyPreview(apiKey: string): string {
  const trimmed = apiKey.trim();
  if (!trimmed) return '';
  if (trimmed.length <= 10) {
    return `${trimmed.slice(0, 3)}••••`;
  }
  return `${trimmed.slice(0, 6)}••••••${trimmed.slice(-4)}`;
}
