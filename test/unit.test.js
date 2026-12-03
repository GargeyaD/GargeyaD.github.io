import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { migrate } from '../shared/migrate.js';
import { validateSite } from '../shared/schema.js';
import { cleanValue, nodeCss } from '../shared/styles.js';
import { renderSite, renderParts, siteCss } from '../shared/render.js';
import { makeSection, makeElement, SECTIONS, ELEMENTS, makeProject, makeBlock, THEMES } from '../shared/defaults.js';
import { collectIds, findNode } from '../shared/nodes.js';
import { normalizeAnim, DEFAULT_ANIM, animAttrs } from '../shared/anim.js';

const load = () => validateSite(migrate(JSON.parse(fs.readFileSync('content/site.json', 'utf8'))));

test('site.json is valid v2', () => { assert.equal(load().version, 2); });

test('v1 sample migrates', () => {
  const v1 = JSON.parse(fs.readFileSync('reference/site.v1.json', 'utf8'));
  const v2 = validateSite(migrate(v1));
  assert.equal(v2.pages.length, 2);
  assert.deepEqual(v2.nav[1].target, { page: 'home', section: 'about' });
});

test('style values are sanitised', () => {
  assert.equal(cleanValue('color', '#fff'), '#fff');
  assert.equal(cleanValue('color', 'red;background:url(x)'), null);
  assert.equal(cleanValue('fontSize', '12px'), '12px');
  assert.equal(cleanValue('fontSize', '12px;}body{display:none'), null);
  assert.equal(cleanValue('backgroundImage', 'url("assets/images/a.jpg")'), 'url("assets/images/a.jpg")');
  assert.equal(cleanValue('backgroundImage', 'url(https://evil.test/x.png)'), null);
  assert.equal(cleanValue('boxShadow', '0 0 10px rgba(0,0,0,.5)'), '0 0 10px rgba(0,0,0,.5)');
  assert.equal(cleanValue('width', 'calc(100% - 20px)'), 'calc(100% - 20px)');
  assert.equal(cleanValue('nonsense', '1'), null);
  assert.equal(cleanValue('display', 'flex'), 'flex');
  assert.equal(cleanValue('display', 'flex;x'), null);
});

test('schema rejects unsafe or broken data', () => {
  const s = load();
  const bad = (fn, re) => { const c = JSON.parse(JSON.stringify(s)); fn(c); assert.throws(() => validateSite(c), re); };
  bad((c) => { c.styles.x = { base: { color: 'red;}body{x:y' } }; }, /unsafe or invalid/);
  bad((c) => { c.styles.x = { base: { bogus: '1' } }; }, /unknown style property/);
  bad((c) => { c.pages[0].sections[3].props.socials[0].url = 'javascript:alert(1)'; }, /unsafe URL/);
  bad((c) => { c.pages[0].sections[1].props.featured.push('nope'); }, /unknown project/);
  bad((c) => { c.nav[0].target = { page: 'ghost' }; }, /unknown page/);
  bad((c) => { c.pages.push({ id: 'dupe', kind: 'page', title: 'x', slug: 'projects', sections: [] }); }, /reserved/);
  bad((c) => { c.animations.x = { preset: 'nope' }; }, /unknown preset/);
  bad((c) => { c.theme.colors.accent = 'red'; }, /hex colour/);
});

test('every section template and element factory produces valid data', () => {
  const s = load();
  for (const def of SECTIONS) {
    const c = JSON.parse(JSON.stringify(s));
    const taken = collectIds(c);
    const { section, styles, animations } = makeSection(def.key, taken);
    c.pages[0].sections.push(section);
    Object.assign(c.styles, styles); Object.assign(c.animations, animations);
    validateSite(c);
    const html = renderSite(c).find((p) => p.key === 'page:home').html;
    assert.ok(html.includes(`id="${section.id}"`), `${def.key} renders`);
  }
  for (const def of ELEMENTS) {
    const c = JSON.parse(JSON.stringify(s));
    const { section } = makeSection('custom', collectIds(c));
    const { node, styles } = makeElement(def.type, collectIds(c));
    section.children.push(node); Object.assign(c.styles, styles);
    c.pages[0].sections.push(section);
    validateSite(c);
    renderSite(c);
  }
});

test('theme presets are valid', () => {
  for (const t of THEMES) { const c = load(); c.theme.colors = t.colors; c.theme.fonts = t.fonts; validateSite(c); }
});

test('projects and blocks', () => {
  const c = load();
  const p = makeProject(c.categories.flatMap((x) => x.projects.map((y) => y.id)));
  for (const t of ['text', 'list', 'image', 'video', 'gallery', 'code']) p.blocks.push(makeBlock(t));
  c.categories[0].projects.push(p);
  validateSite(c);
  p.hidden = false;
  const files = renderSite(c).map((x) => x.file);
  assert.ok(files.includes(`projects/${p.id}/index.html`));
});

test('output has no editor attributes and drafts are excluded', () => {
  const c = load();
  c.categories[0].projects[0].hidden = true;
  const out = renderSite(c);
  assert.ok(!out.some((p) => p.file.includes('vertical-slice')));
  for (const p of out) assert.ok(!/data-label|data-edit|data-drop|data-movable/.test(p.html), p.file);
  const ed = renderParts(c, 'page:home', { editor: true, root: './' }).body;
  assert.ok(/data-edit=/.test(ed) && /data-node=/.test(ed));
});

test('styles + animations reach the CSS / markup', () => {
  const c = load();
  c.styles['hero.title'] = { base: { color: '#ff0000', fontSize: '80px' }, mobile: { fontSize: '40px' } };
  c.animations['hero.title'] = { ...DEFAULT_ANIM, preset: 'fadeIn' };
  c.animations['hero.tagline'] = { ...DEFAULT_ANIM, preset: 'hoverLift', trigger: 'hover' };
  validateSite(c);
  const css = siteCss(c, '');
  assert.match(css, /\[data-node="hero\.title"\]\[data-node="hero\.title"\]\{color:#ff0000;font-size:80px\}/);
  assert.match(css, /@media \(max-width:720px\)\{[^}]*font-size:40px/);
  assert.match(css, /:hover\{transform:translateY\(-6px\)/);
  const html = renderSite(c)[0].html;
  assert.match(html, /<h1 data-node="hero\.title" data-anim='[^']+' data-anim-init="self">/);
});

test('animation normalisation clamps and rejects', () => {
  assert.equal(normalizeAnim({ preset: 'bogus' }), null);
  const a = normalizeAnim({ preset: 'fadeIn', duration: 1e9, trigger: 'hover' });
  assert.equal(a.duration, 20000);
  assert.equal(a.trigger, 'load'); // hover is not valid for fadeIn
  assert.equal(animAttrs({ preset: 'hoverLift', trigger: 'hover' }), '');
});

test('relative links per depth', () => {
  const c = load();
  const home = renderSite(c).find((p) => p.key === 'page:home').html;
  const detail = renderSite(c).find((p) => p.key === 'project:katana-combat').html;
  assert.ok(home.includes('href="./projects/katana-combat/"'));
  assert.ok(detail.includes('href="../../site.css"'));
});

test('any element can be a link (live site only)', () => {
  const c = load();
  const { section, styles } = makeSection('custom', collectIds(c));
  c.pages[0].sections.push(section);
  const mk = (type) => { const r = makeElement(type, collectIds(c)); Object.assign(c.styles, r.styles); section.children.push(r.node); return r.node; };
  const h = mk('heading'); h.props.link = 'page:home'; h.props.linkNewTab = true;
  const t = mk('text'); t.props.link = 'https://example.com/x';
  const plain = mk('text');
  Object.assign(c.styles, styles);
  const live = renderParts(c, 'page:home', { root: './' }).body;
  assert.match(live, /<a class="pse-link" href="[^"]*" target="_blank" rel="noopener"><h\d class="pse-heading"/);
  assert.match(live, /<a class="pse-link" href="https:\/\/example.com\/x"><p class="pse-text"/);
  assert.equal((live.match(/class="pse-link"/g) || []).length, 2);
  const ed = renderParts(c, 'page:home', { editor: true, root: './' }).body;
  assert.ok(!ed.includes('pse-link'));
  validateSite(c);
  t.props.link = 'javascript:alert(1)';
  assert.throws(() => validateSite(c), /unsafe link/);
});
