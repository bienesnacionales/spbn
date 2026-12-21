'use client';
import { useState } from 'react';
import Link from 'next/link';
import { usePlanner } from '@/lib/store';
import { iniciativas } from '@/lib/types';
import { cargaPerfil, disponibilidad, finLinea, hhDia, nivelar, schedule } from '@/lib/schedule';
import { fmtDay } from '@/lib/presentation';
import { Confirm, PilarEdit, PilarForm } from './forms';
import { Modal } from './ui';
import { Body, Metrica, Pilar } from '@/lib/types';

export function Plan() {
  const p = usePlanner(s => s.proyectoActivo)!; const personas = usePlanner(s => s.personas); const mutate = usePlanner(s => s.mutate);
  const [editObj, setEditObj] = useState(false); const [editPilar, setEditPilar] = useState(''); const [delPilar, setDelPilar] = useState<Pilar | null>(null); const [newPilar, setNewPilar] = useState(false);
  const [editMetrica, setEditMetrica] = useState<string>(''); const [newMetrica, setNewMetrica] = useState(false); const [delMetrica, setDelMetrica] = useState<Metrica | null>(null);
  const plan = schedule(p, personas); const proy = nivelar(p); const dispo = disponibilidad(p);
  const inis = iniciativas(p);
  const acts = Object.values(dispo); const disponibles = acts.filter(a => a.estado === 'disponible').length; const bloqueadas = acts.filter(a => a.estado === 'bloqueada').length;
  const fmt = (iso: string) => fmtDay(iso.slice(0, 10));
  const habiles = (() => { let n = 0; const d = new Date(); d.setHours(0, 0, 0, 0); const fin = new Date(p.fechaLimite.slice(0, 10) + 'T00:00:00'); for (; d <= fin; d.setDate(d.getDate() + 1)) if (d.getDay() % 6) n++; return n; })();
  const conHoras = inis.some(i => i.tareas.length) && inis.every(i => i.tareas.every(t => (t.asignaciones ?? []).some(a => a.horas > 0) || t.horas > 0 || t.externa || t.esHito));
  const steps: { label: string; ok: boolean; view: string }[] = [
    { label: 'Definir', ok: !!p.objetivo.trim(), view: 'plan' },
    { label: 'Líneas e hitos', ok: p.pilares.length > 0 && inis.length > 0, view: 'red' },
    { label: 'Relaciones', ok: p.conexiones.length > 0 || p.relaciones.length > 0, view: 'red' },
    { label: 'Actividades con horas', ok: conHoras, view: 'actividades' },
    { label: 'Recursos', ok: p.perfiles.length > 0, view: 'recursos' },
  ];
  return <div className="plan-view">
    <ol className="plan-steps" aria-label="Ruta de planificación">
      {steps.map((s, n) => <li key={s.label} className={s.ok ? 'done' : ''}>
        <Link href={`/proyectos/${p.id}/${s.view}`}><span className="plan-step-dot">{s.ok ? <span className="material-symbols-outlined" aria-hidden="true">check</span> : n + 1}</span>{s.label}</Link>
      </li>)}
    </ol>
    <div className="plan-cards">
      <div className="plan-card"><span className="plan-card-label">Inicio requerido</span><strong>{fmtDay(plan.inicioRequerido.slice(0, 10), true)}</strong>{plan.atrasado && <span className="plan-alert" role="alert">El inicio requerido ya pasó</span>}</div>
      <div className="plan-card"><span className="plan-card-label">Fecha final</span><strong>{fmtDay(p.fechaLimite.slice(0, 10), true)}</strong></div>
      <div className="plan-card"><span className="plan-card-label">Fin proyectado</span><strong>{fmtDay(proy.fin.slice(0, 10), true)}</strong>{proy.diasAtraso > 0 && <span className="plan-alert" role="alert">{proy.diasAtraso} días de atraso proyectado</span>}</div>
      <div className="plan-card"><span className="plan-card-label">Actividades</span><strong>{disponibles} disponibles · {bloqueadas} bloqueadas</strong></div>
    </div>
    <div className="plan-grid">
      <section className="panel plan-section plan-obj-hero">
        <span className="plan-obj-icon material-symbols-outlined" aria-hidden="true">flag</span>
        <div className="plan-obj-body">
          <div className="plan-sec-head"><h3>Objetivo del proyecto</h3>
            {!editObj && <button className="icon-btn material-symbols-outlined" aria-label="Editar objetivo" onClick={() => setEditObj(true)}>edit</button>}</div>
          {editObj ? <><textarea className="plan-objetivo" aria-label="Objetivo del proyecto" rows={3} defaultValue={p.objetivo} autoFocus maxLength={2000} placeholder="¿Qué resultado final debe estar logrado en la fecha final?" onBlur={e => { const v = e.target.value.trim(); if (v !== p.objetivo) void mutate('PATCH', `proyectos/${p.id}`, { objetivo: v }); setEditObj(false); }} /><button className="text-button" onClick={() => setEditObj(false)}>Listo</button></>
            : p.objetivo ? <blockquote className="plan-obj-text">{p.objetivo}</blockquote>
            : <button className="plan-obj-empty" onClick={() => setEditObj(true)}>Describe el resultado final a lograr: es el punto desde el que se planifica hacia atrás.</button>}
          <div className="plan-obj-meta">
            <span><span className="material-symbols-outlined" aria-hidden="true">event</span>Meta al {fmtDay(p.fechaLimite.slice(0, 10), true)}</span>
            <span className={habiles <= 0 ? 'late' : ''}><span className="material-symbols-outlined" aria-hidden="true">schedule</span>{habiles > 0 ? `${habiles} días hábiles restantes` : 'Fecha final vencida'}</span>
            <span><span className="material-symbols-outlined" aria-hidden="true">view_timeline</span>{p.pilares.length} líneas · {inis.length} hitos</span>
          </div>
        </div>
      </section>
      <section className="panel plan-section plan-metricas-sec">
        <div className="plan-sec-head"><h3>Métricas {p.metricas.length > 0 && <span className="plan-count">{p.metricas.length}</span>}</h3><button className="primary" onClick={() => setNewMetrica(true)}><span className="material-symbols-outlined" aria-hidden="true">add</span>Métrica</button></div>
        {p.metricas.length === 0 && <div className="metricas-empty"><span className="material-symbols-outlined" aria-hidden="true">monitoring</span><p>Aún no hay métricas. Define cómo medirás el éxito del proyecto.</p><button className="primary" onClick={() => setNewMetrica(true)}>+ Métrica</button></div>}
        {(() => { const codeOf = (v: string) => (/^([A-Z]+\d+)\s*:/.exec(v)?.[1] ?? '');
          const anyCode = p.metricas.some(m => codeOf(m.vinculo));
          const groups = new Map<string, Metrica[]>(); for (const m of p.metricas) { const k = codeOf(m.vinculo) || 'Otros'; const a = groups.get(k) ?? []; a.push(m); groups.set(k, a); }
          const keys = [...groups.keys()].sort((a, b) => a === 'Otros' ? 1 : b === 'Otros' ? -1 : a.localeCompare(b));
          return keys.map(k => <div key={k} className="metricas-group">
            {anyCode && <h4 className="metricas-group-title">{k === 'Otros' ? 'Sin vínculo' : k}</h4>}
            <div className="metricas-grid">
              {groups.get(k)!.map(m => editMetrica === m.id
                ? <div key={m.id} className="metrica-card editing"><MetricaForm initial={m} onSave={async body => { if (await mutate('PATCH', `metricas/${m.id}`, body)) setEditMetrica(''); }} onCancel={() => setEditMetrica('')} /></div>
                : <MetricaCard key={m.id} m={m} onEdit={() => setEditMetrica(m.id)} onDelete={() => setDelMetrica(m)} />)}
            </div>
          </div>); })()}
      </section>
      <section className="panel plan-section"><h3>Líneas de trabajo</h3>
        {p.pilares.map(pl => editPilar === pl.id ? <PilarEdit key={pl.id} pilar={pl} close={() => setEditPilar('')} /> : <details key={pl.id} className="plan-obj" open>
          <summary><span className="plan-obj-dot" style={{ background: pl.color }} /><strong>{pl.nombre}</strong><small className="muted">{pl.iniciativas.length} hitos · {fmt(finLinea(p, plan, pl.id))}</small>
            <span className="plan-obj-actions"><button className="icon-btn material-symbols-outlined" aria-label={`Editar línea ${pl.nombre}`} onClick={e => { e.preventDefault(); setEditPilar(pl.id); }}>edit</button><button className="icon-btn material-symbols-outlined" aria-label={`Eliminar línea ${pl.nombre}`} onClick={e => { e.preventDefault(); setDelPilar(pl); }}>delete</button></span></summary>
          <ul>{pl.iniciativas.map(i => <li key={i.id}><Link href={`/proyectos/${p.id}/red`}>{i.codigo} · {i.nombre}</Link>{i.espera ? <em> (En espera)</em> : ''}</li>)}</ul>
        </details>)}
        <button className="text-button" onClick={() => setNewPilar(true)}>+ Línea de trabajo</button>
      </section>
      <section className="panel plan-section"><h3>Equipo del proyecto</h3>
        {p.perfiles.length ? <ul className="plan-perfiles">{p.perfiles.map(pe => {
          const { horas, cap, pct } = cargaPerfil(p, pe); const nivel = pct > 100 ? 'over' : pct > 80 ? 'warn' : 'ok';
          return <li key={pe.id} className="plan-perfil">
            <span className="plan-perfil-ini" aria-hidden="true">{pe.nombre.split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase()}</span>
            <div className="plan-perfil-main">
              <div className="plan-perfil-top"><strong>{pe.nombre}</strong><span className={`plan-perfil-pct ${nivel}`}>{pct > 998 ? 'Sin capacidad' : `${pct}% carga`}</span></div>
              <small className="muted">{pe.cantidad} {pe.cantidad === 1 ? 'persona' : 'personas'} · {pe.horasSemana} h/sem · {pe.dedicacion}% dedicación · <b>{hhDia(pe).toFixed(1)} HH/día</b></small>
              <div className="plan-perfil-bar" role="meter" aria-label={`Carga de ${pe.nombre}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(pct, 100)}><span className={nivel} style={{ width: `${Math.min(pct, 100)}%` }} /></div>
              <small className="muted">{Math.round(horas)} h asignadas de {Math.round(cap)} h disponibles hasta la fecha final</small>
            </div>
          </li>;
        })}</ul> : <p className="empty">Sin personas asignadas todavía. Define quiénes harán el trabajo.</p>}
        <p><Link className="text-button" href={`/proyectos/${p.id}/recursos`}>Gestionar equipo →</Link></p>
      </section>
    </div>
    {delPilar && <Confirm title="Eliminar línea de trabajo" message={`Se eliminarán ${delPilar.iniciativas.length} hitos y sus actividades.`} action={() => mutate('DELETE', `pilares/${delPilar.id}`)} close={() => setDelPilar(null)} />}
    {newPilar && <PilarForm close={() => setNewPilar(false)} />}
    {newMetrica && <Modal title="Nueva métrica" close={() => setNewMetrica(false)}><MetricaForm onSave={async body => { if (await mutate('POST', 'metricas', { proyectoId: p.id, ...body })) setNewMetrica(false); }} onCancel={() => setNewMetrica(false)} /></Modal>}
    {delMetrica && <Confirm title="Eliminar métrica" message={`Se eliminará la métrica “${delMetrica.nombre}”.`} action={() => mutate('DELETE', `metricas/${delMetrica.id}`)} close={() => setDelMetrica(null)} />}
    <p className="muted plan-hint">{inis.length} hitos en {p.pilares.length} líneas de trabajo</p>
  </div>;
}


function MetricaCard({ m, onEdit, onDelete }: { m: Metrica; onEdit: () => void; onDelete: () => void }) {
  const [open, setOpen] = useState(false);
  const vinc = m.vinculo.replace(/^[A-Z]+\d+\s*:\s*/, '');
  const days = m.fechaMeta ? Math.ceil((new Date(m.fechaMeta).getTime() - Date.now()) / 86400000) : null;
  return <div className="metrica-card">
    <div className="metrica-card-top"><strong className="metrica-nombre">{m.nombre}</strong>{m.unidad && <span className="metrica-unidad">{m.unidad}</span>}
      <span className="metrica-card-actions"><button className="icon-btn material-symbols-outlined" aria-label={`Editar métrica ${m.nombre}`} onClick={onEdit}>edit</button><button className="icon-btn material-symbols-outlined" aria-label={`Eliminar métrica ${m.nombre}`} onClick={onDelete}>delete</button></span></div>
    {vinc && <p className="metrica-vinculo" title={m.vinculo}>{vinc}</p>}
    {m.definicion && <p className={`metrica-definicion ${open ? 'open' : ''}`}>{m.definicion}{m.definicion.length > 120 && <button type="button" className="text-button metrica-toggle" onClick={() => setOpen(!open)}>{open ? 'Ver menos' : 'Ver más'}</button>}</p>}
    <div className="metrica-strip">
      <span className="metrica-cell"><small>Línea base</small><strong>{m.lineaBase || '—'}</strong>{m.fechaLineaBase && <small className="muted">{fmtDay(m.fechaLineaBase.slice(0, 10))}</small>}</span>
      <span className="material-symbols-outlined metrica-arrow" aria-hidden="true">arrow_forward</span>
      <span className="metrica-cell"><small>Meta</small><strong>{m.meta || '—'}</strong>{m.fechaMeta && <small className="muted">{fmtDay(m.fechaMeta.slice(0, 10))}</small>}</span>
      {days !== null && (days < 0 ? <span className="metrica-badge vencida">Vencida</span> : <span className={`metrica-badge ${days <= 30 ? 'pronta' : ''}`}>en {days} días</span>)}
    </div>
  </div>;
}

function MetricaForm({ initial, onSave, onCancel }: { initial?: Metrica; onSave: (body: Body) => Promise<void>; onCancel?: () => void }) {
  return <form className="metrica-form" onSubmit={async e => { e.preventDefault(); const f = e.currentTarget; const d = new FormData(f);
    const nombre = String(d.get('nombre')).trim(); const meta = String(d.get('meta')).trim(); if (!nombre || !meta) return;
    await onSave({ nombre, meta, unidad: String(d.get('unidad') ?? ''), vinculo: String(d.get('vinculo') ?? ''), definicion: String(d.get('definicion') ?? ''), lineaBase: String(d.get('lineaBase') ?? ''), fechaLineaBase: d.get('fechaLineaBase') ? `${d.get('fechaLineaBase')}T00:00:00Z` : null, fechaMeta: d.get('fechaMeta') ? `${d.get('fechaMeta')}T00:00:00Z` : null });
    if (!initial) f.reset(); }}>
    <div className="metrica-grid">
      <label><span>Indicador *</span><input name="nombre" aria-label="Indicador" defaultValue={initial?.nombre ?? ''} required maxLength={500} /></label>
      <label><span>Actividad, producto o resultado vinculado</span><input name="vinculo" aria-label="Vínculo" defaultValue={initial?.vinculo ?? ''} maxLength={500} /></label>
      <label className="metrica-def"><span>Definición y cálculo</span><textarea name="definicion" aria-label="Definición y cálculo" rows={2} defaultValue={initial?.definicion ?? ''} maxLength={2000} /></label>
      <label><span>Unidad</span><input name="unidad" aria-label="Unidad" defaultValue={initial?.unidad ?? ''} maxLength={50} /></label>
      <label><span>Línea base</span><input name="lineaBase" aria-label="Línea base de la métrica" defaultValue={initial?.lineaBase ?? ''} maxLength={200} /></label>
      <label><span>Fecha línea base</span><input name="fechaLineaBase" aria-label="Fecha línea base" type="date" defaultValue={initial?.fechaLineaBase?.slice(0, 10) ?? ''} /></label>
      <label><span>Meta *</span><input name="meta" aria-label="Meta" defaultValue={initial?.meta ?? ''} required maxLength={500} /></label>
      <label><span>Fecha meta</span><input name="fechaMeta" aria-label="Fecha meta" type="date" defaultValue={initial?.fechaMeta?.slice(0, 10) ?? ''} /></label>
    </div>
    <div className="metrica-form-actions"><button className="primary" aria-label={initial ? 'Guardar métrica' : 'Agregar métrica'}>{initial ? 'Guardar' : 'Agregar'}</button>{onCancel && <button type="button" className="text-button" onClick={onCancel}>Cancelar</button>}</div>
  </form>;
}
