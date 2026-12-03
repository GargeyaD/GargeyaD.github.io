// Factories + presets: what the editor inserts when you click or drag something from a panel.
import { uid } from './nodes.js';
import { DEFAULT_ANIM } from './anim.js';

export const DEFAULT_PUBLISH = { branch: 'gh-pages', commitSource: true, cname: '' };

export const THEMES = [
  { name: 'Dark Moss', colors: { bg: '#0B0B0A', bgAlt: '#151513', bgGlow: '#161613', ink: '#F5F4EF', inkSoft: '#D8D6CC', muted: '#8B8A83', accent: '#8FAE78', line: '#2B2A26' }, fonts: { display: 'Archivo Black', body: 'Space Grotesk' } },
  { name: 'Midnight Blue', colors: { bg: '#080B14', bgAlt: '#0F1424', bgGlow: '#131A33', ink: '#EAF0FF', inkSoft: '#C5D0EC', muted: '#7F8CAD', accent: '#5B8CFF', line: '#1E2745' }, fonts: { display: 'Sora', body: 'Inter' } },
  { name: 'Light Paper', colors: { bg: '#F6F4EE', bgAlt: '#EDEAE1', bgGlow: '#FFFFFF', ink: '#151513', inkSoft: '#3A3935', muted: '#77756D', accent: '#C2410C', line: '#D9D5C8' }, fonts: { display: 'Playfair Display', body: 'DM Sans' } },
  { name: 'Editorial Noir', colors: { bg: '#020202', bgAlt: '#141414', bgGlow: '#0A0A0A', ink: '#FFFDD3', inkSoft: '#F5EAB6', muted: '#8E8A6E', accent: '#F5EAB6', line: '#323333' }, fonts: { display: 'Inter', body: 'Inter' } },
  { name: 'Neon Arcade', colors: { bg: '#0A0612', bgAlt: '#140B24', bgGlow: '#1C0F36', ink: '#F6EFFF', inkSoft: '#D9C9F2', muted: '#8F7FB0', accent: '#FF2E97', line: '#2D1B4E' }, fonts: { display: 'Orbitron', body: 'Rajdhani' } },
];

// ---------- building-block nodes ----------
const S = (base, extra = {}) => ({ base, ...extra });
const FLEX_COL = { display: 'flex', flexDirection: 'column', gap: '16px' };

/** Build a node and register its default styles/animations. `ctx` = { taken:Set, styles:{}, animations:{} } */
export function N(ctx, type, props = {}, style = null, children = undefined, anim = null) {
  const id = uid('n', ctx.taken);
  ctx.taken.add(id);
  const node = { id, type, props };
  if (children) node.children = children;
  if (style) ctx.styles[id] = style;
  if (anim) ctx.animations[id] = { ...DEFAULT_ANIM, ...anim };
  return node;
}
const newCtx = (taken) => ({ taken: new Set(taken || []), styles: {}, animations: {} });

export const ELEMENTS = [
  { type: 'container', label: 'Container', group: 'Layout', icon: '▢', make: (c) => N(c, 'container', {}, S(FLEX_COL), []) },
  { type: 'row', label: 'Row', group: 'Layout', icon: '▥', make: (c) => N(c, 'container', {}, S({ display: 'flex', flexDirection: 'row', flexWrap: 'wrap', gap: '24px', alignItems: 'center' }, { mobile: { flexDirection: 'column', alignItems: 'stretch' } }), [], null), name: 'Row' },
  { type: 'grid', label: 'Grid (3 col)', group: 'Layout', icon: '▦', make: (c) => N(c, 'container', {}, S({ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: '24px' }, { tablet: { gridTemplateColumns: 'repeat(2,1fr)' }, mobile: { gridTemplateColumns: '1fr' } }), []), name: 'Grid' },
  { type: 'card', label: 'Card', group: 'Layout', icon: '▭', make: (c) => N(c, 'card', {}, S({ ...FLEX_COL, paddingTop: '28px', paddingRight: '28px', paddingBottom: '28px', paddingLeft: '28px', backgroundColor: 'var(--bg-alt)', borderWidth: '1px', borderStyle: 'solid', borderColor: 'var(--line)', borderRadius: '12px' }), []) },
  { type: 'tabs', label: 'Tabs', group: 'Layout', icon: '⎘', make: (c) => N(c, 'tabs', { labels: ['Tab one', 'Tab two'] }, null, [N(c, 'container', {}, S(FLEX_COL), [N(c, 'text', { text: 'First tab content.' }, S({ color: 'var(--ink-soft)' }))]), N(c, 'container', {}, S(FLEX_COL), [N(c, 'text', { text: 'Second tab content.' }, S({ color: 'var(--ink-soft)' }))])]) },
  { type: 'heading', label: 'Heading', group: 'Content', icon: 'H', make: (c) => N(c, 'heading', { text: 'Heading', level: 2 }, S({ fontFamily: '$display', fontSize: '40px', lineHeight: '1.1' })) },
  { type: 'text', label: 'Text', group: 'Content', icon: 'T', make: (c) => N(c, 'text', { text: 'Write something about your work here.' }, S({ fontSize: '17px', lineHeight: '1.75', color: 'var(--ink-soft)', maxWidth: '640px' })) },
  { type: 'button', label: 'Button', group: 'Content', icon: '⬭', make: (c) => N(c, 'button', { label: 'Button', href: '#', newTab: false }, S({ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', paddingTop: '14px', paddingRight: '28px', paddingBottom: '14px', paddingLeft: '28px', backgroundColor: 'var(--accent)', color: 'var(--bg)', borderRadius: '999px', fontSize: '12px', letterSpacing: '.1em', textTransform: 'uppercase', fontWeight: '600' })) },
  { type: 'icon', label: 'Icon', group: 'Content', icon: '★', make: (c) => N(c, 'icon', { name: 'star', size: 32 }, S({ color: 'var(--accent)' })) },
  { type: 'divider', label: 'Divider', group: 'Content', icon: '—', make: (c) => N(c, 'divider', {}) },
  { type: 'spacer', label: 'Spacer', group: 'Content', icon: '↕', make: (c) => N(c, 'spacer', {}, S({ height: '48px' })) },
  { type: 'image', label: 'Image', group: 'Media', icon: '🖼', make: (c) => N(c, 'image', { src: '', alt: '' }, S({ width: '100%', borderRadius: '12px' })) },
  { type: 'video', label: 'Video', group: 'Media', icon: '▶', make: (c) => N(c, 'video', { src: '', controls: true, autoplay: false, loop: false }, S({ width: '100%', borderRadius: '12px' })) },
  { type: 'gallery', label: 'Gallery', group: 'Media', icon: '▤', make: (c) => N(c, 'gallery', { columns: 3, items: [] }, null) },
  { type: 'lottie', label: 'Lottie', group: 'Media', icon: '◎', make: (c) => N(c, 'lottie', { src: 'lottie/pulse.json', loop: true, autoplay: true, trigger: 'load' }, S({ width: '200px', height: '200px' })) },
];

/** @returns {{node, styles, animations}} */
export function makeElement(type, takenIds) {
  const def = ELEMENTS.find((e) => e.type === type);
  if (!def) throw new Error(`unknown element "${type}"`);
  const ctx = newCtx(takenIds);
  const node = def.make(ctx);
  if (def.name) node.name = def.name;
  return { node, styles: ctx.styles, animations: ctx.animations };
}

// ---------- ready-made sections ----------
const lines = (...a) => a;
const nextId = (key, taken) => { let i = 1; while (taken.has(`${key}-${i}`)) i++; return `${key}-${i}`; };

export const SECTIONS = [
  { key: 'hero', label: 'Hero', desc: 'Big name + tagline', typed: true,
    props: () => ({ eyebrow: 'Game Programmer', scrollHint: '— SCROLL ↓', nameLines: ['YOUR', 'NAME'], tagline: 'One sentence about what you build and why it matters.' }) },
  { key: 'projects', type: 'projectGrid', label: 'Featured projects', desc: 'Grid of project cards', typed: true,
    props: () => ({ heading: 'Projects', label: 'Selected Work', featured: [], showViewAll: true }) },
  { key: 'about', type: 'about', label: 'About me', desc: 'Photo, bio and skill chips', typed: true,
    props: () => ({ heading: 'About', label: 'Who I Am', photo: '', photoPlaceholder: 'PHOTO', paragraphs: ['Tell visitors who you are.'], skills: ['Unreal Engine 5', 'Unity', 'C++'] }) },
  { key: 'skills', label: 'Skills & technologies', desc: 'Grouped skill chips', typed: true,
    props: () => ({ heading: 'Skills', label: 'Toolbox', groups: [{ title: 'Engines', items: ['Unreal Engine 5', 'Unity'] }, { title: 'Languages', items: ['C++', 'C#', 'Blueprints'] }] }) },
  { key: 'experience', label: 'Experience', desc: 'Timeline of roles', typed: true,
    props: () => ({ heading: 'Experience', label: 'Where I have worked', entries: [{ role: 'Gameplay Programmer', org: 'Studio name', dates: '2024 — Now', description: 'What you owned and shipped.' }] }) },
  { key: 'gallery', label: 'Media gallery', desc: 'Images and videos grid', typed: true,
    props: () => ({ heading: 'Gallery', label: 'Gameplay & shots', columns: 3, items: [] }) },
  { key: 'richtext', type: 'richText', label: 'Text section', desc: 'Heading + paragraphs', typed: true,
    props: () => ({ heading: 'Technical breakdown', label: 'How it works', paragraphs: ['Explain a system you built, step by step.'] }) },
  { key: 'contact', type: 'contact', label: 'Contact', desc: 'Email + social links', typed: true,
    props: () => ({ heading: lines("Let's build", 'something.'), email: 'you@example.com', socials: [{ label: 'LinkedIn', url: '#' }, { label: 'GitHub', url: '#' }] }) },

  { key: 'custom', label: 'Blank section', desc: 'Empty — drop elements into it', custom: (c) => ({ children: [] }) },
  { key: 'cta', label: 'Call to action', desc: 'Centered banner with button', custom: (c) => ({
    style: S({ paddingTop: '120px', paddingBottom: '120px', textAlign: 'center', backgroundImage: 'linear-gradient(135deg, var(--bg-alt), var(--bg))' }),
    children: [N(c, 'container', {}, S({ ...FLEX_COL, alignItems: 'center', gap: '20px' }), [
      N(c, 'heading', { text: 'Want to work together?', level: 2 }, S({ fontFamily: '$display', fontSize: '56px', lineHeight: '1.05' }, { mobile: { fontSize: '34px' } }), undefined, { preset: 'slideIn', trigger: 'scroll', direction: 'up' }),
      N(c, 'text', { text: 'I am open to gameplay and technical design roles.' }, S({ color: 'var(--ink-soft)', fontSize: '18px' }), undefined, { preset: 'fadeIn', trigger: 'scroll', delay: 150 }),
      N(c, 'button', { label: 'Get in touch', href: '#contact' }, { base: ELEMENTS.find((e) => e.type === 'button').make(newCtx()).props && undefined }),
    ])],
  }) },
  { key: 'twocol', label: 'Text + image', desc: 'Two columns', custom: (c) => ({
    children: [N(c, 'container', {}, S({ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '60px', alignItems: 'center' }, { mobile: { gridTemplateColumns: '1fr', gap: '32px' } }), [
      N(c, 'container', {}, S(FLEX_COL), [
        N(c, 'heading', { text: 'A system I am proud of', level: 2 }, S({ fontFamily: '$display', fontSize: '40px', lineHeight: '1.1' })),
        N(c, 'text', { text: 'Describe the problem, your approach and the result.' }, S({ fontSize: '17px', lineHeight: '1.75', color: 'var(--ink-soft)' })),
      ]),
      N(c, 'image', { src: '', alt: '' }, S({ width: '100%', borderRadius: '16px' }), undefined, { preset: 'scaleIn', trigger: 'scroll' }),
    ])],
  }) },
  { key: 'stats', label: 'Stats row', desc: 'Three number cards', custom: (c) => {
    const card = (n, t) => N(c, 'card', {}, S({ ...FLEX_COL, paddingTop: '28px', paddingRight: '28px', paddingBottom: '28px', paddingLeft: '28px', backgroundColor: 'var(--bg-alt)', borderWidth: '1px', borderStyle: 'solid', borderColor: 'var(--line)', borderRadius: '12px' }), [
      N(c, 'heading', { text: n, level: 3 }, S({ fontFamily: '$display', fontSize: '48px', color: 'var(--accent)' })),
      N(c, 'text', { text: t }, S({ color: 'var(--muted)', fontSize: '14px' })),
    ]);
    return { children: [N(c, 'container', {}, S({ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: '24px' }, { mobile: { gridTemplateColumns: '1fr' } }), [card('6+', 'Shipped prototypes'), card('2', 'Engines in daily use'), card('15 min', 'Combat vertical slice')], null, { preset: 'fadeIn', trigger: 'scroll', target: 'children', stagger: 120 })] };
  } },
  { key: 'video', label: 'Video showcase', desc: 'Heading + video player', custom: (c) => ({
    children: [N(c, 'container', {}, S({ ...FLEX_COL, gap: '28px' }), [
      N(c, 'heading', { text: 'Gameplay reel', level: 2 }, S({ fontFamily: '$display', fontSize: '40px' })),
      N(c, 'video', { src: '', controls: true }, S({ width: '100%', borderRadius: '16px' })),
    ])],
  }) },
  { key: 'lottie', label: 'Lottie highlight', desc: 'Animation next to text', custom: (c) => ({
    children: [N(c, 'container', {}, S({ display: 'flex', gap: '48px', alignItems: 'center' }, { mobile: { flexDirection: 'column' } }), [
      N(c, 'lottie', { src: 'lottie/pulse.json', loop: true, autoplay: true, trigger: 'load' }, S({ width: '220px', height: '220px', flexShrink: '0' })),
      N(c, 'container', {}, S(FLEX_COL), [
        N(c, 'heading', { text: 'Motion that explains', level: 2 }, S({ fontFamily: '$display', fontSize: '36px' })),
        N(c, 'text', { text: 'Swap this Lottie for your own file from the Media panel.' }, S({ color: 'var(--ink-soft)', fontSize: '17px', lineHeight: '1.7' })),
      ]),
    ])],
  }) },
];

// fix the cta button style (kept out of the literal above for readability)
SECTIONS.find((s) => s.key === 'cta').custom = ((orig) => (c) => {
  const r = orig(c);
  const btn = r.children[0].children[2];
  c.styles[btn.id] = ELEMENTS.find((e) => e.type === 'button').make(newCtx()) && { base: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', paddingTop: '14px', paddingRight: '28px', paddingBottom: '14px', paddingLeft: '28px', backgroundColor: 'var(--accent)', color: 'var(--bg)', borderRadius: '999px', fontSize: '12px', letterSpacing: '.1em', textTransform: 'uppercase', fontWeight: '600' } };
  return r;
})(SECTIONS.find((s) => s.key === 'cta').custom);

/** @returns {{section, styles, animations}} a fresh section (new ids) ready to insert into a page */
export function makeSection(key, takenIds) {
  const def = SECTIONS.find((s) => s.key === key);
  if (!def) throw new Error(`unknown section template "${key}"`);
  const taken = new Set(takenIds);
  const ctx = newCtx(taken);
  const id = nextId(key === 'projects' ? 'projects' : key, taken);
  let section;
  if (def.typed) {
    section = { id, type: def.type || def.key, visible: true, props: def.props() };
  } else {
    const r = def.custom(ctx);
    section = { id, type: 'custom', name: def.label, visible: true, props: {}, children: r.children };
    if (r.style) ctx.styles[id] = r.style;
  }
  return { section, styles: ctx.styles, animations: ctx.animations };
}

// ---------- projects & blocks ----------
export const BLOCK_TYPES = [
  { type: 'text', label: 'Text' }, { type: 'list', label: 'Bullet list' }, { type: 'image', label: 'Image / GIF' },
  { type: 'video', label: 'Video' }, { type: 'gallery', label: 'Gallery' }, { type: 'code', label: 'Code snippet' },
];
export function makeBlock(type, taken = new Set()) {
  const id = uid('b', taken);
  const b = {
    text: { type: 'text', heading: 'Heading', text: 'Describe this part of the project.' },
    list: { type: 'list', heading: 'Key features', items: ['First feature', 'Second feature'] },
    image: { type: 'image', src: '', caption: '' },
    video: { type: 'video', src: '', caption: '' },
    gallery: { type: 'gallery', heading: 'Development Progress', items: [] },
    code: { type: 'code', heading: 'Technical implementation', code: '// paste a snippet', language: 'cpp' },
  }[type];
  if (!b) throw new Error(`unknown block "${type}"`);
  return { id, ...b };
}
export function makeProject(takenIds) {
  const taken = new Set(takenIds);
  let i = 1;
  while (taken.has(`new-project-${i}`)) i++;
  return {
    id: `new-project-${i}`, title: `New Project ${i}`, kind: 'Solo Project', role: 'Your role', year: String(new Date().getFullYear()),
    tags: ['Unreal Engine 5'], summary: 'One-line summary shown on the project card.', image: '', hidden: true,
    blocks: [
      { id: 'blk-1', type: 'text', heading: 'Overview', text: 'What is this project?' },
      { id: 'blk-2', type: 'text', heading: 'My Role', text: 'What did you personally build?' },
      { id: 'blk-3', type: 'text', heading: 'The Challenge', text: 'What was the hardest problem?' },
    ],
  };
}
