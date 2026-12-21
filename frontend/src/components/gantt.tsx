'use client';
import { useEffect, useRef, useState } from 'react';
import { usePlanner } from '@/lib/store';
import { Iniciativa } from '@/lib/types';
import { DAY_MS, DragMode, avatarColor, chainIds, conflictIds, dayMs, depPath, estadoLabels, filteredIniciativas, fmtDay, ganttGroups, ganttMilestones, initials, isWeekend, months, snapDay, type GroupBy, type GanttGroup, type Milestone as Ms } from '@/lib/presentation';
import { asignacionesEfectivas, finLinea, nivelar, rutaCritica, schedule } from '@/lib/schedule';
import { Tarea } from '@/lib/types';
import { DetailDrawer } from './drawer';

type Zoom = 'fit' | 'semana' | 'mes' | 'trimestre';
const PX_DAY: Record<Exclude<Zoom,'fit'>, number> = { semana: 12, mes: 4, trimestre: 1.4 };
const ROW_H = 36, GROUP_H = 30;
interface Layout { groups: { g: GanttGroup; y: number; miles: Ms[] }[]; itemY: Map<string, number>; actY: Map<string, number>; mileY: Map<string, number>; bodyH: number }

export function Gantt() {
  const p = usePlanner(s => s.proyectoActivo)!;
  const filters = usePlanner(s => s.filters);
  const setFilters = usePlanner(s => s.setFilters);
  const personas = usePlanner(s => s.personas);
  const filtered = filteredIniciativas(p, filters);
  const [zoom, setZoom] = useState<Zoom>('fit');
  const [vw, setVw] = useState(800);
  const [crit, setCrit] = useState(false);
  const [groupBy, setGroupBy] = useState<GroupBy>('pilar');
  const [selected, setSelected] = useState<string>();
  const [focus, setFocus] = useState<string>();
  const [isolate, setIsolate] = useState(false);
  const [legendPilar, setLegendPilar] = useState<string>();
  const chainUp = focus ? chainIds(focus, p.conexiones, 'up') : new Set<string>();
  const chainDown = focus ? chainIds(focus, p.conexiones, 'down') : new Set<string>();
  const [modo, setModo] = useState<'plan' | 'proy'>('plan');
  const plan = schedule(p, personas);
  const niv = modo === 'proy' ? nivelar(p) : null;
  const sched = (i: Iniciativa): Iniciativa => { const s = niv?.hitos[i.id] ?? plan.hitos[i.id]; return s ? { ...i, start: s.start, end: s.end } : i; };
  const rows = (isolate && focus ? filtered.filter(i => i.id === focus || chainUp.has(i.id) || chainDown.has(i.id)) : filtered).map(sched);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const base = p.lineasBase?.[0]?.snapshot;
  const wd = (a: number, b: number) => { let n = 0; for (let d = a; d <= b; d += DAY_MS) if (!isWeekend(d)) n++; return n; };
  const actSpan = (tid: string) => (modo === 'proy' ? niv?.actividades[tid] : plan.actividades[tid]);
  const [ownerOpen, setOwnerOpen] = useState(false);
  const [viewX, setViewX] = useState(0);
  const scroller = useRef<HTMLDivElement>(null);
  const lastTap = useRef<{ id: string; t: number } | null>(null);
  const drag = useRef<{ id: string; mode: DragMode; x0: number; moved: boolean } | null>(null);

  const groups = ganttGroups(p, rows, groupBy);
  const conflicts = conflictIds(p.conexiones, rows);
  const dates = rows.flatMap(i => [dayMs(i.start), dayMs(i.end)]);
  const today = snapDay(Date.now());
  const t0 = snapDay(Math.min(...dates, today) - 7 * DAY_MS);
  const t1 = snapDay(Math.max(...dates, dayMs(p.fechaLimite))) + DAY_MS;
  const totalDays = Math.max(7, Math.round((t1 - t0) / DAY_MS));
  const pxDay = zoom === 'fit' ? Math.min(120, Math.max(3, (vw - 170) / totalDays)) : PX_DAY[zoom];
  const width = totalDays * pxDay + Math.max(14 * pxDay, 160);
  const todayX = (today - t0) / DAY_MS * pxDay;
  const step = pxDay >= 22 ? 1 : pxDay >= 8 ? 7 : 30;
  const tickCount = Math.min(400, Math.ceil(totalDays / step));
  const x = (iso: string) => (snapDay(dayMs(iso)) - t0) / DAY_MS * pxDay;
  const isoWeek = (ms: number) => { const d = new Date(ms); const jan1 = Date.UTC(d.getUTCFullYear(), 0, 1); return Math.max(1, Math.ceil(((ms - jan1) / DAY_MS + new Date(jan1).getUTCDay() + 1) / 7)); };
  const critSet = crit ? rutaCritica(p, plan) : new Set<string>();
  const horasHito = (i: Iniciativa) => i.tareas.reduce((a, t) => a + t.horas, 0);
  const perfilesHito = (i: Iniciativa) => [...new Set(i.tareas.flatMap(t => asignacionesEfectivas(p, i, t).map(a => p.perfiles.find(pe => pe.id === a.perfilId)?.nombre).filter((x): x is string => !!x)))];
  const finX = x(p.fechaLimite) + pxDay; const iniReqX = plan.inicioRequerido ? x(plan.inicioRequerido) : null;
  const pillX = (v: number) => Math.min(Math.max(v, 55), width - 55);
  const ajustar = () => setZoom('fit');

  const layout: Layout = { groups: [], itemY: new Map(), actY: new Map(), mileY: new Map(), bodyH: 0 };
  let y = 0;
  for (const g of groups) {
    const miles = groupBy === 'pilar' ? ganttMilestones(p, plan, groupBy, g.key) : [];
    layout.groups.push({ g, y, miles });
    y += GROUP_H;
    if (!collapsed.has(g.key)) {
      for (const i of g.rows) { layout.itemY.set(i.id, y); y += ROW_H;
        if (expanded.has(i.id)) for (const t of i.tareas) { layout.actY.set(t.id, y); y += ROW_H; } }
      for (const m of miles) { layout.mileY.set(`${g.key}:${m.nombre}`, y); y += ROW_H; }
    }
  }
  if (groupBy !== 'pilar') {
    const miles = ganttMilestones(p, plan, groupBy);
    if (miles.length) {
      const g: GanttGroup = { key: '__hitos', nombre: 'Hitos', rows: [] };
      layout.groups.push({ g, y, miles });
      y += GROUP_H;
      if (!collapsed.has('__hitos')) for (const m of miles) { layout.mileY.set(`__hitos:${m.nombre}`, y); y += ROW_H; }
    }
  }
  layout.bodyH = y;

  useEffect(() => {
    const sc = scroller.current; if (!sc) return;
    const ro = new ResizeObserver(() => setVw(sc.clientWidth || 800));
    ro.observe(sc); setVw(sc.clientWidth || 800);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    const sc = scroller.current; if (!sc) return;
    const firstX = (Math.min(...dates, today) - t0) / DAY_MS * pxDay;
    sc.scrollTo({ left: Math.max(0, Math.min(firstX - 40, width - sc.clientWidth)) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pxDay]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const tag = (e.target as HTMLElement).tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || document.querySelector('.drawer-overlay')) return;
      setFocus(undefined);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  function onPointerDown(e: React.PointerEvent, i: Iniciativa, mode: DragMode) {
    if (e.button !== 0) return;
    drag.current = { id: i.id, mode, x0: e.clientX, moved: false };
    (e.currentTarget.closest('.g2-row') as HTMLElement)?.setPointerCapture?.(e.pointerId);
    e.preventDefault(); e.stopPropagation();
  }
  function onPointerUp() {
    const d = drag.current; drag.current = null;
    if (!d) return;
    const now = Date.now(); const last = lastTap.current;
    if (last?.id === d.id && now - last.t < 350) { lastTap.current = null; setFocus(d.id); setSelected(d.id); }
    else { lastTap.current = { id: d.id, t: now }; setFocus(f => f === d.id ? undefined : d.id); }
  }
  function scrollToToday() { scroller.current?.scrollTo({ left: Math.max(0, todayX - 200), behavior: 'smooth' }); }
  const toggle = (key: string) => setCollapsed(c => { const n = new Set(c); if (n.has(key)) n.delete(key); else n.add(key); return n; });
  const pick = (i: Iniciativa) => setFocus(f => f === i.id ? undefined : i.id);
  const focusIni = focus ? filtered.find(i => i.id === focus) : undefined;
  const owner = personas.find(pe => pe.id === filters.persona);
  const viewW = scroller.current?.clientWidth ?? 1400;

  const monthSegs: { label: string; x: number; w: number }[] = [];
  for (let m = new Date(t0); m.getTime() < t1; m = new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 1))) {
    const ms = Math.max(t0, m.getTime());
    const me = Math.min(t1, Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 1));
    const mn = m.toLocaleDateString('es', { month: 'long', timeZone: 'UTC' });
    const label = `${mn[0].toUpperCase()}${mn.slice(1)}${m.getUTCMonth() === 0 || m.getTime() <= t0 ? ` ${m.getUTCFullYear()}` : ''}`;
    monthSegs.push({ label, x: (ms - t0) / DAY_MS * pxDay, w: (me - ms) / DAY_MS * pxDay });
  }

  function barOf(i: Iniciativa) {
    const left = x(i.start); const w = Math.max(pxDay, Math.max(x(i.end), x(i.start)) - x(i.start) + pxDay);
    const hidden = !drag.current && (left > viewX + viewW + 200 || left + w < viewX - 200);
    const pilar = p.pilares.find(pl => pl.id === i.pilarId);
    const color = pilar?.color ?? '#64748b';
    const conflict = conflicts.has(i.id);
    const ghost = modo === 'proy' ? (base?.hitos[i.id] ?? plan.hitos[i.id]) : undefined;
    const delay = ghost && dayMs(i.end) > dayMs(ghost.end) ? wd(dayMs(ghost.end) + DAY_MS, dayMs(i.end)) : 0;
    return <div key={i.id} className="g2-row" style={{ top: layout.itemY.get(i.id), height: ROW_H }}
      onPointerUp={() => onPointerUp()} onPointerCancel={() => { drag.current = null; }}>
      {ghost !== undefined && <div className="g2-ghost" style={{ left: x(ghost.start), width: Math.max(pxDay, x(ghost.end) - x(ghost.start) + pxDay) }} />}
      {ghost !== undefined && delay > 0 && <span className="g2-delay" style={{ left: x(ghost.end) + pxDay, width: Math.max(pxDay, x(i.end) - x(ghost.end)) }}>+{delay} d</span>}
      {!hidden && <div className={`g2-bar ${selected === i.id ? 'selected' : ''} ${conflict ? 'conflict' : ''} ${focus ? (i.id === focus ? 'focus' : chainUp.has(i.id) ? 'up' : chainDown.has(i.id) ? 'down' : 'dim') : ''} ${crit ? (critSet.has(i.id) ? 'crit' : 'dim') : ''} ${legendPilar && i.pilarId !== legendPilar ? 'legdim' : ''}`} role="button" tabIndex={0}
        aria-label={`${i.codigo} ${i.nombre}`} data-testid={`gantt-bar-${i.id}`}
        style={{ left, width: w, background: `${color}22`, border: `1.5px solid ${conflict ? '#ef4444' : color}55` }}
        onKeyDown={e => { if (e.key === " ") { e.preventDefault(); pick(i); } else if (e.key === "Enter") { e.preventDefault(); setFocus(i.id); setSelected(i.id); } }}
        onPointerDown={e => onPointerDown(e, i, 'move')}>
        <div className="g2-fill" data-testid={`gantt-fill-${i.id}`} style={{ width: `${i.progress}%`, background: `${color}55` }} />
        {w >= 110 ? <span className="g2-bar-name">{i.nombre}</span> : <span className="g2-bar-name out">{i.nombre}</span>}
        {w >= 60 && <span className="g2-bar-pct">{Math.round(i.progress)}%</span>}
        <i className="g2-diamond" style={{ background: color }} aria-hidden="true" />
        <span className="gantt-tip" role="tooltip"><b>{i.nombre}</b><br />{pilar?.nombre ?? ''} · {estadoLabels[i.estado]}<br />{fmtDay(i.start)} → {fmtDay(i.end)} · {plan.hitos[i.id]?.dias ?? 0} días hábiles · {horasHito(i)} h<br />{perfilesHito(i).join(', ') || 'Sin asignar'} · {p.conexiones.filter(c => c.toIniciativaId === i.id).length} previas · {p.conexiones.filter(c => c.fromIniciativaId === i.id).length} siguientes</span>
      </div>}
    </div>;
  }

  function linkPath(c: { id: string; fromIniciativaId: string; toIniciativaId: string }) {
    const from = rows.find(r => r.id === c.fromIniciativaId); const to = rows.find(r => r.id === c.toIniciativaId);
    const y1 = layout.itemY.get(c.fromIniciativaId); const y2 = layout.itemY.get(c.toIniciativaId);
    if (!from || !to || y1 === undefined || y2 === undefined) return null;
    const x1 = x(from.end) + pxDay, x2 = x(to.start);
    const cy1 = y1 + ROW_H / 2, cy2 = y2 + ROW_H / 2;
    const bad = dayMs(to.start) < dayMs(from.end);
    let stroke = bad ? '#ef4444' : '#94a3b8', marker = bad ? 'url(#g2-ah-red)' : 'url(#g2-ah)', opacity = 0.9;
    if (focus) {
      const inUp = (id: string) => id === focus || chainUp.has(id);
      const inDown = (id: string) => id === focus || chainDown.has(id);
      if (inUp(c.fromIniciativaId) && inUp(c.toIniciativaId)) { stroke = '#c2415a'; marker = 'url(#g2-ah-up)'; }
      else if (inDown(c.fromIniciativaId) && inDown(c.toIniciativaId)) { stroke = '#2563b8'; marker = 'url(#g2-ah-down)'; }
      else opacity = 0.15;
    }
    if (legendPilar && (from.pilarId !== legendPilar || to.pilarId !== legendPilar)) opacity = 0.15;
    return <path key={c.id} data-testid={`connection-${c.fromIniciativaId}-${c.toIniciativaId}`} d={depPath(x1, cy1, x2, cy2, ROW_H)}
      stroke={stroke} strokeWidth="1.5" fill="none" strokeLinecap="round"
      markerEnd={marker} opacity={opacity} />;
  }

  return <div className={`g2 panel ${focus ? "has-focus" : ""}`}>
    <div className="g2-toolbar">
      <div className="g2-search"><span className="material-symbols-outlined" aria-hidden="true">search</span>
        <input type="search" aria-label="Filtrar hitos" placeholder="Filtrar hitos" value={filters.search} onChange={e => setFilters({ search: e.target.value })} /></div>
      <div className="g2-owner">
        <button className="g2-pill" aria-haspopup="true" aria-expanded={ownerOpen} onClick={() => setOwnerOpen(o => !o)}>
          <span className="material-symbols-outlined" aria-hidden="true">group</span>{owner ? owner.nombre : 'Responsable'}<span className="material-symbols-outlined" aria-hidden="true">expand_more</span></button>
        {ownerOpen && <div className="g2-pop" role="menu">
          <button role="menuitem" className={!filters.persona ? 'active' : ''} onClick={() => { setFilters({ persona: '' }); setOwnerOpen(false); }}><span className="avatar small">–</span>Toda persona</button>
          {personas.map(pe => <button key={pe.id} role="menuitem" className={filters.persona === pe.id ? 'active' : ''} onClick={() => { setFilters({ persona: pe.id }); setOwnerOpen(false); }}><span className="avatar small">{initials(pe.nombre)}</span>{pe.nombre}</button>)}
        </div>}
      </div>
      <select className="g2-pill g2-groupby" aria-label="Agrupar por" value={groupBy} onChange={e => setGroupBy(e.target.value as GroupBy)}>
        <option value="pilar">Por línea de trabajo</option><option value="persona">Por responsable</option><option value="estado">Por estado</option><option value="orden">Por precedencia</option>
      </select>
      <button className="g2-pill g2-iso" aria-pressed={isolate} disabled={!focus} onClick={() => setIsolate(o => !o)}>
        <span className="material-symbols-outlined" aria-hidden="true">filter_center_focus</span>Aislar cadena</button>
      <div className="g2-toolbar-right">
        <div className="segmented" role="group" aria-label="Fechas">
          <button aria-pressed={modo === 'plan'} className={modo === 'plan' ? 'chosen' : ''} onClick={() => setModo('plan')}>Plan</button>
          <button aria-pressed={modo === 'proy'} className={modo === 'proy' ? 'chosen' : ''} onClick={() => setModo('proy')}>Proyectado</button>
        </div>
        <button className={`g2-pill ${crit ? 'on' : ''}`} aria-pressed={crit} onClick={() => setCrit(c => !c)}><span className="material-symbols-outlined" aria-hidden="true">route</span>Ruta crítica</button>
        <div className="segmented" role="group" aria-label="Zoom">
          {(['fit', 'semana', 'mes', 'trimestre'] as const).map(z => <button key={z} aria-pressed={zoom === z} className={zoom === z ? 'chosen' : ''} onClick={() => setZoom(z)}>{z === 'fit' ? 'Ajustado' : z === 'semana' ? 'Semana' : z === 'mes' ? 'Mes' : 'Trimestre'}</button>)}
        </div>
        <button className="g2-today" aria-label="Ajustar plan a la vista" onClick={ajustar}><span className="material-symbols-outlined" aria-hidden="true">fit_screen</span>Ajustar</button>
        <button className="g2-today" aria-label="Centrar en hoy" onClick={scrollToToday}><span className="material-symbols-outlined" aria-hidden="true">my_location</span>Hoy</button>
      </div>
    </div>
    {!rows.length ? <div className="empty">No hay hitos para mostrar en el Gantt.</div> : <>
      <div className="g2-grid">
        <div className="g2-names">
          <div className="g2-names-head g2-cols"><span>Código</span><span>Hito</span><span>Horas</span><span>Duración</span></div>
          {layout.groups.map(({ g, miles }) => <div key={g.key}>
            <button className="g2-gname" onClick={() => toggle(g.key)} aria-expanded={!collapsed.has(g.key)}>
              <span className="material-symbols-outlined g2-chev" aria-hidden="true">{collapsed.has(g.key) ? 'chevron_right' : 'expand_more'}</span>
              {g.color && <i className="g2-dot" style={{ background: g.color }} />}{g.nombre}
              <span className="g2-count">{g.rows.length ? `${g.rows.length} hitos · ${g.rows.reduce((a, i) => a + horasHito(i), 0)} h` : ''}</span></button>
            {!collapsed.has(g.key) && <>
              {g.rows.map(i => <div key={i.id} className="g2-name-wrap g2-cols">
                {i.tareas.length > 0 ? <button className="g2-xp" aria-expanded={expanded.has(i.id)} aria-label={`${expanded.has(i.id) ? 'Contraer' : 'Expandir'} actividades de ${i.nombre}`} onClick={() => setExpanded(e => { const n = new Set(e); if (n.has(i.id)) n.delete(i.id); else n.add(i.id); return n; })}><span className="material-symbols-outlined g2-chev" aria-hidden="true">{expanded.has(i.id) ? 'expand_more' : 'chevron_right'}</span></button> : <span className="g2-xp-sp" />}
                <button className={`g2-name ${focus && i.id !== focus && !chainUp.has(i.id) && !chainDown.has(i.id) ? 'dim' : ''} ${crit && !critSet.has(i.id) ? 'dim' : ''} ${legendPilar && i.pilarId !== legendPilar ? 'legdim' : ''}`}
                onClick={() => { pick(i); scroller.current?.scrollTo({ left: Math.max(0, x(i.start) - 120), behavior: 'smooth' }); }}>
                <span className="g2-code">{i.codigo}</span>
                <span className="g2-name-text">{i.nombre}</span>
                {conflicts.has(i.id) && <span className="material-symbols-outlined g2-alert" aria-label="Conflicto de fechas">error</span>}</button>
                <span className="g2-num">{horasHito(i) ? `${horasHito(i)} h` : '—'}</span>
                <span className="g2-num">{plan.hitos[i.id]?.dias ?? 0} d</span>
                {expanded.has(i.id) && i.tareas.map(t => { const sp = actSpan(t.id); return <button key={t.id} className="g2-name g2-act-name" style={{ gridColumn: '2 / -1' }} onClick={() => { if (sp) scroller.current?.scrollTo({ left: Math.max(0, x(sp.start) - 120), behavior: 'smooth' }); }}><span className="g2-name-text">{t.titulo}</span></button>; })}
              </div>)}
              {miles.map(m => <div key={m.nombre} className="g2-name g2-mile-name">
                <i className="g2-rd" style={{ background: m.color }} />
                <span className="g2-name-text">{m.nombre} · {fmtDay(m.fecha)}</span></div>)}
            </>}
          </div>)}
        </div>
        <div className="g2-scroll" ref={scroller} onScroll={e => setViewX(e.currentTarget.scrollLeft)}>
          <div className="g2-track" style={{ width }}>
            <div className="g2-header">
              {today >= t0 && today <= t1 && <span className="g2-today-pill" style={{ left: pillX(todayX), top: 4 }}>Hoy</span>}
              {iniReqX !== null && iniReqX >= 0 && iniReqX <= width && <span className="g2-ini-pill" style={{ left: pillX(iniReqX), top: 20 }}>Inicio requerido</span>}
              <span className="g2-fin-pill" style={{ left: pillX(finX), top: 36 }}>Fecha final</span>
              <div className="g2-months">{monthSegs.map((s, n) => <span key={n} style={{ left: Math.max(s.x, viewX + 8) }}>{s.w > 30 ? s.label : ''}</span>)}</div>
              <div className="g2-ticks">{Array.from({ length: tickCount }, (_, n) => {
                const d = new Date(t0 + n * step * DAY_MS);
                const label = step === 1 ? String(d.getUTCDate()) : step === 7 ? `S${isoWeek(d.getTime())}` : months[d.getUTCMonth()];
                return <span key={n} style={{ left: n * step * pxDay + 3 }}>{label}</span>;
              })}</div>

            </div>
            <div className="g2-body" style={{ width, height: layout.bodyH }}>
              {pxDay >= 8 && Array.from({ length: totalDays }, (_, n) => isWeekend(t0 + n * DAY_MS) ? <div key={n} className="g2-weekend" style={{ left: n * pxDay, width: pxDay }} /> : null)}
              {today >= t0 && today <= t1 && <div className="g2-todayline" data-testid="gantt-today" style={{ left: todayX }} />}
              <div className="g2-finline" style={{ left: finX }} />
              {iniReqX !== null && iniReqX >= 0 && iniReqX <= width && <div className="g2-iniline" style={{ left: iniReqX }} />}
              <svg className="g2-links" width={width} height={layout.bodyH}>
                <defs>
                  <marker id="g2-ah" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto"><polygon points="0 0, 8 3, 0 6" fill="#94a3b8" /></marker>
                  <marker id="g2-ah-red" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto"><polygon points="0 0, 8 3, 0 6" fill="#ef4444" /></marker>
                  <marker id="g2-ah-up" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto"><polygon points="0 0, 8 3, 0 6" fill="#c2415a" /></marker>
                  <marker id="g2-ah-down" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto"><polygon points="0 0, 8 3, 0 6" fill="#2563b8" /></marker>
                </defs>
                {p.conexiones.map(linkPath)}
              </svg>
              {layout.groups.map(({ g, y: gy, miles }) => {
                const allD = g.rows.flatMap(i => [x(i.start), x(i.end)]);
                const gs = Math.min(...allD), ge = Math.max(...allD);
                const avg = g.rows.length ? g.rows.reduce((s, i) => s + i.progress, 0) / g.rows.length : 0;
                return <div key={g.key}>
                  <div className="g2-band" style={{ top: gy, height: GROUP_H }}>
                    {allD.length > 0 && <div className="g2-summary" style={{ left: gs, width: ge - gs + pxDay }}><span style={{ width: `${avg}%` }} /></div>}
                  </div>
                  {!collapsed.has(g.key) && <>
                    {g.rows.map(barOf)}
                    {g.rows.flatMap(i => expanded.has(i.id) ? i.tareas.map((t: Tarea) => { const sp = actSpan(t.id); const ay = layout.actY.get(t.id); if (!sp || ay === undefined) return null;
                      const al = x(sp.start); const aw = Math.max(pxDay * 0.6, x(sp.end) - x(sp.start) + pxDay);
                      return <div key={t.id} className="g2-row" style={{ top: ay, height: ROW_H }}><div className={`g2-actbar ${t.esHito ? 'hito' : ''}`} style={{ left: al, width: aw }} title={`${t.titulo} · ${fmtDay(sp.start)} → ${fmtDay(sp.end)}`} /></div>; }) : [])}
                    {miles.map(m => {
                      const mx2 = x(m.fecha); const my = layout.mileY.get(`${g.key}:${m.nombre}`);
                      return <div key={m.nombre} className="g2-mile" style={{ top: my, height: ROW_H }}>
                        <span className="g2-mile-d" style={{ left: mx2 - 5, background: m.color }} />
                        <span className="g2-mile-label" style={{ left: mx2 + 10 }}>{m.nombre} · {fmtDay(m.fecha)}</span>
                      </div>;
                    })}
                  </>}
                </div>;
              })}
            </div>
          </div>
        </div>
      </div>
      <div className="g2-footer">
        <span className="muted" title="Las fechas se calculan hacia atrás desde la fecha final">
          {focusIni ? <><b>{focusIni.nombre}</b> {focusIni.codigo} · {chainUp.size} previas (rojo) · {chainDown.size} posteriores (azul) <button className="text-button" onClick={() => setSelected(focusIni.id)}>Ver detalle</button></>
            : `${rows.length} hitos · ${p.conexiones.length} dependencias · Haz clic en una barra para ver su cadena`}</span>
        <span className="g2-footer-actions">
          {p.pilares.map(pl => <button key={pl.id} className={`g2-chip ${legendPilar === pl.id ? 'on' : ''}`} aria-pressed={legendPilar === pl.id} onClick={() => setLegendPilar(l => l === pl.id ? undefined : pl.id)}>
            <i className="g2-dot" style={{ background: pl.color }} />{pl.nombre}</button>)}
          <button className="text-button" disabled={!focus && !legendPilar && !isolate} onClick={() => { setFocus(undefined); setLegendPilar(undefined); setIsolate(false); }}>Limpiar</button>
        </span>
      </div>
    </>}
    {selected && <DetailDrawer id={selected} close={() => setSelected(undefined)} />}
  </div>;
}
