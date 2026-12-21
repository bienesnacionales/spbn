import express, { ErrorRequestHandler } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { timingSafeEqual } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { db } from './db.js';
import { pilarColor, tareaProgress, timeTrackerStatus, timeTrackerPercent, hasCycle, reachId } from './domain.js';
import { recompute } from './progress.js';
import { Planner } from './planner.js';
import { getCapacity } from './capacity.js';
import * as v from './validation.js';

const tree = { pilares: { include: { iniciativas: { include: { tareas: { include: { subtareas: true, persona: true, asignaciones: true } }, persona: true, perfil: { include: { persona: true } } } } } }, conexiones: true, metricas: true, planesSemana: true, perfiles: { include: { persona: true } }, plantillas: true, lineasBase: { orderBy: { aprobadaEn: 'desc' as const } } };
const withRelaciones = async <T extends { id: string }>(row: T): Promise<T & { relaciones: unknown[]; registros: unknown[] }> => ({ ...row,
  relaciones: await db.relacionActividad.findMany({ where: { from: { iniciativa: { pilar: { proyectoId: row.id } } } } }),
  registros: await db.registro.findMany({ where: { tarea: { iniciativa: { pilar: { proyectoId: row.id } } } } }) });
const json = (value: unknown): unknown => JSON.parse(JSON.stringify(value, (key, val: unknown) => {
  if (key === 'planner_task_id') return undefined;
  return val;
}));
const defaultPilares = ['Personas', 'Procesos', 'Tecnología', 'Clientes'];
async function nextCodigo(proyectoId: string): Promise<string> {
  const proyecto = await db.proyecto.findUniqueOrThrow({ where: { id: proyectoId } });
  const prefix = (proyecto.nombre.replace(/[^a-zA-Z]/g, '').slice(0, 3).toUpperCase() || 'INI');
  const count = await db.iniciativa.count({ where: { pilar: { proyectoId } } });
  return `${prefix}-${101 + count}`;
}
const patchOf = <T extends object>(schema: { parse(x: unknown): T }, body: unknown): T => { const d = schema.parse(body); const b = (body ?? {}) as Record<string, unknown>; return Object.fromEntries(Object.entries(d).filter(([k]) => k in b)) as T; };

export function createApp(planner = new Planner()) {
  if (!process.env.API_KEY) throw new Error('API_KEY required');
  const app = express();
  app.use(helmet({ contentSecurityPolicy: { directives: { defaultSrc: ["'self'"], styleSrc: ["'self'", 'https://fonts.googleapis.com'], fontSrc: ["'self'", 'https://fonts.gstatic.com'] } } }));
  app.use(cors({ origin: process.env.FRONTEND_ORIGIN ?? 'http://localhost:3000', allowedHeaders: ['Content-Type', 'x-api-key'] }));
  app.use(rateLimit({ windowMs: 60000, limit: 200 }));
  app.get('/health', (_req, res) => { res.json({ status: 'ok' }); });
  app.use((req, res, next) => {
    const actual = Buffer.from(req.header('x-api-key') ?? '');
    const expected = Buffer.from(process.env.API_KEY ?? '');
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) { res.status(401).json({ error: 'Unauthorized' }); return; }
    next();
  });
  app.use(express.json({ limit: '100kb' }));
  app.param('id', (_req, _res, next, value: string) => { try { v.id.parse(value); next(); } catch (err) { next(err); } });
  app.get('/proyectos', async (_req, res) => {
    const rows = await db.proyecto.findMany({ include: tree });
    res.json(json(await Promise.all(rows.map(async row => {
      const all = row.pilares.flatMap(p => p.iniciativas);
      return withRelaciones({ ...row, progress: all.length ? all.reduce((s, i) => s + i.progress, 0) / all.length : 0, timePercent: timeTrackerPercent(row.fechaInicio, row.fechaLimite), timeStatus: timeTrackerStatus(row.fechaInicio, row.fechaLimite) });
    }))));
  });
  app.get('/proyectos/:id', async (req, res) => {
    const row = await db.proyecto.findUniqueOrThrow({ where: { id: v.id.parse(req.params.id) }, include: tree });
    res.json(json(await withRelaciones({ ...row, timePercent: timeTrackerPercent(row.fechaInicio, row.fechaLimite), timeStatus: timeTrackerStatus(row.fechaInicio, row.fechaLimite) })));
  });
  app.post('/proyectos/plan', async (req, res) => {
    const data = v.planBody.parse(req.body);
    const fechaInicio = new Date(); fechaInicio.setUTCHours(0, 0, 0, 0);
    const objetivos = data.objetivos.length ? data.objetivos : [{ nombre: 'General', hitos: [] }];
    const proyecto = await db.proyecto.create({
      data: {
        nombre: data.nombre, objetivo: data.objetivo, fechaInicio, fechaLimite: data.fechaLimite,
        perfiles: { create: await Promise.all(data.perfiles.map(async pe => {
          if (pe.personaId) { const per = await db.persona.findUnique({ where: { id: pe.personaId } }); if (per) return { personaId: per.id, nombre: per.nombre, cantidad: 1, horasSemana: per.disponibilidadSemanal, dedicacion: pe.dedicacion ?? 100 }; }
          return { nombre: pe.nombre ?? '', cantidad: pe.cantidad ?? 1, horasSemana: pe.horasSemana ?? 40, dedicacion: pe.dedicacion ?? 100 };
        })) },
        pilares: { create: objetivos.map((o, n) => ({ nombre: o.nombre, color: pilarColor(n), fecha: data.fechaLimite })) },
        metricas: { create: data.metricas.map(m => ({ ...m, unidad: m.unidad ?? '' })) },
      }, include: tree,
    });
    const prefix = (proyecto.nombre.replace(/[^a-zA-Z]/g, '').slice(0, 3).toUpperCase() || 'INI');
    let count = 0;
    for (const pilar of proyecto.pilares) {
      const obj = objetivos.find(o => o.nombre === pilar.nombre)!;
      for (const h of obj.hitos) {
        const perfil = h.perfil ? proyecto.perfiles.find(pe => pe.nombre === h.perfil) : undefined;
        await db.iniciativa.create({ data: { pilarId: pilar.id, codigo: `${prefix}-${101 + count++}`, nombre: h.nombre, perfilId: perfil?.id ?? null, start: data.fechaLimite, end: data.fechaLimite } });
      }
    }
    res.status(201).json(json(await db.proyecto.findUniqueOrThrow({ where: { id: proyecto.id }, include: tree }).then(withRelaciones)));
  });
  app.post('/proyectos', async (req, res) => {
    const data = v.proyectoBody.parse(req.body);
    res.status(201).json(json(await db.proyecto.create({
      data: { ...data, pilares: { create: defaultPilares.map((nombre, n) => ({ nombre, color: pilarColor(n), fecha: data.fechaLimite })) } },
      include: tree,
    })));
  });
  app.patch('/proyectos/:id', async (req, res) => { res.json(json(await db.proyecto.update({ where: { id: v.id.parse(req.params.id) }, data: patchOf(v.proyectoBody.partial(), req.body) }))); });
  app.delete('/proyectos/:id', async (req, res) => { await db.proyecto.delete({ where: { id: v.id.parse(req.params.id) } }); res.sendStatus(204); });
  app.post('/pilares', async (req, res) => {
    const data = v.pilarBody.parse(req.body);
    const count = await db.pilar.count({ where: { proyectoId: data.proyectoId } });
    const proyecto = await db.proyecto.findUniqueOrThrow({ where: { id: data.proyectoId } });
    res.status(201).json(json(await db.pilar.create({ data: { proyectoId: data.proyectoId, nombre: data.nombre, color: data.color ?? pilarColor(count), fecha: data.fecha ?? proyecto.fechaLimite } })));
  });
  app.patch('/pilares/:id', async (req, res) => { res.json(await db.pilar.update({ where: { id: v.id.parse(req.params.id) }, data: patchOf(v.pilarBody.partial().omit({ proyectoId: true }), req.body) })); });
  app.delete('/pilares/:id', async (req, res) => { res.json(json(await db.pilar.delete({ where: { id: v.id.parse(req.params.id) } }))); });
  app.post('/iniciativas', async (req, res) => {
    const data = v.iniciativaBody.parse(req.body);
    const pilar = await db.pilar.findUniqueOrThrow({ where: { id: data.pilarId } });
    const codigo = data.codigo ?? await nextCodigo(pilar.proyectoId);
    res.status(201).json(json(await db.iniciativa.create({ data: { ...data, codigo } })));
  });
  app.patch('/iniciativas/:id', async (req, res) => {
    const id = v.id.parse(req.params.id);
    const data = patchOf(v.iniciativaCampos.partial().omit({ codigo: true }), req.body);
    if (data.start !== undefined || data.end !== undefined) {
      const cur = await db.iniciativa.findUniqueOrThrow({ where: { id } });
      const ns = data.start ?? cur.start, ne = data.end ?? cur.end;
      if (ns > ne) { res.status(400).json({ error: 'start must be <= end' }); return; }
    }
    res.json(json(await db.iniciativa.update({ where: { id }, data })));
  });
  app.delete('/iniciativas/:id', async (req, res) => { await db.iniciativa.delete({ where: { id: v.id.parse(req.params.id) } }); res.sendStatus(204); });
  app.get('/personas', async (_req, res) => { res.json(json(await db.persona.findMany({ include: { perfiles: { include: { proyecto: { select: { nombre: true } } } } } }))); });
  app.post('/personas', async (req, res) => { res.status(201).json(json(await db.persona.create({ data: v.personaBody.parse(req.body) }))); });
  app.patch('/personas/:id', async (req, res) => { res.json(json(await db.persona.update({ where: { id: v.id.parse(req.params.id) }, data: patchOf(v.personaBody.partial(), req.body) }))); });
  app.delete('/personas/:id', async (req, res) => { await db.persona.delete({ where: { id: v.id.parse(req.params.id) } }); res.sendStatus(204); });
  app.get('/capacity', async (_req, res) => { res.json(await getCapacity()); });
  app.post('/tareas', async (req, res) => {
    const data = v.tareaBody.parse(req.body);
    const tarea = await db.$transaction(async tx => { const t = await tx.tarea.create({ data }); await recompute(tx, t.iniciativaId); return t; });
    let plannerStatus = planner.enabled ? 'created' : 'disabled';
    if (planner.enabled) try { const planner_task_id = await planner.create(tarea.titulo); await db.tarea.update({ where: { id: tarea.id }, data: { planner_task_id } }); } catch { plannerStatus = 'failed'; }
    res.status(201).json({ ...json(tarea) as object, plannerStatus });
  });
  app.post('/subtareas', async (req, res) => {
    const data = v.subtareaBody.parse(req.body);
    const result = await db.$transaction(async tx => { const s = await tx.subtarea.create({ data, include: { tarea: true } }); await recompute(tx, s.tarea.iniciativaId); return s; });
    res.status(201).json(json(result));
  });
  for (const kind of ['tareas', 'subtareas'] as const) {
    app.patch(`/${kind}/:id`, async (req, res) => {
      const id = v.id.parse(req.params.id); const data = v.taskUpdate.parse(req.body);
      if (kind === 'subtareas') for (const k of ['estado', 'desbloqueada', 'iniciadaEn', 'completadaEn']) delete (data as Record<string, unknown>)[k];
      const result = await db.$transaction(async tx => {
        if (kind === 'tareas') {
          const t = await tx.tarea.update({ where: { id }, data });
          if (data.done !== undefined) await tx.subtarea.updateMany({ where: { tareaId: id }, data: { done: data.done } });
          await recompute(tx, t.iniciativaId);
          return tx.tarea.findUniqueOrThrow({ where: { id }, include: { subtareas: true } });
        }
        const s = await tx.subtarea.update({ where: { id }, data, include: { tarea: true } });
        await recompute(tx, s.tarea.iniciativaId); return s;
      });
      res.json(json(result));
    });
    app.delete(`/${kind}/:id`, async (req, res) => {
      const id = v.id.parse(req.params.id);
      await db.$transaction(async tx => {
        if (kind === 'tareas') { const t = await tx.tarea.delete({ where: { id } }); await recompute(tx, t.iniciativaId); }
        else { const s = await tx.subtarea.delete({ where: { id }, include: { tarea: true } }); await recompute(tx, s.tarea.iniciativaId); }
      }); res.sendStatus(204);
    });
  }
  app.post('/conexiones', async (req, res) => {
    const data = v.conexionBody.parse(req.body);
    const rows = await db.iniciativa.findMany({ where: { id: { in: [data.fromIniciativaId, data.toIniciativaId] }, pilar: { proyectoId: data.proyectoId } } });
    if (rows.length !== 2) { res.status(400).json({ error: 'Two distinct iniciativas in the same proyecto required' }); return; }
    const existing = await db.conexion.findMany({ where: { proyectoId: data.proyectoId } });
    if (hasCycle(existing.map(e => ({ from: e.fromIniciativaId, to: e.toIniciativaId })), { from: data.fromIniciativaId, to: data.toIniciativaId })) {
      res.status(409).json({ error: 'Cycle detected in dependencies' }); return;
    }
    res.status(201).json(await db.conexion.create({ data }));
  });
  app.delete('/conexiones/:id', async (req, res) => { await db.conexion.delete({ where: { id: v.id.parse(req.params.id) } }); res.sendStatus(204); });
  app.post('/metricas', async (req, res) => { res.status(201).json(json(await db.metrica.create({ data: v.metricaBody.parse(req.body) }))); });
  app.patch('/metricas/:id', async (req, res) => { res.json(json(await db.metrica.update({ where: { id: v.id.parse(req.params.id) }, data: patchOf(v.metricaBody.partial().omit({ proyectoId: true }), req.body) }))); });
  app.delete('/metricas/:id', async (req, res) => { await db.metrica.delete({ where: { id: v.id.parse(req.params.id) } }); res.sendStatus(204); });
  app.post('/relaciones', async (req, res) => {
    const data = v.relacionBody.parse(req.body);
    if (data.fromTareaId === data.toTareaId) { res.status(400).json({ error: 'An actividad cannot depend on itself' }); return; }
    const rows = await db.tarea.findMany({ where: { id: { in: [data.fromTareaId, data.toTareaId] } } });
    if (rows.length !== 2) { res.status(404).json({ error: 'Not found' }); return; }
    if (rows[0]!.iniciativaId !== rows[1]!.iniciativaId) { res.status(400).json({ error: 'Both actividades must belong to the same iniciativa' }); return; }
    const edges = (await db.relacionActividad.findMany()).map(e => ({ from: e.fromTareaId, to: e.toTareaId }));
    if (reachId(data.toTareaId, data.fromTareaId, [...edges, { from: data.fromTareaId, to: data.toTareaId }])) { res.status(409).json({ error: 'Cycle detected in dependencies' }); return; }
    res.status(201).json(json(await db.relacionActividad.create({ data })));
  });
  app.delete('/relaciones/:id', async (req, res) => { await db.relacionActividad.delete({ where: { id: v.id.parse(req.params.id) } }); res.sendStatus(204); });
  app.patch('/conexiones/:id', async (req, res) => { res.json(json(await db.conexion.update({ where: { id: v.id.parse(req.params.id) }, data: v.holguraBody.parse(req.body) }))); });
  app.patch('/relaciones/:id', async (req, res) => { res.json(json(await db.relacionActividad.update({ where: { id: v.id.parse(req.params.id) }, data: v.holguraBody.parse(req.body) }))); });
  const checkDedicacion = async (personaId: string, dedicacion: number, excludePerfilId?: string): Promise<string | null> => {
    const persona = await db.persona.findUnique({ where: { id: personaId }, include: { perfiles: true } });
    if (!persona) return 'La persona seleccionada no existe';
    const otros = persona.perfiles.filter(pe => pe.id !== excludePerfilId).reduce((a, pe) => a + pe.dedicacion, 0);
    if (otros + dedicacion > 100) return `La dedicación total de ${persona.nombre} superaría el 100% entre proyectos (${otros + dedicacion}%)`;
    return null;
  };
  app.post('/perfiles', async (req, res) => {
    const data = v.perfilBody.parse(req.body);
    if (data.personaId) {
      const persona = await db.persona.findUnique({ where: { id: data.personaId } });
      if (!persona) { res.status(400).json({ error: 'La persona seleccionada no existe' }); return; }
      const err = await checkDedicacion(data.personaId, data.dedicacion ?? 100);
      if (err) { res.status(409).json({ error: err }); return; }
      const row = await db.perfil.create({ data: { proyectoId: data.proyectoId, personaId: data.personaId, nombre: persona.nombre, cantidad: 1, horasSemana: persona.disponibilidadSemanal, dedicacion: data.dedicacion ?? 100 }, include: { persona: true } });
      res.status(201).json(json(row)); return;
    }
    if (!data.nombre) { res.status(400).json({ error: 'Nombre requerido' }); return; }
    res.status(201).json(json(await db.perfil.create({ data: data as Parameters<typeof db.perfil.create>[0]['data'], include: { persona: true } })));
  });
  app.patch('/perfiles/:id', async (req, res) => {
    const id = v.id.parse(req.params.id);
    const data = patchOf(v.perfilBody.partial().omit({ proyectoId: true }), req.body);
    if (data.personaId !== undefined) {
      const actual = await db.perfil.findUniqueOrThrow({ where: { id } });
      const eff = { ...actual, ...data };
      if (eff.personaId) {
        const persona = await db.persona.findUnique({ where: { id: eff.personaId } });
        if (!persona) { res.status(400).json({ error: 'La persona seleccionada no existe' }); return; }
        const err = await checkDedicacion(eff.personaId, eff.dedicacion, id);
        if (err) { res.status(409).json({ error: err }); return; }
        const row = await db.perfil.update({ where: { id }, data: { personaId: eff.personaId, nombre: persona.nombre, cantidad: 1, horasSemana: persona.disponibilidadSemanal, dedicacion: eff.dedicacion }, include: { persona: true } });
        res.json(json(row)); return;
      }
    }
    res.json(json(await db.perfil.update({ where: { id }, data, include: { persona: true } })));
  });
  app.delete('/perfiles/:id', async (req, res) => { await db.perfil.delete({ where: { id: v.id.parse(req.params.id) } }); res.sendStatus(204); });
  const syncTarea = async (tareaId: string) => { const t = await db.tarea.findUniqueOrThrow({ where: { id: tareaId } }); await db.$transaction(async tx => { await recompute(tx, t.iniciativaId); }); };
  app.post('/asignaciones', async (req, res) => {
    const data = v.asignacionBody.parse(req.body);
    const row = await db.asignacion.create({ data });
    await syncTarea(data.tareaId);
    res.status(201).json(json(row));
  });
  app.patch('/asignaciones/:id', async (req, res) => { const row = await db.asignacion.update({ where: { id: v.id.parse(req.params.id) }, data: patchOf(v.asignacionBody.partial().omit({ tareaId: true, perfilId: true }), req.body) }); await syncTarea(row.tareaId); res.json(json(row)); });
  app.delete('/asignaciones/:id', async (req, res) => { const row = await db.asignacion.delete({ where: { id: v.id.parse(req.params.id) } }); await syncTarea(row.tareaId);
    if (!await db.asignacion.count({ where: { tareaId: row.tareaId } })) await db.tarea.update({ where: { id: row.tareaId }, data: { horas: 0 } });
    res.sendStatus(204); });
  app.post('/plantillas', async (req, res) => { res.status(201).json(json(await db.plantilla.create({ data: v.plantillaBody.parse(req.body) }))); });
  app.patch('/plantillas/:id', async (req, res) => { const data = patchOf(v.plantillaBody.partial().omit({ proyectoId: true }), req.body); res.json(json(await db.plantilla.update({ where: { id: v.id.parse(req.params.id) }, data }))); });
  app.delete('/plantillas/:id', async (req, res) => { await db.plantilla.delete({ where: { id: v.id.parse(req.params.id) } }); res.sendStatus(204); });
  app.post('/plantillas/:id/instanciar', async (req, res) => {
    const plantilla = await db.plantilla.findUniqueOrThrow({ where: { id: v.id.parse(req.params.id) }, include: { proyecto: true } });
    const data = v.instanciarBody.parse(req.body);
    const pilar = await db.pilar.findUniqueOrThrow({ where: { id: data.pilarId } });
    if (pilar.proyectoId !== plantilla.proyectoId) { res.status(400).json({ error: 'El objetivo debe pertenecer al mismo proyecto' }); return; }
    const etapas = v.plantillaBody.shape.etapas.parse(plantilla.etapas);
    await db.$transaction(async tx => {
      let orden = ((await tx.iniciativa.aggregate({ where: { pilar: { proyectoId: plantilla.proyectoId } }, _max: { orden: true } }))._max.orden ?? 0) + 1;
      let count = await tx.iniciativa.count({ where: { pilar: { proyectoId: plantilla.proyectoId } } });
      const prefix = (plantilla.proyecto.nombre.replace(/[^a-zA-Z]/g, '').slice(0, 3).toUpperCase() || 'INI');
      for (const tramite of data.tramites) {
        const hito = await tx.iniciativa.create({ data: { pilarId: data.pilarId, codigo: `${prefix}-${101 + count++}`, nombre: tramite, orden: orden++, start: plantilla.proyecto.fechaLimite, end: plantilla.proyecto.fechaLimite } });
        let prev: string | null = null;
        for (const [n, etapa] of etapas.entries()) {
          const tarea = await tx.tarea.create({ data: { iniciativaId: hito.id, titulo: etapa.nombre, esHito: n === etapas.length - 1, asignaciones: { create: etapa.asignaciones.map(a => ({ perfilId: a.perfilId, horas: a.horas })) } } });
          if (prev) await tx.relacionActividad.create({ data: { fromTareaId: prev, toTareaId: tarea.id, holgura: etapa.holgura ?? 0 } });
          prev = tarea.id;
        }
        await recompute(tx, hito.id);
      }
    });
    res.status(201).json(json(await db.proyecto.findUniqueOrThrow({ where: { id: plantilla.proyectoId }, include: tree }).then(withRelaciones)));
  });
  app.put('/registros', async (req, res) => {
    const data = v.registroBody.parse(req.body);
    const semana = new Date(data.semana); semana.setUTCHours(0, 0, 0, 0);
    res.json(json(await db.registro.upsert({
      where: { tareaId_perfilId_semana: { tareaId: data.tareaId, perfilId: data.perfilId, semana } },
      create: { ...data, semana }, update: { horas: data.horas, motivo: data.motivo ?? null },
    })));
  });
  app.put('/planes-semana', async (req, res) => {
    const data = v.planSemanaBody.parse(req.body);
    const semana = new Date(data.semana); semana.setUTCHours(0, 0, 0, 0);
    const existing = await db.planSemana.findUnique({ where: { proyectoId_semana: { proyectoId: data.proyectoId, semana } } });
    if (existing) { res.json(json(existing)); return; }
    res.status(201).json(json(await db.planSemana.create({ data: { proyectoId: data.proyectoId, semana, filas: data.filas } })));
  });
  app.post('/lineas-base', async (req, res) => { res.status(201).json(json(await db.lineaBase.create({ data: v.lineaBaseBody.parse(req.body) as { proyectoId: string; nombre: string; snapshot: Prisma.InputJsonValue } }))); });
  app.delete('/lineas-base/:id', async (req, res) => { await db.lineaBase.delete({ where: { id: v.id.parse(req.params.id) } }); res.sendStatus(204); });
  app.post('/sync/planner/:id', rateLimit({ windowMs: 60000, limit: 5 }), async (req, res) => {
    z.object({}).strict().parse(req.body ?? {});
    const id = v.id.parse(req.params.id);
    await db.proyecto.findUniqueOrThrow({ where: { id } });
    if (!planner.enabled) { res.json({ status: 'disabled', updated: 0 }); return; }
    try {
      const tareas = await db.tarea.findMany({ where: { iniciativa: { pilar: { proyectoId: id } }, planner_task_id: { not: null } }, include: { subtareas: true } });
      let updated = 0;
      for (const t of tareas) {
        if (!t.planner_task_id) continue;
        const remote = await planner.read(t.planner_task_id);
        // Remote completion is an incoming event; remote reopening never overrides local completion.
        if (remote.percentComplete === 100 && tareaProgress(t) !== 100) {
          await db.$transaction(async tx => { await tx.tarea.update({ where: { id: t.id }, data: { done: true } }); await tx.subtarea.updateMany({ where: { tareaId: t.id }, data: { done: true } }); await recompute(tx, t.iniciativaId); }); updated++;
        }
      }
      // Re-read after cascades so outgoing writes always use the final authoritative state.
      const final = await db.tarea.findMany({ where: { iniciativa: { pilar: { proyectoId: id } }, planner_task_id: { not: null } }, include: { subtareas: true } });
      for (const t of final) if (t.planner_task_id) { const remote = await planner.read(t.planner_task_id); const done = tareaProgress(t) === 100; if (remote.percentComplete !== (done ? 100 : 0)) await planner.write(t.planner_task_id, done, remote['@odata.etag']); }
      res.json({ status: 'synced', updated });
    } catch { res.status(502).json({ error: 'Planner unavailable; local changes retained, retry sync' }); }
  });
  app.use((_req, res) => { res.status(404).json({ error: 'Not found' }); });
  const errors: ErrorRequestHandler = (err: unknown, _req, res, _next) => {
    if (err instanceof z.ZodError) { res.status(400).json({ error: 'Invalid input', issues: err.issues.map(i => ({ path: i.path, message: i.message })) }); return; }
    if (err instanceof Prisma.PrismaClientKnownRequestError) { const status = err.code === 'P2025' ? 404 : ['P2002', 'P2003'].includes(err.code) ? 409 : 500; res.status(status).json({ error: status === 404 ? 'Not found' : status === 409 ? 'Conflict' : 'Internal error' }); return; }
    if (err instanceof SyntaxError) { res.status(400).json({ error: 'Invalid JSON' }); return; }
    res.status(500).json({ error: 'Internal error' });
  };
  app.use(errors);
  return app;
}
