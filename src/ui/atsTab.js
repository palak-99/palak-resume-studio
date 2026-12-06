import { getActive } from '../state/store.js';
import { runAtsScan } from '../analysis/ats.js';
import { getPageInfo } from '../render/preview.js';
import { escapeHtml as esc } from '../utils/text.js';

const ICON = { pass: '✓', warn: '!', fail: '✕', info: 'i' };

const checkRow = (c) => `<li class="issue ${c.status}"><span class="dot" aria-hidden="true">${ICON[c.status]}</span>
  <div><strong>${esc(c.title)}</strong><p class="muted small">${esc(c.detail)}</p></div></li>`;

export function renderAts(container, { goTo }) {
  const resume = getActive();
  const report = runAtsScan(resume, resume.jobDescription, { pages: getPageInfo().pages });
  const k = report.keywords;
  const tone = report.score >= 85 ? 'good' : report.score >= 70 ? 'ok' : report.score >= 50 ? 'warn' : 'bad';

  container.innerHTML = `<div class="stack">
    <div class="card pad score-card">
      <div class="score ${tone}" aria-label="Score ${report.score} out of 100"><span>${report.score}</span><small>/100</small></div>
      <div>
        <h3 class="card-title">${report.label}</h3>
        <p class="muted small">${report.problems.length ? `${report.problems.length} thing${report.problems.length > 1 ? 's' : ''} to review.` : 'No problems found.'}
        ${report.hasJobDescription ? 'Includes keyword match with your job description.' : 'Add a job description in the Tailor tab to check keyword coverage.'}</p>
        <button class="btn btn-soft" id="rescan">Scan again</button>
      </div>
    </div>
    <p class="alert alert-info">This score shows how well the resume follows common good practice. It is <strong>not</strong> a prediction, and it does not guarantee an interview or that any employer's ATS will select you.</p>

    <div class="card pad"><h3 class="card-title">Score by area</h3>
      ${report.categories.filter((c) => c.score !== null).map((c) => `<div class="bar-row"><span>${esc(c.name)}</span>
        <div class="meter small" role="img" aria-label="${c.score}%"><span style="width:${c.score}%"></span></div><b>${c.score}%</b></div>`).join('')}
      <details class="plain"><summary>How is the score calculated?</summary>
        <p class="muted small">Each check has a weight (for example, a missing email costs more than a missing portfolio link). The score is the points earned divided by the points available, so every point can be traced to a check listed below. Checks marked “i” are advice only and do not change the score.</p></details>
    </div>

    ${report.problems.length ? `<div class="card pad"><h3 class="card-title">Problems and suggestions</h3><ul class="issues">${report.problems.map(checkRow).join('')}</ul></div>` : ''}
    ${report.notes.length ? `<div class="card pad"><h3 class="card-title">Notes</h3><ul class="issues">${report.notes.map(checkRow).join('')}</ul></div>` : ''}

    ${k ? `<div class="card pad"><h3 class="card-title">Keyword coverage: ${k.coverage}%</h3>
      <p class="muted small">Based on the job description saved with this resume (<a href="#" data-goto="tailor">edit in Tailor</a>).</p>
      <h4 class="sub-title">Found</h4><div class="chips">${k.matched.map((m) => `<span class="chip good" title="Found in: ${esc(m.where.join(', '))}">${esc(m.term)}</span>`).join('') || '<span class="muted">None</span>'}</div>
      <h4 class="sub-title">Not found</h4><div class="chips">${k.missing.map((m) => `<span class="chip gap">${esc(m.term)}</span>`).join('') || '<span class="muted">None</span>'}</div>
      <p class="muted small">Only add a missing term if it is true for you.</p></div>` : ''}

    <div class="card pad"><h3 class="card-title">What you are doing well</h3>
      <ul class="issues">${report.strengths.map(checkRow).join('') || '<li class="muted">Fill in more of the resume to see strengths.</li>'}</ul></div>
  </div>`;

  container.querySelector('#rescan').onclick = () => renderAts(container, { goTo });
  container.querySelector('[data-goto]')?.addEventListener('click', (e) => { e.preventDefault(); goTo('tailor'); });
}
