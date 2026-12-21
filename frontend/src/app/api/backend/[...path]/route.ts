import 'server-only';
import { NextRequest, NextResponse } from 'next/server';
export const dynamic = 'force-dynamic';
const allowed = (method: string, path: string): boolean => {
  const id = '[a-zA-Z][a-zA-Z0-9_-]{0,99}';
  const patterns: Record<string, string[]> = { GET: ['proyectos', `proyectos/${id}`, 'personas', 'capacity'], POST: ['proyectos', 'proyectos/plan', 'pilares', 'iniciativas', 'tareas', 'subtareas', 'conexiones', 'metricas', 'relaciones', 'personas', 'perfiles', 'asignaciones', 'plantillas', `plantillas/${id}/instanciar`, 'lineas-base', `sync/planner/${id}`], PUT: ['registros', 'planes-semana'], PATCH: [`(proyectos|pilares|iniciativas|tareas|subtareas|metricas|conexiones|relaciones|perfiles|asignaciones|plantillas|personas)/${id}`], DELETE: [`(proyectos|pilares|iniciativas|tareas|subtareas|conexiones|metricas|relaciones|perfiles|asignaciones|plantillas|lineas-base|personas)/${id}`] };
  return (patterns[method] ?? []).some(p => new RegExp(`^${p}$`).test(path));
};
async function proxy(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  if (process.env.DATA_MODE !== 'api') return NextResponse.json({ error: 'Modo API desactivado' }, { status: 404 });
  const path = (await params).path.join('/');
  if (!allowed(req.method, path)) return NextResponse.json({ error: 'Ruta no permitida' }, { status: 400 });
  if (req.method !== 'GET' && req.headers.get('origin') !== req.nextUrl.origin) return NextResponse.json({ error: 'Origen no permitido' }, { status: 403 });
  if (!process.env.BACKEND_URL || !process.env.BACKEND_API_KEY) return NextResponse.json({ error: 'API no configurada' }, { status: 503 });
  try {
    const body = ['GET', 'DELETE'].includes(req.method) ? undefined : await req.text();
    if (body && body.length > 100000) return NextResponse.json({ error: 'Solicitud demasiado grande' }, { status: 413 });
    const upstream = await fetch(`${process.env.BACKEND_URL.replace(/\/$/, '')}/${path}`, { method: req.method, headers: { 'x-api-key': process.env.BACKEND_API_KEY, 'Content-Type': 'application/json' }, body, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(20000) });
    if (upstream.status === 204) return new NextResponse(null, { status: 204 });
    return NextResponse.json(await upstream.json() as unknown, { status: upstream.status });
  } catch { return NextResponse.json({ error: 'Backend no disponible' }, { status: 502 }); }
}
export { proxy as GET, proxy as POST, proxy as PUT, proxy as PATCH, proxy as DELETE };
