'use client';
import { useEffect, useRef, useState } from 'react';
import { usePlanner } from '@/lib/store';
import { Estado, Iniciativa, iniciativas } from '@/lib/types';
import { estadoLabels, fmtDay, kanbanColumns } from '@/lib/presentation';
import { schedule } from '@/lib/schedule';
import { Progress } from './ui';
import { Checklist } from './tasks';

export function DetailDrawer({ id, close }: { id: string; close: () => void }) {
  const p = usePlanner(s => s.proyectoActivo)!;
  const personas = usePlanner(s => s.personas);
  const mutate = usePlanner(s => s.mutate);
  const notify = usePlanner(s => s.notify);
  const ref = useRef<HTMLElement>(null);
  const [saveError, setSaveError] = useState(false);
  const pending = useRef<() => Promise<boolean>>(async () => false);
  const row = iniciativas(p).find(i => i.id === id);
  const schedSpan = row ? schedule(p, personas).hitos[row.id] : undefined;
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const prev = document.activeElement;
    el.querySelector<HTMLElement>('input,select,button')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); close(); return; }
      if (e.key !== 'Tab') return;
      const items = [...el.querySelectorAll<HTMLElement>('button:not([disabled]),input,select,textarea,a[href],[tabindex="0"]')].filter(n => n.getClientRects().length);
      const first = items[0]; const last = items[items.length - 1]; if (!first) return;
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    el.addEventListener('keydown', onKey);
    return () => { el.removeEventListener('keydown', onKey); if (prev instanceof HTMLElement && prev.isConnected) prev.focus(); };
  }, [close]);
  if (!row) return null;
  const predecessors = p.conexiones.filter(c => c.toIniciativaId === id);
  const successors = p.conexiones.filter(c => c.fromIniciativaId === id);
  const candidates = iniciativas(p).filter(i => i.id !== id && !successors.some(c => c.toIniciativaId === i.id));
  const codeOf = (iid: string) => iniciativas(p).find(i => i.id === iid)?.codigo ?? iid;

  async function save(body: Record<string, string | number>) {
    const action = async () => mutate('PATCH', `iniciativas/${id}`, body);
    pending.current = action;
    if (await action()) { setSaveError(false); notify('Guardado'); } else setSaveError(true);
  }
  async function retry() { if (await pending.current()) { setSaveError(false); notify('Guardado'); } }

  const field = (label: string, node: React.ReactNode) => <label className="drawer-field"><span>{label}</span>{node}</label>;
  return <div className="drawer-overlay" onClick={close}>
    <aside ref={ref} className="drawer panel" role="dialog" aria-label={`Detalle de ${row.nombre}`} onClick={e => e.stopPropagation()}>
      <div className="drawer-header">
        <span className="card-code">{row.codigo}</span>
        <input className="drawer-title" aria-label="Nombre" defaultValue={row.nombre} key={row.id + row.nombre} onBlur={e => { const v = e.target.value.trim(); if (v && v !== row.nombre) void save({ nombre: v }); }} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
        <button className="icon-btn material-symbols-outlined" aria-label="Cerrar" onClick={close}>close</button>
      </div>
      {saveError && <p className="drawer-error" role="alert">No se pudo guardar. <button className="text-button" onClick={() => void retry()}>Reintentar</button></p>}
      <div className="drawer-content">
        <div className="drawer-grid">
          {field('Estado', <select value={row.estado} onChange={e => void save({ estado: e.target.value })}>{kanbanColumns.map(c => <option key={c} value={c}>{estadoLabels[c as Estado]}</option>)}</select>)}
          {field('Prioridad', <select value={row.prioridad} onChange={e => void save({ prioridad: e.target.value })}><option value="High">High</option><option value="Medium">Medium</option><option value="Low">Low</option></select>)}
          {field('Responsable', <select value={row.personaId ?? ''} onChange={e => void save({ personaId: e.target.value })}><option value="">Sin asignar</option>{personas.map(pe => <option key={pe.id} value={pe.id}>{pe.nombre}</option>)}</select>)}
          {field('Línea de trabajo', <select value={row.pilarId} onChange={e => void save({ pilarId: e.target.value })}>{p.pilares.map(pl => <option key={pl.id} value={pl.id}>{pl.nombre}</option>)}</select>)}
          {field('Horas estimadas', <input type="number" min={0} defaultValue={row.horasEstimadas} onBlur={e => { const v = Number(e.target.value); if (v !== row.horasEstimadas) void save({ horasEstimadas: v }); }} />)}
        </div>
        {schedSpan && <p className="muted" style={{ fontSize: 12 }}>Plan calculado: {fmtDay(schedSpan.start.slice(0, 10))} → {fmtDay(schedSpan.end.slice(0, 10))}</p>}
        <div className="detail-meta"><strong>{Math.round(row.progress)}% completado</strong></div>
        <Progress value={row.progress} />
        <h4>Actividades</h4>
        <Checklist id={id} editable bare />
        <h4>Dependencias</h4>
        {predecessors.length > 0 && <p className="dep-list"><small>Predecesoras</small>{predecessors.map(c => <span key={c.id} className="dep-chip">{codeOf(c.fromIniciativaId)}</span>)}</p>}
        <p className="dep-list"><small>Sucesoras</small>{successors.map(c => <span key={c.id} className="dep-chip">{codeOf(c.toIniciativaId)}<button className="icon-btn" aria-label={`Quitar dependencia ${codeOf(c.toIniciativaId)}`} onClick={() => void mutate('DELETE', `conexiones/${c.id}`)}>×</button></span>)}</p>
        <form onSubmit={async e => { e.preventDefault(); const form = e.currentTarget; const to = String(new FormData(form).get('to')); if (!to) return; if (await mutate('POST', 'conexiones', { proyectoId: p.id, fromIniciativaId: id, toIniciativaId: to })) form.reset(); }} className="inline-form">
          <select name="to" aria-label="Agregar sucesora" required><option value="">Agregar sucesora…</option>{candidates.map(i => <option key={i.id} value={i.id}>{i.codigo} · {i.nombre}</option>)}</select>
          <button aria-label="Agregar dependencia">+</button>
        </form>
      </div>
    </aside>
  </div>;
}
