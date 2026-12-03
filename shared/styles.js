// Per-node style overrides -> CSS. The allowlist + value checks mean a hand-edited or imported site.json
// can never inject arbitrary CSS/HTML into the generated site.
import { fontStack } from './fonts.js';
import { hoverCss } from './anim.js';

export const BREAKPOINTS = {
  base: { label: 'Desktop', width: 1280 },
  tablet: { label: 'Tablet', width: 820, max: 1024 },
  mobile: { label: 'Mobile', width: 390, max: 720 },
};

// camelCase key -> [css property, value kind]
const L = 'len', C = 'color', N = 'num', R = 'raw';
const en = (...v) => v;
export const PROPS = {
  // typography
  fontFamily: ['font-family', 'font'], fontSize: ['font-size', L], fontWeight: ['font-weight', N], fontStyle: ['font-style', en('normal', 'italic')],
  lineHeight: ['line-height', N], letterSpacing: ['letter-spacing', L], textAlign: ['text-align', en('left', 'center', 'right', 'justify')],
  textTransform: ['text-transform', en('none', 'uppercase', 'lowercase', 'capitalize')], textDecoration: ['text-decoration', en('none', 'underline', 'line-through')],
  color: ['color', C], textShadow: ['text-shadow', R],
  // background
  backgroundColor: ['background-color', C], backgroundImage: ['background-image', 'bg'], backgroundSize: ['background-size', en('auto', 'cover', 'contain')],
  backgroundPosition: ['background-position', R], backgroundRepeat: ['background-repeat', en('repeat', 'no-repeat', 'repeat-x', 'repeat-y')],
  backgroundAttachment: ['background-attachment', en('scroll', 'fixed')],
  // layout
  display: ['display', en('block', 'flex', 'inline-flex', 'grid', 'inline-block', 'inline', 'none')],
  flexDirection: ['flex-direction', en('row', 'column', 'row-reverse', 'column-reverse')], flexWrap: ['flex-wrap', en('nowrap', 'wrap')],
  justifyContent: ['justify-content', en('flex-start', 'center', 'flex-end', 'space-between', 'space-around', 'space-evenly')],
  alignItems: ['align-items', en('stretch', 'flex-start', 'center', 'flex-end', 'baseline')],
  alignSelf: ['align-self', en('auto', 'stretch', 'flex-start', 'center', 'flex-end')],
  gap: ['gap', R], rowGap: ['row-gap', L], columnGap: ['column-gap', L], gridTemplateColumns: ['grid-template-columns', R],
  flexGrow: ['flex-grow', N], flexShrink: ['flex-shrink', N], flexBasis: ['flex-basis', L], order: ['order', N],
  // size
  width: ['width', L], height: ['height', L], minWidth: ['min-width', L], maxWidth: ['max-width', L], minHeight: ['min-height', L], maxHeight: ['max-height', L],
  aspectRatio: ['aspect-ratio', R], objectFit: ['object-fit', en('fill', 'contain', 'cover', 'none', 'scale-down')],
  // spacing
  marginTop: ['margin-top', L], marginRight: ['margin-right', L], marginBottom: ['margin-bottom', L], marginLeft: ['margin-left', L],
  paddingTop: ['padding-top', L], paddingRight: ['padding-right', L], paddingBottom: ['padding-bottom', L], paddingLeft: ['padding-left', L],
  // border / effects
  borderWidth: ['border-width', L], borderStyle: ['border-style', en('none', 'solid', 'dashed', 'dotted')], borderColor: ['border-color', C], borderRadius: ['border-radius', L],
  boxShadow: ['box-shadow', R], opacity: ['opacity', N], overflow: ['overflow', en('visible', 'hidden', 'auto')],
  transform: ['transform', R], filter: ['filter', R], backdropFilter: ['backdrop-filter', R], mixBlendMode: ['mix-blend-mode', en('normal', 'multiply', 'screen', 'overlay', 'difference')],
  webkitTextStroke: ['-webkit-text-stroke', R],
  cursor: ['cursor', en('auto', 'pointer', 'default', 'grab', 'text')],
  // position
  position: ['position', en('static', 'relative', 'absolute', 'fixed', 'sticky')], top: ['top', L], right: ['right', L], bottom: ['bottom', L], left: ['left', L], zIndex: ['z-index', N],
};
export const SPECIAL_KEYS = ['bgVideo']; // handled by the renderer, not CSS

const LEN = /^(auto|none|0|-?\d*\.?\d+(px|rem|em|%|vw|vh|vmin|vmax|ch|deg)?|(calc|min|max|clamp)\([\d\s+\-*/.%(),a-z]+\))$/i;
const NUM = /^-?\d*\.?\d+$/;
const COLOR = /^(transparent|currentColor|#[0-9a-f]{3,8}|rgba?\([\d\s.,%/]+\)|hsla?\([\d\s.,%/deg]+\)|var\(--[a-z-]+\))$/i;
const FORBIDDEN = /[;{}<>\\@]|\/\*|expression\s*\(|javascript:/i;
const ASSET_URL = /url\(\s*["']?assets\/[A-Za-z0-9_./ %()+-]+["']?\s*\)/g;

/** Returns a safe CSS value string, or null if the value must be rejected. */
export function cleanValue(prop, value, theme) {
  if (value == null) return null;
  let v = String(value).trim();
  if (!v || v.length > 400) return null;
  const def = PROPS[prop];
  if (!def) return null;
  const kind = def[1];

  if (kind === 'font') {
    if (v === '$display') return 'var(--font-display)';
    if (v === '$body') return 'var(--font-body)';
    if (/[;{}<>\\'"@]/.test(v)) return null;
    return fontStack(v);
  }
  // asset urls are the only url() allowed, and only inside backgrounds
  const noUrls = v.replace(ASSET_URL, '');
  if (/url\s*\(/i.test(noUrls)) return null;
  if (FORBIDDEN.test(noUrls)) return null;

  if (Array.isArray(kind)) return kind.includes(v) ? v : null;
  if (kind === L) return LEN.test(v) ? v : null;
  if (kind === N) return NUM.test(v) ? v : null;
  if (kind === C) return COLOR.test(v) ? v : null;
  if (kind === 'bg') return v === 'none' || /^(linear|radial|conic)-gradient\(|^url\(/i.test(v) ? v : null;
  return v; // R: already passed the forbidden-character check
}

const cssId = (id) => String(id).replace(/["\\]/g, '');
export const nodeSelector = (id) => `body [data-node="${cssId(id)}"][data-node="${cssId(id)}"]`;

function declarations(styleObj, theme) {
  const out = [];
  for (const [k, raw] of Object.entries(styleObj || {})) {
    const def = PROPS[k];
    if (!def) continue;
    const v = cleanValue(k, raw, theme);
    if (v != null) out.push(`${def[0]}:${v}`);
  }
  return out.join(';');
}

/** Resolve preset + own styles for one breakpoint. */
export function effectiveStyle(site, id, bp) {
  const st = site.styles?.[id];
  if (!st) return {};
  const pre = st.preset ? site.presets?.[st.preset] : null;
  return { ...(pre?.[bp] || {}), ...(st[bp] || {}) };
}

export function nodeCss(site) {
  const buckets = { base: [], tablet: [], mobile: [] };
  for (const id of Object.keys(site.styles || {})) {
    for (const bp of ['base', 'tablet', 'mobile']) {
      const eff = effectiveStyle(site, id, bp);
      let decl = declarations(eff, site.theme);
      if (bp === 'base' && eff.bgVideo) decl += `${decl ? ';' : ''}position:relative;isolation:isolate;overflow:hidden`;
      if (decl) buckets[bp].push(`${nodeSelector(id)}{${decl}}`);
    }
  }
  const hover = Object.entries(site.animations || {}).map(([id, a]) => hoverCss(nodeSelector(id), a)).filter(Boolean);
  return [
    ...buckets.base,
    ...hover,
    buckets.tablet.length ? `@media (max-width:${BREAKPOINTS.tablet.max}px){${buckets.tablet.join('')}}` : '',
    buckets.mobile.length ? `@media (max-width:${BREAKPOINTS.mobile.max}px){${buckets.mobile.join('')}}` : '',
  ].filter(Boolean).join('\n');
}

/** Used by schema validation: every key must be known, every value must survive cleanValue. */
export function checkStyleObject(obj) {
  const bad = [];
  for (const [k, v] of Object.entries(obj || {})) {
    if (SPECIAL_KEYS.includes(k)) { if (!/^assets\/[A-Za-z0-9_./ %()+-]+$/.test(String(v))) bad.push(`${k}: invalid asset path`); continue; }
    if (!PROPS[k]) bad.push(`${k}: unknown style property`);
    else if (cleanValue(k, v) == null) bad.push(`${k}: unsafe or invalid value "${String(v).slice(0, 40)}"`);
  }
  return bad;
}
