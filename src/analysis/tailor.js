import { extractKeywords, matchKeywords, findRequirementLines, normalizeText, containsTerm, SYNONYM_GROUPS } from './keywords.js';
import { sectionTexts, fullResumeText } from './resumeText.js';
import { toLines } from '../utils/text.js';

/**
 * Job-description tailoring.
 *
 * Rules enforced by design:
 *  - A job description is a checklist, never evidence. Nothing is ever added to the resume
 *    because it appears in the posting.
 *  - The only automatic changes offered are (a) re-ordering things the candidate already wrote and
 *    (b) aligning wording ("JS" -> "JavaScript") when the same skill is already present.
 *  - Every change carries a reason, and the user applies each one explicitly.
 */

const BULLET_SECTIONS = ['experience', 'internships', 'projects', 'volunteer'];
const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const splitItems = (value) => value.split(',').map((s) => s.trim()).filter(Boolean);
const sameOrder = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

export function analyzeTailoring(resume, jobDescription) {
  const keywords = extractKeywords(jobDescription);
  const match = matchKeywords(keywords, sectionTexts(resume));
  return {
    keywords,
    ...match,
    skillsOnly: match.matched.filter((m) => m.skillsOnly),
    requirementLines: findRequirementLines(jobDescription),
    changes: proposeChanges(resume, jobDescription, keywords),
  };
}

function relevanceScore(text, keywords) {
  const normalized = normalizeText(text);
  return keywords.reduce((n, kw) => n + (containsTerm(normalized, kw.term) ? 1 : 0), 0);
}

/** Stable sort by descending score, keeping original order for ties. */
function stableByScore(items, scoreOf) {
  return items.map((item, index) => ({ item, index, score: scoreOf(item) }))
    .sort((a, b) => b.score - a.score || a.index - b.index);
}

export function proposeChanges(resume, jobDescription, keywords) {
  const changes = [];
  const jdNorm = normalizeText(jobDescription);
  const resumeNorm = normalizeText(fullResumeText(resume));

  // 1) Wording alignment: same skill, different spelling than the posting uses.
  for (const group of SYNONYM_GROUPS) {
    const inJd = group.filter((v) => containsTerm(jdNorm, v) && ` ${jdNorm} `.includes(` ${normalizeText(v)} `));
    const inResume = group.filter((v) => ` ${resumeNorm} `.includes(` ${normalizeText(v)} `));
    if (!inJd.length || !inResume.length) continue;
    if (inJd.some((v) => inResume.includes(v))) continue; // already uses a spelling the posting uses
    const from = inResume[0];
    const to = inJd[0];
    const casing = jobDescription.match(new RegExp(`(?<![\\w])${escapeRegExp(to)}(?![\\w])`, 'i'))?.[0] ?? to;
    changes.push({
      id: `syn:${from}>${to}`, type: 'synonym', from, to: casing,
      title: `Say "${casing}" instead of "${from}"`,
      reason: `Your resume says "${from}" and the job posting says "${casing}". It is the same thing, but keyword searches may only match the posting's wording.`,
    });
  }

  // 2) Put the most relevant skills first inside each group, and the most relevant groups first.
  const skillGroups = resume.sections.skills.filter((e) => e.items.trim());
  for (const entry of skillGroups) {
    const items = splitItems(entry.items);
    const reordered = stableByScore(items, (s) => relevanceScore(s, keywords)).map((x) => x.item);
    if (!sameOrder(items, reordered)) {
      const moved = reordered.filter((s, i) => s !== items[i] && relevanceScore(s, keywords) > 0).slice(0, 4);
      changes.push({
        id: `skills:${entry.id}`, type: 'reorder-skills', entryId: entry.id, items: reordered,
        title: `Move relevant skills to the front${entry.category ? ` in "${entry.category}"` : ''}`,
        reason: `Skills the posting asks for (${moved.join(', ')}) are listed later. Reading order matters for both recruiters and parsers. No skills are added or removed.`,
      });
    }
  }
  if (skillGroups.length > 1) {
    const ordered = stableByScore(skillGroups, (e) => relevanceScore(e.items, keywords));
    if (!sameOrder(skillGroups.map((e) => e.id), ordered.map((x) => x.item.id))) {
      changes.push({
        id: 'skill-groups', type: 'reorder-skill-groups', ids: ordered.map((x) => x.item.id),
        title: 'Put the most relevant skill group first',
        reason: 'The group that matches the most job requirements moves to the top. Group contents stay the same.',
      });
    }
  }

  // 3) Within each role, show the bullets that match the posting first.
  for (const key of BULLET_SECTIONS) {
    for (const entry of resume.sections[key]) {
      const lines = toLines(entry.bullets);
      if (lines.length < 2) continue;
      const ordered = stableByScore(lines, (l) => relevanceScore(l, keywords));
      const reordered = ordered.map((x) => x.item);
      if (ordered[0].score > 0 && !sameOrder(lines, reordered)) {
        changes.push({
          id: `bullets:${entry.id}`, type: 'reorder-bullets', section: key, entryId: entry.id, lines: reordered,
          title: `Lead with the most relevant bullets: ${entry.role || entry.name || 'this entry'}${entry.org ? ' at ' + entry.org : ''}`,
          reason: 'Bullets that mention more of the job\'s key terms move up. Your wording is unchanged, only the order.',
        });
      }
    }
  }
  return changes;
}

/** Applies one proposed change to a resume draft. Returns how many places changed. */
export function applyChange(resume, change) {
  if (change.type === 'synonym') return replaceWording(resume, change.from, change.to);

  if (change.type === 'reorder-skills') {
    const entry = resume.sections.skills.find((e) => e.id === change.entryId);
    if (!entry) return 0;
    entry.items = change.items.join(', ');
    return 1;
  }
  if (change.type === 'reorder-skill-groups') {
    const byId = new Map(resume.sections.skills.map((e) => [e.id, e]));
    const ordered = change.ids.map((id) => byId.get(id)).filter(Boolean);
    const rest = resume.sections.skills.filter((e) => !change.ids.includes(e.id));
    resume.sections.skills = [...ordered, ...rest];
    return 1;
  }
  if (change.type === 'reorder-bullets') {
    const entry = resume.sections[change.section].find((e) => e.id === change.entryId);
    if (!entry) return 0;
    entry.bullets = change.lines.join('\n');
    return 1;
  }
  return 0;
}

function replaceWording(resume, from, to) {
  const re = new RegExp(`(?<![\\w.])${escapeRegExp(from)}(?![\\w])`, 'gi');
  let count = 0;
  const swap = (value) => value.replace(re, () => { count += 1; return to; });
  resume.summary = swap(resume.summary);
  resume.basics.headline = swap(resume.basics.headline);
  for (const key of ['experience', 'internships', 'volunteer', 'projects']) {
    for (const e of resume.sections[key]) {
      e.bullets = swap(e.bullets);
      if ('tech' in e) e.tech = swap(e.tech);
    }
  }
  for (const e of resume.sections.skills) e.items = swap(e.items);
  return count;
}
