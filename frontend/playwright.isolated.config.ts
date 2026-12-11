import { defineConfig } from '@playwright/test';
import base from './playwright.config';

export default defineConfig(base, {
  testDir: './e2e-isolated',
  outputDir: './test-results-isolated',
  use: { baseURL: process.env.ARCANE_E2E_ISOLATED_URL ?? 'http://127.0.0.1:8039' },
});
