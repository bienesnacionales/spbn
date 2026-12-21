import { describe, expect, it } from 'vitest';
import { mockProjects } from '../src/mocks';
import { avatarColor, boardMetrics, capacityRows, dueState, estadoLabels, kanbanColumns, pilarMilestones, priorityLevel, projectHealth } from '../src/lib/presentation';
import { iniciativas } from '../src/lib/types';
import { schedule } from '../src/lib/schedule';

describe('kanban presentation', () => {
  it('exposes the five fixed columns with labels', () => {
    expect(kanbanColumns).toEqual(['Backlog', 'Todo', 'In_progress', 'In_review', 'Done']);
    expect(estadoLabels.In_progress).toBe('In progress');
    expect(estadoLabels.In_review).toBe('In review');
  });
});

describe('board metrics', () => {
  it('counts complete initiatives, open tasks and due-this-week', () => {
    const project = mockProjects()[0];
    const metrics = boardMetrics(project, schedule(project));
    expect(metrics.total).toBe(6);
    expect(metrics.complete).toBe(iniciativas(project).filter(i => i.estado === 'Done').length);
    expect(metrics.openTasks).toBeGreaterThanOrEqual(0);
    expect(metrics.dueThisWeek).toBeGreaterThanOrEqual(0);
  });
});

describe('capacity rows', () => {
  it('sums horasEstimadas of non-Done iniciativas per persona', () => {
    const project = mockProjects()[0];
    const rows = capacityRows(project);
    expect(rows).toHaveLength(3);
    const ana = rows.find(r => r.nombre === 'Ana García')!;
    const expected = iniciativas(project).filter(i => i.estado !== 'Done' && i.persona?.id === ana.personaId).reduce((s, i) => s + i.horasEstimadas, 0);
    expect(ana.carga).toBe(expected);
    expect(['green', 'yellow', 'red']).toContain(ana.estado);
  });
});

describe('kanban helpers', () => {
  it('avatarColor is deterministic and ignores missing names', () => {
    expect(avatarColor('Ana García')).toBe(avatarColor('Ana García'));
    expect(avatarColor()).toMatch(/^#/);
    expect(avatarColor('Ana García')).not.toBe(avatarColor('Luis Torres'));
  });
  it('priorityLevel maps High/Medium/Low to 3/2/1', () => {
    expect(priorityLevel('High')).toBe(3);
    expect(priorityLevel('Medium')).toBe(2);
    expect(priorityLevel('Low')).toBe(1);
  });
  it('dueState flags overdue, soon and done', () => {
    const now = Date.UTC(2026, 5, 10);
    expect(dueState('2026-06-09T00:00:00Z', 'Todo', now)).toBe('overdue');
    expect(dueState('2026-06-12T00:00:00Z', 'Todo', now)).toBe('soon');
    expect(dueState('2026-07-01T00:00:00Z', 'Todo', now)).toBe('');
    expect(dueState('2026-06-09T00:00:00Z', 'Done', now)).toBe('');
  });
});

describe('board extensions', () => {
  const now = Date.UTC(2026, 5, 10);
  it('boardMetrics adds progress, inFlight, overdue and daysLeft', () => {
    const project = mockProjects()[0];
    const m = boardMetrics(project, schedule(project), now);
    expect(m.progress).toBeCloseTo(iniciativas(project).reduce((s, i) => s + i.progress, 0) / 6);
    expect(m.inFlight).toBe(iniciativas(project).filter(i => i.estado === 'In_progress' || i.estado === 'In_review').length);
    expect(m.overdue).toBe(0); // fechas calculadas (backward desde fechaLimite) quedan en el futuro
    expect(m.daysLeft).toBe(Math.ceil((Date.UTC(2026, 11, 31) - Date.UTC(2026, 5, 10)) / 86400000));
  });
  it('pilarMilestones sorts by fecha and aggregates progress', () => {
    const miles = pilarMilestones(mockProjects()[0], schedule(mockProjects()[0]));
    expect(miles.map(m => m.id)).toEqual(['p0', 'p1', 'p2', 'p3']);
    expect(miles[0].total).toBe(2);
    expect(miles[0].progress).toBeCloseTo(75);
    expect(miles[0].done).toBe(false);
  });
  it('projectHealth labels by progress vs time', () => {
    const p = mockProjects()[0];
    expect(projectHealth(p, new Date(Date.UTC(2026, 0, 10))).label).toBe('En curso');
    expect(projectHealth(p, new Date(Date.UTC(2027, 0, 10)))).toMatchObject({ label: 'Atrasado', tone: 'red' });
    const done = { ...p, pilares: p.pilares.map(pl => ({ ...pl, iniciativas: pl.iniciativas.map(i => ({ ...i, estado: 'Done' as const, progress: 100 })) })) };
    expect(projectHealth(done).label).toBe('Completado');
  });
});
