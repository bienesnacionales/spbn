import { Prisma } from '@prisma/client';
import { estadoFromProgress, iniciativaProgress, tareaProgress } from './domain.js';
export async function recompute(tx: Prisma.TransactionClient, id: string): Promise<void> {
  const i = await tx.iniciativa.findUniqueOrThrow({ where: { id }, include: { tareas: { include: { subtareas: true, asignaciones: true } } } });
  for (const t of i.tareas) {
    const asig = t.asignaciones.reduce((s, a) => s + a.horas, 0);
    await tx.tarea.update({ where: { id: t.id }, data: { done: tareaProgress(t) === 100, ...(t.asignaciones.length ? { horas: asig } : {}) } });
  }
  const horas = i.tareas.reduce((s, t) => { const a = t.asignaciones.reduce((x, y) => x + y.horas, 0); return s + (a > 0 ? a : t.horas); }, 0);
  const progress = iniciativaProgress(i.tareas);
  await tx.iniciativa.update({ where: { id }, data: { progress, estado: estadoFromProgress(progress), ...(horas > 0 ? { horasEstimadas: horas } : {}) } });
}
