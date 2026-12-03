import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { produce } from 'immer';
import { migrate } from '../shared/migrate.js';
import { validateSite } from '../shared/schema.js';
import { makeSection, makeElement } from '../shared/defaults.js';
import { collectIds } from '../shared/nodes.js';
import * as ops from '../editor/src/lib/ops.js';
import { locate } from '../editor/src/lib/locate.js';

const base = () => validateSite(migrate(JSON.parse(fs.readFileSync('content/site.json', 'utf8'))));
const withCustom = (site) => produce(site, (d) => { const sp = makeSection('twocol', collectIds(d)); ops.addSection(d, 0, sp, 1); });

test('add / duplicate / delete sections keeps the site valid and styles tidy', () => {
  let s = withCustom(base());
  validateSite(s);
  const sec = s.pages[0].sections[1];
  assert.equal(sec.type, 'custom');
  const nStyles = Object.keys(s.styles).length;
  s = produce(s, (d) => { ops.duplicateSection(d, sec.id); });
  validateSite(s);
  assert.equal(s.pages[0].sections.length, 6);
  assert.equal(Object.keys(s.styles).length, nStyles * 2);
  s = produce(s, (d) => { ops.removeSection(d, sec.id); });
  validateSite(s);
  assert.equal(Object.keys(s.styles).length, nStyles);
});

test('typed section duplicate renames sub-node styles', () => {
  let s = base();
  s = produce(s, (d) => { d.styles['about.photo'] = { base: { borderRadius: '50%' } }; ops.duplicateSection(d, 'about'); });
  validateSite(s);
  const copy = s.pages[0].sections[3];
  assert.equal(copy.type, 'about');
  assert.deepEqual(s.styles[`${copy.id}.photo`], { base: { borderRadius: '50%' } });
});

test('move nodes between containers, refuse moving into itself', () => {
  let s = withCustom(base());
  const sec = s.pages[0].sections[1];
  const grid = sec.children[0];
  const left = grid.children[0], img = grid.children[1];
  s = produce(s, (d) => { assert.ok(ops.moveNode(d, img.id, left.id, 0)); });
  validateSite(s);
  assert.equal(s.pages[0].sections[1].children[0].children.length, 1);
  assert.equal(s.pages[0].sections[1].children[0].children[0].children[0].id, img.id);
  s = produce(s, (d) => { assert.equal(ops.moveNode(d, left.id, img.id, 0), false); assert.equal(ops.moveNode(d, left.id, left.id, 0), false); });
});

test('reorder sections', () => {
  let s = base();
  s = produce(s, (d) => { ops.moveSection(d, 'contact', 0); });
  assert.equal(s.pages[0].sections[0].id, 'contact');
  s = produce(s, (d) => { ops.moveSection(d, 'contact', 4); });
  assert.equal(s.pages[0].sections[3].id, 'contact');
  validateSite(s);
});

test('add element into container, tabs add/remove, drop-as-new-section', () => {
  let s = withCustom(base());
  const sec = s.pages[0].sections[1];
  s = produce(s, (d) => { ops.insertNode(d, sec.id, makeElement('button', collectIds(d)), 0); });
  assert.equal(s.pages[0].sections[1].children[0].type, 'button');
  s = produce(s, (d) => { ops.addElementAsSection(d, 0, makeElement('tabs', collectIds(d)), 0); });
  const tabs = s.pages[0].sections[0].children[0];
  assert.equal(tabs.type, 'tabs');
  s = produce(s, (d) => { ops.tabsAdd(d, tabs.id, makeElement('container', collectIds(d))); });
  validateSite(s);
  s = produce(s, (d) => { ops.tabsRemove(d, tabs.id, 0); });
  validateSite(s);
  assert.equal(s.pages[0].sections[0].children[0].props.labels.length, 2);
});

test('locate maps ids back to the model', () => {
  const s = withCustom(base());
  assert.equal(locate(s, 'hero').kind, 'section');
  assert.equal(locate(s, 'hero.title').kind, 'sectionPart');
  assert.equal(locate(s, 'project.katana-combat').kind, 'project');
  assert.equal(locate(s, 'project.katana-combat.blk-1.heading').kind, 'block');
  const n = s.pages[0].sections[1].children[0];
  assert.equal(locate(s, n.id).path, 'pages.0.sections.1.children.0');
  assert.equal(locate(s, 'pg-projects.heading').kind, 'pageSub');
  assert.equal(locate(s, 'site.nav').kind, 'chrome');
  assert.equal(locate(s, 'nope'), null);
});

test('project rename moves style keys', () => {
  let s = base();
  s = produce(s, (d) => { d.styles['project.katana-combat.title'] = { base: { color: '#fff' } }; d.categories[0].projects[1].id = 'katana'; ops.renameProjectKeys(d, 'katana-combat', 'katana'); });
  assert.ok(s.styles['project.katana.title']);
  assert.ok(!s.styles['project.katana-combat.title']);
  validateSite(s);
});
