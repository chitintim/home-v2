/* journey.js — the scroll engine for the v2 scenes. Contract: docs/v2/BUILD-CONTRACT.md §5.
   Finds every .act[data-act], gives each a ctx, turns scroll position into progress p in [0,1] and calls the act's
   module (window.POV[name]) from one rAF-coalesced render. No timers at idle, no loop when nothing moves. */
(function () {
  'use strict';
  var VERSION = '2.0.0';
  var root = document.documentElement;
  var win = window;
  var acts = [];
  var rafId = 0;
  var allDirty = true;
  var ready = false;
  var dead = false;
  var reducedMQ = null, compactMQ = null;
  var state = { reduced: false, compact: false };
  var anim = null; // the one running scrollToProgress animation

  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function ih() { return win.innerHeight || root.clientHeight || 1; }

  function mq(q) { try { return win.matchMedia ? win.matchMedia(q) : null; } catch (e) { return null; } }
  function listenMQ(m, fn) {
    if (!m) return;
    if (m.addEventListener) m.addEventListener('change', fn); else if (m.addListener) m.addListener(fn);
  }

  /* ── per-act style writer: cached, registered, clearable ── */
  function makeSetter(a) {
    return function set(node, name, value) {
      if (!node || !node.style) return;
      var rec = a.written.get(node);
      if (!rec) { rec = {}; a.written.set(node, rec); a.nodes.push(node); }
      var v = String(value);
      if (rec[name] === v) return;
      rec[name] = v;
      node.style.setProperty(name, v);
    };
  }
  function clearAct(a) {
    for (var i = 0; i < a.nodes.length; i++) {
      var node = a.nodes[i], rec = a.written.get(node);
      if (!rec) continue;
      for (var k in rec) { try { node.style.removeProperty(k); } catch (e) { /* ignore */ } }
    }
    a.written = new WeakMap();
    a.nodes = [];
  }
  function failAct(a, err) {
    a.failed = true;
    try { clearAct(a); a.el.setAttribute('data-pov-failed', ''); } catch (e) { /* ignore */ }
    try { if (win.console && console.warn) console.warn('[journey] act "' + a.name + '" switched off:', err); } catch (e2) { /* ignore */ }
  }

  /* ── discovery ── */
  function buildAct(el) {
    var a = {
      el: el,
      name: el.getAttribute('data-act'),
      mode: el.getAttribute('data-mode') === 'pin' ? 'pin' : 'pass',
      box: el.querySelector('.pov-box'),
      scene: el.querySelector('.scene'),
      mod: null,
      written: new WeakMap(),
      nodes: [],
      lastP: -1,
      dirty: true,
      failed: false,
      inited: false,
      ctx: null
    };
    var ctx = {
      act: el,
      scene: a.scene,
      box: a.box,
      p: 0,
      set: makeSetter(a),
      requestRender: function () { a.dirty = true; requestRender(); },
      scrollToProgress: function (p, smooth) { scrollToProgress(a, p, smooth); }
    };
    Object.defineProperty(ctx, 'reduced', { get: function () { return state.reduced; }, enumerable: true });
    Object.defineProperty(ctx, 'compact', { get: function () { return state.compact; }, enumerable: true });
    a.ctx = ctx;
    return a;
  }

  /* the pinned figure must fit above the DEP block on a phone: tell CSS how tall everything that is not the box is */
  function observeCopy(a) {
    var copy = a.el.querySelector('.stage-copy');
    if (!copy) return;
    var cap = a.el.querySelector('.pov-cap');
    function measure() {
      try {
        var h = copy.offsetHeight + (cap ? cap.offsetHeight + 8 : 0) + 14 + 24 + 6;
        a.el.style.setProperty('--copy-h', h + 'px');
      } catch (e) { /* ignore */ }
    }
    measure();
    if (win.ResizeObserver) { try { var ro = new ResizeObserver(measure); ro.observe(copy); if (cap) ro.observe(cap); } catch (e) { /* ignore */ } }
    else win.addEventListener('resize', measure, { passive: true });
  }

  function initActs() {
    var els = document.querySelectorAll('.act[data-act]');
    var reg = win.POV || {};
    for (var i = 0; i < els.length; i++) {
      var a = buildAct(els[i]);
      a.mod = reg[a.name] || null;
      if (!a.mod || !a.scene) { try { a.el.setAttribute('data-pov-off', ''); } catch (e0) { /* ignore */ } } // CSS hides its controls and unpins it
      acts.push(a);
      if (a.mode === 'pin') observeCopy(a);
    }
    for (var j = 0; j < acts.length; j++) {
      var b = acts[j];
      if (b.mod && b.scene && typeof b.mod.init === 'function') {
        try { b.mod.init(b.ctx); b.inited = true; } catch (e) { failAct(b, e); }
      }
    }
  }

  /* ── progress ── */
  function progress(a, rect, vh) {
    if (a.mode === 'pin') return clamp01(-rect.top / Math.max(1, rect.height - vh));
    return clamp01((vh - rect.top) / (vh + rect.height));
  }

  /* ── the render pass: reads first, then writes ── */
  function renderPass(first) {
    var vh = ih(), i, a, n = acts.length;
    var rects = new Array(n), near = new Array(n);
    for (i = 0; i < n; i++) {
      a = acts[i];
      var trackRect = a.el.getBoundingClientRect();
      near[i] = first || (trackRect.bottom > -vh && trackRect.top < 2 * vh);
      rects[i] = (a.mode === 'pin' || !a.box) ? trackRect : a.box.getBoundingClientRect();
    }
    var force = allDirty;
    allDirty = false;
    for (i = 0; i < n; i++) {
      a = acts[i];
      if (a.failed || !a.mod || !a.scene || typeof a.mod.render !== 'function') continue;
      if (!near[i]) { if (force) a.dirty = true; continue; }
      var p = progress(a, rects[i], vh);
      if (!force && !a.dirty && p === a.lastP) continue;
      a.dirty = false;
      a.lastP = p;
      a.ctx.p = p;
      try { a.mod.render(p, a.ctx); } catch (e) { failAct(a, e); }
    }
    if (!ready) { ready = true; root.classList.add('pov-ready'); }
  }

  function frame() {
    rafId = 0;
    if (dead) return;
    try { renderPass(false); } catch (e) { bail(e); }
  }
  function requestRender() {
    if (rafId || dead) return;
    rafId = win.requestAnimationFrame(frame);
  }
  function markAllDirty() {
    allDirty = true;
    for (var i = 0; i < acts.length; i++) acts[i].dirty = true;
    requestRender();
  }

  /* global failure: give the page back as a plain board */
  function bail(err) {
    dead = true;
    try { if (win.console && console.error) console.error('[journey] engine off:', err); } catch (e) { /* ignore */ }
    for (var i = 0; i < acts.length; i++) { try { clearAct(acts[i]); } catch (e2) { /* ignore */ } }
    root.classList.remove('pov-on', 'pov-ready');
    root.classList.add('no-pov');
  }

  /* ── scrollToProgress (pinned acts only) ── */
  function stopAnim() {
    if (!anim) return;
    var an = anim; anim = null;
    if (an.raf) win.cancelAnimationFrame(an.raf);
    if (an.timer) clearTimeout(an.timer);
    for (var i = 0; i < an.off.length; i++) an.off[i]();
  }
  function scrollToProgress(a, p, smooth) {
    if (a.mode !== 'pin') return;
    stopAnim();
    // the control that asked may be hidden when the scroll lands (the throttle is): park keyboard focus on the act's slider first
    try {
      var ae = document.activeElement, sl = a.scene && a.scene.querySelector('[role="slider"]');
      if (sl && ae && ae !== sl && ae !== document.body && a.scene.contains(ae)) sl.focus({ preventScroll: true });
    } catch (e0) { /* ignore */ }
    var vh = ih();
    var rect = a.el.getBoundingClientRect();
    var span = Math.max(1, rect.height - vh);
    var from = win.pageYOffset || root.scrollTop || 0;
    var target = Math.round(from + rect.top + clamp01(p) * span);
    var dist = Math.abs(target - from);
    if (!smooth || state.reduced || dist < 2) { win.scrollTo(0, target); return; }
    var lastY = from; // where this animation last put the page: a scroll that lands elsewhere (scrollbar drag, find-in-page) is the user's
    var dur = Math.min(3500, Math.max(1200, 1200 + (dist / vh) * 450));
    var t0 = 0;
    var an = anim = { raf: 0, timer: 0, off: [] };
    function land() { if (anim !== an) return; lastY = target; stopAnim(); win.scrollTo(0, target); }
    function cancel() { if (anim === an) stopAnim(); }
    function onPointer(e) { if (!a.el.contains(e.target)) cancel(); }
    function on(t, ev, fn) { t.addEventListener(ev, fn, { passive: true }); an.off.push(function () { t.removeEventListener(ev, fn); }); }
    function onScroll() { var y = win.pageYOffset || root.scrollTop || 0; if (Math.abs(y - lastY) > 3) cancel(); }
    on(win, 'wheel', cancel); on(win, 'touchstart', cancel); on(win, 'keydown', cancel); on(win, 'pointerdown', onPointer); on(win, 'scroll', onScroll);
    function step(now) {
      if (anim !== an) return;
      if (!t0) t0 = now;
      var u = Math.min(1, (now - t0) / dur);
      var e = u < .5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
      if (u >= 1) { land(); return; }
      lastY = Math.round(from + (target - from) * e);
      win.scrollTo(0, lastY);
      an.raf = win.requestAnimationFrame(step);
    }
    an.raf = win.requestAnimationFrame(step);
    an.timer = setTimeout(land, dur + 150);
  }

  /* ── start ── */
  function start() {
    try {
      reducedMQ = mq('(prefers-reduced-motion: reduce)');
      compactMQ = mq('(max-width: 760px)');
      state.reduced = !!(reducedMQ && reducedMQ.matches);
      state.compact = !!(compactMQ && compactMQ.matches);
      initActs();
      renderPass(true); // synchronous: a restored scroll position is right from the first paint
    } catch (e) { bail(e); return; }
    win.addEventListener('scroll', requestRender, { passive: true });
    win.addEventListener('resize', markAllDirty, { passive: true });
    win.addEventListener('orientationchange', markAllDirty, { passive: true });
    win.addEventListener('pageshow', function (e) { if (e && e.persisted) markAllDirty(); }, { passive: true });
    listenMQ(reducedMQ, function () { state.reduced = !!reducedMQ.matches; markAllDirty(); });
    listenMQ(compactMQ, function () { state.compact = !!compactMQ.matches; markAllDirty(); });
  }

  win.JOURNEY = { version: VERSION, acts: acts, requestRender: requestRender };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
