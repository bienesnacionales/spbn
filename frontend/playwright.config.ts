import { defineConfig } from '@playwright/test';
export default defineConfig({ testDir: './e2e', fullyParallel: false, workers: 1, use: { baseURL: 'http://localhost:3000', viewport: { width: 1440, height: 1080 }, trace: 'retain-on-failure' }, webServer: { command: 'npm run dev', env: { DATA_MODE: 'mock' }, url: 'http://localhost:3000', reuseExistingServer: !process.env.CI, timeout: 120000 } });
