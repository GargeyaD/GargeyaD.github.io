// Pure functions: site.json (validated, v2) -> HTML/CSS strings. No file I/O and no Node APIs, so the exact
// same code runs in the build script AND inside the editor canvas (what you see is what ships).
import { googleFontUrls, fontStack } from './fonts.js';
import { nodeCss } from './styles.js';
import { animAttrs } from './anim.js';
import { iconSvg } from './icons.js';
import { isSafeUrl } from './schema.js';

// ---------- helpers ----------
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ESC[c]);
const kebab = (s) => s.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());
const up = (depth) => (depth === 0 ? './' : '../'.repeat(depth));
export const assetUrl = (root, src) => (/^(https?:)?\/\//.test(src) || src.startsWith('data:') ? src : `${root}assets/${src}`);

// ---------- CSS ----------
export function tokensCss(theme) {
  const c = Object.entries(theme.colors).map(([k, v]) => `  --${kebab(k)}:${v};`);
  const f = [`  --font-display:${fontStack(theme.fonts.display)};`, `  --font-body:${fontStack(theme.fonts.body)};`];
  const faces = (theme.customFonts || [])
    .map((x) => `@font-face{font-family:'${x.family.replace(/'/g, '')}';src:url("assets/${x.src}");font-weight:${/^\d+$/.test(x.weight) ? x.weight : 400};font-display:swap}`)
    .join('\n');
  return `:root{\n${[...c, ...f].join('\n')}\n}\n${faces}${faces ? '\n' : ''}`;
}

/** Whole stylesheet: theme tokens + base component CSS + per-node overrides. */
export const siteCss = (site, baseCss) => `${tokensCss(site.theme)}\n${baseCss}\n/* ---- node styles & hover effects ---- */\n${nodeCss(site)}\n`;

// ---------- pages / projects / links ----------
export const pageSlugPath = (page) => (page.slug ? `${page.slug}/` : '');
export const homePage = (site) => site.pages.find((p) => p.slug === '');

export function allProjects(site, { includeHidden = false } = {}) {
  const list = [];
  site.categories.forEach((c, ci) => c.projects.forEach((p, pi) => list.push({ ...p, category: c.id, ci, pi })));
  const shown = includeHidden ? list : list.filter((p) => !p.hidden);
  shown.forEach((p, i) => (p.index = String(i + 1).padStart(2, '0')));
  return shown;
}

/** Resolve "page:<id>[#section]" / "project:<id>" pseudo-links (and plain URLs) to an href for the current page depth. */
export function linkHref(ctx, href) {
  const h = String(href || '');
  if (!isSafeUrl(h)) return '#';
  let m;
  if ((m = h.match(/^page:([a-z0-9-]+)(?:#([a-z0-9-]+))?$/))) {
    const pg = ctx.site.pages.find((p) => p.id === m[1]);
    return pg ? `${ctx.root}${pageSlugPath(pg)}${m[2] ? '#' + m[2] : ''}` : '#';
  }
  if ((m = h.match(/^project:([a-z0-9-]+)$/))) return `${ctx.root}projects/${m[1]}/`;
  return h;
}

/** Page key helpers: "page:<id>" or "project:<id>". */
export const parseKey = (key) => { const i = key.indexOf(':'); return { type: key.slice(0, i), id: key.slice(i + 1) }; };
export function depthOf(site, key) {
  const k = parseKey(key);
  if (k.type === 'project') return 2;
  const pg = site.pages.find((p) => p.id === k.id);
  return pg && pg.slug ? 1 : 0;
}
export function fileForKey(site, key) {
  const k = parseKey(key);
  if (k.type === 'project') return `projects/${k.id}/index.html`;
  const pg = site.pages.find((p) => p.id === k.id);
  return `${pageSlugPath(pg)}index.html`;
}
/** Editor preview mode: map a clicked href (relative to site root) back to a page key. */
export function keyForHref(site, href) {
  const [pathPart, hash] = String(href).split('#');
  const clean = pathPart.replace(/^(\.\/|\.\.\/)+/, '').replace(/\/+$/, '');
  let m;
  if ((m = clean.match(/^projects\/([a-z0-9-]+)$/))) return { key: `project:${m[1]}`, hash };
  const pg = site.pages.find((p) => p.slug === clean);
  return pg ? { key: `page:${pg.id}`, hash } : null;
}

// ---------- node attributes ----------
function A(ctx, id, o = {}) {
  const { site } = ctx;
  const anim = site.animations[id];
  let s = '';
  if (ctx.editor || site.styles[id] || anim) s += ` data-node="${esc(id)}"`;
  if (ctx.editor) {
    if (o.label) s += ` data-label="${esc(o.label)}"`;
    if (o.kind) s += ` data-kind="${o.kind}"`;
    if (o.edit) s += ` data-edit="${esc(o.edit)}" data-editkind="${o.editKind || 'text'}"`;
    if (o.drop) s += ` data-drop="${esc(o.drop)}"`;
    if (o.movable) s += ' data-movable="1"';
    if (o.hidden) s += ' data-hidden="1"';
    if (o.project) s += ` data-project="${esc(o.project)}"`;
  }
  if (anim) s += animAttrs(anim, { editor: ctx.editor });
  return s;
}
const bgVideo = (ctx, id) => {
  const v = ctx.site.styles[id]?.base?.bgVideo;
  return v ? `<video class="bg-video" src="${esc(assetUrl(ctx.root, String(v).replace(/^assets\//, '')))}" autoplay muted loop playsinline aria-hidden="true"></video>` : '';
};

// ---------- media ----------
function embedUrl(src) {
  let m;
  if ((m = src.match(/(?:youtube\.com\/watch\?(?:[^#]*&)?v=|youtu\.be\/|youtube\.com\/embed\/)([\w-]{11})/))) return `https://www.youtube-nocookie.com/embed/${m[1]}`;
  if ((m = src.match(/vimeo\.com\/(?:video\/)?(\d+)/))) return `https://player.vimeo.com/video/${m[1]}`;
  return null;
}
function videoHtml(ctx, src, extra = '') {
  const e = embedUrl(src);
  if (e) return `<div class="embed"><iframe src="${esc(e)}" loading="lazy" allowfullscreen title="Video"></iframe></div>`;
  return `<video src="${esc(assetUrl(ctx.root, src))}" controls muted playsinline${extra}></video>`;
}

function galleryGrid(ctx, items, { cols, idPrefix, pathBase, title }) {
  const colClass = cols && cols !== 2 ? ` cols-${cols}` : '';
  const html = items.map((g, i) => {
    const media = g.type === 'video' ? videoHtml(ctx, g.src) : `<img src="${esc(assetUrl(ctx.root, g.src))}" alt="${esc(g.caption || title)}">`;
    return `<div class="gallery-item"${A(ctx, `${idPrefix}.item${i}`, { label: `Item ${i + 1}`, kind: 'media' })}>
  <div class="gallery-media">${media}</div>
  ${g.caption ? `<div class="gallery-caption"${A(ctx, `${idPrefix}.cap${i}`, { label: 'Caption', edit: `${pathBase}.items.${i}.caption` })}>${esc(g.caption)}</div>` : ''}
</div>`;
  }).join('\n');
  return `<div class="gallery-grid${colClass}">\n${html}\n</div>`;
}

// ---------- shared pieces ----------
function thumbCard(ctx, p, idPrefix) {
  const img = p.image ? `<img src="${esc(assetUrl(ctx.root, p.image))}" alt="${esc(p.title)}">` : `PROJECT ${p.index}`;
  const draft = ctx.editor && p.hidden ? ' <span class="pse-draft">DRAFT</span>' : '';
  return `<a class="thumb-card" href="${ctx.root}projects/${esc(p.id)}/"${A(ctx, `${idPrefix}.card.${p.id}`, { label: p.title, kind: 'card', project: p.id })}>
  <div class="thumb-img">${img}</div>
  <div class="thumb-title">${esc(p.title)}${draft}</div>
  <div class="thumb-sub">${esc(p.kind)}</div>
</a>`;
}

const sectionHead = (ctx, s, sp) => `<div class="section-head"${A(ctx, `${s.id}.head`, { label: 'Heading row' })}>
      <h2${A(ctx, `${s.id}.heading`, { label: 'Heading', edit: `${sp}.props.heading` })}>${esc(s.props.heading)}</h2>
      <div class="label"${A(ctx, `${s.id}.label`, { label: 'Label', edit: `${sp}.props.label` })}>${esc(s.props.label)}</div>
    </div>`;

const secAttrs = (ctx, s, label, extra = '') => ` id="${esc(s.id)}"${extra}${A(ctx, s.id, { label: s.name || label, kind: 'section', movable: true, hidden: !s.visible })}`;

// ---------- typed sections ----------
const sectionRenderers = {
  hero(s, ctx, sp, nextId) {
    const p = s.props, id = s.id;
    return `<section class="hero"${secAttrs(ctx, s, 'Hero')}>${bgVideo(ctx, id)}
  <div class="hero-top"${A(ctx, `${id}.top`, { label: 'Top row' })}>
    <span class="label"${A(ctx, `${id}.eyebrow`, { label: 'Eyebrow', edit: `${sp}.props.eyebrow` })}>${esc(p.eyebrow)}</span>
    <span class="arrow"${A(ctx, `${id}.hint`, { label: 'Scroll hint', edit: `${sp}.props.scrollHint` })}>${esc(p.scrollHint)}</span>
  </div>
  <div class="ticks"${A(ctx, `${id}.ticks`, { label: 'Tick marks' })}><span></span><span></span><span></span><span></span><span></span></div>
  <div class="hero-main"${A(ctx, `${id}.main`, { label: 'Title row' })}>
    <h1${A(ctx, `${id}.title`, { label: 'Title', edit: `${sp}.props.nameLines`, editKind: 'lines' })}>${p.nameLines.map(esc).join('<br>')}</h1>
    <p class="tagline"${A(ctx, `${id}.tagline`, { label: 'Tagline', edit: `${sp}.props.tagline` })}>${esc(p.tagline)}</p>
  </div>
  ${nextId ? `<a class="scroll-btn" href="#${esc(nextId)}" aria-label="Scroll down"${A(ctx, `${id}.scroll`, { label: 'Scroll button' })}>↓</a>` : ''}
</section>`;
  },

  projectGrid(s, ctx, sp) {
    const p = s.props;
    const cards = p.featured.map((id) => ctx.projects.find((x) => x.id === id)).filter(Boolean).map((proj) => thumbCard(ctx, proj, s.id)).join('\n');
    const viewAll = p.showViewAll
      ? `<a class="thumb-card thumb-viewall" href="${ctx.root}projects/"${A(ctx, `${s.id}.viewall`, { label: 'View all tile', kind: 'card' })}>
  <div class="thumb-img">View All →</div>
  <div class="thumb-title">All Projects</div>
  <div class="thumb-sub">${ctx.site.categories.map((c) => esc(c.label)).join(' · ')}</div>
</a>` : '';
    return `<section class="section"${secAttrs(ctx, s, 'Featured projects')}>${bgVideo(ctx, s.id)}
  <div class="wrap">
    ${sectionHead(ctx, s, sp)}
    <div class="thumb-grid"${A(ctx, `${s.id}.grid`, { label: 'Project grid' })}>
${cards}
${viewAll}
    </div>
  </div>
</section>`;
  },

  about(s, ctx, sp) {
    const p = s.props;
    const photo = p.photo ? `<img src="${esc(assetUrl(ctx.root, p.photo))}" alt="">` : esc(p.photoPlaceholder);
    return `<section class="section"${secAttrs(ctx, s, 'About')}>${bgVideo(ctx, s.id)}
  <div class="wrap">
    ${sectionHead(ctx, s, sp)}
    <div class="about-grid">
      <div class="about-photo"${A(ctx, `${s.id}.photo`, { label: 'Photo', kind: 'image' })}>${photo}</div>
      <div class="about-text"${A(ctx, `${s.id}.text`, { label: 'Text column' })}>
        <div>${p.paragraphs.map((t, i) => `<p${A(ctx, `${s.id}.p${i}`, { label: `Paragraph ${i + 1}`, edit: `${sp}.props.paragraphs.${i}` })}>${esc(t)}</p>`).join('')}</div>
        <div class="skills"${A(ctx, `${s.id}.skills`, { label: 'Skills' })}>${p.skills.map((t, i) => `<span${A(ctx, `${s.id}.skill${i}`, { label: t, edit: `${sp}.props.skills.${i}` })}>${esc(t)}</span>`).join('')}</div>
      </div>
    </div>
  </div>
</section>`;
  },

  contact(s, ctx, sp) {
    const p = s.props;
    return `<section class="section contact"${secAttrs(ctx, s, 'Contact')}>${bgVideo(ctx, s.id)}
  <div class="wrap">
    <h2${A(ctx, `${s.id}.heading`, { label: 'Heading', edit: `${sp}.props.heading`, editKind: 'lines' })}>${p.heading.map(esc).join('<br>')}</h2>
    <a class="email" href="mailto:${esc(p.email)}"${A(ctx, `${s.id}.email`, { label: 'Email', edit: `${sp}.props.email` })}>${esc(p.email)}</a>
    <ul class="social-list"${A(ctx, `${s.id}.socials`, { label: 'Social links' })}>${p.socials.map((x, i) => `<li><a href="${esc(isSafeUrl(x.url) ? x.url : '#')}" target="_blank" rel="noopener"${A(ctx, `${s.id}.social${i}`, { label: x.label, edit: `${sp}.props.socials.${i}.label` })}>${esc(x.label)}</a></li>`).join('')}</ul>
  </div>
</section>`;
  },

  richText(s, ctx, sp) {
    return `<section class="section"${secAttrs(ctx, s, 'Text')}>${bgVideo(ctx, s.id)}
  <div class="wrap">
    ${sectionHead(ctx, s, sp)}
    <div class="about-text"${A(ctx, `${s.id}.text`, { label: 'Text column' })}>${s.props.paragraphs.map((t, i) => `<p${A(ctx, `${s.id}.p${i}`, { label: `Paragraph ${i + 1}`, edit: `${sp}.props.paragraphs.${i}` })}>${esc(t)}</p>`).join('')}</div>
  </div>
</section>`;
  },

  skills(s, ctx, sp) {
    return `<section class="section"${secAttrs(ctx, s, 'Skills')}>${bgVideo(ctx, s.id)}
  <div class="wrap">
    ${sectionHead(ctx, s, sp)}
    ${s.props.groups.map((g, gi) => `<div class="skill-group"${A(ctx, `${s.id}.group${gi}`, { label: g.title || `Group ${gi + 1}` })}>
      <h4 class="group-title"${A(ctx, `${s.id}.gtitle${gi}`, { label: 'Group title', edit: `${sp}.props.groups.${gi}.title` })}>${esc(g.title)}</h4>
      <div class="skills">${g.items.map((t, i) => `<span${A(ctx, `${s.id}.g${gi}s${i}`, { label: t, edit: `${sp}.props.groups.${gi}.items.${i}` })}>${esc(t)}</span>`).join('')}</div>
    </div>`).join('\n    ')}
  </div>
</section>`;
  },

  experience(s, ctx, sp) {
    return `<section class="section"${secAttrs(ctx, s, 'Experience')}>${bgVideo(ctx, s.id)}
  <div class="wrap">
    ${sectionHead(ctx, s, sp)}
    ${s.props.entries.map((e, i) => `<div class="exp-item"${A(ctx, `${s.id}.entry${i}`, { label: e.role || `Entry ${i + 1}` })}>
      <div class="exp-dates"${A(ctx, `${s.id}.dates${i}`, { label: 'Dates', edit: `${sp}.props.entries.${i}.dates` })}>${esc(e.dates)}</div>
      <div>
        <div class="exp-role"${A(ctx, `${s.id}.role${i}`, { label: 'Role', edit: `${sp}.props.entries.${i}.role` })}>${esc(e.role)}</div>
        <div class="exp-org"${A(ctx, `${s.id}.org${i}`, { label: 'Organisation', edit: `${sp}.props.entries.${i}.org` })}>${esc(e.org)}</div>
        <p class="exp-desc"${A(ctx, `${s.id}.desc${i}`, { label: 'Description', edit: `${sp}.props.entries.${i}.description` })}>${esc(e.description)}</p>
      </div>
    </div>`).join('\n    ')}
  </div>
</section>`;
  },

  gallery(s, ctx, sp) {
    return `<section class="section"${secAttrs(ctx, s, 'Gallery')}>${bgVideo(ctx, s.id)}
  <div class="wrap">
    ${sectionHead(ctx, s, sp)}
    ${galleryGrid(ctx, s.props.items, { cols: s.props.columns, idPrefix: s.id, pathBase: `${sp}.props`, title: s.props.heading })}
  </div>
</section>`;
  },

  custom(s, ctx, sp) {
    const kids = s.children.map((c, i) => renderNode(c, ctx, `${sp}.children.${i}`)).join('');
    return `<section class="pse-section"${secAttrs(ctx, s, 'Custom section')}>${bgVideo(ctx, s.id)}<div class="wrap pse-inner"${ctx.editor ? ` data-drop="${esc(s.id)}"` : ''}>${kids}</div></section>`;
  },
};

// ---------- generic nodes (inside custom sections) ----------
const NODE_LABELS = { container: 'Container', card: 'Card', heading: 'Heading', text: 'Text', image: 'Image', video: 'Video', button: 'Button', icon: 'Icon', divider: 'Divider', spacer: 'Spacer', gallery: 'Gallery', tabs: 'Tabs', lottie: 'Lottie' };

const LINKABLE = new Set(['container', 'card', 'heading', 'text', 'image', 'icon']);
/** Any element can be a link: wrapped in <a class="pse-link"> (display:contents, so layout is untouched). Not in the editor canvas, where the DOM must mirror the model 1:1. */
function renderNode(n, ctx, np, opts = {}) {
  const html = renderNodeInner(n, ctx, np, opts);
  const link = n.props?.link;
  if (!html || ctx.editor || !link || !LINKABLE.has(n.type)) return html;
  return `<a class="pse-link" href="${esc(linkHref(ctx, link))}"${n.props.linkNewTab ? ' target="_blank" rel="noopener"' : ''}>${html}</a>`;
}
function renderNodeInner(n, ctx, np, { movable = true } = {}) {
  if (n.hidden && !ctx.editor) return '';
  const p = n.props || {};
  const o = { label: n.name || NODE_LABELS[n.type], kind: 'node', movable, hidden: !!n.hidden };
  const kids = (n.children || []).map((c, i) => renderNode(c, ctx, `${np}.children.${i}`)).join('');
  switch (n.type) {
    case 'container':
    case 'card':
      return `<div class="pse-${n.type}"${A(ctx, n.id, { ...o, drop: n.id })}>${bgVideo(ctx, n.id)}${kids}</div>`;
    case 'heading': {
      const l = Math.min(6, Math.max(1, Number(p.level) || 2));
      return `<h${l} class="pse-heading"${A(ctx, n.id, { ...o, edit: `${np}.props.text` })}>${esc(p.text)}</h${l}>`;
    }
    case 'text':
      return `<p class="pse-text"${A(ctx, n.id, { ...o, edit: `${np}.props.text` })}>${esc(p.text)}</p>`;
    case 'image':
      if (!p.src) return ctx.editor ? `<div class="pse-img pse-empty"${A(ctx, n.id, o)}>Image — pick a file in the inspector</div>` : '';
      return `<img class="pse-img" src="${esc(assetUrl(ctx.root, p.src))}" alt="${esc(p.alt || '')}"${A(ctx, n.id, o)}>`;
    case 'video':
      if (!p.src) return ctx.editor ? `<div class="pse-img pse-empty"${A(ctx, n.id, o)}>Video — pick a file or paste a YouTube link</div>` : '';
      return `<div class="pse-video"${A(ctx, n.id, o)}>${videoHtml(ctx, p.src, `${p.autoplay ? ' autoplay' : ''}${p.loop ? ' loop' : ''}`)}</div>`;
    case 'button':
      return `<a class="pse-btn" href="${esc(linkHref(ctx, p.href))}"${p.newTab ? ' target="_blank" rel="noopener"' : ''}${A(ctx, n.id, { ...o, edit: `${np}.props.label` })}>${esc(p.label)}</a>`;
    case 'icon':
      return `<span class="pse-icon"${A(ctx, n.id, o)}>${iconSvg(p.name, Math.min(256, Math.max(8, Number(p.size) || 32)))}</span>`;
    case 'divider':
      return `<hr class="pse-divider"${A(ctx, n.id, o)}>`;
    case 'spacer':
      return `<div class="pse-spacer"${A(ctx, n.id, o)}></div>`;
    case 'gallery':
      return `<div class="pse-gallery"${A(ctx, n.id, o)}>${galleryGrid(ctx, p.items || [], { cols: p.columns || 3, idPrefix: n.id, pathBase: `${np}.props`, title: 'Gallery' })}</div>`;
    case 'lottie':
      return `<div class="pse-lottie" data-lottie="${esc(assetUrl(ctx.root, p.src || ''))}" data-loop="${p.loop === false ? 0 : 1}" data-autoplay="${p.autoplay === false ? 0 : 1}" data-ltrigger="${esc(p.trigger || 'load')}" role="img" aria-label="Animation"${A(ctx, n.id, o)}></div>`;
    case 'tabs': {
      const labels = p.labels || [];
      return `<div class="pse-tabs" data-tabs${A(ctx, n.id, o)}><div class="pse-tablist">${labels.map((l, i) => `<button type="button" class="pse-tab${i === 0 ? ' active' : ''}" data-tab="${i}"${A(ctx, `${n.id}.tab${i}`, { label: `Tab: ${l}`, edit: `${np}.props.labels.${i}` })}>${esc(l)}</button>`).join('')}</div>${(n.children || []).map((c, i) => `<div class="pse-tabpanel" data-panel="${i}"${i === 0 ? '' : ' hidden'}>${renderNode(c, ctx, `${np}.children.${i}`, { movable: false })}</div>`).join('')}</div>`;
    }
    default:
      return '';
  }
}

// ---------- project detail blocks ----------
function renderBlock(b, ctx, bp, pid, p) {
  const id = `project.${pid}.${b.id}`;
  const head = (h) => `<h4${A(ctx, `${id}.heading`, { label: 'Heading', edit: `${bp}.heading` })}>${esc(h)}</h4>`;
  const wrap = (inner, label) => (ctx.editor ? `<div${A(ctx, id, { label, kind: 'block' })}>${inner}</div>` : (ctx.site.styles[id] || ctx.site.animations[id] ? `<div${A(ctx, id, {})}>${inner}</div>` : inner));
  switch (b.type) {
    case 'text':
      return wrap(`${head(b.heading)}<p${A(ctx, `${id}.text`, { label: 'Text', edit: `${bp}.text` })}>${esc(b.text)}</p>`, b.heading || 'Text');
    case 'list':
      return wrap(`${head(b.heading)}<ul class="detail-list">${b.items.map((t, i) => `<li${A(ctx, `${id}.li${i}`, { label: `Item ${i + 1}`, edit: `${bp}.items.${i}` })}>${esc(t)}</li>`).join('')}</ul>`, b.heading || 'List');
    case 'image':
      if (!b.src) return ctx.editor ? wrap('<div class="pse-img pse-empty">Image — pick a file</div>', 'Image') : '';
      return wrap(`<figure class="detail-figure"><img src="${esc(assetUrl(ctx.root, b.src))}" alt="${esc(b.alt || b.caption || p.title)}">${b.caption ? `<figcaption class="gallery-caption"${A(ctx, `${id}.cap`, { label: 'Caption', edit: `${bp}.caption` })}>${esc(b.caption)}</figcaption>` : ''}</figure>`, 'Image');
    case 'video':
      if (!b.src) return ctx.editor ? wrap('<div class="pse-img pse-empty">Video — pick a file or paste a YouTube link</div>', 'Video') : '';
      return wrap(`<figure class="detail-figure">${videoHtml(ctx, b.src)}${b.caption ? `<figcaption class="gallery-caption"${A(ctx, `${id}.cap`, { label: 'Caption', edit: `${bp}.caption` })}>${esc(b.caption)}</figcaption>` : ''}</figure>`, 'Video');
    case 'gallery':
      if (!b.items.length && !ctx.editor) return '';
      return wrap(`${head(b.heading)}\n${galleryGrid(ctx, b.items, { cols: 2, idPrefix: id, pathBase: bp, title: p.title })}`, b.heading || 'Gallery');
    case 'code':
      return wrap(`${head(b.heading)}<pre class="detail-code"><code>${esc(b.code)}</code></pre>`, b.heading || 'Code');
    default:
      return '';
  }
}

// ---------- pages ----------
function renderStandardPage(page, pi, ctx) {
  const visible = page.sections.filter((s) => s.visible);
  const body = page.sections.map((s, si) => {
    if (!s.visible && !ctx.editor) return '';
    const next = visible[visible.indexOf(s) + 1]?.id;
    return sectionRenderers[s.type](s, ctx, `pages.${pi}.sections.${si}`, next);
  }).filter(Boolean).join('\n\n');
  return `<div class="page" id="page-${esc(page.id)}">\n${body}\n</div>`;
}

function renderProjectsPage(page, ctx) {
  const root = ctx.root;
  const tabs = ctx.site.categories.map((c, i) => `<button class="tab${i === 0 ? ' active' : ''}" data-cat="${esc(c.id)}"${A(ctx, `pg-${page.id}.tab.${c.id}`, { label: `Tab: ${c.label}`, edit: `categories.${i}.label` })}>${esc(c.label)}</button>`).join('');
  const grids = ctx.site.categories.map((c, i) => `<div class="thumb-grid" data-cat="${esc(c.id)}"${i === 0 ? '' : ' hidden'}${A(ctx, `pg-${page.id}.grid.${c.id}`, { label: `Grid: ${c.label}` })}>\n${ctx.projects.filter((p) => p.category === c.id).map((p) => thumbCard(ctx, p, `pg-${page.id}`)).join('\n')}\n</div>`).join('\n');
  const pi = ctx.site.pages.indexOf(page);
  return `<div class="page" id="page-${esc(page.id)}">
  <div class="wrap page-top">
    <a class="back-btn" href="${root}"${A(ctx, `pg-${page.id}.back`, { label: 'Back button' })}>← Back</a>
    <h1 class="page-title"${A(ctx, `pg-${page.id}.heading`, { label: 'Heading', edit: `pages.${pi}.props.heading` })}>${esc(page.props.heading)}</h1>
    <div class="tabs"${A(ctx, `pg-${page.id}.tabs`, { label: 'Category tabs' })}>${tabs}</div>
${grids}
  </div>
</div>`;
}

function renderDetailPage(p, ctx) {
  const root = ctx.root, pid = p.id, base = `categories.${p.ci}.projects.${p.pi}`;
  const blocks = p.blocks.map((b, bi) => renderBlock(b, ctx, `${base}.blocks.${bi}`, pid, p)).join('\n');
  const pre = `project.${pid}`;
  return `<div class="page" id="page-project">
  <div class="wrap page-top">
    <a class="back-btn" href="${root}projects/"${A(ctx, `${pre}.back`, { label: 'Back button' })}>← Back to Projects</a>
    <div${A(ctx, pre, { label: p.title, kind: 'project', project: pid })}>
      <div class="detail-kind"${A(ctx, `${pre}.kind`, { label: 'Kind', edit: `${base}.kind` })}>${esc(p.kind)}</div>
      <div class="detail-hero"${A(ctx, `${pre}.hero`, { label: 'Hero' })}>
        <div class="detail-hero-index"${A(ctx, `${pre}.index`, { label: 'Index' })}>00.${p.index}</div>
        <div class="detail-hero-imagewrap">
          <div class="detail-image"${A(ctx, `${pre}.image`, { label: 'Cover image', kind: 'image' })}>${p.image ? `<img src="${esc(assetUrl(root, p.image))}" alt="${esc(p.title)}">` : 'PROJECT IMAGE'}</div>
        </div>
        <h1${A(ctx, `${pre}.title`, { label: 'Title', edit: `${base}.title` })}>${esc(p.title)}</h1>
      </div>
      <div class="detail-meta"${A(ctx, `${pre}.meta`, { label: 'Meta row' })}>
        <div>${esc(p.title.toUpperCase())}<br><span class="sub">${esc(p.tags.join(' · '))}</span></div>
        <div>${esc(p.role.toUpperCase())}<br><span class="sub">${esc(p.year)}</span></div>
      </div>
      <div class="detail-body"${A(ctx, `${pre}.body`, { label: 'Content' })}>
${blocks}
      </div>
    </div>
  </div>
</div>`;
}

function chrome(ctx, inner) {
  const { site, root } = ctx;
  const home = homePage(site);
  const nav = site.nav.map((n, i) => {
    let href;
    if ('url' in n.target) href = isSafeUrl(n.target.url) ? n.target.url : '#';
    else {
      const pg = site.pages.find((x) => x.id === n.target.page);
      if (!pg) return '';
      if (n.target.section && pg.kind === 'page' && !pg.sections.some((s) => s.id === n.target.section && s.visible)) return '';
      href = `${root}${pageSlugPath(pg)}${n.target.section ? '#' + n.target.section : ''}`;
    }
    return `<li><a href="${esc(href)}"${A(ctx, `site.nav.${i}`, { label: n.label, edit: `nav.${i}.label` })}>${esc(n.label)}</a></li>`;
  }).join('');
  return `<div class="cross tr"></div>
<div class="cross br"></div>

<header${A(ctx, 'site.header', { label: 'Header', kind: 'chrome' })}>
  <a class="logo" href="${root}"${A(ctx, 'site.logo', { label: 'Logo' })}>${esc(site.brand.initials)}.</a>
  <nav${A(ctx, 'site.nav', { label: 'Navigation' })}><ul>${nav}</ul></nav>
</header>

<main id="app">
${inner}
</main>

<footer${A(ctx, 'site.footer', { label: 'Footer', kind: 'chrome' })}>© ${ctx.year} ${esc(site.brand.name)} — ${esc(site.footer.text)}</footer>`;
}

/**
 * Render one page (by key) into its body markup + head info.
 * @param {object} site validated v2 site
 * @param {string} key "page:<id>" | "project:<id>"
 * @param {{editor?:boolean, root?:string, year?:number}} o
 */
export function renderParts(site, key, o = {}) {
  const editor = !!o.editor;
  const depth = depthOf(site, key);
  const root = o.root ?? up(depth);
  const projects = allProjects(site, { includeHidden: editor });
  const ctx = { site, root, editor, projects, year: o.year ?? new Date().getFullYear() };
  const k = parseKey(key);
  const meta = site.meta;
  if (k.type === 'project') {
    const p = projects.find((x) => x.id === k.id);
    if (!p) throw new Error(`unknown project "${k.id}"`);
    return { depth, path: `projects/${p.id}/`, title: `${p.title} — ${site.brand.name}`, description: p.summary, ogImage: p.image || '', body: chrome(ctx, renderDetailPage(p, ctx)) };
  }
  const pg = site.pages.find((x) => x.id === k.id);
  if (!pg) throw new Error(`unknown page "${k.id}"`);
  const inner = pg.kind === 'projects' ? renderProjectsPage(pg, ctx) : renderStandardPage(pg, site.pages.indexOf(pg), ctx);
  const isHome = pg.slug === '';
  return {
    depth, path: pageSlugPath(pg),
    title: isHome ? meta.title : `${pg.title} — ${site.brand.name}`,
    description: pg.description || meta.description, ogImage: '', body: chrome(ctx, inner),
  };
}

/** Full production document for a page. */
export function wrapDocument(site, parts) {
  const root = up(parts.depth);
  const base = site.meta.siteUrl.replace(/\/$/, '');
  const abs = (p) => (base ? `${base}/${p}` : '');
  const tags = [
    `<meta charset="UTF-8">`,
    `<meta name="viewport" content="width=device-width, initial-scale=1.0">`,
    `<title>${esc(parts.title)}</title>`,
    `<meta name="description" content="${esc(parts.description)}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:title" content="${esc(parts.title)}">`,
    `<meta property="og:description" content="${esc(parts.description)}">`,
    `<meta name="twitter:card" content="${parts.ogImage && base ? 'summary_large_image' : 'summary'}">`,
  ];
  if (base) {
    tags.push(`<link rel="canonical" href="${esc(abs(parts.path))}">`, `<meta property="og:url" content="${esc(abs(parts.path))}">`);
    if (parts.ogImage) tags.push(`<meta property="og:image" content="${esc(abs('assets/' + parts.ogImage))}">`);
  }
  const fonts = googleFontUrls(site.theme);
  if (fonts.length) tags.push(`<link rel="preconnect" href="https://fonts.googleapis.com">`, `<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>`, ...fonts.map((u) => `<link href="${esc(u)}" rel="stylesheet">`));
  tags.push(`<link rel="stylesheet" href="${root}site.css">`, `<script>document.documentElement.className+=' pse-js'</script>`);
  return `<!DOCTYPE html>
<html lang="${esc(site.meta.lang)}">
<head>
${tags.join('\n')}
</head>
<body>
${parts.body}
<script src="${root}runtime.js" defer></script>
</body>
</html>
`;
}

export function pageKeys(site) {
  return [...site.pages.map((p) => `page:${p.id}`), ...allProjects(site).map((p) => `project:${p.id}`)];
}

/** @returns {{file:string, html:string, key:string}[]} every HTML page of the site (without 404/sitemap) */
export function renderSite(site, { year = new Date().getFullYear() } = {}) {
  return pageKeys(site).map((key) => ({ key, file: fileForKey(site, key), html: wrapDocument(site, renderParts(site, key, { year })) }));
}

export function render404(site) {
  const base = site.meta.siteUrl.replace(/\/$/, '');
  return `<!DOCTYPE html><html lang="${esc(site.meta.lang)}"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>Page not found — ${esc(site.brand.name)}</title>${base ? `<base href="${esc(base)}/">` : ''}<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:${site.theme.colors.bg};color:${site.theme.colors.ink};font-family:${fontStack(site.theme.fonts.body)}}div{text-align:center}a{color:${site.theme.colors.accent}}h1{font-size:64px;margin:0 0 8px}</style></head><body><div><h1>404</h1><p>That page does not exist.</p><p><a href="${base ? '' : './'}">Back to the portfolio</a></p></div></body></html>`;
}

export function renderSitemap(site) {
  const base = site.meta.siteUrl.replace(/\/$/, '');
  if (!base) return null;
  const urls = pageKeys(site).map((k) => `${base}/${parseKey(k).type === 'project' ? `projects/${parseKey(k).id}/` : pageSlugPath(site.pages.find((p) => p.id === parseKey(k).id))}`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${esc(u)}</loc></url>`).join('\n')}\n</urlset>\n`;
}
