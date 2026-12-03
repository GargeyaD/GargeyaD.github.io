// Pure operations on a site object. Every function MUTATES the object it is given, so call them inside an
// immer producer (store.edit) — that is what makes undo/redo and structural sharing work.
import { uid, walk, findNode, containsId, cloneWithNewIds, collectIds } from '../../../shared/nodes.js';
import { makeSection } from '../../../shared/defaults.js';

export const clone = (o) => JSON.parse(JSON.stringify(o));

export const stdPages = (site) => site.pages.map((p, pi) => ({ p, pi })).filter((x) => x.p.kind === 'page');

export function findSection(site, id) {
  for (const { p, pi } of stdPages(site)) {
    const si = p.sections.findIndex((s) => s.id === id);
    if (si > -1) return { page: p, pi, si, section: p.sections[si] };
  }
  return null;
}

/** Find a custom node anywhere. */
export function findAnyNode(site, id) {
  for (const { p, pi } of stdPages(site)) {
    for (let si = 0; si < p.sections.length; si++) {
      const s = p.sections[si];
      if (s.type !== 'custom') continue;
      const r = findNode(s.children, id);
      if (r) return { ...r, section: s, pi, si };
    }
  }
  return null;
}

/** The children array of a custom section or a container-like node (created on demand). */
export function containerChildren(site, id) {
  const sec = findSection(site, id);
  if (sec) return sec.section.type === 'custom' ? (sec.section.children ||= []) : null;
  const n = findAnyNode(site, id);
  if (!n) return null;
  if (!['container', 'card'].includes(n.node.type)) return null;
  return (n.node.children ||= []);
}

export const isContainerId = (site, id) => {
  const sec = findSection(site, id);
  if (sec) return sec.section.type === 'custom';
  const n = findAnyNode(site, id);
  return !!n && ['container', 'card'].includes(n.node.type);
};

export function pruneKeys(site, ids) {
  const hit = (k) => [...ids].some((id) => k === id || k.startsWith(id + '.'));
  for (const k of Object.keys(site.styles)) if (hit(k)) delete site.styles[k];
  for (const k of Object.keys(site.animations)) if (hit(k)) delete site.animations[k];
}

const mergeSpec = (site, spec) => {
  Object.assign(site.styles, clone(spec.styles || {}));
  Object.assign(site.animations, clone(spec.animations || {}));
};

export function removeNode(site, id) {
  const r = findAnyNode(site, id);
  if (!r) return false;
  const ids = new Set(); walk([r.node], (n) => ids.add(n.id));
  r.list.splice(r.index, 1);
  pruneKeys(site, ids);
  return true;
}

export function insertNode(site, containerId, spec, index) {
  const kids = containerChildren(site, containerId);
  if (!kids) return false;
  const i = index == null ? kids.length : Math.max(0, Math.min(index, kids.length));
  kids.splice(i, 0, spec.node);
  mergeSpec(site, spec);
  return true;
}

export function moveNode(site, id, targetId, index) {
  const src = findAnyNode(site, id);
  const dst = containerChildren(site, targetId);
  if (!src || !dst) return false;
  if (containsId(src.node, targetId) || targetId === id) return false;
  const [node] = src.list.splice(src.index, 1);
  let i = index == null ? dst.length : index;
  if (dst === src.list && src.index < i) i--;
  dst.splice(Math.max(0, Math.min(i, dst.length)), 0, node);
  return true;
}

export function addSection(site, pi, spec, index) {
  const page = site.pages[pi];
  if (!page || page.kind !== 'page') return false;
  const i = index == null ? page.sections.length : Math.max(0, Math.min(index, page.sections.length));
  page.sections.splice(i, 0, spec.section);
  mergeSpec(site, spec);
  return true;
}

/** A custom section holding one new element, inserted into page `pi` at `index`. Returns the section id. */
export function addElementAsSection(site, pi, elSpec, index) {
  const sec = makeSection('custom', collectIds(site));
  sec.section.children = [elSpec.node];
  const spec = { section: sec.section, styles: { ...sec.styles, ...elSpec.styles }, animations: { ...sec.animations, ...elSpec.animations } };
  addSection(site, pi, spec, index);
  return sec.section.id;
}

export function moveSection(site, id, toIndex) {
  const s = findSection(site, id);
  if (!s) return false;
  const [sec] = s.page.sections.splice(s.si, 1);
  let i = toIndex;
  if (s.si < i) i--;
  s.page.sections.splice(Math.max(0, Math.min(i, s.page.sections.length)), 0, sec);
  return true;
}

export function removeSection(site, id) {
  const s = findSection(site, id);
  if (!s) return false;
  const ids = new Set([id]);
  if (s.section.type === 'custom') walk(s.section.children || [], (n) => ids.add(n.id));
  s.page.sections.splice(s.si, 1);
  pruneKeys(site, ids);
  // nav links and featured lists never reference sections by anything but id; drop dangling nav
  site.nav = site.nav.filter((n) => !('section' in n.target) || n.target.section !== id);
  return true;
}

function nextSectionId(taken, base) {
  let i = 1;
  while (taken.has(`${base}-${i}`)) i++;
  return `${base}-${i}`;
}

/** Deep-copy a section (and the styles/animations that belong to it) with brand-new ids. */
export function cloneSectionSpec(site, section, styles, animations) {
  const taken = collectIds(site);
  const copy = clone(section);
  const idMap = new Map();
  const newId = nextSectionId(taken, section.type === 'custom' ? 'custom' : section.type.toLowerCase());
  idMap.set(section.id, newId);
  taken.add(newId);
  copy.id = newId;
  if (copy.children) copy.children = copy.children.map((c) => cloneWithNewIds(c, idMap, taken));
  const remap = (k) => {
    let best = null;
    for (const old of idMap.keys()) if ((k === old || k.startsWith(old + '.')) && (!best || old.length > best.length)) best = old;
    return best ? idMap.get(best) + k.slice(best.length) : null;
  };
  const out = { styles: {}, animations: {} };
  for (const [k, v] of Object.entries(styles || {})) { const nk = remap(k); if (nk) out.styles[nk] = clone(v); }
  for (const [k, v] of Object.entries(animations || {})) { const nk = remap(k); if (nk) out.animations[nk] = clone(v); }
  return { section: copy, ...out };
}

/** Collect the styles/animations belonging to a section subtree (for duplicate / library). */
export function sectionKeyed(site, section) {
  const ids = [section.id];
  if (section.children) walk(section.children, (n) => ids.push(n.id));
  const pick = (m) => Object.fromEntries(Object.entries(m).filter(([k]) => ids.some((id) => k === id || k.startsWith(id + '.'))));
  return { styles: pick(site.styles), animations: pick(site.animations) };
}

export function duplicateSection(site, id) {
  const s = findSection(site, id);
  if (!s) return null;
  const { styles, animations } = sectionKeyed(site, s.section);
  const spec = cloneSectionSpec(site, s.section, styles, animations);
  addSection(site, s.pi, spec, s.si + 1);
  return spec.section.id;
}

export function duplicateNode(site, id) {
  const r = findAnyNode(site, id);
  if (!r) return null;
  const taken = collectIds(site);
  const idMap = new Map();
  const copy = cloneWithNewIds(r.node, idMap, taken);
  const remap = (k) => { for (const [o, n] of idMap) if (k === o || k.startsWith(o + '.')) return n + k.slice(o.length); return null; };
  for (const [k, v] of Object.entries(site.styles)) { const nk = remap(k); if (nk) site.styles[nk] = clone(v); }
  for (const [k, v] of Object.entries(site.animations)) { const nk = remap(k); if (nk) site.animations[nk] = clone(v); }
  r.list.splice(r.index + 1, 0, copy);
  return copy.id;
}

/** Rename style/animation keys when a project id changes. */
export function renameProjectKeys(site, oldId, newId) {
  const ren = (m) => {
    for (const k of Object.keys(m)) if (k === `project.${oldId}` || k.startsWith(`project.${oldId}.`)) { m[`project.${newId}${k.slice(`project.${oldId}`.length)}`] = m[k]; delete m[k]; }
  };
  ren(site.styles); ren(site.animations);
  for (const { p } of stdPages(site)) for (const s of p.sections) if (s.type === 'projectGrid') s.props.featured = s.props.featured.map((x) => (x === oldId ? newId : x));
  for (const n of site.nav) if ('page' in n.target) { /* nav targets pages, not projects */ }
  for (const k of Object.keys(site.styles)) if (k.includes(`.card.${oldId}`)) { site.styles[k.replace(`.card.${oldId}`, `.card.${newId}`)] = site.styles[k]; delete site.styles[k]; }
}

export function slugify(s) {
  return String(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'item';
}
export function uniqueSlug(base, taken) {
  let s = slugify(base), i = 2;
  const root = s;
  while (taken.includes(s)) s = `${root}-${i++}`;
  return s;
}
export const projectIds = (site) => site.categories.flatMap((c) => c.projects.map((p) => p.id));

export function findProject(site, id) {
  for (let ci = 0; ci < site.categories.length; ci++) {
    const pi = site.categories[ci].projects.findIndex((p) => p.id === id);
    if (pi > -1) return { ci, pi, project: site.categories[ci].projects[pi] };
  }
  return null;
}

/** Add `tab` to a tabs node (label + an empty container panel). */
export function tabsAdd(site, nodeId, panelSpec) {
  const r = findAnyNode(site, nodeId);
  if (!r || r.node.type !== 'tabs') return false;
  r.node.props.labels = [...(r.node.props.labels || []), `Tab ${(r.node.props.labels || []).length + 1}`];
  (r.node.children ||= []).push(panelSpec.node);
  mergeSpec(site, panelSpec);
  return true;
}
export function tabsRemove(site, nodeId, i) {
  const r = findAnyNode(site, nodeId);
  if (!r || r.node.type !== 'tabs' || r.node.props.labels.length <= 1) return false;
  r.node.props.labels.splice(i, 1);
  const [panel] = r.node.children.splice(i, 1);
  const ids = new Set(); walk([panel], (n) => ids.add(n.id)); pruneKeys(site, ids);
  return true;
}
