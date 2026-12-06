import { renderResumeHtml } from './resumeHtml.js';
import { PAGE_SIZES, ACCENTS } from '../state/resume.js';
import { slugify } from '../utils/text.js';

/**
 * Live preview + print (PDF) output.
 *
 * PDF export deliberately uses the browser's own print engine ("Save as PDF") instead of
 * rasterising the page to an image. That keeps text selectable and searchable, which is what
 * ATS parsers need, and gives correct page breaks for free.
 */
const DPI = 96;
export const MARGIN_IN = 0.6;
// Shrink steps tried by "fit to one page". Never goes below 88% so text stays readable.
const FIT_STEPS = [1, 0.97, 0.94, 0.91, 0.88];

let paperEl, printRootEl, pageStyleEl;
let lastInfo = { pages: 1, scale: 1, shrunk: false };
const infoListeners = new Set();

export function initPreview({ paper, printRoot }) {
  paperEl = paper;
  printRootEl = printRoot;
  pageStyleEl = document.createElement('style');
  document.head.append(pageStyleEl);
}

export const getPageInfo = () => lastInfo;
export function onPageInfo(fn) { infoListeners.add(fn); }

export function renderPreview(resume) {
  const size = PAGE_SIZES[resume.design.pageSize];
  const pageW = size.widthIn * DPI;
  const pageH = size.heightIn * DPI;
  const contentH = pageH - 2 * MARGIN_IN * DPI;

  paperEl.style.setProperty('--page-w', `${pageW}px`);
  paperEl.style.setProperty('--page-h', `${pageH}px`);
  paperEl.style.setProperty('--margin', `${MARGIN_IN * DPI}px`);
  paperEl.style.setProperty('--content-h', `${contentH}px`);
  pageStyleEl.textContent = `@page { size: ${size.cssName}; margin: ${MARGIN_IN}in; }`;

  const html = renderResumeHtml(resume);
  paperEl.innerHTML = html;
  printRootEl.innerHTML = html;

  const previewDoc = paperEl.querySelector('.resume');
  const printDoc = printRootEl.querySelector('.resume');
  const accent = ACCENTS[resume.design.accent].value;

  const applyScale = (scale) => {
    for (const el of [previewDoc, printDoc]) {
      el.style.setProperty('--scale', String(scale));
      el.style.setProperty('--accent', accent);
    }
  };

  const base = resume.design.fontScale;
  let scale = base;
  let shrunk = false;
  if (resume.design.autoFit) {
    const fits = (s) => { applyScale(s); return previewDoc.offsetHeight <= contentH - 4; };
    const found = FIT_STEPS.map((f) => base * f).find(fits);
    // If even the smallest step overflows, content genuinely needs two pages: keep the chosen size.
    scale = found ?? base;
    shrunk = found !== undefined && found < base;
  }
  applyScale(scale);

  const pages = Math.max(1, Math.ceil((previewDoc.offsetHeight - 2) / contentH));
  lastInfo = { pages, scale, shrunk };
  for (const fn of infoListeners) fn(lastInfo);
  return lastInfo;
}

/** Opens the browser print dialog; the user picks "Save as PDF". */
export async function downloadPdf(resume) {
  if (document.fonts?.ready) await document.fonts.ready;
  renderPreview(resume);
  const previousTitle = document.title;
  document.title = `${slugify(resume.basics.fullName || resume.name)}-resume`; // becomes the default file name
  window.print();
  setTimeout(() => { document.title = previousTitle; }, 1000);
}
