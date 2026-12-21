'use client';
import { useMemo, useState } from 'react';
import { usePlanner } from '@/lib/store';
import { Persona } from '@/lib/types';
import { Confirm } from './forms';
import { Modal } from './ui';

const asignacionTotal = (pe: Persona) => (pe.perfiles ?? []).reduce((a, a2) => a + a2.dedicacion, 0);
export const disponiblePersona = (pe: Persona) => 100 - asignacionTotal(pe);

export function Personas() {
  const personas = usePlanner(s => s.personas);
  const proyectos = usePlanner(s => s.proyectos);
  const mutate = usePlanner(s => s.mutate);
  const [q, setQ] = useState(''); const [unidad, setUnidad] = useState('');
  const [form, setForm] = useState<Persona | 'new' | null>(null); const [del, setDel] = useState<Persona | null>(null);
  const unidades = useMemo(() => [...new Set(personas.map(pe => pe.unidad).filter((u): u is string => !!u))].sort(), [personas]);
  const lista = personas.filter(pe => (!q || `${pe.nombre} ${pe.rol} ${pe.unidad ?? ''}`.toLowerCase().includes(q.toLowerCase())) && (!unidad || pe.unidad === unidad));
  // Mock mode: proyectos hold perfiles; derive assignments when persona.perfiles missing
  const asignaciones = (pe: Persona) => pe.perfiles ?? proyectos.flatMap(pr => pr.perfiles.filter(x => x.personaId === pe.id).map(x => ({ id: x.id, proyectoId: x.proyectoId, dedicacion: x.dedicacion, proyecto: { nombre: pr.nombre } })));
  const total = (pe: Persona) => asignaciones(pe).reduce((a, x) => a + x.dedicacion, 0);
  return <div className="act-wrap">
    <div className="act-topbar"><div className="plan-sec-head" style={{ marginBottom: 0 }}><h2>Personas <span className="plan-count">{personas.length}</span></h2>
      <button className="primary" onClick={() => setForm('new')}><span className="material-symbols-outlined" aria-hidden="true">person_add</span>Persona</button></div>
      <div className="act-filters"><input className="act-search" placeholder="Buscar por nombre, rol o unidad…" aria-label="Buscar persona" value={q} onChange={e => setQ(e.target.value)} />
        {unidades.length > 0 && <select aria-label="Filtrar por unidad" value={unidad} onChange={e => setUnidad(e.target.value)}><option value="">Todas las unidades</option>{unidades.map(u => <option key={u} value={u}>{u}</option>)}</select>}</div></div>
    {!lista.length && <div className="metricas-empty"><span className="material-symbols-outlined" aria-hidden="true">badge</span><p>No hay personas registradas. Agrega al equipo del ministerio.</p></div>}
    <div className="personas-grid">
      {lista.map(pe => { const asigs = asignaciones(pe); const tot = total(pe); const nivel = tot > 100 ? 'over' : tot >= 80 ? 'warn' : 'ok';
        return <div key={pe.id} className="rec-card persona-card">
          <div className="rec-card-top"><span className="plan-perfil-ini" aria-hidden="true">{pe.nombre.split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase()}</span>
            <div className="persona-head"><strong>{pe.nombre}</strong><small className="muted">{pe.rol}{pe.unidad ? ` · ${pe.unidad}` : ''}</small></div>
            <button className="icon-btn material-symbols-outlined" aria-label={`Editar persona ${pe.nombre}`} onClick={() => setForm(pe)}>edit</button>
            <button className="icon-btn material-symbols-outlined" aria-label={`Eliminar persona ${pe.nombre}`} onClick={() => setDel(pe)}>delete</button></div>
          <small className="muted">{pe.disponibilidadSemanal} h/sem</small>
          <div className="plan-perfil-top"><div className="plan-perfil-bar" role="meter" aria-label={`Dedicación total de ${pe.nombre}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(tot, 100)}><span className={nivel} style={{ width: `${Math.min(tot, 100)}%` }} /></div>
            <span className={`plan-perfil-pct ${nivel}`}>{tot >= 100 ? 'Sin disponibilidad' : `Disponible ${100 - tot}%`}</span></div>
          {asigs.length > 0 && <div className="persona-proyectos">{asigs.map(a => <span key={a.id} className="persona-chip">{a.proyecto.nombre} · {a.dedicacion}%</span>)}</div>}
        </div>; })}
    </div>
    {form && <PersonaForm persona={form === 'new' ? null : form} onClose={() => setForm(null)} onSave={async body => { const ok = await mutate(form === 'new' ? 'POST' : 'PATCH', form === 'new' ? 'personas' : `personas/${(form as Persona).id}`, body); if (ok) setForm(null); }} />}
    {del && <Confirm title="Eliminar persona" message={`Se eliminará a ${del.nombre}.${asignaciones(del).length ? ` Está asignada en ${asignaciones(del).length} proyecto(s); esas asignaciones quedarán sin persona vinculada.` : ''}`} action={async () => { const ok = await mutate('DELETE', `personas/${del.id}`); if (ok) setDel(null); return ok; }} close={() => setDel(null)} />}
  </div>;
}

function PersonaForm({ persona, onClose, onSave }: { persona: Persona | null; onClose: () => void; onSave: (b: Record<string, unknown>) => void }) {
  return <Modal title={persona ? 'Editar persona' : 'Nueva persona'} close={onClose}>
    <form onSubmit={e => { e.preventDefault(); const d = new FormData(e.currentTarget); onSave({ nombre: String(d.get('nombre')).trim(), rol: String(d.get('rol')).trim(), unidad: String(d.get('unidad')).trim() || null, email: String(d.get('email')).trim() || null, disponibilidadSemanal: Number(d.get('horas') || 44) }); }}>
      <label>Nombre<input name="nombre" defaultValue={persona?.nombre} required maxLength={500} autoFocus aria-label="Nombre de la persona" /></label>
      <label>Rol / cargo<input name="rol" defaultValue={persona?.rol} required maxLength={500} aria-label="Rol o cargo" /></label>
      <label>Unidad<input name="unidad" defaultValue={persona?.unidad ?? ''} maxLength={500} placeholder="División Jurídica" aria-label="Unidad" /></label>
      <label>Email<input name="email" type="email" defaultValue={persona?.email ?? ''} maxLength={500} aria-label="Email" /></label>
      <label>Horas semanales<input name="horas" type="number" min={1} max={168} defaultValue={persona?.disponibilidadSemanal ?? 44} aria-label="Horas semanales" /></label>
      <div className="form-actions"><button type="button" onClick={onClose}>Cancelar</button><button className="primary">Guardar</button></div>
    </form>
  </Modal>;
}
