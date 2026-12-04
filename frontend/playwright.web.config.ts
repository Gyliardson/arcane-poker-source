import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e-web',
  outputDir: './test-results-web',
  workers: 1,
  use: { locale: 'pt-BR', viewport: { width: 1024, height: 768 }, reducedMotion: 'reduce' },
});
