import { Asignacion, Estado, Iniciativa, Perfil, Persona, Prioridad, Proyecto, Tarea } from '@/lib/types';
import { pilarColor, timeTrackerPercent, timeTrackerStatus } from '@/lib/domain';
const names = ['Academia de liderazgo', 'Cultura de innovación', 'Automatización operativa', 'Experiencia del cliente', 'Plataforma de datos', 'Gobierno digital'];
const pilarNombres = ['Personas y cultura', 'Excelencia operativa', 'Tecnología y datos', 'Cliente y crecimiento'];
export const mockPersonas: Persona[] = [
  { id: 'persona0', nombre: 'Ana García', rol: 'Planificadora', unidad: 'División de Modernización', email: 'ana.garcia@mbienes.cl', disponibilidadSemanal: 40 },
  { id: 'persona1', nombre: 'Luis Torres', rol: 'Desarrollador', unidad: 'División Digital', email: 'luis.torres@mbienes.cl', disponibilidadSemanal: 40 },
  { id: 'persona2', nombre: 'María López', rol: 'Consultora', unidad: 'División Jurídica', email: null, disponibilidadSemanal: 30 },
  { id: 'persona3', nombre: 'Carlos Ramírez', rol: 'Analista de procesos', unidad: 'División de Modernización', email: null, disponibilidadSemanal: 44 },
  { id: 'persona4', nombre: 'Sofía Herrera', rol: 'Abogada', unidad: 'División Jurídica', email: null, disponibilidadSemanal: 44 },
  { id: 'persona5', nombre: 'Diego Fuentes', rol: 'Diseñador UX', unidad: 'División Digital', email: null, disponibilidadSemanal: 20 },
];
const estados: Estado[] = ['In_progress', 'Backlog', 'Todo', 'In_review', 'Done', 'Backlog'];
const prioridades: Prioridad[] = ['High', 'Medium', 'High', 'Low', 'Medium', 'Low'];
function proyecto(id: string, nombre: string, fechaInicio: string, fechaLimite: string): Proyecto {
  return { id, nombre, fechaInicio, fechaLimite, objetivo: '', perfiles: [], progress: 0, timePercent: timeTrackerPercent(fechaInicio, fechaLimite), timeStatus: timeTrackerStatus(fechaInicio, fechaLimite), pilares: [], conexiones: [], metricas: [], relaciones: [], registros: [], plantillas: [], lineasBase: [] };
}
const perfil = (id: string, proyectoId: string, nombre: string, cantidad = 1, horasSemana = 40, dedicacion = 100, personaId: string | null = null): Perfil => ({ id, proyectoId, nombre, cantidad, horasSemana, dedicacion, personaId });
const asig = (id: string, tareaId: string, perfilId: string, horas: number): Asignacion => ({ id, tareaId, perfilId, horas });
export function mockProjects(): Proyecto[] {
  const p = proyecto('proyectoDemo', 'Transformación estratégica', '2026-01-01T00:00:00Z', '2026-12-31T00:00:00Z');
  p.objetivo = 'Completar la transformación estratégica 2026 con los cuatro objetivos específicos cumplidos a tiempo.';
  const pf = [perfil('pf0', p.id, 'Ana García', 1, 40, 60, 'persona0'), perfil('pf1', p.id, 'Luis Torres', 1, 40, 50, 'persona1'), perfil('pf2', p.id, 'Carlos Ramírez', 1, 44, 40, 'persona3'), perfil('pf3', p.id, 'Sofía Herrera', 1, 44, 30, 'persona4'), perfil('pf4', p.id, 'Coordinador externo')];
  p.perfiles = pf;
  p.metricas = [
    { id: 'm0', proyectoId: p.id, nombre: 'Iniciativas completadas', meta: '6', unidad: 'iniciativas', vinculo: '', definicion: '', lineaBase: '', fechaLineaBase: null, fechaMeta: null },
    { id: 'm1', proyectoId: p.id, nombre: 'Horas ejecutadas', meta: '240', unidad: 'h', vinculo: '', definicion: '', lineaBase: '', fechaLineaBase: null, fechaMeta: null },
    { id: 'm2', proyectoId: p.id, nombre: 'Hitos a tiempo', meta: '4', unidad: 'hitos', vinculo: '', definicion: '', lineaBase: '', fechaLineaBase: null, fechaMeta: null },
  ];
  p.pilares = pilarNombres.map((nombre, orden) => ({ id: `p${orden}`, proyectoId: p.id, nombre, color: pilarColor(orden), fecha: `2026-${String(orden * 3 + 3).padStart(2, '0')}-15T00:00:00Z`, iniciativas: [] }));
  names.forEach((nombre, n) => {
    const persona = mockPersonas[n % 3]!;
    const done = estados[n] === 'Done';
    const i: Iniciativa = {
      id: `i${n}`, pilarId: `p${n % 4}`, codigo: `TRA-${101 + n}`, nombre,
      estado: estados[n]!, prioridad: prioridades[n]!, personaId: persona.id, persona,
      perfilId: pf[n % pf.length]!.id, externo: false, orden: n,
      espera: n === 2 ? 'Falta firma del convenio' : null, esperaHasta: n === 2 ? '2027-02-15T00:00:00Z' : null,
      start: `2026-0${(n % 6) + 1}-01T00:00:00Z`, end: `2026-0${(n % 6) + 3}-15T00:00:00Z`,
      progress: done ? 100 : n === 0 ? 50 : 0, horasEstimadas: 16 + n * 8, tareas: [],
    };
    const tpersona = mockPersonas[(n + 1) % 3]!;
    const ta: Tarea = { id: `t${n}a`, iniciativaId: i.id, titulo: 'Diseñar y validar la propuesta', done: n === 0 || done, horas: 8 + n * 2, personaId: tpersona.id, persona: tpersona, asignaciones: [asig(`a${n}a`, `t${n}a`, pf[(n + 1) % pf.length]!.id, 8 + n * 2)], subtareas: [{ id: `s${n}a`, tareaId: `t${n}a`, titulo: 'Recopilar necesidades', done: n === 0 || done }, { id: `s${n}b`, tareaId: `t${n}a`, titulo: 'Validar alcance con el equipo', done: n === 0 || done }] };
    const tb: Tarea = { id: `t${n}b`, iniciativaId: i.id, titulo: 'Implementar el plan de acción', done, horas: 16 + n * 4, personaId: null, asignaciones: [asig(`a${n}b`, `t${n}b`, pf[n % pf.length]!.id, 16 + n * 4)], subtareas: [] };
    i.tareas = [ta, tb];
    p.pilares[n % 4]!.iniciativas.push(i);
  });
  p.conexiones = [{ id: 'c0', proyectoId: p.id, fromIniciativaId: 'i0', toIniciativaId: 'i1', holgura: 0 }, { id: 'c1', proyectoId: p.id, fromIniciativaId: 'i1', toIniciativaId: 'i2', holgura: 0 }];
  p.relaciones = [{ id: 'r0', fromTareaId: 't0a', toTareaId: 't0b', holgura: 0 }];
  const expansion = proyecto('proyectoExpansion', 'Expansión de mercados', '2026-06-01T00:00:00Z', '2027-12-31T00:00:00Z');
  expansion.objetivo = 'Abrir dos nuevos mercados regionales antes de 2028.';
  expansion.perfiles = pf.map(pe => ({ ...pe, id: `exp${pe.id}`, proyectoId: expansion.id }));
  expansion.pilares = p.pilares.map(pilar => ({ ...pilar, id: `exp${pilar.id}`, proyectoId: expansion.id, iniciativas: [] }));
  return [p, expansion, sut()];
}
function sut(): Proyecto {
  const s = proyecto('proyectoSut', 'Implementación SUT', '2026-12-01T00:00:00Z', '2027-12-31T00:00:00Z');
  s.objetivo = 'Implementar el Sistema Unificado de Trámites con sus cuatro líneas de trabajo';
  const jp = perfil('spf0', s.id, 'Jefe de proyecto', 1, 40, 20);
  const an = perfil('spf1', s.id, 'Analista de procesos', 3, 40, 50);
  const dev = perfil('spf2', s.id, 'Desarrollador', 1, 40, 25);
  const com = perfil('spf3', s.id, 'Comunicaciones', 1, 40, 20);
  s.perfiles = [jp, an, dev, com];
  const lineas = ['Incorporación de trámites', 'Plan de adopción', 'Operación de la plataforma', 'Integración con plataformas del Estado'];
  s.pilares = lineas.map((nombre, n) => ({ id: `sp${n}`, proyectoId: s.id, nombre, color: pilarColor(n), fecha: s.fechaLimite, iniciativas: [] }));
  s.metricas = [
    { id: 'sm0', proyectoId: s.id, nombre: 'Trámites incorporados', meta: '12', unidad: 'trámites', vinculo: '', definicion: '', lineaBase: '', fechaLineaBase: null, fechaMeta: null },
    { id: 'sm1', proyectoId: s.id, nombre: 'Adopción de usuarios', meta: '80', unidad: '%', vinculo: '', definicion: '', lineaBase: '', fechaLineaBase: null, fechaMeta: null },
  ];
  s.plantillas = [{
    id: 'spt0', proyectoId: s.id, nombre: 'Incorporación de trámite',
    etapas: [
      { nombre: 'Levantamiento', asignaciones: [{ perfilId: an.id, horas: 24 }, { perfilId: jp.id, horas: 4 }] },
      { nombre: 'Diseño de flujos', asignaciones: [{ perfilId: an.id, horas: 16 }, { perfilId: dev.id, horas: 8 }], holgura: 1 },
      { nombre: 'Implementación en SUT', asignaciones: [{ perfilId: dev.id, horas: 24 }, { perfilId: an.id, horas: 8 }] },
      { nombre: 'Validación', asignaciones: [{ perfilId: an.id, horas: 8 }, { perfilId: jp.id, horas: 2 }] },
      { nombre: 'Puesta en producción', asignaciones: [{ perfilId: dev.id, horas: 4 }, { perfilId: jp.id, horas: 2 }] },
    ],
  }];
  const tramites = ['Permiso de circulación', 'Subsidio habitacional', 'Registro de marca', 'Licencia sanitaria'];
  const ext: Iniciativa = { id: 'si-ext', pilarId: 'sp2', codigo: 'SUT-100', nombre: 'Ambiente de producción habilitado', estado: 'Backlog', prioridad: 'High', externo: true, orden: 0, start: s.fechaInicio, end: s.fechaLimite, progress: 0, horasEstimadas: 0, tareas: [{ id: 'st-ext', iniciativaId: 'si-ext', titulo: 'Aprovisionamiento de ambiente', done: false, horas: 0, externa: true, actor: 'Infraestructura', diasEspera: 20, subtareas: [], asignaciones: [] }] };
  s.pilares[2]!.iniciativas.push(ext);
  tramites.forEach((tramite, n) => {
    const hito: Iniciativa = { id: `si${n}`, pilarId: 'sp0', codigo: `SUT-${101 + n}`, nombre: tramite, estado: 'Backlog', prioridad: 'Medium', orden: n + 1, start: s.fechaInicio, end: s.fechaLimite, progress: 0, horasEstimadas: 0, tareas: [] };
    let prev = '';
    s.plantillas![0]!.etapas.forEach((et, k) => {
      const t: Tarea = { id: `st${n}${k}`, iniciativaId: hito.id, titulo: et.nombre, done: false, horas: et.asignaciones.reduce((x, a) => x + a.horas, 0), esHito: k === 4, subtareas: [], asignaciones: et.asignaciones.map((a, m) => asig(`sa${n}${k}${m}`, `st${n}${k}`, a.perfilId, a.horas)) };
      if (prev) s.relaciones.push({ id: `sr${n}${k}`, fromTareaId: prev, toTareaId: t.id, holgura: et.holgura ?? 0 });
      prev = t.id; hito.tareas.push(t);
    });
    hito.horasEstimadas = hito.tareas.reduce((a, t) => a + t.horas, 0);
    s.pilares[0]!.iniciativas.push(hito);
    s.conexiones.push({ id: `sc${n}`, proyectoId: s.id, fromIniciativaId: 'si-ext', toIniciativaId: hito.id, holgura: 0 });
  });
  const otros: [string, number, number][] = [['Plan de comunicaciones', 1, 2], ['Manual de operación', 2, 3], ['Convenio de integración', 3, 1]];
  otros.forEach(([nombre, pilarIdx, orden], n) => {
    const hito: Iniciativa = { id: `so${n}`, pilarId: `sp${pilarIdx}`, codigo: `SUT-${105 + n}`, nombre, estado: 'Backlog', prioridad: 'Medium', orden, start: s.fechaInicio, end: s.fechaLimite, progress: 0, horasEstimadas: 24, tareas: [] };
    s.pilares[pilarIdx]!.iniciativas.push(hito);
  });
  s.conexiones.push({ id: 'sc4', proyectoId: s.id, fromIniciativaId: 'si0', toIniciativaId: 'so2', holgura: 0 });
  const lastWeek = new Date(); lastWeek.setUTCDate(lastWeek.getUTCDate() - 7); const wd = lastWeek.getUTCDay(); lastWeek.setUTCDate(lastWeek.getUTCDate() - ((wd + 6) % 7));
  const wk = `${lastWeek.toISOString().slice(0, 10)}T00:00:00Z`;
  s.registros = [
    { id: 'srg0', tareaId: 'st00', perfilId: an.id, semana: wk, horas: 12, motivo: null },
    { id: 'srg1', tareaId: 'st00', perfilId: jp.id, semana: wk, horas: 2, motivo: 'Reunión de alcance' },
    { id: 'srg2', tareaId: 'st01', perfilId: dev.id, semana: wk, horas: 4, motivo: null },
  ];
  return s;
}
