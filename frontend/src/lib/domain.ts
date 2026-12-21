import { Estado, Proyecto, Tarea, iniciativas } from './types';
export const palette = ['#2563eb', '#f59e0b', '#10b981', '#8b5cf6', '#ec4899'];
export const pilarColor = (orden: number): string => palette[((orden % 5) + 5) % 5];
export const pilarVariable = (orden: number): string => `var(--pilar-${((orden % 5) + 5) % 5 + 1})`;
export const tareaProgress = (t: Pick<Tarea, 'done' | 'estado' | 'subtareas'>): number => t.estado === 'Hecha' ? 100 : t.subtareas.length ? t.subtareas.filter(s => s.done).length / t.subtareas.length * 100 : t.done ? 100 : 0;
export const iniciativaProgress = (tasks: Tarea[]): number => tasks.length ? tasks.filter(t => tareaProgress(t) === 100).length / tasks.length * 100 : 0;
export const estadoFromProgress = (p: number): Estado => p === 100 ? 'Done' : p === 0 ? 'Backlog' : p < 50 ? 'Todo' : p < 80 ? 'In_progress' : 'In_review';
export const globalProgress = (p: Proyecto): number => { const rows = iniciativas(p); return rows.length ? rows.reduce((sum, i) => sum + i.progress, 0) / rows.length : 0; };
export function recalculate(project: Proyecto, initiativeId: string): string[] {
  const row = iniciativas(project).find(i => i.id === initiativeId);
  if (!row) return [];
  row.tareas.forEach(t => { t.done = tareaProgress(t) === 100; });
  row.progress = iniciativaProgress(row.tareas); row.estado = estadoFromProgress(row.progress);
  const horas = row.tareas.reduce((s, t) => s + (t.horas ?? 0), 0);
  if (horas > 0) row.horasEstimadas = horas;
  return [];
}
export function timeTrackerPercent(fechaInicio: string, fechaLimite: string, now = new Date()): number {
  const total = new Date(fechaLimite).getTime() - new Date(fechaInicio).getTime();
  const elapsed = now.getTime() - new Date(fechaInicio).getTime();
  return Math.max(0, Math.min(100, (elapsed / total) * 100));
}
export function timeTrackerStatus(fechaInicio: string, fechaLimite: string, now = new Date()): 'green' | 'yellow' | 'red' {
  const pct = timeTrackerPercent(fechaInicio, fechaLimite, now);
  return pct > 90 ? 'red' : pct > 70 ? 'yellow' : 'green';
}
