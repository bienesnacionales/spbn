'use client';
import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { usePlanner } from '@/lib/store';
import { Iniciativa, Pilar, iniciativas } from '@/lib/types';
import { pilarColor } from '@/lib/domain';
import { Modal } from './ui';
export function NameForm({ title, label = 'Nombre', initial = '', save, close }: { title: string; label?: string; initial?: string; save: (name: string) => Promise<boolean>; close: () => void }) {
  const [busy, setBusy] = useState(false);
  return <Modal title={title} close={close}><form onSubmit={async e => { e.preventDefault(); const name = String(new FormData(e.currentTarget).get('nombre')).trim(); if (!name) return; setBusy(true); if (await save(name)) close(); setBusy(false); }}><label>{label}<input name="nombre" defaultValue={initial} maxLength={500} required autoFocus /></label><div className="form-actions"><button type="button" className="secondary" onClick={close}>Cancelar</button><button className="primary" disabled={busy}>Guardar</button></div></form></Modal>;
}
const WIZ_STEPS = ['Definir', 'Alcance', 'Resultados', 'Recursos', 'Métricas'];
export function ProjectForm({ close }: { close: () => void }) {
  const createPlan = usePlanner(s => s.createPlan); const router = useRouter(); const [busy, setBusy] = useState(false); const [step, setStep] = useState(0); const [err, setErr] = useState('');
  const [nombre, setNombre] = useState(''); const [fechaLimite, setFechaLimite] = useState('2026-12-31'); const [objetivo, setObjetivo] = useState('');
  const [objetivos, setObjetivos] = useState<string[]>(['']); const [hitos, setHitos] = useState<Record<number, string[]>>({});
  const personas = usePlanner(s => s.personas); const proyectos = usePlanner(s => s.proyectos);
  const [perfiles, setPerfiles] = useState<{ personaId: string; dedicacion: number }[]>([]); const [metricas, setMetricas] = useState<{ nombre: string; meta: string; unidad: string; vinculo: string; definicion: string; lineaBase: string; fechaLineaBase: string; fechaMeta: string }[]>([]);
  const objNames = objetivos.map(o => o.trim()).filter(Boolean);
  const next = () => {
    if (step === 0 && !nombre.trim()) { setErr('El proyecto necesita un nombre.'); return; }
    if (step === 0 && !fechaLimite) { setErr('Define la fecha final.'); return; }
    if (step === 1 && !objNames.length) { setErr('Agrega al menos una línea de trabajo.'); return; }
    setErr(''); setStep(step + 1);
  };
  const submit = async () => {
    setBusy(true);
    const id = await createPlan({ nombre: nombre.trim(), objetivo: objetivo.trim(), fechaLimite, perfiles: perfiles.filter(x => x.personaId).map(x => ({ personaId: x.personaId, dedicacion: x.dedicacion })), objetivos: objNames.map((nombre, n) => ({ nombre, hitos: (hitos[n] ?? []).map(h => h.trim()).filter(Boolean).map(nombre => ({ nombre })) })), metricas: metricas.filter(m => m.nombre.trim() && m.meta.trim()).map(m => ({ nombre: m.nombre, meta: m.meta, unidad: m.unidad, vinculo: m.vinculo, definicion: m.definicion, lineaBase: m.lineaBase, fechaLineaBase: m.fechaLineaBase ? `${m.fechaLineaBase}T00:00:00Z` : null, fechaMeta: m.fechaMeta ? `${m.fechaMeta}T00:00:00Z` : null })) });
    setBusy(false);
    if (id) { close(); router.push(`/proyectos/${id}/plan`); } else setErr('No se pudo crear el proyecto.');
  };
  const editObj = (n: number, v: string) => setObjetivos(objetivos.map((o, i) => i === n ? v : o));
  const editHito = (n: number, m: number, v: string) => setHitos({ ...hitos, [n]: (hitos[n] ?? []).map((h, i) => i === m ? v : h) });
  return <Modal title="Nuevo proyecto" close={close}><div className="wizard">
    <ol className="wizard-steps">{WIZ_STEPS.map((s, n) => <li key={s} className={n === step ? 'on' : n < step ? 'done' : ''} aria-current={n === step ? 'step' : undefined}><span className="wizard-num">{n + 1}</span>{s}</li>)}</ol>
    {step === 0 && <><label>Título del proyecto<input value={nombre} onChange={e => setNombre(e.target.value)} maxLength={500} required autoFocus /></label><label>Fecha final<input type="date" value={fechaLimite} onChange={e => setFechaLimite(e.target.value)} required /></label><label>Objetivo<textarea rows={3} value={objetivo} onChange={e => setObjetivo(e.target.value)} placeholder="¿Qué resultado final quieres lograr?" /></label></>}
    {step === 1 && <>{objetivos.map((o, n) => <div key={n} className="wizard-row"><input aria-label={`Línea de trabajo ${n + 1}`} value={o} onChange={e => editObj(n, e.target.value)} maxLength={500} placeholder={`Línea de trabajo ${n + 1}`} />{objetivos.length > 1 && <button type="button" className="icon-btn" aria-label={`Quitar línea ${n + 1}`} onClick={() => setObjetivos(objetivos.filter((_, i) => i !== n))}>×</button>}</div>)}<button type="button" className="text-button" onClick={() => setObjetivos([...objetivos, ''])}>+ Agregar línea</button></>}
    {step === 2 && objNames.map((o, n) => <fieldset key={n} className="wizard-obj"><legend>{o}</legend>{(hitos[n] ?? []).map((h, m) => <div key={m} className="wizard-row"><input aria-label={`Hito ${m + 1} de ${o}`} value={h} onChange={e => editHito(n, m, e.target.value)} maxLength={500} placeholder={`Hito ${m + 1}`} /><button type="button" className="icon-btn" aria-label={`Quitar hito ${m + 1} de ${o}`} onClick={() => setHitos({ ...hitos, [n]: (hitos[n] ?? []).filter((_, i) => i !== m) })}>×</button></div>)}<button type="button" className="text-button" onClick={() => setHitos({ ...hitos, [n]: [...(hitos[n] ?? []), ''] })}>+ Agregar hito</button></fieldset>)}
    {step === 3 && <>{perfiles.map((pe, n) => <div key={n} className="wizard-row"><select aria-label={`Persona ${n + 1}`} value={pe.personaId} onChange={e => setPerfiles(perfiles.map((x, i) => i === n ? { ...x, personaId: e.target.value } : x))}>
        <option value="">Seleccionar persona…</option>
        {personas.map(p2 => { const usado = proyectos.flatMap(pr => pr.perfiles).filter(x => x.personaId === p2.id).reduce((a, x) => a + x.dedicacion, 0); return <option key={p2.id} value={p2.id} disabled={usado >= 100}>{p2.nombre} · {p2.rol}{usado > 0 ? ` (${100 - usado}% disp.)` : ''}</option>; })}
      </select><input type="number" min={5} max={100} step={5} aria-label={`Dedicación ${n + 1}`} value={pe.dedicacion} onChange={e => setPerfiles(perfiles.map((x, i) => i === n ? { ...x, dedicacion: Number(e.target.value) } : x))} style={{ width: 90 }} /><span className="muted" style={{ fontSize: 11 }}>%</span><button type="button" className="icon-btn" aria-label={`Quitar persona ${n + 1}`} onClick={() => setPerfiles(perfiles.filter((_, i) => i !== n))}>×</button></div>)}<button type="button" className="text-button" onClick={() => setPerfiles([...perfiles, { personaId: '', dedicacion: 50 }])}>+ Asignar persona</button></>}
    {step === 4 && <>{metricas.map((m, n) => { const set = (k: keyof typeof m) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setMetricas(metricas.map((x, i) => i === n ? { ...x, [k]: e.target.value } : x));
        return <div key={n} className="wizard-metrica">
          <div className="wizard-row"><input aria-label={`Métrica ${n + 1}`} value={m.nombre} onChange={set('nombre')} maxLength={500} placeholder="Indicador" /><input aria-label={`Meta ${n + 1}`} value={m.meta} onChange={set('meta')} maxLength={500} placeholder="Meta" /><input aria-label={`Unidad ${n + 1}`} value={m.unidad} onChange={set('unidad')} maxLength={50} placeholder="Unidad" /><button type="button" className="icon-btn" aria-label={`Quitar métrica ${n + 1}`} onClick={() => setMetricas(metricas.filter((_, i) => i !== n))}>×</button></div>
          <div className="wizard-row"><input aria-label={`Vínculo ${n + 1}`} value={m.vinculo} onChange={set('vinculo')} maxLength={500} placeholder="Vínculo (opcional)" /><input aria-label={`Línea base ${n + 1}`} value={m.lineaBase} onChange={set('lineaBase')} maxLength={200} placeholder="Línea base" /><input aria-label={`Fecha línea base ${n + 1}`} type="date" value={m.fechaLineaBase} onChange={set('fechaLineaBase')} /><input aria-label={`Fecha meta ${n + 1}`} type="date" value={m.fechaMeta} onChange={set('fechaMeta')} /></div>
        </div>; })}<button type="button" className="text-button" onClick={() => setMetricas([...metricas, { nombre: '', meta: '', unidad: '', vinculo: '', definicion: '', lineaBase: '', fechaLineaBase: '', fechaMeta: '' }])}>+ Agregar métrica</button></>}
    {err && <p className="form-error" role="alert">{err}</p>}
    <div className="form-actions"><button type="button" className="secondary" onClick={() => step ? setStep(step - 1) : close()}>{step ? 'Atrás' : 'Cancelar'}</button>{step < 4 ? <button type="button" className="primary" onClick={next}>Siguiente</button> : <button type="button" className="primary" disabled={busy} onClick={() => void submit()}>Crear proyecto</button>}</div>
  </div></Modal>;
}
export function PilarForm({ close }: { close: () => void }) {
  const p = usePlanner(s => s.proyectoActivo)!; const mutate = usePlanner(s => s.mutate);
  const [busy, setBusy] = useState(false); const [color, setColor] = useState(pilarColor(p.pilares.length));
  return <Modal title="Nueva línea de trabajo" close={close}><form onSubmit={async e => { e.preventDefault(); const f = new FormData(e.currentTarget); setBusy(true); if (await mutate('POST', 'pilares', { proyectoId: p.id, nombre: String(f.get('nombre')).trim(), color })) close(); setBusy(false); }}><label>Nombre<input name="nombre" required maxLength={500} autoFocus /></label><fieldset className="swatches"><legend>Color</legend>{[0, 1, 2, 3, 4].map(n => <label key={n} className={`swatch ${color === pilarColor(n) ? 'on' : ''}`} aria-label={`Color ${n + 1}`}><input type="radio" name="color" value={pilarColor(n)} checked={color === pilarColor(n)} onChange={() => setColor(pilarColor(n))} /><i style={{ background: pilarColor(n) }} /></label>)}</fieldset><div className="form-actions"><button type="button" onClick={close}>Cancelar</button><button className="primary" disabled={busy}>Crear línea de trabajo</button></div></form></Modal>;
}
export function PilarEdit({ pilar, close }: { pilar: Pilar; close: () => void }) {
  const mutate = usePlanner(s => s.mutate);
  const [nombre, setNombre] = useState(pilar.nombre); const [color, setColor] = useState(pilar.color);
  return <div className="pilar-edit">
    <input aria-label="Nombre de la línea" value={nombre} onChange={e => setNombre(e.target.value)} maxLength={500} />
    <div className="swatches">{[0, 1, 2, 3, 4].map(n => <button key={n} type="button" className={`swatch ${color === pilarColor(n) ? 'on' : ''}`} aria-label={`Color ${n + 1}`} onClick={() => setColor(pilarColor(n))}><i style={{ background: pilarColor(n) }} /></button>)}</div>
    <div className="form-actions"><button type="button" className="text-button" onClick={close}>Cancelar</button><button className="primary" onClick={async () => { if (nombre.trim() && await mutate('PATCH', `pilares/${pilar.id}`, { nombre: nombre.trim(), color })) close(); }}>Guardar</button></div>
  </div>;
}

export function TaskForm({ close }: { close: () => void }) {
  const p = usePlanner(s => s.proyectoActivo)!; const mutate = usePlanner(s => s.mutate); const [busy, setBusy] = useState(false);
  return <Modal title="Nueva actividad" close={close}><form onSubmit={async e => {
    e.preventDefault(); const f = new FormData(e.currentTarget); const iniciativaId = String(f.get('iniciativaId')); const titulo = String(f.get('titulo')).trim(); if (!titulo) return; setBusy(true);
    if (await mutate('POST', 'tareas', { iniciativaId, titulo })) {
      const tarea = [...(iniciativas(usePlanner.getState().proyectoActivo!).find(i => i.id === iniciativaId)?.tareas ?? [])].reverse().find(t => t.titulo === titulo);
      for (const linea of String(f.get('subtareas') ?? '').split('\n').map(l => l.trim()).filter(Boolean)) if (tarea) await mutate('POST', 'subtareas', { tareaId: tarea.id, titulo: linea });
      close();
    } setBusy(false);
  }}><label>Hito<select name="iniciativaId" required>{p.pilares.map(pl => <optgroup key={pl.id} label={pl.nombre}>{pl.iniciativas.map(i => <option key={i.id} value={i.id}>{i.codigo} · {i.nombre}</option>)}</optgroup>)}</select></label><label>Título<input name="titulo" required maxLength={500} autoFocus /></label><label>Tareas (una por línea)<textarea name="subtareas" rows={3} /></label><div className="form-actions"><button type="button" onClick={close}>Cancelar</button><button className="primary" disabled={busy}>Crear actividad</button></div></form></Modal>;
}
export function InitiativeForm({ initial, close }: { initial?: Iniciativa; close: () => void }) {
  const p = usePlanner(s => s.proyectoActivo)!; const mutate = usePlanner(s => s.mutate); const personas = usePlanner(s => s.personas); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    setBusy(true);
    const codigo = String(f.get('codigo')).trim(); const personaId = String(f.get('personaId'));
    const data = { pilarId: String(f.get('pilarId')), ...(codigo ? { codigo } : {}), nombre: String(f.get('nombre')).trim(), estado: String(f.get('estado')), prioridad: String(f.get('prioridad')), ...(personaId ? { personaId } : {}), ...(initial ? {} : { start: p.fechaLimite, end: p.fechaLimite }), horasEstimadas: Number(f.get('horasEstimadas')) };
    if (await mutate(initial ? 'PATCH' : 'POST', initial ? `iniciativas/${initial.id}` : 'iniciativas', data)) close(); setBusy(false);
  }
  return <Modal title={initial ? 'Editar hito' : 'Nuevo hito'} close={close}><form onSubmit={submit}><div className="form-grid"><label>Código (opcional, se auto-asigna)<input name="codigo" defaultValue={initial?.codigo} maxLength={50} placeholder="CHK-101" /></label><label>Línea de trabajo<select name="pilarId" defaultValue={initial?.pilarId}>{p.pilares.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></label></div><label>Nombre del hito<input name="nombre" required defaultValue={initial?.nombre} maxLength={500} /></label><div className="form-grid"><label>Estado<select name="estado" defaultValue={initial?.estado ?? 'Backlog'}><option value="Backlog">Backlog</option><option value="Todo">Todo</option><option value="In_progress">In progress</option><option value="In_review">In review</option><option value="Done">Done</option></select></label><label>Prioridad<select name="prioridad" defaultValue={initial?.prioridad ?? 'Medium'}><option value="High">High</option><option value="Medium">Medium</option><option value="Low">Low</option></select></label><label>Responsable<select name="personaId" defaultValue={initial?.personaId ?? ''}><option value="">Sin asignar</option>{personas.map(pe => <option key={pe.id} value={pe.id}>{pe.nombre}</option>)}</select></label><label>Horas estimadas<input name="horasEstimadas" type="number" min={0} required defaultValue={initial?.horasEstimadas ?? 0} /></label></div>{error && <p className="form-error" role="alert">{error}</p>}<div className="form-actions"><button type="button" onClick={close}>Cancelar</button><button className="primary" disabled={busy}>Guardar hito</button></div></form></Modal>;
}
export function Confirm({ title, message, action, close }: { title: string; message: string; action: () => Promise<boolean>; close: () => void }) {
  const [busy, setBusy] = useState(false);
  return <Modal title={title} close={close}><p>{message}</p><div className="form-actions"><button onClick={close}>Cancelar</button><button className="danger" disabled={busy} onClick={async () => { setBusy(true); if (await action()) close(); setBusy(false); }}>Eliminar</button></div></Modal>;
}
