'use client';
import { CSSProperties, ReactElement, ReactNode, cloneElement, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
export function Modal({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => { const previous = document.activeElement; const dialog = ref.current; dialog?.showModal(); dialog?.querySelector<HTMLElement>('input:not([type=hidden]),select,textarea')?.focus(); return () => { dialog?.close(); if (previous instanceof HTMLElement && previous.isConnected) previous.focus(); }; }, []);
  return <dialog ref={ref} className="modal" aria-labelledby={titleId} onKeyDown={e => {
    if (e.key !== 'Tab') return;
    const controls = [...e.currentTarget.querySelectorAll<HTMLElement>('button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),a[href],[tabindex="0"]')].filter(el => el.getClientRects().length > 0);
    const first = controls[0]; const last = controls[controls.length - 1];
    if (!first) { e.preventDefault(); return; }
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }} onCancel={e => { e.preventDefault(); close(); }} onClick={e => { if (e.target === e.currentTarget) close(); }}><div className="modal-head"><h2 id={titleId}>{title}</h2><button aria-label="Cerrar" onClick={close}>✕</button></div>{children}</dialog>;
}
export function Progress({ value, color = '#1f4fd1' }: { value: number; color?: string }) { return <div className="progress" role="progressbar" aria-label="Avance" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${value}%`, background: color }} /></div>; }
export function EstadoChip({ estado }: { estado: string }) { const label = estado === 'In_progress' ? 'In progress' : estado === 'In_review' ? 'In review' : estado; return <span className={`status ${estado === 'Done' ? 'complete' : estado === 'In_progress' || estado === 'In_review' ? 'active' : ''}`}>{label}</span>; }

export function Tooltip({ text, children, className = '', style }: { text: string; children: ReactElement<{ 'aria-describedby'?: string }>; className?: string; style?: CSSProperties }) {
  const id = useId(); const [position, setPosition] = useState<{ left: number; top: number; above: boolean }>();
  const show = (element: HTMLElement) => { const r = element.getBoundingClientRect(); const above = r.top > 150; setPosition({ left: Math.max(12, Math.min(r.left, window.innerWidth - 312)), top: above ? r.top - 8 : r.bottom + 8, above }); };
  return <span className={`tooltip-host ${className}`} style={style} onMouseEnter={e => show(e.currentTarget)} onMouseLeave={() => setPosition(undefined)} onFocus={e => show(e.currentTarget)} onBlur={() => setPosition(undefined)} onKeyDown={e => { if (e.key === 'Escape') setPosition(undefined); }}>{cloneElement(children, { 'aria-describedby': id })}{position && createPortal(<span id={id} role="tooltip" className="tooltip" style={{ left: position.left, top: position.top, transform: position.above ? 'translateY(-100%)' : undefined }}>{text}</span>, document.body)}</span>;
}
