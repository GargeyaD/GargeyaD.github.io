// Tiny dotted-path helpers used by the editor ("pages.0.sections.1.props.tagline").
export const getIn = (o, p) => (p === '' ? o : p.split('.').reduce((a, k) => (a == null ? undefined : a[k]), o));

/** Mutates `o` (call inside an immer producer). Creates missing objects along the way. */
export function setIn(o, p, v) {
  const keys = p.split('.');
  let cur = o;
  for (let i = 0; i < keys.length - 1; i++) {
    if (cur[keys[i]] == null) cur[keys[i]] = /^\d+$/.test(keys[i + 1]) ? [] : {};
    cur = cur[keys[i]];
  }
  cur[keys[keys.length - 1]] = v;
}

export function delIn(o, p) {
  const keys = p.split('.');
  const parent = getIn(o, keys.slice(0, -1).join('.'));
  if (parent == null) return;
  const k = keys[keys.length - 1];
  if (Array.isArray(parent)) parent.splice(Number(k), 1);
  else delete parent[k];
}
