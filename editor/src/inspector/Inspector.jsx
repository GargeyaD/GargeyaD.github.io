import React from 'react';
import { useStore, PANEL_LIMITS } from '../store.js';
import { locate } from '../lib/locate.js';
import { findAnyNode } from '../lib/ops.js';
import { IconBtn, Icon, Resizer } from '../ui.jsx';
import Content from './Content.jsx';
import Style from './Style.jsx';
import Animation from './Animation.jsx';

const KIND_LABEL = { chrome: 'Site chrome', section: 'Section', sectionPart: 'Section part', node: 'Element', nodePart: 'Element part', project: 'Project', projectPart: 'Project part', block: 'Content block', pageSub: 'Page part' };

export default function Inspector() {
  const s = useStore();
  const { site, selected: id, selInfo: info, rightTab: tab, rightW, setPanelW } = s;
  const loc = id ? locate(site, id) : null;
  const hasTarget = !!(id && loc);
  const label = info?.id === id && info.label ? info.label : loc?.section?.name || loc?.node?.name || id;
  const isSec = loc?.kind === 'section', isNode = loc?.kind === 'node';
  const hidden = isSec ? !loc.section.visible : isNode ? !!loc.node.hidden : site.styles[id]?.base?.display === 'none';
  const parentOf = () => {
    if (isNode) { const f = findAnyNode(site, id); return f?.parent?.id || f?.section.id; }
    if (loc?.kind === 'projectPart' || loc?.kind === 'block') return `project.${loc.pid}`;
    return id.includes('.') ? id.slice(0, id.lastIndexOf('.')) : null;
  };
  const TABS = hasTarget ? [['content', 'Content'], ['style', 'Style'], ['anim', 'Animation']] : [['content', 'Page']];
  const t = hasTarget ? tab : 'content';
  const hasAnim = hasTarget && site.animations[id];
  return (
    <aside className="right" style={{ width: rightW }}>
      <Resizer side="right" width={rightW} min={PANEL_LIMITS.right[0]} max={PANEL_LIMITS.right[1]} onChange={(v) => setPanelW('right', v)} onReset={() => setPanelW('right', PANEL_LIMITS.right[2])} />
      {hasTarget && (
        <header className="insp-head">
          <div className="insp-title"><small>{KIND_LABEL[loc.kind] || 'Element'}</small><strong title={id}>{label}</strong></div>
          <div className="insp-actions">
            {(isSec || isNode) && <IconBtn n="up" title="Move up (Alt+↑)" onClick={() => (isSec ? s.moveSectionTo(id, loc.si - 1) : s.moveRelative(id, siblingId(site, loc, -1), 'before'))} />}
            {(isSec || isNode) && <IconBtn n="down" title="Move down (Alt+↓)" onClick={() => (isSec ? s.moveSectionTo(id, loc.si + 2) : s.moveRelative(id, siblingId(site, loc, 1), 'after'))} />}
            {(isSec || isNode) && <IconBtn n="copy" title="Duplicate (Ctrl+D)" onClick={() => (isSec ? s.duplicateSection(id) : s.duplicateNode(id))} />}
            {loc.kind !== 'chrome' && <IconBtn n={hidden ? 'eyeOff' : 'eye'} title={hidden ? 'Show' : 'Hide'} active={hidden} onClick={() => s.toggleHidden(id)} />}
            {parentOf() && <IconBtn n="left" title="Select parent" onClick={() => s.selectAndShow(parentOf())} />}
            {(isSec || isNode) && <IconBtn n="trash" danger title="Delete (Del)" onClick={() => (isSec ? s.removeSection(id) : s.removeNode(id))} />}
          </div>
        </header>
      )}
      {hasTarget && hidden && <div className="note">This item is hidden. Show it with the eye icon to see it on the canvas.</div>}
      <nav className="tabs" role="tablist">{TABS.map(([k, l]) => <button type="button" key={k} role="tab" aria-selected={t === k} className={t === k ? 'on' : ''} onClick={() => s.setRightTab(k)} data-testid={`rtab-${k}`}>{l}{k === 'anim' && hasAnim ? <i className="dot" /> : null}</button>)}</nav>
      <div className="panel-scroll" key={`${id}:${t}`}>
        {t === 'content' && <Content id={id} loc={loc} info={info} />}
        {t === 'style' && hasTarget && <Style id={id} />}
        {t === 'anim' && hasTarget && <Animation id={id} />}
      </div>
    </aside>
  );
}

function siblingId(site, loc, dir) {
  const sec = site.pages[loc.pi].sections[loc.si];
  const find = (nodes) => { for (const n of nodes) { if (n.id === loc.node.id) return nodes; if (n.children) { const r = find(n.children); if (r) return r; } } return null; };
  const sibs = find(sec.children || []) || [];
  const i = sibs.findIndex((n) => n.id === loc.node.id);
  return sibs[Math.max(0, Math.min(sibs.length - 1, i + dir))]?.id ?? loc.node.id;
}
