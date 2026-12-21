import { randomUUID } from 'node:crypto';
import { defineConfig } from '@playwright/test';
const database = process.env.API_E2E_DATABASE_URL;
if (!database) throw new Error('Set API_E2E_DATABASE_URL to a dedicated local *_e2e or *_test PostgreSQL database');
const url = new URL(database);
if (!['_e2e', '_test'].some(suffix => url.pathname.endsWith(suffix)) || !['localhost', '127.0.0.1'].includes(url.hostname)) throw new Error('API E2E requires a dedicated local test database');
process.env.API_E2E_KEY ??= randomUUID();
const key = process.env.API_E2E_KEY;
export default defineConfig({
  testDir: './e2e-api', outputDir: 'test-results-api', workers: 1, fullyParallel: false, timeout: 60000,
  projects: [{ name: 'api', use: { baseURL: 'http://localhost:3100', viewport: { width: 1600, height: 1100 }, trace: 'off' } }],
  webServer: [
    { command: 'node scripts/api-e2e-server.mjs backend', url: 'http://localhost:4100/health', reuseExistingServer: false, timeout: 120000, env: { API_E2E_DATABASE_URL: database, DATABASE_URL: database, API_KEY: key, PORT: '4100', FRONTEND_ORIGIN: 'http://localhost:3100', MS_TENANT_ID: '', MS_CLIENT_ID: '', MS_CLIENT_SECRET: '', MS_PLANNER_PLAN_ID: '', MS_PLANNER_BUCKET_ID: '' } },
    { command: 'node scripts/api-e2e-server.mjs frontend', url: 'http://localhost:3100', reuseExistingServer: false, timeout: 120000, env: { API_E2E_DATABASE_URL: database, DATA_MODE: 'api', BACKEND_URL: 'http://localhost:4100', BACKEND_API_KEY: key, NEXT_DIST_DIR: '.next-api' } }
  ]
});
