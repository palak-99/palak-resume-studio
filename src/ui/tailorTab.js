import { getActive, setPath, updateActive } from '../state/store.js';
import { analyzeTailoring, applyChange } from '../analysis/tailor.js';
import { escapeHtml as esc } from '../utils/text.js';
import { toast } from './dialogs.js';

let analyzedFor = null;           // resume id whose analysis is currently shown
const undoStack = [];             // in-memory snapshots, last 10 changes

const snapshot = (r) => JSON.stringify({ summary: r.summary, headline: r.basics.headline, sections: r.sections });

export function renderTailor(container) {
  const resume = getActive();
  const jd = resume.jobDescription;
  const show = analyzedFor === resume.id && jd.trim();
  const a = show ? analyzeTailoring(resume, jd) : null;

  container.innerHTML = `<div class="stack">
    <p class="hint">Paste a job description. It is used as a <strong>checklist only</strong>: nothing is added to your resume because the posting mentions it. You decide every change.</p>
    <div class="card pad">
      <div class="field w-full"><label for="jd">Job description</label>
        <textarea id="jd" rows="9" placeholder="Paste the full job posting here…">${esc(jd)}</textarea></div>
      <div class="row-actions"><button class="btn btn-primary" id="analyze" ${jd.trim() ? '' : 'disabled'}>Analyse match</button>
        <span class="muted small">Saved with this resume and used by the ATS Check tab.</span></div>
    </div>
    ${a ? results(a, resume) : ''}
    ${resume.changeLog.length ? log(resume) : ''}
  </div>`;

  const jdBox = container.querySelector('#jd');
  jdBox.oninput = () => {
    setPath('jobDescription', jdBox.value);
    container.querySelector('#analyze').disabled = !jdBox.value.trim();
  };
  container.querySelector('#analyze').onclick = () => { analyzedFor = getActive().id; renderTailor(container); };

  container.onclick = (e) => {
    const btn = e.target.closest('[data-apply]');
    if (btn) {
      const change = a.changes.find((c) => c.id === btn.dataset.apply);
      if (!change) return;
      undoStack.push({ id: getActive().id, data: snapshot(getActive()) });
      if (undoStack.length > 10) undoStack.shift();
      let n = 0;
      updateActive((r) => {
        n = applyChange(r, change);
        r.changeLog.push({ at: Date.now(), description: change.title, reason: change.reason });
        r.changeLog = r.changeLog.slice(-50);
      }, 'structure');
      toast(n ? 'Change applied. You can undo it below.' : 'Nothing needed changing.');
    } else if (e.target.id === 'undo') {
      const last = undoStack.pop();
      if (!last || last.id !== getActive().id) return;
      const saved = JSON.parse(last.data);
      updateActive((r) => { r.summary = saved.summary; r.basics.headline = saved.headline; r.sections = saved.sections; r.changeLog.pop(); }, 'structure');
      toast('Last change undone.');
    }
  };
}

const chip = (k, extra = '') => `<span class="chip ${extra}">${esc(k.term)}</span>`;

function results(a, resume) {
  if (!a.keywords.length) {
    return '<div class="card pad"><p class="muted">No clear skills or requirements were found. Paste a longer, more detailed posting.</p></div>';
  }
  return `
    <div class="card pad">
      <h3 class="card-title">Match overview</h3>
      <div class="meter" role="img" aria-label="${a.coverage} percent of key terms found"><span style="width:${a.coverage}%"></span></div>
      <p><strong>${a.coverage}%</strong> of the ${a.keywords.length} key terms from the posting already appear in your resume.</p>
    </div>

    <div class="card pad">
      <h3 class="card-title">Already in your resume (${a.matched.length})</h3>
      <div class="chips">${a.matched.map((m) => `<span class="chip good" title="Found in: ${esc(m.where.join(', '))}">${esc(m.term)}</span>`).join('') || '<span class="muted">None yet.</span>'}</div>
      ${a.skillsOnly.length ? `<p class="muted small">Listed only in Skills, not shown in a role or project: <strong>${esc(a.skillsOnly.map((s) => s.term).join(', '))}</strong>. If you genuinely used them at work, say where.</p>` : ''}
    </div>

    <div class="card pad">
      <h3 class="card-title">Not found in your resume (${a.missing.length})</h3>
      <div class="chips">${a.missing.map((m) => chip(m, 'gap')).join('') || '<span class="muted">Nothing missing.</span>'}</div>
      ${a.missing.length ? '<p class="muted small">These are gaps, not instructions. Add one only if you truly have that experience, and describe it in a role or project. If you do not, leave it out and be honest about it in interviews.</p>' : ''}
    </div>

    ${a.requirementLines.length ? `<div class="card pad"><h3 class="card-title">Requirements to check yourself</h3>
      <p class="muted small">Years of experience, degrees, licences and work authorisation cannot be judged by the app.</p>
      <ul class="plain-list">${a.requirementLines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul></div>` : ''}

    <div class="card pad">
      <h3 class="card-title">Suggested changes (${a.changes.length})</h3>
      ${a.changes.length ? a.changes.map((c) => `<div class="change">
        <div><strong>${esc(c.title)}</strong><p class="muted small">${esc(c.reason)}</p></div>
        <button class="btn btn-soft" data-apply="${esc(c.id)}">Apply</button></div>`).join('')
        : '<p class="muted">No wording or ordering changes to suggest. Your resume already leads with its most relevant material.</p>'}
    </div>`;
}

function log(resume) {
  return `<div class="card pad"><h3 class="card-title">What was changed and why</h3>
    <ul class="plain-list">${[...resume.changeLog].reverse().slice(0, 8).map((c) =>
      `<li><strong>${esc(c.description)}</strong><br><span class="muted small">${esc(c.reason)}</span></li>`).join('')}</ul>
    <button class="btn btn-ghost" id="undo" ${undoStack.some((u) => u.id === resume.id) ? '' : 'disabled'}>Undo last change</button></div>`;
}
