'use client';
import { useRef, useState } from 'react';
import { usePlanner } from '@/lib/store';
import { schedule } from '@/lib/schedule';
import { Iniciativa, Tarea } from '@/lib/types';
import { avatarColor, boardMetrics, dueState, estadoLabels, filteredIniciativas, fmtDay, initials, kanbanColumns, pilarMilestones, projectHealth, capacityRows } from '@/lib/presentation';
import { tareaProgress } from '@/lib/domain';
import { PriorityGlyph, StatusGlyph } from './kanban';
import { DetailDrawer } from './drawer';

type Tab = 'resumen' | 'tareas';
interface Row { tarea: Tarea; ini: Iniciativa }

export function ProjectBoard() {
  const p = usePlanner(s => s.proyectoActivo)!;
  const filters = usePlanner(s => s.filters);
  const setFilters = usePlanner(s => s.setFilters);
  const mutate = usePlanner(s => s.mutate);
  const [tab, setTab] = useState<Tab>('resumen');
  const [busy, setBusy] = useState(false);
  const [detail, setDetail] = useState<string>();
  const all = filteredIniciativas(p, filters);
  const plan = schedule(p);
  const metrics = boardMetrics(p, plan);
  const health = projectHealth(p);
  const miles = pilarMilestones(p, plan);
  const capacity = capacityRows(p);

  const [selMile, setSelMile] = useState<string>(() => miles.find(m => !m.done)?.id ?? miles[0]?.id ?? '');
  const mile = miles.find(m => m.id === selMile) ?? miles[0];
  const mileRows: Row[] = all.filter(i => i.pilarId === mile?.id).flatMap(i => i.tareas.map(t => ({ tarea: t, ini: i })))
    .sort((a, b) => Number(a.tarea.done) - Number(b.tarea.done));
  const mileOpen = mileRows.filter(r => !r.tarea.done).length;

  const personas = [...new Map(all.flatMap(i => i.persona ? [[i.persona.id, i.persona]] : [])).values()];
  const team = capacity.map(c => ({ ...c, persona: personas.find(pe => pe.id === c.personaId) }));
  const milesDone = miles.filter(m => m.done).length;
  const tabsRef = useRef<HTMLDivElement>(null);

  function onTabsKey(e: React.KeyboardEvent) {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const next: Tab = tab === 'resumen' ? 'tareas' : 'resumen';
    setTab(next);
    tabsRef.current?.querySelectorAll<HTMLElement>('[role=tab]')[next === 'resumen' ? 0 : 1]?.focus();
  }
  function onMileKey(e: React.KeyboardEvent) {
    if (!['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'].includes(e.key)) return;
    e.preventDefault();
    const idx = miles.findIndex(m => m.id === selMile);
    const next = miles[(idx + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1) + miles.length) % miles.length];
    if (next) { setSelMile(next.id); (e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[role=radio]')[miles.indexOf(next)]?.focus(); }
  }

  const row = ({ tarea, ini }: Row) => <div className="pb-row" key={tarea.id}>
    <input type="checkbox" className="pb-check" aria-label={tarea.done ? `${tarea.titulo} (completada)` : tarea.titulo} checked={tarea.done} disabled={busy}
      onChange={async e => { setBusy(true); await mutate('PATCH', `tareas/${tarea.id}`, { done: e.target.checked }); setBusy(false); }} />
    <span className={`pb-row-title ${tarea.done ? 'done' : ''}`}>{tarea.titulo}</span>
    <span className="pb-row-meta">
      {!!tarea.subtareas.length && <span className="pb-subs"><span className="material-symbols-outlined" aria-hidden="true">checklist</span>{tarea.subtareas.filter(s => s.done).length}/{tarea.subtareas.length}</span>}
      <PriorityGlyph prioridad={ini.prioridad} />
      <button className="pb-chip" onClick={() => setDetail(ini.id)}>{ini.codigo}</button>
      <span className={`k2-due ${dueState(plan.hitos[ini.id]?.end ?? ini.end, ini.estado)}`}><span className="material-symbols-outlined" aria-hidden="true">event</span>{fmtDay(plan.hitos[ini.id]?.end ?? ini.end)}</span>
      <span className="avatar small pb-av" style={{ background: avatarColor(ini.persona?.nombre) }} title={ini.persona?.nombre ?? 'Sin asignar'}>{initials(ini.persona?.nombre)}</span>
    </span>
  </div>;

  return <div className="pb panel">
    <div className="pb-tabs" role="tablist" aria-label="Vista del proyecto" ref={tabsRef} onKeyDown={onTabsKey}>
      <button role="tab" aria-selected={tab === 'resumen'} className={tab === 'resumen' ? 'on' : ''} onClick={() => setTab('resumen')}>Resumen</button>
      <button role="tab" aria-selected={tab === 'tareas'} className={tab === 'tareas' ? 'on' : ''} onClick={() => setTab('tareas')}>Actividades <span className="pb-badge">{metrics.openTasks}</span></button>
    </div>
    <div className="pb-wrap">
      <div className="pb-content">
        {tab === 'resumen' ? <>
          <div className="pb-summary">
            <h2><span className="material-symbols-outlined" aria-hidden="true">rocket_launch</span>{p.nombre}</h2>
            <div className="pb-subline">
              <span className={`pb-health ${health.tone}`}>{health.label}</span>
              <span className="pb-dates"><span className="material-symbols-outlined" aria-hidden="true">calendar_today</span>{fmtDay(p.fechaInicio)} a {fmtDay(p.fechaLimite, true)}</span>
              <span className="pb-avatars">{personas.slice(0, 5).map(pe => <span key={pe.id} className="avatar small" style={{ background: avatarColor(pe.nombre) }} title={pe.nombre}>{initials(pe.nombre)}</span>)}{personas.length > 5 && <span className="avatar small pb-more">+{personas.length - 5}</span>}</span>
            </div>
          </div>
          <div className="pb-stats">
            <div className="pb-stat"><span className="pb-stat-label">Completado</span><strong>{Math.round(metrics.progress)}%</strong><div className="pb-bar"><span style={{ width: `${metrics.progress}%` }} /></div></div>
            <div className="pb-stat"><span className="pb-stat-label">Actividades abiertas</span><strong>{metrics.openTasks}</strong><small>{metrics.inFlight} hitos en curso o revisión</small></div>
            <div className="pb-stat"><span className="pb-stat-label">Vencen esta semana</span><strong>{metrics.dueThisWeek}</strong>{metrics.overdue ? <small className="pb-red">{metrics.overdue} vencidas</small> : <small className="muted">Nada vencido</small>}</div>
            <div className="pb-stat"><span className="pb-stat-label">Hasta el hito</span>{metrics.daysLeft >= 0 ? <strong>{metrics.daysLeft} días</strong> : <strong className="pb-red">Vencido hace {-metrics.daysLeft} días</strong>}<small>{fmtDay(p.fechaLimite, true)}</small></div>
          </div>
          <div className="pb-miles-head"><h3>Hitos</h3><span className="muted">{milesDone} de {miles.length} completados</span></div>
          <div className="pb-track" role="radiogroup" aria-label="Hitos" onKeyDown={onMileKey}>
            {miles.map(m => <button key={m.id} role="radio" aria-checked={m.id === mile?.id} tabIndex={m.id === mile?.id ? 0 : -1}
              className={`pb-mile ${m.id === mile?.id ? 'on' : ''}`} onClick={() => setSelMile(m.id)}>
              <span className="pb-mile-bar"><span style={{ width: `${m.progress}%`, background: m.color }} /></span>
              <span className="pb-mile-name">{m.nombre}</span>
              <span className="pb-mile-sub">{fmtDay(m.fecha)} · {m.done ? 'Completado' : `${Math.round(m.progress)}%`}</span>
            </button>)}
          </div>
          <div className="pb-tasks-head">
            <h3>{mile?.nombre} <span className="muted">{mileOpen} abiertas</span></h3>
            <button className="text-button" onClick={() => setTab('tareas')}>Todas las actividades ›</button>
          </div>
          <div className="pb-list">
            {mileRows.map(row)}
            {!mileRows.length && <p className="empty">Sin actividades en este hito.</p>}
          </div>
        </> : <>
          <div className="g2-search pb-search"><span className="material-symbols-outlined" aria-hidden="true">search</span>
            <input type="search" aria-label="Filtrar hitos" placeholder="Filtrar hitos" value={filters.search} onChange={e => setFilters({ search: e.target.value })} /></div>
          {kanbanColumns.map(col => {
            const rows: Row[] = all.filter(i => i.estado === col).flatMap(i => i.tareas.map(t => ({ tarea: t, ini: i })))
              .sort((a, b) => Number(a.tarea.done) - Number(b.tarea.done));
            if (!rows.length) return null;
            return <div key={col} className="pb-group">
              <div className="pb-group-head"><StatusGlyph estado={col} />{estadoLabels[col]}<span className="k2-count">{rows.length}</span></div>
              <div className="pb-list">{rows.map(row)}</div>
            </div>;
          })}
          {!all.some(i => i.tareas.length) && <p className="empty">Todavía no hay actividades.</p>}
        </>}
      </div>
      <aside className="pb-side">
        <h3>Equipo</h3>
        {team.map(t => <div key={t.personaId} className="pb-member">
          <span className="avatar small" style={{ background: avatarColor(t.nombre) }}>{initials(t.nombre)}</span>
          <div className="pb-member-info">
            <strong>{t.nombre}</strong><small>{t.persona?.rol ?? ''}</small>
            <div className="pb-load"><span style={{ width: `${Math.min(100, t.carga / (t.disponibilidadSemanal || 1) * 100)}%`, background: t.estado === 'red' ? '#ef4444' : t.estado === 'yellow' ? '#f59e0b' : '#10b981' }} /></div>
            <small>{t.carga}h / {t.disponibilidadSemanal}h</small>
          </div>
        </div>)}
        <h3 className="pb-side-gap">Líneas de trabajo</h3>
        {p.pilares.map(pl => <div key={pl.id} className="pb-legend">
          <span className="material-symbols-outlined" style={{ color: pl.color }} aria-hidden="true">label</span>
          {pl.nombre}<span className="k2-count">{pl.iniciativas.filter(i => all.includes(i)).length}</span>
        </div>)}
      </aside>
    </div>
    {detail && <DetailDrawer id={detail} close={() => setDetail(undefined)} />}
  </div>;
}
