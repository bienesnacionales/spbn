import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const frontend = fileURLToPath(new URL('../', import.meta.url));
const backend = fileURLToPath(new URL('../../backend/', import.meta.url));
const url = new URL(process.env.API_E2E_DATABASE_URL ?? '');
if (!['_e2e', '_test'].some(suffix => url.pathname.endsWith(suffix)) || !['localhost', '127.0.0.1'].includes(url.hostname)) throw new Error('API_E2E_DATABASE_URL must be a dedicated local *_e2e or *_test database');
function run(args, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { cwd, env: process.env, stdio: 'inherit' });
    const stop = () => { child.kill(); };
    process.on('SIGTERM', stop); process.on('SIGINT', stop);
    child.on('error', reject);
    child.on('exit', code => { process.off('SIGTERM', stop); process.off('SIGINT', stop); code === 0 ? resolve() : reject(new Error('API E2E service exited unsuccessfully')); });
  });
}
if (process.argv[2] === 'backend') {
  await run([`${backend}node_modules/prisma/build/index.js`, 'generate'], backend);
  await run([`${backend}node_modules/prisma/build/index.js`, 'migrate', 'deploy'], backend);
  await run([`${backend}node_modules/tsx/dist/cli.mjs`, 'prisma/seed.ts'], backend);
  await run([`${backend}node_modules/tsx/dist/cli.mjs`, 'src/server.ts'], backend);
} else if (process.argv[2] === 'frontend') {
  await run([`${frontend}node_modules/next/dist/bin/next`, 'dev', '-p', '3100'], frontend);
} else throw new Error('Expected backend or frontend service');
