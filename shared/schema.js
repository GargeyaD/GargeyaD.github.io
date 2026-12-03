// The contract between the editor and the generator (version 2).
// Anything the editor writes into site.json must pass this, or the server refuses to save and the build refuses to run.
import { z } from 'zod';
import { checkStyleObject } from './styles.js';
import { normalizeAnim, presetMeta } from './anim.js';
import { walk } from './nodes.js';

const id = z.string().regex(/^[A-Za-z0-9_-]+$/, 'ids may only contain letters, numbers, - and _');
const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'use lowercase letters, numbers and dashes only');
const color = z.string().regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/, 'must be a hex colour like #0B0B0A');
const assetPath = z.string().refine((s) => s === '' || /^(https?:\/\/|[A-Za-z0-9_./ %()+-]+)$/.test(s) && !s.includes('..'), 'invalid asset path');
export const isSafeUrl = (u) => !/^\s*(javascript|data|vbscript):/i.test(u);
const url = z.string().refine(isSafeUrl, 'unsafe URL scheme');
const fontName = z.string().regex(/^[A-Za-z0-9 _-]{1,60}$/, 'font names may only contain letters, numbers, spaces, - and _');

const styleBlock = z.record(z.string(), z.string()).superRefine((o, ctx) => {
  for (const msg of checkStyleObject(o)) ctx.addIssue({ code: 'custom', message: msg });
});
const styleSet = z.object({ preset: z.string().optional(), base: styleBlock.optional(), tablet: styleBlock.optional(), mobile: styleBlock.optional() });

const palette = z.object({ bg: color, bgAlt: color, bgGlow: color, ink: color, inkSoft: color, muted: color, accent: color, line: color });
const theme = z.object({
  colors: palette,
  fonts: z.object({ display: fontName, body: fontName }),
  extraFonts: z.array(fontName).default([]),
  customFonts: z.array(z.object({ family: fontName, src: assetPath, weight: z.string().default('400') })).default([]),
});

// ---------- generic building-block nodes (used inside "custom" sections) ----------
export const NODE_TYPES = ['container', 'card', 'heading', 'text', 'image', 'video', 'button', 'icon', 'divider', 'spacer', 'gallery', 'tabs', 'lottie'];
const galleryItems = z.array(z.object({ type: z.enum(['image', 'video']), src: assetPath, caption: z.string().optional() }));
const nodeObj = z.object({
  id,
  type: z.enum(NODE_TYPES),
  name: z.string().max(80).optional(),
  hidden: z.boolean().optional(),
  props: z.record(z.string(), z.any()).default({}),
  children: z.array(z.lazy(() => nodeObj)).optional(),
}).superRefine((n, ctx) => {
  const p = n.props || {};
  if (n.type === 'button' && p.href != null && !isSafeUrl(String(p.href))) ctx.addIssue({ code: 'custom', message: `button "${n.id}" has an unsafe href` });
  if (n.type !== 'button' && p.link != null && p.link !== '' && !isSafeUrl(String(p.link))) ctx.addIssue({ code: 'custom', message: `node "${n.id}" has an unsafe link` });
  for (const k of ['src', 'poster']) if (p[k] != null && !assetPath.safeParse(String(p[k])).success) ctx.addIssue({ code: 'custom', message: `node "${n.id}": invalid ${k}` });
  if (n.type === 'gallery' && !galleryItems.safeParse(p.items ?? []).success) ctx.addIssue({ code: 'custom', message: `gallery "${n.id}" has invalid items` });
  if (n.type === 'tabs' && (n.children?.length || 0) !== (p.labels?.length || 0)) ctx.addIssue({ code: 'custom', message: `tabs "${n.id}" needs one panel per label` });
});

// ---------- page sections (typed components) ----------
const base = { id: slug, name: z.string().max(80).optional(), visible: z.boolean().default(true) };
const head = { heading: z.string(), label: z.string() };

const sectionSchemas = [
  z.object({ ...base, type: z.literal('hero'), props: z.object({ eyebrow: z.string(), scrollHint: z.string(), nameLines: z.array(z.string()).min(1), tagline: z.string() }) }),
  z.object({ ...base, type: z.literal('projectGrid'), props: z.object({ ...head, featured: z.array(slug), showViewAll: z.boolean() }) }),
  z.object({ ...base, type: z.literal('about'), props: z.object({ ...head, photo: assetPath, photoPlaceholder: z.string(), paragraphs: z.array(z.string()), skills: z.array(z.string()) }) }),
  z.object({ ...base, type: z.literal('contact'), props: z.object({ heading: z.array(z.string()).min(1), email: z.string(), socials: z.array(z.object({ label: z.string(), url: url })) }) }),
  z.object({ ...base, type: z.literal('richText'), props: z.object({ ...head, paragraphs: z.array(z.string()) }) }),
  z.object({ ...base, type: z.literal('skills'), props: z.object({ ...head, groups: z.array(z.object({ title: z.string(), items: z.array(z.string()) })) }) }),
  z.object({ ...base, type: z.literal('experience'), props: z.object({ ...head, entries: z.array(z.object({ role: z.string(), org: z.string(), dates: z.string(), description: z.string() })) }) }),
  z.object({ ...base, type: z.literal('gallery'), props: z.object({ ...head, columns: z.number().int().min(1).max(4), items: galleryItems }) }),
  z.object({ ...base, type: z.literal('custom'), props: z.object({}).passthrough().default({}), children: z.array(nodeObj).default([]) }),
];
const section = z.discriminatedUnion('type', sectionSchemas);

// ---------- project pages ----------
const blockId = z.string().regex(/^[A-Za-z0-9_-]+$/);
const block = z.discriminatedUnion('type', [
  z.object({ id: blockId, type: z.literal('text'), heading: z.string(), text: z.string() }),
  z.object({ id: blockId, type: z.literal('list'), heading: z.string(), items: z.array(z.string()) }),
  z.object({ id: blockId, type: z.literal('image'), src: assetPath, caption: z.string().optional(), alt: z.string().optional() }),
  z.object({ id: blockId, type: z.literal('video'), src: z.string().refine(isSafeUrl), caption: z.string().optional() }),
  z.object({ id: blockId, type: z.literal('gallery'), heading: z.string(), items: galleryItems }),
  z.object({ id: blockId, type: z.literal('code'), heading: z.string(), code: z.string(), language: z.string().optional() }),
]);
const project = z.object({
  id: slug, title: z.string(), kind: z.string(), role: z.string(), year: z.string(), tags: z.array(z.string()), summary: z.string(),
  tools: z.string().optional(), image: assetPath, hidden: z.boolean().optional(), blocks: z.array(block),
});

// ---------- pages / nav ----------
const page = z.discriminatedUnion('kind', [
  z.object({ id: slug, kind: z.literal('page'), title: z.string(), slug: z.string().regex(/^([a-z0-9]+(-[a-z0-9]+)*)?$/), description: z.string().optional(), sections: z.array(section) }),
  z.object({ id: slug, kind: z.literal('projects'), title: z.string(), slug: slug, description: z.string().optional(), props: z.object({ heading: z.string() }) }),
]);
const navItem = z.object({
  label: z.string(),
  target: z.union([z.object({ page: slug, section: slug.optional() }), z.object({ url })]),
});

export const siteSchema = z.object({
  version: z.literal(2),
  meta: z.object({ lang: z.string(), title: z.string(), description: z.string(), siteUrl: z.string() }),
  theme,
  brand: z.object({ name: z.string(), initials: z.string() }),
  nav: z.array(navItem),
  footer: z.object({ text: z.string() }),
  pages: z.array(page).min(1),
  categories: z.array(z.object({ id: slug, label: z.string(), projects: z.array(project) })).min(1),
  styles: z.record(z.string(), styleSet).default({}),
  presets: z.record(z.string(), z.object({ base: styleBlock.optional(), tablet: styleBlock.optional(), mobile: styleBlock.optional() })).default({}),
  animations: z.record(z.string(), z.record(z.string(), z.any())).default({}),
  themes: z.array(z.object({ name: z.string().max(40), colors: palette, fonts: z.object({ display: fontName, body: fontName }) })).default([]),
  library: z.object({ sections: z.array(z.object({ id: id, name: z.string().max(60), section: z.any(), styles: z.record(z.string(), z.any()).default({}), animations: z.record(z.string(), z.any()).default({}) })).default([]) }).default({ sections: [] }),
  media: z.record(z.string(), z.object({ alt: z.string().optional(), license: z.string().optional(), source: z.string().optional() })).default({}),
  publish: z.object({ branch: z.string().regex(/^[A-Za-z0-9._/-]+$/).default('gh-pages'), commitSource: z.boolean().default(true), cname: z.string().default('') }).default({}),
});

export const RESERVED_SLUGS = ['assets', 'vendor', 'projects', '404'];

export function validateSite(raw) {
  const parsed = siteSchema.safeParse(raw);
  if (!parsed.success) {
    const msg = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`site.json failed validation:\n${msg}`);
  }
  const site = parsed.data;
  const problems = [];
  const dupes = (label, ids) => {
    const d = ids.filter((x, i) => ids.indexOf(x) !== i);
    if (d.length) problems.push(`duplicate ${label} id(s): ${[...new Set(d)].join(', ')}`);
  };

  const projectIds = site.categories.flatMap((c) => c.projects.map((p) => p.id));
  dupes('project', projectIds);
  dupes('category', site.categories.map((c) => c.id));
  dupes('page', site.pages.map((p) => p.id));
  dupes('page slug', site.pages.map((p) => p.slug));
  if (site.pages.filter((p) => p.slug === '').length !== 1) problems.push('exactly one page must have an empty slug (the home page)');
  for (const p of site.pages) if (p.kind === 'page' && RESERVED_SLUGS.includes(p.slug)) problems.push(`page slug "${p.slug}" is reserved`);
  if (site.pages.filter((p) => p.kind === 'projects').length > 1) problems.push('only one projects page is allowed');

  const sectionIds = [];
  const nodeIds = [];
  for (const p of site.pages) {
    if (p.kind !== 'page') continue;
    for (const s of p.sections) {
      sectionIds.push(s.id);
      if (s.type === 'projectGrid') for (const pid of s.props.featured) if (!projectIds.includes(pid)) problems.push(`section "${s.id}" features unknown project "${pid}"`);
      if (s.type === 'custom') walk(s.children, (n) => nodeIds.push(n.id));
    }
  }
  dupes('section', sectionIds);
  dupes('node', [...nodeIds, ...sectionIds]);
  for (const c of site.categories) for (const pr of c.projects) dupes(`block in project "${pr.id}"`, pr.blocks.map((b) => b.id));

  for (const n of site.nav) {
    if (!('page' in n.target)) continue;
    const pg = site.pages.find((p) => p.id === n.target.page);
    if (!pg) problems.push(`nav item "${n.label}" points to unknown page "${n.target.page}"`);
    else if (n.target.section && !(pg.kind === 'page' && pg.sections.some((s) => s.id === n.target.section))) problems.push(`nav item "${n.label}" points to unknown section "${n.target.section}"`);
  }
  for (const [nid, a] of Object.entries(site.animations)) if (!normalizeAnim(a)) problems.push(`animation on "${nid}" has unknown preset "${a?.preset}"`);
  for (const [nid, st] of Object.entries(site.styles)) if (st.preset && !site.presets[st.preset]) problems.push(`style on "${nid}" uses unknown preset "${st.preset}"`);

  if (problems.length) throw new Error(`site.json has broken references:\n  - ${problems.join('\n  - ')}`);
  return site;
}
