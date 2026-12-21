import 'dotenv/config';
import { readdir, readFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
const root = resolve(process.argv[2] ?? '../frontend/.next/static');
const names = ['MS_CLIENT_SECRET', 'DATABASE_URL', 'API_KEY'];
const needles = [...names, ...names.map(n => process.env[n]).filter((v): v is string => Boolean(v))];
async function scan(path: string): Promise<void> {
  for (const entry of await readdir(path, { withFileTypes: true })) {
    const file = join(path, entry.name);
    if (entry.isDirectory()) await scan(file);
    else { const data = await readFile(file, 'utf8'); if (needles.some(n => data.includes(n))) throw new Error(`Possible backend secret in ${file}`); }
  }
}
scan(root).then(() => console.log('Static secret scan passed')).catch((err: unknown) => { console.error(err instanceof Error ? err.message : 'Scan failed'); process.exitCode = 1; });
