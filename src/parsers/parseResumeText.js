import { createBlankResume, createEntry } from '../state/resume.js';

/**
 * Heuristic converter from raw resume text to the app's resume structure.
 *
 * It never invents content: every field it fills is copied from the text. Anything it is not
 * sure about is reported in `warnings`, and text it cannot place is returned in `unplaced`
 * so the user can review and correct it before anything is trusted.
 */

const HEADINGS = {
  summary: ['summary', 'professional summary', 'profile', 'professional profile', 'objective', 'career objective', 'about me', 'about', 'executive summary'],
  experience: ['experience', 'work experience', 'professional experience', 'employment history', 'work history', 'career history', 'employment', 'relevant experience'],
  internships: ['internship', 'internships', 'internship experience'],
  projects: ['projects', 'academic projects', 'personal projects', 'key projects', 'selected projects'],
  education: ['education', 'academic background', 'academic qualifications', 'educational qualifications', 'education and training', 'qualifications'],
  skills: ['skills', 'technical skills', 'core competencies', 'key skills', 'skills summary', 'technologies', 'areas of expertise', 'core skills'],
  certifications: ['certifications', 'certification', 'certificates', 'licenses', 'licenses and certifications', 'training', 'courses'],
  achievements: ['achievements', 'awards', 'accomplishments', 'honors', 'honours', 'awards and achievements', 'awards and honors'],
  volunteer: ['volunteer', 'volunteering', 'volunteer experience', 'community service', 'extracurricular activities', 'leadership'],
  languages: ['languages', 'language skills'],
};

const BULLET = /^\s*[-–—•*▪●◦·➢➤✓]\s+/;
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
const PHONE = /(\+?\d[\d\s().-]{7,}\d)/;
const URL_RE = /((?:https?:\/\/)?(?:www\.)?(?:linkedin\.com|github\.com|gitlab\.com|behance\.net|[a-z0-9-]+\.[a-z]{2,})\/[^\s|,;]*)/i;
const MONTH = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?';
const DATE_TOKEN = `(?:${MONTH}\\s+\\d{4}|\\d{1,2}[/-]\\d{4}|\\d{4}|present|current|till date|now)`;
const DATE_RANGE = new RegExp(`(${DATE_TOKEN})\\s*(?:-|–|—|to)\\s*(${DATE_TOKEN})`, 'i');
const SINGLE_YEAR = /\b(19|20)\d{2}\b/;
const TITLE_WORDS = /\b(engineer|developer|manager|analyst|intern|lead|director|specialist|consultant|associate|executive|assistant|officer|coordinator|designer|nurse|technician|administrator|architect|scientist|supervisor|representative|recruiter|accountant|teacher|trainee|head|president|owner|founder|clerk|agent)\b/i;
const SCHOOL_WORDS = /\b(university|college|institute|school|academy|polytechnic)\b/i;
const DEGREE_WORDS = /\b(bachelor|master|b\.?\s?tech|m\.?\s?tech|b\.?\s?sc|m\.?\s?sc|b\.?\s?com|m\.?\s?com|b\.?\s?a\b|m\.?\s?a\b|b\.?\s?e\b|mba|bba|bca|mca|phd|diploma|associate degree|high school|hsc|ssc|certificate)\b/i;

const normalizeHeading = (line) => line.toLowerCase().replace(/&/g, 'and').replace(/[^a-z\s]/g, ' ').replace(/\s+/g, ' ').trim();

export function detectHeading(line) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 45 || /[.@]/.test(trimmed)) return null;
  const norm = normalizeHeading(trimmed);
  for (const [key, names] of Object.entries(HEADINGS)) if (names.includes(norm)) return key;
  return null;
}

const looksLikeUnknownHeading = (line) => {
  const t = line.trim();
  return t.length > 2 && t.length <= 35 && t === t.toUpperCase() && /[A-Z]/.test(t) && !/\d|@/.test(t) && t.split(/\s+/).length <= 4;
};

export function parseResumeText(rawText, fileName = '') {
  const lines = String(rawText).replace(/\r/g, '').split('\n').map((l) => l.replace(/ /g, ' ').trimEnd());
  const resume = createBlankResume(fileName.replace(/\.[^.]+$/, '') || 'Imported resume');
  const warnings = [];
  const unplaced = [];
  const buckets = {};
  const header = [];

  // 1) Split into header + sections
  let current = null;
  for (const line of lines) {
    if (!line.trim()) { if (current) buckets[current].push(''); continue; }
    const key = detectHeading(line);
    if (key) { current = key; buckets[key] ??= []; continue; }
    if (current && looksLikeUnknownHeading(line)) {
      warnings.push({ level: 'warn', text: `Heading "${line.trim()}" was not recognised. Its content is listed under "Text I could not place".` });
      current = '__unknown__'; buckets[current] ??= [];
      unplaced.push(`[${line.trim()}]`);
      continue;
    }
    if (current) buckets[current].push(line); else header.push(line);
  }
  const unknownLines = buckets.__unknown__ ?? [];
  delete buckets.__unknown__;
  unplaced.push(...unknownLines.filter((l) => l.trim() && !unplaced.includes(l.trim())));

  parseHeader(header, resume, warnings, unplaced);

  if (buckets.summary) resume.summary = buckets.summary.filter((l) => l.trim()).map((l) => l.replace(BULLET, '')).join(' ').trim();
  for (const key of ['experience', 'internships', 'volunteer']) if (buckets[key]) resume.sections[key] = parseRoles(buckets[key], key, warnings);
  if (buckets.projects) resume.sections.projects = parseProjects(buckets.projects);
  if (buckets.education) resume.sections.education = parseEducation(buckets.education, warnings);
  if (buckets.skills) resume.sections.skills = parseSkills(buckets.skills);
  if (buckets.certifications) resume.sections.certifications = parseCertifications(buckets.certifications);
  if (buckets.achievements) resume.sections.achievements = clean(buckets.achievements).map((text) => ({ ...createEntry('achievements'), text }));
  if (buckets.languages) resume.sections.languages = parseLanguages(buckets.languages);

  if (!resume.basics.fullName) warnings.push({ level: 'warn', text: 'No name was detected. Please type it in the Edit tab.' });
  if (!resume.basics.email) warnings.push({ level: 'warn', text: 'No email address was detected.' });
  if (!Object.keys(buckets).length) warnings.push({ level: 'warn', text: 'No section headings (Experience, Education, Skills…) were found, so nothing could be sorted into sections. Try adding headings to the text above.' });

  const checkCount = ['experience', 'internships', 'volunteer'].reduce((n, k) => n + resume.sections[k].length, 0);
  if (checkCount) warnings.push({ level: 'confirm', text: `Please confirm job titles, employers and dates for all ${checkCount} role${checkCount > 1 ? 's' : ''}. They were split automatically and nothing was changed or guessed.` });
  if (resume.sections.education.length) warnings.push({ level: 'confirm', text: 'Please confirm school, degree and years in Education.' });
  if (resume.basics.headline) warnings.push({ level: 'confirm', text: `Is "${resume.basics.headline}" your professional headline? It was taken from the line under your name.` });

  return { resume, warnings, unplaced: unplaced.filter(Boolean) };
}

const clean = (arr) => arr.map((l) => l.replace(BULLET, '').trim()).filter(Boolean);

function parseHeader(lines, resume, warnings, unplaced) {
  const b = resume.basics;
  const rest = [];
  for (const raw of lines) {
    if (!raw.trim()) continue;
    let line = raw;
    const email = line.match(EMAIL)?.[0];
    if (email && !b.email) { b.email = email; line = line.replace(email, ' '); }
    const url = line.match(URL_RE)?.[0];
    if (url && !EMAIL.test(url)) {
      const label = /linkedin/i.test(url) ? 'LinkedIn' : /github/i.test(url) ? 'GitHub' : 'Website';
      b.links.push({ id: `l${b.links.length}`, label, url: url.replace(/[.,;]+$/, '') });
      line = line.replace(url, ' ');
    }
    const phone = line.match(PHONE)?.[0];
    if (phone && !b.phone && phone.replace(/\D/g, '').length >= 8) { b.phone = phone.trim(); line = line.replace(phone, ' '); }
    const leftover = line.split(/[|•·●▪;]|\s{3,}/).map((s) => s.replace(/^(email|phone|mobile|tel|linkedin|github|e-mail)\s*[:\-]?/i, '').trim()).filter((s) => s && s.length > 1);
    rest.push(...leftover);
  }
  const nameIdx = rest.findIndex((l) => /^[\p{L}][\p{L}.'’ -]{2,40}$/u.test(l) && l.split(/\s+/).length <= 5 && !DEGREE_WORDS.test(l));
  if (nameIdx !== -1) {
    const name = rest[nameIdx];
    b.fullName = name === name.toUpperCase() ? name.toLowerCase().replace(/\b\p{L}/gu, (c) => c.toUpperCase()) : name;
    rest.splice(nameIdx, 1);
  }
  for (const piece of rest) {
    if (!b.headline && TITLE_WORDS.test(piece) && piece.length <= 60) b.headline = piece;
    else if (!b.location && /^[\p{L} .'-]+(,\s*[\p{L} .'-]+)+$/u.test(piece) && piece.length <= 50) b.location = piece;
    else unplaced.push(piece);
  }
}

/** Classify a line for the experience-style parser. */
function lineKind(line) {
  if (BULLET.test(line)) return 'bullet';
  if (DATE_RANGE.test(line)) return 'date';
  const words = line.trim().split(/\s+/).length;
  const sentence = /[.;]$/.test(line.trim()) || words > 14 || /^[a-z]/.test(line.trim());
  return sentence ? 'bullet' : 'head';
}

/** Split lines into entries: header lines (title/org/date) followed by bullet lines. */
function groupEntries(lines) {
  const entries = [];
  let pending = [];
  let current = null;
  const flushPending = () => {
    if (!pending.length) return;
    // Two date lines in one pending block means two header-only entries.
    const dateIdx = pending.findIndex((l) => DATE_RANGE.test(l));
    const second = pending.findIndex((l, i) => i > dateIdx && dateIdx !== -1 && DATE_RANGE.test(l));
    if (second !== -1) {
      entries.push({ head: pending.slice(0, dateIdx + 1), bullets: [] });
      pending = pending.slice(dateIdx + 1);
      flushPending();
      return;
    }
    entries.push({ head: pending, bullets: [] });
    pending = [];
  };

  for (const line of lines.filter((l) => l.trim())) {
    const kind = lineKind(line);
    if (kind === 'bullet') {
      if (pending.length) { flushPending(); current = entries[entries.length - 1]; }
      if (!current) { current = { head: [], bullets: [] }; entries.push(current); }
      current.bullets.push(line.replace(BULLET, '').trim());
    } else {
      if (current && current.bullets.length) { current = null; }
      pending.push(line.trim());
      if (!current) current = null;
    }
  }
  flushPending();
  return entries.filter((e) => e.head.length || e.bullets.length);
}

function splitDates(headLines) {
  let start = '';
  let end = '';
  const rest = headLines.map((line) => {
    const m = line.match(DATE_RANGE);
    if (m && !start) { start = m[1].trim(); end = m[2].trim(); return line.replace(m[0], ' ').replace(/[()|,–—-]\s*$/g, '').trim(); }
    return line;
  }).map((l) => l.replace(/^[\s|,–—-]+|[\s|,–—-]+$/g, '').trim()).filter(Boolean);
  return { start, end, rest };
}

function parseRoles(lines, key, warnings) {
  return groupEntries(lines).map((g) => {
    const entry = createEntry(key);
    const { start, end, rest } = splitDates(g.head);
    entry.start = start; entry.end = end;
    const parts = rest.flatMap((l) => (rest.length === 1 ? l.split(/\s+(?:at|@)\s+|\s+[|–—-]\s+|\s{2,}/i) : [l]));
    if (parts.length >= 2) {
      const titleFirst = TITLE_WORDS.test(parts[0]) || !TITLE_WORDS.test(parts[1]);
      [entry.role, entry.org] = titleFirst ? [parts[0], parts[1]] : [parts[1], parts[0]];
      if (parts[2]) entry.location = parts[2];
    } else if (parts.length === 1) {
      TITLE_WORDS.test(parts[0]) ? (entry.role = parts[0]) : (entry.org = parts[0]);
    }
    entry.bullets = g.bullets.join('\n');
    if (!entry.start && !entry.end) warnings.push({ level: 'warn', text: `No dates found for "${entry.role || entry.org || 'a role'}".` });
    return entry;
  });
}

function parseProjects(lines) {
  return groupEntries(lines).map((g) => {
    const entry = createEntry('projects');
    const [first, ...others] = g.head;
    entry.name = (first ?? '').replace(/\s*[|–—-]\s*.*$/, '').trim() || first || '';
    const urlMatch = (g.head.join(' ')).match(URL_RE);
    if (urlMatch) entry.link = urlMatch[0];
    const tech = g.head.concat(g.bullets).find((l) => /^(tech(nologies)?|tools|stack|built with)\b[^:]*:/i.test(l));
    if (tech) entry.tech = tech.replace(/^[^:]*:\s*/, '');
    const extra = others.filter((l) => l !== tech && !URL_RE.test(l));
    entry.bullets = [...extra, ...g.bullets.filter((l) => l !== tech)].join('\n');
    return entry;
  });
}

function parseEducation(lines, warnings) {
  const entries = [];
  let cur = null;
  for (const raw of lines.filter((l) => l.trim())) {
    const line = raw.replace(BULLET, '').trim();
    const isSchool = SCHOOL_WORDS.test(line) && !BULLET.test(raw);
    if (isSchool && (!cur || cur.school)) { cur = createEntry('education'); entries.push(cur); }
    if (!cur) { cur = createEntry('education'); entries.push(cur); }
    const range = line.match(DATE_RANGE);
    const year = line.match(SINGLE_YEAR);
    let text = line;
    if (range) { cur.start ||= range[1]; cur.end ||= range[2]; text = text.replace(range[0], ' '); }
    else if (year && text.length < 40 && !cur.end) { cur.end = year[0]; text = text.replace(year[0], ' '); }
    text = text.replace(/^[\s|,–—-]+|[\s|,–—-]+$/g, '').trim();
    if (!text) continue;
    if (isSchool && !cur.school) cur.school = text;
    else if (DEGREE_WORDS.test(text) && !cur.degree) cur.degree = text;
    else cur.bullets = [cur.bullets, text].filter(Boolean).join('\n');
  }
  return entries;
}

function parseSkills(lines) {
  const entries = [];
  const loose = [];
  for (const line of clean(lines)) {
    const m = line.match(/^([^:]{2,40}):\s*(.+)$/);
    if (m) { const e = createEntry('skills'); e.category = m[1].trim(); e.items = m[2].trim(); entries.push(e); }
    else loose.push(line);
  }
  if (loose.length) { const e = createEntry('skills'); e.items = loose.join(', ').replace(/,\s*,/g, ','); entries.push(e); }
  return entries;
}

function parseCertifications(lines) {
  return clean(lines).map((line) => {
    const e = createEntry('certifications');
    const year = line.match(/\b(19|20)\d{2}\b/)?.[0];
    let text = line;
    if (year) { e.date = year; text = text.replace(year, '').replace(/[()]/g, ''); }
    const [name, issuer] = text.split(/\s+[–—|-]\s+|,\s*/).map((s) => s.trim()).filter(Boolean);
    e.name = name ?? line; e.issuer = issuer ?? '';
    return e;
  });
}

function parseLanguages(lines) {
  return clean(lines).flatMap((l) => l.split(/[,;|]/)).map((s) => s.trim()).filter(Boolean).map((item) => {
    const e = createEntry('languages');
    const m = item.match(/^([^()–—:-]+?)\s*[(:–—-]\s*([^)]+)\)?$/);
    e.language = (m ? m[1] : item).trim(); e.level = m ? m[2].trim() : '';
    return e;
  });
}
