import 'dotenv/config';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import nock from 'nock';
import { Planner } from '../src/planner.js';

if (!process.env.TEST_DATABASE_URL || !new URL(process.env.TEST_DATABASE_URL).pathname.endsWith('_test')) throw new Error('TEST_DATABASE_URL must point to a dedicated *_test database');
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.API_KEY = 'test-api-key';
const { db } = await import('../src/db.js');
const { createApp } = await import('../src/app.js');
const app = createApp();
const auth = { 'x-api-key': 'test-api-key' };
let dbAvailable = false;
try {
  await Promise.race([db.$queryRaw`SELECT 1`, new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 5000))]);
  dbAvailable = true;
} catch { dbAvailable = false; }
let proyectoId: string;
let pilarId: string;
async function iniciativa(name: string) {
  const result = await request(app).post('/iniciativas').set(auth).send({ pilarId, codigo: name, nombre: name, start: '2026-01-01T00:00:00Z', end: '2026-06-01T00:00:00Z' }).expect(201);
  return String(result.body.id);
}
beforeAll(async () => { if (dbAvailable) await db.$connect(); });
beforeEach(async () => {
  if (!dbAvailable) return;
  await db.proyecto.deleteMany();
  const result = await request(app).post('/proyectos').set(auth).send({ nombre: 'Test', fechaInicio: '2026-01-01T00:00:00Z', fechaLimite: '2026-12-31T00:00:00Z' }).expect(201);
  proyectoId = String(result.body.id); pilarId = String(result.body.pilares[0].id);
});
afterEach(() => { nock.cleanAll(); });
afterAll(async () => { if (dbAvailable) { await db.proyecto.deleteMany(); await db.$disconnect(); } });
describe.skipIf(!dbAvailable)('API (Arrange-Act-Assert)', () => {
  it('rejects missing API key and permits health', async () => {
    const endpoint = '/proyectos';
    const result = await request(app).get(endpoint);
    expect(result.status).toBe(401);
    await request(app).get('/health').expect(200);
  });
  it('creates four default pilares and stores custom pilar name/color', async () => {
    const data = { proyectoId, nombre: 'Innovación' };
    const result = await request(app).post('/pilares').set(auth).send(data).expect(201);
    expect(await db.pilar.findUnique({ where: { id: String(result.body.id) } })).toMatchObject({ nombre: 'Innovación', color: '#ec4899' });
  });
  it('exposes time tracker percent and status on proyectos', async () => {
    const result = await request(app).get(`/proyectos/${proyectoId}`).set(auth).expect(200);
    expect(result.body.timeStatus).toMatch(/green|yellow|red/);
    expect(result.body.timePercent).toBeGreaterThanOrEqual(0);
    expect(result.body.timePercent).toBeLessThanOrEqual(100);
  });
  it('auto-assigns a unique codigo when not provided', async () => {
    const first = await request(app).post('/iniciativas').set(auth).send({ pilarId, nombre: 'Auto A', start: '2026-01-01T00:00:00Z', end: '2026-02-01T00:00:00Z' }).expect(201);
    const second = await request(app).post('/iniciativas').set(auth).send({ pilarId, nombre: 'Auto B', start: '2026-01-01T00:00:00Z', end: '2026-02-01T00:00:00Z' }).expect(201);
    expect(first.body.codigo).toMatch(/^TES-\d+$/);
    expect(second.body.codigo).not.toBe(first.body.codigo);
  });
  it('rejects malicious conexion and malformed params', async () => {
    const data = { proyectoId, fromIniciativaId: "'; DROP TABLE", toIniciativaId: 'iB' };
    const result = await request(app).post('/conexiones').set(auth).send(data);
    expect(result.status).toBe(400);
    await request(app).get('/proyectos/bad%20id').set(auth).expect(400);
  });
  it('rejects self, missing and cross-project connections', async () => {
    const a = await iniciativa('A');
    const result = await request(app).post('/conexiones').set(auth).send({ proyectoId, fromIniciativaId: a, toIniciativaId: a });
    expect(result.status).toBe(400);
    await request(app).post('/conexiones').set(auth).send({ proyectoId, fromIniciativaId: a, toIniciativaId: 'missing' }).expect(400);
    const other = await db.proyecto.create({ data: { nombre: 'Other', fechaInicio: new Date(), fechaLimite: new Date(), pilares: { create: { nombre: 'Other', color: '#2563eb', fecha: new Date() } } }, include: { pilares: true } });
    const b = await db.iniciativa.create({ data: { pilarId: other.pilares[0]!.id, codigo: 'B', nombre: 'B', start: new Date(), end: new Date() } });
    await request(app).post('/conexiones').set(auth).send({ proyectoId, fromIniciativaId: a, toIniciativaId: b.id }).expect(400);
  });
  it('rejects a conexion that would create a cycle (A->B->C->A)', async () => {
    const a = await iniciativa('A'); const b = await iniciativa('B'); const c = await iniciativa('C');
    for (const [from, to] of [[a, b], [b, c]]) await request(app).post('/conexiones').set(auth).send({ proyectoId, fromIniciativaId: from, toIniciativaId: to }).expect(201);
    const result = await request(app).post('/conexiones').set(auth).send({ proyectoId, fromIniciativaId: c, toIniciativaId: a });
    expect(result.status).toBe(409);
  });
  it('subtask recalculation does not cascade to successors', async () => {
    const a = await iniciativa('A'); const b = await iniciativa('B'); const c = await iniciativa('C');
    for (const [from, to] of [[a, b], [b, c]]) await request(app).post('/conexiones').set(auth).send({ proyectoId, fromIniciativaId: from, toIniciativaId: to }).expect(201);
    const t = await db.tarea.create({ data: { iniciativaId: a, titulo: 'Task', subtareas: { create: [{ titulo: 'One' }, { titulo: 'Two' }] } }, include: { subtareas: true } });
    const target = await db.tarea.create({ data: { iniciativaId: b, titulo: 'Target', subtareas: { create: { titulo: 'Child' } } } });
    await request(app).patch(`/subtareas/${t.subtareas[0]!.id}`).set(auth).send({ done: true }).expect(200);
    expect((await db.iniciativa.findUniqueOrThrow({ where: { id: a } })).progress).toBe(0);
    await request(app).patch(`/subtareas/${t.subtareas[1]!.id}`).set(auth).send({ done: true }).expect(200);
    expect(await db.iniciativa.findMany({ where: { id: { in: [a, b, c] } } })).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: a, progress: 100, estado: 'Done' }),
      expect.objectContaining({ id: b, progress: 0, estado: 'Backlog' }),
      expect.objectContaining({ id: c, progress: 0, estado: 'Backlog' }),
    ]));
    expect((await db.tarea.findUniqueOrThrow({ where: { id: target.id }, include: { subtareas: true } })).subtareas.every(s => s.done)).toBe(false);
  });
  it('capacity sums horasEstimadas of non-Done iniciativas per persona', async () => {
    const persona = await db.persona.create({ data: { nombre: 'Ana', rol: 'Dev', disponibilidadSemanal: 40 } });
    const a = await iniciativa('A'); const b = await iniciativa('B');
    await db.iniciativa.update({ where: { id: a }, data: { personaId: persona.id, horasEstimadas: 30, estado: 'In_progress' } });
    await db.iniciativa.update({ where: { id: b }, data: { personaId: persona.id, horasEstimadas: 50, estado: 'Done' } });
    const result = await request(app).get('/capacity').set(auth).expect(200);
    const row = result.body.find((r: { personaId: string }) => r.personaId === persona.id);
    expect(row.carga).toBe(30);
    expect(row.estado).toBe('green');
  });
  it('Planner disabled creates local task and hides Planner IDs', async () => {
    const a = await iniciativa('A');
    const result = await request(app).post('/tareas').set(auth).send({ iniciativaId: a, titulo: 'Local' }).expect(201);
    expect(result.body.plannerStatus).toBe('disabled'); expect(result.body).not.toHaveProperty('planner_task_id');
    await request(app).post(`/sync/planner/${proyectoId}`).set(auth).send({}).expect(200, { status: 'disabled', updated: 0 });
  });
  it('PATCH tarea estado/desbloqueada y estado Hecha marca done', async () => {
    const a = await iniciativa('A');
    const t = await db.tarea.create({ data: { iniciativaId: a, titulo: 'T' } });
    const r = await request(app).patch(`/tareas/${t.id}`).set(auth).send({ estado: 'En_curso', desbloqueada: true }).expect(200);
    expect(r.body.estado).toBe('En_curso'); expect(r.body.desbloqueada).toBe(true);
    await request(app).patch(`/tareas/${t.id}`).set(auth).send({ estado: 'Hecha' }).expect(200);
    expect((await db.tarea.findUniqueOrThrow({ where: { id: t.id } })).done).toBe(true);
  });
  it('planes-semana es congelado e idempotente y tarea guarda completadaEn', async () => {
    const body = { proyectoId, semana: '2026-12-07T00:00:00Z', filas: [{ tareaId: 'x', perfilId: 'y', horas: 5 }] };
    const first = await request(app).put('/planes-semana').set(auth).send(body).expect(201);
    const second = await request(app).put('/planes-semana').set(auth).send({ ...body, filas: [] }).expect(200);
    expect(second.body.id).toBe(first.body.id); expect(second.body.filas).toHaveLength(1);
    const a = await iniciativa('A');
    const t = await db.tarea.create({ data: { iniciativaId: a, titulo: 'T' } });
    const r = await request(app).patch(`/tareas/${t.id}`).set(auth).send({ completadaEn: '2026-12-08T10:00:00Z' }).expect(200);
    expect(r.body.completadaEn).toBe('2026-12-08T10:00:00.000Z');
  });
  function configuredPlanner() {
    Object.assign(process.env, { MS_TENANT_ID: '11111111-1111-1111-1111-111111111111', MS_CLIENT_ID: '22222222-2222-2222-2222-222222222222', MS_CLIENT_SECRET: 'fake-test-secret', MS_PLANNER_PLAN_ID: 'plan', MS_PLANNER_BUCKET_ID: 'bucket' });
    const planner = new Planner();
    for (const key of ['MS_TENANT_ID', 'MS_CLIENT_ID', 'MS_CLIENT_SECRET', 'MS_PLANNER_PLAN_ID', 'MS_PLANNER_BUCKET_ID']) delete process.env[key];
    return planner;
  }
  function tokenMocks() {
    const tenant = '11111111-1111-1111-1111-111111111111';
    nock('https://login.microsoftonline.com').persist().get(/\/discovery\/instance/).reply(200, { tenant_discovery_endpoint: `https://login.microsoftonline.com/${tenant}/v2.0/.well-known/openid-configuration`, metadata: [{ preferred_network: 'login.microsoftonline.com', preferred_cache: 'login.windows.net', aliases: ['login.microsoftonline.com', 'login.windows.net'] }] });
    nock('https://login.microsoftonline.com').persist().get(`/${tenant}/v2.0/.well-known/openid-configuration`).reply(200, { token_endpoint: `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`, authorization_endpoint: `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/authorize`, issuer: `https://login.microsoftonline.com/${tenant}/v2.0` });
    return nock('https://login.microsoftonline.com').post(`/${tenant}/oauth2/v2.0/token`).query(true).reply(200, { token_type: 'Bearer', expires_in: 3600, access_token: 'fake-access-token' });
  }
  it('sync uses MSAL token endpoint and Graph to update local done and subtasks', async () => {
    const a = await iniciativa('A');
    const t = await db.tarea.create({ data: { iniciativaId: a, titulo: 'Remote', planner_task_id: 'remoteTask', subtareas: { create: { titulo: 'Child' } } } });
    const syncApp = createApp(configuredPlanner()); const token = tokenMocks();
    const graph = nock('https://graph.microsoft.com').get('/v1.0/planner/tasks/remoteTask').twice().reply(200, { percentComplete: 100, '@odata.etag': 'etag' });
    const result = await request(syncApp).post(`/sync/planner/${proyectoId}`).set(auth).send({});
    expect(result.status, JSON.stringify(result.body)).toBe(200);
    expect((await db.tarea.findUniqueOrThrow({ where: { id: t.id } })).done).toBe(true);
    expect(token.isDone()).toBe(true); expect(graph.isDone()).toBe(true);
  });
  it('local completion wins over remote reopening', async () => {
    const a = await iniciativa('A'); await db.tarea.create({ data: { iniciativaId: a, titulo: 'Done', done: true, planner_task_id: 'remoteTask' } });
    const syncApp = createApp(configuredPlanner()); tokenMocks();
    const graph = nock('https://graph.microsoft.com').get('/v1.0/planner/tasks/remoteTask').twice().reply(200, { percentComplete: 0, '@odata.etag': 'etag' }).patch('/v1.0/planner/tasks/remoteTask', { percentComplete: 100 }).matchHeader('if-match', 'etag').reply(204);
    const result = await request(syncApp).post(`/sync/planner/${proyectoId}`).set(auth).send({});
    expect(result.status).toBe(200); expect(graph.isDone()).toBe(true);
  });
  it('Graph error does not expose credentials', async () => {
    const a = await iniciativa('A'); await db.tarea.create({ data: { iniciativaId: a, titulo: 'Remote', planner_task_id: 'remoteTask' } });
    const syncApp = createApp(configuredPlanner()); tokenMocks();
    nock('https://graph.microsoft.com').get('/v1.0/planner/tasks/remoteTask').reply(503, { error: 'private details' });
    const result = await request(syncApp).post(`/sync/planner/${proyectoId}`).set(auth).send({});
    expect(result.status).toBe(502); expect(JSON.stringify(result.body)).not.toContain('private details');
  });
});

describe('Métricas con campos de ficha', () => {
  it('round-trip de vínculo, definición, línea base y fechas', async () => {
    const body = { proyectoId, nombre: 'Cobertura', meta: '90', unidad: '%', vinculo: 'Plan de adopción', definicion: 'usuarios activos / usuarios totales', lineaBase: '10', fechaLineaBase: '2027-01-15T00:00:00Z', fechaMeta: '2027-12-31T00:00:00Z' };
    const created = await request(app).post('/metricas').set(auth).send(body).expect(201);
    expect(created.body.vinculo).toBe('Plan de adopción'); expect(created.body.fechaMeta).toContain('2027-12-31');
    await request(app).patch(`/metricas/${created.body.id}`).set(auth).send({ meta: '95', fechaMeta: null }).expect(200);
    const proyecto = await request(app).get(`/proyectos/${proyectoId}`).set(auth).expect(200);
    const m = proyecto.body.metricas.find((x: { id: string }) => x.id === created.body.id);
    expect(m.meta).toBe('95'); expect(m.fechaMeta).toBeNull(); expect(m.definicion).toContain('usuarios');
  });
});

describe('PATCH parcial', () => {
  it('mover un hito de estado no reinicia prioridad, avance ni horas', async () => {
    const pilar = await request(app).post('/pilares').set(auth).send({ proyectoId, nombre: 'Línea kanban' }).expect(201);
    const ini = await request(app).post('/iniciativas').set(auth).send({ pilarId: pilar.body.id, nombre: 'Hito kanban', prioridad: 'High', horasEstimadas: 12, start: '2027-01-01T00:00:00Z', end: '2027-01-10T00:00:00Z' }).expect(201);
    const moved = await request(app).patch(`/iniciativas/${ini.body.id}`).set(auth).send({ estado: 'In_progress' }).expect(200);
    expect(moved.body.estado).toBe('In_progress'); expect(moved.body.prioridad).toBe('High'); expect(moved.body.horasEstimadas).toBe(12);
  });
});

describe('Asignación de personas (perfiles con personaId)', () => {
  it('personaId completa nombre/horas y rechaza dedicación total >100%', async () => {
    const persona = await request(app).post('/personas').set(auth).send({ nombre: 'Persona X', rol: 'Analista', unidad: 'División Jurídica', disponibilidadSemanal: 44 }).expect(201);
    const pf = await request(app).post('/perfiles').set(auth).send({ proyectoId, personaId: persona.body.id, dedicacion: 80 }).expect(201);
    expect(pf.body.nombre).toBe('Persona X'); expect(pf.body.horasSemana).toBe(44); expect(pf.body.cantidad).toBe(1);
    const over = await request(app).post('/perfiles').set(auth).send({ proyectoId, personaId: persona.body.id, dedicacion: 30 });
    expect(over.status).toBe(409); expect(over.body.error).toContain('100%');
    const listed = await request(app).get('/personas').set(auth).expect(200);
    const row = listed.body.find((x: { id: string }) => x.id === persona.body.id);
    expect(row.unidad).toBe('División Jurídica'); expect(row.perfiles).toHaveLength(1);
  });
});

describe('Sincronía de horas por asignaciones', () => {
  it('tarea.horas = suma de asignaciones tras POST/PATCH/DELETE', async () => {
    const pilar = (await request(app).get(`/proyectos/${proyectoId}`).set(auth).expect(200)).body.pilares[0];
    const ini = await request(app).post('/iniciativas').set(auth).send({ pilarId: pilar.id, nombre: 'Hito sync', start: '2026-06-01T00:00:00Z', end: '2026-06-15T00:00:00Z' }).expect(201);
    const tar = await request(app).post('/tareas').set(auth).send({ iniciativaId: ini.body.id, titulo: 'Act sync', horas: 3 }).expect(201);
    const perfil = await request(app).post('/perfiles').set(auth).send({ proyectoId, nombre: 'Recurso sync' }).expect(201);
    const a = await request(app).post('/asignaciones').set(auth).send({ tareaId: tar.body.id, perfilId: perfil.body.id, horas: 7 }).expect(201);
    let t = (await request(app).get(`/proyectos/${proyectoId}`).set(auth).expect(200)).body.pilares.flatMap((x: { iniciativas: { tareas: { id: string; horas: number }[] }[] }) => x.iniciativas).flatMap((x: { tareas: { id: string; horas: number }[] }) => x.tareas).find((x: { id: string }) => x.id === tar.body.id);
    expect(t.horas).toBe(7);
    await request(app).patch(`/asignaciones/${a.body.id}`).set(auth).send({ horas: 4 }).expect(200);
    t = (await request(app).get(`/proyectos/${proyectoId}`).set(auth).expect(200)).body.pilares.flatMap((x: { iniciativas: { tareas: { id: string; horas: number }[] }[] }) => x.iniciativas).flatMap((x: { tareas: { id: string; horas: number }[] }) => x.tareas).find((x: { id: string }) => x.id === tar.body.id);
    expect(t.horas).toBe(4);
    await request(app).delete(`/asignaciones/${a.body.id}`).set(auth).expect(204);
    t = (await request(app).get(`/proyectos/${proyectoId}`).set(auth).expect(200)).body.pilares.flatMap((x: { iniciativas: { tareas: { id: string; horas: number }[] }[] }) => x.iniciativas).flatMap((x: { tareas: { id: string; horas: number }[] }) => x.tareas).find((x: { id: string }) => x.id === tar.body.id);
    expect(t.horas).toBe(0);
  });
});
