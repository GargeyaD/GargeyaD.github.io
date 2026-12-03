// Map a rendered node id back to the piece of the model it belongs to.
import { findNode } from '../../../shared/nodes.js';

export function locate(site, id) {
  if (!id || !site) return null;
  if (id.startsWith('site.')) return { kind: 'chrome', id };
  if (id.startsWith('project.')) {
    const rest = id.slice('project.'.length);
    const pid = rest.split('.')[0];
    for (let ci = 0; ci < site.categories.length; ci++) {
      const pi = site.categories[ci].projects.findIndex((p) => p.id === pid);
      if (pi > -1) {
        const project = site.categories[ci].projects[pi];
        const part = rest.slice(pid.length + 1);
        const blockId = part.split('.')[0];
        const bi = part ? project.blocks.findIndex((b) => b.id === blockId) : -1;
        return { kind: part ? (bi > -1 ? 'block' : 'projectPart') : 'project', pid, ci, pi, project, part, bi, path: `categories.${ci}.projects.${pi}` };
      }
    }
    return null;
  }
  if (id.startsWith('pg-')) {
    const pageId = id.slice(3).split('.')[0];
    const pi = site.pages.findIndex((p) => p.id === pageId);
    return pi > -1 ? { kind: 'pageSub', pageId, pi, page: site.pages[pi] } : null;
  }
  const base = id.split('.')[0];
  const part = id.length > base.length ? id.slice(base.length + 1) : '';
  for (let pi = 0; pi < site.pages.length; pi++) {
    const page = site.pages[pi];
    if (page.kind !== 'page') continue;
    for (let si = 0; si < page.sections.length; si++) {
      const s = page.sections[si];
      const spath = `pages.${pi}.sections.${si}`;
      if (s.id === base) return { kind: part ? 'sectionPart' : 'section', pi, si, section: s, path: spath, part };
      if (s.type === 'custom') {
        const found = findPath(s.children || [], base, `${spath}.children`);
        if (found) return { kind: part ? 'nodePart' : 'node', pi, si, section: s, node: found.node, path: found.path, listPath: found.listPath, index: found.index, sectionPath: spath, part };
      }
    }
  }
  return null;
}

function findPath(list, id, listPath) {
  for (let i = 0; i < list.length; i++) {
    const n = list[i];
    if (n.id === id) return { node: n, path: `${listPath}.${i}`, listPath, index: i };
    if (n.children) { const r = findPath(n.children, id, `${listPath}.${i}.children`); if (r) return r; }
  }
  return null;
}

/** Page key shown for a model location (so selecting from the Pages panel opens the right page). */
export function pageKeyFor(site, loc) {
  if (!loc) return null;
  if (loc.kind.startsWith('project')) return `project:${loc.pid}`;
  if (loc.pi != null) return `page:${site.pages[loc.pi].id}`;
  return null;
}
