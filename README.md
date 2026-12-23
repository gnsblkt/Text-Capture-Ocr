# Text Capture OCR

A responsive, privacy-first OCR workspace for phones, tablets and computers.

## Input methods
- Upload or drag in multiple images.
- Paste an image from the clipboard (desktop/browser support varies).
- Live camera scanning: frames are OCR-checked on-device and stable detections are appended automatically.
- Live screen scanning: explicitly share a tab, window or display, then scan its visible text continuously.

## OCR engine
The app uses [runonweb Scan OCR](https://runonweb.ai/docs), based on PaddlePaddle PP-OCRv6. It supports WebGPU when available and a WebAssembly CPU fallback. The tiny model is about 6 MB; larger model sizes can be added after device and quality benchmarking. Model weights are downloaded on first use and cached by the browser. The model is not a guarantee of perfect recognition: always verify critical text against the source.

## Privacy and offline use
- Image frames and uploaded images are processed in the browser; this app has no image-upload backend.
- Camera and screen access require explicit browser permission.
- The installable PWA caches its app shell and built assets. OCR model availability offline depends on successful first download and browser storage/cache retention.
- Browser storage can be cleared or evicted by the operating system; offline availability is therefore best-effort, not permanent.

## Platform boundaries
A website cannot silently inspect the whole Android device or other apps. Screen OCR is limited to content the user explicitly shares through browser screen capture, where supported. Device-wide overlays, accessibility capture, share-sheet integration and global hotkeys require separate native apps/extensions and explicit platform permissions.

## Development
```bash
npm install
npm run dev
npm run build
npm run preview
```

## Deploy
Push to `main`. GitHub Actions builds the Vite app and deploys it to GitHub Pages. Enable repository Settings → Pages → Build and deployment → GitHub Actions.

## Roadmap
- PDF import, page rendering and batch PDF OCR.
- Select/copy individual OCR lines using returned text boxes.
- Region crop, rotation, perspective correction and contrast enhancement.
- More OCR model choices and verified language packs (including a separate Nepali-capable engine if licensing, size and accuracy tests pass).
- Searchable PDF and DOCX export.
- Automated browser/device regression tests and OCR benchmark corpus.
