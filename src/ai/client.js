import { loadAiSettings } from './settings.js';

/**
 * Minimal Gemini REST client. The request goes straight from the user's browser to Google using
 * the user's own key; there is no server of ours in between.
 */
export class AiError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';

export async function generateJson({ system, user, fetchImpl = fetch }) {
  const { apiKey, model } = loadAiSettings();
  if (!apiKey) throw new AiError('NO_KEY', 'Add your AI key first.');

  let response;
  try {
    response = await fetchImpl(`${ENDPOINT}/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: user }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.3 },
      }),
    });
  } catch {
    throw new AiError('NETWORK', 'Could not reach the AI service. Check your internet connection.');
  }

  if (!response.ok) {
    const detail = await response.json().catch(() => ({}));
    const message = detail?.error?.message ?? '';
    if (response.status === 400 && /api key/i.test(message)) throw new AiError('BAD_KEY', 'The AI key was not accepted. Check that you pasted it correctly.');
    if (response.status === 401 || response.status === 403) throw new AiError('BAD_KEY', 'The AI key was rejected. It may be wrong, expired or not allowed for this model.');
    if (response.status === 404) throw new AiError('BAD_MODEL', `The model "${model}" was not found. Change the model name in the AI settings.`);
    if (response.status === 429) throw new AiError('RATE_LIMIT', 'You have hit the free usage limit for now. Wait a minute and try again.');
    throw new AiError('HTTP', `The AI service returned an error (${response.status}). ${message}`.trim());
  }

  const data = await response.json();
  const parts = data?.candidates?.[0]?.content?.parts ?? [];
  const text = parts.filter((p) => !p.thought).map((p) => p.text ?? '').join('').trim();
  if (!text) throw new AiError('EMPTY', 'The AI returned no answer (it may have been blocked). Try again with different wording.');
  return parseJson(text);
}

export function parseJson(text) {
  const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try { return JSON.parse(cleaned.slice(start, end + 1)); } catch { /* fall through */ }
    }
    throw new AiError('BAD_JSON', 'The AI answer could not be read. Please try again.');
  }
}
