import { notFound } from 'next/navigation';
import { Planner } from '@/components/planner';
export const dynamic = 'force-dynamic';
export default async function Page({ params }: { params: Promise<{ id: string; view: string }> }) { const { id, view } = await params; if (!['plan', 'red', 'actividades', 'recursos', 'seguimiento', 'kanban', 'board', 'gantt', 'capacidad'].includes(view)) notFound(); return <Planner mode={process.env.DATA_MODE === 'api' ? 'api' : 'mock'} id={id} view={view} />; }
