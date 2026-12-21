'use client';
import { usePlanner } from '@/lib/store';
import { emptyFilters, iniciativas } from '@/lib/types';
import { filteredIniciativas } from '@/lib/presentation';

export function FiltersBar() {
  const p = usePlanner(s => s.proyectoActivo)!;
  const filters = usePlanner(s => s.filters);
  const personas = usePlanner(s => s.personas);
  const setFilters = usePlanner(s => s.setFilters);
  const shown = filteredIniciativas(p, filters).length;
  const total = iniciativas(p).length;
  const active = Object.values(filters).some(Boolean);
  return <div className="filters-bar panel" role="search" aria-label="Filtrar hitos">
    <span className="material-symbols-outlined filters-icon" aria-hidden="true">filter_list</span>
    <input type="search" aria-label="Buscar" placeholder="Buscar código, nombre…" value={filters.search} onChange={e => setFilters({ search: e.target.value })} />
    <select aria-label="Filtrar por persona" value={filters.persona} onChange={e => setFilters({ persona: e.target.value })}><option value="">Toda persona</option>{personas.map(pe => <option key={pe.id} value={pe.id}>{pe.nombre}</option>)}</select>
    <select aria-label="Filtrar por línea de trabajo" value={filters.pilar} onChange={e => setFilters({ pilar: e.target.value })}><option value="">Todas las líneas</option>{p.pilares.map(pl => <option key={pl.id} value={pl.id}>{pl.nombre}</option>)}</select>
    <select aria-label="Filtrar por prioridad" value={filters.prioridad} onChange={e => setFilters({ prioridad: e.target.value })}><option value="">Toda prioridad</option><option value="High">High</option><option value="Medium">Medium</option><option value="Low">Low</option></select>
    <span className="results-count" aria-live="polite">{shown} de {total}</span>
    {active && <button className="text-button" onClick={() => setFilters({ ...emptyFilters })}>Limpiar</button>}
  </div>;
}
