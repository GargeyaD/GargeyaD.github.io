import React from 'react';
import { useStore } from './store.js';
import { IconBtn, Btn, Icon, Seg, Select, Toggle } from './ui.jsx';
import { isDemo } from './api.js';

const STATE = { saved: 'All changes saved', dirty: 'Unsaved changes', saving: 'Saving…', error: 'Save failed' };

export default function TopBar() {
  const s = useStore();
  const { site, pageKey, bp, zoom, mode, saveState, past, future } = s;
  const pages = [{ label: 'Pages', options: site.pages.map((p) => ({ value: `page:${p.id}`, label: p.title })) },
    ...site.categories.filter((c) => c.projects.length).map((c) => ({ label: `Projects · ${c.label}`, options: c.projects.map((p) => ({ value: `project:${p.id}`, label: p.title + (p.hidden ? ' (draft)' : '') })) }))];
  return (
    <header className="topbar">
      <div className="brandmark"><Icon n="layout" size={18} /><strong>Portfolio Studio</strong>{isDemo && <em className="demo">demo</em>}</div>
      <div className="tb-group"><Select value={pageKey} onChange={(v) => s.setPage(v)} options={pages} aria-label="Page" data-testid="page-select" /></div>
      <div className="tb-group"><Seg value={bp} onChange={s.setBp} options={[{ value: 'base', icon: 'desktop', title: 'Desktop' }, { value: 'tablet', icon: 'tablet', title: 'Tablet' }, { value: 'mobile', icon: 'phone', title: 'Mobile' }]} />
        <select className="inp zoom" value={zoom} onChange={(e) => s.setZoom(e.target.value)} aria-label="Zoom"><option value="fit">Fit</option><option value="50">50%</option><option value="75">75%</option><option value="100">100%</option></select></div>
      {mode === 'edit' && <div className="tb-group"><IconBtn n="sidebarL" title={s.leftOpen ? 'Hide left panel' : 'Show left panel'} active={s.leftOpen} onClick={() => s.togglePanel('left')} data-testid="toggle-left" /><IconBtn n="sidebarR" title={s.rightOpen ? 'Hide inspector' : 'Show inspector'} active={s.rightOpen} onClick={() => s.togglePanel('right')} data-testid="toggle-right" /></div>}
      <div className="tb-group"><Seg value={mode} onChange={s.setMode} options={[{ value: 'edit', label: 'Edit' }, { value: 'preview', label: 'Preview' }]} /></div>
      <span className="grow" />
      <div className="tb-group"><IconBtn n="undo" title="Undo (Ctrl+Z)" disabled={!past.length} onClick={s.undo} data-testid="undo" /><IconBtn n="redo" title="Redo (Ctrl+Shift+Z)" disabled={!future.length} onClick={s.redo} /></div>
      <span className={`savestate ${saveState}`} data-testid="savestate">{STATE[saveState]}</span>
      <Toggle value={s.autosave} onChange={s.setAutosave} label="Auto" />
      <Btn icon="save" onClick={() => s.save().then((ok) => ok && s.toast('Saved'))} disabled={saveState === 'saved' || saveState === 'saving'} data-testid="save-btn">Save</Btn>
      <IconBtn n="history" title="Saved versions" onClick={() => s.openModal({ type: 'history' })} />
      <IconBtn n="help" title="Help & shortcuts" onClick={() => s.openModal({ type: 'help' })} />
      <Btn kind="primary" icon="rocket" onClick={() => s.openModal({ type: 'publish' })} data-testid="publish-open">Publish</Btn>
    </header>
  );
}
