import { DEFAULT_SECTION_ORDER, LIST_SECTION_KEYS, SECTIONS } from './sections.js';
import { uid } from '../utils/text.js';

export const SCHEMA_VERSION = 1;

export const PAGE_SIZES = {
  letter: { label: 'US Letter', widthIn: 8.5, heightIn: 11, cssName: 'letter' },
  a4: { label: 'A4', widthIn: 8.2677, heightIn: 11.6929, cssName: 'A4' },
};

export const ACCENTS = {
  slate: { label: 'Slate', value: '#334155' },
  blue: { label: 'Blue', value: '#1d4e89' },
  green: { label: 'Green', value: '#2f6b4f' },
  burgundy: { label: 'Burgundy', value: '#7a2e3a' },
  black: { label: 'Black', value: '#111111' },
};

export function createEntry(sectionKey) {
  const entry = { id: uid() };
  for (const field of SECTIONS[sectionKey].fields) entry[field.key] = '';
  return entry;
}

export function createBlankResume(name = 'Untitled resume') {
  const now = Date.now();
  const sections = {};
  for (const key of LIST_SECTION_KEYS) sections[key] = [];
  return {
    schemaVersion: SCHEMA_VERSION,
    id: uid(),
    name,
    createdAt: now,
    updatedAt: now,
    template: 'professional',
    design: { pageSize: 'letter', fontScale: 1, autoFit: true, accent: 'slate' },
    basics: { fullName: '', headline: '', email: '', phone: '', location: '', links: [] },
    summary: '',
    sectionOrder: [...DEFAULT_SECTION_ORDER],
    hidden: {},
    sections,
    jobDescription: '',
    changeLog: [],
  };
}

/**
 * Turn any parsed JSON into a valid resume object.
 * Unknown keys are dropped, missing keys get defaults, ids are regenerated if absent.
 * Throws if the input is clearly not a resume.
 */
export function normalizeResume(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('This file does not contain a resume.');
  }
  if (typeof input.schemaVersion === 'number' && input.schemaVersion > SCHEMA_VERSION) {
    throw new Error('This resume was saved by a newer version of the app.');
  }
  if (!input.basics && !input.sections) throw new Error('This file does not look like a Resume Studio export.');

  const base = createBlankResume();
  const str = (v) => (typeof v === 'string' ? v : '');

  const resume = {
    ...base,
    id: str(input.id) || base.id,
    name: str(input.name).trim() || 'Imported resume',
    createdAt: Number(input.createdAt) || base.createdAt,
    updatedAt: Number(input.updatedAt) || base.updatedAt,
    template: ['minimal', 'modern', 'classic', 'professional'].includes(input.template) ? input.template : base.template,
    design: {
      pageSize: PAGE_SIZES[input.design?.pageSize] ? input.design.pageSize : base.design.pageSize,
      fontScale: Math.min(1.15, Math.max(0.8, Number(input.design?.fontScale) || 1)),
      autoFit: input.design?.autoFit !== false,
      accent: ACCENTS[input.design?.accent] ? input.design.accent : base.design.accent,
    },
    basics: {
      fullName: str(input.basics?.fullName),
      headline: str(input.basics?.headline),
      email: str(input.basics?.email),
      phone: str(input.basics?.phone),
      location: str(input.basics?.location),
      links: Array.isArray(input.basics?.links)
        ? input.basics.links.map((l) => ({ id: str(l?.id) || uid(), label: str(l?.label), url: str(l?.url) }))
        : [],
    },
    summary: str(input.summary),
    jobDescription: str(input.jobDescription),
    changeLog: Array.isArray(input.changeLog)
      ? input.changeLog.slice(-50).map((c) => ({ at: Number(c?.at) || 0, description: str(c?.description), reason: str(c?.reason) }))
      : [],
    hidden: {},
  };

  const order = Array.isArray(input.sectionOrder) ? input.sectionOrder.filter((k) => DEFAULT_SECTION_ORDER.includes(k)) : [];
  resume.sectionOrder = [...new Set([...order, ...DEFAULT_SECTION_ORDER])];
  for (const key of DEFAULT_SECTION_ORDER) if (input.hidden?.[key]) resume.hidden[key] = true;

  for (const key of LIST_SECTION_KEYS) {
    const incoming = Array.isArray(input.sections?.[key]) ? input.sections[key] : [];
    resume.sections[key] = incoming.map((raw) => {
      const entry = createEntry(key);
      entry.id = str(raw?.id) || entry.id;
      for (const field of SECTIONS[key].fields) entry[field.key] = str(raw?.[field.key]);
      return entry;
    });
  }
  return resume;
}

export function cloneResume(resume, name) {
  const copy = normalizeResume(JSON.parse(JSON.stringify(resume)));
  copy.id = uid();
  copy.name = name;
  copy.createdAt = copy.updatedAt = Date.now();
  return copy;
}
