import { finLinea, type Plan } from './schedule';
import { Conexion, Estado, Filters, Iniciativa, Prioridad, Proyecto, iniciativas } from './types';
import { globalProgress, timeTrackerPercent } from './domain';

export const normalize = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase('es');
export function matchFilters(i: Iniciativa, filters: Filters): boolean {
  return (!filters.pilar || filters.pilar === i.pilarId)
    && (!filters.prioridad || filters.prioridad === i.prioridad)
    && (!filters.persona || filters.persona === i.personaId)
    && (!filters.search || normalize(`${i.codigo} ${i.nombre} ${i.persona?.nombre ?? ''}`).includes(normalize(filters.search.trim())));
}
export function filteredIniciativas(p: Proyecto, f: Filters): Iniciativa[] { return iniciativas(p).filter(i => matchFilters(i, f)); }

// Gantt geometry (pure): all dates as UTC ms at day granularity.
export const DAY_MS = 24 * 60 * 60 * 1000;
export const dayMs = (iso: string): number => new Date(iso).getTime();
export function rangeDays(start: Date, end: Date): number { return Math.max(1, Math.round((end.getTime() - start.getTime()) / DAY_MS) + 1); }
export const snapDay = (ms: number): number => { const d = new Date(ms); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); };
export const fmtDay = (iso: string, withYear = false): string => { const d = new Date(iso); const yr = withYear || d.getUTCFullYear() !== new Date().getUTCFullYear(); return d.toLocaleDateString('es', { timeZone: 'UTC', day: 'numeric', month: 'short', ...(yr ? { year: 'numeric' } : {}) }); };
export function barGeometry(startIso: string, endIso: string, t0: number, totalDays: number): { left: number; width: number } {
  const s = snapDay(dayMs(startIso)); const e = snapDay(dayMs(endIso));
  const left = (s - t0) / DAY_MS / totalDays * 100;
  return { left, width: Math.max(100 / totalDays, (e - s) / DAY_MS / totalDays * 100) };
}
export type DragMode = 'move' | 'resize-l' | 'resize-r';
export function dragDates(startIso: string, endIso: string, mode: DragMode, deltaDays: number): { start: string; end: string } {
  const s = snapDay(dayMs(startIso)); const e = snapDay(dayMs(endIso)); const d = deltaDays * DAY_MS;
  let ns = s; let ne = e;
  if (mode === 'move') { ns = s + d; ne = e + d; }
  else if (mode === 'resize-l') ns = Math.min(s + d, e);
  else ne = Math.max(e + d, s);
  return { start: new Date(ns).toISOString(), end: new Date(ne).toISOString() };
}
export const isWeekend = (ms: number): boolean => { const d = new Date(ms).getUTCDay(); return d === 0 || d === 6; };

export function chainIds(start: string, conexiones: Conexion[], dir: 'up' | 'down'): Set<string> {
  const out = new Set<string>(); const queue = [start]; const seen = new Set(queue);
  for (let n = 0; n < queue.length; n++) for (const c of conexiones) {
    const next = dir === 'down' ? (c.fromIniciativaId === queue[n] ? c.toIniciativaId : '') : (c.toIniciativaId === queue[n] ? c.fromIniciativaId : '');
    if (next && !seen.has(next)) { seen.add(next); out.add(next); queue.push(next); }
  }
  return out;
}

export function precedenceDepth(ids: string[], conexiones: Conexion[]): Map<string, number> {
  const inSet = new Set(ids); const depth = new Map<string, number>();
  const visit = (id: string, stack: Set<string>): number => {
    if (depth.has(id)) return depth.get(id)!;
    if (stack.has(id)) return 0;
    stack.add(id);
    let d = 0;
    for (const c of conexiones) if (c.toIniciativaId === id && inSet.has(c.fromIniciativaId)) d = Math.max(d, visit(c.fromIniciativaId, stack) + 1);
    stack.delete(id); depth.set(id, d); return d;
  };
  ids.forEach(id => visit(id, new Set()));
  return depth;
}

export type GroupBy = 'pilar' | 'persona' | 'estado' | 'orden';
export interface GanttGroup { key: string; nombre: string; color?: string; rows: Iniciativa[] }
export function ganttGroups(p: Proyecto, rows: Iniciativa[], by: GroupBy): GanttGroup[] {
  if (by === 'persona') {
    const map = new Map<string, Iniciativa[]>();
    rows.forEach(i => { const k = i.personaId ?? 'none'; const arr = map.get(k) ?? []; arr.push(i); map.set(k, arr); });
    return [...map.entries()].map(([k, rs]) => ({ key: k, nombre: rs[0].persona?.nombre ?? 'Sin asignar', rows: rs }));
  }
  if (by === 'estado') return kanbanColumns.map(c => ({ key: c, nombre: estadoLabels[c], rows: rows.filter(i => i.estado === c) })).filter(g => g.rows.length);
  if (by === 'orden') {
    const depth = precedenceDepth(rows.map(i => i.id), p.conexiones);
    return [{ key: '__orden', nombre: 'Orden de precedencia', rows: [...rows].sort((a, b) => (depth.get(a.id) ?? 0) - (depth.get(b.id) ?? 0) || dayMs(a.start) - dayMs(b.start) || a.codigo.localeCompare(b.codigo)) }];
  }
  const byId = new Map(rows.map(i => [i.id, i]));
  return p.pilares.filter(pl => pl.iniciativas.some(i => byId.has(i.id)))
    .map(pl => ({ key: pl.id, nombre: pl.nombre, color: pl.color, rows: pl.iniciativas.filter(i => byId.has(i.id)).map(i => byId.get(i.id)!) }));
}

export interface Milestone { nombre: string; fecha: string; color: string }
export function ganttMilestones(p: Proyecto, plan: Plan, by: GroupBy, groupKey?: string): Milestone[] {
  if (by === 'pilar') {
    const pl = p.pilares.find(x => x.id === groupKey);
    return pl ? [{ nombre: `Hito ${pl.nombre}`, fecha: finLinea(p, plan, pl.id), color: pl.color }] : [];
  }
  const out = p.pilares.map(pl => ({ nombre: `Hito ${pl.nombre}`, fecha: finLinea(p, plan, pl.id), color: pl.color }));
  if (p.fechaLimite) out.push({ nombre: 'Entrega final', fecha: p.fechaLimite, color: '#0f172a' });
  return out;
}

export function conflictIds(conexiones: Conexion[], rows: Iniciativa[]): Set<string> {
  const byId = new Map(rows.map(i => [i.id, i]));
  const out = new Set<string>();
  for (const c of conexiones) {
    const f = byId.get(c.fromIniciativaId); const t = byId.get(c.toIniciativaId);
    if (f && t && !f.externo && dayMs(t.start) < dayMs(f.end)) out.add(t.id);
  }
  return out;
}

export function depPath(x1: number, y1: number, x2: number, y2: number, rowH: number, stub = 12, r = 6): string {
  const sameRow = Math.abs(y2 - y1) < 1;
  let pts: [number, number][];
  if (!sameRow && x2 >= x1 + 2 * stub) pts = [[x1, y1], [x1 + stub, y1], [x1 + stub, y2], [x2, y2]];
  else if (sameRow && x2 >= x1 + 2 * stub) return `M ${x1} ${y1} L ${x2} ${y2}`;
  else {
    const s = y2 >= y1 ? 1 : -1;
    const lane = y1 + s * (rowH / 2);
    pts = [[x1, y1], [x1 + stub, y1], [x1 + stub, lane], [x2 - stub, lane], [x2 - stub, y2], [x2, y2]];
  }
  let d = `M ${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) {
    const [px, py] = pts[i];
    if (i === pts.length - 1) { d += ` L ${px} ${py}`; break; }
    const [ax, ay] = pts[i - 1]; const [bx, by] = pts[i + 1];
    const v1 = Math.hypot(px - ax, py - ay); const v2 = Math.hypot(bx - px, by - py);
    const rr = Math.min(r, v1 / 2, v2 / 2);
    const t1x = px - (px - ax) / v1 * rr; const t1y = py - (py - ay) / v1 * rr;
    const t2x = px + (bx - px) / v2 * rr; const t2y = py + (by - py) / v2 * rr;
    d += ` L ${t1x} ${t1y} Q ${px} ${py} ${t2x} ${t2y}`;
  }
  return d;
}

export interface DatePatch { start: string; end: string }
export interface UndoEntry { id: string; before: DatePatch; after: DatePatch }
export interface UndoStacks { undo: UndoEntry[]; redo: UndoEntry[] }
export const emptyUndo: UndoStacks = { undo: [], redo: [] };
export const pushChange = (s: UndoStacks, e: UndoEntry): UndoStacks => ({ undo: [...s.undo, e], redo: [] });
export const popUndo = (s: UndoStacks): UndoStacks =>
  s.undo.length ? { undo: s.undo.slice(0, -1), redo: [...s.redo, s.undo[s.undo.length - 1]] } : s;
export const popRedo = (s: UndoStacks): UndoStacks =>
  s.redo.length ? { undo: [...s.undo, s.redo[s.redo.length - 1]], redo: s.redo.slice(0, -1) } : s;
export const priorityColor = (p: string): string => p === 'High' ? '#ef4444' : p === 'Medium' ? '#f59e0b' : '#10b981';
export const initials = (name = ''): string => name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase() || '—';
const AVC = ['#2563eb', '#7c3aed', '#059669', '#d97706', '#dc2626', '#0891b2', '#db2777'];
export const avatarColor = (name = ''): string => { let h = 0; for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0; return AVC[h % AVC.length]; };
export const priorityLevel = (p: Prioridad): 1 | 2 | 3 => p === 'High' ? 3 : p === 'Medium' ? 2 : 1;
export function dueState(endIso: string, estado: Estado, now = Date.now()): 'overdue' | 'soon' | '' {
  if (estado === 'Done') return '';
  const diff = snapDay(dayMs(endIso)) - snapDay(now);
  return diff < 0 ? 'overdue' : diff <= 3 * DAY_MS ? 'soon' : '';
}

export const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
export const kanbanColumns: Estado[] = ['Backlog', 'Todo', 'In_progress', 'In_review', 'Done'];
export const estadoLabels: Record<Estado, string> = { Backlog: 'Backlog', Todo: 'Todo', In_progress: 'In progress', In_review: 'In review', Done: 'Done' };

export function boardMetrics(project: Proyecto, plan: Plan, now = Date.now()) {
  const all = iniciativas(project);
  const tareas = all.flatMap(i => i.tareas);
  const week = now + 7 * DAY_MS;
  return {
    complete: all.filter(i => i.estado === 'Done').length,
    openTasks: tareas.filter(t => !t.done).length,
    dueThisWeek: all.filter(i => i.estado !== 'Done' && new Date(plan.hitos[i.id]?.end ?? i.end).getTime() <= week).length,
    total: all.length,
    progress: globalProgress(project),
    inFlight: all.filter(i => i.estado === 'In_progress' || i.estado === 'In_review').length,
    overdue: all.filter(i => i.estado !== 'Done' && snapDay(dayMs(plan.hitos[i.id]?.end ?? i.end)) < snapDay(now)).length,
    daysLeft: Math.ceil((snapDay(dayMs(project.fechaLimite)) - snapDay(now)) / DAY_MS),
  };
}

export interface PilarMilestone { id: string; nombre: string; color: string; fecha: string; progress: number; total: number; done: boolean }
export function pilarMilestones(p: Proyecto, plan: Plan): PilarMilestone[] {
  return p.pilares.map(pl => ({
    id: pl.id, nombre: pl.nombre, color: pl.color, fecha: finLinea(p, plan, pl.id),
    progress: pl.iniciativas.length ? pl.iniciativas.reduce((s, i) => s + i.progress, 0) / pl.iniciativas.length : 0,
    total: pl.iniciativas.length,
    done: pl.iniciativas.length > 0 && pl.iniciativas.every(i => i.estado === 'Done'),
  })).sort((a, b) => dayMs(a.fecha) - dayMs(b.fecha));
}

export function projectHealth(p: Proyecto, now = new Date()): { label: 'En curso' | 'En riesgo' | 'Atrasado' | 'Completado'; tone: 'green' | 'yellow' | 'red' } {
  const progress = globalProgress(p);
  if (progress === 100) return { label: 'Completado', tone: 'green' };
  const timePercent = timeTrackerPercent(p.fechaInicio, p.fechaLimite, now);
  if (timePercent >= 100 || (timePercent > 90 && progress < timePercent - 20)) return { label: 'Atrasado', tone: 'red' };
  if (progress < timePercent - 15) return { label: 'En riesgo', tone: 'yellow' };
  return { label: 'En curso', tone: 'green' };
}

export function capacityRows(project: Proyecto) {
  const byPersona = new Map<string, { nombre: string; carga: number; disponibilidadSemanal: number }>();
  for (const i of iniciativas(project)) {
    if (i.estado === 'Done' || !i.persona) continue;
    const key = i.persona.id;
    const row = byPersona.get(key) ?? { nombre: i.persona.nombre, carga: 0, disponibilidadSemanal: i.persona.disponibilidadSemanal };
    row.carga += i.horasEstimadas;
    byPersona.set(key, row);
  }
  return [...byPersona.entries()].map(([personaId, r]) => {
    const ratio = r.carga / r.disponibilidadSemanal;
    return { personaId, nombre: r.nombre, disponibilidadSemanal: r.disponibilidadSemanal, carga: r.carga, estado: (ratio > 1 ? 'red' : ratio > 0.8 ? 'yellow' : 'green') as 'green' | 'yellow' | 'red' };
  });
}
