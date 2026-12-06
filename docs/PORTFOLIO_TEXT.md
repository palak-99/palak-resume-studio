# Text for your resume, LinkedIn and GitHub profile

Replace the bracketed parts with your real links. Edit the wording so it only claims what you did.

## Resume (project entry)

**Resume Studio** – Browser-based resume builder and ATS checker | JavaScript, Vite, pdf.js, mammoth | [live demo URL] | [GitHub URL]
- Built a serverless single-page app that creates, edits and exports resumes to PDF with four ATS-friendly templates and a live preview; all data stays in the user's browser (localStorage).
- Implemented an explainable ATS scanner (about 25 weighted checks for contact details, structure, bullet quality, date consistency, length and keyword coverage) so every score point traces back to a visible reason.
- Added optional AI assist (bring-your-own Gemini key) that tailors a resume to a job title and description, with a guard layer that blocks invented numbers and skills and shows before/after ATS scores.
- Added PDF/DOCX import using client-side text extraction, plus a job-description tailoring tool that reorders existing content and never adds unsupported skills.
- Wrote unit tests for the parsing and scoring logic and set up CI/CD to GitHub Pages with GitHub Actions.

**One-line version:** Free, privacy-first resume builder and ATS checker built with vanilla JavaScript and Vite; runs entirely in the browser with PDF export, import and keyword tailoring.

## LinkedIn (Projects section)

**Name:** Resume Studio – free resume builder and ATS checker
**Description:**
A free, no-login web app for creating and improving resumes. You can build a resume from scratch or import a PDF/DOCX, tailor it to a job description, check it with an explainable ATS report, choose from four clean templates and download a PDF with selectable text. Everything runs in your browser, so resume data is never uploaded.

I built it to practise shipping a complete product: client-side parsing, a rules-based scoring engine, accessible UI, automated tests and a CI/CD pipeline.

Tech: JavaScript (ES modules), Vite, pdf.js, mammoth, Vitest, GitHub Actions, GitHub Pages.
Link: [live demo URL]

## LinkedIn post (optional)

I just shipped Resume Studio, a free resume builder and ATS checker that runs entirely in your browser. No account, no uploads. It explains every point of its score instead of showing a mystery number, and it only reorders what you already wrote when tailoring to a job. Try it: [live demo URL] · Code: [GitHub URL]

## GitHub

- **Repository description:** Free, privacy-first resume builder and ATS checker. Runs in the browser, exports selectable-text PDFs.
- **Topics:** `resume-builder` `ats` `javascript` `vite` `pdfjs` `privacy-first` `static-site` `portfolio-project`
- Pin the repository on your profile and add the live URL to the **Website** field.
