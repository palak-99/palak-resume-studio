import { describe, it, expect } from 'vitest';
import { normalizeResume, createBlankResume, cloneResume } from '../src/state/resume.js';
import { createSampleResume } from '../src/state/sample.js';
import { renderResumeHtml } from '../src/render/resumeHtml.js';
import { safeHref } from '../src/utils/text.js';

describe('resume model', () => {
  it('round-trips through JSON', () => {
    const sample = createSampleResume();
    const again = normalizeResume(JSON.parse(JSON.stringify(sample)));
    expect(again.sections.experience).toHaveLength(2);
    expect(again.basics.fullName).toBe('Jordan Rivera');
  });
  it('rejects things that are not resumes', () => {
    expect(() => normalizeResume(null)).toThrow();
    expect(() => normalizeResume([])).toThrow();
    expect(() => normalizeResume({ hello: 'world' })).toThrow();
    expect(() => normalizeResume({ schemaVersion: 99, basics: {} })).toThrow(/newer/);
  });
  it('fills defaults and drops unknown keys', () => {
    const r = normalizeResume({ basics: { fullName: 'A', evil: 'x' }, template: 'nope', sections: { experience: [{ role: 'R', junk: 1 }] } });
    expect(r.template).toBe('professional');
    expect(r.basics.evil).toBeUndefined();
    expect(r.sections.experience[0].junk).toBeUndefined();
    expect(r.sections.education).toEqual([]);
  });
  it('clones with a new id', () => {
    const a = createSampleResume();
    expect(cloneResume(a, 'x').id).not.toBe(a.id);
  });
});

describe('rendering', () => {
  it('escapes HTML in user content', () => {
    const r = createBlankResume();
    r.basics.fullName = '<img src=x onerror=alert(1)>';
    r.summary = '<script>alert(1)</script>';
    const html = renderResumeHtml(r);
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<img');
  });
  it('blocks javascript: links', () => {
    expect(safeHref('javascript:alert(1)')).toBe('');
    expect(safeHref('example.com/a')).toBe('https://example.com/a');
  });
  it('omits hidden and empty sections and keeps the same markup for every template', () => {
    const r = createSampleResume();
    r.hidden.skills = true;
    r.template = 'classic';
    const html = renderResumeHtml(r);
    expect(html).not.toContain('<h2>Skills</h2>');
    expect(html).not.toContain('<h2>Achievements</h2>');
    expect(html).toContain('tpl-classic');
    expect(html).not.toMatch(/<table|<img/);
  });
});
