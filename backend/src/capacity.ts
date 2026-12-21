import { db } from './db.js';

export interface CapacityData { personaId: string; nombre: string; disponibilidadSemanal: number; carga: number; estado: 'green' | 'yellow' | 'red' }

export async function getCapacity(): Promise<CapacityData[]> {
  const personas = await db.persona.findMany({ include: { iniciativas: true } });
  return personas.map(p => {
    const carga = p.iniciativas.filter(i => i.estado !== 'Done').reduce((sum, i) => sum + i.horasEstimadas, 0);
    const ratio = carga / p.disponibilidadSemanal;
    const estado = ratio > 1 ? 'red' : ratio > 0.8 ? 'yellow' : 'green';
    return { personaId: p.id, nombre: p.nombre, disponibilidadSemanal: p.disponibilidadSemanal, carga, estado };
  });
}
