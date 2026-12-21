'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { usePlanner } from '@/lib/store';
import { Iniciativa, Tarea, iniciativas } from '@/lib/types';
import { asignacionesEfectivas, cambioEstado, cierreBloque, disponibilidad, schedule } from '@/lib/schedule';
import { fmtDay } from '@/lib/presentation';
import { tareaProgress } from '@/lib/domain';

export function Actividades() {
  const p = usePlanner(s => s.proyectoActivo)!; const personas = usePlanner(s => s.personas); const mutate = usePlanner(s => s.mutate);
  const inis = iniciativas(p); const [vista, setVista] = useState<'hito' | 'avanzar'>('hito');
  const [sel, setSel] = useState<string>(inis[0]?.id ?? '');
  const [open, setOpen] = useState<string>(''); const [busy, setBusy] = useState(false);
  const [q, setQ] = useState(''); const [menuFor, setMenuFor] = useState(''); const [menuPos, setMenuPos] = useState({ x: 0, y: 0, up: false }); const [adding, setAdding] = useState(false); const [addPersona, setAddPersona] = useState(''); const [addHoras, setAddHoras] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  useEffect(() => { const onKey = (e: KeyboardEvent) => { if (e.key === '/' && !(e.target as HTMLElement).closest('input,textarea,select')) { e.preventDefault(); searchRef.current?.focus(); } };
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey); }, []);
  useEffect(() => { if (!menuFor) return; const close = (e: MouseEvent) => { if (!(e.target as HTMLElement).closest('.act-estado-menu')) setMenuFor(''); }; const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenuFor(''); };
    document.addEventListener('mousedown', close); document.addEventListener('keydown', key); return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', key); }; }, [menuFor]);
  const plan = schedule(p, personas); const dispo = disponibilidad(p);
  const matches = (t: Tarea) => !q.trim() || t.titulo.toLowerCase().includes(q.trim().toLowerCase());
  const row = inis.find(i => i.id === sel);
  const openT = open ? row?.tareas.find(t => t.id === open) ?? inis.flatMap(i => i.tareas).find(t => t.id === open) : undefined;
  const openIni = openT ? inis.find(i => i.tareas.some(t => t.id === openT.id)) : undefined;
  const depMotivos = (t: Tarea) => (dispo[t.id]?.motivos ?? []).filter(m => m.startsWith('Espera a:') || m.startsWith('Espera al hito:'));
  const setEstado = (t: Tarea, estado: 'Pendiente' | 'En_curso' | 'Hecha') => {
    const i = inis.find(x => x.tareas.some(tt => tt.id === t.id)); if (!i) return;
    const { patch, registros } = cambioEstado(p, i, t, estado);
    void (async () => { await mutate('PATCH', `tareas/${t.id}`, patch); for (const r of registros) await mutate('PUT', 'registros', r); })();
    setMenuFor('');
  };
  const chip = (t: Tarea) => { const d = dispo[t.id]; if (!d) return null;
    const cls = d.estado === 'hecha' ? 'complete' : d.estado === 'bloqueada' ? 'blocked' : d.estado === 'en_curso' ? 'encurso' : 'active';
    const label = d.estado === 'hecha' ? 'Hecha' : d.estado === 'bloqueada' ? 'Bloqueada' : d.estado === 'en_curso' ? 'En curso' : 'Disponible';
    const ignora = depMotivos(t).length > 0;
    const opts: { k: 'Pendiente' | 'En_curso' | 'Hecha'; label: string; icon: string; cls: string; desc: string; on: boolean }[] = [
      { k: 'Pendiente', label: 'Disponible', icon: 'play_circle', cls: 'active', desc: ignora ? 'Ignora dependencias pendientes' : 'Lista para empezar', on: d.estado === 'disponible' },
      { k: 'En_curso', label: 'En curso', icon: 'autorenew', cls: 'encurso', desc: ignora ? 'Ignora dependencias pendientes' : 'Se está trabajando', on: d.estado === 'en_curso' },
      { k: 'Hecha', label: 'Hecha', icon: 'check_circle', cls: 'complete', desc: 'Terminada', on: d.estado === 'hecha' },
    ];
    return <span className="act-estado-menu" onClick={e => e.stopPropagation()} onKeyDown={e => { e.stopPropagation(); if (e.key === 'Escape') setMenuFor(''); }}>
      <button type="button" className={`status ${cls} act-chip-btn`} aria-haspopup="menu" aria-expanded={menuFor === t.id} aria-label={`Cambiar estado de ${t.titulo}`} title={d.motivos.join(' · ')}
        onClick={e => { const r = e.currentTarget.getBoundingClientRect(); setMenuPos({ x: Math.min(r.left, innerWidth - 268), y: r.bottom + 260 > innerHeight ? Math.max(8, r.top - 6) : r.bottom + 6, up: r.bottom + 260 > innerHeight }); setMenuFor(menuFor === t.id ? '' : t.id); }}>
        {t.desbloqueada && ignora && <span className="material-symbols-outlined act-unlock" aria-hidden="true">lock_open</span>}{label}<span className="material-symbols-outlined act-chip-caret" aria-hidden="true">expand_more</span></button>
      {menuFor === t.id && <>
        <span className="act-menu-backdrop" onClick={() => setMenuFor('')} onWheel={() => setMenuFor('')} />
        <span className={`act-menu ${menuPos.up ? 'up' : ''}`} role="menu" aria-label={`Estado de ${t.titulo}`} style={{ left: menuPos.x, top: menuPos.y }}>
          <span className="act-menu-head">Cambiar estado</span>
          {opts.map(o => <button key={o.k} type="button" role="menuitem" className={o.on ? 'on' : ''} onClick={() => setEstado(t, o.k)}>
            <span className={`act-menu-ico ${o.cls} material-symbols-outlined`} aria-hidden="true">{o.icon}</span>
            <span className="act-menu-txt"><b>{o.label}</b><small>{o.desc}</small></span>
            {o.on && <span className="material-symbols-outlined act-menu-check" aria-hidden="true">check</span>}
          </button>)}
          {t.desbloqueada && <><span className="act-menu-sep" /><button type="button" role="menuitem" onClick={() => { void mutate('PATCH', `tareas/${t.id}`, { desbloqueada: false }); setMenuFor(''); }}>
            <span className="act-menu-ico blocked material-symbols-outlined" aria-hidden="true">lock</span>
            <span className="act-menu-txt"><b>Respetar dependencias</b><small>Vuelve a bloquear si falta algo previo</small></span></button></>}
        </span>
      </>}
    </span>; };
  const dot = (t: Tarea) => { const d = dispo[t.id]; const cls = d?.estado === 'hecha' ? 'complete' : d?.estado === 'bloqueada' ? 'blocked' : d?.estado === 'en_curso' ? 'encurso' : 'active'; return <i className={`act-dot ${cls}`} aria-hidden="true" />; };
  const chipsPerfil = (i: Iniciativa, t: Tarea) => asignacionesEfectivas(p, i, t).map((a, n) => <span key={n} className="act-pchip">{p.perfiles.find(pe => pe.id === a.perfilId)?.nombre ?? '?'} {a.horas}h</span>);
  const all = inis.flatMap(i => i.tareas.map(t => ({ i, t, d: dispo[t.id] }))).filter(x => matches(x.t));
  const libres = all.filter(x => x.d?.estado === 'disponible').sort((a, b) => (plan.actividades[a.t.id]?.start ?? '').localeCompare(plan.actividades[b.t.id]?.start ?? ''));
  const bloqueadas = all.filter(x => x.d?.estado === 'bloqueada');
  const hechas = all.filter(x => x.d?.estado === 'hecha').length;
  const curso = all.filter(x => x.d?.estado === 'en_curso').length;
  const pendientes = Math.round(all.filter(x => x.d?.estado !== 'hecha').reduce((a, x) => a + x.t.horas * (1 - tareaProgress(x.t) / 100), 0));
  const subCount = (t: Tarea) => { const done = t.subtareas.filter(s => s.done).length; return `${done}/${t.subtareas.length}`; };
  return <div className="act-wrap">
    <div className="act-topbar"><div className="segmented" role="group" aria-label="Vista de actividades">
      <button aria-pressed={vista === 'hito'} className={vista === 'hito' ? 'chosen' : ''} onClick={() => setVista('hito')}>Por hito</button>
      <button aria-pressed={vista === 'avanzar'} className={vista === 'avanzar' ? 'chosen' : ''} onClick={() => setVista('avanzar')}>¿Qué puedo avanzar?</button>
    </div>
      <input ref={searchRef} className="act-search" aria-label="Buscar actividad" placeholder="Buscar actividad…  ( / )" value={q} onChange={e => setQ(e.target.value)} />
      <div className="act-kpis"><span className="act-kpi">{all.length} actividades</span><span className="act-kpi ok">{libres.length} disponibles</span><span className="act-kpi neg">{bloqueadas.length} bloqueadas</span><span className="act-kpi encurso">{curso} en curso</span><span className="act-kpi">{hechas} hechas</span><span className="act-kpi">{pendientes} h pendientes</span></div>
    </div>
    {vista === 'avanzar' ? <div className="act-av">
      <section className="panel"><h3>Disponibles <small className="muted">{libres.length}</small></h3>
        {!libres.length && <p className="empty">Nada disponible ahora.</p>}
        <div className="act-avail">{libres.map(({ i, t }) => { const pl = p.pilares.find(x => x.id === i.pilarId); const fechas = plan.actividades[t.id];
          return <div key={t.id} className="act-avail-card" role="button" tabIndex={0} onClick={() => setOpen(t.id)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen(t.id); } }}>
            <span className="act-avail-top"><span className="material-symbols-outlined" aria-hidden="true">play_circle</span><strong>{t.titulo}</strong>{chip(t)}</span>
            <span className="act-avail-meta"><small><i className="plan-obj-dot" style={{ background: pl?.color }} />{i.codigo}</small>{t.horas > 0 && <small>{t.horas} HH</small>}</span>
            {chipsPerfil(i, t).length > 0 && <span className="act-avail-chips">{chipsPerfil(i, t)}</span>}
            {fechas && <small className="muted">{fechas.dias > 0 ? `${fechas.dias} días hábiles` : 'Hito'}{t.horas > 0 ? ` · ${t.horas} HH` : ''}</small>}
          </div>; })}</div>
      </section>
      <section className="panel"><h3>Bloqueadas <small className="muted">{bloqueadas.length}</small></h3>
        {!bloqueadas.length && <p className="empty">Nada bloqueado.</p>}
        <div className="act-avail">{bloqueadas.map(({ i, t, d }) => { const pl = p.pilares.find(x => x.id === i.pilarId);
          return <div key={t.id} className="act-avail-card blocked" role="button" tabIndex={0} onClick={() => setOpen(t.id)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen(t.id); } }}>
            <span className="act-avail-top"><span className="material-symbols-outlined" aria-hidden="true">lock</span><strong>{t.titulo}</strong>{chip(t)}</span>
            <span className="act-avail-meta"><small><i className="plan-obj-dot" style={{ background: pl?.color }} />{i.codigo}</small>{t.horas > 0 && <small>{t.horas} HH</small>}</span>
            <span className="act-avail-chips">{d?.motivos.map((m, n) => <span key={n} className="act-mot-chip">{m}</span>)}</span>
          </div>; })}</div>
      </section>
    </div> : <div className="act-body">
      <nav className="act-hitos" aria-label="Hitos">
        {p.pilares.map(pl => pl.iniciativas.length ? <div key={pl.id} className="act-group">
          <div className="act-group-name"><span className="plan-obj-dot" style={{ background: pl.color }} />{pl.nombre}</div>
          {pl.iniciativas.map(i => { const visibles = i.tareas.filter(matches).length; const horas = i.tareas.reduce((a, t) => a + t.horas, 0);
            return <button key={i.id} className={`act-hito ${sel === i.id ? 'sel' : ''} ${q.trim() && !visibles ? 'dim' : ''}`} style={{ borderLeftColor: pl.color }} onClick={() => setSel(i.id)}>
              <span className="act-hito-l1"><span className="act-hito-code">{i.codigo}</span><span className="act-hito-name">{i.nombre}</span>{i.espera && <em className="red-espera">En espera</em>}{i.externo && <em className="red-ext">Externo</em>}</span>
              <span className="act-hito-sub muted">{i.tareas.length ? `${i.tareas.filter(matches).length}/${i.tareas.length} actividades · ${horas} h` : 'Sin actividades'}</span>
              <span className="act-hito-bar"><i style={{ width: `${i.progress}%` }} /></span>
            </button>; })}
        </div> : null)}
      </nav>
      <section className="panel act-detail" aria-label={row ? `Actividades de ${row.nombre}` : 'Actividades'}>
        {!row ? <p className="empty">Selecciona un hito.</p> : <>
          <div className="act-head">
            <span className="act-head-line"><i className="plan-obj-dot" style={{ background: p.pilares.find(x => x.id === row.pilarId)?.color }} />{p.pilares.find(x => x.id === row.pilarId)?.nombre}</span>
            <div className="act-head-main"><h3>{row.codigo} · {row.nombre}{row.externo ? <em className="red-espera">Externo</em> : ''}</h3>
              <button className="primary" onClick={() => setAdding(!adding)} aria-expanded={adding}><span className="material-symbols-outlined" aria-hidden="true">add</span>Actividad</button></div>
            <div className="act-head-meta muted">
              {plan.hitos[row.id] && <span>{fmtDay(plan.hitos[row.id].start.slice(0, 10))} → {fmtDay(plan.hitos[row.id].end.slice(0, 10))}</span>}
              <span>{row.tareas.reduce((a, t) => a + t.horas, 0)} h</span>
              {row.perfilId && <span>Perfil sugerido: {p.perfiles.find(pe => pe.id === row.perfilId)?.nombre ?? '—'}</span>}
            </div>
            <div className="plan-perfil-bar" role="meter" aria-label={`Avance de ${row.nombre}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={row.progress}><span className="ok" style={{ width: `${row.progress}%` }} /></div>
          </div>
          {adding && <form className="inline-form act-add" onSubmit={async e => { e.preventDefault(); const f = e.currentTarget; const d = new FormData(f); const titulo = String(d.get('titulo')).trim(); if (!titulo) return; if (await mutate('POST', 'tareas', { iniciativaId: row.id, titulo, horas: Number(d.get('horas') ?? 0) })) { f.reset(); setAdding(false); } }}>
            <input name="titulo" aria-label="Nueva actividad" placeholder="Nueva actividad…" required maxLength={500} autoFocus /><input name="horas" type="number" min={0} aria-label="Horas" placeholder="Horas" /><button className="primary" aria-label="Agregar actividad">Agregar</button>
          </form>}
          {cierreBloque(row, p.relaciones) && row.tareas.length > 0 && <p className="plan-alert" role="alert">{cierreBloque(row, p.relaciones)}</p>}
          {!row.tareas.length ? <div className="metricas-empty"><span className="material-symbols-outlined" aria-hidden="true">checklist</span><p>Sin actividades todavía.</p><button className="primary" onClick={() => setAdding(true)}>+ Actividad</button></div>
          : <table className="act-table"><thead><tr><th>Estado</th><th>Actividad</th><th>Personas</th><th>Horas</th><th>Duración</th><th>Tareas</th></tr></thead>
            <tbody>{row.tareas.filter(matches).map(t => { const fechas = plan.actividades[t.id]; const hecha = dispo[t.id]?.estado === 'hecha';
            return <tr key={t.id} className={`act-row ${hecha ? 'hecha' : ''}`} onClick={() => setOpen(t.id)} tabIndex={0} role="button" aria-label={`Abrir ${t.titulo}`}
              onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen(t.id); } }}>
              <td><span className="act-estado">{dot(t)}{chip(t)}</span></td>
              <td className="act-title">{t.titulo}{t.externa ? <em className="red-ext">Externa</em> : ''}{t.esHito ? <em className="red-ext">Sub-hito</em> : ''}</td>
              <td className="act-chips">{chipsPerfil(row, t)}</td>
              <td className="muted act-num">{t.horas > 0 ? `${t.horas} HH` : ''}</td>
              <td className="act-dates">{fechas ? (fechas.dias > 0 ? `${fechas.dias} días hábiles` : 'Hito') : '—'}</td>
              <td className="act-sub">{t.subtareas.length ? <><span>{subCount(t)}</span><i className="act-sub-bar"><b style={{ width: `${tareaProgress(t)}%` }} /></i></> : <span className="muted">—</span>}</td>
            </tr>; })}</tbody></table>}
        </>}
      </section>
    </div>}
    {openT && openIni && <div className="drawer-overlay" onClick={() => setOpen('')}>
      <aside className="drawer panel" role="dialog" aria-label={`Actividad ${openT.titulo}`} onClick={e => e.stopPropagation()}>
        <div className="drawer-header"><span className="card-code">{openIni.codigo}</span><strong className="drawer-title-read">{openT.titulo}</strong>{chip(openT)}
          <button className="icon-btn material-symbols-outlined" aria-label="Cerrar" onClick={() => setOpen('')}>close</button></div>
        <div className="drawer-content">
          <h4>General</h4>
          <label className="drawer-field"><span>Título</span><input aria-label={`Título de ${openT.titulo}`} defaultValue={openT.titulo} key={openT.id} className="act-title" onBlur={e => { const v = e.target.value.trim(); if (v && v !== openT.titulo) void mutate('PATCH', `tareas/${openT.id}`, { titulo: v }); }} /></label>
          <div className="act-flags">
            <label className="check"><input type="checkbox" aria-label={`Externa ${openT.titulo}`} checked={!!openT.externa} onChange={e => void mutate('PATCH', `tareas/${openT.id}`, { externa: e.target.checked })} /><span>Externa</span></label>
            <label className="check"><input type="checkbox" aria-label={`Sub-hito ${openT.titulo}`} checked={!!openT.esHito} onChange={e => void mutate('PATCH', `tareas/${openT.id}`, { esHito: e.target.checked })} /><span>Sub-hito</span></label>
          </div>
          {openT.externa && <div className="drawer-grid">
            <label className="drawer-field"><span>Actor</span><input aria-label={`Actor de ${openT.titulo}`} defaultValue={openT.actor ?? ''} placeholder="ej. Infraestructura" onBlur={e => { const v = e.target.value.trim(); if (v !== (openT.actor ?? '')) void mutate('PATCH', `tareas/${openT.id}`, { actor: v || null }); }} /></label>
            <label className="drawer-field"><span>Días de espera</span><input type="number" min={0} aria-label={`Días de espera de ${openT.titulo}`} defaultValue={openT.diasEspera ?? 0} onBlur={e => { const v = Number(e.target.value); if (v >= 0 && v !== openT.diasEspera) void mutate('PATCH', `tareas/${openT.id}`, { diasEspera: v }); }} /></label>
          </div>}
          {!openT.externa && !openT.esHito && <>
            <h4>Personas y horas</h4>
            {!p.perfiles.some(pe => pe.personaId) ? <p className="muted" style={{ fontSize: 12 }}>Primero asigna personas al proyecto en <Link href={`/proyectos/${p.id}/recursos`}>Recursos</Link>.</p> : <div className="act-deps">
              {(openT.asignaciones ?? []).map(a => { const pe = p.perfiles.find(x => x.id === a.perfilId); return <div key={a.id} className="act-asig-row">
                <span className="act-asig-person"><strong>{pe?.nombre ?? 'Persona'}</strong>{pe?.persona?.rol && <small className="muted">{pe.persona.rol}</small>}</span>
                <input type="number" min={0} aria-label={`Horas de ${pe?.nombre ?? 'persona'} en ${openT.titulo}`} defaultValue={a.horas} key={a.id}
                  onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
                  onBlur={e => { const v = Number(e.target.value); if (v >= 0 && v !== a.horas) void mutate('PATCH', `asignaciones/${a.id}`, { horas: v }); }} />
                <button className="icon-btn" aria-label={`Quitar asignación de ${openT.titulo}`} onClick={() => void mutate('DELETE', `asignaciones/${a.id}`)}>×</button></div>; })}
              {p.perfiles.filter(pe => pe.personaId && !(openT.asignaciones ?? []).some(a => a.perfilId === pe.id)).length > 0 && <div className="act-asig-row act-asig-new">
                <select aria-label={`Agregar persona a ${openT.titulo}`} value={addPersona} onChange={e => setAddPersona(e.target.value)}><option value="">+ Persona…</option>{p.perfiles.filter(pe => pe.personaId && !(openT.asignaciones ?? []).some(a => a.perfilId === pe.id)).map(pe => <option key={pe.id} value={pe.id}>{pe.nombre}</option>)}</select>
                <input type="number" min={1} aria-label={`Horas de la nueva persona en ${openT.titulo}`} placeholder="h" value={addHoras} onChange={e => setAddHoras(e.target.value)} style={{ width: 60 }} />
                <button className="primary" disabled={!addPersona || Number(addHoras) <= 0} onClick={() => { void mutate('POST', 'asignaciones', { tareaId: openT.id, perfilId: addPersona, horas: Number(addHoras) }); setAddPersona(''); setAddHoras(''); }}>Agregar</button></div>}
              <small className="muted">Total: {(openT.asignaciones ?? []).reduce((x, a) => x + a.horas, 0)} h</small>
            </div>}
          </>}
          <h4>Dependencias</h4>
          <div className="act-deps">
            {p.relaciones.filter(r => r.toTareaId === openT.id).map(r => { const pre = openIni.tareas.find(x => x.id === r.fromTareaId);
              return <span key={r.id} className="dep-chip">{pre?.titulo ?? r.fromTareaId}
                <input type="number" min={0} className="dep-holgura" title="Holgura (días)" aria-label={`Holgura de ${pre?.titulo ?? 'actividad'}`} defaultValue={r.holgura ?? 0} onBlur={e => { const v = Number(e.target.value); if (v >= 0 && v !== r.holgura) void mutate('PATCH', `relaciones/${r.id}`, { holgura: v }); }} />
                <button className="icon-btn" aria-label={`Quitar dependencia de ${pre?.titulo ?? 'actividad'}`} onClick={() => void mutate('DELETE', `relaciones/${r.id}`)}>×</button></span>; })}
            <select aria-label={`Dependencia de ${openT.titulo}`} value="" onChange={e => { if (e.target.value) void mutate('POST', 'relaciones', { fromTareaId: e.target.value, toTareaId: openT.id }); }}><option value="">+ Depende de…</option>{openIni.tareas.filter(x => x.id !== openT.id && !p.relaciones.some(r => r.fromTareaId === x.id && r.toTareaId === openT.id)).map(x => <option key={x.id} value={x.id}>{x.titulo}</option>)}</select>
          </div>
          <h4>Espera / externa</h4>
          <div className="act-wait">
            <label className="check"><input type="checkbox" aria-label={`En espera ${openT.titulo}`} checked={!!openT.espera} onChange={e => void mutate('PATCH', `tareas/${openT.id}`, { espera: e.target.checked ? 'En espera' : null, esperaHasta: e.target.checked ? openT.esperaHasta ?? null : null })} /><span>En espera</span></label>
            {openT.espera != null && <div className="drawer-grid">
              <label className="drawer-field"><span>Motivo</span><input className="act-espera" aria-label={`Motivo de espera de ${openT.titulo}`} defaultValue={openT.espera} onBlur={e => { const v = e.target.value.trim(); if (v !== openT.espera) void mutate('PATCH', `tareas/${openT.id}`, { espera: v || null }); }} /></label>
              <label className="drawer-field"><span>Retoma</span><input type="date" aria-label={`Retoma de ${openT.titulo}`} defaultValue={openT.esperaHasta?.slice(0, 10) ?? ''} onBlur={e => void mutate('PATCH', `tareas/${openT.id}`, { esperaHasta: e.target.value ? `${e.target.value}T00:00:00Z` : null })} /></label>
            </div>}
          </div>
          <h4>Checklist <small className="muted">{Math.round(tareaProgress(openT))}%</small></h4>
          <div className="subtasks">{openT.subtareas.map(sub => <label className="check" key={sub.id}><input type="checkbox" aria-label={sub.titulo} checked={sub.done} disabled={busy} onChange={async e => { setBusy(true); await mutate('PATCH', `subtareas/${sub.id}`, { done: e.target.checked }); setBusy(false); }} /><span>{sub.titulo}</span><button className="icon-btn" aria-label={`Eliminar tarea ${sub.titulo}`} onClick={() => void mutate('DELETE', `subtareas/${sub.id}`)}>×</button></label>)}
            <form className="inline-form" onSubmit={async e => { e.preventDefault(); const f = e.currentTarget; const v = String(new FormData(f).get('titulo')).trim(); if (!v) return; setBusy(true); if (await mutate('POST', 'subtareas', { tareaId: openT.id, titulo: v })) f.reset(); setBusy(false); }}><input aria-label={`Nueva tarea de ${openT.titulo}`} name="titulo" placeholder="Añadir tarea…" required maxLength={500} /><button aria-label={`Agregar tarea a ${openT.titulo}`}>+</button></form></div>
          <button className="text-button" onClick={() => { void mutate('DELETE', `tareas/${openT.id}`); setOpen(''); }}>Eliminar actividad</button>
        </div>
      </aside>
    </div>}
  </div>;
}
