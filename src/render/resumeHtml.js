import { SECTIONS, isEntryEmpty } from '../state/sections.js';
import { escapeHtml as esc, toLines, safeHref, displayUrl } from '../utils/text.js';

/**
 * Converts a resume object into semantic HTML. Every template uses this exact
 * markup (plain headings, paragraphs and lists, no tables or images) and only
 * differs in CSS, which keeps the output readable by ATS parsers.
 */

const dateRange = (start, end) => [start, end].map((s) => (s ?? '').trim()).filter(Boolean).join(' – ');

const row = (left, right, cls = '') =>
  left || right
    ? `<div class="r-row ${cls}"><span class="r-left">${left}</span>${right ? `<span class="r-right">${esc(right)}</span>` : ''}</div>`
    : '';

const bullets = (text) => {
  const lines = toLines(text);
  return lines.length ? `<ul>${lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : '';
};

function link(url, label) {
  const href = safeHref(url);
  const text = esc(label || displayUrl(url));
  return href ? `<a href="${esc(href)}">${text}</a>` : text;
}

const entryRenderers = {
  experience: roleEntry,
  internships: roleEntry,
  volunteer: roleEntry,

  projects: (e) => `<div class="r-entry">
    ${row(`<strong>${esc(e.name)}</strong>${e.link ? ' | ' + link(e.link) : ''}`, '')}
    ${e.tech ? `<div class="r-sub">Tools: ${esc(e.tech)}</div>` : ''}
    ${bullets(e.bullets)}</div>`,

  education: (e) => {
    const degree = [e.degree, e.field].filter(Boolean).join(', ');
    return `<div class="r-entry">
      ${row(`<strong>${esc(e.school)}</strong>`, dateRange(e.start, e.end))}
      ${row(esc(degree), e.location, 'r-sub')}
      ${bullets(e.bullets)}</div>`;
  },

  skills: (e) => `<p class="r-skill">${e.category ? `<strong>${esc(e.category)}:</strong> ` : ''}${esc(e.items)}</p>`,

  certifications: (e) => `<div class="r-entry r-compact">
    ${row(`<strong>${esc(e.name)}</strong>${e.issuer ? ' — ' + esc(e.issuer) : ''}`, e.date)}</div>`,

  achievements: (e) => `<li>${esc(e.text)}</li>`,

  languages: (e) => `<span class="r-lang">${esc(e.language)}${e.level ? ' (' + esc(e.level) + ')' : ''}</span>`,
};

function roleEntry(e) {
  return `<div class="r-entry">
    ${row(`<strong>${esc(e.role)}</strong>`, dateRange(e.start, e.end))}
    ${row(esc(e.org), e.location, 'r-sub')}
    ${bullets(e.bullets)}</div>`;
}

function renderSection(key, resume) {
  const def = SECTIONS[key];
  if (resume.hidden[key]) return '';

  if (key === 'summary') {
    return resume.summary.trim()
      ? `<section class="r-section"><h2>${def.title}</h2><p>${esc(resume.summary.trim())}</p></section>`
      : '';
  }

  const entries = (resume.sections[key] ?? []).filter((e) => !isEntryEmpty(e));
  if (!entries.length) return '';
  const html = entries.map(entryRenderers[key]);
  const wrapped =
    key === 'achievements' ? `<ul>${html.join('')}</ul>`
    : key === 'languages' ? `<p>${html.join(' | ')}</p>`
    : html.join('');
  return `<section class="r-section r-${key}"><h2>${def.title}</h2>${wrapped}</section>`;
}

function renderHeader(basics) {
  const links = basics.links
    .filter((l) => l.url.trim())
    .map((l) => link(l.url, l.label.trim() ? `${l.label.trim()}: ${displayUrl(l.url)}` : ''));
  const contact = [
    basics.location && esc(basics.location),
    basics.email && link('mailto:' + basics.email.trim(), basics.email.trim()),
    basics.phone && esc(basics.phone),
    ...links,
  ].filter(Boolean);

  return `<header class="r-header">
    <div class="r-identity">
      <h1>${esc(basics.fullName) || '<span class="r-placeholder">Your name</span>'}</h1>
      ${basics.headline ? `<p class="r-headline">${esc(basics.headline)}</p>` : ''}
    </div>
    ${contact.length ? `<p class="r-contact">${contact.map((c) => `<span>${c}</span>`).join('')}</p>` : ''}
  </header>`;
}

export function renderResumeHtml(resume) {
  const body = resume.sectionOrder.map((key) => renderSection(key, resume)).join('');
  return `<article class="resume tpl-${resume.template}">${renderHeader(resume.basics)}${body}</article>`;
}
