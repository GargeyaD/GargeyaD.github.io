import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = 4311;
const base = `http://localhost:${PORT}`;
let proc, root, remote;
const H = { 'x-pse': '1', 'content-type': 'application/json' };
const api = (p, o = {}) => fetch(base + p, { ...o, headers: { ...H, ...(o.headers || {}) } });
const sh = (args, cwd) => execFileSync('git', args, { cwd, encoding: 'utf8' });

before(async () => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'pse-test-'));
  fs.cpSync('content', path.join(root, 'content'), { recursive: true });
  remote = path.join(os.tmpdir(), `pse-remote-${Date.now()}.git`);
  sh(['init', '--bare', '-q', remote], os.tmpdir());
  proc = spawn('node', ['server/index.js', '--root', root, '--port', String(PORT)], { stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { if ((await fetch(base + '/api/ping')).ok) return; } catch {} await new Promise((r) => setTimeout(r, 100)); }
  throw new Error('server did not start');
});
after(() => { proc?.kill(); fs.rmSync(root, { recursive: true, force: true }); fs.rmSync(remote, { recursive: true, force: true }); });

test('security: bad host, missing header and cross-origin writes are refused', async () => {
  const r1 = await fetch(base + '/api/ping', { headers: { host: 'evil.example' } }).catch(() => null);
  // fetch cannot override Host; use raw http instead
  const http = await import('node:http');
  const code = await new Promise((res) => http.get({ port: PORT, path: '/api/ping', headers: { host: 'evil.example' } }, (r) => res(r.statusCode)));
  assert.equal(code, 403);
  assert.equal((await fetch(base + '/api/site', { method: 'PUT', body: '{}' })).status, 403);
  assert.equal((await fetch(base + '/api/site', { method: 'PUT', body: '{}', headers: { 'x-pse': '1', origin: 'http://evil.example' } })).status, 403);
});

test('load / save / validation / backups', async () => {
  const { site } = await (await api('/api/site')).json();
  assert.equal(site.version, 2);
  const bad = structuredClone(site); bad.theme.colors.accent = 'red';
  assert.equal((await api('/api/site', { method: 'PUT', body: JSON.stringify(bad) })).status, 422);
  const ok = structuredClone(site); ok.meta.title = 'Saved via API';
  assert.equal((await api('/api/site', { method: 'PUT', body: JSON.stringify(ok) })).status, 200);
  assert.equal(JSON.parse(fs.readFileSync(path.join(root, 'content/site.json'), 'utf8')).meta.title, 'Saved via API');
  const ok2 = structuredClone(ok); ok2.meta.title = 'Second save';
  await api('/api/site', { method: 'PUT', body: JSON.stringify(ok2) });
  const { backups } = await (await api('/api/backups')).json();
  assert.ok(backups.length >= 1);
  const b = await (await api('/api/backups/' + backups[0].name)).json();
  assert.equal(b.site.version, 2);
  assert.equal((await api('/api/backups/..%2f..%2fetc%2fpasswd')).status, 400);
});

test('assets: upload, auto-folder, rejects, traversal, delete', async () => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  const up = await api('/api/assets?name=My%20Pic.png', { method: 'POST', body: png, headers: { 'content-type': 'application/octet-stream' } });
  const j = await up.json();
  assert.equal(j.asset.path, 'images/My-Pic.png');
  const again = await (await api('/api/assets?name=My%20Pic.png', { method: 'POST', body: png })).json();
  assert.equal(again.asset.path, 'images/My-Pic-1.png');
  assert.equal((await api('/api/assets?name=evil.exe', { method: 'POST', body: 'x' })).status, 415);
  assert.equal((await api('/api/assets?name=a.svg', { method: 'POST', body: '<svg><script>alert(1)</script></svg>' })).status, 422);
  assert.equal((await api('/api/assets?name=a.json', { method: 'POST', body: '{"not":"lottie"}' })).status, 422);
  const lottie = fs.readFileSync('content/assets/lottie/pulse.json');
  assert.equal((await api('/api/assets?name=ok.json', { method: 'POST', body: lottie })).status, 200);
  assert.equal((await api('/api/assets?name=a.png&folder=..', { method: 'POST', body: png })).status, 400);
  assert.equal((await api('/api/assets?path=../site.json', { method: 'DELETE' })).status, 400);
  const list = await (await api('/api/assets')).json();
  assert.ok(list.assets.some((a) => a.path === 'images/My-Pic.png'));
  assert.equal((await api('/api/assets?path=images/My-Pic-1.png', { method: 'DELETE' })).status, 200);
  // served for the canvas, with range support
  const r = await fetch(base + '/preview/assets/images/My-Pic.png', { headers: { range: 'bytes=0-3' } });
  assert.equal(r.status, 206);
  assert.equal((await fetch(base + '/preview/assets/..%2f..%2fsite.json')).status, 403);
});

test('build produces a site and reports missing assets', async () => {
  const r = await (await api('/api/build', { method: 'POST' })).json();
  assert.equal(r.ok, true);
  assert.ok(fs.existsSync(path.join(root, 'dist/index.html')));
  assert.equal((await fetch(base + '/built/projects/katana-combat/')).status, 200);
  assert.ok(r.warnings.some((w) => /not found/.test(w)));
});

test('publish: explains what is missing, then deploys to a bare remote', async () => {
  let r = await api('/api/publish', { method: 'POST', body: '{}' });
  let j = await r.json();
  assert.equal(r.status, 422);
  assert.equal(j.needs, 'repo');
  sh(['init', '-q', '-b', 'main'], root);
  j = await (await api('/api/publish', { method: 'POST', body: '{}' })).json();
  assert.equal(j.needs, 'remote');
  sh(['remote', 'add', 'origin', remote], root);
  const st = await (await api('/api/publish/status')).json();
  assert.equal(st.hasRemote, true);
  r = await api('/api/publish', { method: 'POST', body: JSON.stringify({ message: 'test publish' }) });
  j = await r.json();
  assert.equal(j.ok, true, JSON.stringify(j));
  const tree = sh(['ls-tree', '-r', '--name-only', 'gh-pages'], remote);
  assert.match(tree, /^index\.html$/m);
  assert.match(tree, /^projects\/katana-combat\/index\.html$/m);
  assert.match(tree, /^site\.css$/m);
  assert.match(tree, /^\.nojekyll$/m);
  assert.doesNotMatch(tree, /site\.json/); // source is not part of the deployed branch
  const main = sh(['log', '--format=%s', 'main'], remote);
  assert.match(main, /test publish/); // source commit pushed too
  assert.match(sh(['ls-tree', '-r', '--name-only', 'main'], remote), /content\/site\.json/);
});
