import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useStore } from '../store.js';
import { canvasApi } from './canvasApi.js';
import { api, isDemo } from '../api.js';
import { renderParts, siteCss, keyForHref } from '../../../shared/render.js';
import { googleFontUrls } from '../../../shared/fonts.js';
import { BREAKPOINTS } from '../../../shared/styles.js';
import { handleKey } from '../shortcuts.js';
import baseCss from '../../../shared/site.css?raw';
import runtimeSrc from '../../../runtime/runtime.js?raw';
import bridgeSrc from './bridge.iife.js?raw';

const EDITOR_CSS = `
html{scroll-behavior:auto!important}
[data-hidden]{display:none!important}
#pse-ui{position:fixed;inset:0;pointer-events:none;z-index:2147483000;font:600 11px/1 system-ui,-apple-system,sans-serif}
.pse-ov{position:fixed;left:0;top:0;display:none;pointer-events:none;box-sizing:border-box}
.pse-hover{outline:1px dashed #6aa0ff;background:rgba(106,160,255,.08)}
.pse-sel{outline:2px solid #4f8cff;box-shadow:0 0 0 1px rgba(255,255,255,.25)}
.pse-chip{position:fixed;left:0;top:0;display:none;align-items:center;gap:6px;height:22px;padding:0 9px;background:#4f8cff;color:#fff;border-radius:5px 5px 0 0;pointer-events:auto;cursor:grab;transform-origin:0 100%;white-space:nowrap;user-select:none}
.pse-chip.nomove{cursor:default}.pse-chip.nomove .pse-grip{display:none}
.pse-dropbox{outline:2px dashed #ffb020;background:rgba(255,176,32,.07)}
.pse-dropline{background:#ffb020;border-radius:2px;box-shadow:0 0 0 1px rgba(0,0,0,.3)}
.pse-editing{outline:2px solid #ffb020!important;outline-offset:3px;cursor:text;caret-color:#ffb020;user-select:text;-webkit-user-select:text}
.pse-empty{display:grid;place-items:center;min-height:120px;border:1px dashed var(--line);color:var(--muted);font-size:13px;padding:20px;text-align:center}
.pse-inner:empty{min-height:150px;display:grid;place-items:center;border:1px dashed var(--line);margin-top:20px;margin-bottom:20px}
.pse-inner:empty::before{content:'Empty section — drag elements here or click an element in the left panel';color:var(--muted);font-size:13px;padding:20px;text-align:center}
.pse-container:empty,.pse-card:empty{min-height:80px;border:1px dashed var(--line);display:grid;place-items:center}
.pse-container:empty::before,.pse-card:empty::before{content:'Drop elements here';color:var(--muted);font-size:12px}
`;

const escScript = (s) => s.replace(/<\/script/gi, '<\\/script');
const srcdoc = (mode) => `<!DOCTYPE html><html class="pse-js"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><base href="/preview/">
<style id="pse-css"></style><div id="pse-fonts" hidden></div>${mode === 'edit' ? `<style id="pse-editor-css">${EDITOR_CSS}</style>` : ''}
</head><body><div id="pse-root"></div>
<script>window.__PSE_MODE=${JSON.stringify(mode === 'edit' ? 'edit' : 'live')};window.__PSE_BASE='/preview/';</script>
<script>${escScript(runtimeSrc)}</script>
<script>${escScript(bridgeSrc)}</script>
</body></html>`;

// demo mode keeps uploads in memory as data URLs: swap asset paths for them
const fixAssets = (s) => (!isDemo ? s : s
  .replace(/(["'(])\.\/assets\/([^"')\s]+)/g, (m, q, p) => q + (api.assetUrl(decodeURIComponent(p)) || m.slice(1)))
  .replace(/url\((["']?)assets\/([^)"']+)\1\)/g, (m, q, p) => { const u = api.assetUrl(decodeURIComponent(p)); return u ? `url("${u}")` : m; }));

export default function Canvas() {
  const frame = useRef(null), stage = useRef(null), ready = useRef(false), pending = useRef(false), lastKey = useRef(null), lastFonts = useRef('');
  const [box, setBox] = useState({ w: 800, h: 600 });
  const mode = useStore((s) => s.mode), bp = useStore((s) => s.bp), zoom = useStore((s) => s.zoom);
  const loadError = useStore((s) => s.loadError);
  const [renderError, setRenderError] = useState(null);

  const render = useCallback(() => {
    const win = frame.current?.contentWindow;
    if (!win || !ready.current) return;
    const doc = win.document, root = doc.getElementById('pse-root');
    if (!root) return;
    if (win.__pseBridge?.isEditing()) { pending.current = true; return; }
    pending.current = false;
    const { site, pageKey, mode: m } = useStore.getState();
    if (!site) return;
    let parts;
    try { parts = renderParts(site, pageKey, { editor: m === 'edit', root: './' }); setRenderError(null); } catch (e) { setRenderError(e.message); return; }
    const fonts = googleFontUrls(site.theme).map((u) => `<link rel="stylesheet" href="${u}">`).join('');
    if (fonts !== lastFonts.current) { lastFonts.current = fonts; doc.getElementById('pse-fonts').innerHTML = fonts; }
    doc.getElementById('pse-css').textContent = fixAssets(siteCss(site, baseCss));
    const sy = lastKey.current === pageKey ? win.scrollY : 0;
    root.innerHTML = fixAssets(parts.body);
    lastKey.current = pageKey;
    win.scrollTo(0, sy);
    try { win.PSE?.init(); } catch (e) { console.warn(e); }
    win.__pseBridge?.afterRender();
    useStore.setState((s) => ({ renderTick: (s.renderTick || 0) + 1 }));
  }, []);

  // ----- host API (called from inside the iframe) -----
  useEffect(() => {
    const S = () => useStore.getState();
    window.__pseHost = {
      select(id, info, silent) {
        if (silent) { if (S().selected === id) useStore.setState({ selInfo: info }); return; }
        if (!id) { useStore.setState({ selected: null, selInfo: null }); return; }
        useStore.setState({ selected: id, selInfo: info });
      },
      layers: (l) => S().setLayers(l),
      edit: (path, value) => S().setPath(path, value, false),
      rerender: () => render(),
      setEditing: (v) => { S().setEditing(v); if (!v && pending.current) setTimeout(render, 0); },
      key: (k) => handleKey(k, false),
      drop: (payload, target) => S().handleDrop(payload, target),
      navigate: (href) => { const r = keyForHref(S().site, href); if (r) { S().setPage(r.key); if (r.hash) setTimeout(() => frame.current?.contentWindow?.document.getElementById(r.hash)?.scrollIntoView(), 80); } },
      openProject: (pid) => S().setPage(`project:${pid}`),
    };
    canvasApi.current = {
      select: (id, o) => frame.current?.contentWindow?.__pseBridge?.select(id, o),
      play: (id) => frame.current?.contentWindow?.__pseBridge?.play(id) || 'none',
      computed: (id, props) => frame.current?.contentWindow?.__pseBridge?.computed(id, props) || {},
      commitEdit: () => frame.current?.contentWindow?.__pseBridge?.commitEdit(),
      scrollTo: (y) => frame.current?.contentWindow?.scrollTo(0, y),
    };
    return () => { delete window.__pseHost; canvasApi.current = null; };
  }, [render]);

  // ----- (re)render on any relevant store change -----
  useEffect(() => {
    let raf = 0;
    const unsub = useStore.subscribe((s, p) => {
      if (s.site !== p.site || s.pageKey !== p.pageKey) { cancelAnimationFrame(raf); raf = requestAnimationFrame(render); }
      if (s.selected !== p.selected) frame.current?.contentWindow?.__pseBridge?.select(s.selected, { scroll: false });
    });
    return () => { unsub(); cancelAnimationFrame(raf); };
  }, [render]);

  // ----- layout: scale the fixed-width iframe into the stage -----
  useEffect(() => {
    const el = stage.current; if (!el) return;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el); setBox({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);
  const vw = BREAKPOINTS[bp].width;
  const pad = 28;
  const scale = zoom === 'fit' ? Math.min(1, Math.max(0.2, (box.w - pad * 2) / vw)) : Number(zoom) / 100;
  const vh = Math.max(300, Math.round((box.h - pad * 2) / scale));
  useEffect(() => { try { frame.current?.contentDocument?.documentElement.style.setProperty('--pse-inv', String(1 / scale)); } catch {} }, [scale, mode]);
  useEffect(() => { setTimeout(() => frame.current?.contentWindow?.__pseBridge?.refresh(), 60); }, [bp, zoom, vw, vh]);

  const onLoad = () => { ready.current = true; lastKey.current = null; render(); try { frame.current.contentDocument.documentElement.style.setProperty('--pse-inv', String(1 / scale)); } catch {} };
  useEffect(() => { ready.current = false; }, [mode]);

  // keyboard events from the iframe's own document are forwarded by the bridge; this covers focus inside the iframe for preview mode
  useEffect(() => {
    const win = frame.current?.contentWindow; if (!win) return;
  }, [mode]);

  return (
    <div className="stage" ref={stage} onMouseDown={(e) => { if (e.target === e.currentTarget || e.target.classList.contains('stage-in')) useStore.getState().clearSelection(); }}>
      {loadError && <div className="banner error">Could not load site.json: {loadError}</div>}
      {renderError && <div className="banner error">Cannot render this page: {renderError}</div>}
      <div className="stage-in" style={{ width: vw * scale, height: vh * scale }}>
        <div className={`device ${bp}`} style={{ width: vw, height: vh, transform: `scale(${scale})` }}>
          <iframe key={mode} ref={frame} title="Site canvas" srcDoc={srcdoc(mode)} onLoad={onLoad} style={{ width: vw, height: vh }} />
        </div>
      </div>
      <div className="zoomtag">{Math.round(scale * 100)}% · {BREAKPOINTS[bp].label} {vw}px</div>
    </div>
  );
}
