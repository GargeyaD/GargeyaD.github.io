// Animation presets: metadata for the editor UI, the compact attribute the runtime reads, and hover CSS.
export const EASES = {
  ease: 'ease', 'ease-out': 'cubic-bezier(.16,1,.3,1)', 'ease-in-out': 'cubic-bezier(.65,0,.35,1)', linear: 'linear',
  'back-out': 'cubic-bezier(.34,1.56,.64,1)', 'ease-in': 'cubic-bezier(.5,0,1,.5)',
};

// group: Entrance | Exit | Scroll | Hover | Loop.  triggers: which triggers make sense for the preset.
export const ANIM_PRESETS = [
  { id: 'fadeIn', label: 'Fade in', group: 'Entrance', triggers: ['load', 'scroll'] },
  { id: 'slideIn', label: 'Slide in', group: 'Entrance', triggers: ['load', 'scroll'], dir: true },
  { id: 'scaleIn', label: 'Scale in', group: 'Entrance', triggers: ['load', 'scroll'] },
  { id: 'rotateIn', label: 'Rotate in', group: 'Entrance', triggers: ['load', 'scroll'] },
  { id: 'blurReveal', label: 'Blur reveal', group: 'Entrance', triggers: ['load', 'scroll'] },
  { id: 'textReveal', label: 'Text reveal (words)', group: 'Entrance', triggers: ['load', 'scroll'], text: true },
  { id: 'typewriter', label: 'Typewriter', group: 'Entrance', triggers: ['load', 'scroll'], text: true },
  { id: 'custom', label: 'Custom entrance', group: 'Entrance', triggers: ['load', 'scroll'], from: true },
  { id: 'fadeOut', label: 'Fade out', group: 'Exit', triggers: ['scrollOut'] },
  { id: 'slideOut', label: 'Slide out', group: 'Exit', triggers: ['scrollOut'], dir: true },
  { id: 'customOut', label: 'Custom exit', group: 'Exit', triggers: ['scrollOut'], from: true },
  { id: 'parallax', label: 'Parallax', group: 'Scroll', triggers: ['scroll'], speed: true },
  { id: 'scrub', label: 'Scroll scrub (GSAP)', group: 'Scroll', triggers: ['scroll'], from: true, gsap: true },
  { id: 'hoverLift', label: 'Lift', group: 'Hover', triggers: ['hover'] },
  { id: 'hoverScale', label: 'Scale up', group: 'Hover', triggers: ['hover'] },
  { id: 'hoverGlow', label: 'Glow', group: 'Hover', triggers: ['hover'] },
  { id: 'hoverRotate', label: 'Tilt', group: 'Hover', triggers: ['hover'] },
  { id: 'hoverDim', label: 'Dim', group: 'Hover', triggers: ['hover'] },
  { id: 'hoverColor', label: 'Accent colour', group: 'Hover', triggers: ['hover'] },
  { id: 'hoverReveal', label: 'Grayscale → colour', group: 'Hover', triggers: ['hover'] },
  { id: 'float', label: 'Float', group: 'Loop', triggers: ['load'] },
  { id: 'pulse', label: 'Pulse', group: 'Loop', triggers: ['load'] },
  { id: 'spin', label: 'Spin', group: 'Loop', triggers: ['load'] },
];
export const presetMeta = (id) => ANIM_PRESETS.find((p) => p.id === id);

export const DEFAULT_ANIM = {
  preset: 'fadeIn', trigger: 'scroll', duration: 700, delay: 0, ease: 'ease-out',
  direction: 'up', distance: 40, once: true, target: 'self', stagger: 80, speed: 0.2,
  from: { opacity: 0, x: 0, y: 30, scale: 1, rotate: 0, blur: 0 },
};

const num = (v, d, min = -1e5, max = 1e5) => (Number.isFinite(Number(v)) ? Math.min(max, Math.max(min, Number(v))) : d);
const ENTRANCE = new Set(['fadeIn', 'slideIn', 'scaleIn', 'rotateIn', 'blurReveal', 'textReveal', 'typewriter', 'custom']);

export function normalizeAnim(a) {
  const m = presetMeta(a?.preset);
  if (!m) return null;
  return {
    preset: m.id,
    trigger: m.triggers.includes(a.trigger) ? a.trigger : m.triggers[0],
    duration: num(a.duration, 700, 0, 20000), delay: num(a.delay, 0, 0, 20000),
    ease: EASES[a.ease] ? a.ease : 'ease-out',
    direction: ['up', 'down', 'left', 'right'].includes(a.direction) ? a.direction : 'up',
    distance: num(a.distance, 40, 0, 2000), once: a.once !== false,
    target: a.target === 'children' ? 'children' : 'self', stagger: num(a.stagger, 80, 0, 5000), speed: num(a.speed, 0.2, -2, 2),
    from: {
      opacity: num(a.from?.opacity, 0, 0, 1), x: num(a.from?.x, 0), y: num(a.from?.y, 0),
      scale: num(a.from?.scale, 1, 0, 10), rotate: num(a.from?.rotate, 0, -720, 720), blur: num(a.from?.blur, 0, 0, 100),
    },
  };
}

const escAttr = (s) => s.replace(/&/g, '&amp;').replace(/'/g, '&#39;').replace(/</g, '&lt;');

/** HTML attributes for the node: the config for the runtime + a "hide until it plays" marker. */
export function animAttrs(raw, { editor = false } = {}) {
  const a = normalizeAnim(raw);
  if (!a || a.preset.startsWith('hover')) return '';
  const cfg = { p: a.preset, t: a.trigger, d: a.duration, dl: a.delay, e: EASES[a.ease], dir: a.direction, dist: a.distance, once: a.once ? 1 : 0, tg: a.target, st: a.stagger, sd: a.speed, f: a.from };
  let s = ` data-anim='${escAttr(JSON.stringify(cfg))}'`;
  const meta = presetMeta(a.preset);
  const hides = ENTRANCE.has(a.preset) && (a.trigger === 'load' || a.trigger === 'scroll');
  if (hides && !editor) s += a.target === 'children' ? ' data-anim-init="children"' : ' data-anim-init="self"';
  return s;
}

const HOVER = {
  hoverLift: 'transform:translateY(-6px);box-shadow:0 14px 34px rgba(0,0,0,.35)',
  hoverScale: 'transform:scale(1.05)',
  hoverGlow: 'box-shadow:0 0 28px color-mix(in srgb, var(--accent) 55%, transparent)',
  hoverRotate: 'transform:rotate(3deg) scale(1.03)',
  hoverDim: 'opacity:.65',
  hoverColor: 'color:var(--accent)',
  hoverReveal: 'filter:grayscale(0%)',
};
export function hoverCss(selector, raw) {
  const a = normalizeAnim(raw);
  if (!a || !HOVER[a.preset]) return '';
  const t = `${a.duration}ms ${EASES[a.ease]}`;
  const base = a.preset === 'hoverReveal' ? 'filter:grayscale(100%);' : '';
  return `${selector}{${base}transition:transform ${t},box-shadow ${t},opacity ${t},color ${t},filter ${t}}\n${selector}:hover{${HOVER[a.preset]}}`;
}
