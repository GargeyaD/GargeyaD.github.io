import { useStore } from './store.js';
import { locate } from './lib/locate.js';

/** Keyboard shortcuts shared by the editor window and the canvas iframe. Returns true if handled. */
export function handleKey(k, typing) {
  const s = useStore.getState();
  const key = String(k.key || '').toLowerCase();
  if (k.ctrl && key === 's') { s.save().then((ok) => ok && s.toast('Saved')); return true; }
  if (k.ctrl && key === 'z') { if (typing) return false; k.shift ? s.redo() : s.undo(); return true; }
  if (k.ctrl && key === 'y') { if (typing) return false; s.redo(); return true; }
  if (typing) return false;
  const id = s.selected;
  if (key === 'escape') { if (s.modal) s.closeModal(); else s.clearSelection(); return true; }
  if (!id || s.mode !== 'edit') return false;
  const loc = locate(s.site, id);
  if (key === 'delete' || key === 'backspace') {
    if (loc?.kind === 'section') { s.removeSection(id); return true; }
    if (loc?.kind === 'node') { s.removeNode(id); return true; }
    if (loc?.kind === 'block') { s.edit((d) => { const f = locate(d, id); if (f?.kind === 'block') f.project.blocks.splice(f.bi, 1); }); s.clearSelection(); return true; }
    s.toast('Only sections, elements and project blocks can be deleted. Use the eye icon to hide other items.');
    return true;
  }
  if (k.ctrl && key === 'd') { if (loc?.kind === 'section') s.duplicateSection(id); else if (loc?.kind === 'node') s.duplicateNode(id); return true; }
  if (k.alt && (key === 'arrowup' || key === 'arrowdown')) {
    const dir = key === 'arrowup' ? -1 : 1;
    if (loc?.kind === 'section') { s.moveSectionTo(id, dir < 0 ? loc.si - 1 : loc.si + 2); return true; }
    if (loc?.kind === 'node') { s.moveRelative(id, siblingId(s.site, loc, dir), dir < 0 ? 'before' : 'after'); return true; }
  }
  return false;
}

function siblingId(site, loc, dir) {
  const list = loc.sectionPath ? null : null;
  const sec = site.pages[loc.pi].sections[loc.si];
  const find = (nodes) => { for (let i = 0; i < nodes.length; i++) { if (nodes[i].id === loc.node.id) return nodes; if (nodes[i].children) { const r = find(nodes[i].children); if (r) return r; } } return null; };
  const sibs = find(sec.children || []) || [];
  const i = sibs.findIndex((n) => n.id === loc.node.id);
  return sibs[Math.max(0, Math.min(sibs.length - 1, i + dir))]?.id ?? loc.node.id;
}
