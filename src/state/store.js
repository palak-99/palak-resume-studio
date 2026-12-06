import { createBlankResume, normalizeResume, cloneResume } from './resume.js';
import { createSampleResume } from './sample.js';
import { debounce } from '../utils/text.js';

/**
 * Single source of truth. All resumes live in localStorage under one key.
 * Nothing is sent over the network.
 *
 * Two kinds of change notifications:
 *   'content'   – a value changed (re-render preview, keep editor DOM so focus is kept)
 *   'structure' – entries/sections/active resume changed (re-render editor too)
 */
const STORAGE_KEY = 'resume-studio:v1';

let state = { activeId: null, resumes: {} };
const listeners = new Set();
let saveStatus = 'saved'; // 'saved' | 'saving' | 'error'
let storageAvailable = true;

function readStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const resumes = {};
    for (const value of Object.values(parsed.resumes ?? {})) {
      try { const r = normalizeResume(value); resumes[r.id] = r; } catch { /* skip corrupt entry */ }
    }
    return { activeId: parsed.activeId, resumes };
  } catch {
    return null;
  }
}

const writeStorage = () => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    setStatus('saved');
  } catch {
    storageAvailable = false;
    setStatus('error');
  }
};
const scheduleSave = debounce(writeStorage, 350);

function setStatus(next) {
  saveStatus = next;
  emit('status');
}

function emit(type) {
  for (const fn of listeners) fn(type);
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function initStore() {
  const stored = readStorage();
  if (stored && Object.keys(stored.resumes).length) {
    state = stored;
    if (!state.resumes[state.activeId]) state.activeId = Object.keys(state.resumes)[0];
  } else {
    // First visit: start with a clearly fictional sample so the app is explorable straight away.
    const sample = createSampleResume();
    state = { activeId: sample.id, resumes: { [sample.id]: sample } };
    writeStorage();
  }
  window.addEventListener('beforeunload', () => scheduleSave.flush());
}

export const getActive = () => state.resumes[state.activeId];
export const listResumes = () => Object.values(state.resumes).sort((a, b) => b.updatedAt - a.updatedAt);
export const getSaveStatus = () => saveStatus;
export const isStorageAvailable = () => storageAvailable;

/** Apply a mutation to the active resume and persist it. */
export function updateActive(mutator, type = 'content') {
  const resume = getActive();
  mutator(resume);
  resume.updatedAt = Date.now();
  setStatus('saving');
  scheduleSave();
  emit(type);
}

export function setPath(path, value) {
  updateActive((resume) => {
    const keys = path.split('.');
    const last = keys.pop();
    let target = resume;
    for (const key of keys) target = target[key];
    target[last] = value;
  });
}

export function addResume(resume) {
  state.resumes[resume.id] = resume;
  state.activeId = resume.id;
  writeStorage();
  emit('structure');
}

export function createResume(name) { addResume(createBlankResume(name)); }
export function createSample() { addResume(createSampleResume()); }

export function duplicateActive() {
  addResume(cloneResume(getActive(), getActive().name + ' (copy)'));
}

export function importResumeJson(text) {
  const resume = normalizeResume(JSON.parse(text));
  if (state.resumes[resume.id]) resume.id = cloneResume(resume, resume.name).id; // never overwrite an existing resume
  addResume(resume);
}

export function renameActive(name) {
  updateActive((r) => { r.name = name.trim() || r.name; }, 'structure');
}

export function setActive(id) {
  if (!state.resumes[id]) return;
  state.activeId = id;
  writeStorage();
  emit('structure');
}

export function deleteActive() {
  delete state.resumes[state.activeId];
  const remaining = Object.keys(state.resumes);
  if (remaining.length) {
    state.activeId = remaining[0];
  } else {
    const blank = createBlankResume('My resume');
    state.resumes[blank.id] = blank;
    state.activeId = blank.id;
  }
  writeStorage();
  emit('structure');
}

export function exportActiveJson() {
  const { jobDescription, ...rest } = getActive();
  return JSON.stringify({ ...rest, jobDescription }, null, 2);
}
