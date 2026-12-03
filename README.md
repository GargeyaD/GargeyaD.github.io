# Portfolio Studio

A visual editor for your game-dev portfolio, plus the generator that turns it into a fast static website for GitHub Pages.

- **Editor** (runs on your computer): click to select, double-click to type, drag to rearrange, style per screen size, animate, preview, save, publish.
- **Public site** (what visitors get): plain HTML + CSS + one small JS file. No editor code, no secrets, no framework.
- Everything you make is saved as one readable file: `content/site.json` (+ your files in `content/assets/`).

## Start

```
npm install
npm start          # opens the editor at http://localhost:4000
```
(First run builds the editor UI automatically. Needs Node 18+ and, for publishing, git.)

## The workflow

1. **Open the editor** → `npm start`, visit http://localhost:4000
2. **Select** anything on the page. The blue label shows what it is. Drag the label to move it.
3. **Customise** in the right panel: *Content* (text, links, images), *Style* (typography, colours, gradients, background image/video, spacing, borders, shadows…), *Animation*.
   Double-click any text to type directly on the page.
4. **Animate**: Animation tab → pick a preset → set trigger / duration / delay / direction → **Preview**.
5. **Check responsive**: Desktop / Tablet / Mobile buttons at the top. Style changes made on Tablet or Mobile apply only at that size (grey placeholder = inherited value).
6. **Preview**: the *Preview* toggle runs the real site (real animations, working links between pages).
7. **Save**: Ctrl/⌘+S (a copy of each save is kept – clock icon restores older versions).
8. **Publish**: Publish button → *Save & build* (look at the result) → *Publish to GitHub*.

## Left panel

| Tab | What it does |
|---|---|
| Elements | Containers, rows, grids, cards, tabs, headings, text, buttons, icons, images, video, gallery, Lottie. Drag or click. |
| Sections | Hero, projects, about, skills, experience, gallery, text, contact + free-form templates (CTA, text+image, stats, video, Lottie). Save any section to **My library** and reuse it. |
| Layers | Full tree of the page. Click to select, eye to hide, drag to reorder / nest. |
| Pages | Pages, projects (drafts, duplicate, reorder, categories), navigation, SEO, publishing settings. |
| Media | Upload images, GIFs, video, SVG, Lottie `.json`, fonts. Alt text, credit and licence per file. |
| Design | Themes (4 built in + your own), colours, fonts (30+ Google fonts + your own `.woff2`), saved style presets. |

Projects have **rich pages**: text, bullet lists, images/GIFs, video (file or YouTube/Vimeo), galleries and code blocks, reorderable. Tick *Draft* to keep a project off the live site.

## Publishing to GitHub Pages (one-time setup)

1. Create an empty repository on GitHub.
2. In this folder: `git init`, then `git remote add origin <your repo URL>`.
3. Sign in to GitHub on this computer once (`gh auth login`, or push once from a terminal so your credential manager remembers you).
4. Repo → Settings → Pages → serve branch **gh-pages**.
5. In the editor: **Publish**. Optional: Pages → Site settings → *Live URL* (sitemap/share previews) and *Custom domain*.

Publishing builds the site, optionally commits `content/` to your main branch (so your work is backed up in git) and pushes the built site to `gh-pages`.

**Security:** the editor never stores or asks for a password or token. It uses the git sign-in already on your computer (or an optional `GITHUB_TOKEN` environment variable, which is never written to disk or logged). The editor server only listens on `127.0.0.1`, rejects requests from other websites, and validates every saved file; uploads are type/size-checked and SVGs/Lottie are screened. The public site contains only generated pages and your assets.

## Folder map

```
content/site.json      your whole site (edit by hand if you like – it is validated)
content/assets/        your images, videos, fonts, Lottie files
shared/                schema, renderer, styles, animation definitions (used by editor AND generator)
runtime/               the only JavaScript shipped to the public site (+ vendor/ for GSAP & Lottie, copied only when used)
server/                local editor server (save/load, uploads, build, publish)
editor/                the editor app (React). Prebuilt in editor/dist
dist/                  generated site (what gets published)
test/                  unit tests, browser end-to-end test, visual regression test
```

## Commands

```
npm start            run the editor
npm run build        generate the site into dist/ (same as the editor's Build)
npm run serve        preview dist/ at http://localhost:4173
npm run editor:build rebuild the editor UI after changing editor/src
npm run dev          editor with hot reload (http://localhost:5173)
npm test             unit tests
npm run test:e2e     full browser test of the editor (needs Playwright + Chrome; uses a temp copy)
```

## Notes

- **Animations** use the browser's native Web Animations API (fade, slide, scale, rotate, blur, word/typewriter text, parallax, hover effects, loops, custom entrance/exit, stagger). Only *Scroll scrub* uses GSAP ScrollTrigger, and its files are included in your site only when you use it. GSAP is free for a public portfolio but its licence forbids using it inside a visual animation builder — the editor does not use it, only the published page does. **Lottie** players are copied only when a Lottie is used. Starter Lottie files in `content/assets/lottie` are original CC0.
- Visitors with *reduce motion* turned on see no animation.
- The 3 missing project images listed at build time are referenced by your original page but were never provided; upload them in Media and select them on the project.
- Page footers show the year the site was built; publishing again updates it.
- Placeholder content (Clark Kent) is still in `content/site.json` — replace it from the editor.
