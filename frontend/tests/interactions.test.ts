import { describe, expect, it } from 'vitest'
import { chainIds, conflictIds, depPath, dragDates, emptyUndo, fmtDay, ganttGroups, matchFilters, normalize, popRedo, popUndo, precedenceDepth, pushChange } from '../src/lib/presentation'
import { emptyFilters, type Filters, type Iniciativa } from '../src/lib/types'

const ini = (over: Partial<Iniciativa> = {}): Iniciativa => ({
  id: 'i1', codigo: 'CHK-1', nombre: 'Diseño', estado: 'Todo', prioridad: 'High',
  pilarId: 'p1', personaId: 'u1', start: '2026-01-01', end: '2026-01-10',
  progress: 0, horasEstimadas: 4, tareas: [], ...over,
})

describe('normalize / matchFilters', () => {
  it('folda acentos', () => {
    expect(normalize('José Núñez')).toBe('jose nunez')
  })
  const f = (q: Partial<Filters>): Filters => ({ ...emptyFilters, ...q })
  it('coincide por nombre/codigo sin acentos', () => {
    expect(matchFilters(ini({ nombre: 'Aplicación' }), f({ search: 'aplicacion' }))).toBe(true)
    expect(matchFilters(ini(), f({ search: 'chk-1' }))).toBe(true)
    expect(matchFilters(ini(), f({ search: 'xyz' }))).toBe(false)
  })
  it('coincide por persona, pilar y prioridad', () => {
    expect(matchFilters(ini(), f({ persona: 'u1', pilar: 'p1', prioridad: 'High' }))).toBe(true)
    expect(matchFilters(ini(), f({ persona: 'u2' }))).toBe(false)
    expect(matchFilters(ini(), f({ prioridad: 'Low' }))).toBe(false)
  })
})

describe('dragDates', () => {
  const s = '2026-01-05T00:00:00Z', e = '2026-01-10T00:00:00Z'
  const day = (iso: string) => iso.slice(0, 10)
  it('move desplaza ambas fechas', () => {
    const r = dragDates(s, e, 'move', 3)
    expect(day(r.start)).toBe('2026-01-08')
    expect(day(r.end)).toBe('2026-01-13')
  })
  it('resize-l no puede pasar end', () => {
    expect(day(dragDates(s, e, 'resize-l', 10).start)).toBe('2026-01-10')
    const r = dragDates(s, e, 'resize-l', -2)
    expect(day(r.start)).toBe('2026-01-03')
    expect(day(r.end)).toBe('2026-01-10')
  })
  it('resize-r no puede bajar de start', () => {
    expect(day(dragDates(s, e, 'resize-r', -10).end)).toBe('2026-01-05')
    expect(day(dragDates(s, e, 'resize-r', 5).end)).toBe('2026-01-15')
  })
  it('mantiene medianoche UTC al mover', () => {
    const m = dragDates(s, e, 'move', 2)
    expect([m.start, m.end]).toEqual([expect.stringMatching(/T00:00:00\.000Z$/), expect.stringMatching(/T00:00:00\.000Z$/)])
  })
})

describe('fmtDay', () => {
  it('formatea fechas UTC como día de calendario (sin corrimiento de zona)', () => {
    const txt = fmtDay('2026-01-01T00:00:00.000Z')
    expect(txt).toContain('1')
    expect(txt.toLowerCase()).toContain('ene')
    expect(fmtDay('2026-01-01T00:00:00.000Z', true)).toContain('2026')
    expect(fmtDay(`${new Date().getUTCFullYear() + 2}-06-15T00:00:00.000Z`)).toContain(String(new Date().getUTCFullYear() + 2))
  })
})

describe('conflictIds', () => {
  const conn = [{ id: 'c1', proyectoId: 'p', fromIniciativaId: 'a', toIniciativaId: 'b' }]
  it('marca sucesora que empieza antes de que termine la predecesora', () => {
    const rows = [ini({ id: 'a', start: '2026-01-01', end: '2026-01-10' }), ini({ id: 'b', start: '2026-01-05', end: '2026-01-20' })]
    expect([...conflictIds(conn, rows)]).toEqual(['b'])
  })
  it('no marca cuando el orden es válido', () => {
    const rows = [ini({ id: 'a', start: '2026-01-01', end: '2026-01-10' }), ini({ id: 'b', start: '2026-01-15', end: '2026-01-20' })]
    expect(conflictIds(conn, rows).size).toBe(0)
  })
})

describe('depPath', () => {
  it('caso normal: codo derecha→vertical→derecha', () => {
    const d = depPath(100, 50, 300, 86, 36)
    expect(d).toContain('M 100 50')
    expect(d).toContain('L 300 86')
    expect(d).toContain('Q 112 50') // codo tras el stub
  })
  it('misma fila sin solape: línea recta', () => {
    expect(depPath(100, 50, 300, 50, 36)).toBe('M 100 50 L 300 50')
  })
  it('caso conflicto: el carril horizontal va en el límite de fila, no en y1 ni y2', () => {
    const d = depPath(300, 50, 150, 86, 36) // y2 abajo → carril en 50+18=68
    expect(d).toContain('L 144 68') // largo horizontal en el hueco
    expect(d).not.toContain('L 150 50') // nunca regresa horizontal a media altura del pred
    expect(d.endsWith('L 150 86')).toBe(true) // entra por la izquierda del sucesor
  })
  it('misma fila con conflicto: baja al límite inferior y regresa', () => {
    const d = depPath(300, 50, 150, 50, 36)
    expect(d).toContain(' 68')
    expect(d.endsWith('L 150 50')).toBe(true)
  })
})

describe('pila undo/redo', () => {
  const e1 = { id: 'i1', before: { start: 's1', end: 'e1' }, after: { start: 's2', end: 'e2' } }
  it('push, undo y redo', () => {
    let s = pushChange(emptyUndo, e1)
    expect(s.undo.length).toBe(1)
    s = popUndo(s)
    expect(s.undo.length).toBe(0)
    expect(s.redo[0]).toBe(e1)
    s = popRedo(s)
    expect(s.undo[0]).toBe(e1)
    expect(s.redo.length).toBe(0)
  })
  it('nuevo cambio vacía la pila redo', () => {
    let s = popUndo(pushChange(emptyUndo, e1))
    s = pushChange(s, { ...e1, id: 'i2' })
    expect(s.redo.length).toBe(0)
    expect(s.undo.length).toBe(1)
  })
})

describe('chainIds / precedenceDepth / orden', () => {
  const conn = [
    { id: 'c1', proyectoId: 'p', fromIniciativaId: 'a', toIniciativaId: 'b' },
    { id: 'c2', proyectoId: 'p', fromIniciativaId: 'b', toIniciativaId: 'c' },
    { id: 'c3', proyectoId: 'p', fromIniciativaId: 'd', toIniciativaId: 'b' },
  ]
  it('chainIds up recorre hacia atrás', () => {
    expect([...chainIds('c', conn, 'up')].sort()).toEqual(['a', 'b', 'd'])
    expect(chainIds('a', conn, 'up').size).toBe(0)
  })
  it('chainIds down recorre hacia adelante', () => {
    expect([...chainIds('a', conn, 'down')].sort()).toEqual(['b', 'c'])
    expect(chainIds('c', conn, 'down').size).toBe(0)
  })
  it('precedenceDepth asigna profundidad por camino más largo', () => {
    const d = precedenceDepth(['a', 'b', 'c', 'd'], conn)
    expect([d.get('a'), d.get('d'), d.get('b'), d.get('c')]).toEqual([0, 0, 1, 2])
  })
  it('ganttGroups orden ordena por profundidad, start y código', () => {
    const p = { id: 'p', nombre: 'P', fechaInicio: '2026-01-01', fechaLimite: '2026-12-31', objetivo: '', perfiles: [], metricas: [], relaciones: [], pilares: [], conexiones: conn }
    const rows = [ini({ id: 'c', start: '2026-03-01' }), ini({ id: 'a', start: '2026-02-01' }), ini({ id: 'd', start: '2026-01-01' }), ini({ id: 'b', start: '2026-02-15' })]
    const g = ganttGroups(p, rows, 'orden')
    expect(g).toHaveLength(1)
    expect(g[0].rows.map(i => i.id)).toEqual(['d', 'a', 'b', 'c'])
  })
})
