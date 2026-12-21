import { z } from 'zod';
export const id = z.string().regex(/^[a-zA-Z][a-zA-Z0-9_-]{0,99}$/);
export const text = z.string().trim().min(1).max(500);
export const date = z.coerce.date();
export const proyectoBody = z.object({ nombre: text, fechaInicio: date, fechaLimite: date, objetivo: z.string().max(2000).optional() }).strict();
export const pilarBody = z.object({ proyectoId: id, nombre: text, color: text.optional(), fecha: date.optional() }).strict();
export const iniciativaCampos = z.object({ pilarId: id, codigo: text.optional(), nombre: text, estado: z.enum(['Backlog', 'Todo', 'In_progress', 'In_review', 'Done']).default('Backlog'), prioridad: z.enum(['High', 'Medium', 'Low']).default('Medium'), personaId: id.optional(), perfilId: id.nullable().optional(), externo: z.boolean().optional(), orden: z.number().int().optional(), espera: text.nullable().optional(), esperaHasta: date.nullable().optional(), start: date, end: date, progress: z.number().min(0).max(100).default(0), horasEstimadas: z.number().int().min(0).default(0) }).strict();
export const iniciativaBody = iniciativaCampos.refine(d => d.start <= d.end, { message: 'start must be <= end' });
const tareaEstado = z.enum(['Pendiente','En_curso','Hecha']);
export const tareaBody = z.object({ iniciativaId: id, titulo: text, estado: tareaEstado.optional(), desbloqueada: z.boolean().optional(), horas: z.number().int().min(0).default(0), personaId: id.nullable().optional(), externa: z.boolean().optional(), actor: text.nullable().optional(), diasEspera: z.number().int().min(0).optional(), esHito: z.boolean().optional(), espera: text.nullable().optional(), esperaHasta: date.nullable().optional(), iniciadaEn: date.nullable().optional(), completadaEn: date.nullable().optional() }).strict();
export const subtareaBody = z.object({ tareaId: id, titulo: text }).strict();
export const taskUpdate = z.object({ estado: tareaEstado.optional(), desbloqueada: z.boolean().optional(), titulo: text.optional(), done: z.boolean().optional(), horas: z.number().int().min(0).optional(), personaId: id.nullable().optional(), externa: z.boolean().optional(), actor: text.nullable().optional(), diasEspera: z.number().int().min(0).optional(), esHito: z.boolean().optional(), espera: text.nullable().optional(), esperaHasta: date.nullable().optional(), iniciadaEn: date.nullable().optional(), completadaEn: date.nullable().optional() }).strict();
export const conexionBody = z.object({ proyectoId: id, fromIniciativaId: id, toIniciativaId: id, holgura: z.number().int().min(0).default(0) }).strict();
export const holguraBody = z.object({ holgura: z.number().int().min(0) }).strict();
export const personaBody = z.object({ nombre: text, rol: text, unidad: z.string().max(500).optional().nullable(), email: z.string().max(500).optional().nullable(), disponibilidadSemanal: z.number().int().min(1).max(168).default(44) }).strict();
const fechaOpt = z.union([z.string().datetime(), z.null()]).optional();
export const metricaCampos = { nombre: text, meta: text, unidad: z.string().max(50).optional(), vinculo: z.string().max(500).optional(), definicion: z.string().max(2000).optional(), lineaBase: z.string().max(200).optional(), fechaLineaBase: fechaOpt, fechaMeta: fechaOpt };
export const metricaBody = z.object({ proyectoId: id, ...metricaCampos }).strict();
export const relacionBody = z.object({ fromTareaId: id, toTareaId: id, holgura: z.number().int().min(0).default(0) }).strict();
export const perfilBody = z.object({ proyectoId: id, nombre: z.string().max(500).optional(), personaId: id.nullable().optional(), cantidad: z.number().int().min(1).default(1), horasSemana: z.number().int().min(1).max(168).default(40), dedicacion: z.number().int().min(0).max(100).default(100) }).strict();
export const asignacionBody = z.object({ tareaId: id, perfilId: id, horas: z.number().int().min(0).default(0) }).strict();
const etapa = z.object({ nombre: text, asignaciones: z.array(z.object({ perfilId: id, horas: z.number().int().min(0) }).strict()).default([]), holgura: z.number().int().min(0).optional() }).strict();
export const plantillaBody = z.object({ proyectoId: id, nombre: text, etapas: z.array(etapa).min(1) }).strict();
export const instanciarBody = z.object({ pilarId: id, tramites: z.array(text).min(1) }).strict();
export const planSemanaBody = z.object({ proyectoId: id, semana: date, filas: z.array(z.object({ tareaId: id, perfilId: id, horas: z.number() }).strict()).default([]) }).strict();
export const registroBody = z.object({ tareaId: id, perfilId: id, semana: date, horas: z.number().min(0).default(0), motivo: text.nullable().optional() }).strict();
export const lineaBaseBody = z.object({ proyectoId: id, nombre: text, snapshot: z.unknown() }).strict();
export const planBody = z.object({
  nombre: text,
  objetivo: z.string().max(2000).default(''),
  fechaLimite: date,
  perfiles: z.array(z.object({ nombre: z.string().max(500).optional(), personaId: id.optional(), cantidad: z.number().int().min(1).optional(), horasSemana: z.number().int().min(1).max(168).optional(), dedicacion: z.number().int().min(0).max(100).optional() }).strict()).default([]),
  objetivos: z.array(z.object({ nombre: text, hitos: z.array(z.object({ nombre: text, perfil: text.optional() }).strict()).default([]) }).strict()).default([]),
  metricas: z.array(z.object(metricaCampos).strict()).default([]),
}).strict();
