import { Iniciativa, Perfil, Persona, Proyecto, Snapshot, Tarea, iniciativas } from './types';
import { tareaProgress } from './domain';

const DAY = 86400000;
const snap = (ms: number): number => { const d = new Date(ms); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); };
const iso = (ms: number): string => new Date(ms).toISOString();
const workday = (ms: number): boolean => { const d = new Date(ms).getUTCDay(); return d !== 0 && d !== 6; };
const toWorkday = (ms: number): number => { while (!workday(ms)) ms -= DAY; return ms; };
const fwdWorkday = (ms: number): number => { while (!workday(ms)) ms += DAY; return ms; };
const prevWorkday = (ms: number): number => { ms -= DAY; while (!workday(ms)) ms -= DAY; return ms; };
const nextWorkday = (ms: number): number => fwdWorkday(ms + DAY);
const addWorkdays = (ms: number, n: number): number => { for (let k = 0; k < n; k++) ms = nextWorkday(ms); return ms; };
const subWorkdays = (ms: number, n: number): number => { for (let k = 0; k < n; k++) ms = prevWorkday(ms); return ms; };
const backDays = (end: number, n: number): number => (n <= 0 ? end : subWorkdays(toWorkday(end), n - 1));
const fwdDays = (start: number, n: number): number => (n <= 0 ? start : addWorkdays(fwdWorkday(start), n - 1));
const spanDias = (a: number, b: number): number => { let n = 0; for (let d = a; d <= b; d += DAY) if (workday(d)) n++; return n; };
const monday = (ms: number): number => { const d = new Date(ms).getUTCDay(); return snap(ms - ((d + 6) % 7) * DAY); };

export const hhDia = (pe: Perfil): number => pe.cantidad * pe.horasSemana * pe.dedicacion / 100 / 5;

export function asignacionesEfectivas(p: Proyecto, i: Iniciativa, t: Tarea): { perfilId: string; horas: number }[] {
  const as = (t.asignaciones ?? []).filter(a => a.horas > 0);
  if (as.length) return as.map(a => ({ perfilId: a.perfilId, horas: a.horas }));
  const person = t.personaId ?? i.personaId;
  const pe = person ? p.perfiles.find(x => x.personaId === person) : undefined;
  return pe && t.horas > 0 ? [{ perfilId: pe.id, horas: t.horas }] : [];
}

export function cargaPerfil(p: Proyecto, pe: Perfil, now = new Date()): { horas: number; horasTotales: number; cap: number; pct: number; actividades: number } {
  let horas = 0; let horasTotales = 0; let actividades = 0;
  for (const i of iniciativas(p)) {
    if (!i.tareas.length && i.horasEstimadas > 0 && i.personaId && p.perfiles.find(x => x.personaId === i.personaId)?.id === pe.id) { horasTotales += i.horasEstimadas; if (i.progress < 100) horas += i.horasEstimadas; }
    for (const t of i.tareas) { const h = asignacionesEfectivas(p, i, t).filter(a => a.perfilId === pe.id).reduce((x, a) => x + a.horas, 0); if (h > 0) { horasTotales += h; if (tareaProgress(t) < 100) { horas += h; actividades++; } } }
  }
  let dias = 0; const d = new Date(now); d.setHours(0, 0, 0, 0); const fin = new Date(p.fechaLimite.slice(0, 10) + 'T00:00:00');
  for (; d <= fin; d.setDate(d.getDate() + 1)) if (d.getDay() % 6) dias++;
  const cap = hhDia(pe) * dias;
  return { horas, horasTotales, cap, pct: cap > 0 ? Math.round(horas / cap * 100) : horas > 0 ? 999 : 0, actividades };
}
const asignaciones = (t: Tarea) => t.asignaciones ?? [];
export interface Span { start: string; end: string; dias: number }
export interface Plan { hitos: Record<string, Span>; actividades: Record<string, Span>; inicioRequerido: string; atrasado: boolean; alertas: string[] }

export function schedule(p: Proyecto, _personas: Persona[] = [], now = new Date()): Plan {
  const limite = snap(new Date(p.fechaLimite).getTime());
  const alertas: string[] = [];
  const hitos: Record<string, Span> = {};
  const actividades: Record<string, Span> = {};
  const succOf = new Map<string, { id: string; holgura: number }[]>();
  for (const c of p.conexiones) { const arr = succOf.get(c.fromIniciativaId) ?? []; arr.push({ id: c.toIniciativaId, holgura: c.holgura ?? 0 }); succOf.set(c.fromIniciativaId, arr); }
  const relOf = new Map<string, { id: string; holgura: number }[]>();
  for (const r of p.relaciones) { const arr = relOf.get(r.fromTareaId) ?? []; arr.push({ id: r.toTareaId, holgura: r.holgura ?? 0 }); relOf.set(r.fromTareaId, arr); }
  const used = new Map<string, Map<number, number>>();
  const capOf = (pid: string): number => { const pe = p.perfiles.find(x => x.id === pid); return pe ? hhDia(pe) : 0; };
  const takeBack = (pid: string, L: number, horas: number, label: string): { s: number; e: number } | null => {
    const cap = capOf(pid); if (cap <= 0) return null;
    let rem = horas; let d = toWorkday(L); let first = -1; let last = -1; let guard = 0;
    while (rem > 1e-9) {
      if (guard++ > 3000) { alertas.push(`Capacidad insuficiente para ${label}`); break; }
      if (workday(d)) { let day = used.get(pid); if (!day) { day = new Map(); used.set(pid, day); }
        const free = cap - (day.get(d) ?? 0);
        if (free > 0) { const take = Math.min(rem, free); day.set(d, (day.get(d) ?? 0) + take); rem -= take; if (first < 0) first = d; last = d; } }
      d -= DAY;
    }
    return first < 0 ? null : { s: last, e: first };
  };
  const allocAct = (i: Iniciativa, t: Tarea, L: number): { s: number; e: number; dias: number } => {
    if (t.esHito) return { s: L, e: L, dias: 0 };
    if (t.externa) { const d = t.diasEspera ?? 0; return { s: backDays(L, d), e: L, dias: d }; }
    const as = asignacionesEfectivas(p, i, t);
    if (as.length) {
      let s = L; let e = -1; let any = false;
      for (const a of as) {
        const pe = p.perfiles.find(x => x.id === a.perfilId);
        if (!pe || hhDia(pe) <= 0) { alertas.push(`Sin capacidad para ${pe?.nombre ?? a.perfilId} en ${t.titulo}`); continue; }
        const r = takeBack(a.perfilId, L, a.horas, `${pe.nombre} en ${t.titulo}`); if (!r) continue;
        any = true; s = Math.min(s, r.s); e = Math.max(e, r.e);
      }
      if (!any) return { s: L, e: L, dias: 0 };
      return { s, e, dias: spanDias(s, e) };
    }
    if (t.horas > 0) { const d = Math.ceil(t.horas / 8); return { s: backDays(L, d), e: L, dias: d }; }
    return { s: L, e: L, dias: 0 };
  };
  const ends = new Map<string, number>(); const starts = new Map<string, number>();
  const cierres = new Map<string, number>();
  const computing = new Set<string>();
  const endHito = (i: Iniciativa): number => {
    if (ends.has(i.id)) return ends.get(i.id)!;
    if (computing.has(i.id)) return limite;
    computing.add(i.id);
    const succs = (succOf.get(i.id) ?? []).map(s => ({ holgura: s.holgura, h: iniciativas(p).find(x => x.id === s.id) })).filter((x): x is { holgura: number; h: Iniciativa } => !!x.h);
    let end = limite;
    if (succs.length) end = Math.min(...succs.map(s2 => { const st = startHito(s2.h); return subWorkdays(i.externo ? (cierres.get(s2.h.id) ?? st) : st, 1 + s2.holgura); }));
    end = toWorkday(end);
    ends.set(i.id, end);
    computing.delete(i.id);
    return end;
  };
  const startHito = (i: Iniciativa): number => {
    if (starts.has(i.id)) return starts.get(i.id)!;
    const end = endHito(i);
    const ends2 = new Map<string, number>(); const spans = new Map<string, { s: number; e: number; dias: number }>();
    const busy = new Set<string>();
    const spanOf = (t: Tarea): { s: number; e: number; dias: number } => {
      if (!spans.has(t.id)) { const r = allocAct(i, t, endAct(t)); spans.set(t.id, r); actividades[t.id] = { start: iso(r.s), end: iso(r.e), dias: r.dias }; }
      return spans.get(t.id)!;
    };
    const endAct = (t: Tarea): number => {
      if (ends2.has(t.id)) return ends2.get(t.id)!;
      if (busy.has(t.id)) return end;
      busy.add(t.id);
      const succs = (relOf.get(t.id) ?? []).map(r => ({ holgura: r.holgura, a: i.tareas.find(x => x.id === r.id) })).filter((x): x is { holgura: number; a: Tarea } => !!x.a);
      let e = succs.length ? Math.min(...succs.map(s => subWorkdays(spanOf(s.a).s, 1 + s.holgura))) : end;
      e = Math.min(e, end);
      ends2.set(t.id, e); busy.delete(t.id); return e;
    };
    let start = end;
    if (i.tareas.length) {
      const salientes = new Set((p.relaciones ?? []).map(r => r.fromTareaId));
      const ordered = [...i.tareas].sort((a, b) => endAct(b) - endAct(a));
      for (const t of ordered) { const r = spanOf(t); if (!salientes.has(t.id)) cierres.set(i.id, Math.min(cierres.get(i.id) ?? r.s, r.s)); start = Math.min(start, r.s); }
    } else {
      const d = i.horasEstimadas > 0 ? Math.ceil(i.horasEstimadas / 8) : 0;
      const hitoPerfil = i.perfilId && capOf(i.perfilId) > 0 ? i.perfilId : (i.personaId ? p.perfiles.find(x => x.personaId === i.personaId)?.id : undefined);
      if (d > 0 && hitoPerfil) { const r = takeBack(hitoPerfil, end, i.horasEstimadas, `${i.nombre}`); start = r ? r.s : backDays(end, d); }
      else start = backDays(end, d);
      cierres.set(i.id, start);
    }
    starts.set(i.id, start);
    hitos[i.id] = { start: iso(start), end: iso(end), dias: i.tareas.length ? spanDias(start, end) : (i.horasEstimadas > 0 ? Math.ceil(i.horasEstimadas / 8) : 0) };
    return start;
  };
  iniciativas(p).forEach(startHito);
  const inicio = starts.size ? Math.min(...starts.values()) : limite;
  return { hitos, actividades, inicioRequerido: iso(inicio), atrasado: inicio < snap(now.getTime()), alertas };
}

export function rutaCritica(p: Proyecto, plan: Plan): Set<string> {
  const out = new Set<string>();
  const inicio = snap(new Date(plan.inicioRequerido).getTime());
  const starts = new Map(Object.entries(plan.hitos).map(([k, v]) => [k, snap(new Date(v.start).getTime())]));
  const ends = new Map(Object.entries(plan.hitos).map(([k, v]) => [k, snap(new Date(v.end).getTime())]));
  const succ = new Map<string, { id: string; holgura: number }[]>();
  for (const c of p.conexiones) { const a = succ.get(c.fromIniciativaId) ?? []; a.push({ id: c.toIniciativaId, holgura: c.holgura ?? 0 }); succ.set(c.fromIniciativaId, a); }
  const queue = [...starts.entries()].filter(([, s]) => s === inicio).map(([k]) => k);
  while (queue.length) {
    const id = queue.shift()!; if (out.has(id)) continue; out.add(id);
    for (const s of succ.get(id) ?? []) {
      const e = ends.get(id); const st = starts.get(s.id);
      if (e !== undefined && st !== undefined && st === addWorkdays(e, 1 + s.holgura)) queue.push(s.id);
    }
  }
  return out;
}

export function finLinea(p: Proyecto, plan: Plan, pilarId: string): string {
  const ends = (p.pilares.find(x => x.id === pilarId)?.iniciativas ?? []).map(i => plan.hitos[i.id]?.end).filter((x): x is string => !!x);
  return ends.length ? ends.reduce((a, b) => (a > b ? a : b)) : p.fechaLimite;
}

export interface Disponibilidad { estado: 'hecha' | 'en_curso' | 'disponible' | 'bloqueada'; motivos: string[] }

export function disponibilidad(p: Proyecto): Record<string, Disponibilidad> {
  const out: Record<string, Disponibilidad> = {};
  const inis = iniciativas(p);
  for (const i of inis) {
    const predHitos = p.conexiones.filter(c => c.toIniciativaId === i.id).map(c => inis.find(x => x.id === c.fromIniciativaId)).filter((x): x is Iniciativa => !!x);
    const salientes = new Set((p.relaciones ?? []).map(r => r.fromTareaId));
    for (const t of i.tareas) {
      if (tareaProgress(t) === 100) { out[t.id] = { estado: 'hecha', motivos: [] }; continue; }
      const motivos: string[] = [];
      if (t.espera) motivos.push(`En espera: ${t.espera}`);
      if (i.espera) motivos.push(`Hito en espera: ${i.espera}`);
      const esperaN = motivos.length;
      const deps: string[] = [];
      for (const r of p.relaciones) if (r.toTareaId === t.id) { const pre = i.tareas.find(x => x.id === r.fromTareaId); if (pre && tareaProgress(pre) < 100) deps.push(`Espera a: ${pre.titulo}`); }
      for (const h of predHitos) if ((!h.externo || !salientes.has(t.id)) && h.progress < 100) deps.push(`Espera al hito: ${h.nombre}`);
      if (t.desbloqueada && deps.length) for (const m of deps) motivos.push(`Desbloqueada manualmente · ${m}`); else motivos.push(...deps);
      const blocked = esperaN > 0 || (!t.desbloqueada && deps.length > 0);
      if (t.externa) motivos.push(`Externa: ${t.actor ?? 'tercero'}`);
      out[t.id] = { estado: blocked ? 'bloqueada' : t.estado === 'En_curso' ? 'en_curso' : 'disponible', motivos };
    }
  }
  return out;
}

export interface NivelDia { fecha: string; perfiles: Record<string, { tareaId: string; horas: number }[]> }
export interface NivelSemana { semana: string; perfiles: Record<string, { capacidad: number; asignado: number; demandaPlan: number; holgura: number }> }
export interface Nivelado {
  dias: NivelDia[]; actividades: Record<string, { start: string; end: string }>; hitos: Record<string, { start: string; end: string }>;
  fin: string; diasAtraso: number; semanas: NivelSemana[]; alertas: string[];
}

export function nivelar(p: Proyecto, now = new Date()): Nivelado {
  const today = fwdWorkday(snap(now.getTime()));
  const limite = snap(new Date(p.fechaLimite).getTime());
  const alertas: string[] = [];
  const inis = iniciativas(p);
  const plan = schedule(p, [], now);
  const ejecutadas = new Map<string, number>();
  for (const r of p.registros ?? []) ejecutadas.set(`${r.tareaId}|${r.perfilId}`, (ejecutadas.get(`${r.tareaId}|${r.perfilId}`) ?? 0) + r.horas);
  const rest = new Map<string, number>();
  const diasRest = new Map<string, number>();
  const done = (t: Tarea) => tareaProgress(t) === 100;
  for (const i of inis) for (const t of i.tareas) {
    if (done(t) || t.esHito) { diasRest.set(t.id, 0); continue; }
    if (t.externa) { diasRest.set(t.id, t.diasEspera ?? 0); continue; }
    const as = asignacionesEfectivas(p, i, t);
    if (as.length) for (const a of as) rest.set(`${t.id}|${a.perfilId}`, Math.max(a.horas - (ejecutadas.get(`${t.id}|${a.perfilId}`) ?? 0), 1));
    else diasRest.set(t.id, t.horas > 0 ? Math.max(1, Math.ceil(t.horas * (1 - tareaProgress(t) / 100) / 8)) : 0);
  }
  const topo = new Map<string, number>();
  for (const i of inis) {
    const order: string[] = []; const seen = new Set<string>();
    const visit = (t: Tarea) => { if (seen.has(t.id)) return; seen.add(t.id); for (const r of p.relaciones) if (r.fromTareaId === t.id) { const a = i.tareas.find(x => x.id === r.toTareaId); if (a) visit(a); } order.push(t.id); };
    i.tareas.forEach(visit); order.forEach((id, n) => topo.set(id, n));
  }
  const predRel = new Map<string, { id: string; holgura: number }[]>();
  for (const r of p.relaciones) { const a = predRel.get(r.toTareaId) ?? []; a.push({ id: r.fromTareaId, holgura: r.holgura ?? 0 }); predRel.set(r.toTareaId, a); }
  const predHitos = new Map<string, { id: string; holgura: number }[]>();
  for (const c of p.conexiones) { const a = predHitos.get(c.toIniciativaId) ?? []; a.push({ id: c.fromIniciativaId, holgura: c.holgura ?? 0 }); predHitos.set(c.toIniciativaId, a); }
  const futuro = (isoDate?: string | null): number => { if (!isoDate) return 0; const ms = snap(new Date(isoDate).getTime()); return ms > today ? ms : 0; };
  const ends = new Map<string, number>(); const startsA = new Map<string, number>();
  const endsH = new Map<string, number>(); const startsH = new Map<string, number>();
  const tareaOf = new Map<string, { t: Tarea; i: Iniciativa }>();
  for (const i of inis) for (const t of i.tareas) tareaOf.set(t.id, { t, i });
  const hitoEnd = (i: Iniciativa): number | undefined => {
    if (!i.tareas.length) return endsH.get(i.id);
    return i.tareas.every(t => ends.has(t.id)) ? Math.max(...i.tareas.map(t => ends.get(t.id)!)) : undefined;
  };
  const salientes = new Set((p.relaciones ?? []).map(r => r.fromTareaId));
  const readyDay = (t: Tarea, i: Iniciativa, day: number): boolean => {
    let start = day;
    if (!t.desbloqueada) {
      for (const pr of predRel.get(t.id) ?? []) { const e = ends.get(pr.id); if (e === undefined) return false; start = Math.max(start, addWorkdays(e, 1 + pr.holgura)); }
      for (const ph of predHitos.get(i.id) ?? []) { const h = inis.find(x => x.id === ph.id); if (h?.externo && salientes.has(t.id)) continue; const e = h ? hitoEnd(h) : undefined; if (e === undefined) return false; start = Math.max(start, addWorkdays(e, 1 + ph.holgura)); }
    }
    start = Math.max(start, futuro(t.esperaHasta), futuro(i.esperaHasta));
    return day >= start && start <= day;
  };
  const prio = new Map<string, number>();
  for (const i of inis) for (const t of i.tareas) prio.set(t.id, (i.orden ?? 0) * 1e6 + new Date(plan.hitos[i.id]?.end ?? p.fechaLimite).getTime() / 1e7 + (topo.get(t.id) ?? 0) / 1e4);
  for (const [key, rem] of rest) {
    if (rem <= 0) continue;
    const pid = key.split('|')[1]!;
    const pe = p.perfiles.find(x => x.id === pid);
    if (!pe || hhDia(pe) <= 0) { const t = tareaOf.get(key.split('|')[0]!)!.t; alertas.push(`Sin capacidad para ${pe?.nombre ?? pid} en ${t.titulo}`); rest.set(key, 0); }
  }
  const dias: NivelDia[] = [];
  const capDay = today + 3 * 365 * DAY;
  const pending = () => inis.some(i => !i.tareas.every(t => ends.has(t.id)) || (i.tareas.length === 0 && !endsH.has(i.id)));
  let day = today;
  while (pending() && day <= capDay) {
    const perfiles: Record<string, { tareaId: string; horas: number }[]> = {};
    for (const pe of p.perfiles) {
      let cap = hhDia(pe);
      const cand = [...tareaOf.values()].filter(({ t, i }) => !ends.has(t.id) && (rest.get(`${t.id}|${pe.id}`) ?? 0) > 0 && readyDay(t, i, day)).sort((a, b) => (prio.get(a.t.id) ?? 0) - (prio.get(b.t.id) ?? 0));
      for (const { t } of cand) {
        if (cap <= 0) break;
        const key = `${t.id}|${pe.id}`;
        const h = Math.min(cap, rest.get(key)!);
        rest.set(key, rest.get(key)! - h);
        if (!startsA.has(t.id)) startsA.set(t.id, day);
        (perfiles[pe.id] ??= []).push({ tareaId: t.id, horas: h });
        cap -= h;
      }
    }
    for (const i of inis) {
      for (const t of i.tareas) {
        if (ends.has(t.id)) continue;
        if (diasRest.has(t.id)) {
          if (!readyDay(t, i, day)) continue;
          const dr = diasRest.get(t.id)!;
          if (dr <= 0) { ends.set(t.id, day); startsA.set(t.id, startsA.get(t.id) ?? day); continue; }
          if (!startsA.has(t.id)) startsA.set(t.id, day);
          if (dr - 1 <= 0) { ends.set(t.id, day); diasRest.set(t.id, 0); } else diasRest.set(t.id, dr - 1);
          continue;
        }
        { const eff = asignacionesEfectivas(p, i, t); if (eff.length && eff.every(a => (rest.get(`${t.id}|${a.perfilId}`) ?? 0) <= 0)) { ends.set(t.id, day); startsA.set(t.id, startsA.get(t.id) ?? day); } }
      }
      if (i.tareas.length === 0 && !endsH.has(i.id)) {
        const rem = i.horasEstimadas * (1 - i.progress / 100);
        const ready = (predHitos.get(i.id) ?? []).every(ph => { const h = inis.find(x => x.id === ph.id); const e = h ? hitoEnd(h) : undefined; return e !== undefined && day >= addWorkdays(e, 1 + ph.holgura); }) && futuro(i.esperaHasta) <= day;
        if (ready) { const s = Math.max(day, futuro(i.esperaHasta)); startsH.set(i.id, s); endsH.set(i.id, rem > 0 ? addWorkdays(s, Math.ceil(rem / 8) - 1) : s); }
      }
    }
    if (Object.keys(perfiles).length) dias.push({ fecha: iso(day), perfiles });
    day = nextWorkday(day);
  }
  if (pending()) alertas.push('La nivelación superó 3 años');
  const actividades: Record<string, { start: string; end: string }> = {};
  const hitos: Record<string, { start: string; end: string }> = {};
  for (const i of inis) {
    for (const t of i.tareas) actividades[t.id] = { start: iso(startsA.get(t.id) ?? today), end: iso(ends.get(t.id) ?? today) };
    const s = i.tareas.length ? Math.min(...i.tareas.map(t => startsA.get(t.id) ?? today)) : (startsH.get(i.id) ?? today);
    const e = i.tareas.length ? Math.max(...i.tareas.map(t => ends.get(t.id) ?? today)) : (endsH.get(i.id) ?? today);
    hitos[i.id] = { start: iso(s), end: iso(e) };
  }
  const fin = inis.length ? Math.max(...inis.map(i => new Date(hitos[i.id]!.end).getTime())) : today;
  let diasAtraso = 0;
  if (fin > limite) for (let d = limite + DAY; d <= fin; d += DAY) if (workday(d)) diasAtraso++;
  const demanda = new Map<string, number>();
  for (const i of inis) for (const t of i.tareas) {
    const span = plan.actividades[t.id]; if (!span) continue;
    const a = snap(new Date(span.start).getTime()), b = snap(new Date(span.end).getTime());
    const n = Math.max(1, spanDias(a, b));
    for (const as of asignacionesEfectivas(p, i, t)) { const perDay = as.horas / n; for (let d = a; d <= b; d += DAY) if (workday(d)) demanda.set(`${a2w(d)}|${as.perfilId}`, (demanda.get(`${a2w(d)}|${as.perfilId}`) ?? 0) + perDay); }
  }
  const semMap = new Map<string, NivelSemana>();
  const semana = (d: number): NivelSemana => { const key = iso(monday(d)); let s = semMap.get(key); if (!s) { s = { semana: key, perfiles: {} }; semMap.set(key, s); } return s; };
  for (let d = today; d <= Math.max(fin, limite); d += DAY) {
    if (!workday(d)) continue;
    const s = semana(d);
    for (const pe of p.perfiles) { const e = s.perfiles[pe.id] ??= { capacidad: 0, asignado: 0, demandaPlan: 0, holgura: 0 }; e.capacidad += hhDia(pe); }
  }
  for (const d of dias) { const s = semMap.get(iso(monday(new Date(d.fecha).getTime()))); if (!s) continue; for (const [pid, arr] of Object.entries(d.perfiles)) { const e = s.perfiles[pid] ??= { capacidad: 0, asignado: 0, demandaPlan: 0, holgura: 0 }; e.asignado += arr.reduce((x, y) => x + y.horas, 0); } }
  for (const [key, v] of demanda) { const [wk, pid] = key.split('|'); const s = semMap.get(wk!); if (!s) continue; const e = s.perfiles[pid!] ??= { capacidad: 0, asignado: 0, demandaPlan: 0, holgura: 0 }; e.demandaPlan += v; }
  for (const s of semMap.values()) for (const e of Object.values(s.perfiles)) e.holgura = e.capacidad - e.demandaPlan;
  const semanas = [...semMap.values()].sort((a, b) => a.semana.localeCompare(b.semana));
  return { dias, actividades, hitos, fin: iso(fin), diasAtraso, semanas, alertas };
}
const a2w = (d: number): string => iso(monday(d));

export interface CumplimientoRow { tareaId: string; perfilId: string; planeadas: number; ejecutadas: number; pct: number; requiereMotivo: boolean; completadaEn?: string | null }

export function planSemana(p: Proyecto, semana: Date): { tareaId: string; perfilId: string; horas: number }[] {
  const wk = snap(semana.getTime());
  const niv = nivelar(p, new Date(wk));
  const acc = new Map<string, number>();
  for (const d of niv.dias) {
    const ms = snap(new Date(d.fecha).getTime());
    if (ms < wk || ms > wk + 4 * DAY) continue;
    for (const [pid, arr] of Object.entries(d.perfiles)) for (const a of arr) acc.set(`${a.tareaId}|${pid}`, (acc.get(`${a.tareaId}|${pid}`) ?? 0) + a.horas);
  }
  return [...acc.entries()].map(([k, horas]) => { const [tareaId, perfilId] = k.split('|'); return { tareaId: tareaId!, perfilId: perfilId!, horas }; });
}

export function cumplimiento(p: Proyecto, semana: Date, now = new Date()): CumplimientoRow[] {
  const wk = snap(new Date(semana).getTime());
  const inWeek = (d: number) => d >= wk && d <= wk + 4 * DAY;
  const stored = p.planesSemana?.find(x => snap(new Date(x.semana).getTime()) === wk)?.filas ?? null;
  const base = p.lineasBase?.[0]?.snapshot;
  const niv = (!stored && !base && wk >= monday(now.getTime())) ? nivelar(p, now) : null;
  const rows = new Map<string, CumplimientoRow>();
  const row = (tid: string, pid: string): CumplimientoRow => {
    const k = `${tid}|${pid}`;
    if (!rows.has(k)) rows.set(k, { tareaId: tid, perfilId: pid, planeadas: 0, ejecutadas: 0, pct: 0, requiereMotivo: false });
    return rows.get(k)!;
  };
  const tareaOf = new Map<string, Tarea>();
  for (const i of iniciativas(p)) for (const t of i.tareas) {
    tareaOf.set(t.id, t);
    const span = base?.actividades[t.id] ?? niv?.actividades[t.id];
    const b = span ? snap(new Date(span.end).getTime()) : 0;
    for (const as of asignacionesEfectivas(p, i, t)) {
      const r = row(t.id, as.perfilId);
      if (stored) r.planeadas = stored.filter(f => f.tareaId === t.id && f.perfilId === as.perfilId).reduce((x, f) => x + f.horas, 0);
      else if (base && span) {
        const a = snap(new Date(span.start).getTime()); const n = Math.max(1, spanDias(a, b));
        for (let d = a; d <= b; d += DAY) if (workday(d) && inWeek(d)) r.planeadas += as.horas / n;
      } else if (niv) for (const d of niv.dias) {
        if (!inWeek(snap(new Date(d.fecha).getTime()))) continue;
        for (const x of d.perfiles[as.perfilId] ?? []) if (x.tareaId === t.id) r.planeadas += x.horas;
      }
      r.requiereMotivo = r.planeadas > 0 && tareaProgress(t) < 100 && (span ? inWeek(b) : true);
      r.completadaEn = t.completadaEn ?? null;
    }
    if (t.completadaEn && inWeek(snap(new Date(t.completadaEn).getTime()))) {
      const r = row(t.id, asignacionesEfectivas(p, i, t)[0]?.perfilId ?? ''); r.completadaEn = t.completadaEn;
    }
  }
  for (const f of stored ?? []) if (!rows.has(`${f.tareaId}|${f.perfilId}`)) rows.set(`${f.tareaId}|${f.perfilId}`, { tareaId: f.tareaId, perfilId: f.perfilId, planeadas: f.horas, ejecutadas: 0, pct: 0, requiereMotivo: false });
  for (const reg of p.registros ?? []) if (snap(new Date(reg.semana).getTime()) === wk) row(reg.tareaId, reg.perfilId).ejecutadas += reg.horas;
  for (const r of rows.values()) {
    r.pct = r.planeadas > 0 ? r.ejecutadas / r.planeadas * 100 : 0;
    const t = tareaOf.get(r.tareaId);
    if (r.planeadas > 0 && t && tareaProgress(t) < 100 && !r.requiereMotivo) r.requiereMotivo = !r.completadaEn || !inWeek(snap(new Date(r.completadaEn).getTime()));
  }
  return [...rows.values()];
}

export function cambioEstado(p: Proyecto, i: Iniciativa, t: Tarea, estado: 'Pendiente' | 'En_curso' | 'Hecha', now = new Date()): { patch: Record<string, unknown>; registros: { tareaId: string; perfilId: string; semana: string; horas: number; motivo: string | null }[] } {
  const nowIso = now.toISOString();
  const patch: Record<string, unknown> = { estado };
  if (estado === 'En_curso') { patch.iniciadaEn = t.iniciadaEn ?? nowIso; patch.completadaEn = null; }
  else if (estado === 'Hecha') { patch.completadaEn = nowIso; patch.iniciadaEn = t.iniciadaEn ?? nowIso; }
  else { patch.completadaEn = null; patch.iniciadaEn = null; }
  if (estado !== 'Hecha') {
    const d = disponibilidad(p)[t.id];
    if (d?.motivos.some(m => m.startsWith('Espera a:') || m.startsWith('Espera al hito:'))) patch.desbloqueada = true;
    if (t.espera || t.esperaHasta) { patch.espera = null; patch.esperaHasta = null; }
  }
  const registros: { tareaId: string; perfilId: string; semana: string; horas: number; motivo: string | null }[] = [];
  if (estado === 'Hecha') {
    const wk = monday(now.getTime());
    for (const a of asignacionesEfectivas(p, i, t)) {
      const done = (p.registros ?? []).filter(r => r.tareaId === t.id && r.perfilId === a.perfilId).reduce((x, r) => x + r.horas, 0);
      const rem = a.horas - done; if (rem <= 0) continue;
      const cur = (p.registros ?? []).find(r => r.tareaId === t.id && r.perfilId === a.perfilId && snap(new Date(r.semana).getTime()) === wk);
      registros.push({ tareaId: t.id, perfilId: a.perfilId, semana: iso(wk), horas: (cur?.horas ?? 0) + rem, motivo: cur?.motivo ?? null });
    }
  }
  return { patch, registros };
}

export function cierreBloque(i: Iniciativa, relaciones: { fromTareaId: string }[]): string | null {
  const salientes = new Set(relaciones.map(r => r.fromTareaId));
  const finales = i.tareas.filter(t => !salientes.has(t.id)).length;
  return finales === 1 ? null : 'El bloque debe terminar en una actividad de cierre';
}

export function snapshot(p: Proyecto): Snapshot {
  const plan = schedule(p);
  const actividades: Snapshot['actividades'] = {};
  for (const i of iniciativas(p)) for (const t of i.tareas) {
    const s = plan.actividades[t.id]; if (!s) continue;
    actividades[t.id] = { start: s.start, end: s.end, horas: asignacionesEfectivas(p, i, t).reduce((x, a) => x + a.horas, 0) || t.horas };
  }
  const hitos: Snapshot['hitos'] = {};
  for (const [id, s] of Object.entries(plan.hitos)) hitos[id] = { start: s.start, end: s.end };
  return { hitos, actividades };
}

export function varianza(p: Proyecto, now = new Date()): Record<string, number> {
  const base = p.lineasBase?.[0]?.snapshot;
  if (!base) return {};
  const niv = nivelar(p, now);
  const out: Record<string, number> = {};
  for (const i of iniciativas(p)) {
    const be = base.hitos[i.id]; const ne = niv.hitos[i.id];
    if (!be || !ne) continue;
    const b = snap(new Date(be.end).getTime()); const e = snap(new Date(ne.end).getTime());
    out[i.id] = e > b ? spanDias(b + DAY, e) : -spanDias(e + DAY, b);
  }
  return out;
}
