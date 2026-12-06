import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import '@fontsource/source-serif-4/latin-400.css';
import '@fontsource/source-serif-4/latin-600.css';
import '@fontsource/source-serif-4/latin-700.css';
import './styles/app.css';
import './styles/resume.css';

import {
  initStore, subscribe, getActive, listResumes, getSaveStatus, isStorageAvailable,
  setActive, createResume, createSample, duplicateActive, renameActive, deleteActive,
  exportActiveJson, importResumeJson,
} from './state/store.js';
import { initPreview, renderPreview, downloadPdf, onPageInfo } from './render/preview.js';
import { PAGE_SIZES } from './state/resume.js';
import { renderEditor } from './ui/editorTab.js';
import { renderImport } from './ui/importTab.js';
import { renderTailor } from './ui/tailorTab.js';
import { renderAts } from './ui/atsTab.js';
import { renderAi } from './ui/aiTab.js';
import { renderDesign } from './ui/designTab.js';
import { askText, confirmDialog, toast, downloadFile } from './ui/dialogs.js';
import { escapeHtml as esc, slugify } from './utils/text.js';

const $ = (sel) => document.querySelector(sel);
const content = $('#tab-content');

const TABS = [
  { id: 'edit', label: 'Edit', render: () => renderEditor(content) },
  { id: 'import', label: 'Import', render: () => renderImport(content, { goToEdit: () => showTab('edit') }) },
  { id: 'tailor', label: 'Tailor', render: () => renderTailor(content) },
  { id: 'ai', label: 'AI assist', render: () => renderAi(content, { goTo: showTab }) },
  { id: 'ats', label: 'ATS check', render: () => renderAts(content, { goTo: showTab }) },
  { id: 'design', label: 'Design', render: () => renderDesign(content) },
];
let activeTab = 'edit';

function clearHandlers() {
  content.onclick = content.oninput = content.onchange = null;
}

function showTab(id) {
  activeTab = id;
  clearHandlers();
  $('#tabs').innerHTML = TABS.map((t) =>
    `<button role="tab" id="tab-${t.id}" aria-selected="${t.id === id}" class="${t.id === id ? 'active' : ''}" data-tab="${t.id}">${t.label}</button>`).join('');
  TABS.find((t) => t.id === id).render();
}

function renderHeader() {
  const resumes = listResumes();
  const active = getActive();
  $('#resume-select').innerHTML = resumes.map((r) => `<option value="${r.id}" ${r.id === active.id ? 'selected' : ''}>${esc(r.name)}</option>`).join('');
}

function renderStatus() {
  const s = getSaveStatus();
  const el = $('#save-status');
  el.dataset.state = s;
  el.textContent = !isStorageAvailable() ? 'Not saved: browser storage is blocked. Export JSON to keep your work.'
    : s === 'saving' ? 'Saving…' : 'Saved in this browser';
}

function applyZoom() {
  const scroll = $('#paper-scroll');
  const paper = $('#paper');
  const pageW = PAGE_SIZES[getActive().design.pageSize].widthIn * 96;
  paper.style.zoom = Math.min(1, (scroll.clientWidth - 24) / pageW) || 1;
}

function refreshPreview() {
  renderPreview(getActive());
  applyZoom();
}

/* ---------- wiring ---------- */
initStore();
initPreview({ paper: $('#paper'), printRoot: $('#print-root') });

onPageInfo((info) => {
  const badge = $('#page-badge');
  badge.textContent = `${info.pages} page${info.pages > 1 ? 's' : ''}${info.shrunk ? ` · fitted to ${Math.round(info.scale * 100)}%` : ''}`;
  badge.dataset.warn = info.pages > 2 ? 'true' : 'false';
});

subscribe((type) => {
  if (type === 'status') return renderStatus();
  refreshPreview();
  if (type === 'structure') {
    renderHeader();
    // Re-render the active tab, but keep keyboard focus where it was when possible.
    const focused = document.activeElement?.id;
    showTab(activeTab);
    if (focused) document.getElementById(focused)?.focus();
  }
});

$('#tabs').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-tab]');
  if (btn) showTab(btn.dataset.tab);
});
$('#tabs').addEventListener('keydown', (e) => {
  if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
  const i = TABS.findIndex((t) => t.id === activeTab);
  const next = TABS[(i + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length];
  showTab(next.id);
  $(`#tab-${next.id}`).focus();
});

$('#resume-select').addEventListener('change', (e) => setActive(e.target.value));
$('#btn-pdf').addEventListener('click', () => downloadPdf(getActive()));

const manageMenu = $('#manage-menu');
manageMenu.addEventListener('click', async (e) => {
  const cmd = e.target.closest('[data-cmd]')?.dataset.cmd;
  if (!cmd) return;
  manageMenu.open = false;
  const resume = getActive();

  if (cmd === 'new') {
    const name = await askText({ title: 'New blank resume', label: 'Name (only you see this)', value: 'My resume', confirmLabel: 'Create' });
    if (name) { createResume(name); showTab('edit'); }
  } else if (cmd === 'sample') {
    createSample(); showTab('edit');
    toast('Loaded a fictional sample resume.');
  } else if (cmd === 'duplicate') {
    duplicateActive(); toast('Duplicated.');
  } else if (cmd === 'rename') {
    const name = await askText({ title: 'Rename resume', label: 'Name', value: resume.name });
    if (name) renameActive(name);
  } else if (cmd === 'export') {
    downloadFile(`${slugify(resume.name)}.json`, exportActiveJson(), 'application/json');
    toast('Exported. Keep this file as a backup.');
  } else if (cmd === 'import') {
    $('#json-file').click();
  } else if (cmd === 'delete') {
    if (await confirmDialog({ title: `Delete “${resume.name}”?`, message: 'This removes it from this browser. Export it first if you may need it again.', confirmLabel: 'Delete', danger: true })) {
      deleteActive(); toast('Deleted.');
    }
  }
});
document.addEventListener('click', (e) => { if (!manageMenu.contains(e.target)) manageMenu.open = false; });

$('#json-file').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    importResumeJson(await file.text());
    toast('Resume imported.');
  } catch (err) {
    toast(err instanceof SyntaxError ? 'That file is not valid JSON.' : err.message, 'error');
  }
});

document.querySelectorAll('[data-view-btn]').forEach((btn) => btn.addEventListener('click', () => {
  document.body.dataset.view = btn.dataset.viewBtn;
  document.querySelectorAll('[data-view-btn]').forEach((b) => b.classList.toggle('active', b === btn));
  applyZoom();
}));

new ResizeObserver(applyZoom).observe($('#paper-scroll'));
window.addEventListener('afterprint', refreshPreview);

renderHeader();
renderStatus();
showTab('edit');
refreshPreview();
document.fonts?.ready.then(refreshPreview); // re-measure once the bundled fonts are loaded
