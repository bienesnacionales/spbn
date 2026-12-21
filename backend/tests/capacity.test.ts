import { describe, it, expect } from 'vitest';
import { hasCycle } from '../src/domain.js';

describe('Capacidad y Conexiones', () => {
  it('calcula carga de trabajo correctamente (horasEstimadas de no Done)', () => {
    const iniciativas = [
      { horasEstimadas: 20, estado: 'In_progress' },
      { horasEstimadas: 12, estado: 'Todo' },
      { horasEstimadas: 40, estado: 'Done' },
    ];
    const carga = iniciativas.filter(i => i.estado !== 'Done').reduce((s, i) => s + i.horasEstimadas, 0);
    const ratio = carga / 40;
    expect(carga).toBe(32);
    expect(ratio).toBe(0.8);
  });

  it('detecta ciclos en dependencias', () => {
    const edges = [{ from: 'A', to: 'B' }, { from: 'B', to: 'C' }];
    const newEdge = { from: 'C', to: 'A' };
    expect(hasCycle(edges, newEdge)).toBe(true);
  });

  it('permite conexiones sin ciclo', () => {
    const edges = [{ from: 'A', to: 'B' }, { from: 'B', to: 'C' }];
    const newEdge = { from: 'C', to: 'D' };
    expect(hasCycle(edges, newEdge)).toBe(false);
  });

  it('rechaza auto-dependencia', () => {
    const edges: { from: string; to: string }[] = [];
    const newEdge = { from: 'A', to: 'A' };
    expect(hasCycle(edges, newEdge)).toBe(true);
  });
});
