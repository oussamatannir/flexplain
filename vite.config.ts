import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { offline } from './tools/offline-plugin.ts';

// `npm start` sends the same security headers as the website, so tests check the real rules.
const rules = JSON.parse(readFileSync('vercel.json', 'utf8')).headers[0].headers as { key: string; value: string }[];

export default defineConfig({
  base: './',
  plugins: [react(), offline()],
  build: { target: 'es2022', sourcemap: false, license: { fileName: 'licenses.md' } },
  preview: { headers: Object.fromEntries(rules.map((h) => [h.key, h.value])) },
  test: { include: ['src/**/*.test.ts'] },
});
