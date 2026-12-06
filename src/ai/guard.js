import { fullResumeText } from '../analysis/resumeText.js';
import { extractKeywords, containsTerm, normalizeText } from '../analysis/keywords.js';
import { normalizeResume } from '../state/resume.js';
import { toLines } from '../utils/text.js';

/**
 * Safety net around AI output. The model is told not to invent anything, but we never rely on that:
 *  - Tailoring can only touch headline, summary, bullet wording/order and skill order. Employers,
 *    titles, dates, schools and degrees are structurally impossible to change.
 *  - Every proposed change is checked for numbers and skill terms that are not in the original.
 *  - Flagged changes start unticked, and nothing is applied until the user confirms.
 */

const NUMBER = /\d[\d,.]*%?/g;
const BULLET_SECTIONS = ['experience', 'internships', 'projects', 'volunteer'];

export const numbersIn = (text) =>
  new Set((String(text ?? '').match(NUMBER) ?? []).map((n) => n.replace(/[.,]+$/, '')));

const asText = (v) => (typeof v === 'string' ? v.trim() : '');
const asList = (v) => (Array.isArray(v) ? v.map((x) => asText(x)).filter(Boolean) : []);

function makeContext(resume, jobDescription) {
  const original = fullResumeText(resume);
  return {
    numbers: numbersIn(original),
    normalized: normalizeText(original),
    jdSkills: extractKeywords(jobDescription).filter((k) => k.known),
  };
}

/** Reasons a piece of AI-written text should be double-checked by the user. */
function flagText(after, ctx) {
  const flags = [];
  const newNumbers = [...numbersIn(after)].filter((n) => !ctx.numbers.has(n));
  if (newNumbers.length) flags.push(`Contains number(s) not in your resume: ${newNumbers.join(', ')}`);
  const afterNorm = normalizeText(after);
  const newSkills = ctx.jdSkills.filter((k) => containsTerm(afterNorm, k.term) && !containsTerm(ctx.normalized, k.term)).map((k) => k.term);
  if (newSkills.length) flags.push(`Mentions skill(s) not found in your resume: ${newSkills.join(', ')}`);
  return flags;
}

/**
 * Turn the model's answer into reviewable changes.
 * @returns {{changes: object[], notes: string[]}}
 */
export function buildTailorProposal(resume, ai, jobDescription) {
  const ctx = makeContext(resume, jobDescription);
  const changes = [];
  const notes = asList(ai?.notes);

  const headline = asText(ai?.headline);
  if (headline && headline !== resume.basics.headline.trim()) {
    const flags = flagText(headline, ctx);
    if (!resume.basics.headline.trim()) flags.push('You had no headline. Keep it only if it truthfully describes you.');
    changes.push({ id: 'headline', type: 'headline', label: 'Headline', before: resume.basics.headline, after: headline, flags });
  }

  const summary = asText(ai?.summary);
  if (summary && summary !== resume.summary.trim()) {
    changes.push({ id: 'summary', type: 'summary', label: 'Professional summary', before: resume.summary, after: summary, flags: flagText(summary, ctx) });
  }

  for (const key of BULLET_SECTIONS) {
    for (const item of Array.isArray(ai?.[key]) ? ai[key] : []) {
      const entry = resume.sections[key].find((e) => e.id === item?.id);
      if (!entry) continue;
      const before = toLines(entry.bullets);
      const after = asList(item.bullets);
      const name = [entry.role || entry.name, entry.org].filter(Boolean).join(' at ') || 'entry';
      if (after.length !== before.length) {
        notes.push(`Skipped "${name}": the AI changed the number of bullets, so its version was not used.`);
        continue;
      }
      if (after.every((line, i) => line === before[i])) continue;
      changes.push({
        id: `bullets:${entry.id}`, type: 'bullets', section: key, entryId: entry.id,
        label: `Bullets: ${name}`, before: before.join('\n'), after: after.join('\n'), flags: flagText(after.join(' '), ctx),
      });
    }
  }

  for (const item of Array.isArray(ai?.skills) ? ai.skills : []) {
    const entry = resume.sections.skills.find((e) => e.id === item?.id);
    if (!entry) continue;
    const original = entry.items.split(',').map((s) => s.trim()).filter(Boolean);
    const proposed = Array.isArray(item.items) ? item.items : String(item.items ?? '').split(',');
    const result = [];
    const unsupported = [];
    for (const raw of proposed) {
      const match = original.find((o) => o.toLowerCase() === String(raw).trim().toLowerCase());
      if (match) { if (!result.includes(match)) result.push(match); } else if (String(raw).trim()) unsupported.push(String(raw).trim());
    }
    for (const o of original) if (!result.includes(o)) result.push(o); // never lose a skill
    if (unsupported.length) notes.push(`Ignored skill(s) the AI suggested that are not in your resume: ${unsupported.join(', ')}.`);
    if (result.join(', ') !== original.join(', ')) {
      changes.push({
        id: `skills:${entry.id}`, type: 'skills', entryId: entry.id,
        label: `Skills order${entry.category ? `: ${entry.category}` : ''}`, before: original.join(', '), after: result.join(', '), flags: [],
      });
    }
  }
  return { changes, notes };
}

/** Returns a copy of the resume with the chosen changes applied. */
export function applyChanges(resume, changes, selectedIds) {
  const copy = structuredClone(resume);
  for (const c of changes.filter((x) => selectedIds.has(x.id))) {
    if (c.type === 'headline') copy.basics.headline = c.after;
    else if (c.type === 'summary') copy.summary = c.after;
    else if (c.type === 'bullets') {
      const entry = copy.sections[c.section].find((e) => e.id === c.entryId);
      if (entry) entry.bullets = c.after;
    } else if (c.type === 'skills') {
      const entry = copy.sections.skills.find((e) => e.id === c.entryId);
      if (entry) entry.items = c.after;
    }
  }
  return copy;
}

/* ---------------- Create from the user's own notes ---------------- */

const FACT_FIELDS = {
  experience: ['role', 'org', 'location', 'start', 'end'],
  internships: ['role', 'org', 'location', 'start', 'end'],
  volunteer: ['role', 'org', 'location', 'start', 'end'],
  education: ['school', 'degree', 'field', 'location', 'start', 'end'],
  certifications: ['name', 'issuer', 'date'],
  projects: ['name'],
  languages: ['language', 'level'],
};

/**
 * Converts AI output into a resume, then checks every factual field against the user's notes.
 * Skills not in the notes are removed; contact details not in the notes are cleared;
 * other unsupported facts are kept but listed so the user must confirm them.
 */
export function buildResumeFromNotes(ai, notes, name) {
  const source = ` ${normalizeText(notes)} `;
  const sourceNumbers = numbersIn(notes);
  const inSource = (value) => {
    const n = normalizeText(value);
    return !n || source.includes(` ${n} `);
  };

  const raw = structuredClone(ai?.resume ?? ai ?? {});
  for (const list of Object.values(raw.sections ?? {})) {
    for (const entry of Array.isArray(list) ? list : []) if (Array.isArray(entry?.bullets)) entry.bullets = entry.bullets.join('\n');
  }
  const resume = normalizeResume({ ...raw, name, basics: raw.basics ?? {}, sections: raw.sections ?? {} });
  resume.name = name;
  resume.id = normalizeResume({ basics: {} }).id;
  const warnings = [];

  for (const field of ['email', 'phone']) {
    if (resume.basics[field] && !inSource(resume.basics[field])) {
      warnings.push(`The ${field} "${resume.basics[field]}" was not in your notes, so it was removed.`);
      resume.basics[field] = '';
    }
  }
  if (resume.basics.fullName && !inSource(resume.basics.fullName)) warnings.push(`Name "${resume.basics.fullName}" was not found in your notes. Please check it.`);

  for (const [key, fields] of Object.entries(FACT_FIELDS)) {
    for (const entry of resume.sections[key]) {
      const label = entry.role || entry.name || entry.school || entry.language || key;
      for (const f of fields) {
        if (entry[f] && !inSource(entry[f])) warnings.push(`"${entry[f]}" (${f}, ${label}) was not found in your notes. Confirm it is true or delete it.`);
      }
    }
  }

  for (const entry of resume.sections.skills) {
    const kept = entry.items.split(',').map((s) => s.trim()).filter(Boolean).filter((s) => {
      const ok = inSource(s);
      if (!ok) warnings.push(`Skill "${s}" was not in your notes, so it was removed.`);
      return ok;
    });
    entry.items = kept.join(', ');
  }
  resume.sections.skills = resume.sections.skills.filter((e) => e.items.trim());

  const prose = [resume.summary, ...['experience', 'internships', 'volunteer', 'projects', 'education'].flatMap((k) => resume.sections[k].map((e) => e.bullets))].join(' ');
  const invented = [...numbersIn(prose)].filter((n) => !sourceNumbers.has(n));
  if (invented.length) warnings.push(`These numbers are not in your notes: ${invented.join(', ')}. Remove or correct them.`);

  return { resume, warnings, notes: asList(ai?.notes) };
}
