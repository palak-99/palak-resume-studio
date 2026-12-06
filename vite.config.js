import { defineConfig } from 'vite';

// Relative base so the build works on any static host, including
// GitHub Pages project sites served from a sub-path.
export default defineConfig({
  base: './',
  build: { target: 'es2022' },
  test: { environment: 'node', include: ['tests/**/*.test.js'] },
});
