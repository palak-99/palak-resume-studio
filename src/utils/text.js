/** Small, dependency-free text helpers shared across the app. */

export function uid() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return 'id-' + Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

/** Split a multi-line textarea value into trimmed, non-empty lines (bullet glyphs removed). */
export function toLines(value) {
  return String(value ?? '')
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*[-–•*▪●◦·]\s+/, '').trim())
    .filter(Boolean);
}

export function countWords(text) {
  const matches = String(text ?? '').match(/[\p{L}\p{N}][\p{L}\p{N}'’.+#/-]*/gu);
  return matches ? matches.length : 0;
}

/** Make a user-supplied URL safe to place in an href. Returns '' if it is not http(s)/mailto. */
export function safeHref(url) {
  const raw = String(url ?? '').trim();
  if (!raw) return '';
  if (/^mailto:/i.test(raw)) return raw;
  const withProtocol = /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : 'https://' + raw;
  return /^https?:\/\//i.test(withProtocol) ? withProtocol : '';
}

export function displayUrl(url) {
  return String(url ?? '').trim().replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
}

export function debounce(fn, ms) {
  let timer;
  const wrapped = (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
  wrapped.flush = (...args) => { clearTimeout(timer); fn(...args); };
  return wrapped;
}

export function slugify(value, fallback = 'resume') {
  const slug = String(value ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return slug || fallback;
}
