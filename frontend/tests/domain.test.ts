import { describe, expect, it } from 'vitest';
import { estadoFromProgress, iniciativaProgress, pilarColor, pilarVariable, recalculate, tareaProgress, timeTrackerPercent, timeTrackerStatus } from '../src/lib/domain';
import { Conexion, Iniciativa, Proyecto, Tarea } from '../src/lib/types';
const task = (done: boolean): Tarea => ({ id: 't1', iniciativaId: 'A', titulo: 'Test', done, horas: 0, subtareas: [] });
const edge = (from: string, to: string): Conexion => ({ id: `${from}${to}`, proyectoId: 'p1', fromIniciativaId: from, toIniciativaId: to });
const proj = (pilares: Proyecto['pilares'], conexiones: Conexion[] = []): Proyecto => ({ id: 'p1', nombre: 'Project', fechaInicio: '', fechaLimite: '', objetivo: '', perfiles: [], metricas: [], relaciones: [], pilares, conexiones });
describe('domain / Arrange Act Assert', () => {
  it('1 of 2 subtareas gives 50%', () => { const t = { ...task(false), subtareas: [{ id: 's1', tareaId: 't1', titulo: 'One', done: true }, { id: 's2', tareaId: 't1', titulo: 'Two', done: false }] }; const result = tareaProgress(t); expect(result).toBe(50); });
  it('1 of 2 tareas gives 50%', () => { const tasks = [task(true), task(false)]; const result = iniciativaProgress(tasks); expect(result).toBe(50); });
  it('empty initiative is zero', () => { const tasks: Tarea[] = []; const result = iniciativaProgress(tasks); expect(result).toBe(0); });
  it('own done cannot override unfinished subtasks', () => { const tasks = [{ ...task(true), subtareas: [{ id: 's1', tareaId: 't1', titulo: 'One', done: false }] }]; const result = iniciativaProgress(tasks); expect(result).toBe(0); });
  it('no connections is a safe no-op', () => { const p = proj([], [edge('A', 'B')]); const result = recalculate(p, 'missing'); expect(result).toEqual([]); });
  it('fifth pilar is pink / --pilar-5, sixth cycles', () => { const order = 4; const result = [pilarColor(order), pilarVariable(order), pilarColor(5)]; expect(result).toEqual(['#ec4899', 'var(--pilar-5)', '#2563eb']); });
  it('state derives from progress', () => { const values = [0, 50, 100]; const result = values.map(estadoFromProgress); expect(result).toEqual(['Backlog', 'In_progress', 'Done']); });
  it('time tracker percent is ~41% for Ene 1 → Dic 31 at Jun 1', () => { const result = timeTrackerPercent('2024-01-01', '2024-12-31', new Date('2024-06-01')); expect(result).toBeCloseTo(41.6, 0); });
  it('time tracker status: green/yellow/red', () => { const today = new Date('2024-06-01'); expect([timeTrackerStatus('2024-01-01', '2024-12-31', today), timeTrackerStatus('2024-01-01', '2024-07-15', today), timeTrackerStatus('2023-01-01', '2024-06-10', today)]).toEqual(['green', 'yellow', 'red']); });
  it('unknown initiative is a safe no-op', () => { const p = proj([]); const result = recalculate(p, 'missing'); expect(result).toEqual([]); });
  it('no cascade: completing A leaves successors untouched', () => {
    const row = (id: string): Iniciativa => ({ id, pilarId: 'pillar', codigo: id, nombre: id, estado: 'Backlog', prioridad: 'Medium', start: '2026-01-01', end: '2026-06-01', progress: 0, horasEstimadas: 0, tareas: [] });
    const a = { ...row('A'), tareas: [task(true)] }; const b = row('B'); const c = { ...row('C'), tareas: [{ ...task(false), subtareas: [{ id: 's1', tareaId: 't1', titulo: 'Subtask', done: false }] }] };
    const p = proj([{ id: 'pillar', proyectoId: 'p1', nombre: 'Pillar', color: pilarColor(0), fecha: '2026-06-01', iniciativas: [a, b, c] }], [edge('A', 'B'), edge('B', 'C'), edge('C', 'A')]);
    const changed = recalculate(p, 'A');
    expect(changed).toEqual([]); expect(a.progress === 100 && a.estado === 'Done').toBe(true); expect([b, c].every(i => i.progress === 0 && i.estado === 'Backlog')).toBe(true); expect(c.tareas[0].subtareas[0].done).toBe(false);
  });
});
