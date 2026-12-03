import React, { useState, useEffect, useRef } from 'react';

// ---------- icons (stroke, 24px grid) ----------
const P = {
  sidebarL: 'M3 3h18v18H3zM9 3v18', sidebarR: 'M3 3h18v18H3zM15 3v18',
  undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3', redo: 'M15 14l5-5-5-5M20 9H10a6 6 0 000 12h3',
  save: 'M19 21H5a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v11a2 2 0 01-2 2zM17 21v-8H7v8M7 3v5h8',
  desktop: 'M2 4h20v12H2zM8 20h8M12 16v4', tablet: 'M5 2h14v20H5zM11 18h2', phone: 'M8 2h8v20H8zM11 18h2',
  eye: 'M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12zM12 9a3 3 0 100 6 3 3 0 000-6z', eyeOff: 'M17.9 17.9A10.9 10.9 0 0112 20C5 20 1 12 1 12a18.6 18.6 0 015.1-5.9M9.9 4.2A9 9 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.2 3.2M1 1l22 22',
  trash: 'M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6', copy: 'M9 9h11v11H9zM5 15H4V4h11v1', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14',
  up: 'M18 15l-6-6-6 6', down: 'M6 9l6 6 6-6', right: 'M9 18l6-6-6-6', left: 'M15 18l-6-6 6-6', x: 'M18 6L6 18M6 6l12 12', check: 'M20 6L9 17l-5-5',
  layers: 'M12 2l10 5-10 5L2 7l10-5zM2 17l10 5 10-5M2 12l10 5 10-5', image: 'M3 3h18v18H3zM8.5 10a1.5 1.5 0 100-3 1.5 1.5 0 000 3zM21 15l-5-5L5 21',
  play: 'M5 3l14 9-14 9V3z', grid: 'M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z', layout: 'M3 3h18v18H3zM3 9h18M9 21V9',
  palette: 'M12 2a10 10 0 000 20c1.1 0 2-.9 2-2 0-.5-.2-1-.5-1.300-.3-.4-.5-.8-.5-1.300 0-1.100.9-2 2-2h2.300A4.900 4.900 0 0022 10.100C22 5.600 17.500 2 12 2zM6.500 12a1 1 0 100-2 1 1 0 000 2zM9.500 7.500a1 1 0 100-2 1 1 0 000 2zM14.500 7.500a1 1 0 100-2 1 1 0 000 2z',
  file: 'M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8zM14 2v6h6', settings: 'M12 15a3 3 0 100-6 3 3 0 000 6zM19.400 15a1.700 1.700 0 00.3 1.800l.1.1a2 2 0 11-2.800 2.800l-.1-.1a1.700 1.700 0 00-1.800-.3 1.700 1.700 0 00-1 1.500V21a2 2 0 01-4 0v-.1a1.700 1.700 0 00-1.100-1.500 1.700 1.700 0 00-1.800.3l-.1.1a2 2 0 11-2.800-2.800l.1-.1a1.700 1.700 0 00.3-1.800 1.700 1.700 0 00-1.500-1H3a2 2 0 010-4h.1a1.700 1.700 0 001.500-1.100 1.700 1.700 0 00-.3-1.800l-.1-.1a2 2 0 112.800-2.800l.1.1a1.700 1.700 0 001.800.3H9a1.700 1.700 0 001-1.500V3a2 2 0 014 0v.1a1.700 1.700 0 001 1.500 1.700 1.700 0 001.800-.3l.1-.1a2 2 0 112.800 2.800l-.1.1a1.700 1.700 0 00-.3 1.800V9a1.700 1.700 0 001.500 1H21a2 2 0 010 4h-.1a1.700 1.700 0 00-1.500 1z',
  upload: 'M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12', zap: 'M13 2L3 14h9l-1 8 10-12h-9l1-8z', rocket: 'M4.500 16.500c-1.500 1.300-2 5-2 5s3.700-.5 5-2c.7-.8.700-2.100-.1-2.900a2.200 2.200 0 00-2.900-.1zM12 15l-3-3a22 22 0 012-3.900A12.900 12.900 0 0122 2c0 2.700-.8 7.500-6 11a22 22 0 01-4 2z',
  history: 'M3 12a9 9 0 109-9 9 9 0 00-6.700 3L3 8M3 3v5h5M12 7v5l4 2', external: 'M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6M15 3h6v6M10 14L21 3', grip: 'M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01',
  link: 'M10 13a5 5 0 007.500.5l3-3a5 5 0 00-7-7l-1.700 1.700M14 11a5 5 0 00-7.500-.5l-3 3a5 5 0 007 7l1.700-1.700', cursor: 'M3 3l7 18 2.500-7.500L20 11 3 3z', type: 'M4 7V4h16v3M9 20h6M12 4v16',
  box: 'M21 16V8l-9-5-9 5v8l9 5 9-5zM3.300 7L12 12l8.700-5M12 22V12', film: 'M2 2h20v20H2zM7 2v20M17 2v20M2 12h20M2 7h5M2 17h5M17 17h5M17 7h5', help: 'M12 22a10 10 0 100-20 10 10 0 000 20zM9.100 9a3 3 0 015.800 1c0 2-3 3-3 3M12 17h.01',
  home: 'M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2zM9 22V12h6v10', folder: 'M22 19a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2h5l2 3h9a2 2 0 012 2z', search: 'M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.300-4.300',
};
export const Icon = ({ n, size = 16, ...p }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}><path d={P[n] || P.help} /></svg>
);

export const Btn = ({ children, icon, kind = '', small, ...p }) => (
  <button type="button" className={`btn ${kind} ${small ? 'sm' : ''}`} {...p}>{icon && <Icon n={icon} size={small ? 13 : 15} />}{children}</button>
);
export const IconBtn = ({ n, title, active, danger, size = 16, ...p }) => (
  <button type="button" className={`ibtn${active ? ' on' : ''}${danger ? ' danger' : ''}`} title={title} aria-label={title} {...p}><Icon n={n} size={size} /></button>
);

export const Row = ({ label, hint, children, wide }) => (
  <div className={`frow${wide ? ' wide' : ''}`}>{label != null && <label className="flabel">{label}{hint && <span className="fhint" title={hint}> ⓘ</span>}</label>}<div className="fctl">{children}</div></div>
);

export function Text({ value, onChange, placeholder, multiline, rows = 3, mono, ...p }) {
  const Tag = multiline ? 'textarea' : 'input';
  return <Tag className={`inp${mono ? ' mono' : ''}`} value={value ?? ''} placeholder={placeholder} rows={multiline ? rows : undefined} onChange={(e) => onChange(e.target.value)} {...p} />;
}

export function Num({ value, onChange, min, max, step = 1, unit, placeholder }) {
  const [draft, setDraft] = useState(null);
  const shown = draft ?? (value === '' || value == null ? '' : String(value));
  const commit = (s) => {
    setDraft(null);
    if (s === '' || s == null) return onChange('');
    let n = Number(s); if (!Number.isFinite(n)) return;
    if (min != null) n = Math.max(min, n); if (max != null) n = Math.min(max, n);
    onChange(n);
  };
  return (
    <div className="numwrap">
      <input className="inp" inputMode="decimal" value={shown} placeholder={placeholder} onChange={(e) => { setDraft(e.target.value); const n = Number(e.target.value); if (e.target.value !== '' && Number.isFinite(n) && (min == null || n >= min) && (max == null || n <= max)) onChange(n); }}
        onBlur={(e) => commit(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') commit(e.target.value); if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); const cur = Number(shown) || 0; commit(+(cur + (e.key === 'ArrowUp' ? 1 : -1) * step * (e.shiftKey ? 10 : 1)).toFixed(3)); } }} />
      {unit && <span className="unit">{unit}</span>}
    </div>
  );
}

const LEN_OK = /^(auto|none|0|-?\d*\.?\d+(px|rem|em|%|vw|vh|vmin|vmax|ch)|(calc|min|max|clamp)\(.*\))$/i;
/** CSS length: bare numbers become px; arrow keys step; empty = inherit. */
export function Len({ value, onChange, placeholder, unitless }) {
  const [draft, setDraft] = useState(null);
  const shown = draft ?? (value ?? '');
  const norm = (s) => { s = s.trim(); if (!s) return ''; if (/^-?\d*\.?\d+$/.test(s)) return unitless ? s : (s === '0' ? '0' : `${s}px`); return s; };
  const commit = (s) => { setDraft(null); const v = norm(s); if (v === '' || LEN_OK.test(v) || (unitless && /^-?\d*\.?\d+$/.test(v))) onChange(v); };
  return (
    <input className="inp" value={shown} placeholder={placeholder} onChange={(e) => { setDraft(e.target.value); if (LEN_OK.test(e.target.value.trim())) onChange(e.target.value.trim()); }}
      onBlur={(e) => commit(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit(e.target.value);
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault();
          const m = String(shown || placeholder || '0').match(/^(-?\d*\.?\d+)(.*)$/); if (!m) return;
          const n = +(Number(m[1]) + (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 10 : 1) * (/rem|em/.test(m[2]) ? 0.1 : 1)).toFixed(2);
          commit(`${n}${m[2] || (unitless ? '' : 'px')}`);
        }
      }} />
  );
}

export const Select = ({ value, onChange, options, placeholder, ...p }) => (
  <select className="inp" value={value ?? ''} onChange={(e) => onChange(e.target.value)} {...p}>
    {placeholder != null && <option value="">{placeholder}</option>}
    {options.map((o) => (Array.isArray(o.options)
      ? <optgroup key={o.label} label={o.label}>{o.options.map((x) => <option key={x.value ?? x} value={x.value ?? x}>{x.label ?? x}</option>)}</optgroup>
      : <option key={o.value ?? o} value={o.value ?? o}>{o.label ?? o}</option>))}
  </select>
);

export const Toggle = ({ value, onChange, label }) => (
  <label className="toggle"><input type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked)} /><span className="track"><span className="thumb" /></span>{label && <span className="tlabel">{label}</span>}</label>
);

export const Seg = ({ value, onChange, options, small }) => (
  <div className={`seg${small ? ' sm' : ''}`} role="group">
    {options.map((o) => { const v = o.value ?? o; return <button type="button" key={v} className={value === v ? 'on' : ''} title={o.title || o.label} onClick={() => onChange(value === v && o.toggle ? '' : v)}>{o.icon ? <Icon n={o.icon} size={14} /> : (o.label ?? o)}</button>; })}
  </div>
);

export function Slider({ value, onChange, min = 0, max = 100, step = 1, unit }) {
  return (
    <div className="slider"><input type="range" min={min} max={max} step={step} value={Number(value) || 0} onChange={(e) => onChange(Number(e.target.value))} /><Num value={value} onChange={(v) => onChange(v === '' ? 0 : v)} min={min} step={step} unit={unit} /></div>
  );
}

export const THEME_TOKENS = [['bg', 'Background'], ['bgAlt', 'Panel'], ['bgGlow', 'Glow'], ['ink', 'Text'], ['inkSoft', 'Soft text'], ['muted', 'Muted'], ['accent', 'Accent'], ['line', 'Lines']];
const kebab = (s) => s.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());
const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
/** Colour: picker + text + theme swatches (stores var(--accent) so the whole site re-themes). */
export function Color({ value, onChange, placeholder, theme, hex }) {
  const resolve = (v) => { const m = String(v || '').match(/^var\(--([a-z-]+)\)$/); if (m && theme) { const k = THEME_TOKENS.find(([t]) => kebab(t) === m[1]); if (k) return theme.colors[k[0]]; } return v; };
  const picker = resolve(value || placeholder);
  const asHex = HEX.test(picker || '') ? (picker.length === 4 ? '#' + [...picker.slice(1)].map((c) => c + c).join('') : picker) : '#000000';
  return (
    <div className="colorwrap">
      <input type="color" value={asHex} onChange={(e) => onChange(e.target.value)} />
      <input className="inp" value={value ?? ''} placeholder={placeholder || 'inherit'} onChange={(e) => onChange(e.target.value.trim())} />
      {value && !hex ? <button type="button" className="mini" title="Reset" onClick={() => onChange('')}><Icon n="x" size={12} /></button> : null}
      {theme && !hex && <div className="swatches">{THEME_TOKENS.map(([k, l]) => <button type="button" key={k} className={`sw${value === `var(--${kebab(k)})` ? ' on' : ''}`} title={l} style={{ background: theme.colors[k] }} onClick={() => onChange(`var(--${kebab(k)})`)} />)}</div>}
    </div>
  );
}

export function Accordion({ title, count, defaultOpen, children, right, id }) {
  const key = id ? `pse-acc-${id}` : null;
  const [open, setOpen] = useState(() => { try { const s = key && localStorage.getItem(key); return s == null ? !!defaultOpen : s === '1'; } catch { return !!defaultOpen; } });
  const toggle = () => { setOpen(!open); try { key && localStorage.setItem(key, !open ? '1' : '0'); } catch {} };
  return (
    <section className={`acc${open ? ' open' : ''}`}>
      <header onClick={toggle}><Icon n="right" size={13} className="chev" /><span>{title}</span>{count ? <em className="badge">{count}</em> : null}<span className="grow" />{right}</header>
      {open && <div className="accbody">{children}</div>}
    </section>
  );
}

export const Empty = ({ icon = 'cursor', title, children }) => (
  <div className="empty"><Icon n={icon} size={26} /><strong>{title}</strong><p>{children}</p></div>
);

export function useOutside(ref, fn) {
  useEffect(() => { const h = (e) => { if (ref.current && !ref.current.contains(e.target)) fn(); }; document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h); }, [ref, fn]);
}

export function Modal({ title, onClose, children, wide, footer }) {
  useEffect(() => { const h = (e) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, [onClose]);
  return (
    <div className="modal-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`modal${wide ? ' wide' : ''}`} role="dialog" aria-label={title}>
        <header><h3>{title}</h3><IconBtn n="x" title="Close" onClick={onClose} /></header>
        <div className="modal-body">{children}</div>
        {footer && <footer>{footer}</footer>}
      </div>
    </div>
  );
}

/** Drag handle on a panel's inner edge. Pointer capture keeps the drag alive over the canvas iframe. Double-click resets. */
export function Resizer({ side, width, min, max, onChange, onReset }) {
  const start = useRef(null);
  const down = (e) => { e.currentTarget.setPointerCapture(e.pointerId); start.current = { x: e.clientX, w: width }; document.body.classList.add('resizing'); };
  const move = (e) => { if (!start.current) return; const dx = e.clientX - start.current.x; onChange(start.current.w + (side === 'right' ? -dx : dx)); };
  const up = () => { start.current = null; document.body.classList.remove('resizing'); };
  const key = (e) => { const st = e.shiftKey ? 40 : 10; if (e.key === 'ArrowLeft') onChange(width + (side === 'right' ? st : -st)); else if (e.key === 'ArrowRight') onChange(width + (side === 'right' ? -st : st)); else return; e.preventDefault(); };
  return <div className={`resizer rz-${side}`} role="separator" aria-orientation="vertical" aria-valuenow={width} aria-valuemin={min} aria-valuemax={max} tabIndex={0} title="Drag to resize · double-click to reset" data-testid={`resizer-${side}`}
    onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onDoubleClick={onReset} onKeyDown={key} />;
}
