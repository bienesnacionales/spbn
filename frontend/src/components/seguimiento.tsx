'use client';
import { useState } from 'react';
import { usePlanner } from '@/lib/store';
import { iniciativas } from '@/lib/types';
import { cumplimiento, hhDia, nivelar, varianza } from '@/lib/schedule';
import { fmtDay } from '@/lib/presentation';

const DAY = 86400000;
const mondayOf = (d: Date) => { const wd = d.getUTCDay(); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - ((wd + 6) % 7))); };
const iso = (d: Date) => d.toISOString().slice(0, 10);
const DAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie'];
const pctCls = (v: number) => v >= 90 ? 'ok' : v >= 70 ? 'warn' : 'neg';

export function Seguimiento() {
  const p = usePlanner(s => s.proyectoActivo)!; const mutate = usePlanner(s => s.mutate);
  const [wk, setWk] = useState(() => mondayOf(new Date()).getTime());
  const [addT, setAddT] = useState(''); const [addPe, setAddPe] = useState(''); const [addH, setAddH] = useState('');
  const niv = nivelar(p); const monday = new Date(wk); const viernes = new Date(wk + 4 * DAY);
  const rows = cumplimiento(p, monday).filter(r => r.planeadas > 0 || r.ejecutadas > 0 || r.requiereMotivo || (r.completadaEn && r.completadaEn.slice(0, 10) >= iso(monday) && r.completadaEn.slice(0, 10) <= iso(viernes))); const varz = varianza(p);
  const inis = iniciativas(p); const tareaOf = (id: string) => inis.flatMap(i => i.tareas).find(t => t.id === id);
  const iniOf = (tareaId: string) => inis.find(i => i.tareas.some(t => t.id === tareaId));
  const regOf = (tareaId: string, perfilId: string) => (p.registros ?? []).find(r => r.tareaId === tareaId && r.perfilId === perfilId && r.semana.slice(0, 10) === iso(monday));
  const dayAlloc = (perfilId: string, d: number) => niv.dias.filter(x => x.fecha.slice(0, 10) === iso(new Date(wk + d * DAY))).flatMap(x => (x.perfiles[perfilId] ?? []).map(a => ({ ...a, t: tareaOf(a.tareaId) })));
  const planTot = rows.reduce((s, r) => s + r.planeadas, 0); const ejecTot = rows.reduce((s, r) => s + r.ejecutadas, 0);
  const pct = planTot > 0 ? Math.round(ejecTot / planTot * 100) : 0;
  const putReg = (tareaId: string, perfilId: string, horas: number, motivo: string | null) => void mutate('PUT', 'registros', { tareaId, perfilId, semana: `${iso(monday)}T00:00:00Z`, horas, motivo });
  const estaWk = mondayOf(new Date()).getTime();
  const badge = wk === estaWk ? 'Semana actual' : wk < estaWk ? 'Pasada' : 'Futura';
  const insights: string[] = [];
  let peor: { nombre: string; falta: number } | null = null;
  for (const pe of p.perfiles) { const pl = rows.filter(r => r.perfilId === pe.id).reduce((s, r) => s + r.planeadas, 0); const ej = rows.filter(r => r.perfilId === pe.id).reduce((s, r) => s + r.ejecutadas, 0); const falta = Math.round(pl - ej); if (falta > 0 && (!peor || falta > peor.falta)) peor = { nombre: pe.nombre, falta }; }
  if (peor) insights.push(`Persona más atrasada: ${peor.nombre} (−${peor.falta} HH)`);
  const sinMotivo = rows.filter(r => r.requiereMotivo && !regOf(r.tareaId, r.perfilId)?.motivo).length;
  if (sinMotivo) insights.push(`${sinMotivo} ${sinMotivo === 1 ? 'actividad' : 'actividades'} sin motivo registrado`);
  const hoyIdx = DAYS.findIndex((_, d) => iso(new Date(wk + d * DAY)) === iso(new Date()));
  return <div className="act-wrap">
    <section className="panel act-detail">
      <div className="seg-head"><h3>Semana del {fmtDay(iso(monday))} – {fmtDay(iso(viernes))} {viernes.getUTCFullYear()}</h3>
        <span className={`seg-badge ${wk === estaWk ? 'ok' : ''}`}>{badge}</span>
        <span className="segmented" role="group" aria-label="Cambiar semana"><button aria-label="Semana anterior" onClick={() => setWk(wk - 7 * DAY)}>←</button><button aria-pressed={wk === estaWk} onClick={() => setWk(mondayOf(new Date()).getTime())}>Hoy</button><button aria-label="Semana siguiente" onClick={() => setWk(wk + 7 * DAY)}>→</button></span></div>
      <div className="plan-cards">
        <div className="plan-card"><span className="plan-card-label">HH planificadas</span><strong>{Math.round(planTot)}</strong></div>
        <div className="plan-card"><span className="plan-card-label">HH ejecutadas</span><strong>{Math.round(ejecTot)}</strong></div>
        <div className="plan-card"><span className="plan-card-label">Cumplimiento</span><strong className={planTot > 0 ? pctCls(pct) : ''}>{planTot > 0 ? `${pct}%` : '—'}</strong></div>
        <div className="plan-card"><span className="plan-card-label">Atraso</span><strong className={niv.diasAtraso > 0 ? 'neg' : 'ok'}>{niv.diasAtraso > 0 ? `${niv.diasAtraso} días` : 'Al día'}</strong></div>
      </div>
      {insights.length > 0 && <p className="seg-insight">{insights.map((x, n) => <span key={n} className="seg-insight-item">{x}</span>)}</p>}
      <h4>Plan vs ejecutado por persona</h4>
      {planTot <= 0 && ejecTot <= 0 ? <div className="metricas-empty"><span className="material-symbols-outlined" aria-hidden="true">event_busy</span><p>No hay horas planificadas esta semana.</p></div> : <>
      <div className="seg-perfiles">{p.perfiles.map(pe => {
        const pl = rows.filter(r => r.perfilId === pe.id).reduce((s, r) => s + r.planeadas, 0);
        const ej = rows.filter(r => r.perfilId === pe.id).reduce((s, r) => s + r.ejecutadas, 0);
        if (pl <= 0 && ej <= 0) return null;
        const pp = pl > 0 ? Math.round(ej / pl * 100) : (ej > 0 ? 100 : 0);
        return <div key={pe.id} className="seg-perfil"><span className="seg-perfil-name">{pe.nombre}</span>
          <span className="seg-bar" title={`Plan ${Math.round(pl)} HH · ejecutado ${Math.round(ej)} HH`}><i className="seg-bar-plan" /><i className={`seg-bar-ejec ${pctCls(pp)}`} style={{ width: `${Math.min(100, pp)}%` }} /></span>
          <span className="muted">{Math.round(ej)}/{Math.round(pl)} HH · {pl > 0 ? `${pp}%` : '—'}</span></div>; })}
      </div>
      <details className="seg-daily"><summary>Ver plan diario</summary>
        <table className="rec-week"><thead><tr><th>Persona</th>{DAYS.map((d, n) => <th key={d} className={n === hoyIdx ? 'hoy' : ''}>{d} {fmtDay(iso(new Date(wk + n * DAY))).split(' ')[0]}</th>)}</tr></thead><tbody>
          {p.perfiles.map(pe => <tr key={pe.id}><th>{pe.nombre}</th>{DAYS.map((_, d) => { const all = dayAlloc(pe.id, d); const h = all.reduce((a, x) => a + x.horas, 0); const cap = hhDia(pe);
            return <td key={d} className={`${cap <= 0 ? 'zero' : h / cap <= 0.8 ? 'ok' : h / cap <= 1 ? 'warn' : 'over'} ${d === hoyIdx ? 'hoy' : ''}`} title={`${pe.nombre} · ${DAYS[d]} · ${Math.round(h)}/${Math.round(cap)} HH`}>{all.map(a => <span key={a.tareaId} className="seg-alloc">{a.t?.titulo ?? a.tareaId} <small>({Math.round(a.horas)} HH)</small></span>)}</td>; })}</tr>)}
        </tbody></table>
      </details>
      </>}
      <h4>Registro</h4>
      <div className="act-asig-row act-asig-new seg-add">
        <select aria-label="Actividad a registrar" value={addT} onChange={e => setAddT(e.target.value)}><option value="">+ Actividad…</option>{inis.flatMap(i => i.tareas).map(t => <option key={t.id} value={t.id}>{iniOf(t.id)?.codigo} · {t.titulo}</option>)}</select>
        <select aria-label="Persona que registró" value={addPe} onChange={e => setAddPe(e.target.value)}><option value="">+ Persona…</option>{p.perfiles.map(pe => <option key={pe.id} value={pe.id}>{pe.nombre}</option>)}</select>
        <input type="number" min={0.5} step={0.5} aria-label="Horas registradas" placeholder="h" value={addH} onChange={e => setAddH(e.target.value)} style={{ width: 60 }} />
        <button className="primary" aria-label="Registrar actividad" disabled={!addT || !addPe || Number(addH) <= 0} onClick={() => { putReg(addT, addPe, Number(addH), regOf(addT, addPe)?.motivo ?? null); setAddT(''); setAddPe(''); setAddH(''); }}>Registrar actividad</button>
      </div>
      {!rows.length ? <p className="empty">Nada planificado esta semana.</p> : inis.map(i => { const rr = rows.filter(r => iniOf(r.tareaId)?.id === i.id); if (!rr.length) return null;
        const pl = p.pilares.find(x => x.id === i.pilarId);
        const regCount = rr.filter(r => r.ejecutadas > 0 || regOf(r.tareaId, r.perfilId)?.motivo).length;
        const gPlan = rr.reduce((s, r) => s + r.planeadas, 0); const gEjec = rr.reduce((s, r) => s + r.ejecutadas, 0);
        const gPct = gPlan > 0 ? Math.round(gEjec / gPlan * 100) : 0;
        return <details key={i.id} className="seg-grp" open style={{ borderLeftColor: pl?.color }}><summary><strong>{i.codigo}</strong> · {i.nombre} <small className="muted">{regCount}/{rr.length} registradas</small><span className={`act-kpi ${gPlan > 0 ? pctCls(gPct) : ''}`}>{gPlan > 0 ? `${gPct}%` : '—'}</span></summary>
          <table className="rec-table seg-reg"><thead><tr><th>Actividad</th><th>Persona</th><th>Plan</th><th>Ejecutado</th><th>%</th><th>Motivo</th></tr></thead><tbody>
            {rr.map(r => { const t = tareaOf(r.tareaId); const pe = p.perfiles.find(x => x.id === r.perfilId); const reg = regOf(r.tareaId, r.perfilId);
              const showMotivo = r.requiereMotivo || (r.planeadas > 0 && r.pct < 100);
              const faltaMotivo = r.requiereMotivo && !reg?.motivo;
              return <tr key={`${r.tareaId}|${r.perfilId}`} className={faltaMotivo ? 'seg-falta' : ''}>
                <td>{t?.titulo ?? r.tareaId}{t?.completadaEn && t.completadaEn.slice(0, 10) >= iso(monday) && t.completadaEn.slice(0, 10) <= iso(viernes) && <em className="seg-hecha">Hecha el {fmtDay(t.completadaEn.slice(0, 10))}</em>}</td><td><span className="act-pchip">{pe?.nombre ?? r.perfilId}</span></td><td>{Math.round(r.planeadas)}</td>
                <td><input type="number" min={0} step={0.5} aria-label={`Horas ejecutadas de ${t?.titulo ?? r.tareaId} (${pe?.nombre ?? ''})`} defaultValue={reg?.horas ?? ''} onBlur={e => { const v = Number(e.target.value); if (v >= 0 && v !== reg?.horas) putReg(r.tareaId, r.perfilId, v, reg?.motivo ?? null); }} /></td>
                <td><strong className={r.planeadas > 0 ? pctCls(r.pct) : ''}>{r.planeadas > 0 ? `${Math.round(r.pct)}%` : '—'}</strong></td>
                <td>{showMotivo && <input className={faltaMotivo ? 'seg-motivo-req' : ''} aria-label={`Motivo de ${t?.titulo ?? r.tareaId} (${pe?.nombre ?? ''})`} placeholder={r.requiereMotivo ? '¿Por qué no se cumplió?' : 'Motivo…'} defaultValue={reg?.motivo ?? ''} onBlur={e => { const v = e.target.value.trim(); if (v !== (reg?.motivo ?? '')) putReg(r.tareaId, r.perfilId, reg?.horas ?? 0, v || null); }} />}</td>
              </tr>; })}
          </tbody></table></details>; })}
      {p.lineasBase?.length ? <ul className="seg-var">{inis.map(i => varz[i.id] === undefined ? null : <li key={i.id}>{i.codigo} · {i.nombre}: <strong className={varz[i.id]! > 0 ? 'neg' : 'pos'}>{varz[i.id]! > 0 ? '+' : ''}{varz[i.id]}</strong> días vs línea base</li>)}</ul> : null}
    </section>
  </div>;
}
