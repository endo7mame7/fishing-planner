/// <reference types="vitest/config" />
import { defineConfig } from 'vite';

// GitHub Pages（https://<user>.github.io/fishing-planner/）でも
// ローカルでも動くように、相対パスで出力する。
export default defineConfig({
  base: './',
  build: { outDir: 'dist', sourcemap: true },
  test: { include: ['tests/**/*.test.ts'] },
});
