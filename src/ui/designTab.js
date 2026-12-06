import { getActive, updateActive } from '../state/store.js';
import { TEMPLATES } from '../render/templates.js';
import { ACCENTS, PAGE_SIZES } from '../state/resume.js';
import { getPageInfo } from '../render/preview.js';
import { escapeHtml as esc } from '../utils/text.js';

export function renderDesign(container) {
  const r = getActive();
  const d = r.design;
  container.innerHTML = `<div class="stack">
    <p class="hint">Switching templates never changes your content. All four are single-column with standard headings, so ATS parsers read them cleanly.</p>
    <fieldset class="card pad"><legend class="card-title">Template</legend>
      <div class="template-grid">${TEMPLATES.map((t) => `
        <label class="template-card ${r.template === t.id ? 'selected' : ''}">
          <input type="radio" name="template" value="${t.id}" ${r.template === t.id ? 'checked' : ''} />
          <strong>${t.name}</strong><span class="muted small">${esc(t.description)}</span>
        </label>`).join('')}</div>
    </fieldset>

    <div class="card pad"><div class="fields">
      <div class="field w-half"><label for="accent">Accent colour</label>
        <select id="accent">${Object.entries(ACCENTS).map(([k, a]) => `<option value="${k}" ${d.accent === k ? 'selected' : ''}>${a.label}</option>`).join('')}</select></div>
      <div class="field w-half"><label for="page-size">Page size</label>
        <select id="page-size">${Object.entries(PAGE_SIZES).map(([k, p]) => `<option value="${k}" ${d.pageSize === k ? 'selected' : ''}>${p.label}</option>`).join('')}</select></div>
      <div class="field w-full"><label for="font-scale">Text size: <output id="font-out">${Math.round(d.fontScale * 100)}%</output></label>
        <input id="font-scale" type="range" min="0.85" max="1.1" step="0.01" value="${d.fontScale}" /></div>
      <div class="field w-full"><label class="check"><input id="auto-fit" type="checkbox" ${d.autoFit ? 'checked' : ''} />
        Fit to one page when it is close (shrinks text up to 12%, never removes content)</label></div>
    </div>
    <p class="muted small" id="fit-note"></p></div>
  </div>`;

  const note = () => {
    const info = getPageInfo();
    container.querySelector('#fit-note').textContent =
      `Currently ${info.pages} page${info.pages > 1 ? 's' : ''}` + (info.shrunk ? `, text scaled to ${Math.round(info.scale * 100)}% to fit one page.` : '.')
      + (info.pages > 1 ? ' Content that genuinely needs two pages is kept.' : '');
  };
  note();

  container.onchange = (e) => {
    const t = e.target;
    if (t.name === 'template') updateActive((x) => { x.template = t.value; }, 'structure');
    else if (t.id === 'accent') updateActive((x) => { x.design.accent = t.value; });
    else if (t.id === 'page-size') updateActive((x) => { x.design.pageSize = t.value; });
    else if (t.id === 'auto-fit') updateActive((x) => { x.design.autoFit = t.checked; });
    if (t.id !== 'font-scale') setTimeout(note, 0);
  };
  container.oninput = (e) => {
    if (e.target.id === 'font-scale') {
      container.querySelector('#font-out').textContent = `${Math.round(e.target.value * 100)}%`;
      updateActive((x) => { x.design.fontScale = Number(e.target.value); });
      note();
    }
  };
}
