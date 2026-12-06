import { getActive, setPath, updateActive } from '../state/store.js';
import { SECTIONS, LINK_FIELDS } from '../state/sections.js';
import { createEntry } from '../state/resume.js';
import { escapeHtml as esc, uid } from '../utils/text.js';
import { confirmDialog } from './dialogs.js';

/**
 * Form editor. The DOM is built once per structural change (add / remove / move) and typing only
 * updates state, so inputs never lose focus while the live preview refreshes.
 */

const openSections = new Set(['basics', 'summary', 'experience']);

const move = (arr, from, to) => {
  if (to < 0 || to >= arr.length) return;
  const [item] = arr.splice(from, 1);
  arr.splice(to, 0, item);
};

function field(path, f, value, idBase) {
  const id = `${idBase}-${f.key}`;
  const width = f.half ? 'w-half' : f.quarter ? 'w-quarter' : 'w-full';
  const common = `id="${id}" data-path="${path}" ${f.placeholder ? `placeholder="${esc(f.placeholder)}"` : ''}`;
  const control = f.type === 'bullets' || f.type === 'textarea'
    ? `<textarea ${common} rows="${f.type === 'bullets' ? 4 : 2}">${esc(value)}</textarea>`
    : `<input type="text" ${common} value="${esc(value)}" autocomplete="off" />`;
  return `<div class="field ${width}"><label for="${id}">${esc(f.label)}</label>${control}</div>`;
}

function entryCard(key, entry, index, total) {
  const def = SECTIONS[key];
  const title = def.label(entry) || `New entry`;
  const fields = def.fields.map((f) => field(`sections.${key}.${index}.${f.key}`, f, entry[f.key], `${key}-${index}`)).join('');
  return `<div class="entry-card" data-entry-id="${entry.id}">
    <div class="entry-head">
      <span class="entry-title">${esc(title.length > 48 ? title.slice(0, 48) + '…' : title)}</span>
      <span class="icon-group">
        <button class="icon-btn" data-action="move-entry" data-section="${key}" data-index="${index}" data-dir="-1" aria-label="Move up" ${index === 0 ? 'disabled' : ''}>↑</button>
        <button class="icon-btn" data-action="move-entry" data-section="${key}" data-index="${index}" data-dir="1" aria-label="Move down" ${index === total - 1 ? 'disabled' : ''}>↓</button>
        <button class="icon-btn danger" data-action="remove-entry" data-section="${key}" data-index="${index}" aria-label="Remove entry">✕</button>
      </span>
    </div>
    <div class="fields">${fields}</div>
  </div>`;
}

function sectionCard(key, resume, position, count) {
  const def = SECTIONS[key];
  const visible = !resume.hidden[key];
  const header = `<summary>
      <span class="card-title">${def.title}</span>
      ${def.kind === 'list' ? `<span class="count">${resume.sections[key].length}</span>` : ''}
      ${visible ? '' : '<span class="tag">Hidden</span>'}
    </summary>`;
  const tools = `<div class="card-tools">
      <label class="check"><input type="checkbox" data-action="toggle-visible" data-section="${key}" ${visible ? 'checked' : ''}/> Show in resume</label>
      <span class="icon-group">
        <button class="icon-btn" data-action="move-section" data-section="${key}" data-dir="-1" aria-label="Move ${def.title} section up" ${position === 0 ? 'disabled' : ''}>↑</button>
        <button class="icon-btn" data-action="move-section" data-section="${key}" data-dir="1" aria-label="Move ${def.title} section down" ${position === count - 1 ? 'disabled' : ''}>↓</button>
      </span>
    </div>`;

  let body;
  if (key === 'summary') {
    body = `<div class="field w-full"><label for="summary-text">Write 2–4 lines about your focus and experience. Only include what is true.</label>
      <textarea id="summary-text" data-path="summary" rows="5">${esc(resume.summary)}</textarea></div>`;
  } else {
    const entries = resume.sections[key];
    body = (entries.length ? entries.map((e, i) => entryCard(key, e, i, entries.length)).join('') : '<p class="muted">Nothing here yet.</p>')
      + `<button class="btn btn-soft" data-action="add-entry" data-section="${key}">+ ${def.addLabel}</button>`;
  }
  return `<details class="card" data-key="${key}" ${openSections.has(key) ? 'open' : ''}>${header}<div class="card-body">${tools}${body}</div></details>`;
}

function basicsCard(resume) {
  const b = resume.basics;
  const f = (key, label, ph, cls) => field(`basics.${key}`, { key, label, placeholder: ph, ...cls }, b[key], 'basics');
  const links = b.links.map((l, i) => `<div class="link-row">${LINK_FIELDS.map((lf) => field(`basics.links.${i}.${lf.key}`, lf, l[lf.key], `link-${i}`)).join('')}
      <button class="icon-btn danger" data-action="remove-link" data-index="${i}" aria-label="Remove link">✕</button></div>`).join('');
  return `<details class="card" data-key="basics" ${openSections.has('basics') ? 'open' : ''}>
    <summary><span class="card-title">Contact details</span></summary>
    <div class="card-body"><div class="fields">
      ${f('fullName', 'Full name', 'Your name', { half: true })}
      ${f('headline', 'Professional headline', 'e.g. Operations Analyst', { half: true })}
      ${f('email', 'Email', 'you@example.com', { half: true })}
      ${f('phone', 'Phone', '+1 555 010 0100', { half: true })}
      ${f('location', 'Location', 'City, Country', { half: true })}
    </div>
    <h3 class="sub-title">Links</h3>${links}
    <button class="btn btn-soft" data-action="add-link">+ Add link</button></div></details>`;
}

export function renderEditor(container) {
  const resume = getActive();
  const order = resume.sectionOrder;
  container.innerHTML = `<div class="stack">
    <p class="hint">Everything you type appears in the preview instantly. Nothing is uploaded; it is saved in this browser only.</p>
    ${basicsCard(resume)}
    ${order.map((key, i) => sectionCard(key, resume, i, order.length)).join('')}
  </div>`;

  container.querySelectorAll('details.card').forEach((d) => d.addEventListener('toggle', () => {
    d.open ? openSections.add(d.dataset.key) : openSections.delete(d.dataset.key);
  }));

  container.oninput = (e) => {
    const path = e.target.dataset?.path;
    if (path) setPath(path, e.target.value);
  };

  container.onclick = async (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn || btn.tagName === 'INPUT') return;
    const { action, section, index, dir } = btn.dataset;
    const i = Number(index);
    const d = Number(dir);

    if (action === 'add-entry') {
      const entry = createEntry(section);
      openSections.add(section);
      updateActive((r) => r.sections[section].push(entry), 'structure');
      container.querySelector(`[data-entry-id="${entry.id}"] input, [data-entry-id="${entry.id}"] textarea`)?.focus();
    } else if (action === 'remove-entry') {
      const entry = getActive().sections[section][i];
      const hasContent = Object.entries(entry).some(([k, v]) => k !== 'id' && String(v).trim());
      if (hasContent && !(await confirmDialog({ title: 'Remove this entry?', message: 'Its content will be deleted from this resume.', confirmLabel: 'Remove', danger: true }))) return;
      updateActive((r) => r.sections[section].splice(i, 1), 'structure');
    } else if (action === 'move-entry') {
      updateActive((r) => move(r.sections[section], i, i + d), 'structure');
    } else if (action === 'move-section') {
      updateActive((r) => { const at = r.sectionOrder.indexOf(section); move(r.sectionOrder, at, at + d); }, 'structure');
    } else if (action === 'add-link') {
      updateActive((r) => r.basics.links.push({ id: uid(), label: '', url: '' }), 'structure');
    } else if (action === 'remove-link') {
      updateActive((r) => r.basics.links.splice(i, 1), 'structure');
    }
  };

  container.onchange = (e) => {
    if (e.target.dataset?.action === 'toggle-visible') {
      const key = e.target.dataset.section;
      updateActive((r) => { r.hidden[key] = !e.target.checked; }, 'structure');
    }
  };
}
