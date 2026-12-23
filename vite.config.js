import { defineConfig } from 'vite';

export default defineConfig({
  // GitHub Pages serves this repository under a subpath; Vercel serves it at the domain root.
  base: process.env.GITHUB_ACTIONS ? '/Text-Capture-Ocr/' : '/',
  build: { target: 'es2022' }
});
