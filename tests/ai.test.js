import { describe, it, expect } from 'vitest';
import { createSampleResume } from '../src/state/sample.js';
import { buildTailorProposal, applyChanges, buildResumeFromNotes, numbersIn } from '../src/ai/guard.js';
import { parseJson, generateJson, AiError } from '../src/ai/client.js';
import { buildTailorPrompt, resumeForAi } from '../src/ai/prompts.js';

const JD = 'Operations Analyst. Build dashboards in Power BI and Tableau, SQL, Python, Kubernetes. 3+ years.';

describe('tailor guard', () => {
  const resume = createSampleResume();
  const exp = resume.sections.experience[0];
  const bullets = exp.bullets.split('\n');

  it('accepts clean rewrites and applies only selected changes', () => {
    const ai = {
      summary: 'Operations analyst with four years of experience in logistics reporting.',
      experience: [{ id: exp.id, bullets: [bullets[1], bullets[0], bullets[2], bullets[3]] }],
    };
    const { changes } = buildTailorProposal(resume, ai, JD);
    expect(changes.map((c) => c.id)).toEqual(['summary', `bullets:${exp.id}`]);
    expect(changes.every((c) => c.flags.length === 0)).toBe(true);
    const out = applyChanges(resume, changes, new Set(['summary']));
    expect(out.summary).toContain('four years');
    expect(out.sections.experience[0].bullets).toBe(exp.bullets);
    expect(resume.summary).not.toBe(out.summary); // original untouched
  });

  it('flags invented numbers and skills not in the resume', () => {
    const ai = {
      summary: 'Analyst who cut costs by 45% using Kubernetes and Tableau.',
      experience: [{ id: exp.id, bullets: bullets.map((b, i) => (i === 0 ? b + ' for 12 clients' : b)) }],
    };
    const { changes } = buildTailorProposal(resume, ai, JD);
    const summary = changes.find((c) => c.id === 'summary');
    expect(summary.flags.join(' ')).toMatch(/45%/);
    expect(summary.flags.join(' ')).toMatch(/kubernetes/i);
    expect(changes.find((c) => c.type === 'bullets').flags.join(' ')).toMatch(/12/);
  });

  it('does not flag wording from the posting for skills the candidate already has', () => {
    const ai = { summary: 'Analyst building Power BI dashboards and SQL reports.' };
    expect(buildTailorProposal(resume, ai, JD).changes[0].flags).toEqual([]);
  });

  it('rejects bullet lists with a different length', () => {
    const ai = { experience: [{ id: exp.id, bullets: ['Only one'] }] };
    const r = buildTailorProposal(resume, ai, JD);
    expect(r.changes).toHaveLength(0);
    expect(r.notes.join(' ')).toMatch(/number of bullets/);
  });

  it('ignores unknown ids and cannot touch titles, employers or dates', () => {
    const ai = { experience: [{ id: 'nope', bullets: ['x'] }], role: 'CEO', org: 'Google', start: '1999' };
    const r = buildTailorProposal(resume, ai, JD);
    expect(r.changes).toHaveLength(0);
    const out = applyChanges(resume, r.changes, new Set());
    expect(out.sections.experience[0].role).toBe(exp.role);
  });

  it('keeps all skills and drops ones that are not in the resume', () => {
    const entry = resume.sections.skills[0];
    const items = entry.items.split(',').map((s) => s.trim());
    const ai = { skills: [{ id: entry.id, items: ['Tableau', 'Kubernetes', ...[...items].reverse().slice(0, 2)] }] };
    const r = buildTailorProposal(resume, ai, JD);
    const change = r.changes[0];
    const after = change.after.split(', ');
    expect(after.sort()).toEqual([...items].sort());
    expect(r.notes.join(' ')).toMatch(/Tableau/);
  });
});

describe('create from notes guard', () => {
  const notes = 'Priya Shah, priya@example.com, +91 98765 43210. Worked at Acme Foods as Sales Executive from Jan 2021 to Mar 2023, handled 40 accounts. Skills: Excel, CRM. B.Com from Gujarat University 2020.';
  const ai = {
    basics: { fullName: 'Priya Shah', email: 'priya@example.com', phone: '+1 555 000 1111', headline: 'Sales Executive', links: [] },
    summary: 'Sales executive who managed 40 accounts and grew revenue by 30%.',
    sections: {
      experience: [{ role: 'Sales Executive', org: 'Acme Foods', start: 'Jan 2021', end: 'Mar 2023', bullets: ['Handled 40 accounts'] },
        { role: 'Manager', org: 'Globex', start: '2019', end: '2020', bullets: ['Led team'] }],
      skills: [{ category: '', items: 'Excel, CRM, Salesforce' }],
      education: [{ school: 'Gujarat University', degree: 'B.Com', end: '2020' }],
    },
    notes: [],
  };
  const { resume, warnings } = buildResumeFromNotes(ai, notes, 'Draft');

  it('removes contact details and skills that are not in the notes', () => {
    expect(resume.basics.phone).toBe('');
    expect(resume.basics.email).toBe('priya@example.com');
    expect(resume.sections.skills[0].items).toBe('Excel, CRM');
    expect(warnings.join(' ')).toMatch(/phone/);
    expect(warnings.join(' ')).toMatch(/Salesforce/);
  });
  it('warns about employers and numbers that are not in the notes', () => {
    expect(warnings.join(' ')).toMatch(/Globex/);
    expect(warnings.join(' ')).toMatch(/30%/);
    expect(warnings.join(' ')).not.toMatch(/Acme/);
  });
  it('produces a valid resume', () => {
    expect(resume.sections.education[0].school).toBe('Gujarat University');
    expect(resume.id).toBeTruthy();
  });
});

describe('client', () => {
  it('parses JSON wrapped in code fences or prose', () => {
    expect(parseJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(parseJson('Here you go: {"a":2} thanks')).toEqual({ a: 2 });
    expect(() => parseJson('nope')).toThrow(AiError);
  });
  it('refuses to call without a key', async () => {
    globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
    await expect(generateJson({ system: 's', user: 'u', fetchImpl: () => { throw new Error('should not be called'); } })).rejects.toMatchObject({ code: 'NO_KEY' });
  });
  it('sends the key in a header, never in the URL, and maps errors', async () => {
    globalThis.localStorage = { getItem: () => JSON.stringify({ apiKey: 'SECRET', model: 'm1' }), setItem() {}, removeItem() {} };
    let seen;
    const ok = async (url, init) => { seen = { url, init }; return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: '{"x":1}' }] } }] }) }; };
    expect(await generateJson({ system: 's', user: 'u', fetchImpl: ok })).toEqual({ x: 1 });
    expect(seen.url).not.toContain('SECRET');
    expect(seen.init.headers['x-goog-api-key']).toBe('SECRET');
    const limited = async () => ({ ok: false, status: 429, json: async () => ({}) });
    await expect(generateJson({ system: 's', user: 'u', fetchImpl: limited })).rejects.toMatchObject({ code: 'RATE_LIMIT' });
  });
});

describe('prompts', () => {
  it('send only resume content, no contact details', () => {
    const r = createSampleResume();
    const { user } = buildTailorPrompt(r, 'Analyst', JD);
    expect(user).not.toContain(r.basics.email);
    expect(user).not.toContain(r.basics.phone);
    expect(JSON.stringify(resumeForAi(r))).toContain(r.sections.experience[0].id);
  });
  it('numbersIn', () => { expect([...numbersIn('up 45% in 2022, 1,200 users')]).toEqual(['45%', '2022', '1,200']); });
});
