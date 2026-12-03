// Local editor server. Binds to 127.0.0.1 only. Run: npm start  (or node server/index.js --port 4000 --root <dir>)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PROJECT_ROOT, buildSite } from '../src/build.js';
import { migrate } from '../shared/migrate.js';
import { validateSite } from '../shared/schema.js';
import { publish, gitStatus } from './publish.js';

const arg = (name, d) => { const i = process.argv.indexOf(`--${name}`); return i > -1 ? process.argv[i + 1] : d; };
const ROOT = path.resolve(arg('root', process.env.PSE_ROOT || PROJECT_ROOT));
const PORT = Number(arg('port', process.env.PSE_PORT || 4000));
const EDITOR_DIST = path.join(PROJECT_ROOT, 'editor/dist');
const CONTENT = path.join(ROOT, 'content');
const SITE_FILE = path.join(CONTENT, 'site.json');
const ASSETS = path.join(CONTENT, 'assets');
const BACKUPS = path.join(CONTENT, '.backups');
const VENDOR = path.join(PROJECT_ROOT, 'runtime/vendor');
const MAX_UPLOAD = 100 * 1024 * 1024; // GitHub rejects files over 100 MB anyway

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.avif': 'image/avif', '.svg': 'image/svg+xml', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf', '.ico': 'image/x-icon', '.txt': 'text/plain', '.xml': 'application/xml' };
const FOLDERS = { png: 'images', jpg: 'images', jpeg: 'images', webp: 'images', avif: 'images', gif: 'gifs', mp4: 'videos', webm: 'videos', mov: 'videos', json: 'lottie', svg: 'icons', woff2: 'fonts', woff: 'fonts', ttf: 'fonts', otf: 'fonts' };
const ALLOWED_FOLDERS = ['images', 'gifs', 'videos', 'icons', 'lottie', 'backgrounds', 'fonts'];

// ---------- helpers ----------
const sendJson = (res, status, obj) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };
const fail = (res, status, error) => sendJson(res, status, { error });

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(Object.assign(new Error(`Body too large (limit ${Math.round(limit / 1048576)} MB)`), { status: 413 })); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
const inside = (base, target) => { const r = path.relative(base, target); return r === '' || (!r.startsWith('..') && !path.isAbsolute(r)); };
const safeName = (n) => String(n).normalize('NFKD').replace(/[^A-Za-z0-9._ -]/g, '-').replace(/\s+/g, '-').replace(/-+/g, '-').replace(/^[.-]+/, '').slice(-120) || 'file';

function serveFile(req, res, file) {
  let stat;
  try { stat = fs.statSync(file); } catch { return fail(res, 404, 'Not found'); }
  if (stat.isDirectory()) { file = path.join(file, 'index.html'); try { stat = fs.statSync(file); } catch { return fail(res, 404, 'Not found'); } }
  const type = TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream';
  const range = req.headers.range && /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
  if (range) { // video scrubbing needs Range support
    const start = range[1] ? Number(range[1]) : 0;
    const end = range[2] ? Math.min(Number(range[2]), stat.size - 1) : stat.size - 1;
    if (start > end || start >= stat.size) { res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` }); return res.end(); }
    res.writeHead(206, { 'Content-Type': type, 'Content-Range': `bytes ${start}-${end}/${stat.size}`, 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1, 'Cache-Control': 'no-cache' });
    return fs.createReadStream(file, { start, end }).pipe(res);
  }
  res.writeHead(200, { 'Content-Type': type, 'Content-Length': stat.size, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(file).pipe(res);
}

function listAssets() {
  const out = [];
  const walk = (dir, rel) => {
    if (!fs.existsSync(dir)) return;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name.startsWith('.')) continue;
      const abs = path.join(dir, e.name), r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(abs, r);
      else if (/\.(png|jpe?g|gif|webp|avif|svg|mp4|webm|mov|json|woff2?|ttf|otf)$/i.test(e.name)) {
        const st = fs.statSync(abs);
        out.push({ path: r, name: e.name, folder: r.split('/')[0], size: st.size, mtime: st.mtimeMs, ext: path.extname(e.name).slice(1).toLowerCase() });
      }
    }
  };
  walk(ASSETS, '');
  return out.sort((a, b) => b.mtime - a.mtime);
}

function writeBackup() {
  if (!fs.existsSync(SITE_FILE)) return;
  fs.mkdirSync(BACKUPS, { recursive: true });
  const files = fs.readdirSync(BACKUPS).filter((f) => f.endsWith('.json')).sort();
  const latest = files[files.length - 1];
  const cur = fs.readFileSync(SITE_FILE);
  if (latest) {
    const st = fs.statSync(path.join(BACKUPS, latest));
    if (Date.now() - st.mtimeMs < 20000 || fs.readFileSync(path.join(BACKUPS, latest)).equals(cur)) return; // throttle + de-dupe
  }
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..+/, '').replace('T', '-');
  fs.writeFileSync(path.join(BACKUPS, `site-${stamp}.json`), cur);
  for (const old of files.slice(0, Math.max(0, files.length + 1 - 40))) fs.rmSync(path.join(BACKUPS, old), { force: true });
}

// ---------- API ----------
async function api(req, res, url) {
  const p = url.pathname, m = req.method;

  if (p === '/api/ping') return sendJson(res, 200, { ok: true, root: ROOT });

  if (p === '/api/site' && m === 'GET') {
    if (!fs.existsSync(SITE_FILE)) return fail(res, 404, `No content/site.json found in ${ROOT}`);
    let raw;
    try { raw = JSON.parse(fs.readFileSync(SITE_FILE, 'utf8')); } catch (e) { return fail(res, 422, `content/site.json is not valid JSON: ${e.message}`); }
    try { return sendJson(res, 200, { site: validateSite(migrate(raw)) }); } catch (e) { return fail(res, 422, e.message); }
  }
  if (p === '/api/site' && m === 'PUT') {
    let site;
    try { site = validateSite(migrate(JSON.parse((await readBody(req, 20 * 1048576)).toString('utf8')))); } catch (e) { return fail(res, e.status || 422, e.message); }
    writeBackup();
    fs.mkdirSync(CONTENT, { recursive: true });
    const tmp = `${SITE_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(site, null, 2) + '\n');
    fs.renameSync(tmp, SITE_FILE);
    return sendJson(res, 200, { ok: true, savedAt: Date.now() });
  }

  if (p === '/api/backups' && m === 'GET') {
    const list = fs.existsSync(BACKUPS) ? fs.readdirSync(BACKUPS).filter((f) => /^site-[\d-]+\.json$/.test(f)).sort().reverse().map((f) => { const st = fs.statSync(path.join(BACKUPS, f)); return { name: f, size: st.size, mtime: st.mtimeMs }; }) : [];
    return sendJson(res, 200, { backups: list });
  }
  if (p.startsWith('/api/backups/') && m === 'GET') {
    const name = decodeURIComponent(p.slice('/api/backups/'.length));
    if (!/^site-[\d-]+\.json$/.test(name)) return fail(res, 400, 'Bad backup name');
    const f = path.join(BACKUPS, name);
    if (!fs.existsSync(f)) return fail(res, 404, 'No such backup');
    try { return sendJson(res, 200, { site: validateSite(migrate(JSON.parse(fs.readFileSync(f, 'utf8')))) }); } catch (e) { return fail(res, 422, e.message); }
  }

  if (p === '/api/assets' && m === 'GET') return sendJson(res, 200, { assets: listAssets() });
  if (p === '/api/assets' && m === 'POST') {
    const name = safeName(url.searchParams.get('name') || 'upload');
    const ext = path.extname(name).slice(1).toLowerCase();
    if (!FOLDERS[ext]) return fail(res, 415, `File type ".${ext}" is not supported (images, gifs, videos, svg, lottie .json, fonts).`);
    let folder = url.searchParams.get('folder') || 'auto';
    if (folder === 'auto') folder = FOLDERS[ext];
    if (!ALLOWED_FOLDERS.includes(folder)) return fail(res, 400, 'Unknown asset folder');
    let body;
    try { body = await readBody(req, MAX_UPLOAD); } catch (e) { return fail(res, e.status || 400, e.message); }
    if (!body.length) return fail(res, 400, 'Empty file');
    if (ext === 'json') {
      try { const j = JSON.parse(body.toString('utf8')); if (!Array.isArray(j.layers) || typeof j.w !== 'number') throw new Error(); } catch { return fail(res, 422, 'That JSON file is not a Lottie animation (needs layers, width and height).'); }
    }
    if (ext === 'svg' && /<script|javascript:|\son\w+\s*=/i.test(body.toString('utf8'))) return fail(res, 422, 'SVG files containing scripts or event handlers are rejected for safety.');
    const dir = path.join(ASSETS, folder);
    fs.mkdirSync(dir, { recursive: true });
    const stem = name.slice(0, -(ext.length + 1));
    let final = name, i = 1;
    while (fs.existsSync(path.join(dir, final))) final = `${stem}-${i++}.${ext}`;
    fs.writeFileSync(path.join(dir, final), body);
    return sendJson(res, 200, { ok: true, asset: { path: `${folder}/${final}`, name: final, folder, size: body.length, ext } });
  }
  if (p === '/api/assets' && m === 'DELETE') {
    const rel = url.searchParams.get('path') || '';
    const abs = path.resolve(ASSETS, rel);
    if (!rel || !inside(ASSETS, abs) || abs === ASSETS) return fail(res, 400, 'Bad path');
    if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) return fail(res, 404, 'No such file');
    fs.rmSync(abs);
    return sendJson(res, 200, { ok: true });
  }

  if (p === '/api/build' && m === 'POST') {
    try { const r = buildSite({ root: ROOT }); return sendJson(res, 200, { ok: true, pages: r.pages, warnings: r.warnings, url: '/built/' }); } catch (e) { return fail(res, 422, e.message); }
  }
  if (p === '/api/publish/status' && m === 'GET') {
    let site = null; try { site = validateSite(migrate(JSON.parse(fs.readFileSync(SITE_FILE, 'utf8')))); } catch {}
    return sendJson(res, 200, await gitStatus(ROOT, site));
  }
  if (p === '/api/publish' && m === 'POST') {
    let opts = {};
    try { const b = await readBody(req, 100000); if (b.length) opts = JSON.parse(b.toString('utf8')); } catch { return fail(res, 400, 'Bad request body'); }
    const r = await publish(ROOT, { message: typeof opts.message === 'string' ? opts.message.slice(0, 200) : undefined, commitSource: typeof opts.commitSource === 'boolean' ? opts.commitSource : undefined });
    return sendJson(res, r.ok ? 200 : 422, r);
  }
  return fail(res, 404, 'Unknown API route');
}

// ---------- server ----------
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    // DNS-rebinding / cross-site protection: only talk to our own origin.
    const host = String(req.headers.host || '').toLowerCase();
    if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) return fail(res, 403, 'Forbidden host');
    if (!['GET', 'HEAD'].includes(req.method)) {
      const origin = req.headers.origin;
      if (req.headers['x-pse'] !== '1' || (origin && origin !== `http://${host}`)) return fail(res, 403, 'Cross-site request blocked');
    }
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);

    let m;
    if ((m = url.pathname.match(/^\/preview\/assets\/(.+)$/))) { const f = path.resolve(ASSETS, decodeURIComponent(m[1])); return inside(ASSETS, f) ? serveFile(req, res, f) : fail(res, 403, 'Forbidden'); }
    if ((m = url.pathname.match(/^\/preview\/vendor\/([\w.-]+)$/))) return serveFile(req, res, path.join(VENDOR, m[1]));
    if (url.pathname.startsWith('/built/') || url.pathname === '/built') {
      const dist = path.join(ROOT, 'dist');
      const f = path.resolve(dist, decodeURIComponent(url.pathname.replace(/^\/built\/?/, '')));
      return inside(dist, f) ? serveFile(req, res, f) : fail(res, 403, 'Forbidden');
    }
    if (!fs.existsSync(EDITOR_DIST)) {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      return res.end('<body style="font:16px system-ui;padding:40px;background:#111;color:#eee"><h2>Editor not built yet</h2><p>Run <code>npm run editor:build</code>, then reload.</p>');
    }
    const f = path.resolve(EDITOR_DIST, '.' + decodeURIComponent(url.pathname));
    if (inside(EDITOR_DIST, f) && fs.existsSync(f) && fs.statSync(f).isFile()) return serveFile(req, res, f);
    return serveFile(req, res, path.join(EDITOR_DIST, 'index.html'));
  } catch (e) {
    console.error(e);
    if (!res.headersSent) fail(res, 500, 'Server error: ' + e.message); else res.end();
  }
});

export function start() {
  return new Promise((resolve) => server.listen(PORT, '127.0.0.1', () => {
    console.log(`\n  Portfolio Studio is running\n  Editor:  http://localhost:${PORT}\n  Project: ${ROOT}\n`);
    resolve(server);
  }));
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) start();
