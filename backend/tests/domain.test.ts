import { describe, expect, it } from 'vitest';
import { reachId, estadoFromProgress, iniciativaProgress, pilarColor, tareaProgress } from '../src/domain.js';
describe('domain (Arrange-Act-Assert)', () => {
  it('tarea: 1 of 2 subtareas = 50%', () => {
    const tarea = { done: false, subtareas: [{ done: true }, { done: false }] };
    const result = tareaProgress(tarea);
    expect(result).toBe(50);
  });
  it('iniciativa: 1 of 2 tareas = 50%', () => {
    const tareas = [{ done: true, subtareas: [] }, { done: false, subtareas: [] }];
    const result = iniciativaProgress(tareas);
    expect(result).toBe(50);
  });
  it('subtareas override own done; partial tareas are not completed', () => {
    const tareas = [{ done: true, subtareas: [{ done: false }] }];
    const result = iniciativaProgress(tareas);
    expect(result).toBe(0);
  });
  it('empty iniciativa and tarea', () => {
    const result = [iniciativaProgress([]), tareaProgress({ done: false, subtareas: [] })];
    expect(result).toEqual([0, 0]);
  });
  it('A→B→C reachable, C→A not', () => {
    const edges = [{ from: 'A', to: 'B' }, { from: 'B', to: 'C' }];
    expect([reachId('A', 'C', edges), reachId('C', 'A', edges)]).toEqual([true, false]);
  });
  it('cycle terminates', () => {
    const edges = [{ from: 'A', to: 'B' }, { from: 'B', to: 'A' }];
    expect(reachId('A', 'B', edges)).toBe(true);
  });
  it('empty graph', () => { const edges: { from: string; to: string }[] = []; expect(reachId('A', 'B', edges)).toBe(false); });
  it('fifth pilar pink, sixth blue', () => { const indexes = [4, 5]; const result = indexes.map(pilarColor); expect(result).toEqual(['#ec4899', '#2563eb']); });
  it('states', () => { const values = [0, 50, 100]; const result = values.map(estadoFromProgress); expect(result).toEqual(['Backlog', 'In_progress', 'Done']); });
});
