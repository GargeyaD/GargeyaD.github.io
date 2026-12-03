// Tree helpers for "custom" sections: a section has `children: Node[]`, each node may have `children` too.
export const uid = (prefix = 'n', taken = new Set()) => {
  let id;
  do id = `${prefix}_${Math.random().toString(36).slice(2, 8)}`;
  while (taken.has(id));
  return id;
};

export function walk(nodes, fn, parent = null) {
  for (const n of nodes || []) {
    fn(n, parent);
    if (n.children) walk(n.children, fn, n);
  }
}

/** @returns {{node, list, index, parent}|null} list = the array containing the node */
export function findNode(nodes, id, parent = null) {
  for (let i = 0; i < (nodes || []).length; i++) {
    const n = nodes[i];
    if (n.id === id) return { node: n, list: nodes, index: i, parent };
    if (n.children) {
      const r = findNode(n.children, id, n);
      if (r) return r;
    }
  }
  return null;
}

export const containsId = (node, id) => {
  let hit = false;
  walk([node], (n) => { if (n.id === id) hit = true; });
  return hit;
};

/** Deep-clone a node giving every node in the subtree a fresh id. Fills `idMap` with old -> new. */
export function cloneWithNewIds(node, idMap, taken) {
  const copy = JSON.parse(JSON.stringify(node));
  walk([copy], (n) => {
    const old = n.id;
    n.id = uid('n', taken);
    taken.add(n.id);
    idMap.set(old, n.id);
  });
  return copy;
}

export function collectIds(site) {
  const ids = new Set();
  for (const p of site.pages) for (const s of p.sections || []) { ids.add(s.id); walk(s.children || [], (n) => ids.add(n.id)); }
  return ids;
}
