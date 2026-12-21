import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { usePlanner } from '../src/lib/store';
import { mockProjects, mockPersonas } from '../src/mocks';
import { iniciativas } from '../src/lib/types';

beforeEach(() => { usePlanner.setState(usePlanner.getInitialState(), true); });
afterEach(() => { vi.unstubAllGlobals(); });
const response = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
describe('API loading and error states', () => {
  it('loads an empty portfolio without error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response([])));
    await usePlanner.getState().init('api');
    expect(usePlanner.getState()).toMatchObject({ proyectos: [], loading: false, error: '' });
  });
  it('exposes loading, then error, and clears error on successful retry', async () => {
    let complete!: (value: Response) => void;
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(new Promise<Response>(resolve => { complete = resolve; })));
    const load = usePlanner.getState().init('api');
    expect(usePlanner.getState().loading).toBe(true);
    complete(response({}, 503)); await load;
    expect(usePlanner.getState().loading).toBe(false); expect(usePlanner.getState().error).toContain('No se pudieron cargar');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response(mockProjects())));
    await usePlanner.getState().init('api');
    expect(usePlanner.getState().error).toBe(''); expect(usePlanner.getState().proyectos).toHaveLength(3);
  });
  it('does not report successful save when the authoritative reload fails', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(response({})).mockResolvedValueOnce(response({}, 503));
    vi.stubGlobal('fetch', fetch);
    usePlanner.setState({ mode: 'api' });
    expect(await usePlanner.getState().mutate('POST', 'proyectos', { nombre: 'Test' })).toBe(false);
    expect(usePlanner.getState().toast).toContain('Cambio enviado, pero');
  });
  it('handles network errors without claiming success', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Sin conexión')));
    await usePlanner.getState().init('api');
    expect(usePlanner.getState()).toMatchObject({ error: 'Sin conexión', loading: false });
  });
});

describe('líneas de trabajo (pilares)', () => {
  beforeEach(async () => { await usePlanner.getState().init('mock', 'proyectoSut'); });
  const active = () => usePlanner.getState().proyectoActivo!;
  it('PATCH pilares actualiza nombre, color y fecha', async () => {
    const pl = active().pilares[0];
    expect(await usePlanner.getState().mutate('PATCH', `pilares/${pl.id}`, { nombre: 'Línea X', color: '#ec4899', fecha: '2027-06-30T00:00:00Z' })).toBe(true);
    const row = active().pilares[0];
    expect(row).toMatchObject({ nombre: 'Línea X', color: '#ec4899', fecha: '2027-06-30T00:00:00Z' });
  });
  it('DELETE pilares elimina la línea, sus hitos y las relaciones asociadas', async () => {
    const p0 = active();
    const pl = p0.pilares.find(x => x.iniciativas.length > 0)!;
    const tids = new Set(pl.iniciativas.flatMap(i => i.tareas.map(t => t.id)));
    const nCon = p0.conexiones.length; const nRel = p0.relaciones.length;
    expect(await usePlanner.getState().mutate('DELETE', `pilares/${pl.id}`)).toBe(true);
    const p1 = active();
    expect(p1.pilares.find(x => x.id === pl.id)).toBeUndefined();
    expect(p1.conexiones.every(c => !pl.iniciativas.some(i => i.id === c.fromIniciativaId || i.id === c.toIniciativaId))).toBe(true);
    expect(p1.relaciones.every(r => !tids.has(r.fromTareaId) && !tids.has(r.toTareaId))).toBe(true);
    expect(p1.conexiones.length).toBeLessThanOrEqual(nCon); expect(p1.relaciones.length).toBeLessThanOrEqual(nRel);
  });
});

describe('mock mutate', () => {
  beforeEach(async () => {
    if (typeof localStorage !== 'undefined') localStorage.removeItem('timetrack-projects-v1');
    await usePlanner.getState().init('mock', 'proyectoDemo');
  });
  const active = () => usePlanner.getState().proyectoActivo!;
  it('PATCH iniciativas with personaId refreshes the embedded persona', async () => {
    const target = mockPersonas[1];
    expect(await usePlanner.getState().mutate('PATCH', 'iniciativas/i0', { estado: 'Done', personaId: target.id })).toBe(true);
    const row = iniciativas(active()).find(i => i.id === 'i0')!;
    expect(row.estado).toBe('Done');
    expect(row.personaId).toBe(target.id);
    expect(row.persona?.nombre).toBe(target.nombre);
  });
  it('POST iniciativas honors estado, prioridad and personaId', async () => {
    const target = mockPersonas[2];
    expect(await usePlanner.getState().mutate('POST', 'iniciativas', { pilarId: 'p0', nombre: 'Nueva', estado: 'In_review', prioridad: 'High', personaId: target.id, start: '2026-01-01T00:00:00Z', end: '2026-02-01T00:00:00Z' })).toBe(true);
    const row = iniciativas(active()).find(i => i.nombre === 'Nueva')!;
    expect(row).toMatchObject({ estado: 'In_review', prioridad: 'High', personaId: target.id });
    expect(row.persona?.nombre).toBe(target.nombre);
  });
});

describe('Asignación de personas (mock)', () => {
  it('rechaza dedicación total >100% entre proyectos', async () => {
    usePlanner.setState({ proyectos: mockProjects(), personas: mockPersonas, proyectoActivo: mockProjects()[0]!, mode: 'mock' });
    const ok = await usePlanner.getState().mutate('POST', 'perfiles', { proyectoId: 'proyectoDemo', personaId: 'persona0', dedicacion: 50 });
    expect(ok).toBe(false); // persona0 ya asignada (pf0, 60%) → 60+50 > 100 → rechazado
    expect(usePlanner.getState().toast).toContain('100%');
    const ok2 = await usePlanner.getState().mutate('POST', 'perfiles', { proyectoId: 'proyectoDemo', personaId: 'persona2', dedicacion: 50 });
    expect(ok2).toBe(true);
    const pf = usePlanner.getState().proyectoActivo!.perfiles.find(x => x.personaId === 'persona2');
    expect(pf).toMatchObject({ nombre: 'María López', horasSemana: 30, cantidad: 1, dedicacion: 50 });
  });
});
