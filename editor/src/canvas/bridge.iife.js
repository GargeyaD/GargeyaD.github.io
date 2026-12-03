/* Runs INSIDE the canvas iframe (injected as text). Talks to the editor through window.parent.__pseHost.
 * Responsibilities: selection/hover overlays, inline text editing, click interception, drag & drop, layers report. */
(function () {
  'use strict';
  var host = function () { return window.parent && window.parent.__pseHost; };
  var MODE = window.__PSE_MODE === 'edit' ? 'edit' : 'live';
  var root = document.getElementById('pse-root');
  var selId = null, hoverEl = null, editing = null, dropInfo = null;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var esc = function (id) { return String(id).replace(/["\\]/g, ''); };
  var byId = function (id) { return id ? $('[data-node="' + esc(id) + '"]', root) : null; };

  /* ---------- link handling (both modes) ---------- */
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (MODE === 'edit') return; // edit mode: handled by the capture listener below
    if (!a) return;
    var href = a.getAttribute('href') || '';
    if (/^(https?:|mailto:|tel:)/i.test(href)) { e.preventDefault(); if (/^https?:/i.test(href)) window.open(href, '_blank', 'noopener'); return; }
    if (href.charAt(0) === '#') return; // in-page anchor: native smooth scroll
    e.preventDefault();
    var h = host(); if (h) h.navigate(href);
  });
  if (MODE !== 'edit') return;

  /* ---------- overlay ---------- */
  var ui = document.createElement('div');
  ui.id = 'pse-ui';
  ui.innerHTML = '<div class="pse-ov pse-hover"></div><div class="pse-ov pse-sel"></div><div class="pse-chip" draggable="true" title="Drag to move"><span class="pse-grip">⠿</span><span class="pse-chip-t"></span></div><div class="pse-ov pse-dropbox"></div><div class="pse-ov pse-dropline"></div>';
  document.body.appendChild(ui);
  var elHover = $('.pse-hover', ui), elSel = $('.pse-sel', ui), chip = $('.pse-chip', ui), chipT = $('.pse-chip-t', ui), dropBox = $('.pse-dropbox', ui), dropLine = $('.pse-dropline', ui);

  function place(box, el, pad) {
    if (!el || !document.contains(el)) { box.style.display = 'none'; return null; }
    var r = el.getBoundingClientRect();
    if (!r.width && !r.height) { box.style.display = 'none'; return null; }
    pad = pad || 0;
    box.style.display = 'block';
    box.style.transform = 'translate(' + (r.left - pad) + 'px,' + (r.top - pad) + 'px)';
    box.style.width = (r.width + pad * 2) + 'px';
    box.style.height = (r.height + pad * 2) + 'px';
    return r;
  }
  function refresh() {
    var el = byId(selId);
    var r = place(elSel, el, 0);
    if (!r) { chip.style.display = 'none'; return; }
    chip.style.display = 'flex';
    chip.setAttribute('draggable', el.getAttribute('data-movable') ? 'true' : 'false');
    chip.classList.toggle('nomove', !el.getAttribute('data-movable'));
    var y = r.top < 26 ? r.top : r.top - 24;
    chip.style.transform = 'translate(' + Math.max(0, r.left) + 'px,' + Math.max(0, y) + 'px) scale(var(--pse-inv,1))';
    chipT.textContent = el.getAttribute('data-label') || 'Element';
  }
  function setHover(el) {
    if (el === hoverEl) return;
    hoverEl = el;
    if (!el || el === byId(selId)) { elHover.style.display = 'none'; return; }
    place(elHover, el, 0);
  }
  var tick = null;
  function schedule() { if (tick) return; tick = requestAnimationFrame(function () { tick = null; refresh(); if (hoverEl) { if (hoverEl === byId(selId)) elHover.style.display = 'none'; else place(elHover, hoverEl, 0); } }); }
  window.addEventListener('scroll', schedule, true);
  window.addEventListener('resize', schedule);
  setInterval(schedule, 400); // layout shifts (images, fonts, animations)

  /* ---------- targeting ---------- */
  function target(e) {
    var t = e.target; if (!t || !t.closest) return null;
    if (t.closest('#pse-ui')) return null;
    return t.closest('[data-node]');
  }
  function describe(el) {
    return { id: el.getAttribute('data-node'), label: el.getAttribute('data-label') || '', kind: el.getAttribute('data-kind') || '', edit: el.getAttribute('data-edit') || '', editKind: el.getAttribute('data-editkind') || '', movable: !!el.getAttribute('data-movable'), project: el.getAttribute('data-project') || '' };
  }
  function selectEl(el, opts) {
    var h = host(); if (!h) return;
    if (!el) { selId = null; refresh(); h.select(null, null); return; }
    selId = el.getAttribute('data-node');
    refresh(); elHover.style.display = 'none';
    h.select(selId, describe(el));
  }

  document.addEventListener('mouseover', function (e) { if (editing || dragging) return; setHover(target(e)); });
  document.addEventListener('mouseleave', function () { setHover(null); elHover.style.display = 'none'; });

  document.addEventListener('click', function (e) {
    if (editing && editing.el.contains(e.target)) return; // caret placement while editing
    if (editing) { finishEdit(true); }
    if (e.target.closest && e.target.closest('#pse-ui')) return;
    var el = target(e);
    e.preventDefault();
    selectEl(el);
  }, true);
  // never navigate / submit / play while editing
  document.addEventListener('submit', function (e) { e.preventDefault(); }, true);
  document.addEventListener('mousedown', function (e) { var v = e.target.closest && e.target.closest('video,audio'); if (v) { v.controls = false; } }, true);

  /* ---------- inline editing ---------- */
  function readText(node) {
    var out = '';
    node.childNodes.forEach(function (c) {
      if (c.nodeType === 3) out += c.data;
      else if (c.nodeName === 'BR') out += '\n';
      else if (c.nodeType === 1) { var t = readText(c); out += (/^(DIV|P|LI)$/.test(c.nodeName) && out && !/\n$/.test(out) ? '\n' : '') + t; }
    });
    return out;
  }
  function startEdit(el) {
    var path = el.getAttribute('data-edit'); if (!path) return;
    var kind = el.getAttribute('data-editkind') || 'text';
    if (editing) finishEdit(true);
    var before = readText(el);
    editing = { el: el, path: path, kind: kind, before: before, ws: el.style.whiteSpace, anim: el.getAttribute('data-anim') };
    var h = host(); if (h) h.setEditing(true);
    el.style.whiteSpace = 'pre-wrap';
    el.style.outline = 'none';
    el.setAttribute('contenteditable', 'plaintext-only');
    if (el.contentEditable !== 'plaintext-only') el.setAttribute('contenteditable', 'true');
    el.classList.add('pse-editing');
    el.focus();
    var r = document.createRange(); r.selectNodeContents(el);
    var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
    elHover.style.display = 'none';
  }
  function finishEdit(commit) {
    if (!editing) return;
    var e = editing; editing = null;
    var el = e.el;
    var raw = readText(el).replace(/\u00a0/g, ' ');
    el.removeAttribute('contenteditable'); el.classList.remove('pse-editing'); el.style.whiteSpace = e.ws || ''; if (!el.getAttribute('style')) el.removeAttribute('style');
    var h = host();
    if (h) h.setEditing(false);
    if (!commit) { el.textContent = e.before; if (e.kind === 'lines') el.innerHTML = e.before.split('\n').map(function (x) { return x.replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; }); }).join('<br>'); return; }
    var value;
    if (e.kind === 'lines') { value = raw.split(/\r?\n/).map(function (x) { return x.trim(); }).filter(Boolean); if (!value.length) value = ['']; }
    else value = raw.replace(/\s*\n\s*/g, ' ').trim();
    var same = e.kind === 'lines' ? JSON.stringify(value) === JSON.stringify(e.before.split('\n').filter(Boolean)) : value === e.before.trim();
    if (!same && h) h.edit(e.path, value);
    else if (h) h.rerender(); // restore markup exactly
  }
  document.addEventListener('dblclick', function (e) {
    var el = target(e); if (!el) return;
    var ed = el.hasAttribute('data-edit') ? el : el.closest('[data-edit]');
    if (ed) { e.preventDefault(); selectEl(ed); startEdit(ed); return; }
    var pc = el.closest('[data-project]'); var h = host();
    if (pc && h) { e.preventDefault(); h.openProject(pc.getAttribute('data-project')); }
  }, true);
  document.addEventListener('keydown', function (e) {
    if (editing) {
      if (e.key === 'Escape') { e.preventDefault(); finishEdit(false); return; }
      if (e.key === 'Enter' && (editing.kind !== 'lines' || e.ctrlKey || e.metaKey)) { e.preventDefault(); finishEdit(true); return; }
      if (e.key === ' ' && editing.el.tagName === 'BUTTON') { e.preventDefault(); document.execCommand('insertText', false, ' '); }
      e.stopPropagation();
      return;
    }
    var h = host();
    if (h && h.key({ key: e.key, ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey, alt: e.altKey })) e.preventDefault();
    if (e.key === 'Enter' && selId) { var el = byId(selId); if (el && el.hasAttribute('data-edit')) { e.preventDefault(); startEdit(el); } }
  }, true);
  document.addEventListener('focusout', function (e) { if (editing && e.target === editing.el) setTimeout(function () { if (editing && document.activeElement !== editing.el) finishEdit(true); }, 0); }, true);
  document.addEventListener('paste', function (e) { if (!editing) return; e.preventDefault(); var t = (e.clipboardData || window.clipboardData).getData('text/plain'); document.execCommand('insertText', false, editing.kind === 'lines' ? t : t.replace(/\s*\n\s*/g, ' ')); });

  /* ---------- drag & drop ---------- */
  var dragging = false;
  var payload = function () { var p = window.parent; return p && p.__pseDrag; };
  chip.addEventListener('dragstart', function (e) {
    var el = byId(selId);
    if (!el || !el.getAttribute('data-movable')) { e.preventDefault(); return; }
    var p = window.parent; p.__pseDrag = { kind: 'move', id: selId };
    e.dataTransfer.setData('text/plain', 'pse'); e.dataTransfer.effectAllowed = 'move';
    try { e.dataTransfer.setDragImage(chip, 10, 10); } catch (x) {}
    dragging = true;
  });
  chip.addEventListener('dragend', function () { dragging = false; window.parent.__pseDrag = null; clearDrop(); });

  function clearDrop() { dropInfo = null; dropBox.style.display = 'none'; dropLine.style.display = 'none'; }
  function horizontal(c) { var cs = getComputedStyle(c); if (cs.display.indexOf('flex') > -1) return cs.flexDirection.indexOf('row') === 0; if (cs.display === 'grid') return true; return false; }
  function kids(c) { return [].filter.call(c.children, function (x) { return x.hasAttribute('data-node') && x.getBoundingClientRect().width > 0; }); }
  function kidsAll(c) { return [].filter.call(c.children, function (x) { return x.hasAttribute('data-node'); }); }

  function computeDrop(x, y, pl) {
    var sectionsOnly = pl.kind === 'section' || pl.kind === 'library' || (pl.kind === 'move' && (byId(pl.id) || {}).getAttribute && byId(pl.id).getAttribute('data-kind') === 'section');
    var dragEl = pl.kind === 'move' ? byId(pl.id) : null;
    if (!sectionsOnly) {
      var stack = document.elementsFromPoint(x, y);
      for (var i = 0; i < stack.length; i++) {
        var c = stack[i].closest && stack[i].closest('[data-drop]');
        if (!c || c.closest('#pse-ui')) continue;
        if (dragEl && (dragEl === c || dragEl.contains(c))) continue;
        var all = kidsAll(c), vis = kids(c), horiz = horizontal(c), idx = all.length;
        if (vis.length) {
          var best = null, bd = Infinity;
          vis.forEach(function (k) { var r = k.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, d = Math.hypot(x - cx, y - cy); if (d < bd) { bd = d; best = k; } });
          var r = best.getBoundingClientRect();
          var before = horiz ? x < r.left + r.width / 2 : y < r.top + r.height / 2;
          idx = all.indexOf(best) + (before ? 0 : 1);
          return { container: c.getAttribute('data-drop'), index: idx, el: c, ref: best, before: before, horiz: horiz };
        }
        return { container: c.getAttribute('data-drop'), index: all.length, el: c, ref: null };
      }
    }
    // page level: between sections
    var secs = $$('[data-kind="section"]', root);
    var idxs = secs.length;
    for (var j = 0; j < secs.length; j++) { var rr = secs[j].getBoundingClientRect(); if (y < rr.top + rr.height / 2) { idxs = j; break; } }
    return { top: true, index: idxs, secs: secs };
  }
  function showDrop(d) {
    dropBox.style.display = 'none'; dropLine.style.display = 'none';
    var ln = dropLine.style;
    if (d.top) {
      var secs = d.secs, y, l = 0, w = window.innerWidth;
      if (!secs.length) y = 40; else if (d.index >= secs.length) y = secs[secs.length - 1].getBoundingClientRect().bottom - 2; else y = secs[d.index].getBoundingClientRect().top;
      ln.display = 'block'; ln.transform = 'translate(' + l + 'px,' + Math.max(0, y - 2) + 'px)'; ln.width = w + 'px'; ln.height = '4px';
      return;
    }
    place(dropBox, d.el, 0);
    if (d.ref) {
      var r = d.ref.getBoundingClientRect();
      ln.display = 'block';
      if (d.horiz) { ln.transform = 'translate(' + ((d.before ? r.left : r.right) - 2) + 'px,' + r.top + 'px)'; ln.width = '4px'; ln.height = r.height + 'px'; }
      else { ln.transform = 'translate(' + r.left + 'px,' + ((d.before ? r.top : r.bottom) - 2) + 'px)'; ln.width = r.width + 'px'; ln.height = '4px'; }
    }
  }
  document.addEventListener('dragover', function (e) {
    var pl = payload(); if (!pl) return;
    e.preventDefault(); e.dataTransfer.dropEffect = pl.kind === 'move' ? 'move' : 'copy';
    dragging = true;
    var d = computeDrop(e.clientX, e.clientY, pl);
    dropInfo = d; showDrop(d);
    var h = window.innerHeight;
    if (e.clientY < 70) window.scrollBy(0, -18); else if (e.clientY > h - 70) window.scrollBy(0, 18);
  }, true);
  document.addEventListener('dragleave', function (e) { if (!e.relatedTarget) clearDrop(); }, true);
  document.addEventListener('drop', function (e) {
    var pl = payload(); if (!pl) return;
    e.preventDefault();
    var d = dropInfo || computeDrop(e.clientX, e.clientY, pl);
    clearDrop(); dragging = false;
    var t = d.top ? { top: true, index: d.index } : { container: d.container, index: d.index };
    window.parent.__pseDrag = null;
    var h = host(); if (h) h.drop(pl, t);
  }, true);

  /* ---------- layers ---------- */
  function buildLayers() {
    var out = [];
    function walk(el, list) {
      [].forEach.call(el.children, function (c) {
        if (c === ui) return;
        if (c.hasAttribute && c.hasAttribute('data-node')) {
          var item = { id: c.getAttribute('data-node'), label: c.getAttribute('data-label') || c.getAttribute('data-node'), kind: c.getAttribute('data-kind') || 'part', movable: !!c.getAttribute('data-movable'), hidden: !!c.getAttribute('data-hidden'), drop: !!c.getAttribute('data-drop'), children: [] };
          list.push(item); walk(c, item.children);
        } else walk(c, list);
      });
    }
    walk(root, out);
    return out;
  }

  /* ---------- API used by the editor ---------- */
  function reveal(el) {
    var panel = el.closest && el.closest('.pse-tabpanel[hidden]');
    if (panel) { var g = panel.closest('[data-tabs]'), idx = panel.getAttribute('data-panel'); var b = g && g.querySelector(':scope > .pse-tablist > .pse-tab[data-tab="' + idx + '"]'); if (b) b.click(); }
    var grid = el.closest && el.closest('.thumb-grid[hidden]');
    if (grid && window.PSE) window.PSE.showCategory(grid.getAttribute('data-cat'));
  }
  window.__pseBridge = {
    select: function (id, o) {
      selId = id || null;
      var el = byId(selId);
      if (el && o && o.scroll) {
        reveal(el);
        var r = el.getBoundingClientRect();
        if (r.top < 60 || r.bottom > window.innerHeight - 20) el.scrollIntoView({ block: r.height > window.innerHeight * .7 ? 'start' : 'center', behavior: 'smooth' });
      }
      refresh();
      var h = host(); if (h && el) h.select(selId, describe(el), true);
    },
    afterRender: function () {
      hoverEl = null; elHover.style.display = 'none'; clearDrop();
      var el = byId(selId); refresh();
      var h = host(); if (h) { h.layers(buildLayers()); if (el) h.select(selId, describe(el), true); }
    },
    play: function (id) { var el = byId(id); if (!el || !window.PSE) return 'none'; reveal(el); return window.PSE.play(el); },
    computed: function (id, props) {
      var el = byId(id); if (!el) return {};
      var cs = getComputedStyle(el), out = {};
      props.forEach(function (p) { out[p] = cs.getPropertyValue(p.replace(/[A-Z]/g, function (c) { return '-' + c.toLowerCase(); })); });
      return out;
    },
    isEditing: function () { return !!editing; },
    commitEdit: function () { finishEdit(true); },
    refresh: refresh,
  };
})();
