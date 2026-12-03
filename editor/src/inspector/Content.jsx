import React, { useState } from 'react';
import { useStore } from '../store.js';
import { getIn } from '../../../shared/path.js';
import { ICONS } from '../../../shared/icons.js';
import { BLOCK_TYPES } from '../../../shared/defaults.js';
import { Btn, IconBtn, Row, Text, Num, Select, Toggle, Seg, Accordion, Icon } from '../ui.jsx';
import { AssetField, UploadButton, kindOf } from '../panels/Assets.jsx';
import { SiteSettings } from '../panels/Pages.jsx';

const useVal = (path) => useStore((s) => getIn(s.site, path));
const setP = (path, v) => useStore.getState().setPath(path, v);

// ---------- path-bound fields ----------
export function F({ path, label, t = 'text', hint, ...o }) {
  const v = useVal(path);
  const set = (x) => setP(path, x);
  let ctl;
  if (t === 'bool') ctl = <Toggle value={v} onChange={set} label={o.text} />;
  else if (t === 'num') ctl = <Num value={v} onChange={(x) => set(x === '' ? o.min ?? 0 : x)} min={o.min} max={o.max} />;
  else if (t === 'select') ctl = <Select value={v} onChange={set} options={o.options} />;
  else if (t === 'seg') ctl = <Seg value={v} onChange={set} options={o.options} />;
  else if (t === 'asset') ctl = <AssetField value={v} onChange={set} filter={o.filter} allowUrl={o.allowUrl} />;
  else if (t === 'lines') ctl = <Text multiline rows={Math.max(2, (v || []).length)} value={(v || []).join('\n')} onChange={(x) => set(x.split('\n'))} placeholder="One line per row" />;
  else ctl = <Text multiline={t === 'area'} rows={o.rows || 4} mono={o.mono} value={v} onChange={set} placeholder={o.placeholder} />;
  return <Row label={label} hint={hint} wide={t === 'area' || t === 'lines'}>{ctl}</Row>;
}

function List({ path, render, make, addLabel = 'Add', max, extra }) {
  const items = useVal(path) || [];
  const s = useStore.getState();
  return (
    <div className="list">
      {items.map((it, i) => (
        <div className="litem" key={i}>
          <div className="lbody">{render(it, `${path}.${i}`, i)}</div>
          <div className="lctl"><IconBtn n="up" title="Move up" onClick={() => s.arrayMove(path, i, i - 1)} /><IconBtn n="down" title="Move down" onClick={() => s.arrayMove(path, i, i + 1)} /><IconBtn n="trash" danger title="Remove" onClick={() => s.arrayRemove(path, i)} /></div>
        </div>
      ))}
      <div className="bar">{(!max || items.length < max) && <Btn small icon="plus" onClick={() => s.arrayInsert(path, make())}>{addLabel}</Btn>}{extra}</div>
    </div>
  );
}
const Strings = ({ path, area, addLabel = 'Add' }) => <List path={path} addLabel={addLabel} make={() => ''} render={(v, p) => <Text multiline={area} rows={3} value={v} onChange={(x) => setP(p, x)} />} />;

function GalleryItems({ path }) {
  return (
    <List path={path} addLabel="Add item" make={() => ({ type: 'image', src: '', caption: '' })}
      extra={<UploadButton small label="Upload & add" accept="image/*,video/mp4,video/webm" onDone={(r) => r?.forEach((a) => useStore.getState().arrayInsert(path, { type: kindOf(a.ext) === 'video' ? 'video' : 'image', src: a.path, caption: '' }))} />}
      render={(it, p) => (<>
        <F path={`${p}.type`} t="seg" options={['image', 'video']} />
        <F path={`${p}.src`} t="asset" filter={it.type === 'video' ? ['video'] : ['image']} allowUrl={it.type === 'video'} />
        <F path={`${p}.caption`} placeholder="Caption (optional)" />
      </>)} />
  );
}

// ---------- links ----------
export function LinkField({ path, label = 'Link to', none = '#', noneLabel = 'Nothing (#)' }) {
  const v = useVal(path) || '';
  const site = useStore((s) => s.site);
  const opts = [{ value: none, label: noneLabel },
    ...site.pages.flatMap((p) => [{ value: `page:${p.id}`, label: `Page: ${p.title}` }, ...(p.kind === 'page' ? p.sections.map((s) => ({ value: `page:${p.id}#${s.id}`, label: `Section: ${p.title} › ${s.name || s.props?.heading || s.type}` })) : [])]),
    ...site.categories.flatMap((c) => c.projects.map((p) => ({ value: `project:${p.id}`, label: `Project: ${p.title}` })))];
  const known = opts.some((o) => o.value === v);
  const [custom, setCustom] = useState(!known && v !== '');
  const isCustom = custom || (!known && v !== '');
  return (
    <Row label={label} wide>
      <Select value={isCustom ? '__custom' : v} onChange={(x) => { if (x === '__custom') setCustom(true); else { setCustom(false); setP(path, x); } }} options={[...opts, { value: '__custom', label: 'Web address / email…' }]} />
      {isCustom && <Text value={v} onChange={(x) => setP(path, x)} placeholder="https://… or mailto:you@example.com" />}
    </Row>
  );
}

// ---------- typed sections ----------
const HEAD = [{ k: 'heading', label: 'Heading' }, { k: 'label', label: 'Small label' }];
const SECTION_FIELDS = {
  hero: [{ k: 'eyebrow', label: 'Eyebrow' }, { k: 'nameLines', label: 'Title', t: 'lines' }, { k: 'tagline', label: 'Tagline', t: 'area' }, { k: 'scrollHint', label: 'Scroll hint' }],
  projectGrid: [...HEAD, { k: 'showViewAll', t: 'bool', text: 'Show “View all” tile', label: 'Extra tile' }, { k: 'featured', t: 'featured', label: 'Featured projects' }],
  about: [...HEAD, { k: 'photo', t: 'asset', label: 'Photo', filter: ['image'] }, { k: 'photoPlaceholder', label: 'Placeholder text' }, { k: 'paragraphs', t: 'strings', area: true, label: 'Paragraphs', add: 'Add paragraph' }, { k: 'skills', t: 'strings', label: 'Skill chips', add: 'Add skill' }],
  contact: [{ k: 'heading', label: 'Heading', t: 'lines' }, { k: 'email', label: 'Email' }, { k: 'socials', t: 'socials', label: 'Links' }],
  richText: [...HEAD, { k: 'paragraphs', t: 'strings', area: true, label: 'Paragraphs', add: 'Add paragraph' }],
  skills: [...HEAD, { k: 'groups', t: 'groups', label: 'Groups' }],
  experience: [...HEAD, { k: 'entries', t: 'entries', label: 'Entries' }],
  gallery: [...HEAD, { k: 'columns', t: 'num', min: 1, max: 4, label: 'Columns' }, { k: 'items', t: 'gallery', label: 'Items' }],
};

function Featured({ path }) {
  const ids = useVal(path) || [];
  const site = useStore((s) => s.site);
  const all = site.categories.flatMap((c) => c.projects);
  const s = useStore.getState();
  const rest = all.filter((p) => !ids.includes(p.id));
  return (
    <div className="list">
      {ids.map((id, i) => { const p = all.find((x) => x.id === id); return (
        <div className="litem inline" key={id}><span className="grow">{p?.title || id}{p?.hidden && <em className="draft">draft</em>}</span><IconBtn n="up" title="Up" onClick={() => s.arrayMove(path, i, i - 1)} /><IconBtn n="down" title="Down" onClick={() => s.arrayMove(path, i, i + 1)} /><IconBtn n="x" danger title="Remove" onClick={() => s.arrayRemove(path, i)} /></div>); })}
      {!ids.length && <p className="hint">No projects featured yet.</p>}
      {rest.length > 0 && <Select value="" placeholder="＋ Add a project…" onChange={(v) => v && s.arrayInsert(path, v)} options={rest.map((p) => ({ value: p.id, label: p.title + (p.hidden ? ' (draft)' : '') }))} />}
    </div>
  );
}

function FieldByType({ f, base }) {
  const path = `${base}.${f.k}`;
  switch (f.t) {
    case 'strings': return <Row label={f.label} wide><Strings path={path} area={f.area} addLabel={f.add} /></Row>;
    case 'featured': return <Row label={f.label} wide><Featured path={path} /></Row>;
    case 'socials': return <Row label={f.label} wide><List path={path} addLabel="Add link" make={() => ({ label: 'New', url: '#' })} render={(it, p) => (<><F path={`${p}.label`} /><F path={`${p}.url`} placeholder="https://…" /></>)} /></Row>;
    case 'groups': return <Row label={f.label} wide><List path={path} addLabel="Add group" make={() => ({ title: 'New group', items: ['Item'] })} render={(it, p) => (<><F path={`${p}.title`} /><Strings path={`${p}.items`} addLabel="Add item" /></>)} /></Row>;
    case 'entries': return <Row label={f.label} wide><List path={path} addLabel="Add entry" make={() => ({ role: 'Role', org: 'Organisation', dates: '2024', description: '' })} render={(it, p) => (<><F path={`${p}.role`} label="Role" /><F path={`${p}.org`} label="Where" /><F path={`${p}.dates`} label="Dates" /><F path={`${p}.description`} label="About" t="area" rows={3} /></>)} /></Row>;
    case 'gallery': return <Row label={f.label} wide><GalleryItems path={path} /></Row>;
    default: return <F path={path} label={f.label} t={f.t} min={f.min} max={f.max} text={f.text} filter={f.filter} />;
  }
}

const NameField = ({ path }) => <F path={path} label="Layer name" placeholder="Optional" />;

function SectionContent({ loc }) {
  const { section: sec, path } = loc;
  const s = useStore.getState();
  const fields = SECTION_FIELDS[sec.type];
  return (
    <>
      <Accordion title={`${sec.type === 'custom' ? 'Free-form' : sec.name || sec.type} section`} defaultOpen id="sec-main">
        <NameField path={`${path}.name`} />
        <Row label="Visible"><Toggle value={sec.visible} onChange={(v) => setP(`${path}.visible`, v)} label="Show on the live site" /></Row>
        {sec.type === 'custom' && <p className="hint">Add elements from the Elements tab, or drag them in. Click any element to edit it.</p>}
      </Accordion>
      {fields && <Accordion title="Content" defaultOpen id="sec-content">{fields.map((f) => <FieldByType key={f.k} f={f} base={`${path}.props`} />)}</Accordion>}
      <div className="bar pad"><Btn small icon="folder" onClick={() => s.openModal({ type: 'prompt', title: 'Save to library as…', value: sec.name || sec.type, onOk: (n) => s.saveSectionToLibrary(sec.id, n) })}>Save to library</Btn></div>
    </>
  );
}

// ---------- nodes ----------
function NodeContent({ loc }) {
  const { node: n, path } = loc;
  const pp = `${path}.props`;
  const s = useStore.getState();
  const body = {
    heading: <><F path={`${pp}.text`} label="Text" t="area" rows={2} /><F path={`${pp}.level`} label="Level" t="seg" options={[1, 2, 3, 4, 5, 6].map((x) => ({ value: x, label: `H${x}` }))} /></>,
    text: <F path={`${pp}.text`} label="Text" t="area" rows={5} />,
    button: <><F path={`${pp}.label`} label="Label" /><LinkField path={`${pp}.href`} /><F path={`${pp}.newTab`} label="New tab" t="bool" text="Open in a new tab" /></>,
    image: <><F path={`${pp}.src`} label="Image" t="asset" filter={['image']} /><F path={`${pp}.alt`} label="Alt text" placeholder="Describe the image" /><p className="hint">Use the Style tab for size, fit and rounded corners.</p></>,
    video: <><F path={`${pp}.src`} label="Video" t="asset" filter={['video']} allowUrl /><F path={`${pp}.autoplay`} label="Autoplay" t="bool" text="Autoplay (muted)" /><F path={`${pp}.loop`} label="Loop" t="bool" text="Loop" /></>,
    icon: <><F path={`${pp}.name`} label="Icon" t="select" options={Object.keys(ICONS)} /><F path={`${pp}.size`} label="Size (px)" t="num" min={8} max={256} /></>,
    gallery: <><F path={`${pp}.columns`} label="Columns" t="num" min={1} max={6} /><Row label="Items" wide><GalleryItems path={`${pp}.items`} /></Row></>,
    lottie: <><F path={`${pp}.src`} label="Animation" t="asset" filter={['lottie']} /><F path={`${pp}.loop`} label="Loop" t="bool" text="Loop" /><F path={`${pp}.autoplay`} label="Autoplay" t="bool" text="Start automatically" /><F path={`${pp}.trigger`} label="Plays on" t="select" options={[{ value: 'load', label: 'Page load' }, { value: 'scroll', label: 'Scroll into view' }, { value: 'hover', label: 'Hover' }]} /></>,
    tabs: <Row label="Tabs" wide><List path={`${pp}.labels`} addLabel="" max={0} make={() => ''} render={(v, p, i) => <div className="inline"><Text value={v} onChange={(x) => setP(p, x)} /><IconBtn n="trash" danger title="Remove tab" onClick={() => s.tabsRemove(n.id, i)} /></div>} /><Btn small icon="plus" onClick={() => s.tabsAdd(n.id)}>Add tab</Btn></Row>,
    container: <p className="hint">A container groups elements. Drop elements into it, then use the Style tab → Layout to arrange them in a row, column or grid.</p>,
    card: <p className="hint">A card is a styled container. Drop elements into it.</p>,
    divider: <p className="hint">A horizontal line. Style it from the Style tab.</p>,
    spacer: <p className="hint">Empty space. Set its height in the Style tab → Size.</p>,
  }[n.type];
  const linkable = ['container', 'card', 'heading', 'text', 'image', 'icon'].includes(n.type);
  return (
    <>
      <Accordion title={n.type[0].toUpperCase() + n.type.slice(1)} defaultOpen id={`node-${n.type}`}>{body}</Accordion>
      {linkable && (
        <Accordion title="Link" count={n.props?.link ? 1 : 0} defaultOpen={!!n.props?.link} id="node-link">
          <LinkField path={`${pp}.link`} label="Click goes to" none="" noneLabel="No link" />
          {n.props?.link ? <F path={`${pp}.linkNewTab`} label="New tab" t="bool" text="Open in a new tab" /> : null}
          <p className="hint">Makes the whole {n.type} clickable on the live site. It works in Preview mode, not while editing. Avoid putting buttons inside a linked container.</p>
        </Accordion>
      )}
      <Accordion title="Layer" id="node-layer"><NameField path={`${path}.name`} /><Row label="Visible"><Toggle value={!n.hidden} onChange={(v) => setP(`${path}.hidden`, !v)} label="Show on the live site" /></Row></Accordion>
    </>
  );
}

// ---------- projects ----------
function Slug({ id }) {
  const [draft, setDraft] = useState(null);
  const commit = () => { if (draft != null) { const ok = useStore.getState().setProjectId(id, draft); if (!ok) setDraft(null); else setDraft(null); } };
  return <Text value={draft ?? id} onChange={setDraft} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />;
}
function Tags({ path }) {
  const v = useVal(path) || [];
  const [draft, setDraft] = useState(null);
  return <Text value={draft ?? v.join(', ')} onChange={(x) => { setDraft(x); setP(path, x.split(',').map((t) => t.trim()).filter(Boolean)); }} onBlur={() => setDraft(null)} placeholder="Unreal Engine 5, C++, AI" />;
}

function BlockEditor({ path, b }) {
  const p = (k) => `${path}.${k}`;
  switch (b.type) {
    case 'text': return <><F path={p('heading')} label="Heading" /><F path={p('text')} label="Text" t="area" rows={5} /></>;
    case 'list': return <><F path={p('heading')} label="Heading" /><Row label="Items" wide><Strings path={p('items')} addLabel="Add item" /></Row></>;
    case 'image': return <><F path={p('src')} label="Image / GIF" t="asset" filter={['image']} /><F path={p('caption')} label="Caption" /><F path={p('alt')} label="Alt text" /></>;
    case 'video': return <><F path={p('src')} label="Video" t="asset" filter={['video']} allowUrl /><F path={p('caption')} label="Caption" /></>;
    case 'gallery': return <><F path={p('heading')} label="Heading" /><Row label="Items" wide><GalleryItems path={p('items')} /></Row></>;
    case 'code': return <><F path={p('heading')} label="Heading" /><F path={p('language')} label="Language" /><F path={p('code')} label="Code" t="area" rows={8} mono /></>;
    default: return null;
  }
}
const blockTitle = (b) => `${BLOCK_TYPES.find((t) => t.type === b.type)?.label || b.type}${b.heading ? ` — ${b.heading}` : ''}`;

export function ProjectContent({ loc, onlyBlock }) {
  const s = useStore.getState();
  const cats = useStore((st) => st.site.categories);
  const { project, path } = loc;
  const [openB, setOpenB] = useState(() => (onlyBlock ? project.blocks[loc.bi]?.id : null));
  const blocks = onlyBlock ? [[project.blocks[loc.bi], loc.bi]] : project.blocks.map((b, i) => [b, i]);
  return (
    <>
      {!onlyBlock && (
        <Accordion title="Project details" defaultOpen id="proj-main">
          <F path={`${path}.title`} label="Title" />
          <Row label="Page address" hint="The URL of this project: /projects/<address>/"><Slug id={project.id} /></Row>
          <F path={`${path}.kind`} label="Type" placeholder="Solo Project" />
          <F path={`${path}.role`} label="Your role" />
          <F path={`${path}.year`} label="Year" />
          <Row label="Tags"><Tags path={`${path}.tags`} /></Row>
          <F path={`${path}.summary`} label="Card summary" t="area" rows={2} />
          <F path={`${path}.image`} label="Cover image" t="asset" filter={['image']} />
          <Row label="Category"><Select value={cats[loc.ci].id} onChange={(v) => s.moveProject(project.id, v)} options={cats.map((c) => ({ value: c.id, label: c.label }))} /></Row>
          <Row label="Status"><Toggle value={!project.hidden} onChange={(v) => setP(`${path}.hidden`, !v)} label={project.hidden ? 'Draft — hidden from the live site' : 'Published'} /></Row>
        </Accordion>
      )}
      <Accordion title={onlyBlock ? 'Block' : 'Content blocks'} count={onlyBlock ? 0 : project.blocks.length} defaultOpen id="proj-blocks">
        {blocks.map(([b, i]) => (
          <div className="block" key={b.id}>
            <div className="blockhead" onClick={() => setOpenB(openB === b.id ? null : b.id)}>
              <Icon n={openB === b.id ? 'down' : 'right'} size={13} /><span className="grow">{blockTitle(b)}</span>
              {!onlyBlock && <><IconBtn n="up" title="Move up" onClick={(e) => { e.stopPropagation(); s.arrayMove(`${path}.blocks`, i, i - 1); }} /><IconBtn n="down" title="Move down" onClick={(e) => { e.stopPropagation(); s.arrayMove(`${path}.blocks`, i, i + 1); }} /></>}
              <IconBtn n="trash" danger title="Delete block" onClick={(e) => { e.stopPropagation(); s.arrayRemove(`${path}.blocks`, i); if (onlyBlock) s.clearSelection(); }} />
            </div>
            {(openB === b.id || onlyBlock) && <div className="blockbody"><BlockEditor path={`${path}.blocks.${i}`} b={b} /></div>}
          </div>
        ))}
        {!onlyBlock && <Select value="" placeholder="＋ Add a block…" onChange={(t) => { if (t) { const id = s.addBlock(project.id, t); setOpenB(id); } }} options={BLOCK_TYPES.map((t) => ({ value: t.type, label: t.label }))} />}
        {onlyBlock && <div className="bar"><Btn small onClick={() => s.selectAndShow(`project.${project.id}`)}>Edit project details</Btn></div>}
      </Accordion>
    </>
  );
}

// ---------- fallbacks ----------
function PartContent({ id, loc, info }) {
  const s = useStore.getState();
  const site = useStore((st) => st.site);
  const edit = info?.edit;
  const val = edit ? getIn(site, edit) : undefined;
  const parent = id.includes('.') ? id.slice(0, id.lastIndexOf('.')) : null;
  const part = loc.part || '';
  let special = null;
  if (loc.kind === 'sectionPart' && part === 'photo') special = <F path={`${loc.path}.props.photo`} label="Photo" t="asset" filter={['image']} />;
  if (loc.kind === 'projectPart' && part === 'image') special = <F path={`${loc.path}.image`} label="Cover image" t="asset" filter={['image']} />;
  return (
    <>
      <Accordion title={info?.label || 'Element'} defaultOpen id="part">
        {special}
        {edit && Array.isArray(val) && <F path={edit} label="Text" t="lines" />}
        {edit && typeof val === 'string' && <F path={edit} label="Text" t="area" rows={3} />}
        {!edit && !special && <p className="hint">This is part of a larger component. Style it in the Style tab, or select its parent to edit the content.</p>}
        {edit && <p className="hint">Tip: double-click the text on the canvas to edit it in place.</p>}
        {parent && <div className="bar"><Btn small icon="up" onClick={() => s.selectAndShow(loc.kind === 'projectPart' ? `project.${loc.pid}` : parent)}>Select parent</Btn></div>}
      </Accordion>
    </>
  );
}

function PageContent() {
  const pageKey = useStore((s) => s.pageKey), site = useStore((s) => s.site);
  const [t, id] = [pageKey.slice(0, pageKey.indexOf(':')), pageKey.slice(pageKey.indexOf(':') + 1)];
  if (t === 'project') {
    for (let ci = 0; ci < site.categories.length; ci++) { const pi = site.categories[ci].projects.findIndex((p) => p.id === id); if (pi > -1) return <ProjectContent loc={{ project: site.categories[ci].projects[pi], ci, pi, path: `categories.${ci}.projects.${pi}`, pid: id }} />; }
  }
  const pi = site.pages.findIndex((p) => p.id === id), pg = site.pages[pi];
  return (
    <>
      <Accordion title="This page" defaultOpen id="page-main">
        <F path={`pages.${pi}.title`} label="Title" />
        {pg.slug !== '' && <Row label="Address"><Text value={pg.slug} onChange={(v) => useStore.getState().setPageSlug(pg.id, v)} /></Row>}
        <F path={`pages.${pi}.description`} label="Description" t="area" rows={2} />
        {pg.kind === 'projects' && <F path={`pages.${pi}.props.heading`} label="Heading" />}
      </Accordion>
      <div className="empty small"><Icon n="cursor" size={22} /><strong>Nothing selected</strong><p>Click anything on the canvas to edit it. Double-click text to type directly. Drag the blue label to move things.</p></div>
    </>
  );
}

export default function Content({ id, loc, info }) {
  if (!id || !loc) return <PageContent />;
  switch (loc.kind) {
    case 'chrome': return <SiteSettings />;
    case 'section': return <SectionContent loc={loc} />;
    case 'node': return <NodeContent loc={loc} />;
    case 'project': return <ProjectContent loc={loc} />;
    case 'block': return <ProjectContent loc={loc} onlyBlock />;
    default: return <PartContent id={id} loc={loc} info={info} />;
  }
}
