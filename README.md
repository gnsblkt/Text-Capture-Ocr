# Text Capture OCR

A privacy-first, browser-based OCR workspace for extracting text from images and screen captures.

## Current direction
- Upload one or many images (JPG, PNG, WEBP, and browser-supported image formats).
- Capture a still image from the device camera.
- Capture a browser tab, window, or screen using the browser's screen-sharing permission.
- Process queued images sequentially to reduce memory pressure on low-end devices.
- Review the source image beside editable OCR output.
- Copy individual results or all combined text; export as .txt.
- Keep image processing on the device; no image upload server.

## Development
```bash
npm install
npm run dev
```

## Build
```bash
npm run build
npm run preview
```

## Deployment
The GitHub Actions workflow builds the Vite app and deploys it to GitHub Pages when changes are pushed to `main`. Enable Pages in repository Settings → Pages → Build and deployment → GitHub Actions if it is not already enabled.

## Privacy
Images are processed locally in the browser. OCR model/runtime files may be downloaded from the configured package CDN on first use. The app does not send user images to an application server.

## Accuracy
OCR is probabilistic. Review the editable output against the source image, especially for low-resolution, skewed, handwritten, or unusual-font content. The app must never silently rewrite recognized text.

## Roadmap
- PDF import and page-by-page OCR
- Searchable PDF export
- Additional language packs (including Nepali, after model compatibility and size testing)
- Advanced image preprocessing and region selection
- Confidence-aware review and layout reconstruction
- Offline PWA caching
