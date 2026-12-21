'use client';
import { ReactNode, useEffect, useRef, useState } from 'react';
import { usePlanner } from '@/lib/store';
import { schedule } from '@/lib/schedule';
import { Estado, Iniciativa, Pilar, Prioridad } from '@/lib/types';
import { avatarColor, dueState, estadoLabels, filteredIniciativas, fmtDay, initials, kanbanColumns, priorityLevel } from '@/lib/presentation';
import { tareaProgress } from '@/lib/domain';
import { DetailDrawer } from './drawer';

const PRIORIDADES: Prioridad[] = ['High', 'Medium', 'Low'];
const GLYPH_FILL: Partial<Record<Estado, { frac: number; color: string }>> = {
  In_progress: { frac: 0.5, color: '#f59e0b' },
  In_review: { frac: 0.75, color: '#3b82f6' },
};

export function StatusGlyph({ estado, size = 14 }: { estado: Estado; size?: number }) {
  if (estado === 'Done') return <svg className="status-glyph" width={size} height={size} viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="#10b981" /><path d="M5 8.2l2 2 4-4.4" stroke="#fff" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>;
  const fill = GLYPH_FILL[estado];
  const end = -Math.PI / 2 + (fill?.frac ?? 0) * Math.PI * 2;
  return <svg className="status-glyph" width={size} height={size} viewBox="0 0 16 16" aria-hidden="true">
    {fill && <path d={`M8 8 L8 ${8 - 5.5} A5.5 5.5 0 ${fill.frac > 0.5 ? 1 : 0} 1 ${(8 + 5.5 * Math.cos(end)).toFixed(2)} ${(8 + 5.5 * Math.sin(end)).toFixed(2)} Z`} fill={fill.color} />}
    <circle cx="8" cy="8" r="6.5" fill="none" stroke={fill?.color ?? '#94a3b8'} strokeWidth="1.5" strokeDasharray={estado === 'Backlog' ? '2.6 2.4' : undefined} />
  </svg>;
}

export function PriorityGlyph({ prioridad }: { prioridad: Prioridad }) {
  const level = priorityLevel(prioridad);
  const color = prioridad === 'High' ? '#ef4444' : prioridad === 'Medium' ? '#f59e0b' : '#64748b';
  return <svg className="prio-glyph" width="14" height="12" viewBox="0 0 14 12" role="img" aria-label={`Prioridad ${prioridad}`}>
    {[0, 1, 2].map(n => <rect key={n} x={n * 5} y={10 - (n + 1) * 3.4} width="3.4" height={(n + 1) * 3.4} rx="0.8" fill={n < level ? color : '#e2e8f0'} />)}
  </svg>;
}

function Popover({ label, icon, value, children }: { label: string; icon: string; value?: string; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const close = () => { setOpen(false); btn.current?.focus(); };
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => { if (!wrap.current?.contains(e.target as Node)) close(); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    document.addEventListener('mousedown', down);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  return <div className="k2-picker" ref={wrap}>
    <button ref={btn} className={`g2-pill ${value ? 'k2-pill-on' : ''}`} aria-haspopup="true" aria-expanded={open} onClick={() => setOpen(o => !o)}>
      <span className="material-symbols-outlined" aria-hidden="true">{icon}</span>{value ?? label}<span className="material-symbols-outlined" aria-hidden="true">expand_more</span>
    </button>
    {open && <div className="g2-pop" role="menu">{children(close)}</div>}
  </div>;
}

export function Kanban() {
  const p = usePlanner(s => s.proyectoActivo)!;
  const filters = usePlanner(s => s.filters);
  const setFilters = usePlanner(s => s.setFilters);
  const personas = usePlanner(s => s.personas);
  const mutate = usePlanner(s => s.mutate);
  const updateEstado = usePlanner(s => s.updateEstado);
  const all = filteredIniciativas(p, filters);
  const plan = schedule(p);
  const [groupBy, setGroupBy] = useState<'estado' | 'persona'>('estado');
  const [dragged, setDragged] = useState<string>();
  const [over, setOver] = useState<string>();
  const [detail, setDetail] = useState<string>();
  const [adding, setAdding] = useState<Estado>();
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = (e.target as HTMLElement).tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      e.preventDefault(); searchRef.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const pilar = (i: Iniciativa) => p.pilares.find(pl => pl.id === i.pilarId);
  const hours = all.reduce((s, i) => s + i.horasEstimadas, 0);
  const owner = personas.find(pe => pe.id === filters.persona);
  const pilarFilter = p.pilares.find(pl => pl.id === filters.pilar);

  const lanes = groupBy === 'persona'
    ? personas.filter(pe => all.some(i => i.personaId === pe.id)).map(pe => ({ key: pe.id, nombre: pe.nombre, rows: all.filter(i => i.personaId === pe.id) }))
      .concat(all.some(i => !i.personaId) ? [{ key: 'none', nombre: 'Sin asignar', rows: all.filter(i => !i.personaId) }] : [])
    : [];

  async function dropEstado(estado: Estado, personaKey?: string) {
    setOver(undefined);
    const id = dragged; setDragged(undefined);
    const card = id && all.find(i => i.id === id);
    if (!card) return;
    if (personaKey && personaKey !== 'none' && personaKey !== card.personaId) await mutate('PATCH', `iniciativas/${card.id}`, { estado, personaId: personaKey });
    else if (card.estado !== estado) await updateEstado(card.id, estado);
  }
  const toggleLane = (key: string) => setCollapsed(c => { const n = new Set(c); if (n.has(key)) n.delete(key); else n.add(key); return n; });
  const dropProps = (key: string, estado: Estado, personaKey?: string) => ({
    onDragOver: (e: React.DragEvent) => { e.preventDefault(); setOver(key); },
    onDragLeave: () => setOver(o => o === key ? undefined : o),
    onDrop: () => void dropEstado(estado, personaKey),
  });

  const addForm = (col: Estado) => <form className="k2-add" onSubmit={async e => {
    e.preventDefault(); const f = new FormData(e.currentTarget); const nombre = String(f.get('nombre')).trim(); if (!nombre) return;
    if (await mutate('POST', 'iniciativas', { pilarId: p.pilares[0]?.id ?? '', nombre, estado: col, start: p.fechaLimite, end: p.fechaLimite })) setAdding(undefined);
  }}>
    <input name="nombre" aria-label={`Nuevo hito en ${estadoLabels[col]}`} placeholder="Nombre…" required autoFocus maxLength={500} />
    <div><button className="primary" aria-label="Crear">+</button><button type="button" className="icon-btn" aria-label="Cancelar" onClick={() => setAdding(undefined)}>×</button></div>
  </form>;

  const card = (i: Iniciativa) => <Card key={i.id} i={i} pilar={pilar(i)} fin={plan.hitos[i.id]?.end ?? i.end} dragged={dragged === i.id}
    onDragStart={e => { e.dataTransfer.setData('text/plain', i.id); e.dataTransfer.effectAllowed = 'move'; setDragged(i.id); }}
    onOpen={() => setDetail(i.id)} />;

  return <div className="k2 panel">
    <div className="k2-toolbar">
      <div className="g2-search k2-search"><span className="material-symbols-outlined" aria-hidden="true">search</span>
        <input ref={searchRef} type="search" aria-label="Filtrar hitos" placeholder="Filtrar hitos" value={filters.search} onChange={e => setFilters({ search: e.target.value })} />
        <kbd className="k2-kbd" aria-hidden="true">/</kbd></div>
      <Popover label="Prioridad" icon="flag" value={filters.prioridad || undefined}>{close => <>
        <button role="menuitem" className={!filters.prioridad ? 'active' : ''} onClick={() => { setFilters({ prioridad: '' }); close(); }}>Todas</button>
        {PRIORIDADES.map(pr => <button key={pr} role="menuitem" className={filters.prioridad === pr ? 'active' : ''} onClick={() => { setFilters({ prioridad: pr }); close(); }}><PriorityGlyph prioridad={pr} />{pr}</button>)}
      </>}</Popover>
      <Popover label="Línea de trabajo" icon="label" value={pilarFilter?.nombre}>{close => <>
        <button role="menuitem" className={!filters.pilar ? 'active' : ''} onClick={() => { setFilters({ pilar: '' }); close(); }}>Todos</button>
        {p.pilares.map(pl => <button key={pl.id} role="menuitem" className={filters.pilar === pl.id ? 'active' : ''} onClick={() => { setFilters({ pilar: pl.id }); close(); }}><span className="material-symbols-outlined" style={{ color: pl.color }} aria-hidden="true">label</span>{pl.nombre}</button>)}
      </>}</Popover>
      <Popover label="Responsable" icon="group" value={owner?.nombre}>{close => <>
        <button role="menuitem" className={!filters.persona ? 'active' : ''} onClick={() => { setFilters({ persona: '' }); close(); }}><span className="avatar small">–</span>Toda persona</button>
        {personas.map(pe => <button key={pe.id} role="menuitem" className={filters.persona === pe.id ? 'active' : ''} onClick={() => { setFilters({ persona: pe.id }); close(); }}><span className="avatar small" style={{ background: avatarColor(pe.nombre) }}>{initials(pe.nombre)}</span>{pe.nombre}</button>)}
      </>}</Popover>
      <div className="g2-toolbar-right">
        <div className="segmented" role="group" aria-label="Agrupar por">
          <button aria-pressed={groupBy === 'estado'} className={groupBy === 'estado' ? 'chosen' : ''} onClick={() => setGroupBy('estado')}>Estado</button>
          <button aria-pressed={groupBy === 'persona'} className={groupBy === 'persona' ? 'chosen' : ''} onClick={() => setGroupBy('persona')}>Responsable</button>
        </div>
      </div>
    </div>
    {!all.length ? <div className="empty">No hay hitos para mostrar.</div> : <>
      <div className="k2-board">
        <div className="k2-head">
          {kanbanColumns.map(col => {
            const rows = groupBy === 'estado' ? all.filter(i => i.estado === col) : all.filter(i => i.estado === col);
            const h = rows.reduce((s, i) => s + i.horasEstimadas, 0);
            return <div key={col} className="k2-colhead">
              <StatusGlyph estado={col} />
              <span className="k2-collabel">{estadoLabels[col]}</span>
              <span className="k2-count">{rows.length}</span>
              <span className="k2-hours">· {h}h</span>
              {groupBy === 'estado' && <button className="icon-btn k2-plus" aria-label={`Agregar hito en ${estadoLabels[col]}`} onClick={() => setAdding(col)}><span className="material-symbols-outlined" aria-hidden="true">add</span></button>}
            </div>;
          })}
        </div>
        {groupBy === 'estado'
          ? <div className="k2-cols">
            {kanbanColumns.map(col => {
              const rows = all.filter(i => i.estado === col);
              const key = `col-${col}`;
              return <div key={col} className={`kanban-column k2-col ${over === key ? 'drag-over' : ''}`} data-testid={`kanban-col-${col}`} {...dropProps(key, col)}>
                <div className="k2-cards">
                  {adding === col && addForm(col)}
                  {rows.map(card)}
                  {!rows.length && <p className="k2-empty">{dragged ? 'Suelta aquí' : 'Sin hitos'}</p>}
                </div>
                {adding === col ? null : <button className="k2-add-btn" onClick={() => setAdding(col)}><span className="material-symbols-outlined" aria-hidden="true">add</span> Nuevo hito</button>}
              </div>;
            })}
          </div>
          : <div className="k2-lanes">
            {lanes.map(lane => <div key={lane.key} className="k2-lane">
              <button className="k2-lane-head" onClick={() => toggleLane(lane.key)} aria-expanded={!collapsed.has(lane.key)}>
                <span className="material-symbols-outlined k2-chev" aria-hidden="true">{collapsed.has(lane.key) ? 'chevron_right' : 'expand_more'}</span>
                <span className="avatar small" style={{ background: lane.key === 'none' ? '#94a3b8' : avatarColor(lane.nombre) }}>{lane.key === 'none' ? '–' : initials(lane.nombre)}</span>
                {lane.nombre}<span className="k2-count">{lane.rows.length}</span>
              </button>
              {!collapsed.has(lane.key) && <div className="k2-lane-cells">
                {kanbanColumns.map(col => {
                  const rows = lane.rows.filter(i => i.estado === col);
                  const key = `${lane.key}-${col}`;
                  return <div key={col} className={`k2-cell ${over === key ? 'drag-over' : ''}`} data-testid={`kanban-cell-${lane.key}-${col}`} {...dropProps(key, col, lane.key)}>
                    {rows.map(card)}
                    {!rows.length && dragged && <p className="k2-empty">Suelta aquí</p>}
                  </div>;
                })}
              </div>}
            </div>)}
          </div>}
      </div>
      <div className="g2-footer">
        <span className="muted">Arrastra una tarjeta para cambiar su estado</span>
        <span className="muted">{all.length} hitos · {hours} h</span>
      </div>
    </>}
    {detail && <DetailDrawer id={detail} close={() => setDetail(undefined)} />}
  </div>;
}

function Card({ i, pilar, fin, dragged, onDragStart, onOpen }: { i: Iniciativa; pilar?: Pilar; fin: string; dragged: boolean; onDragStart: (e: React.DragEvent) => void; onOpen: () => void }) {
  const updateEstado = usePlanner(s => s.updateEstado);
  const [moveMenu, setMoveMenu] = useState(false);
  const due = dueState(fin, i.estado);
  const done = i.tareas.filter(t => tareaProgress(t) === 100).length;
  const frac = i.tareas.length ? done / i.tareas.length : 0;
  const r = 5, c = 2 * Math.PI * r;
  return <div className={`kanban-card k2-card ${dragged ? 'dragging' : ''}`} data-testid={`kanban-card-${i.id}`} draggable
    onDragStart={onDragStart} onDragEnd={() => setMoveMenu(false)} onClick={onOpen} role="button" tabIndex={0}
    onKeyDown={e => { if (e.key === 'Enter') onOpen(); }}>
    <div className="k2-card-top">
      <span className="k2-code">{i.codigo}</span>
      <span className="avatar small k2-avatar" style={{ background: avatarColor(i.persona?.nombre) }} title={i.persona?.nombre ?? 'Sin asignar'}>{initials(i.persona?.nombre)}</span>
    </div>
    <div className="k2-name">{i.nombre}</div>
    <div className="k2-meta">
      <PriorityGlyph prioridad={i.prioridad} />
      {pilar && <span className="k2-pilar" style={{ background: `${pilar.color}14`, color: pilar.color }}><span className="material-symbols-outlined" aria-hidden="true">label</span>{pilar.nombre}</span>}
      <span className="k2-meta-right">
        {!!i.tareas.length && <span className="k2-tareas" aria-label={`${done} de ${i.tareas.length} actividades`}>
          <svg width="12" height="12" viewBox="0 0 14 14" aria-hidden="true"><circle cx="7" cy="7" r={r} fill="none" stroke="#e2e8f0" strokeWidth="2" /><circle cx="7" cy="7" r={r} fill="none" stroke="#64748b" strokeWidth="2" strokeDasharray={`${frac * c} ${c}`} transform="rotate(-90 7 7)" strokeLinecap="round" /></svg>
          {done}/{i.tareas.length}</span>}
        <span className={`k2-due ${due}`} aria-label={due === 'overdue' ? `Vencida · ${fmtDay(fin)}` : fmtDay(i.end)}>
          <span className="material-symbols-outlined" aria-hidden="true">event</span>{fmtDay(fin)}</span>
      </span>
    </div>
    <button className="icon-btn material-symbols-outlined k2-more" aria-label={`Mover ${i.codigo}`} onClick={e => { e.stopPropagation(); setMoveMenu(m => !m); }}>more_vert</button>
    {moveMenu && <div className="k2-move" role="menu" onClick={e => e.stopPropagation()}>
      {kanbanColumns.filter(c => c !== i.estado).map(c => <button key={c} role="menuitem" onClick={async () => { setMoveMenu(false); await updateEstado(i.id, c); }}>Mover a {estadoLabels[c]}</button>)}
    </div>}
  </div>;
}
