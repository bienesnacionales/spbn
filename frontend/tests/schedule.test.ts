import { describe, expect, it } from 'vitest';
import { cargaPerfil, cierreBloque, finLinea, rutaCritica, cumplimiento, disponibilidad, nivelar, planSemana, schedule, snapshot, varianza, hhDia } from '../src/lib/schedule';
import { Perfil, Proyecto, Tarea } from '../src/lib/types';
import { tareaProgress } from '../src/lib/domain';

const dev: Perfil = { id: 'fd', proyectoId: 'p', nombre: 'Dev', cantidad: 1, horasSemana: 40, dedicacion: 100 }; // 8h/día
const ana: Perfil = { id: 'fa', proyectoId: 'p', nombre: 'Analista', cantidad: 1, horasSemana: 40, dedicacion: 50 }; // 4h/día
const asig = (tareaId: string, perfilId: string, horas: number) => ({ id: `${tareaId}${perfilId}`, tareaId, perfilId, horas });
const ini = (id: string, tareas: Tarea[], horasEstimadas = 0, extra: Partial<Proyecto['pilares'][0]['iniciativas'][0]> = {}) => ({
  id, pilarId: 'pl', codigo: id.toUpperCase(), nombre: id, estado: 'Backlog' as const, prioridad: 'Medium' as const,
  espera: null as string | null, esperaHasta: null as string | null, externo: false, orden: 0,
  start: '2026-01-01T00:00:00Z', end: '2026-01-16T00:00:00Z', progress: 0, horasEstimadas, tareas, ...extra,
});
const tar = (id: string, horas: number, extra: Partial<Tarea> = {}): Tarea => ({ id, iniciativaId: 'b', titulo: id, done: false, horas, subtareas: [], asignaciones: [], ...extra });
const proj = (fechaLimite: string, inis: ReturnType<typeof ini>[], relaciones: Proyecto['relaciones'] = [], perfiles: Perfil[] = []): Proyecto => ({
  id: 'p', nombre: 'P', fechaInicio: '2026-01-01T00:00:00Z', fechaLimite, objetivo: '', perfiles,
  pilares: [{ id: 'pl', proyectoId: 'p', nombre: 'O', color: '#000', fecha: fechaLimite, iniciativas: inis }],
  conexiones: [], metricas: [], relaciones, registros: [], plantillas: [], lineasBase: [],
});

describe('schedule (planificación hacia atrás)', () => {
  it('encadena hitos A→B y calcula actividades con relaciones', () => {
    const p = proj('2026-01-16T00:00:00Z', [ini('a', [], 16), ini('b', [tar('t1', 16), tar('t2', 16)])], [{ id: 'r', fromTareaId: 't1', toTareaId: 't2' }]);
    p.conexiones = [{ id: 'c', proyectoId: 'p', fromIniciativaId: 'a', toIniciativaId: 'b' }];
    const r = schedule(p, [], new Date('2026-01-01T00:00:00Z'));
    expect(r.hitos.b).toMatchObject({ end: '2026-01-16T00:00:00.000Z', start: '2026-01-13T00:00:00.000Z' });
    expect(r.actividades.t2).toMatchObject({ start: '2026-01-15T00:00:00.000Z', end: '2026-01-16T00:00:00.000Z', dias: 2 });
    expect(r.actividades.t1).toMatchObject({ start: '2026-01-13T00:00:00.000Z', end: '2026-01-14T00:00:00.000Z', dias: 2 });
    expect(r.hitos.a).toMatchObject({ start: '2026-01-09T00:00:00.000Z', end: '2026-01-12T00:00:00.000Z', dias: 2 });
    expect(r.inicioRequerido).toBe('2026-01-09T00:00:00.000Z');
    expect(r.atrasado).toBe(false);
  });
  it('retrocede la fecha límite al día laborable anterior si cae en fin de semana', () => {
    const r = schedule(proj('2026-01-18T00:00:00Z', [ini('a', [], 8)]), []);
    expect(r.hitos.a).toMatchObject({ start: '2026-01-16T00:00:00.000Z', end: '2026-01-16T00:00:00.000Z', dias: 1 });
  });
  it('duración por asignaciones = máximo entre perfiles (paralelo)', () => {
    const t = tar('t', 0, { asignaciones: [asig('t', 'fd', 16), asig('t', 'fa', 16)] });
    const r = schedule(proj('2026-01-16T00:00:00Z', [ini('b', [t])], [], [dev, ana]));
    expect(r.actividades.t.dias).toBe(4); // analista 4h/día → 4 días; dev 8h/día → 2
  });
  it('marca sinCapacidad cuando un perfil tiene hhDia 0', () => {
    const cero = { ...ana, dedicacion: 0 };
    const t = tar('t', 0, { asignaciones: [asig('t', 'fa', 16)] });
    const r = schedule(proj('2026-01-16T00:00:00Z', [ini('b', [t])], [], [cero]));
    expect(r.actividades.t.dias).toBe(0);
    expect(r.alertas.some(a => a.includes('Sin capacidad'))).toBe(true);
  });
  it('actividad externa dura diasEspera y esHito dura 0', () => {
    const r = schedule(proj('2026-01-16T00:00:00Z', [ini('b', [tar('e', 0, { externa: true, diasEspera: 5 }), tar('h', 0, { esHito: true })])]));
    expect(r.actividades.e.dias).toBe(5);
    expect(r.actividades.h.dias).toBe(0);
  });
  it('holgura separa predecesor y sucesor', () => {
    const p = proj('2026-01-16T00:00:00Z', [ini('b', [tar('t1', 8), tar('t2', 8)])], [{ id: 'r', fromTareaId: 't1', toTareaId: 't2', holgura: 2 }]);
    const r = schedule(p);
    // t2 termina 16 ene; t1 debe terminar 3 días hábiles antes del inicio de t2 (vie 16 → inicio t2 vie 16; t1 end = mar 13)
    expect(r.actividades.t1.end).toBe('2026-01-13T00:00:00.000Z');
  });
  it('marca atrasado cuando el inicio requerido ya pasó', () => {
    const p = proj('2026-01-16T00:00:00Z', [ini('a', [], 80)]);
    expect(schedule(p, [], new Date('2026-02-01T00:00:00Z')).atrasado).toBe(true);
    expect(schedule(p, [], new Date('2026-01-01T00:00:00Z')).atrasado).toBe(false);
  });
  it('hito sin actividades usa horasEstimadas o 0 días', () => {
    const r = schedule(proj('2026-01-16T00:00:00Z', [ini('a', [], 0)]), []);
    expect(r.hitos.a).toMatchObject({ start: '2026-01-16T00:00:00.000Z', end: '2026-01-16T00:00:00.000Z', dias: 0 });
  });
});

describe('disponibilidad', () => {
  it('hecha, disponible y bloqueada por predecesores y espera', () => {
    const a = ini('a', [{ ...tar('ta', 8), done: true }]);
    const b = ini('b', [tar('tb1', 8), { ...tar('tb2', 8), espera: 'Falta firma del convenio' }]);
    const p = proj('2026-01-16T00:00:00Z', [a, b], [{ id: 'r', fromTareaId: 'tb1', toTareaId: 'tb2' }]);
    p.conexiones = [{ id: 'c', proyectoId: 'p', fromIniciativaId: 'a', toIniciativaId: 'b' }];
    a.progress = 50;
    const d = disponibilidad(p);
    expect(d.ta.estado).toBe('hecha');
    expect(d.tb2.estado).toBe('bloqueada');
    expect(d.tb2.motivos.join(' ')).toContain('Falta firma del convenio');
    expect(d.tb1.estado).toBe('bloqueada'); // hito a al 50%
  });
  it('actividad externa informa motivo sin bloquear', () => {
    const p = proj('2026-01-16T00:00:00Z', [ini('b', [tar('e', 0, { externa: true, actor: 'Infraestructura', diasEspera: 5 })])]);
    const d = disponibilidad(p);
    expect(d.e.estado).toBe('disponible');
    expect(d.e.motivos[0]).toBe('Externa: Infraestructura');
  });
});

describe('nivelar', () => {
  it('escalera: dos etapas, 3 trámites comparten un perfil', () => {
    // cada trámite: e1 (8h dev) → e2 (8h dev); capacidad dev = 8h/día
    const mk = (n: number) => ini(`tr${n}`, [
      tar(`t${n}a`, 0, { asignaciones: [asig(`t${n}a`, 'fd', 8)] }),
      tar(`t${n}b`, 0, { asignaciones: [asig(`t${n}b`, 'fd', 8)] }),
    ], 0, { orden: n });
    const p = proj('2026-12-31T00:00:00Z', [mk(0), mk(1), mk(2)], [
      { id: 'r0', fromTareaId: 't0a', toTareaId: 't0b' }, { id: 'r1', fromTareaId: 't1a', toTareaId: 't1b' }, { id: 'r2', fromTareaId: 't2a', toTareaId: 't2b' },
    ], [dev]);
    const r = nivelar(p, new Date('2026-01-05T00:00:00Z')); // lunes
    // día 1 (lun 5): t0a. día 2: t0b (orden 0 gana sobre t1a). día 3: t1a. día 4: t1b. día 5: t2a.
    expect(r.actividades.t0a.start).toBe('2026-01-05T00:00:00.000Z');
    expect(r.actividades.t0a.end).toBe('2026-01-05T00:00:00.000Z');
    expect(r.actividades.t1a.start).toBe('2026-01-07T00:00:00.000Z'); // empieza después de que t0a terminó
    expect(r.actividades.t2a.start).toBe('2026-01-09T00:00:00.000Z');
    expect(r.dias.length).toBeGreaterThan(0);
    expect(r.semanas.length).toBeGreaterThan(0);
  });
  it('actividad externa avanza sin consumir capacidad', () => {
    const p = proj('2026-01-30T00:00:00Z', [ini('b', [tar('e', 0, { externa: true, diasEspera: 3 })])], [], [dev]);
    const r = nivelar(p, new Date('2026-01-05T00:00:00Z'));
    expect(r.actividades.e).toMatchObject({ start: '2026-01-05T00:00:00.000Z', end: '2026-01-07T00:00:00.000Z' });
    expect(r.dias).toHaveLength(0); // no consume perfil
  });
  it('respeta holgura y esperaHasta', () => {
    const p = proj('2026-01-30T00:00:00Z', [ini('b', [tar('t1', 0, { asignaciones: [asig('t1', 'fd', 8)] }), tar('t2', 0, { asignaciones: [asig('t2', 'fd', 8)] })])], [{ id: 'r', fromTareaId: 't1', toTareaId: 't2', holgura: 2 }], [dev]);
    const r = nivelar(p, new Date('2026-01-05T00:00:00Z'));
    expect(r.actividades.t1.end).toBe('2026-01-05T00:00:00.000Z');
    expect(r.actividades.t2.start).toBe('2026-01-08T00:00:00.000Z'); // 1+2 días hábiles después
  });
  it('proyecta atraso contra la fecha final', () => {
    const p = proj('2026-01-06T00:00:00Z', [ini('b', [tar('t', 0, { asignaciones: [asig('t', 'fd', 16)] })])], [], [dev]);
    const r = nivelar(p, new Date('2026-01-05T00:00:00Z'));
    expect(r.fin).toBe('2026-01-06T00:00:00.000Z');
    expect(r.diasAtraso).toBe(0);
    const r2 = nivelar(proj('2026-01-05T00:00:00Z', [ini('b', [tar('t', 0, { asignaciones: [asig('t', 'fd', 16)] })])], [], [dev]), new Date('2026-01-05T00:00:00Z'));
    expect(r2.diasAtraso).toBe(1);
  });
  it('horas ejecutadas reducen el trabajo restante', () => {
    const p = proj('2026-01-30T00:00:00Z', [ini('b', [tar('t', 0, { asignaciones: [asig('t', 'fd', 16)] })])], [], [dev]);
    p.registros = [{ id: 'rg', tareaId: 't', perfilId: 'fd', semana: '2026-01-05T00:00:00Z', horas: 8, motivo: null }];
    const r = nivelar(p, new Date('2026-01-05T00:00:00Z'));
    expect(r.actividades.t.end).toBe('2026-01-05T00:00:00.000Z'); // quedan 8h → 1 día
  });
});

describe('condición habilitante externa', () => {
  it('un hito externo solo bloquea la actividad de cierre del sucesor', () => {
    const e = ini('e', [tar('te', 0, { externa: true, diasEspera: 10 })], 0, { externo: true });
    const b = ini('b', [tar('t1', 0, { asignaciones: [asig('t1', 'fd', 8)] }), tar('t2', 0, { asignaciones: [asig('t2', 'fd', 8)] })]);
    const p = proj('2027-01-01T00:00:00Z', [e, b], [{ id: 'r', fromTareaId: 't1', toTareaId: 't2' }], [dev]);
    p.conexiones = [{ id: 'c', proyectoId: 'p', fromIniciativaId: 'e', toIniciativaId: 'b' }];
    const n = nivelar(p, new Date('2026-12-07T00:00:00Z')); // lun 7 dic
    expect(n.actividades.t1).toMatchObject({ start: '2026-12-07T00:00:00.000Z', end: '2026-12-07T00:00:00.000Z' });
    expect(n.actividades.te.end).toBe('2026-12-18T00:00:00.000Z'); // 10 días hábiles desde el 7
    expect(n.actividades.t2.start).toBe('2026-12-21T00:00:00.000Z'); // cierre espera al hito externo
    const r = schedule(p, [], new Date('2026-12-07T00:00:00Z'));
    expect(r.hitos.e.end).toBe('2026-12-31T00:00:00.000Z'); // e termina el día hábil antes del inicio del cierre (t2 = 1 ene)
    const d = disponibilidad(p);
    expect(d.t1.estado).toBe('disponible');
    expect(d.t2.estado).toBe('bloqueada');
    expect(d.t2.motivos).toContain('Espera al hito: e');
  });
});

describe('cumplimiento, cierre y línea base', () => {
  it('cumplimiento compara planeado vs ejecutado por semana', () => {
    const p = proj('2026-01-30T00:00:00Z', [ini('b', [tar('t', 0, { asignaciones: [asig('t', 'fd', 16)] })])], [], [dev]);
    p.registros = [{ id: 'rg', tareaId: 't', perfilId: 'fd', semana: '2026-01-26T00:00:00Z', horas: 8, motivo: null }];
    const rows = cumplimiento(p, new Date('2026-01-26T00:00:00Z'), new Date('2026-01-26T00:00:00Z')); // nivelar desde lun 26: 16h → lun+mar
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ tareaId: 't', perfilId: 'fd', ejecutadas: 8, planeadas: 8 }); // nivelar planifica el remanente (16−8)
    expect(rows[0].pct).toBe(100);
    expect(rows[0].requiereMotivo).toBe(true); // termina esa semana y no está hecha
  });
  it('cierreBloque exige exactamente una actividad de cierre', () => {
    const bueno = ini('b', [tar('t1', 8), tar('t2', 8)]);
    const malo = ini('m', [tar('t3', 8), tar('t4', 8)]);
    const rel = [{ fromTareaId: 't1', toTareaId: 't2' }];
    expect(cierreBloque(bueno, rel)).toBeNull();
    expect(cierreBloque(malo, rel)).toBe('El bloque debe terminar en una actividad de cierre');
  });
  it('snapshot captura el plan y varianza compara con nivelar', () => {
    const p = proj('2027-12-31T00:00:00Z', [ini('b', [tar('t', 0, { asignaciones: [asig('t', 'fd', 8)] })])], [], [dev]);
    const snap0 = snapshot(p);
    expect(snap0.actividades.t.end).toBe('2027-12-31T00:00:00.000Z');
    p.lineasBase = [{ id: 'lb', proyectoId: 'p', nombre: 'v1', aprobadaEn: '2026-01-01T00:00:00Z', snapshot: snap0 }];
    const v = varianza(p, new Date('2026-01-05T00:00:00Z'));
    expect(v.b).toBeLessThan(0); // nivelado desde hoy termina mucho antes que la línea base
  });
  it('hhDia calcula horas por día del perfil', () => {
    expect(hhDia(dev)).toBe(8);
    expect(hhDia(ana)).toBe(4);
  });
});

describe('cargaPerfil', () => {
  it('suma horas asignadas, cuenta actividades y calcula % sobre capacidad a fecha límite', () => {
    const p = proj('2026-01-09T00:00:00Z', [ini('b', [tar('t1', 0, { asignaciones: [asig('t1', 'fd', 16)] }), tar('t2', 0, { asignaciones: [asig('t2', 'fd', 8), asig('t2', 'fa', 4)] })])], [], [dev, ana]);
    const r = cargaPerfil(p, dev, new Date('2026-01-05T00:00:00Z')); // 5 días hábiles → cap 40
    expect(r).toMatchObject({ horas: 24, cap: 40, pct: 60, actividades: 2 });
    const sin = cargaPerfil(p, { ...dev, id: 'fx', cantidad: 0 }, new Date('2026-01-05T00:00:00Z'));
    expect(sin.pct).toBe(0); expect(sin.cap).toBe(0);
  });
});

describe('schedule con capacidad de perfil (ledger)', () => {
  it('dos actividades del mismo perfil se serializan (16h+16h a 8h/día → 4 días)', () => {
    const p = proj('2026-01-16T00:00:00Z', [ini('b', [tar('t1', 0, { asignaciones: [asig('t1', 'fd', 16)] }), tar('t2', 0, { asignaciones: [asig('t2', 'fd', 16)] })])], [], [dev]);
    const r = schedule(p, [], new Date('2026-01-01T00:00:00Z'));
    expect(r.actividades.t1).toMatchObject({ end: '2026-01-16T00:00:00.000Z', dias: 2 });
    expect(r.actividades.t2).toMatchObject({ end: '2026-01-14T00:00:00.000Z', dias: 2 });
    expect(r.hitos.b).toMatchObject({ start: '2026-01-13T00:00:00.000Z', dias: 4 });
  });
  it('perfiles distintos trabajan en paralelo', () => {
    const p = proj('2026-01-16T00:00:00Z', [ini('b', [tar('t1', 0, { asignaciones: [asig('t1', 'fd', 16)] }), tar('t2', 0, { asignaciones: [asig('t2', 'fa', 8)] })])], [], [dev, ana]);
    const r = schedule(p, [], new Date('2026-01-01T00:00:00Z'));
    expect(r.actividades.t1.end).toBe('2026-01-16T00:00:00.000Z');
    expect(r.actividades.t2.end).toBe('2026-01-16T00:00:00.000Z');
  });
  it('finLinea devuelve el máximo fin de hitos de la línea', () => {
    const p = proj('2026-01-30T00:00:00Z', [ini('a', [tar('t1', 8)]), ini('b', [tar('t2', 8)])]);
    p.conexiones = [{ id: 'c', proyectoId: 'p', fromIniciativaId: 'a', toIniciativaId: 'b', holgura: 0 }];
    const r = schedule(p);
    expect(finLinea(p, r, 'pl')).toBe(r.hitos.b.end);
    expect(finLinea(p, r, 'inexistente')).toBe(p.fechaLimite);
  });
  it('rutaCritica marca la cadena sin holgura desde inicioRequerido', () => {
    const p = proj('2026-01-30T00:00:00Z', [ini('a', [tar('t1', 8)]), ini('b', [tar('t2', 8)]), ini('c', [tar('t3', 40)])]);
    p.conexiones = [
      { id: 'c1', proyectoId: 'p', fromIniciativaId: 'a', toIniciativaId: 'b', holgura: 0 },
      { id: 'c2', proyectoId: 'p', fromIniciativaId: 'a', toIniciativaId: 'c', holgura: 5 },
    ];
    const r = schedule(p);
    const crit = rutaCritica(p, r);
    expect(crit.has('a')).toBe(true);
    expect(crit.has('b')).toBe(false); // b flota hasta fechaLimite, no condicionado por a
    expect(crit.has('c')).toBe(true);  // holgura 5 → start = fin de a + 6 días hábiles
  });
});

describe('asignacionesEfectivas: responsables como horas de perfil', () => {
  const per1: Perfil = { id: 'pp1', proyectoId: 'p', nombre: 'Ana', cantidad: 1, horasSemana: 40, dedicacion: 100, personaId: 'per1' };
  const now = new Date('2026-01-01T00:00:00Z');
  it('actividad sin asignaciones cuenta horas al perfil del responsable', () => {
    const p = proj('2026-01-30T00:00:00Z', [ini('b', [tar('t1', 6, { personaId: 'per1' })])], [], [per1]);
    expect(cargaPerfil(p, per1, now).horas).toBe(6);
  });
  it('asignación 0 h se ignora y cae al personaId', () => {
    const p = proj('2026-01-30T00:00:00Z', [ini('b', [tar('t1', 5, { personaId: 'per1', asignaciones: [asig('t1', 'fd', 0)] })])], [], [per1, dev]);
    expect(cargaPerfil(p, per1, now).horas).toBe(5);
    expect(cargaPerfil(p, dev, now).horas).toBe(0);
  });
  it('sin personaId en la actividad usa el responsable del hito', () => {
    const p = proj('2026-01-30T00:00:00Z', [ini('b', [tar('t1', 4)], 0, { personaId: 'per1' })], [], [per1]);
    expect(cargaPerfil(p, per1, now).horas).toBe(4);
  });
  it('asignaciones explícitas con horas ganan sobre personaId', () => {
    const p = proj('2026-01-30T00:00:00Z', [ini('b', [tar('t1', 9, { personaId: 'per1', asignaciones: [asig('t1', 'fd', 8)] })])], [], [per1, dev]);
    expect(cargaPerfil(p, dev, now).horas).toBe(8);
    expect(cargaPerfil(p, per1, now).horas).toBe(0);
  });
  it('hito sin actividades con horasEstimadas y responsable cuenta al perfil', () => {
    const p = proj('2026-01-30T00:00:00Z', [ini('b', [], 8, { personaId: 'per1' })], [], [per1]);
    expect(cargaPerfil(p, per1, now).horas).toBe(8);
  });
});

describe('estados manuales', () => {
  it('estado Hecha fuerza progreso 100', () => {
    expect(tareaProgress(tar('t', 8, { estado: 'Hecha' }))).toBe(100);
    const d = disponibilidad(proj('2026-12-31T00:00:00Z', [ini('b', [tar('t', 8, { estado: 'Hecha' })])]));
    expect(d.t.estado).toBe('hecha');
  });
  it('desbloqueada queda disponible a pesar de predecesor pendiente', () => {
    const p = proj('2026-12-31T00:00:00Z', [ini('b', [tar('t1', 8), tar('t2', 8, { desbloqueada: true })])], [{ id: 'r', fromTareaId: 't1', toTareaId: 't2' }]);
    const d = disponibilidad(p);
    expect(d.t2.estado).toBe('disponible');
    expect(d.t2.motivos[0]).toContain('Desbloqueada manualmente');
  });
  it('la espera sigue bloqueando aunque esté desbloqueada', () => {
    const p = proj('2026-12-31T00:00:00Z', [ini('b', [tar('t1', 8), tar('t2', 8, { desbloqueada: true, espera: 'proveedor' })])], [{ id: 'r', fromTareaId: 't1', toTareaId: 't2' }]);
    expect(disponibilidad(p).t2.estado).toBe('bloqueada');
  });
  it('en_curso se reporta como en_curso', () => {
    const d = disponibilidad(proj('2026-12-31T00:00:00Z', [ini('b', [tar('t', 8, { estado: 'En_curso' })])]));
    expect(d.t.estado).toBe('en_curso');
  });
  it('nivelar: desbloqueada puede partir hoy ignorando el predecesor', () => {
    const p = proj('2027-06-30T00:00:00Z', [ini('b', [tar('t1', 0, { asignaciones: [asig('t1', 'fd', 40)] }), tar('t2', 0, { desbloqueada: true, asignaciones: [asig('t2', 'fa', 8)] })])], [{ id: 'r', fromTareaId: 't1', toTareaId: 't2' }], [dev, ana]);
    const n = nivelar(p, new Date('2026-12-07T00:00:00Z'));
    expect(n.actividades.t2.start).toBe('2026-12-07T00:00:00.000Z');
  });
});

describe('plan semanal congelado e historial', () => {
  const semanaPasada = new Date('2026-11-02T00:00:00Z'); // lunes
  it('usa el PlanSemana guardado para una semana pasada', () => {
    const p = proj('2027-06-30T00:00:00Z', [ini('b', [tar('t', 0, { asignaciones: [asig('t', 'fd', 16)] })])], [], [dev]);
    p.planesSemana = [{ id: 'ps', proyectoId: 'p', semana: '2026-11-02T00:00:00Z', filas: [{ tareaId: 't', perfilId: 'fd', horas: 12 }], creadoEn: 'x' }];
    const rows = cumplimiento(p, semanaPasada, new Date('2026-12-07T00:00:00Z'));
    expect(rows.find(r => r.tareaId === 't')?.planeadas).toBe(12);
  });
  it('semana pasada sin plan guardado muestra 0 pero incluye completadas', () => {
    const p = proj('2027-06-30T00:00:00Z', [ini('b', [tar('t', 8, { estado: 'Hecha', completadaEn: '2026-11-04T10:00:00Z', asignaciones: [asig('t', 'fd', 8)] })])], [], [dev]);
    const rows = cumplimiento(p, semanaPasada, new Date('2026-12-07T00:00:00Z'));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ tareaId: 't', planeadas: 0, completadaEn: '2026-11-04T10:00:00Z' });
  });
  it('planSemana suma toda la semana por tarea/persona', () => {
    const p = proj('2027-06-30T00:00:00Z', [ini('b', [tar('t', 0, { asignaciones: [asig('t', 'fd', 16)] })])], [], [dev]);
    const filas = planSemana(p, new Date('2026-12-07T00:00:00Z'));
    expect(filas).toEqual([{ tareaId: 't', perfilId: 'fd', horas: 16 }]);
  });
});
