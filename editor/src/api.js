// Two back-ends behind one interface: the real local server, or an in-memory demo (hosted preview, no server).
import demoSite from '@content/site.json';

export const isDemo = typeof __DEMO__ !== 'undefined' && __DEMO__;

async function call(path, opts = {}) {
  const res = await fetch(path, { ...opts, headers: { 'x-pse': '1', ...(opts.headers || {}) } });
  let data = null;
  try { data = await res.json(); } catch { /* non-JSON */ }
  if (!res.ok) throw Object.assign(new Error(data?.error || `${res.status} ${res.statusText}`), { data, status: res.status });
  return data;
}
const json = (method, body) => ({ method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}) });

const server = {
  mode: 'server',
  assetUrl: (p) => `/preview/assets/${p.split('/').map(encodeURIComponent).join('/')}`,
  loadSite: async () => (await call('/api/site')).site,
  saveSite: (site) => call('/api/site', json('PUT', site)),
  listBackups: async () => (await call('/api/backups')).backups,
  loadBackup: async (name) => (await call('/api/backups/' + encodeURIComponent(name))).site,
  listAssets: async () => (await call('/api/assets')).assets,
  uploadAsset: async (file, folder = 'auto') => (await call(`/api/assets?name=${encodeURIComponent(file.name)}&folder=${folder}`, { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: file })).asset,
  deleteAsset: (p) => call(`/api/assets?path=${encodeURIComponent(p)}`, { method: 'DELETE' }),
  build: () => call('/api/build', json('POST')),
  publishStatus: () => call('/api/publish/status'),
  publish: (o) => call('/api/publish', json('POST', o)),
};

// ----- demo (no server): everything lives in memory + localStorage -----
const LS = 'pse-demo-site';
const mem = { assets: new Map(), backups: [] };
const FOLDERS = { png: 'images', jpg: 'images', jpeg: 'images', webp: 'images', avif: 'images', gif: 'gifs', mp4: 'videos', webm: 'videos', svg: 'icons', json: 'lottie', woff2: 'fonts', woff: 'fonts', ttf: 'fonts', otf: 'fonts' };
const demo = {
  mode: 'demo',
  assetUrl: (p) => mem.assets.get(p)?.url || '',
  loadSite: async () => { try { const s = localStorage.getItem(LS); if (s) return JSON.parse(s); } catch {} return JSON.parse(JSON.stringify(demoSite)); },
  saveSite: async (site) => { mem.backups.unshift({ name: `site-${Date.now()}.json`, mtime: Date.now(), size: 0, site }); mem.backups = mem.backups.slice(0, 20); try { localStorage.setItem(LS, JSON.stringify(site)); } catch {} return { ok: true }; },
  listBackups: async () => mem.backups.map(({ name, mtime, size }) => ({ name, mtime, size })),
  loadBackup: async (name) => mem.backups.find((b) => b.name === name)?.site,
  listAssets: async () => [...mem.assets.values()].map((a) => a.meta),
  uploadAsset: async (file, folder = 'auto') => {
    const ext = file.name.split('.').pop().toLowerCase();
    if (!FOLDERS[ext]) throw new Error(`File type ".${ext}" is not supported`);
    const f = folder === 'auto' ? FOLDERS[ext] : folder;
    const url = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
    const name = file.name.replace(/[^A-Za-z0-9._-]+/g, '-');
    const meta = { path: `${f}/${name}`, name, folder: f, size: file.size, mtime: Date.now(), ext };
    mem.assets.set(meta.path, { meta, url });
    return meta;
  },
  deleteAsset: async (p) => { mem.assets.delete(p); },
  build: async () => { throw new Error('Building and publishing need the local app (npm start). This hosted demo only previews.'); },
  publishStatus: async () => ({ git: false, demo: true }),
  publish: async () => { throw new Error('Publishing needs the local app (npm start).'); },
};

export const api = isDemo ? demo : server;
