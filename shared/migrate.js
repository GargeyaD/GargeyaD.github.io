// v1 (Phase 1) -> v2. Also fills any missing v2 collections so older v2 files keep loading.
import { DEFAULT_PUBLISH } from './defaults.js';

const stackName = (s) => (String(s).match(/'([^']+)'/) || [, 'Space Grotesk'])[1];

export function migrate(site) {
  if (!site || typeof site !== 'object') throw new Error('site.json is empty or not an object');
  let s = JSON.parse(JSON.stringify(site));
  if (s.version === 1) {
    const home = s.pages.home;
    const t = s.theme;
    s = {
      version: 2,
      meta: s.meta,
      theme: {
        colors: t.colors,
        fonts: { display: stackName(t.fonts.display), body: stackName(t.fonts.body) },
        extraFonts: [], customFonts: [],
      },
      brand: s.brand,
      nav: s.nav.map((n) => ('page' in n.target ? { label: n.label, target: { page: n.target.page } } : { label: n.label, target: { page: 'home', section: n.target.section } })),
      footer: s.footer,
      pages: [
        { id: 'home', kind: 'page', title: 'Home', slug: '', sections: home.sections },
        { id: 'projects', kind: 'projects', title: 'Projects', slug: 'projects', props: { heading: 'Projects' } },
      ],
      categories: s.categories.map((c) => ({
        ...c,
        projects: c.projects.map((p) => ({ ...p, blocks: p.blocks.map((b, i) => ({ id: `blk-${i + 1}`, ...b })) })),
      })),
    };
  }
  if (s.version !== 2) throw new Error(`unsupported site.json version: ${s.version}`);
  s.theme.extraFonts ||= [];
  s.theme.customFonts ||= [];
  s.styles ||= {};
  s.presets ||= {};
  s.animations ||= {};
  s.themes ||= [];
  s.library ||= { sections: [] };
  s.library.sections ||= [];
  s.media ||= {};
  s.publish = { ...DEFAULT_PUBLISH, ...(s.publish || {}) };
  return s;
}
