import { defineConfig } from 'vitest/config';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig({
  // One self-contained HTML file: easy to host anywhere or open from disk.
  plugins: [viteSingleFile()],
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  build: { target: 'es2022' },
  test: {
    include: ['tests/**/*.test.{ts,tsx}'],
    // The machines that build the website can be much slower than yours, and a slow test is not a broken one.
    testTimeout: 20_000,
  },
});
