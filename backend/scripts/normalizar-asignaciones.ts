import { db } from '../src/db.js';
const main = async () => {
  const tareas = await db.tarea.findMany({ include: { asignaciones: true, iniciativa: { include: { pilar: true } } } });
  let creadas = 0, sinPersona = 0;
  for (const t of tareas) {
    if (t.asignaciones.some((a: { horas: number }) => a.horas > 0) || t.horas <= 0) continue;
    const person = t.personaId ?? t.iniciativa.personaId;
    const perfil = person ? await db.perfil.findFirst({ where: { proyectoId: t.iniciativa.pilar.proyectoId, personaId: person } }) : null;
    if (!perfil) { sinPersona++; continue; }
    await db.asignacion.upsert({ where: { tareaId_perfilId: { tareaId: t.id, perfilId: perfil.id } }, update: { horas: t.horas }, create: { tareaId: t.id, perfilId: perfil.id, horas: t.horas } });
    creadas++;
  }
  const zero = await db.asignacion.deleteMany({ where: { horas: 0 } });
  console.log(`Asignaciones creadas/actualizadas: ${creadas}; sin perfil vinculado (saltadas): ${sinPersona}; asignaciones 0 h eliminadas: ${zero.count}`);
};
main().finally(() => db.$disconnect());
