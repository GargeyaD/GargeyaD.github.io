import { create } from 'zustand';
import { produce } from 'immer';
import { api } from './api.js';
import { getIn, setIn } from '../../shared/path.js';
import { collectIds, walk, uid } from '../../shared/nodes.js';
import { makeElement, makeSection, makeProject, makeBlock, SECTIONS, THEMES } from '../../shared/defaults.js';
import { DEFAULT_ANIM, normalizeAnim } from '../../shared/anim.js';
import * as ops from './lib/ops.js';
import { locate } from './lib/locate.js';
import { pruneSite } from './lib/prune.js';
import { canvasApi } from './canvas/canvasApi.js';

const HIST = 150;
const dirtyState = (site, saved) => (site === saved ? 'saved' : 'dirty');

export const keyExists = (site, key) => {
  const i = key.indexOf(':'), t = key.slice(0, i), id = key.slice(i + 1);
  if (t === 'page') return site.pages.some((p) => p.id === id);
  return site.categories.some((c) => c.projects.some((p) => p.id === id));
};
export const homeKey = (site) => `page:${site.pages.find((p) => p.slug === '')?.id || site.pages[0].id}`;
export const currentPageIndex = (s) => {
  const i = s.pageKey.indexOf(':');
  if (s.pageKey.slice(0, i) !== 'page') return -1;
  const idx = s.site.pages.findIndex((p) => p.id === s.pageKey.slice(i + 1));
  return idx > -1 && s.site.pages[idx].kind === 'page' ? idx : -1;
};

export const PANEL_LIMITS = { left: [260, 560, 336], right: [240, 720, 340] };
export const clampW = (side, w) => { const [lo, hi] = PANEL_LIMITS[side]; return Math.max(lo, Math.min(hi, Math.round(Number(w) || PANEL_LIMITS[side][2]))); };
const loadW = (side, d) => { try { const v = localStorage.getItem(`pse-w-${side}`); return v ? clampW(side, v) : d; } catch { return d; } };
const loadOpen = (side) => { try { return localStorage.getItem(`pse-open-${side}`) !== '0'; } catch { return true; } };
export const useStore = create((set, get) => ({
  site: null, savedSite: null, loadError: null,
  pageKey: 'page:home', selected: null, selInfo: null, layers: [],
  bp: 'base', zoom: 'fit', mode: 'edit',
  past: [], future: [], _last: { key: null, t: 0 },
  saveState: 'saved', autosave: false, lastSavedAt: 0,
  toasts: [], modal: null, leftTab: 'elements', rightTab: 'content',
  leftW: loadW('left', 336), rightW: loadW('right', 340), leftOpen: loadOpen('left'), rightOpen: loadOpen('right'),
  assets: [], editing: false,

  // ---------- plumbing ----------
  toast(message, kind = 'info') {
    const id = uid('t');
    set((s) => ({ toasts: [...s.toasts, { id, message, kind }] }));
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), kind === 'error' ? 7000 : 2600);
  },
  openModal: (modal) => set({ modal }),
  closeModal: () => set({ modal: null }),
  setLeftTab: (leftTab) => set({ leftTab }),
  setPanelW: (side, w) => { const c = clampW(side, w); try { localStorage.setItem(`pse-w-${side}`, String(c)); } catch {} set(side === 'left' ? { leftW: c } : { rightW: c }); },
  togglePanel: (side) => set((s) => { const k = side === 'left' ? 'leftOpen' : 'rightOpen'; try { localStorage.setItem(`pse-open-${side}`, s[k] ? '0' : '1'); } catch {} return { [k]: !s[k] }; }),
  setRightTab: (rightTab) => set({ rightTab }),
  setBp: (bp) => set({ bp }),
  setZoom: (zoom) => set({ zoom }),
  setMode: (mode) => set({ mode, selected: mode === 'preview' ? null : get().selected }),
  setEditing: (editing) => set({ editing }),
  setAutosave: (autosave) => set({ autosave }),
  setLayers: (layers) => set({ layers }),
  setSelInfo: (selInfo) => set({ selInfo }),

  async load() {
    try {
      const site = await api.loadSite();
      set({ site, savedSite: site, past: [], future: [], pageKey: homeKey(site), selected: null, loadError: null, saveState: 'saved' });
      get().refreshAssets();
    } catch (e) { set({ loadError: e.message }); }
  },

  /** All model changes go through here: one history entry per call (or per burst when coalesceKey repeats). */
  edit(fn, coalesceKey) {
    const { site, past, _last, savedSite } = get();
    let next;
    try { next = produce(site, fn); } catch (e) { console.error(e); get().toast(`Edit failed: ${e.message}`, 'error'); return false; }
    if (next === site) return false;
    const now = Date.now();
    const merge = coalesceKey && _last.key === coalesceKey && now - _last.t < 1000;
    set({ site: next, past: merge ? past : [...past.slice(-(HIST - 1)), site], future: [], _last: { key: coalesceKey || null, t: now }, saveState: dirtyState(next, savedSite) });
    return true;
  },
  undo() {
    const { past, site, future, savedSite } = get();
    if (!past.length) return;
    const prev = past[past.length - 1];
    set({ site: prev, past: past.slice(0, -1), future: [site, ...future], _last: { key: null, t: 0 }, saveState: dirtyState(prev, savedSite) });
    get().fixPage();
  },
  redo() {
    const { future, site, past, savedSite } = get();
    if (!future.length) return;
    const nxt = future[0];
    set({ site: nxt, past: [...past, site], future: future.slice(1), _last: { key: null, t: 0 }, saveState: dirtyState(nxt, savedSite) });
    get().fixPage();
  },
  fixPage() { const { site, pageKey } = get(); if (!keyExists(site, pageKey)) set({ pageKey: homeKey(site), selected: null }); },

  async save() {
    const { site } = get();
    set({ saveState: 'saving' });
    try {
      const pruned = pruneSite(site);
      await api.saveSite(pruned);
      set((s) => ({ site: s.site === site ? pruned : s.site, savedSite: pruned, saveState: s.site === site ? 'saved' : 'dirty', lastSavedAt: Date.now() }));
      return true;
    } catch (e) {
      set({ saveState: 'error' });
      get().toast(`Save failed: ${e.message}`, 'error');
      return false;
    }
  },
  replaceSite(site, label) {
    get().edit((d) => { Object.keys(d).forEach((k) => delete d[k]); Object.assign(d, JSON.parse(JSON.stringify(site))); });
    get().fixPage();
    if (label) get().toast(label);
  },

  // ---------- navigation / selection ----------
  setPage(pageKey) { if (get().pageKey !== pageKey) set({ pageKey, selected: null, selInfo: null }); },
  select(id) { set({ selected: id }); },
  selectAndShow(id) { set({ selected: id }); canvasApi.current?.select(id, { scroll: true }); },
  clearSelection() { set({ selected: null, selInfo: null }); canvasApi.current?.select(null); },

  // ---------- generic field edits ----------
  setPath(path, value, coalesce = true) { get().edit((d) => setIn(d, path, value), coalesce ? `path:${path}` : null); },
  arrayInsert(path, item, index) { get().edit((d) => { const a = getIn(d, path); a.splice(index ?? a.length, 0, item); }); },
  arrayRemove(path, i) { get().edit((d) => { getIn(d, path).splice(i, 1); }); },
  arrayMove(path, from, to) { get().edit((d) => { const a = getIn(d, path); if (to < 0 || to >= a.length) return; const [x] = a.splice(from, 1); a.splice(to, 0, x); }); },

  // ---------- styles ----------
  setStyle(id, bp, prop, value) {
    get().edit((d) => {
      const st = (d.styles[id] ||= {});
      const b = (st[bp] ||= {});
      if (value === '' || value == null) delete b[prop]; else b[prop] = String(value);
      if (!Object.keys(b).length) delete st[bp];
      if (!Object.keys(st).length) delete d.styles[id];
    }, `style:${id}:${bp}:${prop}`);
  },
  setStyles(id, bp, obj) { // several props at once (gradient, box model…)
    get().edit((d) => {
      const st = (d.styles[id] ||= {});
      const b = (st[bp] ||= {});
      for (const [k, v] of Object.entries(obj)) { if (v === '' || v == null) delete b[k]; else b[k] = String(v); }
      if (!Object.keys(b).length) delete st[bp];
      if (!Object.keys(st).length) delete d.styles[id];
    }, `styles:${id}:${bp}:${Object.keys(obj).join(',')}`);
  },
  clearStyles(id, bp) {
    get().edit((d) => {
      const st = d.styles[id]; if (!st) return;
      if (bp) delete st[bp]; else { delete st.base; delete st.tablet; delete st.mobile; delete st.preset; }
      if (!Object.keys(st).length) delete d.styles[id];
    });
  },
  setPreset(id, name) {
    get().edit((d) => { const st = (d.styles[id] ||= {}); if (name) st.preset = name; else delete st.preset; if (!Object.keys(st).length) delete d.styles[id]; });
  },
  savePreset(id, name) {
    name = String(name || '').trim().slice(0, 40);
    if (!name) return;
    get().edit((d) => {
      const own = d.styles[id] || {};
      const prev = own.preset ? d.presets[own.preset] || {} : {};
      const merged = {};
      for (const bp of ['base', 'tablet', 'mobile']) { const v = { ...(prev[bp] || {}), ...(own[bp] || {}) }; if (Object.keys(v).length) merged[bp] = JSON.parse(JSON.stringify(v)); }
      d.presets[name] = merged;
      d.styles[id] = { preset: name };
    });
    get().toast(`Saved style preset "${name}"`);
  },
  deletePreset(name) {
    get().edit((d) => { delete d.presets[name]; for (const [id, st] of Object.entries(d.styles)) if (st.preset === name) { delete st.preset; if (!Object.keys(st).length) delete d.styles[id]; } });
  },
  /** Copy the effective style of one node onto another (breakpoints included). */
  copyStyle(fromId, toId) {
    get().edit((d) => { const s = d.styles[fromId]; if (s) d.styles[toId] = JSON.parse(JSON.stringify(s)); });
  },

  // ---------- animations ----------
  setAnim(id, patch) {
    get().edit((d) => {
      const cur = d.animations[id] || { ...DEFAULT_ANIM };
      const merged = { ...cur, ...patch, from: { ...(cur.from || DEFAULT_ANIM.from), ...(patch.from || {}) } };
      d.animations[id] = normalizeAnim(merged) || cur;
    }, `anim:${id}:${Object.keys(patch).join(',')}`);
  },
  removeAnim(id) { get().edit((d) => { delete d.animations[id]; }); },

  // ---------- sections ----------
  addSectionTemplate(key, { index } = {}) {
    const s = get(), pi = currentPageIndex(s);
    if (pi < 0) { s.toast('Open a regular page first (sections cannot be added to the Projects page).', 'error'); return; }
    let newId;
    s.edit((d) => {
      const spec = makeSection(key, collectIds(d));
      let i = index;
      if (i == null) { // after the selected section, else at the end
        const loc = locate(d, s.selected);
        i = loc && loc.pi === pi && loc.si != null ? loc.si + 1 : d.pages[pi].sections.length;
      }
      ops.addSection(d, pi, spec, i);
      newId = spec.section.id;
    });
    if (newId) { set({ selected: newId }); setTimeout(() => canvasApi.current?.select(newId, { scroll: true }), 60); }
  },
  duplicateSection(id) { let n; get().edit((d) => { n = ops.duplicateSection(d, id); }); if (n) get().selectAndShowLater(n); },
  removeSection(id) { get().edit((d) => { ops.removeSection(d, id); }); set({ selected: null }); },
  moveSectionTo(id, index) { get().edit((d) => { ops.moveSection(d, id, index); }); },
  toggleSection(id) { get().edit((d) => { const s = ops.findSection(d, id); if (s) s.section.visible = !s.section.visible; }); },
  selectAndShowLater(id) { set({ selected: id }); setTimeout(() => canvasApi.current?.select(id, { scroll: true }), 80); },
  saveSectionToLibrary(id, name) {
    get().edit((d) => {
      const s = ops.findSection(d, id); if (!s) return;
      const { styles, animations } = ops.sectionKeyed(d, s.section);
      d.library.sections.push({ id: uid('lib'), name: String(name || s.section.name || s.section.type).slice(0, 60), section: JSON.parse(JSON.stringify(s.section)), styles: JSON.parse(JSON.stringify(styles)), animations: JSON.parse(JSON.stringify(animations)) });
    });
    get().toast('Saved to your section library');
  },
  insertFromLibrary(libId, index) {
    const s = get(), pi = currentPageIndex(s);
    if (pi < 0) return;
    let newId;
    s.edit((d) => {
      const lib = d.library.sections.find((x) => x.id === libId); if (!lib) return;
      const spec = ops.cloneSectionSpec(d, lib.section, lib.styles, lib.animations);
      ops.addSection(d, pi, spec, index ?? d.pages[pi].sections.length);
      newId = spec.section.id;
    });
    if (newId) s.selectAndShowLater(newId);
  },
  deleteLibrary(libId) { get().edit((d) => { d.library.sections = d.library.sections.filter((x) => x.id !== libId); }); },

  // ---------- nodes (custom sections) ----------
  /** Click-to-add: into the selected container, else after the selection / at the end in a fresh section. */
  addElement(type) {
    const s = get(), pi = currentPageIndex(s);
    if (pi < 0) { s.toast('Open a regular page to add elements.', 'error'); return; }
    let newId;
    s.edit((d) => {
      const spec = makeElement(type, collectIds(d));
      const sel = s.selected && locate(d, s.selected);
      let target = null;
      if (sel?.kind === 'section' && sel.section.type === 'custom') target = sel.section.id;
      else if (sel?.kind === 'node') target = ['container', 'card'].includes(sel.node.type) ? sel.node.id : (() => { const par = ops.findAnyNode(d, sel.node.id); return par?.parent?.id || par?.section.id; })();
      if (target && ops.insertNode(d, target, spec)) newId = spec.node.id;
      else {
        const loc = sel && sel.si != null && sel.pi === pi ? sel.si + 1 : undefined;
        ops.addElementAsSection(d, pi, spec, loc);
        newId = spec.node.id;
      }
    });
    if (newId) s.selectAndShowLater(newId);
  },
  /** Drop from the canvas / panels. target = {container, index} | {top:true, index} */
  handleDrop(payload, target) {
    const s = get(), pi = currentPageIndex(s);
    if (pi < 0 || !payload) return;
    let newId = null;
    s.edit((d) => {
      if (payload.kind === 'element') {
        const spec = makeElement(payload.type, collectIds(d));
        if (target.container) ops.insertNode(d, target.container, spec, target.index);
        else ops.addElementAsSection(d, pi, spec, target.index);
        newId = spec.node.id;
      } else if (payload.kind === 'section') {
        const spec = makeSection(payload.key, collectIds(d));
        ops.addSection(d, pi, spec, target.container ? undefined : target.index);
        newId = spec.section.id;
      } else if (payload.kind === 'library') {
        const lib = d.library.sections.find((x) => x.id === payload.id); if (!lib) return;
        const spec = ops.cloneSectionSpec(d, lib.section, lib.styles, lib.animations);
        ops.addSection(d, pi, spec, target.container ? undefined : target.index);
        newId = spec.section.id;
      } else if (payload.kind === 'move') {
        const sec = ops.findSection(d, payload.id);
        if (sec) { if (!target.container) { ops.moveSection(d, payload.id, target.index); newId = payload.id; } return; }
        const n = ops.findAnyNode(d, payload.id); if (!n) return;
        if (target.container) { if (ops.moveNode(d, payload.id, target.container, target.index)) newId = payload.id; }
        else { // dragged out to page level: becomes its own custom section
          const ids = collectIds(d); const wrap = makeSection('custom', ids);
          const [node] = n.list.splice(n.index, 1); wrap.section.children = [node];
          ops.addSection(d, pi, { section: wrap.section, styles: wrap.styles, animations: wrap.animations }, target.index);
          newId = payload.id;
        }
      }
    });
    if (newId) s.selectAndShowLater(newId);
  },
  /** Layers-panel drop: where = 'before' | 'after' | 'inside' relative to targetId. */
  moveRelative(dragId, targetId, where) {
    if (dragId === targetId) return;
    get().edit((d) => {
      const dragSec = ops.findSection(d, dragId);
      const tgtLoc = locate(d, targetId);
      if (!tgtLoc || tgtLoc.pi == null) return;
      if (dragSec) { // sections only reorder among sections
        const si = tgtLoc.si; if (si == null) return;
        ops.moveSection(d, dragId, where === 'after' ? si + 1 : si);
        return;
      }
      const n = ops.findAnyNode(d, dragId); if (!n) return;
      if (where === 'inside') { if (ops.isContainerId(d, targetId)) ops.moveNode(d, dragId, targetId); return; }
      if (tgtLoc.kind === 'node') {
        const t = ops.findAnyNode(d, targetId);
        const parentId = t.parent ? t.parent.id : t.section.id;
        ops.moveNode(d, dragId, parentId, where === 'after' ? t.index + 1 : t.index);
      } else if (tgtLoc.kind === 'section') {
        const ids = collectIds(d); const wrap = makeSection('custom', ids);
        const [node] = n.list.splice(n.index, 1); wrap.section.children = [node];
        ops.addSection(d, tgtLoc.pi, { section: wrap.section, styles: wrap.styles, animations: wrap.animations }, where === 'after' ? tgtLoc.si + 1 : tgtLoc.si);
      }
    });
  },
  duplicateNode(id) { let n; get().edit((d) => { n = ops.duplicateNode(d, id); }); if (n) get().selectAndShowLater(n); },
  removeNode(id) { get().edit((d) => { ops.removeNode(d, id); }); set({ selected: null }); },
  toggleNodeHidden(id) { get().edit((d) => { const n = ops.findAnyNode(d, id); if (n) n.node.hidden = !n.node.hidden; }); },
  renameNode(id, name) { get().edit((d) => { const n = ops.findAnyNode(d, id); if (n) { if (name) n.node.name = name; else delete n.node.name; } else { const s = ops.findSection(d, id); if (s) { if (name) s.section.name = name; else delete s.section.name; } } }, `rename:${id}`); },
  tabsAdd(id) { get().edit((d) => { ops.tabsAdd(d, id, makeElement('container', collectIds(d))); }); },
  tabsRemove(id, i) { get().edit((d) => { ops.tabsRemove(d, id, i); }); },
  /** Hide/show any rendered node: sections & custom nodes use their flag, everything else display:none. */
  toggleHidden(id) {
    const loc = locate(get().site, id);
    if (loc?.kind === 'section') return get().toggleSection(id);
    if (loc?.kind === 'node') return get().toggleNodeHidden(id);
    const hidden = get().site.styles[id]?.base?.display === 'none';
    get().setStyle(id, 'base', 'display', hidden ? '' : 'none');
  },

  // ---------- projects / categories / pages ----------
  addProject(catId) {
    let id;
    get().edit((d) => {
      const cat = d.categories.find((c) => c.id === catId) || d.categories[0];
      const p = makeProject(ops.projectIds(d)); cat.projects.push(p); id = p.id;
    });
    if (id) { set({ pageKey: `project:${id}`, selected: null }); }
  },
  duplicateProject(id) {
    let nid;
    get().edit((d) => {
      const f = ops.findProject(d, id); if (!f) return;
      const copy = JSON.parse(JSON.stringify(f.project));
      nid = ops.uniqueSlug(`${id}-copy`, ops.projectIds(d));
      copy.id = nid; copy.title = `${f.project.title} (copy)`; copy.hidden = true;
      d.categories[f.ci].projects.splice(f.pi + 1, 0, copy);
      for (const [k, v] of Object.entries(d.styles)) if (k.startsWith(`project.${id}.`)) d.styles[`project.${nid}${k.slice(`project.${id}`.length)}`] = JSON.parse(JSON.stringify(v));
      for (const [k, v] of Object.entries(d.animations)) if (k.startsWith(`project.${id}.`)) d.animations[`project.${nid}${k.slice(`project.${id}`.length)}`] = JSON.parse(JSON.stringify(v));
    });
    if (nid) set({ pageKey: `project:${nid}`, selected: null });
  },
  deleteProject(id) {
    get().edit((d) => {
      const f = ops.findProject(d, id); if (!f) return;
      d.categories[f.ci].projects.splice(f.pi, 1);
      ops.pruneKeys(d, new Set([`project.${id}`]));
      for (const { p } of ops.stdPages(d)) for (const s of p.sections) if (s.type === 'projectGrid') s.props.featured = s.props.featured.filter((x) => x !== id);
    });
    get().fixPage();
  },
  moveProject(id, catId, index) {
    get().edit((d) => {
      const f = ops.findProject(d, id); const dst = d.categories.find((c) => c.id === catId); if (!f || !dst) return;
      const [p] = d.categories[f.ci].projects.splice(f.pi, 1);
      let i = index ?? dst.projects.length;
      if (d.categories[f.ci] === dst && f.pi < i) i--;
      dst.projects.splice(Math.max(0, Math.min(i, dst.projects.length)), 0, p);
    });
  },
  setProjectId(oldId, raw) {
    const s = get();
    const nid = ops.slugify(raw);
    if (!nid || nid === oldId) return false;
    if (ops.projectIds(s.site).includes(nid)) { s.toast(`There is already a project called "${nid}".`, 'error'); return false; }
    s.edit((d) => { const f = ops.findProject(d, oldId); if (!f) return; f.project.id = nid; ops.renameProjectKeys(d, oldId, nid); });
    set({ pageKey: `project:${nid}` });
    return true;
  },
  addBlock(pid, type) { let id; get().edit((d) => { const f = ops.findProject(d, pid); if (!f) return; const b = makeBlock(type, new Set(f.project.blocks.map((x) => x.id))); f.project.blocks.push(b); id = b.id; }); return id; },
  addCategory() { get().edit((d) => { const id = ops.uniqueSlug('new-category', d.categories.map((c) => c.id)); d.categories.push({ id, label: 'New Category', projects: [] }); }); },
  deleteCategory(id) {
    const s = get();
    if (s.site.categories.length <= 1) { s.toast('Keep at least one category.', 'error'); return; }
    s.edit((d) => {
      const i = d.categories.findIndex((c) => c.id === id); if (i < 0) return;
      const [cat] = d.categories.splice(i, 1);
      d.categories[0].projects.push(...cat.projects);
    });
    s.toast('Projects from that category were moved to the first one.');
  },
  moveCategory(id, to) { get().edit((d) => { const i = d.categories.findIndex((c) => c.id === id); if (i < 0 || to < 0 || to >= d.categories.length) return; const [c] = d.categories.splice(i, 1); d.categories.splice(to, 0, c); }); },
  addPage(title = 'New page') {
    let id;
    get().edit((d) => {
      id = ops.uniqueSlug(title, [...d.pages.map((p) => p.id), 'assets', 'vendor', 'projects', '404']);
      d.pages.push({ id, kind: 'page', title, slug: id, sections: [] });
      d.nav.push({ label: title, target: { page: id } });
    });
    if (id) set({ pageKey: `page:${id}`, selected: null });
  },
  deletePage(id) {
    const s = get();
    const pg = s.site.pages.find((p) => p.id === id);
    if (!pg || pg.slug === '') { s.toast('The home page cannot be deleted.', 'error'); return; }
    s.edit((d) => {
      const i = d.pages.findIndex((p) => p.id === id); if (i < 0) return;
      const [page] = d.pages.splice(i, 1);
      const ids = new Set(); for (const sec of page.sections || []) { ids.add(sec.id); walk(sec.children || [], (n) => ids.add(n.id)); }
      ops.pruneKeys(d, ids);
      d.nav = d.nav.filter((n) => !('page' in n.target) || n.target.page !== id);
    });
    get().fixPage();
  },
  setPageSlug(id, raw) {
    const s = get();
    const slug = ops.slugify(raw);
    if (['assets', 'vendor', 'projects', '404'].includes(slug) || s.site.pages.some((p) => p.id !== id && p.slug === slug)) { s.toast('That address is already used or reserved.', 'error'); return; }
    s.setPath(`pages.${s.site.pages.findIndex((p) => p.id === id)}.slug`, slug, false);
  },

  // ---------- theme ----------
  applyTheme(t) { get().edit((d) => { d.theme.colors = { ...t.colors }; d.theme.fonts = { ...t.fonts }; }); },
  saveThemeAs(name) {
    name = String(name || '').trim().slice(0, 40); if (!name) return;
    get().edit((d) => { const t = { name, colors: { ...d.theme.colors }, fonts: { ...d.theme.fonts } }; const i = d.themes.findIndex((x) => x.name === name); if (i > -1) d.themes[i] = t; else d.themes.push(t); });
    get().toast(`Saved theme "${name}"`);
  },
  deleteTheme(name) { get().edit((d) => { d.themes = d.themes.filter((t) => t.name !== name); }); },
  addCustomFont(family, src) { get().edit((d) => { d.theme.customFonts = d.theme.customFonts.filter((f) => f.family !== family); d.theme.customFonts.push({ family, src, weight: '400' }); }); },

  // ---------- media ----------
  setMedia(path, patch) { get().edit((d) => { d.media[path] = { ...(d.media[path] || {}), ...patch }; for (const k of Object.keys(d.media[path])) if (!d.media[path][k]) delete d.media[path][k]; if (!Object.keys(d.media[path]).length) delete d.media[path]; }, `media:${path}`); },
  async refreshAssets() { try { set({ assets: await api.listAssets() }); } catch (e) { console.warn(e); } },
  async uploadFiles(files, folder = 'auto') {
    const out = [];
    for (const f of files) {
      try { const a = await api.uploadAsset(f, folder); out.push(a); } catch (e) { get().toast(`${f.name}: ${e.message}`, 'error'); }
    }
    if (out.length) { await get().refreshAssets(); get().toast(`Uploaded ${out.length} file${out.length > 1 ? 's' : ''}`); }
    return out;
  },
  async deleteAsset(path) {
    try { await api.deleteAsset(path); await get().refreshAssets(); get().toast('Deleted'); } catch (e) { get().toast(e.message, 'error'); }
  },
}));

export const SECTION_TEMPLATES = SECTIONS;
export { THEMES };
if (typeof window !== 'undefined') window.__pse = { store: useStore };
