import { toLines } from '../utils/text.js';

const MAX_JD_CHARS = 12000;
const BULLET_SECTIONS = ['experience', 'internships', 'projects', 'volunteer'];

const TAILOR_SYSTEM = `You are a careful resume editor. You adapt an EXISTING resume for one target job.

HARD RULES (never break these):
1. Use only facts that are already in the resume JSON. Never add skills, tools, employers, job titles, dates, degrees, certifications, achievements or numbers.
2. The job description says what to emphasise. It is NOT evidence about the candidate. Do not claim anything just because the posting mentions it.
3. You may: rewrite the headline and professional summary; rephrase bullets for clarity and stronger action verbs; reorder bullets so the most relevant come first; reorder skills so the most relevant come first; use the posting's wording for a skill the candidate already has (for example "JS" -> "JavaScript").
4. Keep each bullet's meaning. Return exactly the same number of bullets for each entry. Do not merge, drop or invent bullets.
5. Never invent metrics or percentages. Keep any numbers exactly as they are.
6. The headline must describe the candidate truthfully. Do not just copy the target job title unless the candidate has held that role.
7. Anything the posting wants that the resume does not support goes in "notes" as a gap. Do not paper over gaps.

Return ONLY JSON in this shape (omit sections that have no entries):
{
  "headline": "string",
  "summary": "string, 2-4 sentences",
  "skills": [{"id": "entry id", "items": ["skill", "..."]}],
  "experience": [{"id": "entry id", "bullets": ["..."]}],
  "internships": [{"id": "entry id", "bullets": ["..."]}],
  "projects": [{"id": "entry id", "bullets": ["..."]}],
  "volunteer": [{"id": "entry id", "bullets": ["..."]}],
  "notes": ["short plain-language notes, including unsupported requirements"]
}`;

const CREATE_SYSTEM = `You are a careful resume writer. You turn the candidate's own notes into a structured resume for a target job.

HARD RULES (never break these):
1. Use only facts stated in the notes. Never invent employers, job titles, dates, degrees, schools, certifications, skills, tools, achievements, contact details or numbers. If a detail is missing, leave that field as an empty string.
2. The job description says what to emphasise. It is NOT evidence about the candidate.
3. Write clear bullets with strong action verbs, but keep every claim as strong as the notes say, no stronger.
4. Order bullets so the most relevant to the target job come first.
5. Anything the posting wants that the notes do not support goes in "notes" as a gap.

Return ONLY JSON in this shape (use empty arrays for sections with nothing):
{
  "basics": {"fullName": "", "headline": "", "email": "", "phone": "", "location": "", "links": [{"label": "", "url": ""}]},
  "summary": "2-4 sentences",
  "sections": {
    "experience": [{"role": "", "org": "", "location": "", "start": "", "end": "", "bullets": ["..."]}],
    "internships": [same shape as experience],
    "projects": [{"name": "", "link": "", "tech": "", "bullets": ["..."]}],
    "education": [{"school": "", "degree": "", "field": "", "location": "", "start": "", "end": "", "bullets": ["..."]}],
    "skills": [{"category": "", "items": "comma, separated"}],
    "certifications": [{"name": "", "issuer": "", "date": ""}],
    "achievements": [{"text": ""}],
    "volunteer": [same shape as experience],
    "languages": [{"language": "", "level": ""}]
  },
  "notes": ["short plain-language notes, including unsupported requirements"]
}`;

/** The resume content the model is allowed to see and edit, keyed by entry id. */
export function resumeForAi(resume) {
  const out = {
    headline: resume.basics.headline,
    summary: resume.summary,
    skills: resume.sections.skills.filter((e) => e.items.trim()).map((e) => ({ id: e.id, category: e.category, items: e.items.split(',').map((s) => s.trim()).filter(Boolean) })),
  };
  for (const key of BULLET_SECTIONS) {
    out[key] = resume.sections[key]
      .filter((e) => e.bullets.trim())
      .map((e) => ({ id: e.id, title: e.role || e.name || '', organisation: e.org || '', bullets: toLines(e.bullets) }));
  }
  out.education = resume.sections.education.map((e) => ({ school: e.school, degree: e.degree, field: e.field }));
  out.certifications = resume.sections.certifications.map((e) => e.name);
  return out;
}

export function buildTailorPrompt(resume, jobTitle, jobDescription) {
  return {
    system: TAILOR_SYSTEM,
    user: JSON.stringify({
      targetJob: { title: jobTitle, description: jobDescription.slice(0, MAX_JD_CHARS) },
      resume: resumeForAi(resume),
    }),
  };
}

export function buildCreatePrompt(notes, jobTitle, jobDescription) {
  return {
    system: CREATE_SYSTEM,
    user: JSON.stringify({
      targetJob: { title: jobTitle, description: jobDescription.slice(0, MAX_JD_CHARS) },
      candidateNotes: notes.slice(0, 15000),
    }),
  };
}
