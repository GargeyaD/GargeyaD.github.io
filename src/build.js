// node src/build.js  ->  dist/   (the only folder that gets published)
// Also importable: buildSite() is what the editor server calls for "Build" and "Publish".
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { migrate } from '../shared/migrate.js';
import { validateSite } from '../shared/schema.js';
import { renderSite, render404, renderSitemap, siteCss } from '../shared/render.js';
import { walk } from '../shared/nodes.js';

export const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function loadSite(root = PROJECT_ROOT) {
  const raw = JSON.parse(fs.readFileSync(path.join(root, 'content/site.json'), 'utf8'));
  return validateSite(migrate(raw)); // throws a readable error if site.json is broken
}

function usesLottie(site) {
  let hit = false;
  for (const p of site.pages) if (p.kind === 'page') for (const s of p.sections) walk(s.children || [], (n) => { if (n.type === 'lottie') hit = true; });
  return hit;
}
const usesScrub = (site) => Object.values(site.animations).some((a) => a?.preset === 'scrub');

/**
 * @param {{root?:string, outDir?:string, site?:object, year?:number}} opts
 * @returns {{pages:number, files:string[], warnings:string[], outDir:string}}
 */
export function buildSite({ root = PROJECT_ROOT, outDir, site, year } = {}) {
  site = site || loadSite(root);
  const dist = outDir || path.join(root, 'dist');
  const warnings = [];

  fs.rmSync(dist, { recursive: true, force: true });
  fs.mkdirSync(dist, { recursive: true });
  const write = (rel, data) => {
    const out = path.join(dist, rel);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, data);
  };

  const pages = renderSite(site, year ? { year } : {});
  for (const { file, html } of pages) write(file, html);

  const css = siteCss(site, fs.readFileSync(path.join(PROJECT_ROOT, 'shared/site.css'), 'utf8'));
  write('site.css', css);
  fs.copyFileSync(path.join(PROJECT_ROOT, 'runtime/runtime.js'), path.join(dist, 'runtime.js'));

  // third-party players only when actually used
  const vendor = [];
  if (usesLottie(site)) vendor.push('lottie_light.min.js');
  if (usesScrub(site)) vendor.push('gsap.min.js', 'ScrollTrigger.min.js');
  for (const f of vendor) {
    fs.mkdirSync(path.join(dist, 'vendor'), { recursive: true });
    fs.copyFileSync(path.join(PROJECT_ROOT, 'runtime/vendor', f), path.join(dist, 'vendor', f));
  }

  const assets = path.join(root, 'content/assets');
  if (fs.existsSync(assets)) fs.cpSync(assets, path.join(dist, 'assets'), { recursive: true });

  write('404.html', render404(site));
  const sm = renderSitemap(site);
  if (sm) { write('sitemap.xml', sm); write('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${site.meta.siteUrl.replace(/\/$/, '')}/sitemap.xml\n`); }
  if (site.publish.cname) write('CNAME', site.publish.cname + '\n');
  write('.nojekyll', '');

  // warn (don't fail) about referenced files that don't exist
  const missing = new Set();
  const scan = (text, baseDir) => {
    for (const m of text.matchAll(/(?:src|data-lottie)="((?:\.\.?\/)*assets\/[^"]+)"/g)) {
      if (!fs.existsSync(path.join(dist, baseDir, m[1]))) missing.add(m[1].replace(/^(\.\.?\/)+/, ''));
    }
    for (const m of text.matchAll(/url\(\s*["']?(assets\/[^"')]+)/g)) if (!fs.existsSync(path.join(dist, m[1]))) missing.add(m[1]);
  };
  for (const { html, file } of pages) scan(html, path.dirname(file));
  scan(css, '.');
  if (missing.size) warnings.push(`${missing.size} referenced asset(s) not found in content/: ${[...missing].join(', ')}`);

  return { pages: pages.length, files: pages.map((p) => p.file), warnings, outDir: dist };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const r = buildSite();
    console.log(`built ${r.pages} pages -> dist/`);
    for (const w of r.warnings) console.warn(`warning: ${w}`);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
