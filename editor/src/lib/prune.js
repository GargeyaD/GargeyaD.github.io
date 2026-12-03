// Drop style/animation entries whose node no longer exists (deleted sections, renamed items…).
import { renderParts, pageKeys } from '../../../shared/render.js';

export function renderedNodeIds(site) {
  const ids = new Set();
  const keys = [...site.pages.map((p) => `page:${p.id}`), ...site.categories.flatMap((c) => c.projects.map((p) => `project:${p.id}`))];
  for (const key of keys) {
    const { body } = renderParts(site, key, { editor: true, root: './' });
    for (const m of body.matchAll(/data-node="([^"]+)"/g)) ids.add(m[1].replace(/&amp;/g, '&'));
  }
  return ids;
}

/** Returns the same object if nothing needed pruning. */
export function pruneSite(site) {
  const ids = renderedNodeIds(site);
  const staleS = Object.keys(site.styles).filter((k) => !ids.has(k));
  const staleA = Object.keys(site.animations).filter((k) => !ids.has(k));
  if (!staleS.length && !staleA.length) return site;
  const next = { ...site, styles: { ...site.styles }, animations: { ...site.animations } };
  staleS.forEach((k) => delete next.styles[k]);
  staleA.forEach((k) => delete next.animations[k]);
  return next;
}
