import { getActive, addResume, updateActive, setPath } from '../state/store.js';
import { loadAiSettings, saveAiSettings, clearAiSettings, DEFAULT_MODEL, KEY_URL } from '../ai/settings.js';
import { generateJson, AiError } from '../ai/client.js';
import { buildTailorPrompt, buildCreatePrompt } from '../ai/prompts.js';
import { buildTailorProposal, applyChanges, buildResumeFromNotes } from '../ai/guard.js';
import { runAtsScan } from '../analysis/ats.js';
import { cloneResume } from '../state/resume.js';
import { escapeHtml as esc } from '../utils/text.js';
import { toast } from './dialogs.js';

/** Optional AI assist. Nothing is sent anywhere until the user clicks one of the AI buttons. */
const ui = {
  mode: 'tailor', busy: false, error: '', jobTitle: '', notes: '',
  tailor: null,   // { changes, notes, selected:Set, resumeId, jd, title }
  created: null,  // { resume, warnings, notes, jd }
};

const friendly = (err) => (err instanceof AiError ? err.message : 'Something went wrong. Please try again.');

export function renderAi(container, { goTo }) {
  container.__goTo = goTo;
  const resume = getActive();
  const settings = loadAiSettings();
  const hasKey = Boolean(settings.apiKey);

  container.innerHTML = `<div class="stack">
    <p class="hint">Let AI rewrite your resume for a specific job. It may only use facts already in your resume or notes. Every change is shown to you first, and risky ones are unticked.</p>
    ${keyCard(settings, hasKey)}
    ${hasKey ? workCard(resume) : ''}
    ${ui.error ? `<p class="alert alert-error" role="alert">${esc(ui.error)}</p>` : ''}
    ${ui.busy ? '<p class="muted" role="status">AI is working… this can take 10–30 seconds.</p>' : ''}
    ${ui.mode === 'tailor' && ui.tailor && ui.tailor.resumeId === resume.id ? tailorResults(resume) : ''}
    ${ui.mode === 'create' && ui.created ? createResults() : ''}
  </div>`;

  wireKeyCard(container);
  if (!hasKey) return;
  wireWork(container, resume, goTo);
}

/* ---------- key setup ---------- */
function keyCard(settings, hasKey) {
  return `<details class="card" ${hasKey ? '' : 'open'}>
    <summary><span class="card-title">AI key ${hasKey ? '<span class="tag ok">Added</span>' : '<span class="tag">Needed</span>'}</span></summary>
    <div class="card-body">
      <p class="muted small">AI features use Google's Gemini service with <strong>your own key</strong>. Get one at <a href="${KEY_URL}" target="_blank" rel="noopener">aistudio.google.com/apikey</a> (sign in with a Google account, click “Create API key”). Google may offer free usage; check their current limits.</p>
      <p class="muted small"><strong>Privacy:</strong> the key is saved only in this browser. When you click an AI button, your resume text and the job description are sent to Google. Nothing is sent otherwise. Don't use this on a shared computer.</p>
      <div class="field w-full"><label for="ai-key">API key</label>
        <input id="ai-key" type="password" autocomplete="off" placeholder="${hasKey ? '•••••••• (saved)' : 'Paste your key'}" /></div>
      <div class="field w-full"><label for="ai-model">Model name</label>
        <input id="ai-model" type="text" value="${esc(settings.model)}" placeholder="${DEFAULT_MODEL}" /></div>
      <div class="row-actions">
        <button class="btn btn-primary" id="ai-save">Save key</button>
        ${hasKey ? '<button class="btn btn-ghost" id="ai-clear">Remove key</button>' : ''}
      </div>
    </div></details>`;
}

function wireKeyCard(container) {
  container.querySelector('#ai-save').onclick = () => {
    const current = loadAiSettings();
    const apiKey = container.querySelector('#ai-key').value.trim() || current.apiKey;
    if (!apiKey) { ui.error = 'Paste your API key first.'; return rerender(container); }
    saveAiSettings({ apiKey, model: container.querySelector('#ai-model').value });
    ui.error = '';
    toast('AI key saved in this browser.');
    rerender(container);
  };
  container.querySelector('#ai-clear')?.addEventListener('click', () => {
    clearAiSettings();
    toast('AI key removed.');
    rerender(container);
  });
}

/* ---------- main controls ---------- */
function workCard(resume) {
  const jd = resume.jobDescription;
  return `<div class="card pad">
    <div class="seg" role="tablist" aria-label="AI mode">
      <button class="${ui.mode === 'tailor' ? 'active' : ''}" data-mode="tailor">Tailor this resume to a job</button>
      <button class="${ui.mode === 'create' ? 'active' : ''}" data-mode="create">Create a new resume from my notes</button>
    </div>
    <div class="fields" style="margin-top:12px">
      <div class="field w-full"><label for="ai-title">Job title you are applying for</label>
        <input id="ai-title" type="text" value="${esc(ui.jobTitle)}" placeholder="e.g. Operations Analyst" /></div>
      <div class="field w-full"><label for="ai-jd">Job description</label>
        <textarea id="ai-jd" rows="7" placeholder="Paste the full job posting here…">${esc(jd)}</textarea></div>
      ${ui.mode === 'create' ? `<div class="field w-full"><label for="ai-notes">Your details (the only facts the AI may use)</label>
        <textarea id="ai-notes" rows="9" placeholder="Name, contact details, each job with company, title, dates and what you did, education, skills, certifications, languages…">${esc(ui.notes)}</textarea></div>` : ''}
    </div>
    <div class="row-actions">
      <button class="btn btn-primary" id="ai-run" ${ui.busy ? 'disabled' : ''}>${ui.mode === 'tailor' ? 'Tailor with AI' : 'Create resume with AI'}</button>
      <span class="muted small">${ui.mode === 'tailor' ? 'Your current resume stays unchanged until you apply.' : 'A new resume is created for you to review.'}</span>
    </div>
  </div>`;
}

function wireWork(container, resume, goTo) {
  container.querySelectorAll('[data-mode]').forEach((b) => (b.onclick = () => { ui.mode = b.dataset.mode; ui.error = ''; rerender(container); }));
  container.querySelector('#ai-title').oninput = (e) => { ui.jobTitle = e.target.value; };
  container.querySelector('#ai-jd').oninput = (e) => setPath('jobDescription', e.target.value);
  container.querySelector('#ai-notes')?.addEventListener('input', (e) => { ui.notes = e.target.value; });

  container.querySelector('#ai-run').onclick = async () => {
    const jd = getActive().jobDescription.trim();
    const title = ui.jobTitle.trim();
    if (!title || !jd) { ui.error = 'Please enter both the job title and the job description.'; return rerender(container); }
    if (ui.mode === 'create' && ui.notes.trim().length < 80) { ui.error = 'Please add your details (jobs, education, skills) so the AI has real facts to use.'; return rerender(container); }
    ui.busy = true; ui.error = ''; rerender(container);
    try {
      if (ui.mode === 'tailor') await runTailor(getActive(), title, jd);
      else await runCreate(title, jd);
    } catch (err) {
      ui.error = friendly(err);
    }
    ui.busy = false;
    rerender(container);
  };

  wireResults(container, goTo);
}

async function runTailor(resume, title, jd) {
  const { system, user } = buildTailorPrompt(resume, title, jd);
  const ai = await generateJson({ system, user });
  const { changes, notes } = buildTailorProposal(resume, ai, jd);
  ui.tailor = { changes, notes, resumeId: resume.id, jd, title, selected: new Set(changes.filter((c) => !c.flags.length).map((c) => c.id)) };
}

async function runCreate(title, jd) {
  const { system, user } = buildCreatePrompt(ui.notes, title, jd);
  const ai = await generateJson({ system, user });
  const built = buildResumeFromNotes(ai, ui.notes, `${title} (AI draft)`);
  built.resume.jobDescription = jd;
  ui.created = { ...built, jd };
}

/* ---------- results ---------- */
function atsOf(resume, jd) {
  const r = runAtsScan(resume, jd);
  return { score: r.score, coverage: r.keywords?.coverage ?? null };
}

function tailorResults(resume) {
  const t = ui.tailor;
  if (!t.changes.length) {
    return `<div class="card pad"><h3 class="card-title">No changes proposed</h3>
      <p class="muted">The AI found nothing it could improve without adding new facts.</p>${notesList(t.notes)}</div>`;
  }
  const candidate = applyChanges(resume, t.changes, t.selected);
  const before = atsOf(resume, t.jd);
  const after = atsOf(candidate, t.jd);
  return `<div class="card pad">
    <h3 class="card-title">Review the AI's suggestions for “${esc(t.title)}”</h3>
    <div class="compare" role="status">
      <div><span class="muted small">ATS score now</span><strong>${before.score}</strong></div>
      <span aria-hidden="true">→</span>
      <div><span class="muted small">With selected changes</span><strong>${after.score}</strong></div>
      ${before.coverage !== null ? `<div><span class="muted small">Keyword coverage</span><strong>${before.coverage}% → ${after.coverage}%</strong></div>` : ''}
    </div>
    <p class="muted small">Not a guarantee of any result. Untick anything you don't want. Items with a warning are unticked on purpose.</p>
    ${t.changes.map((c) => `<div class="ai-change ${c.flags.length ? 'flagged' : ''}">
      <label class="check"><input type="checkbox" data-pick="${esc(c.id)}" ${t.selected.has(c.id) ? 'checked' : ''} /> <strong>${esc(c.label)}</strong></label>
      ${c.flags.map((f) => `<p class="alert alert-warn small">⚠ ${esc(f)}</p>`).join('')}
      <div class="diff"><div><span class="muted small">Before</span><pre>${esc(c.before || '(empty)')}</pre></div>
      <div><span class="muted small">After</span><pre>${esc(c.after)}</pre></div></div>
    </div>`).join('')}
    ${notesList(t.notes)}
    <div class="row-actions">
      <button class="btn btn-primary" id="ai-save-copy" ${t.selected.size ? '' : 'disabled'}>Save as a new resume (recommended)</button>
      <button class="btn btn-ghost" id="ai-apply" ${t.selected.size ? '' : 'disabled'}>Apply to this resume</button>
    </div>
  </div>`;
}

function createResults() {
  const c = ui.created;
  const r = c.resume;
  const ats = atsOf(r, c.jd);
  return `<div class="card pad">
    <h3 class="card-title">Draft created</h3>
    <p>${esc(r.basics.fullName || 'No name found')} · ATS score <strong>${ats.score}</strong>${ats.coverage !== null ? ` · keyword coverage <strong>${ats.coverage}%</strong>` : ''}</p>
    ${c.warnings.length ? `<p class="alert alert-warn"><strong>Check these before using it:</strong></p><ul class="plain-list">${c.warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>`
      : '<p class="muted">Every fact in the draft was found in your notes.</p>'}
    ${notesList(c.notes)}
    <button class="btn btn-primary" id="ai-open-draft">Open the draft in the editor</button>
  </div>`;
}

const notesList = (notes) => (notes.length
  ? `<h4 class="sub-title">Notes from the AI (gaps and skipped items)</h4><ul class="plain-list">${notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : '');

function wireResults(container, goTo) {
  container.querySelectorAll('[data-pick]').forEach((box) => (box.onchange = () => {
    box.checked ? ui.tailor.selected.add(box.dataset.pick) : ui.tailor.selected.delete(box.dataset.pick);
    rerender(container);
  }));

  container.querySelector('#ai-save-copy')?.addEventListener('click', () => {
    const t = ui.tailor;
    const base = getActive();
    const next = cloneResume(applyChanges(base, t.changes, t.selected), `${base.name} – ${t.title}`);
    next.jobDescription = t.jd;
    next.changeLog = [...base.changeLog, { at: Date.now(), description: `AI tailored for ${t.title}`, reason: 'Wording and order only; reviewed and approved by you.' }];
    addResume(next);
    ui.tailor = null;
    toast('Saved as a new resume. Your original is unchanged.');
    goTo('edit');
  });

  container.querySelector('#ai-apply')?.addEventListener('click', () => {
    const t = ui.tailor;
    const applied = applyChanges(getActive(), t.changes, t.selected);
    updateActive((r) => {
      r.basics.headline = applied.basics.headline;
      r.summary = applied.summary;
      r.sections = applied.sections;
      r.changeLog.push({ at: Date.now(), description: `AI tailored for ${t.title}`, reason: 'Wording and order only; reviewed and approved by you.' });
    }, 'structure');
    ui.tailor = null;
    toast('Changes applied.');
  });

  container.querySelector('#ai-open-draft')?.addEventListener('click', () => {
    addResume(ui.created.resume);
    ui.created = null;
    toast('Draft opened. Please review every section.');
    goTo('edit');
  });
}

function rerender(container) {
  renderAi(container, { goTo: container.__goTo });
}
