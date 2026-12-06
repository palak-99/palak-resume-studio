import { visibleEntries, allBullets, fullResumeText, sectionTexts, sectionText } from './resumeText.js';
import { extractKeywords, matchKeywords, normalizeText, containsTerm } from './keywords.js';
import { parseDate } from './dates.js';
import { countWords } from '../utils/text.js';

/**
 * Explainable resume checks. The score is the weighted share of checks passed, and every
 * check is shown with its reason, so the number is never arbitrary.
 * It is NOT a prediction of how any employer's ATS will rank the resume.
 */

const WEAK_OPENERS = [
  'responsible for', 'worked on', 'worked with', 'helped', 'assisted', 'duties included', 'involved in',
  'participated in', 'tasked with', 'in charge of', 'was responsible', 'handled various', 'various',
];
const BUZZWORDS = ['hard-working', 'hardworking', 'team player', 'detail-oriented', 'detail oriented', 'go-getter', 'self-starter', 'results-driven', 'dynamic'];
const ROLE_SECTIONS = ['experience', 'internships'];

const check = (id, category, weight, status, title, detail, earned) => ({
  id, category, weight, status, title, detail,
  earned: earned ?? (status === 'pass' ? weight : status === 'warn' ? weight / 2 : 0),
});
const fraction = (num, den) => (den === 0 ? 1 : num / den);
const pct = (x) => `${Math.round(x * 100)}%`;
const firstWords = (text, n) => text.toLowerCase().split(/\s+/).slice(0, n).join(' ');

export function runAtsScan(resume, jobDescription = '', options = {}) {
  const checks = [];
  const b = resume.basics;
  const bullets = allBullets(resume);
  const roleBullets = bullets.filter((x) => x.section !== 'education');
  const text = fullResumeText(resume);
  const words = countWords(text);

  /* ---------- Contact ---------- */
  checks.push(b.fullName.trim()
    ? check('name', 'Contact details', 3, 'pass', 'Name is present', 'Your name appears at the top of the resume.')
    : check('name', 'Contact details', 3, 'fail', 'Name is missing', 'Add your full name; it is the first thing parsers look for.'));

  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(b.email.trim());
  checks.push(emailOk
    ? check('email', 'Contact details', 4, 'pass', 'Email address is present', 'A valid email format was found.')
    : check('email', 'Contact details', 4, 'fail', b.email.trim() ? 'Email address looks invalid' : 'Email address is missing',
      'Recruiters and ATS systems use the email to contact and de-duplicate candidates.'));

  const digits = b.phone.replace(/\D/g, '');
  checks.push(digits.length >= 7
    ? check('phone', 'Contact details', 3, 'pass', 'Phone number is present', 'A phone number was found.')
    : check('phone', 'Contact details', 3, 'fail', b.phone.trim() ? 'Phone number looks incomplete' : 'Phone number is missing', 'Add a phone number with country code if you are applying abroad.'));

  checks.push(b.location.trim()
    ? check('location', 'Contact details', 2, 'pass', 'Location is present', 'City or region helps with location-based filtering.')
    : check('location', 'Contact details', 2, 'warn', 'Location is missing', 'Many job filters use location. Add city and country (a full street address is not needed).'));

  checks.push(b.links.some((l) => l.url.trim())
    ? check('links', 'Contact details', 1, 'pass', 'Professional link is present', 'A profile or portfolio link was found.')
    : check('links', 'Contact details', 1, 'warn', 'No professional link', 'A LinkedIn or portfolio link is optional but common.'));

  /* ---------- Structure ---------- */
  const hasExperience = ['experience', 'internships', 'projects', 'volunteer'].some((k) => visibleEntries(resume, k).length);
  checks.push(hasExperience
    ? check('experience', 'Structure', 6, 'pass', 'Experience or projects are listed', 'At least one work, internship, project or volunteer entry exists.')
    : check('experience', 'Structure', 6, 'fail', 'No experience, internship or project entries', 'Freshers can use projects or internships. Only add real activities.'));

  checks.push(visibleEntries(resume, 'education').length
    ? check('education', 'Structure', 5, 'pass', 'Education is listed', 'An education entry was found.')
    : check('education', 'Structure', 5, 'fail', 'Education section is missing', 'Most ATS profiles expect an education section.'));

  checks.push(visibleEntries(resume, 'skills').length
    ? check('skills', 'Structure', 5, 'pass', 'Skills section is present', 'Skills give parsers a clean list to match against job requirements.')
    : check('skills', 'Structure', 5, 'fail', 'Skills section is missing', 'Add a Skills section with the tools and abilities you genuinely have.'));

  const summaryWords = countWords(resume.hidden.summary ? '' : resume.summary);
  if (!summaryWords) {
    checks.push(check('summary', 'Structure', 4, 'warn', 'No professional summary', 'A 2–4 line summary helps a recruiter see your focus quickly.'));
  } else if (summaryWords > 90) {
    checks.push(check('summary', 'Structure', 4, 'warn', 'Summary is long', `Your summary is ${summaryWords} words. Aim for roughly 30–70.`));
  } else if (summaryWords < 15) {
    checks.push(check('summary', 'Structure', 4, 'warn', 'Summary is very short', `Your summary is only ${summaryWords} words.`));
  } else {
    checks.push(check('summary', 'Structure', 4, 'pass', 'Summary length is good', `${summaryWords} words.`));
  }

  /* ---------- Content quality ---------- */
  const roleEntries = ROLE_SECTIONS.flatMap((k) => visibleEntries(resume, k));
  const withBullets = roleEntries.filter((e) => e.bullets.split('\n').filter((l) => l.trim()).length >= 2);
  if (roleEntries.length) {
    const ratio = fraction(withBullets.length, roleEntries.length);
    checks.push(check('bullet-presence', 'Content quality', 6, ratio === 1 ? 'pass' : ratio >= 0.5 ? 'warn' : 'fail',
      ratio === 1 ? 'Every role has supporting bullet points' : 'Some roles have fewer than 2 bullet points',
      ratio === 1 ? 'Each position explains what you did.' : `${roleEntries.length - withBullets.length} of ${roleEntries.length} roles need more detail. Describe only what you actually did.`, 6 * ratio));
  }

  if (roleBullets.length) {
    const weak = roleBullets.filter((x) => WEAK_OPENERS.some((w) => x.text.toLowerCase().startsWith(w)));
    const weakRatio = fraction(weak.length, roleBullets.length);
    checks.push(check('weak-bullets', 'Content quality', 6,
      weak.length === 0 ? 'pass' : weakRatio <= 0.25 ? 'warn' : 'fail',
      weak.length === 0 ? 'Bullets start with clear action wording' : `${weak.length} bullet${weak.length > 1 ? 's' : ''} start with vague wording`,
      weak.length === 0 ? 'No "responsible for / helped / worked on" openers found.'
        : `Examples: ${weak.slice(0, 2).map((w) => `"${w.text.slice(0, 55)}${w.text.length > 55 ? '…' : ''}"`).join('; ')}. Start with what you did (for example "Built", "Reduced", "Coordinated") only where it is accurate.`,
      6 * (1 - Math.min(1, weakRatio * 2))));

    const lengthOk = roleBullets.filter((x) => { const n = countWords(x.text); return n >= 5 && n <= 35; });
    const ratio = fraction(lengthOk.length, roleBullets.length);
    checks.push(check('bullet-length', 'Content quality', 5, ratio >= 0.9 ? 'pass' : ratio >= 0.7 ? 'warn' : 'fail',
      ratio >= 0.9 ? 'Bullet length is easy to scan' : 'Some bullets are too short or too long',
      ratio >= 0.9 ? 'Most bullets are between 5 and 35 words.' : `${roleBullets.length - lengthOk.length} bullet(s) are under 5 or over 35 words. Split long bullets and expand one-word ones.`, 5 * ratio));

    const withNumbers = roleBullets.filter((x) => /\d/.test(x.text));
    const numRatio = fraction(withNumbers.length, roleBullets.length);
    checks.push(check('numbers', 'Content quality', 4, numRatio >= 0.25 ? 'pass' : 'warn',
      numRatio >= 0.25 ? 'Results include figures' : 'Few bullets include figures',
      numRatio >= 0.25 ? `${pct(numRatio)} of bullets contain a number.`
        : 'Only add figures (team size, volume, time saved) if you can stand behind them. Never estimate or invent results.', numRatio >= 0.25 ? 4 : 2));

    const starters = new Map();
    roleBullets.forEach((x) => { const w = firstWords(x.text, 1); starters.set(w, (starters.get(w) ?? 0) + 1); });
    const repeatedStarter = [...starters].find(([w, n]) => n >= 4 && w.length > 2);
    const lines = roleBullets.map((x) => x.text.toLowerCase().replace(/\W+/g, ' ').trim());
    const duplicates = lines.length - new Set(lines).size;
    checks.push(duplicates || repeatedStarter
      ? check('repetition', 'Content quality', 4, duplicates ? 'fail' : 'warn', duplicates ? 'Repeated bullet points' : 'Same opening word used often',
        duplicates ? `${duplicates} bullet(s) repeat earlier text. Remove duplicates.` : `"${repeatedStarter[0]}" starts ${repeatedStarter[1]} bullets. Vary the wording where it stays truthful.`)
      : check('repetition', 'Content quality', 4, 'pass', 'No repeated content found', 'Bullets are distinct from each other.'));
  }

  const buzz = BUZZWORDS.filter((w) => `${resume.summary} ${resume.basics.headline}`.toLowerCase().includes(w));
  if (buzz.length) {
    checks.push(check('buzzwords', 'Content quality', 0, 'info', 'Generic buzzwords in summary', `"${buzz.join('", "')}" tell a recruiter little. Specific facts work better.`, 0));
  }

  /* ---------- Dates and consistency ---------- */
  const datedSections = [...ROLE_SECTIONS, 'education', 'volunteer'];
  const datedEntries = datedSections.flatMap((k) => visibleEntries(resume, k).map((e) => ({ ...e, section: k })));
  if (datedEntries.length) {
    const missingDates = datedEntries.filter((e) => !(e.start.trim() || e.end.trim()));
    checks.push(missingDates.length === 0
      ? check('dates-present', 'Dates and consistency', 6, 'pass', 'Every entry has dates', 'Dates help parsers build your timeline.')
      : check('dates-present', 'Dates and consistency', 6, missingDates.length === datedEntries.length ? 'fail' : 'warn',
        `${missingDates.length} entr${missingDates.length > 1 ? 'ies are' : 'y is'} missing dates`,
        `Add start and end dates (or "Present") to: ${missingDates.slice(0, 3).map((e) => e.role || e.school || e.org || 'an entry').join(', ')}.`,
        6 * fraction(datedEntries.length - missingDates.length, datedEntries.length)));

    const parsed = datedEntries.flatMap((e) => [e.start, e.end].filter((s) => s.trim()).map((s) => ({ raw: s, entry: e, date: parseDate(s) })));
    const unparsable = parsed.filter((p) => !p.date);
    const formats = new Set(parsed.filter((p) => p.date && p.date.format !== 'present').map((p) => p.date.format));
    const monthLevel = [...formats].filter((f) => f !== 'YYYY');
    const inconsistent = unparsable.length > 0 || new Set(monthLevel).size > 1;
    checks.push(inconsistent
      ? check('dates-format', 'Dates and consistency', 5, 'warn', unparsable.length ? 'Some dates could not be read' : 'Date formats are mixed',
        unparsable.length ? `Could not read: ${unparsable.slice(0, 3).map((p) => `"${p.raw}"`).join(', ')}. Use a format like "Jan 2021" or "2021".`
          : `Found ${[...formats].join(' and ')}. Pick one style and use it everywhere.`)
      : check('dates-format', 'Dates and consistency', 5, 'pass', 'Date format is consistent', 'All dates follow a readable pattern.'));

    const backwards = datedEntries.filter((e) => {
      const s = parseDate(e.start); const en = parseDate(e.end);
      return s && en && en.value < s.value;
    });
    checks.push(backwards.length
      ? check('dates-order', 'Dates and consistency', 5, 'fail', 'End date is before start date', `Check: ${backwards.slice(0, 3).map((e) => e.role || e.school || 'an entry').join(', ')}.`)
      : check('dates-order', 'Dates and consistency', 5, 'pass', 'Date ranges are in a valid order', 'No end date falls before its start date.'));

    const gaps = findGaps(datedEntries.filter((e) => ROLE_SECTIONS.includes(e.section)));
    if (gaps.length) {
      checks.push(check('gaps', 'Dates and consistency', 0, 'info', 'Gaps between roles',
        `${gaps.slice(0, 2).join('; ')}. Gaps are normal, but be ready to explain them. Do not hide them with invented dates.`, 0));
    }

    const incomplete = datedEntries.filter((e) => e.section !== 'education' && (!e.role.trim() || !e.org.trim()));
    checks.push(incomplete.length
      ? check('entry-complete', 'Dates and consistency', 6, 'warn', `${incomplete.length} role${incomplete.length > 1 ? 's' : ''} missing a title or organisation`,
        'Each role should show both the job title and who it was with.', 6 * fraction(datedEntries.length - incomplete.length, datedEntries.length))
      : check('entry-complete', 'Dates and consistency', 6, 'pass', 'Roles have titles and organisations', 'Each role is clearly identified.'));
  }

  const odd = text.match(/[•-⁃■-◿☀-➿\u{1F300}-\u{1FAFF}️ ​]/gu) ?? [];
  checks.push(odd.length
    ? check('characters', 'Formatting', 3, 'warn', 'Unusual symbols found', 'Emoji, decorative bullets and invisible spaces can turn into garbage in some parsers. Use plain text.')
    : check('characters', 'Formatting', 3, 'pass', 'Plain, parser-friendly text', 'No emoji or decorative symbols found.'));

  checks.push(check('layout', 'Formatting', 4, 'pass', 'Template is ATS-friendly',
    'All templates are single-column, use standard section headings and real text (no tables, images or text boxes). The PDF keeps selectable text.'));

  /* ---------- Length ---------- */
  const pages = options.pages ?? Math.max(1, Math.ceil(words / 550));
  if (words < 150) {
    checks.push(check('length-words', 'Length', 6, 'fail', 'Resume is very short', `Only ${words} words. Add real detail about your work, projects or education.`));
  } else if (words > 950) {
    checks.push(check('length-words', 'Length', 6, 'fail', 'Resume is very long', `${words} words. Trim older or less relevant detail.`));
  } else if (words < 250 || words > 800) {
    checks.push(check('length-words', 'Length', 6, 'warn', words < 250 ? 'Resume is on the short side' : 'Resume is on the long side', `${words} words.`));
  } else {
    checks.push(check('length-words', 'Length', 6, 'pass', 'Length is appropriate', `${words} words.`));
  }
  checks.push(pages <= 2
    ? check('length-pages', 'Length', 4, 'pass', pages === 1 ? 'Fits on one page' : 'Two pages', pages === 1 ? 'Good for early-career and short histories.' : 'Acceptable when the experience justifies it.')
    : check('length-pages', 'Length', 4, 'fail', `About ${pages} pages`, 'Most recruiters expect one or two pages. Keep the most relevant material.'));

  /* ---------- Unsupported or unclear information ---------- */
  const skillItems = visibleEntries(resume, 'skills')
    .flatMap((e) => e.items.split(/[,;|]/).map((s) => s.trim()).filter(Boolean));
  if (skillItems.length >= 4) {
    const evidence = normalizeText(
      ['experience', 'internships', 'projects', 'volunteer', 'education', 'certifications'].map((k) => sectionText(resume, k)).join(' ')
      + ' ' + resume.summary);
    const unbacked = skillItems.filter((s) => !containsTerm(evidence, s));
    const ratio = fraction(skillItems.length - unbacked.length, skillItems.length);
    checks.push(ratio >= 0.4
      ? check('skills-evidence', 'Clarity', 5, 'pass', 'Skills are backed by your experience', `${pct(ratio)} of listed skills also appear in your roles, projects or education.`)
      : check('skills-evidence', 'Clarity', 5, 'warn', 'Many skills are not shown in use',
        `${unbacked.slice(0, 5).join(', ')}${unbacked.length > 5 ? '…' : ''} appear only in the Skills list. Recruiters trust skills that are shown in real work. Remove any you cannot discuss in an interview.`, Math.min(5, ratio * 12.5)));
  }

  /* ---------- Keyword alignment (needs a job description) ---------- */
  let keywords = null;
  if (jobDescription.trim()) {
    const list = extractKeywords(jobDescription);
    const result = matchKeywords(list, sectionTexts(resume));
    keywords = { ...result, total: list.length };
    if (list.length) {
      const c = result.coverage;
      checks.push(check('keywords', 'Keyword alignment', 15, c >= 70 ? 'pass' : c >= 40 ? 'warn' : 'fail',
        `${c}% of the job's key terms appear in your resume`,
        c >= 70 ? 'Good alignment. These come from your own content.'
          : 'Missing terms are shown below. Add one only if you truly have that skill or experience.', 15 * Math.min(1, c / 70)));
    }
  }

  return summarise(checks, keywords, { words, pages });
}

function findGaps(entries) {
  const spans = entries
    .map((e) => ({ s: parseDate(e.start), e: parseDate(e.end), name: e.org || e.role }))
    .filter((x) => x.s && x.e)
    .sort((a, b) => a.s.value - b.s.value);
  const gaps = [];
  for (let i = 1; i < spans.length; i += 1) {
    const prevEnd = Math.max(...spans.slice(0, i).map((x) => x.e.value));
    const months = spans[i].s.value - prevEnd;
    if (months > 6) gaps.push(`About ${months} months before ${spans[i].name || 'a role'}`);
  }
  return gaps;
}

function summarise(checks, keywords, stats) {
  const scored = checks.filter((c) => c.weight > 0);
  const max = scored.reduce((n, c) => n + c.weight, 0);
  const earned = scored.reduce((n, c) => n + c.earned, 0);
  const score = max ? Math.round((earned / max) * 100) : 0;
  const label = score >= 85 ? 'Strong' : score >= 70 ? 'Good' : score >= 50 ? 'Needs work' : 'Significant gaps';

  const categories = [...new Set(checks.map((c) => c.category))].map((name) => {
    const items = checks.filter((c) => c.category === name);
    const w = items.reduce((n, c) => n + c.weight, 0);
    const e = items.reduce((n, c) => n + c.earned, 0);
    return { name, score: w ? Math.round((e / w) * 100) : null, checks: items };
  });

  return {
    score, label, categories, keywords, stats,
    strengths: checks.filter((c) => c.status === 'pass' && c.weight > 0 && c.id !== 'layout'),
    problems: checks.filter((c) => c.status === 'fail' || c.status === 'warn'),
    notes: checks.filter((c) => c.status === 'info'),
    hasJobDescription: Boolean(keywords),
  };
}
