import { SECTIONS, isEntryEmpty } from '../state/sections.js';
import { toLines } from '../utils/text.js';

/** Text views of a resume used by the scanner and the tailoring tools. */

/** Visible, non-empty entries of a list section. */
export function visibleEntries(resume, key) {
  if (resume.hidden[key]) return [];
  return (resume.sections[key] ?? []).filter((e) => !isEntryEmpty(e));
}

export function sectionText(resume, key) {
  if (resume.hidden[key]) return '';
  if (key === 'summary') return resume.summary;
  return visibleEntries(resume, key)
    .map((e) => SECTIONS[key].fields.map((f) => e[f.key]).filter(Boolean).join(' '))
    .join('\n');
}

/** Map of label -> text, used to report where a keyword is evidenced. */
export function sectionTexts(resume) {
  const out = {};
  const headline = [resume.basics.headline, resume.summary].filter(Boolean).join(' ');
  if (headline) out.Summary = headline;
  for (const key of Object.keys(SECTIONS)) {
    if (key === 'summary') continue;
    const text = sectionText(resume, key);
    if (text.trim()) out[key === 'skills' ? 'Skills' : SECTIONS[key].title] = text;
  }
  return out;
}

export function fullResumeText(resume) {
  const b = resume.basics;
  const head = [b.fullName, b.headline, b.location, b.email, b.phone, ...b.links.map((l) => `${l.label} ${l.url}`)].filter(Boolean).join('\n');
  const body = resume.sectionOrder.map((k) => sectionText(resume, k)).filter(Boolean).join('\n');
  return `${head}\n${body}`;
}

/** All bullet lines with the entry they belong to. */
export function allBullets(resume) {
  const out = [];
  for (const key of ['experience', 'internships', 'projects', 'volunteer', 'education']) {
    for (const entry of visibleEntries(resume, key)) {
      for (const text of toLines(entry.bullets)) out.push({ section: key, entry, text });
    }
  }
  return out;
}
