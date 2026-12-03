import React from 'react';
import { useStore } from '../store.js';
import { THEMES } from '../../../shared/defaults.js';
import { FONT_CATALOG } from '../../../shared/fonts.js';
import { Btn, IconBtn, Row, Color, Select, Accordion, Icon, THEME_TOKENS } from '../ui.jsx';
import { UploadButton } from './Assets.jsx';

export const fontOptions = (theme) => [
  ...(theme.customFonts?.length ? [{ label: 'Your fonts', options: theme.customFonts.map((f) => f.family) }] : []),
  ...['sans-serif', 'serif', 'monospace'].map((c) => ({ label: c === 'sans-serif' ? 'Sans-serif' : c === 'serif' ? 'Serif' : 'Monospace & pixel', options: FONT_CATALOG.filter((f) => f.cat === c).map((f) => f.name) })),
];

const Swatches = ({ colors }) => <span className="swrow">{['bg', 'bgAlt', 'ink', 'muted', 'accent'].map((k) => <i key={k} style={{ background: colors[k] }} />)}</span>;
const same = (a, b) => THEME_TOKENS.every(([k]) => a[k].toLowerCase() === b[k].toLowerCase());

export function DesignPanel() {
  const s = useStore();
  const { site } = s, th = site.theme;
  const all = [...THEMES, ...site.themes.map((t) => ({ ...t, user: true }))];
  const ask = (title, value, onOk) => s.openModal({ type: 'prompt', title, value, onOk });
  const usage = (name) => Object.values(site.styles).filter((x) => x.preset === name).length;
  const fontUpload = async (files) => {
    const f = files?.[0]; if (!f) return;
    const family = f.name.replace(/\.[^.]+$/, '').replace(/[^A-Za-z0-9 _-]+/g, ' ').trim().slice(0, 50) || 'Custom Font';
    s.addCustomFont(family, f.path);
    s.toast(`Added font “${family}”. Pick it below.`);
  };
  return (
    <div className="panel-pad">
      <Accordion title="Themes" defaultOpen id="themes" right={<Btn small icon="plus" onClick={(e) => { e.stopPropagation(); ask('Name this theme', 'My theme', (n) => s.saveThemeAs(n)); }}>Save current</Btn>}>
        <div className="themes">
          {all.map((t) => (
            <div key={t.name} className={`theme${same(t.colors, th.colors) && t.fonts.display === th.fonts.display ? ' on' : ''}`}>
              <button type="button" onClick={() => s.applyTheme(t)} data-testid={`theme-${t.name}`}>
                <Swatches colors={t.colors} /><strong>{t.name}</strong><small>{t.fonts.display} / {t.fonts.body}</small>
              </button>
              {t.user && <IconBtn n="trash" danger title="Delete theme" onClick={() => s.deleteTheme(t.name)} />}
            </div>
          ))}
        </div>
      </Accordion>
      <Accordion title="Colours" defaultOpen id="colors">
        {THEME_TOKENS.map(([k, l]) => <Row key={k} label={l}><Color hex value={th.colors[k]} onChange={(v) => /^#[0-9a-f]{3,8}$/i.test(v) && s.setPath(`theme.colors.${k}`, v)} /></Row>)}
        <p className="hint">Anything styled with a theme colour (shown as swatches in the Style tab) follows these automatically.</p>
      </Accordion>
      <Accordion title="Fonts" defaultOpen id="fonts">
        <Row label="Headings"><Select value={th.fonts.display} onChange={(v) => s.setPath('theme.fonts.display', v, false)} options={fontOptions(th)} /></Row>
        <Row label="Body text"><Select value={th.fonts.body} onChange={(v) => s.setPath('theme.fonts.body', v, false)} options={fontOptions(th)} /></Row>
        <div className="fontprev" style={{ fontFamily: `'${th.fonts.display}'` }}>The quick brown fox</div>
        <div className="fontprev body" style={{ fontFamily: `'${th.fonts.body}'` }}>Combat systems, AI and narrative design.</div>
        <div className="bar"><UploadButton label="Upload font" folder="fonts" accept=".woff2,.woff,.ttf,.otf" small onDone={fontUpload} /></div>
        {th.customFonts.map((f) => <div key={f.family} className="listitem static"><Icon n="type" /><span><strong>{f.family}</strong><small>{f.src}</small></span></div>)}
      </Accordion>
      <Accordion title="Saved style presets" count={Object.keys(site.presets).length} id="presets">
        {!Object.keys(site.presets).length && <p className="hint">Style something, then use “Save as preset” in the Style tab to reuse it.</p>}
        {Object.keys(site.presets).map((n) => <div key={n} className="listitem static"><Icon n="palette" /><span><strong>{n}</strong><small>used on {usage(n)} item{usage(n) === 1 ? '' : 's'}</small></span><IconBtn n="trash" danger title="Delete preset" onClick={() => s.deletePreset(n)} /></div>)}
      </Accordion>
    </div>
  );
}
