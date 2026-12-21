'use client';
import { create } from 'zustand';
import { Body, Conexion, Filters, Mode, Persona, PlanInput, Proyecto, Tarea, emptyFilters, iniciativas, Iniciativa, ViewMode, CapacityData } from './types';
import { mockProjects, mockPersonas } from '@/mocks';
import { pilarColor, recalculate } from './domain';
import { capacityRows } from './presentation';
const uid = () => `x${crypto.randomUUID().replaceAll('-', '')}`;
const inis_ord = (p: Proyecto) => iniciativas(p).map(i => i.orden ?? 0);
const storageKey = 'timetrack-projects-v4';
const defaultPilares = ['Personas', 'Procesos', 'Tecnología', 'Clientes'];
interface State {
  mode: Mode; proyectos: Proyecto[]; proyectoActivo: Proyecto | null; tareasDb: Record<string, Tarea[]>; conexiones: Conexion[]; toast: string; loading: boolean; error: string; viewMode: ViewMode; capacity: CapacityData[]; filters: Filters; personas: Persona[];
  init: (mode: Mode, id?: string) => Promise<void>;
  mutate: (method: 'POST' | 'PATCH' | 'DELETE' | 'PUT', path: string, body?: Body) => Promise<boolean>;
  createPlan: (body: PlanInput) => Promise<string | null>;
  updateEstado: (id: string, estado: string) => Promise<boolean>;
  setViewMode: (mode: ViewMode) => void;
  setFilters: (filters: Partial<Filters>) => void;
  loadCapacity: () => Promise<void>;
  notify: (message: string) => void;
}
function selection(projects: Proyecto[], id?: string) {
  const proyectoActivo = projects.find(p => p.id === id) ?? null;
  return { proyectos: projects, proyectoActivo, tareasDb: Object.fromEntries(proyectoActivo ? iniciativas(proyectoActivo).map(i => [i.id, i.tareas]) : []), conexiones: proyectoActivo?.conexiones ?? [] };
}
async function request<T>(path: string, method = 'GET', body?: Body): Promise<T> {
  const response = await fetch(`/api/backend/${path}`, { method, headers: { 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}), cache: 'no-store' });
  if (!response.ok) { let server = ''; try { server = String((await response.json() as { error?: string }).error ?? ''); } catch { /* no body */ } throw new Error(server ? `${server} (${response.status})` : response.status === 401 ? 'Acceso no autorizado' : method === 'GET' ? 'No se pudieron cargar los datos. Revisa la conexión e intenta de nuevo.' : 'No se pudo guardar. Revisa los datos o intenta de nuevo.'); }
  return response.status === 204 ? undefined as T : response.json() as Promise<T>;
}
export const usePlanner = create<State>((set, get) => ({
  mode: 'mock', proyectos: [], proyectoActivo: null, tareasDb: {}, conexiones: [], toast: '', loading: true, error: '', viewMode: 'kanban', capacity: [], filters: { ...emptyFilters }, personas: [],
  notify: toast => set({ toast }), setViewMode: viewMode => set({ viewMode }), setFilters: filters => set(s => ({ filters: { ...s.filters, ...filters } })),
  updateEstado: async (id, estado) => {
    const state = get(); const prev = structuredClone(state.proyectos);
    const projects = structuredClone(state.proyectos);
    const p = projects.find(p => p.id === state.proyectoActivo?.id);
    const row = p && iniciativas(p).find(i => i.id === id); if (!p || !row) return false;
    row.estado = estado as Iniciativa['estado'];
    set(selection(projects, p.id));
    if (!await get().mutate('PATCH', `iniciativas/${id}`, { estado })) { set(selection(prev, p.id)); return false; }
    return true;
  },
  loadCapacity: async () => {
    if (get().mode === 'api') {
      try { set({ capacity: await request<CapacityData[]>('capacity') }); } catch { set({ capacity: [] }); }
    } else {
      const p = get().proyectoActivo;
      set({ capacity: p ? capacityRows(p) : [] });
    }
  },
  init: async (mode, id) => {
    set({ mode, error: '', loading: get().proyectos.length === 0 || get().proyectoActivo?.id !== id });
    try {
      let projects: Proyecto[];
      if (mode === 'api') projects = await request<Proyecto[]>('proyectos');
      else { try { projects = JSON.parse(localStorage.getItem(storageKey) ?? 'null') as Proyecto[] | null ?? mockProjects(); } catch { projects = mockProjects(); } }
      if (mode === 'api' && id) { const project = await request<Proyecto>(`proyectos/${id}`); projects = projects.map(p => p.id === id ? project : p); }
      let personas: Persona[] = [];
      if (mode === 'api') { try { personas = await request<Persona[]>('personas'); } catch { personas = []; } }
      else personas = mockPersonas;
      set({ ...selection(projects, id), personas, loading: false, error: '' });
    } catch (err) { const error = err instanceof Error ? err.message : 'Error de carga'; set({ loading: false, error, toast: error }); }
  },
  mutate: async (method, path, body = {}) => {
    const state = get();
    if (state.mode === 'api') {
      const [kind, resourceId] = path.split('/');
      if (method === 'PATCH' && typeof body.done === 'boolean' && (kind === 'tareas' || kind === 'subtareas')) {
        const preview = structuredClone(state.proyectos);
        const project = preview.find(p => p.id === state.proyectoActivo?.id);
        if (project) for (const i of iniciativas(project)) {
          let touched = false;
          for (const t of i.tareas) {
            if (kind === 'tareas' && t.id === resourceId) { t.done = body.done; t.subtareas.forEach(sub => { sub.done = Boolean(body.done); }); touched = true; }
            for (const sub of t.subtareas) if (kind === 'subtareas' && sub.id === resourceId) { sub.done = body.done; touched = true; }
          }
          if (touched) recalculate(project, i.id);
        }
        set(selection(preview, state.proyectoActivo?.id));
      }
      try {
        await request(path, method, method === 'DELETE' ? undefined : body);
        const before = state.proyectoActivo;
        await get().init('api', before?.id);
        if (get().error) { set({ toast: 'Cambio enviado, pero no se pudo actualizar la vista. Reintenta la carga.' }); return false; }
        set({ toast: 'Cambios guardados' }); return true;
      } catch (err) { set({ toast: err instanceof Error ? err.message : 'Error al guardar' }); await get().init('api', state.proyectoActivo?.id); return false; }
    }
    const [kind, id] = path.split('/');
    const s2 = (v: unknown) => String(v ?? '');
    if (kind === 'personas') {
      const personas = structuredClone(state.personas);
      if (method === 'POST') personas.push({ id: uid(), nombre: s2(body.nombre), rol: s2(body.rol), unidad: body.unidad ? s2(body.unidad) : null, email: body.email ? s2(body.email) : null, disponibilidadSemanal: Number(body.disponibilidadSemana ?? body.disponibilidadSemanal ?? 44) });
      else { const pe = personas.find(x => x.id === id); if (!pe) return false; if (method === 'DELETE') personas.splice(personas.indexOf(pe), 1); else Object.assign(pe, body); }
      set({ personas, toast: 'Cambios guardados' }); return true;
    }
    const projects = structuredClone(state.proyectos);
    const s = (key: string) => String(body[key] ?? '');
    if (kind === 'proyectos' && method === 'POST') {
      const pid = uid(); const fechaLimite = s('fechaLimite');
      projects.push({ id: pid, nombre: s('nombre'), fechaInicio: s('fechaInicio'), fechaLimite, objetivo: s('objetivo'), perfiles: [], progress: 0, timeStatus: 'green', conexiones: [], metricas: [], relaciones: [], registros: [], plantillas: [], lineasBase: [], pilares: defaultPilares.map((nombre, n) => ({ id: uid(), proyectoId: pid, nombre, color: pilarColor(n), fecha: fechaLimite, iniciativas: [] })) });
    } else if (kind === 'proyectos' && method === 'PATCH') {
      const p = projects.find(p => p.id === (id || state.proyectoActivo?.id)); if (!p) return false;
      if ('objetivo' in body) p.objetivo = s('objetivo');
      if ('nombre' in body) p.nombre = s('nombre');
      if ('fechaLimite' in body) p.fechaLimite = s('fechaLimite');
    } else {
      const p = projects.find(p => p.id === state.proyectoActivo?.id); if (!p) return false;
      if (kind === 'pilares') {
        if (method === 'POST') { p.pilares.push({ id: uid(), proyectoId: p.id, nombre: s('nombre'), color: s('color') || pilarColor(p.pilares.length), fecha: s('fecha') || p.fechaLimite, iniciativas: [] }); }
        else if (method === 'DELETE') { const row = p.pilares.find(x => x.id === id); if (row) { const iniIds = new Set(row.iniciativas.map(i => i.id)); const tids = new Set(row.iniciativas.flatMap(i => i.tareas.map(t => t.id))); p.pilares = p.pilares.filter(x => x.id !== id); p.conexiones = p.conexiones.filter(c => !iniIds.has(c.fromIniciativaId) && !iniIds.has(c.toIniciativaId)); p.relaciones = p.relaciones.filter(r => !tids.has(r.fromTareaId) && !tids.has(r.toTareaId)); p.registros = (p.registros ?? []).filter(r => !tids.has(r.tareaId)); } }
        else { const row = p.pilares.find(p => p.id === id); if (row) { if ('nombre' in body) row.nombre = s('nombre'); if ('color' in body) row.color = s('color'); if ('fecha' in body) row.fecha = s('fecha'); } }
      }
      if (kind === 'iniciativas') {
        if (method === 'POST') { const pilar = p.pilares.find(p => p.id === s('pilarId')); if (pilar) { const count = iniciativas(p).length; const personaId = s('personaId') || null; const row: Iniciativa = { id: uid(), pilarId: pilar.id, codigo: s('codigo') || `INI-${101 + count}`, nombre: s('nombre'), estado: (s('estado') || 'Backlog') as Iniciativa['estado'], prioridad: (s('prioridad') || 'Medium') as Iniciativa['prioridad'], personaId, perfilId: s('perfilId') || null, externo: Boolean(body.externo), orden: Number(body.orden ?? 0), persona: get().personas.find(pe => pe.id === personaId) ?? null, start: s('start'), end: s('end'), progress: 0, horasEstimadas: Number(body.horasEstimadas ?? 0), tareas: [] }; pilar.iniciativas.push(row); } }
        else if (method === 'DELETE') { p.pilares.forEach(p => { p.iniciativas = p.iniciativas.filter(i => i.id !== id); }); p.conexiones = p.conexiones.filter(c => c.fromIniciativaId !== id && c.toIniciativaId !== id); const tids = new Set(iniciativas(p).flatMap(i => i.tareas.map(t => t.id))); p.relaciones = p.relaciones.filter(r => tids.has(r.fromTareaId) && tids.has(r.toTareaId)); }
        else { const old = p.pilares.find(p => p.iniciativas.some(i => i.id === id)); const row = old?.iniciativas.find(i => i.id === id); if (row) { Object.assign(row, body); if ('personaId' in body) { row.personaId = body.personaId ? s('personaId') : null; row.persona = get().personas.find(pe => pe.id === row.personaId) ?? null; } if ('pilarId' in body && old) { const target = p.pilares.find(pl => pl.id === s('pilarId')); if (target && target !== old) { old.iniciativas = old.iniciativas.filter(i => i.id !== id); target.iniciativas.push(row); } } } }
      }
      if (kind === 'metricas') {
        if (method === 'POST') p.metricas.push({ id: uid(), proyectoId: p.id, nombre: s('nombre'), meta: s('meta'), unidad: s('unidad'), vinculo: s('vinculo'), definicion: s('definicion'), lineaBase: s('lineaBase'), fechaLineaBase: body.fechaLineaBase ? String(body.fechaLineaBase) : null, fechaMeta: body.fechaMeta ? String(body.fechaMeta) : null });
        else if (method === 'DELETE') p.metricas = p.metricas.filter(m => m.id !== id);
        else { const row = p.metricas.find(m => m.id === id); if (row) Object.assign(row, body); }
      }
      if (kind === 'relaciones') {
        if (method === 'POST') {
          const tareas = iniciativas(p).flatMap(i => i.tareas.map(t => ({ t, ini: i.id })));
          const from = tareas.find(x => x.t.id === s('fromTareaId')); const to = tareas.find(x => x.t.id === s('toTareaId'));
          if (!from || !to || from.ini !== to.ini || from.t.id === to.t.id) return false;
          const reach = (start: string, target: string): boolean => { const q = [start]; const seen = new Set(q); for (let n = 0; n < q.length; n++) for (const r of p.relaciones) if (r.fromTareaId === q[n] && !seen.has(r.toTareaId)) { if (r.toTareaId === target) return true; seen.add(r.toTareaId); q.push(r.toTareaId); } return false; };
          if (reach(to.t.id, from.t.id)) { set({ toast: 'Relación circular no permitida' }); return false; }
          if (!p.relaciones.some(r => r.fromTareaId === from.t.id && r.toTareaId === to.t.id)) p.relaciones.push({ id: uid(), fromTareaId: from.t.id, toTareaId: to.t.id, holgura: Number(body.holgura ?? 0) });
        }
        else if (method === 'DELETE') p.relaciones = p.relaciones.filter(r => r.id !== id);
        else if (method === 'PATCH') { const r = p.relaciones.find(r => r.id === id); if (r) r.holgura = Number(body.holgura ?? 0); }
      }
      if (kind === 'perfiles') {
        if (method === 'POST') {
          const personaId = body.personaId ? s('personaId') : null;
          const persona = personaId ? get().personas.find(x => x.id === personaId) : undefined;
          if (persona) {
            const otros = projects.flatMap(pr => pr.perfiles).filter(pe => pe.personaId === personaId).reduce((a, pe) => a + pe.dedicacion, 0);
            const ded = Number(body.dedicacion ?? 100);
            if (otros + ded > 100) { set({ toast: `La dedicación total de ${persona.nombre} superaría el 100% entre proyectos (${otros + ded}%)` }); return false; }
            p.perfiles.push({ id: uid(), proyectoId: p.id, personaId, nombre: persona.nombre, cantidad: 1, horasSemana: persona.disponibilidadSemanal, dedicacion: ded });
          } else p.perfiles.push({ id: uid(), proyectoId: p.id, nombre: s('nombre'), cantidad: Number(body.cantidad ?? 1), horasSemana: Number(body.horasSemana ?? 40), dedicacion: Number(body.dedicacion ?? 100) });
        }
        else if (method === 'DELETE') p.perfiles = p.perfiles.filter(pe => pe.id !== id);
        else { const pe = p.perfiles.find(pe => pe.id === id); if (pe) {
          const personaId = 'personaId' in body ? (body.personaId ? s('personaId') : null) : (pe.personaId ?? null);
          const persona = personaId ? get().personas.find(x => x.id === personaId) : undefined;
          const ded = 'dedicacion' in body ? Number(body.dedicacion) : pe.dedicacion;
          if (persona) {
            const otros = projects.flatMap(pr => pr.perfiles).filter(x => x.personaId === personaId && x.id !== pe.id).reduce((a, x) => a + x.dedicacion, 0);
            if (otros + ded > 100) { set({ toast: `La dedicación total de ${persona.nombre} superaría el 100% entre proyectos (${otros + ded}%)` }); return false; }
            Object.assign(pe, body, { personaId, nombre: persona.nombre, cantidad: 1, horasSemana: persona.disponibilidadSemanal, dedicacion: ded });
          } else Object.assign(pe, body);
        } }
      }
      const syncHoras = () => { for (const i of iniciativas(p)) { const sum = i.tareas.reduce((a, t) => { const as = (t.asignaciones ?? []).reduce((x, y) => x + y.horas, 0); if ((t.asignaciones ?? []).length) t.horas = as; return a + (as > 0 ? as : t.horas); }, 0); if (sum > 0) i.horasEstimadas = sum; } };
      if (kind === 'asignaciones') {
        if (method === 'POST') { const t = iniciativas(p).flatMap(i => i.tareas).find(t => t.id === body.tareaId); if (t) (t.asignaciones ??= []).push({ id: uid(), tareaId: t.id, perfilId: s('perfilId'), horas: Number(body.horas ?? 0) }); }
        else { const t = iniciativas(p).flatMap(i => i.tareas).find(t => (t.asignaciones ?? []).some(a => a.id === id)); if (t) { if (method === 'DELETE') t.asignaciones = (t.asignaciones ?? []).filter(a => a.id !== id); else { const a = (t.asignaciones ?? []).find(a => a.id === id); if (a && 'horas' in body) a.horas = Number(body.horas); } } }
        syncHoras();
      }
      if (kind === 'plantillas') {
        const part3 = path.split('/')[2];
        if (part3 === 'instanciar') {
          const pl = (p.plantillas ?? []).find(x => x.id === id); const pilar = p.pilares.find(x => x.id === s('pilarId'));
          if (pl && pilar) { let count = iniciativas(p).length; let orden = Math.max(0, ...inis_ord(p)) + 1;
            for (const tramite of (body.tramites as string[])) {
              const hito: Iniciativa = { id: uid(), pilarId: pilar.id, codigo: `INI-${101 + count++}`, nombre: tramite, estado: 'Backlog', prioridad: 'Medium', orden: orden++, start: p.fechaLimite, end: p.fechaLimite, progress: 0, horasEstimadas: 0, tareas: [] };
              let prevT = '';
              pl.etapas.forEach((et, n) => { const t: Tarea = { id: uid(), iniciativaId: hito.id, titulo: et.nombre, done: false, horas: et.asignaciones.reduce((x, a) => x + a.horas, 0), esHito: n === pl.etapas.length - 1, subtareas: [], asignaciones: et.asignaciones.map(a => ({ id: uid(), tareaId: '', perfilId: a.perfilId, horas: a.horas })) };
                t.asignaciones!.forEach(a => { a.tareaId = t.id; });
                if (prevT) p.relaciones.push({ id: uid(), fromTareaId: prevT, toTareaId: t.id, holgura: et.holgura ?? 0 });
                prevT = t.id; hito.tareas.push(t); });
              hito.horasEstimadas = hito.tareas.reduce((a, t) => a + t.horas, 0); pilar.iniciativas.push(hito);
            }
          }
        } else if (method === 'POST') (p.plantillas ??= []).push({ id: uid(), proyectoId: p.id, nombre: s('nombre'), etapas: (body.etapas ?? []) as never });
        else if (method === 'DELETE') p.plantillas = (p.plantillas ?? []).filter(x => x.id !== id);
        else { const pl = (p.plantillas ?? []).find(x => x.id === id); if (pl) Object.assign(pl, body); }
      }
      if (kind === 'planes-semana' && method === 'PUT') {
        const wk = s('semana').slice(0, 10);
        const list = (p.planesSemana ??= []);
        if (!list.some(x => x.semana.slice(0, 10) === wk)) list.push({ id: uid(), proyectoId: p.id, semana: `${wk}T00:00:00Z`, filas: (body.filas as { tareaId: string; perfilId: string; horas: number }[] | undefined) ?? [], creadoEn: new Date().toISOString() });
      }
      if (kind === 'registros' && (method === 'PUT' || method === 'POST')) {
        const wk = s('semana').slice(0, 10); const ex = (p.registros ??= []).find(r => r.tareaId === body.tareaId && r.perfilId === body.perfilId && r.semana.slice(0, 10) === wk);
        if (ex) { ex.horas = Number(body.horas ?? 0); ex.motivo = s('motivo') || null; }
        else p.registros!.push({ id: uid(), tareaId: s('tareaId'), perfilId: s('perfilId'), semana: `${wk}T00:00:00Z`, horas: Number(body.horas ?? 0), motivo: s('motivo') || null });
      }
      if (kind === 'lineas-base') {
        if (method === 'POST') (p.lineasBase ??= []).unshift({ id: uid(), proyectoId: p.id, nombre: s('nombre'), aprobadaEn: new Date().toISOString(), snapshot: body.snapshot as never });
        else if (method === 'DELETE') p.lineasBase = (p.lineasBase ?? []).filter(x => x.id !== id);
      }
      if (kind === 'tareas' || kind === 'subtareas') for (const i of iniciativas(p)) {
        let touched = false;
        if (kind === 'tareas' && method === 'POST' && i.id === body.iniciativaId) { const personaId = s('personaId') || null; i.tareas.push({ id: uid(), iniciativaId: i.id, titulo: s('titulo'), done: false, estado: 'Pendiente' as const, desbloqueada: false, horas: Number(body.horas ?? 0), personaId, externa: Boolean(body.externa), actor: s('actor') || null, diasEspera: Number(body.diasEspera ?? 0), esHito: Boolean(body.esHito), persona: get().personas.find(pe => pe.id === personaId) ?? null, subtareas: [], asignaciones: [] }); touched = true; }
        if (kind === 'tareas' && method === 'DELETE' && i.tareas.some(t => t.id === id)) { i.tareas = i.tareas.filter(t => t.id !== id); p.relaciones = p.relaciones.filter(r => r.fromTareaId !== id && r.toTareaId !== id); touched = true; }
        for (const t of i.tareas) {
          if (kind === 'tareas' && t.id === id) {
            if (typeof body.done === 'boolean') { t.done = body.done; t.subtareas.forEach(sub => { sub.done = Boolean(body.done); }); }
            if ('titulo' in body) t.titulo = s('titulo');
            if ('horas' in body) t.horas = Number(body.horas ?? 0);
            if ('externa' in body) t.externa = Boolean(body.externa);
            if ('actor' in body) t.actor = s('actor') || null;
            if ('diasEspera' in body) t.diasEspera = Number(body.diasEspera ?? 0);
            if ('esHito' in body) t.esHito = Boolean(body.esHito);
            if ('espera' in body) t.espera = s('espera') || null;
            if ('esperaHasta' in body) t.esperaHasta = s('esperaHasta') || null;
            if ('estado' in body) t.estado = body.estado as Tarea['estado'];
            if ('desbloqueada' in body) t.desbloqueada = Boolean(body.desbloqueada);
            if ('iniciadaEn' in body) t.iniciadaEn = body.iniciadaEn ? String(body.iniciadaEn) : null;
            if ('completadaEn' in body) t.completadaEn = body.completadaEn ? String(body.completadaEn) : null;
            if ('personaId' in body) { t.personaId = s('personaId') || null; t.persona = get().personas.find(pe => pe.id === t.personaId) ?? null; }
            touched = true;
          }
          if (kind === 'subtareas' && method === 'POST' && t.id === body.tareaId) { t.subtareas.push({ id: uid(), tareaId: t.id, titulo: s('titulo'), done: false }); touched = true; }
          if (kind === 'subtareas') for (const sub of t.subtareas) if (sub.id === id) { sub.done = Boolean(body.done); touched = true; }
        }
        if (touched) recalculate(p, i.id);
      }
      if (kind === 'conexiones') {
        if (method === 'PATCH') { const c = p.conexiones.find(c => c.id === id); if (c) c.holgura = Number(body.holgura ?? 0); }
        else if (method === 'DELETE') p.conexiones = p.conexiones.filter(c => c.id !== id);
        else if (body.fromIniciativaId !== body.toIniciativaId && !p.conexiones.some(c => c.fromIniciativaId === body.fromIniciativaId && c.toIniciativaId === body.toIniciativaId)) p.conexiones.push({ id: uid(), proyectoId: p.id, fromIniciativaId: s('fromIniciativaId'), toIniciativaId: s('toIniciativaId'), holgura: Number(body.holgura ?? 0) });
      }
    }
    try { localStorage.setItem(storageKey, JSON.stringify(projects)); } catch { set({ toast: 'Almacenamiento no disponible; cambios solo en esta sesión' }); }
    set({ ...selection(projects, state.proyectoActivo?.id), toast: 'Cambios guardados' }); return true;
  },
  createPlan: async (body) => {
    const state = get();
    if (state.mode === 'api') {
      try { const created = await request<Proyecto>('proyectos/plan', 'POST', body as unknown as Body); await get().init('api'); return created.id; }
      catch (err) { set({ toast: err instanceof Error ? err.message : 'Error al guardar' }); return null; }
    }
    const projects = structuredClone(state.proyectos);
    const pid = uid(); const fechaLimite = body.fechaLimite.includes('T') ? body.fechaLimite : `${body.fechaLimite}T00:00:00.000Z`;
    const objetivos = body.objetivos.length ? body.objetivos : [{ nombre: 'General', hitos: [] }];
    let count = 0;
    const nuevo: Proyecto = { id: pid, nombre: body.nombre, objetivo: body.objetivo ?? '', perfiles: (body.perfiles ?? []).map(pe => { const per = pe.personaId ? get().personas.find(x => x.id === pe.personaId) : undefined;
      return per ? { id: uid(), proyectoId: pid, personaId: per.id, nombre: per.nombre, cantidad: 1, horasSemana: per.disponibilidadSemanal, dedicacion: pe.dedicacion ?? 100 }
        : { id: uid(), proyectoId: pid, nombre: pe.nombre ?? '', cantidad: pe.cantidad ?? 1, horasSemana: pe.horasSemana ?? 40, dedicacion: pe.dedicacion ?? 100 }; }), fechaInicio: new Date().toISOString(), fechaLimite, progress: 0, timeStatus: 'green', conexiones: [], relaciones: [], registros: [], plantillas: [], lineasBase: [], pilares: [], metricas: (body.metricas ?? []).map(m => ({ id: uid(), proyectoId: pid, nombre: m.nombre, meta: m.meta, unidad: m.unidad ?? '', vinculo: m.vinculo ?? '', definicion: m.definicion ?? '', lineaBase: m.lineaBase ?? '', fechaLineaBase: m.fechaLineaBase ?? null, fechaMeta: m.fechaMeta ?? null })) };
    nuevo.pilares = objetivos.map((o, n) => ({ id: uid(), proyectoId: pid, nombre: o.nombre, color: pilarColor(n), fecha: fechaLimite, iniciativas: o.hitos.map(h => ({ id: uid(), pilarId: '', codigo: `INI-${101 + count++}`, nombre: h.nombre, estado: 'Backlog' as const, prioridad: 'Medium' as const, perfilId: nuevo.perfiles.find(pe => pe.nombre === h.perfil)?.id ?? null, externo: false, orden: 0, personaId: null, start: fechaLimite, end: fechaLimite, progress: 0, horasEstimadas: 0, tareas: [] })) }));
    nuevo.pilares.forEach(pl => pl.iniciativas.forEach(i => { i.pilarId = pl.id; }));
    projects.push(nuevo);
    try { localStorage.setItem(storageKey, JSON.stringify(projects)); } catch { set({ toast: 'Almacenamiento no disponible; cambios solo en esta sesión' }); }
    set({ proyectos: projects, toast: 'Cambios guardados' });
    return pid;
  }
}));
