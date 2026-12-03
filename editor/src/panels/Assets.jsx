import React, { useRef, useState } from 'react';
import { useStore } from '../store.js';
import { api } from '../api.js';
import { Btn, IconBtn, Icon, Modal, Row, Text, Empty } from '../ui.jsx';

export const kindOf = (ext) => (['png', 'jpg', 'jpeg', 'webp', 'avif', 'gif', 'svg'].includes(ext) ? 'image' : ['mp4', 'webm'].includes(ext) ? 'video' : ext === 'json' ? 'lottie' : ['woff', 'woff2', 'ttf', 'otf'].includes(ext) ? 'font' : 'other');
const fmt = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export function Thumb({ a, big }) {
  const k = kindOf(a.ext), url = api.assetUrl(a.path);
  if (k === 'image') return <img src={url} alt="" loading="lazy" />;
  if (k === 'video') return <video src={url} muted preload="metadata" />;
  return <div className="thumb-ico"><Icon n={k === 'lottie' ? 'zap' : k === 'font' ? 'type' : 'file'} size={big ? 30 : 22} /><span>{a.ext}</span></div>;
}

export function UploadButton({ folder = 'auto', label = 'Upload', accept, small, onDone }) {
  const ref = useRef(null);
  const upload = useStore((s) => s.uploadFiles);
  return (
    <>
      <input ref={ref} type="file" multiple hidden accept={accept} onChange={async (e) => { const r = await upload([...e.target.files], folder); e.target.value = ''; onDone?.(r); }} />
      <Btn icon="upload" small={small} kind="primary" onClick={() => ref.current.click()}>{label}</Btn>
    </>
  );
}

/** Drop zone + grid. `pick` makes tiles selectable (used by the picker modal). */
export function AssetGrid({ filter, pick, selectedPath, folder }) {
  const assets = useStore((s) => s.assets), upload = useStore((s) => s.uploadFiles);
  const [over, setOver] = useState(false);
  const list = assets.filter((a) => (!filter || filter.includes(kindOf(a.ext))) && (!folder || folder === 'all' || a.folder === folder));
  return (
    <div className={`dropzone${over ? ' over' : ''}`}
      onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true); } }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { if (e.dataTransfer.files.length) { e.preventDefault(); setOver(false); upload([...e.dataTransfer.files]); } }}>
      {!list.length ? <Empty icon="image" title="Nothing here yet">Drop files here or use Upload. Images, GIFs, videos, SVG, Lottie (.json) and fonts are supported.</Empty> : (
        <div className="assetgrid">
          {list.map((a) => (
            <button type="button" key={a.path} className={`asset${selectedPath === a.path ? ' on' : ''}`} onClick={() => pick?.(a)} title={a.path}>
              <div className="asset-th"><Thumb a={a} /></div><span className="asset-name">{a.name}</span><span className="asset-meta">{fmt(a.size)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Field that stores an asset path (or, optionally, a URL such as a YouTube link). */
export function AssetField({ value, onChange, filter = ['image'], allowUrl, placeholder = 'Choose file…' }) {
  const open = useStore((s) => s.openModal);
  const url = value && !/^https?:/.test(value) ? api.assetUrl(value) : '';
  const k = value && kindOf(value.split('.').pop().toLowerCase());
  return (
    <div className="assetfield">
      <button type="button" className="afpick" onClick={() => open({ type: 'assets', filter, value, onPick: (p) => onChange(p) })}>
        <span className="afth">{url && k === 'image' ? <img src={url} alt="" /> : <Icon n={filter.includes('video') ? 'film' : 'image'} size={16} />}</span>
        <span className="afname">{value ? value.replace(/^.*\//, '') : placeholder}</span>
      </button>
      {value ? <IconBtn n="x" title="Clear" onClick={() => onChange('')} /> : null}
      {allowUrl && <input className="inp afurl" placeholder="…or paste a YouTube / Vimeo link" value={/^https?:/.test(value || '') ? value : ''} onChange={(e) => onChange(e.target.value.trim())} />}
    </div>
  );
}

export function AssetPickerModal({ modal }) {
  const close = useStore((s) => s.closeModal);
  const [folder, setFolder] = useState('all');
  const assets = useStore((s) => s.assets);
  const folders = ['all', ...new Set(assets.map((a) => a.folder))];
  return (
    <Modal title="Choose a file" wide onClose={close} footer={<><UploadButton label="Upload new" onDone={(r) => r?.[0] && (modal.onPick(r[0].path), close())} />{modal.value && <Btn onClick={() => { modal.onPick(''); close(); }}>Remove</Btn>}<span className="grow" /><Btn onClick={close}>Cancel</Btn></>}>
      <div className="chips">{folders.map((f) => <button type="button" key={f} className={`chip${folder === f ? ' on' : ''}`} onClick={() => setFolder(f)}>{f}</button>)}</div>
      <AssetGrid filter={modal.filter} folder={folder} selectedPath={modal.value} pick={(a) => { modal.onPick(a.path); close(); }} />
    </Modal>
  );
}

export function MediaPanel() {
  const assets = useStore((s) => s.assets), media = useStore((s) => s.site.media), setMedia = useStore((s) => s.setMedia), del = useStore((s) => s.deleteAsset), openModal = useStore((s) => s.openModal);
  const [folder, setFolder] = useState('all'), [sel, setSel] = useState(null);
  const folders = ['all', ...new Set(assets.map((a) => a.folder))];
  const a = assets.find((x) => x.path === sel);
  const m = (a && media[a.path]) || {};
  return (
    <div className="panel-pad">
      <div className="bar"><UploadButton /><span className="grow" /><IconBtn n="history" title="Refresh" onClick={() => useStore.getState().refreshAssets()} /></div>
      <div className="chips">{folders.map((f) => <button type="button" key={f} className={`chip${folder === f ? ' on' : ''}`} onClick={() => setFolder(f)}>{f}</button>)}</div>
      <AssetGrid folder={folder} selectedPath={sel} pick={(x) => setSel(x.path)} />
      {a && (
        <div className="assetinfo">
          <div className="asset-big"><Thumb a={a} big /></div>
          <strong>{a.name}</strong><small>{a.path} · {fmt(a.size)}</small>
          <Row label="Alt text"><Text value={m.alt} onChange={(v) => setMedia(a.path, { alt: v })} placeholder="Describe the image" /></Row>
          <Row label="Credit / source"><Text value={m.source} onChange={(v) => setMedia(a.path, { source: v })} placeholder="Who made it?" /></Row>
          <Row label="Licence"><Text value={m.license} onChange={(v) => setMedia(a.path, { license: v })} placeholder="e.g. CC0, own work" /></Row>
          <div className="bar"><Btn small icon="trash" kind="danger" onClick={() => openModal({ type: 'confirm', title: 'Delete file?', body: `${a.path} will be deleted from your assets folder. Anything using it will show a missing image.`, danger: true, ok: 'Delete', onOk: () => { del(a.path); setSel(null); } })}>Delete</Btn></div>
        </div>
      )}
    </div>
  );
}
