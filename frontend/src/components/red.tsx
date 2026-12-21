'use client';
import { useEffect, useState } from 'react';
import { usePlanner } from '@/lib/store';
import { Iniciativa, iniciativas } from '@/lib/types';
import { precedenceDepth, fmtDay } from '@/lib/presentation';
import { schedule } from '@/lib/schedule';
import { PilarEdit } from './forms';

const COL_W = 236, COL_GAP = 64, CARD_H = 78, CARD_GAP = 10, LANE_LABEL = 190, LANE_PAD = 14;

export function Red() {
  const p = usePlanner(s => s.proyectoActivo)!; const personas = usePlanner(s => s.personas); const mutate = usePlanner(s => s.mutate); const notify = usePlanner(s => s.notify);
  const [sel, setSel] = useState<string>('');
  const [hover, setHover] = useState<string>('');
  const [connecting, setConnecting] = useState<null | 'pick' | string>(null);
  const [editLane, setEditLane] = useState('');
  const [focusName, setFocusName] = useState(false);
  const inis = iniciativas(p); const plan = schedule(p, personas);
  const depth = precedenceDepth(inis.map(i => i.id), p.conexiones);
  const maxLevel = Math.max(0, ...inis.map(i => depth.get(i.id) ?? 0));
  const pos = new Map<string, { x: number; y: number }>();
  const lanes = p.pilares.map(pilar => {
    const rows = pilar.iniciativas;
    const byLvl = new Map<number, Iniciativa[]>();
    for (const i of rows) { const l = depth.get(i.id) ?? 0; const arr = byLvl.get(l) ?? []; arr.push(i); byLvl.set(l, arr); }
    return { pilar, byLvl, max: Math.max(0, ...rows.map(i => byLvl.get(depth.get(i.id) ?? 0)!.length)) };
  });
  let laneY = LANE_PAD;
  const laneTops = new Map<string, { y: number; h: number }>();
  for (const lane of lanes) {
    const h = Math.max(1, lane.max) * (CARD_H + CARD_GAP) + LANE_PAD;
    laneTops.set(lane.pilar.id, { y: laneY, h });
    lane.byLvl.forEach((rows, lvl) => rows.forEach((i, n) => pos.set(i.id, { x: LANE_LABEL + lvl * (COL_W + COL_GAP), y: laneY + LANE_PAD / 2 + n * (CARD_H + CARD_GAP) })));
    laneY += h + LANE_PAD;
  }
  const width = LANE_LABEL + (maxLevel + 1) * (COL_W + COL_GAP);
  const height = laneY;
  const selRow = inis.find(i => i.id === sel);
  const arrow = (x1: number, y1: number, x2: number, y2: number) => `M ${x1} ${y1} C ${x1 + 56} ${y1}, ${x2 - 56} ${y2}, ${x2} ${y2}`;
  const chain = new Set<string>();
  if (hover) { chain.add(hover); for (const c of p.conexiones) { if (c.fromIniciativaId === hover || c.toIniciativaId === hover) { chain.add(c.fromIniciativaId); chain.add(c.toIniciativaId); } } }
  useEffect(() => { if (focusName) setFocusName(false); }, [focusName]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setConnecting(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const addLinked = async (i: Iniciativa, dir: 'next' | 'prev') => {
    const before = new Set(inis.map(x => x.id));
    if (!await mutate('POST', 'iniciativas', { pilarId: i.pilarId, nombre: 'Nuevo hito', perfilId: i.perfilId ?? null, start: p.fechaLimite, end: p.fechaLimite })) { notify('No se pudo crear el hito'); return; }
    const nuevo = iniciativas(usePlanner.getState().proyectoActivo!).find(x => !before.has(x.id));
    if (!nuevo) return;
    const cok = await mutate('POST', 'conexiones', dir === 'next'
      ? { proyectoId: p.id, fromIniciativaId: i.id, toIniciativaId: nuevo.id }
      : { proyectoId: p.id, fromIniciativaId: nuevo.id, toIniciativaId: i.id });
    if (!cok) { await mutate('DELETE', `iniciativas/${nuevo.id}`); notify('No se pudo crear la dependencia (ciclo)'); return; }
    setSel(nuevo.id); setFocusName(true);
  };
  const clickCard = (i: Iniciativa) => {
    if (connecting === null) { setSel(sel === i.id ? '' : i.id); return; }
    if (connecting === 'pick') { setConnecting(i.id); return; }
    if (connecting === i.id) { setConnecting('pick'); return; }
    void mutate('POST', 'conexiones', { proyectoId: p.id, fromIniciativaId: connecting, toIniciativaId: i.id }).then(ok => { if (!ok) notify('No se pudo crear la dependencia (ciclo)'); });
    setConnecting(null);
  };
  return <div className="red-wrap">
    <div className="red-toolbar">
      <button className="g2-pill" onClick={() => { if (!p.pilares.length) return; void mutate('POST', 'iniciativas', { pilarId: selRow?.pilarId ?? p.pilares[0].id, nombre: 'Nuevo hito', start: p.fechaLimite, end: p.fechaLimite }); }}><span className="material-symbols-outlined" aria-hidden="true">add</span>Hito</button>
      <button className={`g2-pill ${connecting !== null ? 'on' : ''}`} aria-pressed={connecting !== null} disabled={inis.length < 2} onClick={() => setConnecting(c => c === null ? 'pick' : null)}><span className="material-symbols-outlined" aria-hidden="true">link</span>{connecting === 'pick' ? 'Elige el origen… (Esc)' : connecting !== null ? 'Elige el destino… (Esc)' : 'Conectar'}</button>
      <span className="red-legend muted"><i className="red-lg ext" /> Externo · <i className="red-lg esp" /> En espera · clic en un hito para editarlo</span>
    </div>
    <div className="red-scroll"><div className="red-board" role="list" aria-label="Red de hitos" style={{ minWidth: width, height }}>
      {lanes.map(lane => { const t = laneTops.get(lane.pilar.id)!;
        return <div key={lane.pilar.id}>
          <div className="red-lane" style={{ top: t.y, height: t.h, width: width - 16 }} />
          <div className="red-lane-label" style={{ top: t.y + LANE_PAD / 2, width: LANE_LABEL - 12 }}><span className="red-group-dot" style={{ background: lane.pilar.color }} />{lane.pilar.nombre}
            <button className="icon-btn material-symbols-outlined red-lane-edit" aria-label={`Editar línea ${lane.pilar.nombre}`} onClick={() => setEditLane(editLane === lane.pilar.id ? '' : lane.pilar.id)}>edit</button>
            <button className="red-add" aria-label={`Agregar hito en ${lane.pilar.nombre}`} onClick={() => void mutate('POST', 'iniciativas', { pilarId: lane.pilar.id, nombre: 'Nuevo hito', start: p.fechaLimite, end: p.fechaLimite })}>+</button></div>
          {editLane === lane.pilar.id && <div className="red-pilar-edit" style={{ top: t.y + LANE_PAD / 2 + 24 }}><PilarEdit pilar={lane.pilar} close={() => setEditLane('')} /></div>}
        </div>; })}
      <svg className="red-edges" width={width} height={height} aria-hidden="true">
        <defs><marker id="red-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#94a3b8" /></marker></defs>
        {p.conexiones.map(c => { const a = pos.get(c.fromIniciativaId); const b = pos.get(c.toIniciativaId); if (!a || !b) return null;
          const hot = hover && (c.fromIniciativaId === hover || c.toIniciativaId === hover);
          return <path key={c.id} d={arrow(a.x + COL_W, a.y + CARD_H / 2, b.x, b.y + CARD_H / 2)} className={`red-edge ${hot ? 'hot' : ''}`} opacity={hover && !hot ? 0.15 : 0.9} markerEnd="url(#red-arrow)" />; })}
      </svg>
      {inis.map(i => { const q = pos.get(i.id); if (!q) return null; const fechas = plan.hitos[i.id]; const pilar = p.pilares.find(pl => pl.id === i.pilarId);
        return <div key={i.id} role="listitem" className="red-card-wrap" style={{ position: 'absolute', left: q.x, top: q.y, width: COL_W, height: CARD_H }} onMouseEnter={() => setHover(i.id)} onMouseLeave={() => setHover('')}>
          <button className={`red-card ${sel === i.id ? 'sel' : ''} ${i.externo ? 'ext' : ''} ${connecting === i.id ? 'src' : ''}`} style={{ borderTopColor: pilar?.color }}
            onClick={() => clickCard(i)} aria-pressed={sel === i.id}>
            <span className="red-card-code">{i.codigo}{i.espera ? <em className="red-espera">En espera</em> : ''}{i.externo ? <em className="red-ext">Externo</em> : ''}</span>
            <span className="red-card-name">{i.nombre}</span>
            {fechas && <span className="red-card-dates">{fmtDay(fechas.start.slice(0, 10))} → {fmtDay(fechas.end.slice(0, 10))}</span>}
          </button>
          <button className="red-handle left" aria-label={`Agregar hito predecesor de ${i.nombre}`} onClick={e => { e.stopPropagation(); void addLinked(i, 'prev'); }} onMouseDown={e => e.stopPropagation()}>+</button>
          <button className="red-handle right" aria-label={`Agregar hito sucesor de ${i.nombre}`} onClick={e => { e.stopPropagation(); void addLinked(i, 'next'); }} onMouseDown={e => e.stopPropagation()}>+</button>
        </div>; })}
      {!inis.length && <p className="empty" style={{ position: 'absolute', left: LANE_LABEL, top: 40 }}>Sin hitos todavía. Crea uno desde el botón superior.</p>}
    </div></div>
    {selRow && <aside className="red-panel panel" aria-label={`Hito ${selRow.nombre}`}>
      <div className="red-panel-head"><strong>{selRow.codigo}</strong><span className="red-panel-name">{selRow.nombre}</span><button className="icon-btn material-symbols-outlined" aria-label="Cerrar panel" onClick={() => setSel('')}>close</button></div>
      <h4>General</h4>
      <label className="drawer-field"><span>Nombre</span><input aria-label="Nombre del hito" autoFocus={focusName} defaultValue={selRow.nombre} key={selRow.id} onBlur={e => { const v = e.target.value.trim(); if (v && v !== selRow.nombre) void mutate('PATCH', `iniciativas/${selRow.id}`, { nombre: v }); }} /></label>
      <label className="drawer-field"><span>Línea de trabajo</span><select aria-label="Línea de trabajo del hito" value={selRow.pilarId} onChange={e => void mutate('PATCH', `iniciativas/${selRow.id}`, { pilarId: e.target.value })}>{p.pilares.map(pl => <option key={pl.id} value={pl.id}>{pl.nombre}</option>)}</select></label>
      <label className="drawer-field"><span>Responsable sugerido</span><select aria-label="Responsable sugerido" value={selRow.perfilId ?? ''} onChange={e => void mutate('PATCH', `iniciativas/${selRow.id}`, { perfilId: e.target.value || null })}><option value="">Sin asignar</option>{p.perfiles.map(pe => <option key={pe.id} value={pe.id}>{pe.nombre}</option>)}</select></label>
      <h4>Dependencias</h4>
      {p.conexiones.filter(c => c.toIniciativaId === selRow.id).map(c => { const pre = inis.find(x => x.id === c.fromIniciativaId);
        return <div key={c.id} className="red-dep"><span>{pre?.codigo} · {pre?.nombre}</span>
          <input type="number" min={0} className="dep-holgura" title="Holgura (días)" aria-label={`Holgura desde ${pre?.nombre ?? 'hito'}`} defaultValue={c.holgura ?? 0} onBlur={e => { const v = Number(e.target.value); if (v >= 0 && v !== c.holgura) void mutate('PATCH', `conexiones/${c.id}`, { holgura: v }); }} />
          <button className="icon-btn" aria-label={`Quitar dependencia de ${pre?.nombre ?? 'hito'}`} onClick={() => void mutate('DELETE', `conexiones/${c.id}`)}>×</button></div>; })}
      <select aria-label="Agregar dependencia" value="" onChange={e => { if (e.target.value) void mutate('POST', 'conexiones', { proyectoId: p.id, fromIniciativaId: e.target.value, toIniciativaId: selRow.id }); }}>
        <option value="">+ Depende de…</option>{inis.filter(i => i.id !== selRow.id && !p.conexiones.some(c => c.fromIniciativaId === i.id && c.toIniciativaId === selRow.id)).map(i => <option key={i.id} value={i.id}>{i.codigo} · {i.nombre}</option>)}</select>
      <h4>Estado</h4>
      <label className="drawer-field"><span>Orden (prioridad)</span><input type="number" aria-label="Orden del hito" defaultValue={selRow.orden ?? 0} key={`ord${selRow.id}`} onBlur={e => { const v = Number(e.target.value); if (v !== (selRow.orden ?? 0)) void mutate('PATCH', `iniciativas/${selRow.id}`, { orden: v }); }} /></label>
      <label className="check"><input type="checkbox" aria-label="Hito externo" checked={!!selRow.externo} onChange={e => void mutate('PATCH', `iniciativas/${selRow.id}`, { externo: e.target.checked })} /><span>Externo (fuera del alcance)</span></label>
      <label className="check red-espera-toggle"><input type="checkbox" aria-label="En espera" checked={!!selRow.espera} onChange={e => void mutate('PATCH', `iniciativas/${selRow.id}`, { espera: e.target.checked ? 'En espera' : null, esperaHasta: e.target.checked ? selRow.esperaHasta ?? null : null })} /><span>En espera</span></label>
      {selRow.espera != null && <>
        <label className="drawer-field"><span>Motivo</span><input aria-label="Motivo de la espera" defaultValue={selRow.espera} onBlur={e => { const v = e.target.value.trim(); if (v !== selRow.espera) void mutate('PATCH', `iniciativas/${selRow.id}`, { espera: v || null }); }} /></label>
        <label className="drawer-field"><span>Retoma estimada</span><input aria-label="Fecha de retoma" type="date" defaultValue={selRow.esperaHasta?.slice(0, 10) ?? ''} onBlur={e => void mutate('PATCH', `iniciativas/${selRow.id}`, { esperaHasta: e.target.value ? `${e.target.value}T00:00:00Z` : null })} /></label>
      </>}
      <button className="text-button" onClick={() => { void mutate('DELETE', `iniciativas/${selRow.id}`); setSel(''); }}>Eliminar hito</button>
    </aside>}
  </div>;
}
