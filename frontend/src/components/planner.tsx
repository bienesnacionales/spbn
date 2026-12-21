'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { usePlanner } from '@/lib/store';
import { Mode, iniciativas, ViewMode } from '@/lib/types';
import { globalProgress } from '@/lib/domain';
import { planSemana } from '@/lib/schedule';
import { ProjectForm, PilarForm, InitiativeForm, TaskForm } from './forms';
import { Progress } from './ui';
import { Gantt } from './gantt';
import { Kanban } from './kanban';
import { Capacity } from './capacity';
import { ProjectBoard } from './projectboard';
import { Plan } from './plan';
import { Red } from './red';
import { Actividades } from './actividades';
import { Recursos } from './recursos';
import { Personas } from './personas';
import { Seguimiento } from './seguimiento';
const tabs = [{ id: 'plan', label: 'Proyecto', icon: 'flag' }, { id: 'recursos', label: 'Recursos', icon: 'engineering' }, { id: 'red', label: 'Red de hitos', icon: 'account_tree' }, { id: 'actividades', label: 'Actividades', icon: 'checklist' }, { id: 'kanban', label: 'Kanban', icon: 'view_kanban' }, { id: 'gantt', label: 'Gantt', icon: 'timeline' }, { id: 'board', label: 'Project Board', icon: 'dashboard' }, { id: 'seguimiento', label: 'Seguimiento', icon: 'fact_check' }, { id: 'capacidad', label: 'Capacidad', icon: 'groups' }];

export function Planner({ mode, id, view }: { mode: Mode; id?: string; view?: string }) {
  const s = usePlanner(); const [create, setCreate] = useState(false); const [menuOpen, setMenuOpen] = useState(false); const [form, setForm] = useState<'' | 'pilar' | 'ini' | 'tarea'>('');
  const menuButton = useRef<HTMLButtonElement>(null); const navigation = useRef<HTMLElement>(null);
  const currentView = (view as ViewMode) || 'plan';
  useEffect(() => { void usePlanner.getState().init(mode, id); }, [mode, id]);
  const frozenWk = useRef('');
  useEffect(() => {
    const p = s.proyectoActivo; if (!p || s.loading) return;
    const wd = (new Date().getUTCDay() + 6) % 7; const wk = new Date(Date.now() - wd * 86400000).toISOString().slice(0, 10);
    const key = `${p.id}|${wk}`; if (frozenWk.current === key) return; frozenWk.current = key;
    if ((p.planesSemana ?? []).some(x => x.semana.slice(0, 10) === wk)) return;
    const filas = planSemana(p, new Date(`${wk}T00:00:00Z`)); if (!filas.length) return;
    void s.mutate('PUT', 'planes-semana', { proyectoId: p.id, semana: `${wk}T00:00:00Z`, filas });
  }, [s.proyectoActivo?.id, s.loading]);
  useEffect(() => { if (!s.toast) return; const timeout = setTimeout(() => usePlanner.getState().notify(''), 5000); return () => clearTimeout(timeout); }, [s.toast]);
  useEffect(() => { if (menuOpen) navigation.current?.querySelector<HTMLAnchorElement>('a')?.focus(); }, [menuOpen]);
  const closeMenu = () => { setMenuOpen(false); requestAnimationFrame(() => menuButton.current?.focus()); };
  const p = s.proyectoActivo; const all = p ? iniciativas(p) : [];
  return <div className="app">
    {menuOpen && <button className="sidebar-backdrop" aria-label="Cerrar navegación" onClick={closeMenu} />}
    <aside ref={navigation} id="workspace-navigation" className={`sidebar ${menuOpen ? 'is-open' : ''}`} aria-label="Navegación principal" onKeyDown={e => {
      if (!menuOpen) return;
      if (e.key === 'Escape') closeMenu();
      if (e.key === 'Tab') { const links = navigation.current?.querySelectorAll<HTMLElement>('a,button'); if (!links?.length) return; const first = links[0]; const last = links[links.length - 1]; if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); } }
    }}>
      <button className="mobile-menu sidebar-close" aria-label="Cerrar menú" onClick={closeMenu}>✕</button>
      <Link href="/" className="brand" onClick={() => setMenuOpen(false)}><span className="brand-mark" /><span>SPBN<span className="brand-small">SISTEMA DE PLANIFICACIÓN · BIENES NACIONALES</span></span></Link>
      <div className="workspace"><span className="workspace-icon">E</span><div><strong>Espacio estratégico</strong><small>Planificador · Multiproyecto</small></div><span>⌄</span></div>
      <p className="nav-label">WORKSPACE</p><Link className={`side-link ${!id && currentView !== 'personas' ? 'selected' : ''}`} href="/" onClick={() => setMenuOpen(false)}><span>▦</span> Portafolio <b>{s.proyectos.length}</b></Link>
      <Link className={`side-link ${currentView === 'personas' ? 'selected' : ''}`} href="/personas" onClick={() => setMenuOpen(false)}><span className="material-symbols-outlined" aria-hidden="true" style={{ fontSize: 16 }}>badge</span> Personas <b>{s.personas.length}</b></Link>
      <p className="nav-label project-label">PROYECTOS</p><nav className="project-nav" aria-label="Proyectos">{s.proyectos.map(project => <Link key={project.id} className={id === project.id ? 'current-project' : ''} aria-current={id === project.id ? 'page' : undefined} href={`/proyectos/${project.id}/plan`} onClick={() => setMenuOpen(false)}><span className="project-dot" />{project.nombre}</Link>)}</nav>
      <div className="sidebar-note"><span>✧</span><strong>De la intención al impacto.</strong><p>Una visión clara.<br />Un equipo conectado.</p></div><div className="sidebar-user"><span className="avatar">PL</span><div><strong>Planificador</strong><small>{mode === 'mock' ? 'Espacio de demostración' : 'Conectado a tu API'}</small></div><span>⋯</span></div>
    </aside>
    <div className="main-shell" inert={menuOpen ? true : undefined}>
      <header className="topbar"><button ref={menuButton} className="mobile-menu" aria-label="Abrir menú" aria-expanded={menuOpen} aria-controls="workspace-navigation" onClick={() => setMenuOpen(true)}>☰ <strong>SPBN</strong></button><div className="breadcrumbs-top"><span className="mbn-name">Ministerio de Bienes Nacionales</span><Link href="/">Workspace</Link><span>/</span><strong>{id ? 'Proyecto' : 'Portafolio'}</strong></div><div className="topbar-right"><span className="mode-badge"><i />{mode === 'mock' ? 'Modo demo' : 'En línea'}</span><span className="topbar-divider" /><span className="avatar small">PL</span></div></header>
      <main aria-busy={s.loading}>
        {s.loading ? <div className="skeleton-wrap" role="status" aria-label="Cargando"><div className="skeleton skeleton-hero" /><div className="skeleton-row">{[0, 1, 2, 3].map(n => <div key={n} className="skeleton skeleton-card" />)}</div><div className="skeleton skeleton-block" /></div> : s.error ? <div className="empty panel"><h1>No pudimos cargar tu espacio</h1><p role="alert">{s.error}</p><button className="primary" onClick={() => void s.init(mode, id)}>Reintentar carga</button></div> : id && !p ? <div className="empty"><h1>Proyecto no disponible</h1><Link href="/">Volver al portafolio</Link></div> : p ? <>
          <div className="project-header panel">
            <div className="project-header-main"><div className="breadcrumb"><Link href="/">Portafolio</Link><span>›</span></div><h1>{p.nombre}</h1></div>
            <div className="project-header-stats">
              <div className="hstat"><span>Tiempo</span><strong style={{ color: p.timeStatus === 'red' ? '#ef4444' : p.timeStatus === 'yellow' ? '#f59e0b' : '#10b981' }}>{Math.round(p.timePercent ?? 0)}%</strong><Progress value={p.timePercent ?? 0} color={p.timeStatus === 'red' ? '#ef4444' : p.timeStatus === 'yellow' ? '#f59e0b' : '#10b981'} /></div>
              <div className="hstat"><span>Avance</span><strong>{Math.round(globalProgress(p))}%</strong><Progress value={globalProgress(p)} /></div>
              <div className="hstat"><span>Líneas</span><strong>{p.pilares.length}</strong></div>
              <div className="hstat"><span>Hitos</span><strong>{all.length}<small> · {all.filter(i => i.estado === 'Done').length} done</small></strong></div>
              <div className="hstat"><span>Fecha final</span><strong className="date-stat">{p.fechaLimite.slice(0, 10).split('-').reverse().join('/')}</strong></div>
            </div>
          </div>
          <div className="view-bar"><nav className="tabs pills" aria-label="Vistas del proyecto">{tabs.map(tab => <Link key={tab.id} className={currentView === tab.id ? 'active-tab' : ''} aria-current={currentView === tab.id ? 'page' : undefined} href={`/proyectos/${id}/${tab.id}`}><span className="material-symbols-outlined" aria-hidden="true">{tab.icon}</span>{tab.label}</Link>)}</nav><div className="view-actions"><button aria-label="Nueva línea de trabajo" onClick={() => setForm('pilar')}><span className="material-symbols-outlined" aria-hidden="true">flag</span><span className="va-label">Línea</span></button><button aria-label="Nuevo hito" className="accent" disabled={!p.pilares.length} title={!p.pilares.length ? 'Crea primero una línea de trabajo' : undefined} onClick={() => setForm('ini')}><span className="material-symbols-outlined" aria-hidden="true">add_circle</span><span className="va-label">Hito</span></button><button aria-label="Nueva actividad" disabled={!all.length} title={!all.length ? 'Crea primero un hito' : undefined} onClick={() => setForm('tarea')}><span className="material-symbols-outlined" aria-hidden="true">checklist</span><span className="va-label">Actividad</span></button></div></div>
          {currentView === 'plan' ? <Plan /> : currentView === 'red' ? <Red /> : currentView === 'actividades' ? <Actividades /> : currentView === 'recursos' ? <Recursos /> : currentView === 'seguimiento' ? <Seguimiento /> : currentView === 'board' ? <ProjectBoard /> : currentView === 'gantt' ? <Gantt /> : currentView === 'capacidad' ? <Capacity /> : <Kanban />}
        </> : view === 'personas' ? <Personas /> : <>
          <div className="page-heading portfolio-heading"><div><span className="eyebrow">TU ESTRATEGIA, EN PERSPECTIVA</span><h1>Grandes objetivos.<br /><span>Proyectos conectados.</span></h1><p>Un solo espacio para alinear a tu equipo y avanzar con propósito.</p></div><button className="primary" onClick={() => setCreate(true)}>+ Nuevo proyecto</button></div>
          <div className="portfolio-overview"><div><span className="overview-symbol">↗</span><div><small>PROYECTOS EN TU PORTAFOLIO</small><strong>{s.proyectos.length.toString().padStart(2, '0')} <span>oportunidades de impacto</span></strong></div></div><p>La claridad es el primer paso<br /><strong>para hacer que las cosas sucedan.</strong></p></div>
          <div className="section-heading"><div><h2>Tu portafolio</h2><p className="muted">Una mirada global a lo que estamos construyendo.</p></div><span className="year-chip">Todos los proyectos · {s.proyectos.length}</span></div>
          {!s.proyectos.length && <p className="empty panel">Tu portafolio está vacío. Crea tu primer proyecto.</p>}
          <div className="project-grid">{s.proyectos.map((project, index) => <Link key={project.id} className="project-card" href={`/proyectos/${project.id}/plan`}><div className={`card-art art-${index % 2}`}><span className="art-orbit" /><span className="art-orbit second" /><span className="art-symbol">{index % 2 ? '◈' : '↗'}</span><span className="card-open">↗</span><span className="card-tag">ESTRATEGIA {index + 1}</span></div><div className="card-body"><div className="card-meta"><span className={`status ${project.timeStatus === 'red' ? 'complete' : 'active'}`}>{project.timeStatus === 'red' ? 'Crítico' : project.timeStatus === 'yellow' ? 'Atención' : 'En curso'}</span><small>{project.pilares.length} líneas</small></div><h3>{project.nombre}</h3><p>{iniciativas(project).length} hitos · Fecha final {project.fechaLimite.slice(0, 10).split('-').reverse().join('/')}</p><div className="card-progress-label"><span>Avance global</span><strong>{Math.round(globalProgress(project))}%</strong></div><Progress value={globalProgress(project)} /><div className="card-progress-label"><span>Tiempo consumido</span><strong>{Math.round(project.timePercent ?? 0)}%</strong></div><Progress value={project.timePercent ?? 0} color={project.timeStatus === 'red' ? '#ef4444' : project.timeStatus === 'yellow' ? '#f59e0b' : '#10b981'} /><div className="card-footer"><span className="avatar-stack"><i>AG</i><i>LT</i><i>ML</i></span><span>Ver proyecto →</span></div></div></Link>)}<button className="new-card" onClick={() => setCreate(true)}><span>+</span><strong>El próximo gran paso</strong><small>Crea un proyecto y empieza a darle forma.</small></button></div>
          <div className="portfolio-footer"><span>✧</span> La estrategia se construye en equipo. Cada hito cuenta.</div>
        </>}
      </main><footer className="app-footer"><span>SPBN / Sistema de Planificación de Bienes Nacionales</span><span>Diseñado para avanzar juntos</span></footer>
    </div>
    {create && <ProjectForm close={() => setCreate(false)} />}{form === 'pilar' && <PilarForm close={() => setForm('')} />}{form === 'ini' && <InitiativeForm close={() => setForm('')} />}{form === 'tarea' && <TaskForm close={() => setForm('')} />}{s.toast && <div role="status" className="toast"><span aria-hidden="true">●</span>{s.toast}<button aria-label="Cerrar notificación" onClick={() => s.notify('')}>×</button></div>}
  </div>;
}
