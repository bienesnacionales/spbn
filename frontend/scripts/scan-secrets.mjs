import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const backend = fileURLToPath(new URL('../../backend/', import.meta.url));
const frontend = fileURLToPath(new URL('../', import.meta.url));
const result = spawnSync(process.execPath, [`${backend}node_modules/tsx/dist/cli.mjs`, `${backend}scripts/scan-secrets.ts`, `${frontend}.next/static`], { stdio: 'inherit', env: { ...process.env, API_KEY: process.env.BACKEND_API_KEY ?? process.env.API_KEY ?? '' } });
if (result.error) console.error('Cannot run scanner. Install backend dependencies first.');
process.exitCode = result.status ?? 1;
