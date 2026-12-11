import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 90_000,
  expect: {
    timeout: 15_000,
  },
  fullyParallel: false,
  retries: 0,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    locale: 'pt-BR',
    baseURL: process.env.ARCANE_E2E_BASE_URL ?? 'http://127.0.0.1:8015',
    // Keep DOM/network snapshots and the failure screenshot without a per-frame recording.
    trace: { mode: 'retain-on-failure', screenshots: false },
    screenshot: 'only-on-failure',
    viewport: { width: 1366, height: 820 },
  },
});
