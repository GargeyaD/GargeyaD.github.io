import React, { useEffect, useState } from 'react';
import { useStore } from './store.js';
import { api, isDemo } from './api.js';
import { Modal, Btn, Icon, Text, Toggle } from './ui.jsx';
import { AssetPickerModal } from './panels/Assets.jsx';

function Prompt({ modal }) {
  const close = useStore((s) => s.closeModal);
  const [v, setV] = useState(modal.value || '');
  const ok = () => { if (v.trim()) { modal.onOk(v.trim()); close(); } };
  return (
    <Modal title={modal.title} onClose={close} footer={<><span className="grow" /><Btn onClick={close}>Cancel</Btn><Btn kind="primary" onClick={ok}>Save</Btn></>}>
      <input className="inp" autoFocus value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && ok()} onFocus={(e) => e.target.select()} data-testid="prompt-input" />
    </Modal>
  );
}

function Confirm({ modal }) {
  const close = useStore((s) => s.closeModal);
  return (
    <Modal title={modal.title} onClose={close} footer={<><span className="grow" /><Btn onClick={close}>Cancel</Btn><Btn kind={modal.danger ? 'danger solid' : 'primary'} onClick={() => { modal.onOk(); close(); }}>{modal.ok || 'OK'}</Btn></>}>
      <p>{modal.body}</p>
    </Modal>
  );
}

function History() {
  const close = useStore((s) => s.closeModal), replace = useStore((s) => s.replaceSite), toast = useStore((s) => s.toast);
  const [list, setList] = useState(null);
  useEffect(() => { api.listBackups().then(setList).catch(() => setList([])); }, []);
  const restore = async (b) => { try { replace(await api.loadBackup(b.name), `Restored ${new Date(b.mtime).toLocaleString()} — Ctrl+Z undoes this`); close(); } catch (e) { toast(e.message, 'error'); } };
  return (
    <Modal title="Saved versions" onClose={close}>
      <p className="hint">A copy of your site is kept each time you save (the last 40). Restoring puts it in the editor; save to keep it.</p>
      {list == null ? <p>Loading…</p> : !list.length ? <p>No versions yet. They appear after you save.</p> : (
        <div className="histlist">{list.map((b) => <div key={b.name} className="listitem static"><Icon n="history" /><span><strong>{new Date(b.mtime).toLocaleString()}</strong><small>{b.name}</small></span><Btn small onClick={() => restore(b)}>Restore</Btn></div>)}</div>
      )}
    </Modal>
  );
}

function Publish() {
  const close = useStore((s) => s.closeModal), save = useStore((s) => s.save), site = useStore((s) => s.site), set = useStore((s) => s.setPath);
  const [st, setSt] = useState(null), [busy, setBusy] = useState(''), [out, setOut] = useState(null), [err, setErr] = useState('');
  const refresh = () => api.publishStatus().then(setSt).catch((e) => setErr(e.message));
  useEffect(() => { refresh(); }, []);
  const run = async (kind) => {
    setBusy(kind); setErr(''); setOut(null);
    try {
      if (!(await save())) throw new Error('Fix the save problem first (see the message at the top).');
      if (kind === 'build') { const r = await api.build(); setOut({ kind, ...r }); }
      else { const r = await api.publish({ commitSource: site.publish.commitSource }); setOut({ kind, ...r }); if (!r.ok) setErr(r.error); }
    } catch (e) { setErr(e.message); } finally { setBusy(''); refresh(); }
  };
  const gitOk = st?.git && st?.repo && st?.hasRemote;
  return (
    <Modal title="Build & publish" wide onClose={close} footer={<><span className="grow" /><Btn onClick={close}>Close</Btn></>}>
      {isDemo && <div className="note">This is the hosted demo: it previews the editor only. Building and publishing need the local app (<code>npm start</code>).</div>}
      <ol className="steps">
        <li><strong>Build</strong> turns your content into the static site in <code>dist/</code> so you can check it exactly as visitors will see it.
          <div className="bar"><Btn icon="play" onClick={() => run('build')} disabled={!!busy || isDemo} data-testid="build-btn">{busy === 'build' ? 'Building…' : 'Save & build'}</Btn>
            {out?.kind === 'build' && out.ok && <a className="btn" href={out.url} target="_blank" rel="noreferrer"><Icon n="external" size={14} />Open built site</a>}</div>
          {out?.kind === 'build' && out.ok && <p className="ok">Built {out.pages} pages.{out.warnings?.length ? ` ${out.warnings.length} warning(s):` : ''}</p>}
          {out?.warnings?.map((w, i) => <p key={i} className="warn">⚠ {w}</p>)}
        </li>
        <li><strong>Publish</strong> pushes the built site to the <code>{site.publish.branch}</code> branch of your GitHub repository, using your own git sign-in. No passwords or tokens are ever stored in the project or the site.
          {st && (
            <ul className="checks">
              <li className={st.git ? 'ok' : 'bad'}>Git installed</li>
              <li className={st.repo ? 'ok' : 'bad'}>This folder is a git repository</li>
              <li className={st.hasRemote ? 'ok' : 'bad'}>GitHub remote “origin”{st.remote ? `: ${st.remote}` : ''}</li>
              {st.pagesUrl && <li className="info">Live address: {st.pagesUrl}</li>}
            </ul>
          )}
          {st && !gitOk && !isDemo && <div className="note">First-time setup: create an empty repository on GitHub, then in this folder run <code>git init</code> and <code>git remote add origin &lt;repository URL&gt;</code>. Sign in to GitHub on this computer once (for example with <code>gh auth login</code>). In the repository settings, set Pages to serve the <code>{site.publish.branch}</code> branch.</div>}
          <div className="bar"><Btn kind="primary" icon="rocket" onClick={() => run('publish')} disabled={!!busy || !gitOk || isDemo} data-testid="publish-btn">{busy === 'publish' ? 'Publishing…' : 'Publish to GitHub'}</Btn></div>
          {out?.kind === 'publish' && out.ok && <p className="ok">Published! {out.url && <a href={out.url} target="_blank" rel="noreferrer">{out.url}</a>} <small>(GitHub can take a minute to update.)</small></p>}
          {out?.kind === 'publish' && out.log?.length > 0 && <pre className="log">{out.log.join('\n')}</pre>}
        </li>
      </ol>
      {err && <pre className="log error">{err}</pre>}
    </Modal>
  );
}

function Help() {
  const close = useStore((s) => s.closeModal);
  const K = ({ k, d }) => <tr><td><kbd>{k}</kbd></td><td>{d}</td></tr>;
  return (
    <Modal title="How to use the editor" onClose={close}>
      <ol className="steps"><li>Click anything on the canvas to select it. Edit its content, style and animation on the right.</li><li>Double-click text to type directly on the page.</li><li>Drag elements and sections from the left, or drag the blue label of a selected item to move it.</li><li>Switch Desktop / Tablet / Mobile at the top. Style changes made on Tablet or Mobile only apply at that size.</li><li>Press Preview to see animations as visitors will. Save, then Publish.</li></ol>
      <table className="keys"><tbody>
        <K k="Ctrl/⌘ S" d="Save" /><K k="Ctrl/⌘ Z" d="Undo" /><K k="Ctrl/⌘ ⇧ Z" d="Redo" /><K k="Ctrl/⌘ D" d="Duplicate selection" />
        <K k="Delete" d="Delete selected section / element" /><K k="Alt ↑ / ↓" d="Move up / down" /><K k="Enter" d="Edit selected text" /><K k="Esc" d="Deselect / cancel typing" />
      </tbody></table>
    </Modal>
  );
}

export default function Modals() {
  const m = useStore((s) => s.modal);
  if (!m) return null;
  return { prompt: <Prompt modal={m} />, confirm: <Confirm modal={m} />, assets: <AssetPickerModal modal={m} />, history: <History />, publish: <Publish />, help: <Help /> }[m.type] || null;
}
