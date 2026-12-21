export type Estado = 'Backlog' | 'Todo' | 'In_progress' | 'In_review' | 'Done';
export type Prioridad = 'High' | 'Medium' | 'Low';
export type TimeStatus = 'green' | 'yellow' | 'red';
export interface Subtarea { id: string; tareaId: string; titulo: string; done: boolean }
export interface Perfil { id: string; proyectoId: string; nombre: string; cantidad: number; horasSemana: number; dedicacion: number; personaId?: string | null; persona?: Persona | null }
export interface Asignacion { id: string; tareaId: string; perfilId: string; horas: number }
export interface Etapa { nombre: string; asignaciones: { perfilId: string; horas: number }[]; holgura?: number }
export interface Plantilla { id: string; proyectoId: string; nombre: string; etapas: Etapa[] }
export interface Registro { id: string; tareaId: string; perfilId: string; semana: string; horas: number; motivo?: string | null }
export interface Snapshot { hitos: Record<string, { start: string; end: string }>; actividades: Record<string, { start: string; end: string; horas: number }> }
export interface LineaBase { id: string; proyectoId: string; nombre: string; aprobadaEn: string; snapshot: Snapshot }
export type TareaEstado = 'Pendiente' | 'En_curso' | 'Hecha';
export interface PlanSemana { id: string; proyectoId: string; semana: string; filas: { tareaId: string; perfilId: string; horas: number }[]; creadoEn: string }
export interface Tarea { id: string; iniciativaId: string; titulo: string; done: boolean; estado?: TareaEstado; desbloqueada?: boolean; iniciadaEn?: string | null; completadaEn?: string | null; horas: number; personaId?: string | null; externa?: boolean; actor?: string | null; diasEspera?: number; esHito?: boolean; espera?: string | null; esperaHasta?: string | null; persona?: Persona | null; subtareas: Subtarea[]; asignaciones?: Asignacion[] }
export interface Persona { id: string; nombre: string; rol: string; unidad?: string | null; email?: string | null; disponibilidadSemanal: number; perfiles?: { id: string; proyectoId: string; dedicacion: number; proyecto: { nombre: string } }[] }
export interface Iniciativa { id: string; pilarId: string; codigo: string; nombre: string; estado: Estado; prioridad: Prioridad; personaId?: string | null; perfilId?: string | null; perfil?: Perfil | null; externo?: boolean; orden?: number; espera?: string | null; esperaHasta?: string | null; start: string; end: string; progress: number; horasEstimadas: number; pilar?: Pilar; persona?: Persona | null; tareas: Tarea[] }
export interface Pilar { id: string; proyectoId: string; nombre: string; color: string; fecha: string; iniciativas: Iniciativa[] }
export interface Conexion { id: string; proyectoId: string; fromIniciativaId: string; toIniciativaId: string; holgura?: number }
export interface Metrica { id: string; proyectoId: string; nombre: string; meta: string; unidad: string; vinculo: string; definicion: string; lineaBase: string; fechaLineaBase: string | null; fechaMeta: string | null }
export interface RelacionActividad { id: string; fromTareaId: string; toTareaId: string; holgura?: number }
export interface Proyecto { id: string; nombre: string; fechaInicio: string; fechaLimite: string; objetivo: string; perfiles: Perfil[]; progress?: number; timePercent?: number; timeStatus?: TimeStatus; pilares: Pilar[]; conexiones: Conexion[]; metricas: Metrica[]; relaciones: RelacionActividad[]; registros?: Registro[]; plantillas?: Plantilla[]; planesSemana?: PlanSemana[]; lineasBase?: LineaBase[] }
export interface CapacityData { personaId: string; nombre: string; disponibilidadSemanal: number; carga: number; estado: TimeStatus }
export type Mode = 'mock' | 'api';
export type Body = Record<string, unknown>;
export interface PlanInput { nombre: string; objetivo: string; fechaLimite: string; perfiles: { nombre?: string; personaId?: string; cantidad?: number; horasSemana?: number; dedicacion?: number }[]; objetivos: { nombre: string; hitos: { nombre: string; perfil?: string }[] }[]; metricas: { nombre: string; meta: string; unidad?: string; vinculo?: string; definicion?: string; lineaBase?: string; fechaLineaBase?: string | null; fechaMeta?: string | null }[] }
export type ViewMode = 'plan' | 'red' | 'actividades' | 'recursos' | 'seguimiento' | 'gantt' | 'kanban' | 'board' | 'capacidad' | 'personas';
export interface Filters { search: string; persona: string; pilar: string; prioridad: string }
export const emptyFilters: Filters = { search: '', persona: '', pilar: '', prioridad: '' };
export const iniciativas = (p: Proyecto): Iniciativa[] => p.pilares.flatMap(pilar => pilar.iniciativas);
export const estadoLabel = (e: Estado): string => ({ Backlog: 'Backlog', Todo: 'Todo', In_progress: 'In progress', In_review: 'In review', Done: 'Done' })[e];
