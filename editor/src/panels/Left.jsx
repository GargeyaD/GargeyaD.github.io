import React, { useState, useMemo } from 'react';
import { useStore, currentPageIndex, PANEL_LIMITS } from '../store.js';
import { ELEMENTS, SECTIONS } from '../../../shared/defaults.js';
import { Icon, IconBtn, Btn, Empty, Resizer } from '../ui.jsx';
import { MediaPanel } from './Assets.jsx';
import { PagesPanel } from './Pages.jsx';
import { DesignPanel } from './Design.jsx';
import { locate } from '../lib/locate.js';

const setDrag = (e, payload) => { window.__pseDrag = payload; e.dataTransfer.setData('text/plain', 'pse'); e.dataTransfer.effectAllowed = 'copy'; };
const endDrag = () => { window.__pseDrag = null; };

function ElementsPanel() {
  const add = useStore((s) => s.addElement);
  const std = useStore((s) => currentPageIndex(s) >= 0);
  const groups = [...new Set(ELEMENTS.map((e) => e.group))];
  return (
    <div className="panel-pad">
      {!std && <div className="note">Elements can only be added to regular pages. Open one from the page menu.</div>}
      <p className="hint">Drag onto the canvas, or click to add after your selection. Drop into a container to nest.</p>
      {groups.map((g) => (
        <div key={g}>
          <h4 className="grp">{g}</h4>
          <div className="tiles">
            {ELEMENTS.map((e) => e.group === g && (
              <button type="button" key={e.type} className="tile" draggable onDragStart={(ev) => setDrag(ev, { kind: 'element', type: e.type })} onDragEnd={endDrag} onClick={() => add(e.type)} title={`Add ${e.label}`} data-testid={`el-${e.type}`}>
                <span className="tile-ico">{e.icon}</span><span>{e.label}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function SectionsPanel() {
  const add = useStore((s) => s.addSectionTemplate), lib = useStore((s) => s.site.library.sections), ins = useStore((s) => s.insertFromLibrary), del = useStore((s) => s.deleteLibrary);
  const std = useStore((s) => currentPageIndex(s) >= 0);
  const typed = SECTIONS.filter((s) => s.typed), custom = SECTIONS.filter((s) => !s.typed);
  const Item = ({ s }) => (
    <button type="button" className="listitem" draggable onDragStart={(e) => setDrag(e, { kind: 'section', key: s.key })} onDragEnd={endDrag} onClick={() => add(s.key)} data-testid={`sec-${s.key}`}>
      <Icon n="layout" /><span><strong>{s.label}</strong><small>{s.desc}</small></span><Icon n="plus" size={14} />
    </button>
  );
  return (
    <div className="panel-pad">
      {!std && <div className="note">Open a regular page to add sections.</div>}
      <h4 className="grp">Portfolio sections</h4>
      {typed.map((s) => <Item key={s.key} s={s} />)}
      <h4 className="grp">Free-form sections</h4>
      {custom.map((s) => <Item key={s.key} s={s} />)}
      <h4 className="grp">My library</h4>
      {!lib.length && <p className="hint">Select a section and use “Save to library” in the inspector to reuse it on any page.</p>}
      {lib.map((l) => (
        <div key={l.id} className="listitem static" draggable onDragStart={(e) => setDrag(e, { kind: 'library', id: l.id })} onDragEnd={endDrag}>
          <Icon n="folder" /><span><strong>{l.name}</strong><small>{l.section.type}</small></span>
          <IconBtn n="plus" title="Insert" onClick={() => ins(l.id)} /><IconBtn n="trash" title="Remove from library" danger onClick={() => del(l.id)} />
        </div>
      ))}
    </div>
  );
}

function LayerRow({ item, depth, expanded, toggle, selected, ancestors, drag, setDrag: setD }) {
  const select = useStore((s) => s.selectAndShow), hide = useStore((s) => s.toggleHidden), moveRel = useStore((s) => s.moveRelative);
  const [zone, setZone] = useState(null);
  const has = item.children.length > 0;
  const isOpen = expanded[item.id] ?? (depth < 2 || ancestors.has(item.id));
  const icon = item.kind === 'section' ? 'layout' : item.kind === 'node' ? 'box' : item.kind === 'chrome' ? 'settings' : 'type';
  const where = (e) => { const r = e.currentTarget.getBoundingClientRect(), y = (e.clientY - r.top) / r.height; return y < 0.28 ? 'before' : y > 0.72 ? 'after' : item.drop ? 'inside' : y < 0.5 ? 'before' : 'after'; };
  return (
    <>
      <div className={`layer${selected === item.id ? ' sel' : ''}${item.hidden ? ' off' : ''}${zone ? ` z-${zone}` : ''}`} style={{ paddingLeft: 6 + depth * 14 }}
        draggable={item.movable} onDragStart={(e) => { if (!item.movable) return; window.__pseDrag = { kind: 'move', id: item.id }; e.dataTransfer.setData('text/plain', 'pse'); setD(item.id); }} onDragEnd={() => { window.__pseDrag = null; setD(null); setZone(null); }}
        onDragOver={(e) => { const p = window.__pseDrag; if (p?.kind === 'move' && p.id !== item.id) { e.preventDefault(); setZone(where(e)); } }} onDragLeave={() => setZone(null)}
        onDrop={(e) => { const p = window.__pseDrag; if (p?.kind === 'move') { e.preventDefault(); moveRel(p.id, item.id, where(e)); } setZone(null); window.__pseDrag = null; }}
        onClick={() => select(item.id)} data-layer={item.id}>
        <span className="lchev" onClick={(e) => { e.stopPropagation(); has && toggle(item.id, !isOpen); }}>{has ? <Icon n={isOpen ? 'down' : 'right'} size={12} /> : null}</span>
        <Icon n={icon} size={13} /><span className="lname">{item.label}</span>
        {item.kind === 'section' || item.kind === 'node' ? <button type="button" className="leye" title={item.hidden ? 'Show' : 'Hide'} onClick={(e) => { e.stopPropagation(); hide(item.id); }}><Icon n={item.hidden ? 'eyeOff' : 'eye'} size={13} /></button> : null}
      </div>
      {has && isOpen && item.children.map((c) => <LayerRow key={c.id} item={c} depth={depth + 1} expanded={expanded} toggle={toggle} selected={selected} ancestors={ancestors} drag={drag} setDrag={setD} />)}
    </>
  );
}

function LayersPanel() {
  const layers = useStore((s) => s.layers), selected = useStore((s) => s.selected);
  const [expanded, setExpanded] = useState({}), [drag, setDrag] = useState(null);
  const ancestors = useMemo(() => {
    const set = new Set();
    const find = (list, path) => { for (const n of list) { if (n.id === selected) { path.forEach((p) => set.add(p)); return true; } if (find(n.children, [...path, n.id])) return true; } return false; };
    if (selected) find(layers, []);
    return set;
  }, [layers, selected]);
  if (!layers.length) return <Empty icon="layers" title="No layers yet">Everything on the current page appears here, in order.</Empty>;
  return (
    <div className="layers">
      <p className="hint pad">Click to select. Drag sections and elements to reorder; drop on the middle of a container to put it inside.</p>
      {layers.map((l) => <LayerRow key={l.id} item={l} depth={0} expanded={expanded} toggle={(id, v) => setExpanded((e) => ({ ...e, [id]: v }))} selected={selected} ancestors={ancestors} drag={drag} setDrag={setDrag} />)}
    </div>
  );
}

const TABS = [['elements', 'Elements', 'box'], ['sections', 'Sections', 'layout'], ['layers', 'Layers', 'layers'], ['pages', 'Pages', 'file'], ['media', 'Media', 'image'], ['design', 'Design', 'palette']];
export default function LeftPanel() {
  const tab = useStore((s) => s.leftTab), set = useStore((s) => s.setLeftTab), w = useStore((s) => s.leftW), setW = useStore((s) => s.setPanelW), open = useStore((s) => s.leftOpen);
  if (!open) return null;
  return (
    <aside className="left" style={{ width: w }}>
      <Resizer side="left" width={w} min={PANEL_LIMITS.left[0]} max={PANEL_LIMITS.left[1]} onChange={(v) => setW('left', v)} onReset={() => setW('left', PANEL_LIMITS.left[2])} />
      <nav className="railtabs" role="tablist">{TABS.map(([k, l, i]) => <button type="button" role="tab" aria-selected={tab === k} key={k} className={tab === k ? 'on' : ''} onClick={() => set(k)} title={l} data-testid={`tab-${k}`}><Icon n={i} size={18} /><span>{l}</span></button>)}</nav>
      <div className="panel-scroll">
        {tab === 'elements' && <ElementsPanel />}
        {tab === 'sections' && <SectionsPanel />}
        {tab === 'layers' && <LayersPanel />}
        {tab === 'pages' && <PagesPanel />}
        {tab === 'media' && <MediaPanel />}
        {tab === 'design' && <DesignPanel />}
      </div>
    </aside>
  );
}
