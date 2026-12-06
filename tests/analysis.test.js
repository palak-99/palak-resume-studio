import { describe, it, expect } from 'vitest';
import { createSampleResume } from '../src/state/sample.js';
import { createBlankResume } from '../src/state/resume.js';
import { runAtsScan } from '../src/analysis/ats.js';
import { extractKeywords, matchKeywords, containsTerm, normalizeText } from '../src/analysis/keywords.js';
import { analyzeTailoring, applyChange } from '../src/analysis/tailor.js';
import { sectionTexts } from '../src/analysis/resumeText.js';
import { parseDate } from '../src/analysis/dates.js';

const JD = `We are hiring an Operations Analyst. You will build dashboards in Power BI and SQL, work with stakeholders,
and automate reporting. Requirements: 3+ years of experience, Bachelor's degree, strong Excel skills, Kubernetes exposure is a plus.
Experience with JavaScript and Tableau preferred. You will analyse delivery data and improve reporting.`;

describe('dates', () => {
  it('parses common formats', () => {
    expect(parseDate('Jan 2020').format).toBe('Mon YYYY');
    expect(parseDate('January 2020').format).toBe('Month YYYY');
    expect(parseDate('03/2021').format).toBe('MM/YYYY');
    expect(parseDate('2019').format).toBe('YYYY');
    expect(parseDate('Present').present).toBe(true);
    expect(parseDate('soon-ish')).toBeNull();
  });
});

describe('keywords', () => {
  it('extracts known skills from a job description', () => {
    const terms = extractKeywords(JD).map((k) => k.term);
    for (const t of ['power bi', 'sql', 'excel', 'kubernetes', 'javascript', 'tableau']) expect(terms).toContain(t);
  });
  it('matches synonyms and plurals', () => {
    expect(containsTerm(normalizeText('Wrote JS and APIs'), 'javascript')).toBe(true);
    expect(containsTerm(normalizeText('built data pipelines'), 'pipeline')).toBe(true);
    expect(containsTerm(normalizeText('Wrote Java code'), 'javascript')).toBe(false);
  });
  it('handles c++ and node.js tokens', () => {
    expect(containsTerm(normalizeText('Experience in C++ and Node.js'), 'c++')).toBe(true);
    expect(containsTerm(normalizeText('Experience in C++ and Node.js'), 'node.js')).toBe(true);
  });
});

describe('tailoring never invents content', () => {
  const resume = createSampleResume();
  it('reports missing terms without adding them', () => {
    const before = JSON.stringify(resume);
    const result = analyzeTailoring(resume, JD);
    expect(result.missing.map((m) => m.term)).toEqual(expect.arrayContaining(['kubernetes', 'tableau']));
    expect(JSON.stringify(resume)).toBe(before);
  });
  it('applies reorder changes without adding or removing skills', () => {
    const draft = structuredClone(resume);
    const { changes } = analyzeTailoring(draft, JD);
    const skillsBefore = draft.sections.skills.flatMap((s) => s.items.split(',').map((x) => x.trim())).sort();
    for (const c of changes) applyChange(draft, c);
    const skillsAfter = draft.sections.skills.flatMap((s) => s.items.split(',').map((x) => x.trim())).sort();
    expect(skillsAfter).toEqual(skillsBefore);
  });
  it('offers wording alignment only when the skill is already present', () => {
    const r = createBlankResume();
    r.sections.skills.push({ id: 'a', category: '', items: 'JS, SQL' });
    const { changes } = analyzeTailoring(r, 'Looking for JavaScript developers');
    const syn = changes.find((c) => c.type === 'synonym');
    expect(syn).toBeTruthy();
    applyChange(r, syn);
    expect(r.sections.skills[0].items).toBe('JavaScript, SQL');
    expect(analyzeTailoring(createBlankResume(), 'JavaScript').changes).toHaveLength(0);
  });
});

describe('ATS scan', () => {
  it('scores a complete sample resume well and explains each check', () => {
    const report = runAtsScan(createSampleResume(), '');
    expect(report.score).toBeGreaterThan(70);
    expect(report.categories.length).toBeGreaterThan(3);
    for (const c of report.problems) expect(c.detail.length).toBeGreaterThan(5);
  });
  it('flags an empty resume', () => {
    const report = runAtsScan(createBlankResume(), '');
    expect(report.score).toBeLessThan(40);
    const ids = report.problems.map((p) => p.id);
    expect(ids).toEqual(expect.arrayContaining(['name', 'email', 'phone', 'education', 'skills']));
  });
  it('detects weak bullets, backwards dates, duplicates and mixed formats', () => {
    const r = createSampleResume();
    r.sections.experience[0].bullets = 'Responsible for reports\nResponsible for reports\nHelped the team with tasks';
    r.sections.experience[0].start = 'Mar 2022';
    r.sections.experience[0].end = '01/2020';
    const ids = runAtsScan(r, '').problems.map((p) => p.id);
    expect(ids).toEqual(expect.arrayContaining(['weak-bullets', 'dates-order', 'dates-format', 'repetition']));
  });
  it('adds keyword coverage only when a job description is given', () => {
    expect(runAtsScan(createSampleResume(), '').keywords).toBeNull();
    const withJd = runAtsScan(createSampleResume(), JD);
    expect(withJd.keywords.coverage).toBeGreaterThan(0);
    expect(withJd.keywords.missing.length).toBeGreaterThan(0);
  });
  it('uses the measured page count when provided', () => {
    const report = runAtsScan(createSampleResume(), '', { pages: 3 });
    expect(report.problems.map((p) => p.id)).toContain('length-pages');
  });
});

describe('section text', () => {
  it('labels skills so keyword evidence can be located', () => {
    expect(Object.keys(sectionTexts(createSampleResume()))).toContain('Skills');
  });
  it('matchKeywords marks skills-only evidence', () => {
    const r = createSampleResume();
    const m = matchKeywords([{ term: 'jira' }], sectionTexts(r));
    expect(m.matched[0].skillsOnly).toBe(true);
  });
});
