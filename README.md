# Text Capture OCR

A responsive, privacy-first OCR workspace for phones, tablets and computers. The app runs recognition in the browser and does not upload source images to an application backend.

## Input methods
- Upload or drag in multiple images.
- Paste an image from the clipboard (desktop/browser support varies).
- Camera capture: explicitly grant camera permission, capture a temporary frame, preview it, then analyze it locally.
- Live screen scanning: explicitly share a tab, window or display, then scan its visible text continuously where supported.

## OCR engine and language support
The current application uses [Tesseract.js](https://tesseract.projectnaptha.com/) with the English (`eng`) trained data. The worker is initialized on demand and reused for batch, camera and screen recognition. Initial language-data downloads require network access; browser caching may help subsequent use, but offline availability is best-effort and depends on browser storage and cache retention.

**Important:** the current configured OCR language is English. Do not assume Nepali or other language recognition is available until a language pack is explicitly configured and tested. OCR is probabilistic; verify names, numbers, tables and clinically or legally important text against the source.

## Privacy and offline use
- Uploaded images and camera/screen frames are processed locally in the browser; this application has no image-upload backend.
- Camera and screen access require explicit browser permission and supported secure contexts.
- Camera frames are held temporarily in memory for preview and analysis; they are not automatically saved as files.
- The installable PWA caches its app shell and eligible same-origin build assets. Tesseract.js runtime assets and language data may be fetched separately; offline OCR depends on their successful prior download and browser cache retention.
- Browser storage can be cleared or evicted by the operating system. Offline availability is best-effort, not permanent.

## Platform boundaries
A website cannot silently inspect the whole Android device or other apps. Screen OCR is limited to content the user explicitly shares through browser screen capture, where supported. Device-wide overlays, accessibility capture, share-sheet integration and global hotkeys require separate native apps/extensions and explicit platform permissions.

## Development
```bash
npm install
npm run dev
npm run build
npm run preview
```

## Deployment
The repository includes a GitHub Actions workflow that builds the Vite application and deploys it to GitHub Pages when changes are pushed to `main` (or when manually dispatched). Vercel is also connected to this repository for preview deployments. Production deployment and alias changes require separate authorization.

## Roadmap
- PDF import, page rendering and batch PDF OCR.
- Select/copy individual OCR lines using returned text boxes.
- Region crop, rotation, perspective correction and contrast enhancement.
- More OCR model choices and verified language packs (including Nepali only after licensing, bundle-size and accuracy benchmarking).
- Searchable PDF and DOCX export.
- Automated browser/device regression tests and a multilingual OCR benchmark corpus.
