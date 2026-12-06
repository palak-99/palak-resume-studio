# Resume Studio

A free, browser-based **resume builder and ATS resume checker**. No account and no backend. Your resume stays on your device unless you choose to use the optional AI assist with your own key.

**Live demo:** `https://palak-99.github.io/palak-resume-studio/` *(add after deploying, see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md))*

![Editor with live preview](docs/screenshots/editor.png)

## Why I built it

Most online resume tools want an account, upload your personal data to a server, or show an unexplained "ATS score". I wanted a tool that is private by default, honest about what it can and cannot do, and still practical: build or import a resume, tailor it to a job, check it, and export a clean PDF.

## Features

- **Build from scratch** – contact details, headline, summary, education, experience, internships, projects, skills, certifications, achievements, volunteering, languages. Add, edit, remove and reorder entries and whole sections; hide sections without deleting them.
- **Import an existing resume** – PDF, DOCX or TXT, read in the browser. You review and correct the extracted text first, then confirm the parsed result. Text the parser cannot place is shown to you, never silently dropped or guessed.
- **AI assist (optional, bring your own key)** – enter a job title and job description and the AI rewrites your resume for that job, or builds a new resume from your own notes. You see every change as a before/after, with the ATS score before and after. It may only use facts already in your resume or notes: employers, titles, dates and schools cannot be changed, and any new number or skill is flagged and left unticked. Needs a Google Gemini API key that you paste in; the key is stored only in your browser.
- **Tailor to a job description (no AI)** – shows which key terms you already cover (and where), which are missing, and which are only in your Skills list. It only *reorders* your own content or aligns wording of a skill you already list (for example "JS" → "JavaScript"). It never adds skills. Every change has a reason, a change log and undo.
- **ATS check** – about 25 weighted checks across contact details, structure, content quality, dates, formatting, length, skill evidence and keyword coverage. Every score point traces to a visible reason, and the report states plainly that it is not a prediction.
- **Four templates** – Professional, Modern, Classic, Minimal. All single-column, standard headings, real text. Switching never changes content.
- **Live preview** – real page layout with page-end guides and a page counter.
- **PDF export** – selectable text, margins, correct page breaks, Letter or A4. "Fit to one page" shrinks text by at most 12% when the content is close, and never removes anything; genuinely longer resumes stay on two pages.
- **Private local saving** – multiple resumes in `localStorage`, rename, duplicate, delete, JSON export and import.
- **Responsive and accessible** – works on mobile (edit/preview switch), keyboard navigable, labelled form fields.

| Tailor to a job | ATS report |
|---|---|
| ![Tailor](docs/screenshots/tailor.png) | ![ATS check](docs/screenshots/ats-check.png) |

**AI assist review screen.** This capture uses a simulated AI reply that deliberately invents a number and a skill, to show the safety warnings; the risky change is unticked until you choose to keep it.

![AI assist review](docs/screenshots/ai-assist.png)

| Templates | Mobile |
|---|---|
| ![Templates](docs/screenshots/templates.png) | <img src="docs/screenshots/mobile-preview.png" width="260" alt="Mobile preview" /> |

## Technologies

Vanilla JavaScript (ES modules), optional [Google Gemini API](https://ai.google.dev) (bring your own key), [Vite](https://vite.dev), [pdf.js](https://mozilla.github.io/pdf.js/) (PDF text), [mammoth](https://github.com/mwilliamson/mammoth.js) (DOCX text), bundled Inter and Source Serif fonts, [Vitest](https://vitest.dev), GitHub Actions + GitHub Pages. No framework: the UI is small enough that plain modules are easier to read and ship.

## Getting started

Requires Node.js 20 or newer.

```bash
git clone https://github.com/palak-99/palak-resume-studio.git
cd palak-resume-studio
npm install
npm run dev        # http://localhost:5173
```

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm test` | Run unit tests (parsing, scoring, tailoring, data model, rendering safety) |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Serve the production build locally |

No `.env` file is needed. See [.env.example](.env.example).

## Deployment

It is a static site. The included GitHub Actions workflow tests, builds and publishes to GitHub Pages on every push to `main`. Step-by-step instructions, plus Netlify, Vercel and Cloudflare options, are in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## How it works

```
src/
  state/      data model (sections.js, resume.js), localStorage store, fictional sample
  render/     resume -> semantic HTML (resumeHtml.js), live preview + autofit + print (preview.js)
  analysis/   keywords.js (JD extraction/matching), ats.js (scanner), tailor.js, dates.js
  parsers/    fileExtract.js (PDF/DOCX/TXT -> text), parseResumeText.js (text -> resume)
  ui/         one module per tab (edit, import, tailor, ats, design) + dialogs
  styles/     app.css (interface), resume.css (document + 4 templates)
tests/        Vitest unit tests for everything above that is pure logic
```

- **One data model, many views.** `sections.js` describes every section once; the editor form, the renderer and the scanner all read from it.
- **Same markup for all templates.** Templates are CSS only (`.tpl-*`), so switching is lossless and the HTML stays parser-friendly.
- **Print is the PDF engine.** The visible preview and a hidden print copy are rendered from the same HTML with the same scale, so the PDF matches the preview.

## Main technical decisions

- **PDF via the browser's print engine, not canvas screenshots.** Libraries that rasterise the page produce image-only PDFs that ATS cannot read. Printing gives selectable text and real page breaks. The trade-off is one extra step for the user (choose "Save as PDF").
- **AI is optional and bring-your-own-key.** The key is typed by the user, stored in `localStorage`, sent only to Google in a request header, and never part of the code, the repo or the JSON export. There is no server of mine to pay for or protect. A guard layer checks every AI answer: it can only change wording and order, flags new numbers and skills, and nothing is applied without review.
- **Rules-based scoring, not AI.** Deterministic checks are explainable, testable, free and private. The score is a weighted share of passed checks and every check is displayed.
- **The job description is a checklist, never evidence.** The tailoring code can only reorder or re-spell content that already exists; unit tests assert that skills are never added.
- **Heuristic import with a human in the loop.** Resume layouts vary too much for perfect parsing, so the app shows the extracted text, flags everything it is unsure of, and asks the user to confirm.
- **Local-first storage.** `localStorage` keeps things simple; JSON export is the backup path. Resume content is escaped before rendering and links are restricted to `http(s)`/`mailto`.
- **Heavy libraries are lazy-loaded** (pdf.js and mammoth load only when you import a file).

## Known limitations

- AI assist needs the user's own Gemini key, sends resume text to Google when used, and its quality depends on the model. The guard catches new numbers and skills but cannot judge whether a rephrased sentence is still fully accurate, so always read the result. The default model name may need changing in the AI settings if Google renames it.
- Scanned (image-only) PDFs cannot be read; there is no OCR.
- Import accuracy depends on the layout; always review the result. DOCX import loses bullet glyphs, so the parser relies on line shape.
- Keyword extraction uses a curated skills list plus repeated terms, so unusual industries may need manual judgement.
- The ATS score reflects common good practice only. Real ATS products differ and none can be guaranteed.
- Data lives in one browser. Clearing site data deletes it, so export JSON for backups.

## Future improvements

- A small serverless proxy so visitors can use AI without their own key (with rate limits)
- OCR for scanned PDFs (client-side, opt-in)
- More languages and date formats; right-to-left support
- Cover-letter builder reusing the same data model
- Playwright end-to-end tests in CI
- Additional templates and per-section spacing controls

## License

MIT, see [LICENSE](LICENSE). 
