'use client';
import Link from 'next/link';
import { useState } from 'react';
import { usePlanner } from '@/lib/store';
import { asignacionesEfectivas, cargaPerfil, disponibilidad, hhDia, nivelar } from '@/lib/schedule';
import { fmtDay } from '@/lib/presentation';
import { Perfil, Persona, iniciativas } from '@/lib/types';
import { Confirm } from './forms';

const mondayIso = () => { const d = new Date(); const day = d.getDay(); d.setDate(d.getDate() - ((day + 6) % 7)); return d.toISOString().slice(0, 10); };
const ini = (n: string) => n.split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();

export function Recursos() {
  const p = usePlanner(s => s.proyectoActivo)!; const mutate = usePlanner(s => s.mutate);
  const personas = usePlanner(s => s.personas); const proyectos = usePlanner(s => s.proyectos);
  const [adding, setAdding] = useState(false); const [del, setDel] = useState<Perfil | null>(null); const [exp, setExp] = useState<string | null>(null);
  const dispo = disponibilidad(p);
  const niv = nivelar(p); const semanas = niv.semanas.slice(0, 12);
  const estaSemana = mondayIso();
  const capSem = p.perfiles.reduce((a, pe) => a + hhDia(pe) * 5, 0);
  const horasTot = p.perfiles.reduce((a, pe) => a + cargaPerfil(p, pe).horas, 0);
  let cuello: { nombre: string; holgura: number } | null = null;
  for (const pe of p.perfiles) { const h = semanas.reduce((a, s) => a + (s.perfiles[pe.id]?.holgura ?? 0), 0); if (h < 0 && (!cuello || h < cuello.holgura)) cuello = { nombre: pe.nombre, holgura: Math.round(h) }; }
  const patch = (id: string, body: Record<string, unknown>) => void mutate('PATCH', `perfiles/${id}`, body);
  const enOtros = (personaId: string, excludePerfilId?: string) => proyectos.filter(pr => pr.id !== p.id).flatMap(pr => pr.perfiles).filter(pe => pe.personaId === personaId && pe.id !== excludePerfilId).reduce((a, pe) => a + pe.dedicacion, 0);
  const disponible = (pe: Persona) => 100 - proyectos.flatMap(pr => pr.perfiles).filter(x => x.personaId === pe.id).reduce((a, x) => a + x.dedicacion, 0);
  return <div className="act-wrap">
    <div className="plan-cards rec-kpis">
      <div className="plan-card"><span className="plan-card-label">Personas</span><strong>{p.perfiles.length}</strong></div>
      <div className="plan-card"><span className="plan-card-label">Capacidad semanal</span><strong>{Math.round(capSem)} HH/sem</strong></div>
      <div className="plan-card"><span className="plan-card-label">Horas asignadas</span><strong>{Math.round(horasTot)} h</strong></div>
      <div className="plan-card"><span className="plan-card-label">Cuello de botella</span><strong className={cuello ? 'late' : 'ok'}>{cuello ? `${cuello.nombre} (${cuello.holgura} h)` : 'Sin déficit'}</strong></div>
    </div>
    <section className="panel act-detail">
      <div className="plan-sec-head"><h3>Equipo del proyecto {p.perfiles.length > 0 && <span className="plan-count">{p.perfiles.length}</span>}</h3><button className="primary" onClick={() => setAdding(!adding)} aria-expanded={adding}><span className="material-symbols-outlined" aria-hidden="true">person_add</span>Asignar persona</button></div>
      {!p.perfiles.length && <div className="metricas-empty"><span className="material-symbols-outlined" aria-hidden="true">group</span><p>Sin personas asignadas todavía. Elige quiénes del ministerio participarán.</p></div>}
      <div className="rec-grid">
        {p.perfiles.map(pe => { const { horas, horasTotales, cap, pct, actividades } = cargaPerfil(p, pe); const nivel = pct > 100 ? 'over' : pct > 80 ? 'warn' : 'ok';
          const acts = iniciativas(p).flatMap(i => i.tareas.filter(t => asignacionesEfectivas(p, i, t).some(a => a.perfilId === pe.id)).map(t => ({ i, t })));
          const respSinHoras = iniciativas(p).filter(i => i.personaId && i.personaId === pe.personaId && i.tareas.length > 0 && i.tareas.every(t => asignacionesEfectivas(p, i, t).reduce((x, a) => x + a.horas, 0) === 0));
          const nombre = pe.persona?.nombre ?? pe.nombre; const linked = !!pe.personaId;
          const otros = linked ? enOtros(pe.personaId!, pe.id) : 0; const maxDed = linked ? Math.min(100, 100 - otros) : 100;
          return <div key={pe.id} className="rec-card">
            <div className="rec-card-top"><span className="plan-perfil-ini" aria-hidden="true">{ini(nombre)}</span>
              {linked ? <div className="persona-head"><strong>{nombre}</strong><small className="muted">{pe.persona?.rol ?? ''}{pe.persona?.unidad ? ` · ${pe.persona.unidad}` : ''}</small></div>
                : <input className="rec-name" aria-label={`Nombre de ${nombre}`} defaultValue={nombre} onBlur={e => { const v = e.target.value.trim(); if (v && v !== nombre) patch(pe.id, { nombre: v }); }} />}
              <button className="icon-btn material-symbols-outlined" aria-label={`Eliminar persona ${nombre}`} onClick={() => setDel(pe)}>delete</button></div>
            {!linked && <label className="rec-link"><span>Vincular persona</span>
              <select aria-label={`Vincular persona a ${nombre}`} defaultValue="" onChange={e => { if (e.target.value) patch(pe.id, { personaId: e.target.value }); }}>
                <option value="">Sin vincular</option>
                {personas.filter(pe2 => disponible(pe2) > 0).map(pe2 => <option key={pe2.id} value={pe2.id}>{pe2.nombre} · {pe2.rol}</option>)}
              </select></label>}
            <div className="rec-fields">
              <DedSlider key={pe.dedicacion} label={`Dedicación de ${nombre}`} value={pe.dedicacion} max={maxDed} onCommit={v => patch(pe.id, { dedicacion: v })} />
            </div>
            <small className="muted">{hhDia(pe).toFixed(1)} HH/día · {Math.round(hhDia(pe) * 5)} HH/sem{linked && <> · <Link href="/personas">capacidad del directorio</Link></>}</small>
            {linked && otros > 0 && <small className="muted">Comprometida en otros proyectos: {otros}%</small>}
            <div className="plan-perfil-top"><div className="plan-perfil-bar" role="meter" aria-label={`Carga de ${nombre}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(pct, 100)}><span className={nivel} style={{ width: `${Math.min(pct, 100)}%` }} /></div><span className={`plan-perfil-pct ${nivel}`}>{pct > 998 ? 'Sin capacidad' : `${pct}% carga`}</span></div>
            <small className="muted">{Math.round(horas)} h pendientes de {Math.round(cap)} h disponibles · {Math.round(horasTotales)} h totales</small>
            {actividades > 0 && <button className="text-button rec-acts-toggle" aria-expanded={exp === pe.id} onClick={() => setExp(exp === pe.id ? null : pe.id)}>{actividades} actividades {exp === pe.id ? '▾' : '▸'}</button>}
            {exp === pe.id && <ul className="rec-acts">{acts.map(({ i, t }) => { const est = dispo[t.id]?.estado ?? 'disponible'; return <li key={t.id}><span className="g2-code">{i.codigo}</span><span className="rec-acts-title">{t.titulo}</span><span className="muted">{asignacionesEfectivas(p, i, t).filter(a => a.perfilId === pe.id).reduce((x, a) => x + a.horas, 0)} h</span><em className={`status ${est === 'hecha' ? 'complete' : est === 'bloqueada' ? 'blocked' : 'active'}`}>{est === 'hecha' ? 'Hecha' : est === 'disponible' ? 'Disponible' : 'Bloqueada'}</em></li>; })}</ul>}
            {respSinHoras.length > 0 && <small className="rec-warn">Responsable de {respSinHoras.length} hitos sin horas cargadas: {respSinHoras.map(i => i.codigo).join(', ')}</small>}
          </div>; })}
        {adding && <PickerCard personas={personas.filter(pe => !p.perfiles.some(x => x.personaId === pe.id))} disponible={disponible}
          onPick={async (personaId, dedicacion) => { if (await mutate('POST', 'perfiles', { proyectoId: p.id, personaId, dedicacion })) setAdding(false); }}
          onCancel={() => setAdding(false)} />}
      </div>
    </section>
    <section className="panel act-detail"><h3>Carga semanal por persona</h3>
      {!semanas.length || !p.perfiles.length ? <p className="empty">Sin carga proyectada.</p> : <>
        <div className="rec-scroll"><table className="rec-week"><thead><tr><th className="rec-sticky">Persona</th>{semanas.map(s => <th key={s.semana} className={s.semana.slice(0, 10) === estaSemana ? 'hoy' : ''}>Sem {fmtDay(s.semana.slice(0, 10))}</th>)}</tr></thead><tbody>
          {p.perfiles.map(pe => <tr key={pe.id}><th className="rec-sticky">{pe.persona?.nombre ?? pe.nombre}</th>{semanas.map(s => { const e = s.perfiles[pe.id] ?? { capacidad: 0, asignado: 0, demandaPlan: 0, holgura: 0 };
            const cls = e.capacidad <= 0 ? 'grey' : e.holgura < 0 || e.asignado > e.capacidad ? 'red' : e.asignado / e.capacidad > 0.8 ? 'amber' : 'green';
            return <td key={s.semana} className={`${cls} ${s.semana.slice(0, 10) === estaSemana ? 'hoy' : ''}`} title={`${pe.persona?.nombre ?? pe.nombre} · semana ${s.semana.slice(0, 10)}\nAsignado ${Math.round(e.asignado)} h / capacidad ${Math.round(e.capacidad)} h\nDemanda plan ${Math.round(e.demandaPlan)} h · holgura ${Math.round(e.holgura)} h`}><span>{Math.round(e.asignado)}/{Math.round(e.capacidad)}</span><em className={e.holgura >= 0 ? 'pos' : 'neg'}>{e.holgura >= 0 ? '+' : '−'}{Math.abs(Math.round(e.holgura))}</em></td>; })}</tr>)}
          <tr className="rec-tot"><th className="rec-sticky">Total</th>{semanas.map(s => { const e = Object.values(s.perfiles).reduce((a, x) => ({ asignado: a.asignado + x.asignado, capacidad: a.capacidad + x.capacidad, holgura: a.holgura + x.holgura }), { asignado: 0, capacidad: 0, holgura: 0 });
            const cls = e.capacidad <= 0 ? 'grey' : e.holgura < 0 ? 'red' : e.asignado / e.capacidad > 0.8 ? 'amber' : 'green';
            return <td key={s.semana} className={cls}><strong>{Math.round(e.asignado)}/{Math.round(e.capacidad)}</strong><em className={e.holgura >= 0 ? 'pos' : 'neg'}>{e.holgura >= 0 ? '+' : '−'}{Math.abs(Math.round(e.holgura))}</em></td>; })}</tr>
        </tbody></table></div>
        <p className="rec-legend"><i className="green" />≤80% <i className="amber" />≤100% <i className="red" />sobre capacidad <i className="grey" />sin capacidad</p></>}
    </section>
    {del && <Confirm title="Quitar persona del proyecto" message={`Se quitará a “${del.persona?.nombre ?? del.nombre}”. ${cargaPerfil(p, del).actividades > 0 ? `Tiene horas asignadas en ${cargaPerfil(p, del).actividades} actividades.` : ''}`} action={() => mutate('DELETE', `perfiles/${del.id}`)} close={() => setDel(null)} />}
  </div>;
}

function PickerCard({ personas, disponible, onPick, onCancel }: { personas: Persona[]; disponible: (pe: Persona) => number; onPick: (personaId: string, dedicacion: number) => void; onCancel: () => void }) {
  const [sel, setSel] = useState<Persona | null>(null); const [ded, setDed] = useState(50);
  const disp = sel ? disponible(sel) : 0;
  return <div className="rec-card rec-add">
    <label><span>Persona del directorio</span>
      <select aria-label="Persona a asignar" value={sel?.id ?? ''} onChange={e => { const pe = personas.find(x => x.id === e.target.value) ?? null; setSel(pe); setDed(pe ? Math.min(50, disponible(pe)) : 50); }} autoFocus>
        <option value="">Seleccionar…</option>
        {personas.map(pe => { const d = disponible(pe); return <option key={pe.id} value={pe.id} disabled={d <= 0}>{pe.nombre} · {pe.rol} · {d <= 0 ? 'sin disponibilidad' : `${d}% disponible`}</option>; })}
      </select></label>
    {sel && <DedSlider key={sel.id} label="Dedicación" value={Math.min(ded, disp)} max={disp} onCommit={setDed} live />}
    <div className="metrica-form-actions"><button className="primary" aria-label="Asignar persona" disabled={!sel || disp <= 0} onClick={() => sel && onPick(sel.id, Math.min(ded, disp))}>Asignar</button><button type="button" className="text-button" onClick={onCancel}>Cancelar</button></div>
  </div>;
}

function DedSlider({ label, value, max, onCommit, live }: { label: string; value: number; max: number; onCommit: (v: number) => void; live?: boolean }) {
  const [v, setV] = useState(value);
  const set = (n: number) => { const c = Math.min(n, max); setV(c); if (live) onCommit(c); };
  const commit = () => { if (!live && v !== value) onCommit(v); };
  return <div className="rec-ded">
    <div className="rec-ded-head"><span>Dedicación</span><b>{v}%</b>{max < 100 && <small>máx. {max}%</small>}</div>
    <div className="rec-ded-track" style={{ '--v': `${v}%`, '--max': `${max}%` } as React.CSSProperties}>
      <input type="range" min={0} max={100} step={5} value={v} aria-label={label} aria-valuemax={max} onChange={e => set(Number(e.target.value))} onPointerUp={commit} onKeyUp={commit} onBlur={commit} />
    </div>
  </div>;
}
