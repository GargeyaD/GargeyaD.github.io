import React from 'react';
import { useStore } from '../store.js';
import { Btn, IconBtn, Icon, Row, Text, Select, Toggle, Accordion } from '../ui.jsx';

const keyOf = (t) => ('url' in t ? 'url' : t.section ? `${t.page}#${t.section}` : t.page);

/** Brand, footer, navigation and SEO settings. Also used by the inspector when the header/footer is selected. */
export function SiteSettings({ nav = true }) {
  const site = useStore((s) => s.site), set = useStore((s) => s.setPath), edit = useStore((s) => s.edit), ins = useStore((s) => s.arrayInsert), rm = useStore((s) => s.arrayRemove), mv = useStore((s) => s.arrayMove);
  const targets = site.pages.flatMap((p) => [{ value: p.id, label: p.title }, ...(p.kind === 'page' ? p.sections.map((s) => ({ value: `${p.id}#${s.id}`, label: `${p.title} › ${s.name || s.props?.heading || s.type}` })) : [])]);
  const setTarget = (i, v) => edit((d) => { d.nav[i].target = v === 'url' ? { url: 'https://' } : v.includes('#') ? { page: v.split('#')[0], section: v.split('#')[1] } : { page: v }; });
  return (
    <>
      <Accordion title="Brand & footer" defaultOpen id="brand">
        <Row label="Name"><Text value={site.brand.name} onChange={(v) => set('brand.name', v)} /></Row>
        <Row label="Logo initials"><Text value={site.brand.initials} onChange={(v) => set('brand.initials', v)} /></Row>
        <Row label="Footer text"><Text value={site.footer.text} onChange={(v) => set('footer.text', v)} /></Row>
      </Accordion>
      {nav && (
        <Accordion title="Navigation" count={site.nav.length} defaultOpen id="nav">
          {site.nav.map((n, i) => (
            <div className="navitem" key={i}>
              <Text value={n.label} onChange={(v) => set(`nav.${i}.label`, v)} placeholder="Label" />
              <Select value={keyOf(n.target)} onChange={(v) => setTarget(i, v)} options={[...targets, { value: 'url', label: 'External link…' }]} />
              {'url' in n.target && <Text value={n.target.url} onChange={(v) => set(`nav.${i}.target.url`, v)} placeholder="https://…" />}
              <div className="bar"><IconBtn n="up" title="Move up" onClick={() => mv('nav', i, i - 1)} /><IconBtn n="down" title="Move down" onClick={() => mv('nav', i, i + 1)} /><span className="grow" /><IconBtn n="trash" danger title="Remove" onClick={() => rm('nav', i)} /></div>
            </div>
          ))}
          <Btn small icon="plus" onClick={() => ins('nav', { label: 'New link', target: { page: site.pages[0].id } })}>Add link</Btn>
        </Accordion>
      )}
      <Accordion title="Search & sharing (SEO)" id="seo">
        <Row label="Site title"><Text value={site.meta.title} onChange={(v) => set('meta.title', v)} /></Row>
        <Row label="Description"><Text multiline rows={3} value={site.meta.description} onChange={(v) => set('meta.description', v)} /></Row>
        <Row label="Live URL" hint="Used for the sitemap and share previews. Example: https://yourname.github.io/portfolio"><Text value={site.meta.siteUrl} onChange={(v) => set('meta.siteUrl', v.trim())} placeholder="https://yourname.github.io/repo" /></Row>
        <Row label="Language"><Text value={site.meta.lang} onChange={(v) => set('meta.lang', v)} /></Row>
      </Accordion>
      <Accordion title="Publishing" id="pub">
        <Row label="Pages branch" hint="The branch GitHub Pages serves. Default gh-pages."><Text value={site.publish.branch} onChange={(v) => set('publish.branch', v.trim())} /></Row>
        <Row label="Custom domain" hint="Optional. Writes a CNAME file."><Text value={site.publish.cname} onChange={(v) => set('publish.cname', v.trim())} placeholder="portfolio.example.com" /></Row>
        <Row label="Also push source"><Toggle value={site.publish.commitSource} onChange={(v) => set('publish.commitSource', v)} label="Commit content/ with each publish" /></Row>
      </Accordion>
    </>
  );
}

export function PagesPanel() {
  const s = useStore();
  const { site, pageKey } = s;
  const projCount = site.categories.reduce((n, c) => n + c.projects.length, 0);
  const openProject = (id) => { s.setPage(`project:${id}`); setTimeout(() => s.selectAndShow(`project.${id}`), 120); };
  return (
    <div className="panel-pad">
      <h4 className="grp">Pages</h4>
      {site.pages.map((p, i) => {
        const active = pageKey === `page:${p.id}`;
        return (
          <div key={p.id} className={`pagerow${active ? ' on' : ''}`}>
            <button type="button" className="pagebtn" onClick={() => s.setPage(`page:${p.id}`)} data-testid={`page-${p.id}`}><Icon n={p.slug === '' ? 'home' : 'file'} size={14} /><span>{p.title}</span><small>/{p.slug}</small></button>
            {p.slug !== '' && <span className="acts"><IconBtn n="trash" danger title="Delete page" onClick={() => s.openModal({ type: 'confirm', title: `Delete “${p.title}”?`, body: 'The page and everything on it will be removed (you can undo with Ctrl+Z).', danger: true, ok: 'Delete', onOk: () => s.deletePage(p.id) })} /></span>}
            {active && p.kind === 'page' && (
              <div className="pagecfg">
                <Row label="Title"><Text value={p.title} onChange={(v) => s.setPath(`pages.${i}.title`, v)} /></Row>
                {p.slug !== '' && <Row label="Address"><Text value={p.slug} onChange={(v) => s.setPageSlug(p.id, v)} placeholder="about" /></Row>}
                <Row label="Description"><Text multiline rows={2} value={p.description || ''} onChange={(v) => s.setPath(`pages.${i}.description`, v)} /></Row>
              </div>
            )}
          </div>
        );
      })}
      <Btn small icon="plus" onClick={() => s.addPage()}>New page</Btn>

      <h4 className="grp">Projects <em className="badge">{projCount}</em></h4>
      {site.categories.map((c, ci) => (
        <div key={c.id} className="cat">
          <div className="cathead">
            <input className="catname" value={c.label} onChange={(e) => s.setPath(`categories.${ci}.label`, e.target.value)} aria-label="Category name" />
            <IconBtn n="plus" title="Add project here" onClick={() => s.addProject(c.id)} data-testid={`addproj-${c.id}`} />
            <span className="acts"><IconBtn n="up" title="Move category up" onClick={() => s.moveCategory(c.id, ci - 1)} /><IconBtn n="down" title="Move category down" onClick={() => s.moveCategory(c.id, ci + 1)} /><IconBtn n="trash" danger title="Delete category" onClick={() => s.deleteCategory(c.id)} /></span>
          </div>
          {c.projects.map((p, pi) => (
            <div key={p.id} className={`projrow${pageKey === `project:${p.id}` ? ' on' : ''}`}>
              <button type="button" className="pagebtn" onClick={() => openProject(p.id)}><Icon n="film" size={14} /><span>{p.title}</span>{p.hidden && <em className="draft">draft</em>}</button>
              <span className="acts">
              <IconBtn n="up" title="Move up" onClick={() => s.moveProject(p.id, c.id, pi - 1)} /><IconBtn n="down" title="Move down" onClick={() => s.moveProject(p.id, c.id, pi + 2)} />
              <IconBtn n="copy" title="Duplicate" onClick={() => s.duplicateProject(p.id)} />
              <IconBtn n="trash" danger title="Delete project" onClick={() => s.openModal({ type: 'confirm', title: `Delete “${p.title}”?`, body: 'The project page will be removed (you can undo with Ctrl+Z).', danger: true, ok: 'Delete', onOk: () => s.deleteProject(p.id) })} />
              </span>
            </div>
          ))}
          {!c.projects.length && <p className="hint">No projects yet.</p>}
        </div>
      ))}
      <Btn small icon="plus" onClick={() => s.addCategory()}>New category</Btn>
      <h4 className="grp">Site settings</h4>
      <SiteSettings />
    </div>
  );
}
