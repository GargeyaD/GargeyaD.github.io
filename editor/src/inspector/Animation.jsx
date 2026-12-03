import React from 'react';
import { useStore } from '../store.js';
import { canvasApi } from '../canvas/canvasApi.js';
import { ANIM_PRESETS, presetMeta, DEFAULT_ANIM, EASES } from '../../../shared/anim.js';
import { Btn, Row, Num, Select, Seg, Slider, Toggle, Accordion, Icon } from '../ui.jsx';

const GROUPS = ['Entrance', 'Exit', 'Scroll', 'Hover', 'Loop'];
const TRIGGER_LABEL = { load: 'On page load', scroll: 'On scroll into view', scrollOut: 'On scroll out', hover: 'On hover' };
const DIRS = [{ value: 'up', label: '↑ Up' }, { value: 'down', label: '↓ Down' }, { value: 'left', label: '← Left' }, { value: 'right', label: '→ Right' }];

export default function Animation({ id }) {
  const a = useStore((s) => s.site.animations[id]);
  const s = useStore.getState();
  const preview = () => {
    const r = canvasApi.current?.play(id);
    if (r && r !== 'ok' && r !== 'none') s.toast(r);
  };
  if (!a) {
    return (
      <div>
        <p className="hint pad">Pick an animation for this element. You can fine-tune timing and direction afterwards, then press Preview.</p>
        {GROUPS.map((g) => (
          <div key={g} className="pad">
            <h4 className="grp">{g}</h4>
            <div className="chips wrap">
              {ANIM_PRESETS.filter((p) => p.group === g).map((p) => (
                <button type="button" key={p.id} className="chip" data-testid={`anim-${p.id}`} onClick={() => { s.setAnim(id, { preset: p.id, trigger: p.triggers[0] }); setTimeout(preview, 120); }}>{p.label}</button>
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  }
  const m = presetMeta(a.preset);
  const set = (patch) => s.setAnim(id, patch);
  const fromSet = (k, v) => set({ from: { [k]: v === '' ? 0 : v } });
  const scrollLike = a.trigger === 'scroll' || a.trigger === 'scrollOut';
  return (
    <div>
      <div className="bar pad"><Btn icon="play" kind="primary" onClick={preview} data-testid="anim-preview">Preview</Btn><span className="grow" /><Btn small kind="danger" icon="trash" onClick={() => s.removeAnim(id)}>Remove</Btn></div>
      <Accordion title="Animation" defaultOpen id="an-main">
        <Row label="Type">
          <Select value={a.preset} onChange={(v) => { const p = presetMeta(v); set({ preset: v, trigger: p.triggers.includes(a.trigger) ? a.trigger : p.triggers[0] }); }}
            options={GROUPS.map((g) => ({ label: g, options: ANIM_PRESETS.filter((p) => p.group === g).map((p) => ({ value: p.id, label: p.label })) }))} />
        </Row>
        {m.gsap && <p className="hint">Uses GSAP ScrollTrigger on the live site (loaded only on pages that use it). GSAP's licence does not allow using it inside a visual animation builder — the editor itself does not use it.</p>}
        {m.text && <p className="hint">Works best on headings and paragraphs. {m.id === 'typewriter' ? 'Types the text out character by character.' : 'Reveals word by word.'}</p>}
        <Row label="Trigger">{m.triggers.length > 1 ? <Seg small value={a.trigger} onChange={(v) => set({ trigger: v })} options={m.triggers.map((t) => ({ value: t, label: TRIGGER_LABEL[t] }))} /> : <span className="static">{TRIGGER_LABEL[m.triggers[0]]}</span>}</Row>
        {m.dir && <Row label="Direction"><Seg small value={a.direction} onChange={(v) => set({ direction: v })} options={DIRS} /></Row>}
        {m.dir && <Row label="Distance"><Slider value={a.distance} min={0} max={300} step={5} unit="px" onChange={(v) => set({ distance: v })} /></Row>}
        {m.speed && <Row label="Speed" hint="Negative values move opposite to the scroll."><Slider value={a.speed} min={-1} max={1} step={0.05} onChange={(v) => set({ speed: v })} /></Row>}
      </Accordion>
      {!a.preset.startsWith('parallax') && (
        <Accordion title="Timing" defaultOpen id="an-time">
          <Row label="Duration"><Slider value={a.duration} min={0} max={4000} step={50} unit="ms" onChange={(v) => set({ duration: v })} /></Row>
          {a.trigger !== 'hover' && <Row label="Delay"><Slider value={a.delay} min={0} max={3000} step={50} unit="ms" onChange={(v) => set({ delay: v })} /></Row>}
          <Row label="Easing"><Select value={a.ease} onChange={(v) => set({ ease: v })} options={Object.keys(EASES)} /></Row>
          {scrollLike && <Row label="Repeat"><Toggle value={a.once} onChange={(v) => set({ once: v })} label="Play only once" /></Row>}
        </Accordion>
      )}
      {m.from && (
        <Accordion title="Starting state" defaultOpen id="an-from">
          <p className="hint">Where the element starts. It animates to its normal style.</p>
          <Row label="Opacity"><Slider value={a.from.opacity} min={0} max={1} step={0.05} onChange={(v) => fromSet('opacity', v)} /></Row>
          <Row label="Move X"><Slider value={a.from.x} min={-400} max={400} step={5} unit="px" onChange={(v) => fromSet('x', v)} /></Row>
          <Row label="Move Y"><Slider value={a.from.y} min={-400} max={400} step={5} unit="px" onChange={(v) => fromSet('y', v)} /></Row>
          <Row label="Scale"><Slider value={a.from.scale} min={0} max={3} step={0.05} onChange={(v) => fromSet('scale', v)} /></Row>
          <Row label="Rotate"><Slider value={a.from.rotate} min={-360} max={360} step={5} unit="°" onChange={(v) => fromSet('rotate', v)} /></Row>
          <Row label="Blur"><Slider value={a.from.blur} min={0} max={40} step={1} unit="px" onChange={(v) => fromSet('blur', v)} /></Row>
        </Accordion>
      )}
      {!a.preset.startsWith('hover') && !['parallax', 'float', 'pulse', 'spin'].includes(a.preset) && (
        <Accordion title="Stagger" id="an-stag">
          <Row label="Animate"><Seg small value={a.target} onChange={(v) => set({ target: v })} options={[{ value: 'self', label: 'This element' }, { value: 'children', label: 'Its children, one by one' }]} /></Row>
          {a.target === 'children' && <Row label="Gap between"><Slider value={a.stagger} min={0} max={600} step={10} unit="ms" onChange={(v) => set({ stagger: v })} /></Row>}
        </Accordion>
      )}
      <p className="hint pad">In the editor, automatic animations are paused so you can work. Use Preview here, or switch to Preview mode in the top bar to see the real thing.</p>
    </div>
  );
}
