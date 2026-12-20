/* Portfolio Studio runtime — the only JavaScript shipped to the public site.
 * Handles: category/custom tabs, animations (native Web Animations API), optional GSAP scroll-scrub, Lottie.
 * window.__PSE_MODE = 'edit' (inside the editor canvas) disables automatic triggers so you can select things;
 * PSE.play(el) previews one element's animation on demand. */
(function () {
  'use strict';
  var EDIT = window.__PSE_MODE === 'edit';
  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var cs = document.currentScript;
  var BASE = window.__PSE_BASE || (cs && cs.src ? cs.src.replace(/[^\/]*$/, '') : './');
  var IDENT = { opacity: 1, transform: 'none', filter: 'none' };
  var scripts = {};
  var observers = [];
  var parallax = [];
  var rafPending = false;

  function loadScript(src) {
    if (scripts[src]) return scripts[src];
    scripts[src] = new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = src; s.onload = res; s.onerror = function () { rej(new Error('failed to load ' + src)); };
      document.head.appendChild(s);
    });
    return scripts[src];
  }

  /* ---------------- tabs (delegated, survive DOM replacement) ---------------- */
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('.pse-tab[data-tab]');
    if (t) {
      var g = t.closest('[data-tabs]'), idx = t.getAttribute('data-tab');
      [].forEach.call(g.querySelectorAll(':scope > .pse-tablist > .pse-tab'), function (b) { b.classList.toggle('active', b === t); });
      [].forEach.call(g.querySelectorAll(':scope > .pse-tabpanel'), function (p) { p.hidden = p.getAttribute('data-panel') !== idx; });
      return;
    }
    var c = e.target.closest && e.target.closest('.tabs .tab[data-cat]');
    if (c) { showCategory(c.getAttribute('data-cat')); if (!EDIT) { try { history.replaceState(null, '', '#' + c.getAttribute('data-cat')); } catch (x) {} } }
  });
  function showCategory(cat) {
    var tabs = document.querySelectorAll('.tabs .tab[data-cat]'), found = false;
    [].forEach.call(tabs, function (t) { if (t.getAttribute('data-cat') === cat) found = true; });
    if (!found) return;
    [].forEach.call(tabs, function (t) { t.classList.toggle('active', t.getAttribute('data-cat') === cat); });
    [].forEach.call(document.querySelectorAll('.thumb-grid[data-cat]'), function (g) { g.hidden = g.getAttribute('data-cat') !== cat; });
  }

  /* ---------------- animation helpers ---------------- */
  function off(dir, d) { return dir === 'up' ? [0, d] : dir === 'down' ? [0, -d] : dir === 'left' ? [d, 0] : [-d, 0]; }
  function tr(x, y, s, r) { return 'translate(' + x + 'px,' + y + 'px) scale(' + s + ') rotate(' + r + 'deg)'; }
  function fromObj(f) { return { opacity: f.opacity, transform: tr(f.x, f.y, f.scale, f.rotate), filter: 'blur(' + f.blur + 'px)' }; }
  function fromFor(c) {
    var o = off(c.dir, c.dist);
    switch (c.p) {
      case 'fadeIn': case 'fadeOut': return { opacity: 0, transform: 'none', filter: 'none' };
      case 'slideIn': case 'slideOut': return { opacity: 0, transform: tr(o[0], o[1], 1, 0), filter: 'none' };
      case 'scaleIn': return { opacity: 0, transform: tr(0, 0, 0.8, 0), filter: 'none' };
      case 'rotateIn': return { opacity: 0, transform: tr(0, 0, 0.95, -12), filter: 'none' };
      case 'blurReveal': return { opacity: 0, transform: 'none', filter: 'blur(14px)' };
      default: return fromObj(c.f);
    }
  }
  function cfg(el) { try { return JSON.parse(el.getAttribute('data-anim')); } catch (e) { return null; } }
  function reveal(el) { el.removeAttribute('data-anim-init'); }

  function splitWords(el) {
    if (el.__split) return el.__split;
    var text = el.textContent, spans = [];
    el.setAttribute('aria-label', text);
    el.textContent = '';
    text.split(/(\s+)/).forEach(function (tok) {
      if (!tok) return;
      if (/^\s+$/.test(tok)) { el.appendChild(document.createTextNode(tok)); return; }
      var w = document.createElement('span'), i = document.createElement('span');
      w.className = 'pse-word'; w.setAttribute('aria-hidden', 'true'); i.textContent = tok; w.appendChild(i); el.appendChild(w); spans.push(i);
    });
    el.__split = { text: text, spans: spans };
    return el.__split;
  }
  function unsplit(el) { if (el.__split) { el.textContent = el.__split.text; el.removeAttribute('aria-label'); el.__split = null; } }

  function typewriter(el, c) {
    var text = el.__tw || el.textContent; el.__tw = text;
    el.setAttribute('aria-label', text);
    var a = document.createElement('span'), b = document.createElement('span');
    b.style.visibility = 'hidden'; b.setAttribute('aria-hidden', 'true');
    el.textContent = ''; el.appendChild(a); el.appendChild(b);
    var start = null, delay = c.dl;
    reveal(el);
    function step(ts) {
      if (start === null) start = ts;
      var t = ts - start - delay;
      if (t < 0) { a.textContent = ''; b.textContent = text; return requestAnimationFrame(step); }
      var n = Math.min(text.length, Math.floor((t / Math.max(c.d, 1)) * text.length));
      a.textContent = text.slice(0, n); b.textContent = text.slice(n);
      if (n < text.length) requestAnimationFrame(step); else { el.textContent = text; el.__tw = null; }
    }
    requestAnimationFrame(step);
  }

  function playIn(el, c) {
    var anims = [];
    if (c.p === 'typewriter') { typewriter(el, c); return anims; }
    var targets = c.tg === 'children' ? [].slice.call(el.children) : [el];
    if (c.p === 'textReveal') {
      var sp = splitWords(el).spans, step = Math.min(c.st || 60, 120);
      sp.forEach(function (s, i) {
        anims.push(s.animate([{ transform: 'translateY(110%)' }, { transform: 'none' }], { duration: c.d, delay: c.dl + i * step, easing: c.e, fill: 'both' }));
      });
      reveal(el);
      return anims;
    }
    targets.forEach(function (t, i) {
      anims.push(t.animate([fromFor(c), IDENT], { duration: c.d, delay: c.dl + (c.tg === 'children' ? i * c.st : 0), easing: c.e, fill: 'both' }));
    });
    reveal(el);
    return anims;
  }

  function resetIn(el, c) {
    (el.__anims || []).forEach(function (a) { try { a.cancel(); } catch (e) {} });
    el.__anims = [];
    if (c.p === 'textReveal') unsplit(el);
    if (c.p === 'typewriter' && el.__tw) { el.textContent = el.__tw; el.__tw = null; }
    el.setAttribute('data-anim-init', c.tg === 'children' ? 'children' : 'self');
  }

  function observe(el, fn, opts) {
    var io = new IntersectionObserver(function (entries) { entries.forEach(function (en) { fn(en); }); }, opts || { threshold: 0.15, rootMargin: '0px 0px -6% 0px' });
    io.observe(el); observers.push(io);
    return io;
  }

  function setupEl(el) {
    var c = cfg(el);
    if (!c || el.__pse) return;
    el.__pse = true;
    if (reduce) { reveal(el); return; }
    var P = c.p;

    if (P === 'parallax') { parallax.push({ el: el, speed: c.sd }); schedule(); return; }
    if (P === 'scrub') {
      Promise.all([loadScript(BASE + 'vendor/gsap.min.js'), loadScript(BASE + 'vendor/ScrollTrigger.min.js')]).then(function () {
        window.gsap.registerPlugin(window.ScrollTrigger);
        var f = c.f;
        window.gsap.fromTo(el, { opacity: f.opacity, x: f.x, y: f.y, scale: f.scale, rotation: f.rotate, filter: 'blur(' + f.blur + 'px)' },
          { opacity: 1, x: 0, y: 0, scale: 1, rotation: 0, filter: 'blur(0px)', ease: 'none', scrollTrigger: { trigger: el, start: 'top 92%', end: 'top 40%', scrub: true } });
      }).catch(function (e) { console.warn('[PSE] scroll scrub needs vendor/gsap.min.js', e); });
      return;
    }
    if (P === 'float' || P === 'pulse' || P === 'spin') {
      var kf = P === 'float' ? [{ transform: 'translateY(0)' }, { transform: 'translateY(-12px)' }] : P === 'pulse' ? [{ transform: 'scale(1)' }, { transform: 'scale(1.06)' }] : [{ transform: 'rotate(0)' }, { transform: 'rotate(360deg)' }];
      el.__anims = [el.animate(kf, { duration: Math.max(c.d, 400), delay: c.dl, iterations: Infinity, direction: P === 'spin' ? 'normal' : 'alternate', easing: P === 'spin' ? 'linear' : 'ease-in-out' })];
      return;
    }
    if (P === 'fadeOut' || P === 'slideOut' || P === 'customOut') {
      var out = false, cur = null;
      observe(el, function (en) {
        var gone = !en.isIntersecting;
        if (gone === out) return; out = gone;
        var o = fromFor(c);
        if (cur) cur.cancel();
        cur = el.animate(gone ? [IDENT, o] : [o, IDENT], { duration: c.d, easing: c.e, fill: 'forwards' });
      }, { threshold: 0.05 });
      return;
    }
    // entrances
    var run = function () { el.__anims = playIn(el, c); };
    if (c.t === 'load') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run(); }
    else if (c.t === 'scroll') {
      var io = observe(el, function (en) {
        if (en.isIntersecting) { run(); if (c.once) io.unobserve(el); }
        else if (!c.once) resetIn(el, c);
      });
    } else reveal(el);
  }

  function schedule() { if (!rafPending) { rafPending = true; requestAnimationFrame(tick); } }
  function tick() {
    rafPending = false;
    var vh = window.innerHeight;
    parallax.forEach(function (p) {
      var r = p.el.getBoundingClientRect();
      if (r.bottom < -200 || r.top > vh + 200) return;
      var y = (r.top + r.height / 2 - vh / 2) * -p.speed;
      p.el.style.transform = 'translate3d(0,' + y.toFixed(1) + 'px,0)';
    });
  }
  window.addEventListener('scroll', function () { if (parallax.length) schedule(); }, { passive: true });
  window.addEventListener('resize', function () { if (parallax.length) schedule(); });

  /* ---------------- Lottie ---------------- */
  function initLottie(root) {
    var els = [].slice.call(root.querySelectorAll('.pse-lottie[data-lottie]'));
    if (!els.length) return;
    loadScript(BASE + 'vendor/lottie_light.min.js').then(function () {
      els.forEach(function (el) {
        if (el.__lot) { try { el.__lot.destroy(); } catch (e) {} }
        var trig = el.getAttribute('data-ltrigger') || 'load';
        var auto = el.getAttribute('data-autoplay') === '1' && (trig === 'load' || EDIT) && !reduce;
        var a = window.lottie.loadAnimation({ container: el, renderer: 'svg', loop: el.getAttribute('data-loop') === '1', autoplay: auto, path: el.getAttribute('data-lottie') });
        el.__lot = a;
        if (EDIT) return;
        if (trig === 'hover') { el.addEventListener('mouseenter', function () { a.goToAndPlay(0, true); }); }
        if (trig === 'scroll') observe(el, function (en) { if (en.isIntersecting && !reduce) a.play(); else a.pause(); });
      });
    }).catch(function (e) { console.warn('[PSE] Lottie player not found (vendor/lottie_light.min.js)', e); });
  }

  /* ---------------- public API ---------------- */
  function init(root) {
    root = root || document;
    observers.forEach(function (o) { o.disconnect(); }); observers = []; parallax = [];
    [].forEach.call(root.querySelectorAll('[data-anim]'), function (el) {
      el.__pse = false;
      if (EDIT) { reveal(el); return; } // never hide things while editing
      setupEl(el);
    });
    if (!EDIT && location.hash) showCategory(location.hash.slice(1));
    initLottie(root);
  }

  /** Editor: preview a single element's animation. Returns a status string for the UI. */
  function play(el) {
    var c = cfg(el);
    if (!c) return 'none';
    resetIn(el, c); el.removeAttribute('data-anim-init');
    var P = c.p;
    if (P === 'parallax' || P === 'scrub') return 'Scroll-linked: switch to Preview mode and scroll to see it.';
    if (/^hover/.test(P)) return 'Hover over the element to see it.';
    if (P === 'float' || P === 'pulse' || P === 'spin') {
      var a = el.animate(P === 'float' ? [{ transform: 'translateY(0)' }, { transform: 'translateY(-12px)' }] : P === 'pulse' ? [{ transform: 'scale(1)' }, { transform: 'scale(1.06)' }] : [{ transform: 'rotate(0)' }, { transform: 'rotate(360deg)' }], { duration: Math.max(c.d, 400), iterations: 3, direction: P === 'spin' ? 'normal' : 'alternate', easing: P === 'spin' ? 'linear' : 'ease-in-out' });
      el.__anims = [a]; return 'ok';
    }
    if (P === 'fadeOut' || P === 'slideOut' || P === 'customOut') {
      var o = fromFor(c);
      el.__anims = [el.animate([IDENT, o, IDENT], { duration: c.d * 2, easing: c.e })];
      return 'ok';
    }
    var prevReduce = reduce; reduce = false;
    el.__anims = playIn(el, c);
    reduce = prevReduce;
    return 'ok';
  }
  function stop(el) { var c = cfg(el); if (c) { (el.__anims || []).forEach(function (a) { try { a.cancel(); } catch (e) {} }); unsplit(el); if (el.__tw) { el.textContent = el.__tw; el.__tw = null; } } }

  window.PSE = { init: init, play: play, stop: stop, showCategory: showCategory, mode: EDIT ? 'edit' : 'live' };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { init(); });
  else init();
})();
