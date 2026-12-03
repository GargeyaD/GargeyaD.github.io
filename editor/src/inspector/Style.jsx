import React, { useMemo, useState } from 'react';
import { useStore } from '../store.js';
import { canvasApi } from '../canvas/canvasApi.js';
import { PROPS, BREAKPOINTS } from '../../../shared/styles.js';
import { FONT_CATALOG } from '../../../shared/fonts.js';
import { Btn, IconBtn, Row, Len, Num, Select, Seg, Color, Slider, Text, Accordion, Icon } from '../ui.jsx';
import { AssetField } from '../panels/Assets.jsx';

let clip = null; // copied style source id
const BPS = ['base', 'tablet', 'mobile'];
const rgbToHex = (v) => { const m = String(v || '').match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)$/); if (!m) return v; if (m[4] !== undefined && Number(m[4]) === 0) return 'transparent'; return '#' + [m[1], m[2], m[3]].map((x) => Number(x).toString(16).padStart(2, '0')).join(''); };

function useStyle(id) {
  const st = useStore((s) => s.site.styles[id]), presets = useStore((s) => s.site.presets), bp = useStore((s) => s.bp), tick = useStore((s) => s.renderTick), zoom = useStore((s) => s.zoom);
  const theme = useStore((s) => s.site.theme);
  const comp = useMemo(() => canvasApi.current?.computed(id, Object.keys(PROPS)) || {}, [id, bp, tick, zoom, st]);
  const pre = st?.preset ? presets[st.preset] : null;
  const order = bp === 'base' ? ['base'] : bp === 'tablet' ? ['tablet', 'base'] : ['mobile', 'tablet', 'base'];
  const own = (p) => st?.[bp]?.[p];
  const inherited = (p) => { for (const b of order) { const v = (b === bp ? undefined : st?.[b]?.[p]) ?? pre?.[b]?.[p]; if (v != null) return v; } return undefined; };
  const set = (p, v) => useStore.getState().setStyle(id, bp, p, v);
  return { st, bp, own, inherited, set, comp, theme, ph: (p) => inherited(p) ?? (/color|background-color/i.test(p) ? rgbToHex(comp[p]) : comp[p]) };
}

function SField({ f, S }) {
  const v = S.own(f.prop) ?? '';
  const ph = S.ph(f.prop);
  const label = <>{f.label}{S.own(f.prop) != null && <i className="dot" title="Set at this breakpoint" />}</>;
  let ctl;
  if (f.t === 'len') ctl = <Len value={v} onChange={(x) => S.set(f.prop, x)} placeholder={ph} unitless={f.unitless} />;
  else if (f.t === 'num') ctl = <Len value={v} onChange={(x) => S.set(f.prop, x)} placeholder={ph} unitless />;
  else if (f.t === 'sel') ctl = <Select value={v} onChange={(x) => S.set(f.prop, x)} placeholder={ph ? `${ph}` : 'Default'} options={f.options} />;
  else if (f.t === 'seg') ctl = <Seg small value={v} onChange={(x) => S.set(f.prop, x)} options={f.options.map((o) => ({ ...o, toggle: true }))} />;
  else if (f.t === 'color') ctl = <Color value={v} onChange={(x) => S.set(f.prop, x)} placeholder={ph} theme={S.theme} />;
  else if (f.t === 'font') ctl = <Select value={v} onChange={(x) => S.set(f.prop, x)} placeholder="Inherited" options={[{ label: 'Theme', options: [{ value: '$display', label: 'Heading font' }, { value: '$body', label: 'Body font' }] }, ...['sans-serif', 'serif', 'monospace'].map((c) => ({ label: c, options: FONT_CATALOG.filter((x) => x.cat === c).map((x) => x.name) })), ...(S.theme.customFonts.length ? [{ label: 'Your fonts', options: S.theme.customFonts.map((x) => x.family) }] : [])]} />;
  else if (f.t === 'range') ctl = <Slider value={v === '' ? Number(ph) || 1 : v} min={f.min} max={f.max} step={f.step} onChange={(x) => S.set(f.prop, x)} />;
  else ctl = <Text value={v} onChange={(x) => S.set(f.prop, x)} placeholder={ph} list={f.list} />;
  return <Row label={label}>{ctl}</Row>;
}

const opt = (...a) => a.map((x) => (Array.isArray(x) ? { value: x[0], label: x[1] } : x));
const SIDES = ['Top', 'Right', 'Bottom', 'Left'];

function BoxModel({ S }) {
  const [linked, setLinked] = useState(false);
  const setAll = (kind, v) => useStore.getState().setStyles(STYLE_ID.current, S.bp, Object.fromEntries(SIDES.map((s) => [`${kind}${s}`, v])));
  const side = (kind, s) => {
    const prop = `${kind}${s}`;
    return <Len key={prop} value={S.own(prop) ?? ''} placeholder={S.ph(prop)} onChange={(x) => (linked ? setAll(kind, x) : S.set(prop, x))} />;
  };
  const Box = ({ kind, title }) => (
    <div className={`bm ${kind}`}><span className="bmt">{title}</span><div className="bmgrid"><div className="t">{side(kind, 'Top')}</div><div className="l">{side(kind, 'Left')}</div><div className="r">{side(kind, 'Right')}</div><div className="b">{side(kind, 'Bottom')}</div></div></div>
  );
  return (<><div className="bar"><IconBtn n="link" active={linked} title="Link all four sides" onClick={() => setLinked(!linked)} /><small className="hint">{linked ? 'Editing all sides together' : 'Link sides to edit together'}</small></div><Box kind="margin" title="Margin (outside)" /><Box kind="padding" title="Padding (inside)" /></>);
}
const STYLE_ID = { current: null };

// ---------- gradient ----------
function splitTop(s) { const out = []; let d = 0, cur = ''; for (const ch of s) { if (ch === '(') d++; if (ch === ')') d--; if (ch === ',' && d === 0) { out.push(cur.trim()); cur = ''; } else cur += ch; } if (cur.trim()) out.push(cur.trim()); return out; }
export function parseGradient(v) {
  const m = String(v || '').match(/^(linear|radial)-gradient\((.*)\)$/is); if (!m) return null;
  const parts = splitTop(m[2]); let angle = 135;
  if (/^-?\d+(\.\d+)?deg$/.test(parts[0] || '')) angle = parseFloat(parts.shift());
  else if (/^(circle|ellipse|to |at |closest|farthest)/.test(parts[0] || '')) parts.shift();
  const stops = parts.map((p) => { const mm = p.match(/^(.*?)(?:\s+(-?[\d.]+)%)?$/s); return { color: mm[1].trim(), pos: mm[2] === undefined ? null : Number(mm[2]) }; });
  if (stops.length < 2) return null;
  stops.forEach((s, i) => { if (s.pos == null) s.pos = Math.round((i / (stops.length - 1)) * 100); });
  return { type: m[1], angle, stops };
}
export const buildGradient = (g) => `${g.type}-gradient(${g.type === 'linear' ? `${Math.round(g.angle)}deg` : 'circle at center'}, ${g.stops.map((s) => `${s.color} ${Math.round(s.pos)}%`).join(', ')})`;

function GradientEditor({ value, onChange, theme }) {
  const g = parseGradient(value);
  if (!g) return <Text value={value} onChange={onChange} placeholder="linear-gradient(135deg, #000 0%, #333 100%)" />;
  const up = (patch) => onChange(buildGradient({ ...g, ...patch }));
  const setStop = (i, patch) => up({ stops: g.stops.map((s, j) => (j === i ? { ...s, ...patch } : s)) });
  return (
    <div className="grad">
      <div className="gradbar" style={{ background: buildGradient({ ...g, type: 'linear', angle: 90 }).replace(/var\(--([a-z-]+)\)/g, (m) => m) }} />
      <Row label="Type"><Seg small value={g.type} onChange={(t) => up({ type: t })} options={[{ value: 'linear', label: 'Linear' }, { value: 'radial', label: 'Radial' }]} /></Row>
      {g.type === 'linear' && <Row label="Angle"><Slider value={g.angle} min={0} max={360} step={5} unit="°" onChange={(a) => up({ angle: a })} /></Row>}
      {g.stops.map((s, i) => (
        <div className="stop" key={i}>
          <Color value={s.color} onChange={(c) => c && setStop(i, { color: c })} theme={theme} />
          <Num value={s.pos} min={0} max={100} unit="%" onChange={(p) => setStop(i, { pos: p === '' ? 0 : p })} />
          {g.stops.length > 2 && <IconBtn n="x" danger title="Remove stop" onClick={() => up({ stops: g.stops.filter((_, j) => j !== i) })} />}
        </div>
      ))}
      {g.stops.length < 5 && <Btn small icon="plus" onClick={() => up({ stops: [...g.stops, { color: 'var(--accent)', pos: 100 }] })}>Add colour stop</Btn>}
    </div>
  );
}

function BackgroundGroup({ S, id }) {
  const img = S.own('backgroundImage') ?? '';
  const type = !img || img === 'none' ? 'none' : /gradient\(/.test(img) ? 'gradient' : 'image';
  const store = useStore.getState();
  const vid = useStore((s) => s.site.styles[id]?.base?.bgVideo) || '';
  const imgPath = (img.match(/url\(\s*["']?assets\/([^"')]+)/) || [])[1] || '';
  return (
    <>
      <SField S={S} f={{ t: 'color', prop: 'backgroundColor', label: 'Colour' }} />
      <Row label="Image layer">
        <Seg small value={type} onChange={(t) => { if (t === 'none') S.set('backgroundImage', ''); else if (t === 'gradient') S.set('backgroundImage', 'linear-gradient(135deg, var(--bg-alt) 0%, var(--bg) 100%)'); else S.set('backgroundImage', 'none'); }} options={[{ value: 'none', label: 'None' }, { value: 'gradient', label: 'Gradient' }, { value: 'image', label: 'Image' }]} />
      </Row>
      {type === 'gradient' && <GradientEditor value={img} onChange={(v) => S.set('backgroundImage', v)} theme={S.theme} />}
      {type === 'image' && (<>
        <Row label="Image"><AssetField value={imgPath} onChange={(p) => store.setStyles(id, S.bp, p ? { backgroundImage: `url(assets/${p})`, backgroundSize: 'cover', backgroundPosition: 'center', backgroundRepeat: 'no-repeat' } : { backgroundImage: '' })} filter={['image']} /></Row>
        <SField S={S} f={{ t: 'sel', prop: 'backgroundSize', label: 'Size', options: ['auto', 'cover', 'contain'] }} />
        <SField S={S} f={{ t: 'text', prop: 'backgroundPosition', label: 'Position', list: 'bgpos' }} />
        <datalist id="bgpos">{['center', 'top', 'bottom', 'left', 'right', 'center top', 'center bottom'].map((x) => <option key={x} value={x} />)}</datalist>
        <SField S={S} f={{ t: 'sel', prop: 'backgroundRepeat', label: 'Repeat', options: ['no-repeat', 'repeat', 'repeat-x', 'repeat-y'] }} />
        <SField S={S} f={{ t: 'sel', prop: 'backgroundAttachment', label: 'Scroll', options: [{ value: 'scroll', label: 'Scrolls with page' }, { value: 'fixed', label: 'Fixed (parallax-like)' }] }} />
      </>)}
      <Row label="Video" hint="A looping, muted background video. Applies at every screen size."><AssetField value={vid.replace(/^assets\//, '')} filter={['video']} onChange={(p) => store.setStyle(id, 'base', 'bgVideo', p ? `assets/${p}` : '')} /></Row>
    </>
  );
}

const SHADOWS = opt(['', 'None / default'], ['0 4px 14px rgba(0,0,0,.25)', 'Soft'], ['0 10px 30px rgba(0,0,0,.35)', 'Medium'], ['0 24px 60px rgba(0,0,0,.5)', 'Large'], ['0 0 28px color-mix(in srgb, var(--accent) 55%, transparent)', 'Accent glow'], ['none', 'Remove']);
const TEXT_ICONS = (a) => a;
const GROUPS = [
  { title: 'Layout', id: 'layout', fields: [
    { t: 'sel', prop: 'display', label: 'Display', options: ['block', 'flex', 'inline-flex', 'grid', 'inline-block', 'inline', 'none'] },
    { t: 'seg', prop: 'flexDirection', label: 'Direction', options: [{ value: 'row', label: 'Row' }, { value: 'column', label: 'Column' }] },
    { t: 'seg', prop: 'flexWrap', label: 'Wrap', options: [{ value: 'nowrap', label: 'No wrap' }, { value: 'wrap', label: 'Wrap' }] },
    { t: 'sel', prop: 'justifyContent', label: 'Justify', options: ['flex-start', 'center', 'flex-end', 'space-between', 'space-around', 'space-evenly'] },
    { t: 'sel', prop: 'alignItems', label: 'Align', options: ['stretch', 'flex-start', 'center', 'flex-end', 'baseline'] },
    { t: 'len', prop: 'gap', label: 'Gap' },
    { t: 'text', prop: 'gridTemplateColumns', label: 'Grid columns', list: 'gridcols' },
    { t: 'sel', prop: 'alignSelf', label: 'Align self', options: ['auto', 'stretch', 'flex-start', 'center', 'flex-end'] },
    { t: 'num', prop: 'flexGrow', label: 'Grow' }, { t: 'num', prop: 'order', label: 'Order' },
  ] },
  { title: 'Size', id: 'size', fields: [
    { t: 'len', prop: 'width', label: 'Width' }, { t: 'len', prop: 'height', label: 'Height' }, { t: 'len', prop: 'minHeight', label: 'Min height' }, { t: 'len', prop: 'maxHeight', label: 'Max height' },
    { t: 'len', prop: 'minWidth', label: 'Min width' }, { t: 'len', prop: 'maxWidth', label: 'Max width' },
    { t: 'sel', prop: 'aspectRatio', label: 'Aspect', options: ['1 / 1', '16 / 9', '4 / 3', '3 / 2', '21 / 9', '9 / 16'] },
    { t: 'sel', prop: 'objectFit', label: 'Image fit', options: ['cover', 'contain', 'fill', 'none', 'scale-down'] },
  ] },
  { title: 'Spacing', id: 'spacing', box: true, props: SIDES.flatMap((s) => [`margin${s}`, `padding${s}`]) },
  { title: 'Typography', id: 'type', fields: [
    { t: 'font', prop: 'fontFamily', label: 'Font' }, { t: 'len', prop: 'fontSize', label: 'Size' },
    { t: 'sel', prop: 'fontWeight', label: 'Weight', options: opt(['300', 'Light 300'], ['400', 'Regular 400'], ['500', 'Medium 500'], ['600', 'Semibold 600'], ['700', 'Bold 700'], ['800', 'Extra bold 800'], ['900', 'Black 900']) },
    { t: 'num', prop: 'lineHeight', label: 'Line height' }, { t: 'len', prop: 'letterSpacing', label: 'Letter space' },
    { t: 'seg', prop: 'textAlign', label: 'Align', options: ['left', 'center', 'right', 'justify'].map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1, v === 'justify' ? 4 : 3) })) },
    { t: 'sel', prop: 'textTransform', label: 'Case', options: ['none', 'uppercase', 'lowercase', 'capitalize'] },
    { t: 'sel', prop: 'fontStyle', label: 'Style', options: ['normal', 'italic'] }, { t: 'sel', prop: 'textDecoration', label: 'Decoration', options: ['none', 'underline', 'line-through'] },
    { t: 'color', prop: 'color', label: 'Colour' }, { t: 'text', prop: 'textShadow', label: 'Text shadow', list: 'tshadow' },
    { t: 'text', prop: 'webkitTextStroke', label: 'Text outline', list: 'tstroke' },
  ] },
  { title: 'Background', id: 'bg', bg: true, props: ['backgroundColor', 'backgroundImage', 'backgroundSize', 'backgroundPosition', 'backgroundRepeat', 'backgroundAttachment'] },
  { title: 'Border', id: 'border', fields: [
    { t: 'len', prop: 'borderWidth', label: 'Width' }, { t: 'sel', prop: 'borderStyle', label: 'Style', options: ['none', 'solid', 'dashed', 'dotted'] },
    { t: 'color', prop: 'borderColor', label: 'Colour' }, { t: 'len', prop: 'borderRadius', label: 'Radius' },
  ] },
  { title: 'Effects', id: 'fx', fields: [
    { t: 'sel', prop: 'boxShadow', label: 'Shadow', options: SHADOWS.filter((o) => o.value !== '') }, { t: 'text', prop: 'boxShadow', label: 'Shadow (custom)' },
    { t: 'range', prop: 'opacity', label: 'Opacity', min: 0, max: 1, step: 0.05 },
    { t: 'text', prop: 'filter', label: 'Filter', list: 'filters' }, { t: 'text', prop: 'backdropFilter', label: 'Backdrop', list: 'backdrops' },
    { t: 'sel', prop: 'mixBlendMode', label: 'Blend', options: ['normal', 'multiply', 'screen', 'overlay', 'difference'] },
    { t: 'sel', prop: 'overflow', label: 'Overflow', options: ['visible', 'hidden', 'auto'] }, { t: 'sel', prop: 'cursor', label: 'Cursor', options: ['auto', 'pointer', 'default', 'grab', 'text'] },
    { t: 'text', prop: 'transform', label: 'Transform', list: 'transforms' },
  ] },
  { title: 'Position', id: 'pos', fields: [
    { t: 'sel', prop: 'position', label: 'Position', options: ['static', 'relative', 'absolute', 'fixed', 'sticky'] },
    { t: 'len', prop: 'top', label: 'Top' }, { t: 'len', prop: 'right', label: 'Right' }, { t: 'len', prop: 'bottom', label: 'Bottom' }, { t: 'len', prop: 'left', label: 'Left' }, { t: 'num', prop: 'zIndex', label: 'Layer (z)' },
  ] },
];
const LISTS = { gridcols: ['1fr', 'repeat(2, 1fr)', 'repeat(3, 1fr)', 'repeat(4, 1fr)', '2fr 1fr', '1fr 2fr', 'repeat(auto-fit, minmax(240px, 1fr))'], tstroke: ['1px var(--line)', '1px var(--ink)', '2px var(--accent)'], tshadow: ['0 2px 12px rgba(0,0,0,.5)', '0 0 18px var(--accent)'], filters: ['blur(4px)', 'grayscale(1)', 'brightness(1.2)', 'saturate(1.5)', 'drop-shadow(0 8px 16px rgba(0,0,0,.4))'], backdrops: ['blur(10px)', 'blur(20px) saturate(1.4)'], transforms: ['rotate(-3deg)', 'scale(1.05)', 'translateY(-8px)', 'skewX(-6deg)'] };

export default function Style({ id }) {
  const S = useStyle(id);
  STYLE_ID.current = id;
  const s = useStore.getState();
  const presets = useStore((st) => st.site.presets), bp = S.bp;
  const total = BPS.reduce((n, b) => n + Object.keys(S.st?.[b] || {}).length, 0);
  const preset = S.st?.preset || '';
  return (
    <div>
      <div className={`bpnote bp-${bp}`}>
        <Icon n={bp === 'base' ? 'desktop' : bp === 'tablet' ? 'tablet' : 'phone'} size={15} />
        <span><strong>Editing {BREAKPOINTS[bp].label.toLowerCase()}</strong>{bp === 'base' ? ' — applies everywhere unless overridden.' : ` — only applies at ${BREAKPOINTS[bp].max}px wide and below. Grey values are inherited.`}</span>
      </div>
      <div className="presetbar">
        <Select value={preset} onChange={(v) => s.setPreset(id, v)} placeholder="No preset" options={Object.keys(presets)} />
        <Btn small icon="plus" title="Save this item's style as a reusable preset" onClick={() => s.openModal({ type: 'prompt', title: 'Save style preset as…', value: 'My style', onOk: (n) => s.savePreset(id, n) })}>Preset</Btn>
      </div>
      <div className="bar pad">
        <Btn small icon="copy" onClick={() => { clip = id; s.toast('Style copied'); }}>Copy</Btn>
        <Btn small onClick={() => { if (clip && clip !== id) { s.copyStyle(clip, id); s.toast('Style pasted'); } else s.toast('Copy a style from another item first', 'error'); }}>Paste</Btn>
        <span className="grow" />
        <Btn small kind="danger" disabled={!total && !preset} onClick={() => s.clearStyles(id)}>Reset all</Btn>
      </div>
      {GROUPS.map((g) => {
        const props = g.props || g.fields.map((f) => f.prop);
        const count = new Set(props.filter((p) => S.own(p) != null)).size + (g.bg && S.st?.base?.bgVideo ? 1 : 0);
        return (
          <Accordion key={g.id} title={g.title} count={count} id={`st-${g.id}`} defaultOpen={g.id === 'type' || g.id === 'spacing'}>
            {g.box ? <BoxModel S={S} /> : g.bg ? <BackgroundGroup S={S} id={id} /> : g.fields.map((f, i) => <SField key={`${f.prop}${i}`} f={f} S={S} />)}
          </Accordion>
        );
      })}
      {Object.entries(LISTS).map(([k, v]) => <datalist key={k} id={k}>{v.map((x) => <option key={x} value={x} />)}</datalist>)}
    </div>
  );
}
