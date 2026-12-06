/**
 * AI settings. The key is typed by the user and kept ONLY in this browser's localStorage,
 * under its own key. It is never part of the resume data, the JSON export, or the source code.
 */
const STORAGE_KEY = 'resume-studio:ai:v1';
export const DEFAULT_MODEL = 'gemini-3.8-flash';
export const KEY_URL = 'https://aistudio.google.com/apikey';

export function loadAiSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    return { apiKey: String(saved.apiKey ?? ''), model: String(saved.model || DEFAULT_MODEL) };
  } catch {
    return { apiKey: '', model: DEFAULT_MODEL };
  }
}

export function saveAiSettings({ apiKey, model }) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ apiKey: apiKey.trim(), model: model.trim() || DEFAULT_MODEL }));
}

export const clearAiSettings = () => localStorage.removeItem(STORAGE_KEY);
export const hasAiKey = () => Boolean(loadAiSettings().apiKey);
