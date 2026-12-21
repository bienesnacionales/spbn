import { db } from '../src/db.js';
import { pilarColor } from '../src/domain.js';
const pilarNombres = ['Personas', 'Procesos', 'Tecnología', 'Clientes'];
const iniciativaNombres = ['Formación', 'Automatización', 'Plataforma', 'Experiencia cliente', 'Analítica', 'Gobernanza'];
async function seed() {
  const personas = await Promise.all([0, 1, 2].map(async n =>
    db.persona.upsert({ where: { id: `persona${n}` }, update: {}, create: { id: `persona${n}`, nombre: ['Ana', 'Luis', 'María'][n]!, rol: ['Planificadora', 'Desarrollador', 'Consultora'][n]!, disponibilidadSemanal: 40 } })));
  const proyecto = await db.proyecto.upsert({
    where: { id: 'proyectoDemo' }, update: {},
    create: {
      id: 'proyectoDemo', nombre: 'Transformación estratégica',
      fechaInicio: new Date('2026-01-01T00:00:00Z'), fechaLimite: new Date('2026-12-31T00:00:00Z'),
      pilares: { create: pilarNombres.map((nombre, n) => ({ nombre, color: pilarColor(n), fecha: new Date(`2026-${String((n % 4) * 3 + 3).padStart(2, '0')}-15T00:00:00Z`) })) },
    },
    include: { pilares: true },
  });
  const pilares = proyecto.pilares.length ? proyecto.pilares : await db.pilar.findMany({ where: { proyectoId: proyecto.id } });
  for (let n = 0; n < 6; n++) {
    await db.iniciativa.upsert({
      where: { id: `iniciativaDemo${n}` }, update: {},
      create: {
        id: `iniciativaDemo${n}`, pilarId: pilares[n % pilares.length]!.id, codigo: `TRA-${101 + n}`,
        nombre: iniciativaNombres[n]!, estado: (['Backlog', 'Todo', 'In_progress', 'In_review', 'Done', 'Todo'] as const)[n],
        prioridad: (['High', 'Medium', 'Low'] as const)[n % 3], personaId: personas[n % 3]!.id,
        start: new Date(`2026-0${(n % 6) + 1}-01T00:00:00Z`), end: new Date(`2026-0${(n % 6) + 3}-15T00:00:00Z`),
        progress: n === 4 ? 100 : 0, horasEstimadas: 16 + n * 8,
        tareas: { create: [{ titulo: 'Diseñar propuesta', subtareas: { create: [{ titulo: 'Recopilar requisitos' }, { titulo: 'Validar alcance' }] } }, { titulo: 'Ejecutar propuesta' }] },
      },
    });
  }
  for (let n = 0; n < 2; n++) {
    await db.conexion.upsert({ where: { id: `conexionDemo${n}` }, update: {}, create: { id: `conexionDemo${n}`, proyectoId: proyecto.id, fromIniciativaId: `iniciativaDemo${n}`, toIniciativaId: `iniciativaDemo${n + 1}` } });
  }
  console.log('Seed complete: 1 proyecto, 4 pilares, 6 iniciativas, 12 tareas, 12 subtareas, 2 conexiones, 3 personas');
}
seed().finally(() => db.$disconnect());
