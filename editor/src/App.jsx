import React, { useEffect } from 'react';
import { useStore } from './store.js';
import TopBar from './TopBar.jsx';
import LeftPanel from './panels/Left.jsx';
import Inspector from './inspector/Inspector.jsx';
import Canvas from './canvas/Canvas.jsx';
import Modals from './Modals.jsx';
import { handleKey } from './shortcuts.js';

export default function App() {
  const site = useStore((s) => s.site), loadError = useStore((s) => s.loadError), mode = useStore((s) => s.mode);
  const rightOpen = useStore((s) => s.rightOpen);
  const toasts = useStore((s) => s.toasts), saveState = useStore((s) => s.saveState), autosave = useStore((s) => s.autosave), siteRef = useStore((s) => s.site);

  useEffect(() => { useStore.getState().load(); }, []);
  useEffect(() => {
    const onKey = (e) => {
      const t = e.target, typing = t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable);
      if (handleKey({ key: e.key, ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey, alt: e.altKey }, typing)) e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    const warn = (e) => { if (useStore.getState().saveState === 'dirty' && !useStore.getState().autosave) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', warn);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('beforeunload', warn); };
  }, []);
  useEffect(() => {
    if (!autosave || saveState !== 'dirty') return;
    const t = setTimeout(() => useStore.getState().save(), 1500);
    return () => clearTimeout(t);
  }, [autosave, saveState, siteRef]);

  if (loadError) return <div className="fatal"><h2>Could not open your site</h2><pre>{loadError}</pre><p>Fix <code>content/site.json</code> (or restore a copy from <code>content/.backups</code>) and reload.</p></div>;
  if (!site) return <div className="fatal"><p>Loading…</p></div>;
  return (
    <div className={`app ${mode}`}>
      <TopBar />
      <div className="workspace">
        {mode === 'edit' && <LeftPanel />}
        <Canvas />
        {mode === 'edit' && rightOpen && <Inspector />}
      </div>
      <Modals />
      <div className="toasts" aria-live="polite">{toasts.map((t) => <div key={t.id} className={`toast ${t.kind}`}>{t.message}</div>)}</div>
    </div>
  );
}
