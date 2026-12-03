// One-off migration: reference/original-index.html -> content/site.json + src/styles/site.css
// Re-runnable, but after the first run site.json is the source of truth, so you should not need it again.
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = fs.readFileSync(path.join(root, 'reference/original-index.html'), 'utf8');

// ---- 1. evaluate the SITE object ----
const dataScript = html.match(/^<script id="site-data">([\s\S]*?)<\/script>/m)[1]; // ^ anchor: the same text also appears inside an HTML comment
const ctx = {};
vm.createContext(ctx);
vm.runInContext(dataScript + '\n;this.SITE = SITE;', ctx);
const S = ctx.SITE;

// ---- 2. map into the new model ----
const splitTags = (s) => s.split('·').map((t) => t.trim()).filter(Boolean);

const mapProject = (p) => {
  const blocks = [
    { type: 'text', heading: 'Overview', text: p.overview },
    { type: 'text', heading: 'My Role', text: p.myRole },
    { type: 'text', heading: 'The Challenge', text: p.challenge },
  ];
  if (p.gallery && p.gallery.length) {
    blocks.push({ type: 'gallery', heading: 'Development Progress', items: p.gallery });
  }
  return {
    id: p.id,
    title: p.title,
    kind: p.kind,
    role: p.role,
    year: p.year,
    tags: splitTags(p.tags),
    summary: p.summary,
    tools: p.tools, // NOTE: not rendered by the original page either; kept so no data is lost
    image: p.image,
    blocks,
  };
};

const site = {
  version: 1,
  meta: {
    lang: 'en',
    title: `${S.name} — Game Programmer`,
    description: S.tagline,
    siteUrl: '', // set to your GitHub Pages URL to enable absolute og:image / canonical links
  },
  theme: {
    fontsUrl:
      'https://fonts.googleapis.com/css2?family=Archivo+Black&family=Space+Grotesk:wght@400;500;600;700&display=swap',
    fonts: { display: "'Archivo Black',sans-serif", body: "'Space Grotesk',sans-serif" },
    colors: {
      bg: '#0B0B0A',
      bgAlt: '#151513',
      bgGlow: '#161613', // was hard-coded inside the body gradient
      ink: '#F5F4EF',
      inkSoft: '#D8D6CC', // was hard-coded on paragraphs
      muted: '#8B8A83',
      accent: '#8FAE78',
      line: '#2B2A26',
    },
  },
  brand: { name: S.name, initials: S.name.split(' ').map((w) => w[0]).join('') },
  nav: [
    { label: 'Projects', target: { page: 'projects' } },
    { label: 'About', target: { section: 'about' } },
    { label: 'Contact', target: { section: 'contact' } },
  ],
  footer: { text: 'Built with care.' },
  pages: {
    home: {
      sections: [
        {
          id: 'hero',
          type: 'hero',
          visible: true,
          props: { eyebrow: 'Game Programmer', scrollHint: '— SCROLL ↓', nameLines: S.nameLines, tagline: S.tagline },
        },
        {
          id: 'home-projects',
          type: 'projectGrid',
          visible: true,
          props: {
            heading: 'Projects',
            label: 'Selected Work',
            featured: S.featured,
            showViewAll: true,
          },
        },
        {
          id: 'about',
          type: 'about',
          visible: true,
          props: {
            heading: 'About',
            label: 'Who I Am',
            photo: '',
            photoPlaceholder: 'PHOTO',
            paragraphs: S.about.paragraphs,
            skills: S.about.skills,
          },
        },
        {
          id: 'contact',
          type: 'contact',
          visible: true,
          props: {
            heading: ["Let's build", 'something.'],
            email: S.contact.email,
            socials: S.contact.socials,
          },
        },
      ],
    },
  },
  categories: S.categories.map((c) => ({ id: c.id, label: c.label, projects: c.projects.map(mapProject) })),
};

fs.writeFileSync(path.join(root, 'content/site.json'), JSON.stringify(site, null, 2) + '\n');

// ---- 3. CSS: drop :root (generated from theme now), swap hard-coded colours for tokens ----
let css = html.match(/<style>([\s\S]*?)<\/style>/)[1];
css = css.replace(/\/\* =+\s*\n\s*DESIGN TOKENS[\s\S]*?:root\{[\s\S]*?\}\s*/m, '');
css = css.replace('#161613 0%', 'var(--bg-glow) 0%').replace(/#D8D6CC/g, 'var(--ink-soft)');
fs.writeFileSync(path.join(root, 'src/styles/site.css'), css.trim() + '\n');

console.log('wrote content/site.json and src/styles/site.css');
