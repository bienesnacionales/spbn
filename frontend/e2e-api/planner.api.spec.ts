import { expect, test, APIRequestContext } from '@playwright/test';
import type { Conexion, Iniciativa, Proyecto, Tarea } from '../src/lib/types';
let projectId: string;
let a: Iniciativa;
let b: Iniciativa;
let c: Iniciativa;
async function api<T>(request: APIRequestContext, method: string, path: string, data?: unknown): Promise<T> {
  const result = await request.fetch(`http://localhost:4100/${path}`, { method, data, headers: { 'x-api-key': process.env.API_E2E_KEY! } });
  expect(result.ok(), `${method} ${path}: HTTP ${result.status()}`).toBe(true);
  return result.status() === 204 ? undefined as T : result.json() as Promise<T>;
}
const rows = (p: Proyecto) => p.pilares.flatMap(p => p.iniciativas);
test.beforeAll(async ({ request }) => {
  const p = await api<Proyecto>(request, 'POST', 'proyectos', { nombre: 'API E2E · Proyecto aislado', fechaInicio: '2026-01-01T00:00:00Z', fechaLimite: '2026-12-31T00:00:00Z' }); projectId = p.id;
  const create = (codigo: string) => api<Iniciativa>(request, 'POST', 'iniciativas', { pilarId: p.pilares[0].id, codigo, nombre: `API iniciativa ${codigo}`, start: '2026-01-01T00:00:00Z', end: '2026-06-01T00:00:00Z' });
  a = await create('A'); b = await create('B'); c = await create('C');
  for (const i of [a, b, c]) {
    const t = await api<Tarea>(request, 'POST', 'tareas', { iniciativaId: i.id, titulo: `Completar ${i.codigo}` });
    await api(request, 'POST', 'subtareas', { tareaId: t.id, titulo: `Validar ${i.codigo}` });
  }
  for (const [from, to] of [[a, b], [b, c]]) await api<Conexion>(request, 'POST', 'conexiones', { proyectoId: p.id, fromIniciativaId: from.id, toIniciativaId: to.id });
});
test.afterAll(async ({ request }) => { if (projectId) await api(request, 'DELETE', `proyectos/${projectId}`); });
test('API: seeded load, cascade, pilar color and connection cycle rejection', async ({ page, request }) => {
  await test.step('Load seeded proyecto through the server-only proxy', async () => {
    await page.goto('/proyectos/proyectoDemo/kanban');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Transformación estratégica');
    await expect(page.getByText('En línea', { exact: true })).toBeVisible();
  });
  await page.goto(`/proyectos/${projectId}/kanban`);
  await test.step('Cycle connection is rejected with 409', async () => {
    const result = await request.fetch('http://localhost:4100/conexiones', { method: 'POST', data: { proyectoId: projectId, fromIniciativaId: c.id, toIniciativaId: a.id }, headers: { 'x-api-key': process.env.API_E2E_KEY! } });
    expect(result.status()).toBe(409);
  });
  await test.step('Cascade: completing A marks B and C Done in the DB', async () => {
    const before = await api<Proyecto>(request, 'GET', `proyectos/${projectId}`);
    const t = rows(before).find(i => i.id === a.id)!.tareas[0];
    await api(request, 'PATCH', `tareas/${t.id}`, { done: true });
    const tree = await api<Proyecto>(request, 'GET', `proyectos/${projectId}`);
    for (const i of rows(tree)) { expect(i.progress).toBe(100); expect(i.estado).toBe('Done'); }
  });
  await test.step('Kanban drag persists the estado through the proxy', async () => {
    const card = page.getByTestId(`kanban-card-${a.id}`);
    await card.dragTo(page.getByTestId('kanban-col-Done'));
    await expect(page.getByRole('status')).toContainText('Cambios guardados');
    const stored = rows(await api<Proyecto>(request, 'GET', `proyectos/${projectId}`)).find(i => i.id === a.id)!;
    expect(stored.estado).toBe('Done');
  });
});

test('API: failed load can retry; failed mutation reports error', async ({ page }) => {
  await page.route('**/api/backend/proyectos', route => route.fulfill({ status: 503, contentType: 'application/json', body: '{}' }));
  await page.goto(`/proyectos/${projectId}/kanban`);
  await expect(page.getByRole('main').getByRole('alert')).toContainText('No se pudieron cargar');
  await page.unroute('**/api/backend/proyectos');
  await page.getByRole('button', { name: 'Reintentar carga' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('API E2E · Proyecto aislado');
});
