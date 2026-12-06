import { escapeHtml as esc } from '../utils/text.js';

/** Accessible modal dialogs (native <dialog>) and toasts. */

function openDialog(html, onMount) {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'dialog';
    dialog.innerHTML = html;
    document.body.append(dialog);
    const finish = (value) => { dialog.close(); dialog.remove(); resolve(value); };
    dialog.addEventListener('cancel', (e) => { e.preventDefault(); finish(null); });
    onMount(dialog, finish);
    dialog.showModal();
  });
}

export function askText({ title, label, value = '', confirmLabel = 'Save' }) {
  return openDialog(`
    <form method="dialog">
      <h2>${esc(title)}</h2>
      <label for="dlg-input">${esc(label)}</label>
      <input id="dlg-input" type="text" value="${esc(value)}" maxlength="80" autocomplete="off" />
      <div class="dialog-actions">
        <button type="button" class="btn btn-ghost" data-cancel>Cancel</button>
        <button type="submit" class="btn btn-primary">${esc(confirmLabel)}</button>
      </div>
    </form>`, (dialog, finish) => {
    const input = dialog.querySelector('input');
    input.select();
    dialog.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); finish(input.value.trim() || null); });
    dialog.querySelector('[data-cancel]').addEventListener('click', () => finish(null));
  });
}

export function confirmDialog({ title, message, confirmLabel = 'Confirm', danger = false }) {
  return openDialog(`
    <form method="dialog">
      <h2>${esc(title)}</h2>
      <p>${esc(message)}</p>
      <div class="dialog-actions">
        <button type="button" class="btn btn-ghost" data-cancel>Cancel</button>
        <button type="submit" class="btn ${danger ? 'btn-danger' : 'btn-primary'}">${esc(confirmLabel)}</button>
      </div>
    </form>`, (dialog, finish) => {
    dialog.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); finish(true); });
    dialog.querySelector('[data-cancel]').addEventListener('click', () => finish(false));
    dialog.querySelector('[data-cancel]').focus();
  }).then(Boolean);
}

let toastTimer;
export function toast(message, kind = 'info') {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.dataset.kind = kind;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 4200);
}

export function downloadFile(filename, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
