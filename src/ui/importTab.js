import { addResume } from '../state/store.js';
import { extractTextFromFile } from '../parsers/fileExtract.js';
import { parseResumeText } from '../parsers/parseResumeText.js';
import { escapeHtml as esc } from '../utils/text.js';
import { toast } from './dialogs.js';

/** Three steps: get text -> review and correct it -> convert to an editable resume. */
let session = { text: '', fileName: '', parsed: null, busy: false, error: '' };

export function renderImport(container, { goToEdit }) {
  const p = session.parsed;
  const counts = p && Object.entries(p.resume.sections).filter(([, v]) => v.length).map(([k, v]) => `${v.length} ${k}`).join(', ');

  container.innerHTML = `<div class="stack">
    <p class="hint">Upload an existing resume (PDF, DOCX or TXT) or paste its text. Text is extracted <strong>in your browser</strong>; the file is never uploaded.</p>

    <div class="card pad">
      <h3 class="card-title">1. Choose a file or paste text</h3>
      <div class="drop" id="drop">
        <input type="file" id="resume-file" accept=".pdf,.docx,.txt,application/pdf" />
        <p class="muted small">PDF, DOCX or TXT, up to 8 MB. Scanned PDFs (images) cannot be read.</p>
      </div>
      ${session.busy ? '<p class="muted" role="status">Reading file…</p>' : ''}
      ${session.error ? `<p class="alert alert-error" role="alert">${esc(session.error)}</p>` : ''}
    </div>

    <div class="card pad">
      <h3 class="card-title">2. Review the extracted text</h3>
      <p class="muted small">Fix extraction mistakes here (broken words, missing line breaks, odd characters). Keep each section heading, such as Experience or Education, on its own line.</p>
      <div class="field w-full"><label class="sr-only" for="raw-text">Extracted resume text</label>
        <textarea id="raw-text" rows="12" placeholder="Paste your resume text here…">${esc(session.text)}</textarea></div>
      <button class="btn btn-primary" id="parse-btn" ${session.text.trim() ? '' : 'disabled'}>Convert to editable resume</button>
    </div>

    ${p ? `<div class="card pad" id="review">
      <h3 class="card-title">3. Check what was found</h3>
      <p>Found: <strong>${esc(p.resume.basics.fullName || 'no name')}</strong>${counts ? ' · ' + esc(counts) : ''}${p.resume.summary ? ' · summary' : ''}.</p>
      ${p.warnings.length ? `<ul class="issues">${p.warnings.map((w) => `<li class="issue ${w.level === 'warn' ? 'warn' : 'confirm'}"><span class="dot"></span>${esc(w.text)}</li>`).join('')}</ul>` : ''}
      ${p.unplaced.length ? `<details class="plain"><summary>Text I could not place (${p.unplaced.length} lines)</summary>
        <pre class="unplaced">${esc(p.unplaced.join('\n'))}</pre>
        <p class="muted small">This text is not in your resume yet. Copy anything you want into the right section after importing.</p></details>` : ''}
      <button class="btn btn-primary" id="create-btn">Create resume and edit</button>
    </div>` : ''}
  </div>`;

  const rerender = () => renderImport(container, { goToEdit });

  container.querySelector('#resume-file').onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    session = { ...session, busy: true, error: '', parsed: null, fileName: file.name };
    rerender();
    try {
      session.text = await extractTextFromFile(file);
    } catch (err) {
      session.error = err.message || 'Could not read that file.';
    }
    session.busy = false;
    rerender();
  };

  container.querySelector('#raw-text').oninput = (e) => {
    session.text = e.target.value;
    container.querySelector('#parse-btn').disabled = !session.text.trim();
  };

  container.querySelector('#parse-btn').onclick = () => {
    session.parsed = parseResumeText(session.text, session.fileName);
    rerender();
    container.querySelector('#review')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  container.querySelector('#create-btn')?.addEventListener('click', () => {
    const { resume } = session.parsed;
    resume.name = session.fileName ? session.fileName.replace(/\.[^.]+$/, '') : 'Imported resume';
    addResume(resume);
    session = { text: '', fileName: '', parsed: null, busy: false, error: '' };
    toast('Imported. Please review each section and confirm titles, employers and dates.');
    goToEdit();
  });
}
