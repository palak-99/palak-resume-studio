# Deployment guide

Resume Studio is a static site (HTML, CSS, JS in `dist/`). No server, database or environment variables are needed. Builds use a relative base path, so it works at a domain root or in a sub-path such as `https://palak-99.github.io/palak-resume-studio/`.

## Option A: GitHub Pages (recommended, free)

1. Create an empty repository on GitHub, for example `palak-resume-studio` (no README, no .gitignore).
2. From the project folder:
   ```bash
   git remote add origin https://github.com/palak-99/palak-resume-studio.git
   git push -u origin main
   ```
3. In the repository go to **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.
4. Open the **Actions** tab. The "Deploy to GitHub Pages" workflow runs tests, builds and publishes.
5. Your live URL is `https://palak-99.github.io/palak-resume-studio/`. Add it to the repository's **About → Website** field.

## Option B: Netlify (drag and drop)

```bash
npm ci && npm run build
```
Drag the `dist/` folder onto https://app.netlify.com/drop. Or connect the repo with build command `npm run build` and publish directory `dist`.

## Option C: Vercel / Cloudflare Pages

Import the repository. Framework preset: **Vite**. Build command `npm run build`, output directory `dist`.

## After deploying: smoke test

- The page loads with the sample resume and no console errors.
- Edit a field and see the preview update; reload and confirm it is still there.
- Download PDF → choose "Save as PDF" and check the text is selectable.
- Import a PDF/DOCX and confirm the review step appears.

## Limitations to know about

- **PDF export** uses the browser's print dialog ("Save as PDF"). This keeps text selectable for ATS parsers, but the user must pick *Save as PDF* as the destination, and turning off "Headers and footers" in the dialog gives the cleanest result.
- **Scanned (image-only) PDFs** cannot be read. There is no OCR.
- **Import is heuristic.** Layouts vary, so the app shows a review step and asks the user to confirm roles and dates.
- **AI assist is optional** and works only when a visitor pastes their own Gemini key (aistudio.google.com/apikey). Without a key, every other feature still works.
