'use client';
import { useEffect, useState } from 'react';
import { usePlanner } from '@/lib/store';
import { CapacityData, iniciativas } from '@/lib/types';
import { DetailDrawer } from './drawer';

export function Capacity() {
  const capacity = usePlanner(s => s.capacity);
  const loadCapacity = usePlanner(s => s.loadCapacity);
  const p = usePlanner(s => s.proyectoActivo);
  const [open, setOpen] = useState<string>();
  const [detail, setDetail] = useState<string>();
  useEffect(() => { void loadCapacity(); }, [loadCapacity]);

  return <>
    <div className="section-heading"><div><h2>Capacidad del Equipo</h2><p className="muted">Carga = horas estimadas de hitos no Done.</p></div></div>
    <div className="capacity-table panel">
      <table>
        <thead><tr><th>Persona</th><th>Disponibilidad</th><th>Carga</th><th>Estado</th></tr></thead>
        <tbody>
          {capacity.map(c => <CapacityRow key={c.personaId} data={c} open={open === c.personaId} toggle={() => setOpen(open === c.personaId ? undefined : c.personaId)} onOpen={setDetail} />)}
        </tbody>
      </table>
      {!capacity.length && <p className="empty">Sin personas asignadas a hitos activas.</p>}
    </div>
    {detail && <DetailDrawer id={detail} close={() => setDetail(undefined)} />}
  </>;
}

function CapacityRow({ data, open, toggle, onOpen }: { data: CapacityData; open: boolean; toggle: () => void; onOpen: (id: string) => void }) {
  const p = usePlanner(s => s.proyectoActivo);
  const pct = Math.round(data.carga / data.disponibilidadSemanal * 100);
  const statusColor = data.estado === 'red' ? '#ef4444' : data.estado === 'yellow' ? '#f59e0b' : '#10b981';
  const mine = p ? iniciativas(p).filter(i => (i.persona?.id ?? i.personaId) === data.personaId && i.estado !== 'Done') : [];
  return <>
    <tr className="capacity-row" onClick={toggle}>
      <td><button className="text-button" aria-expanded={open}>{data.nombre}</button></td>
      <td>{data.disponibilidadSemanal}h</td>
      <td><div className="capacity-bar"><span style={{ width: `${Math.min(100, pct)}%`, background: statusColor }} /></div><small>{Math.round(data.carga)}h ({pct}%)</small></td>
      <td><span className="status-dot" style={{ background: statusColor }} /> {data.estado === 'red' ? 'Sobrecarga' : data.estado === 'yellow' ? 'Alta' : 'OK'}</td>
    </tr>
    {open && <tr className="capacity-detail"><td colSpan={4}>{mine.length ? mine.map(i => <button key={i.id} className="dep-chip" onClick={() => onOpen(i.id)}>{i.codigo} · {i.nombre} ({i.horasEstimadas}h)</button>) : 'Sin hitos activas'}</td></tr>}
  </>;
}
