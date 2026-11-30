/* GOLF interlude: a pure function of p. See pov/golf.css for plate assumptions. */
(function () {
  'use strict';
  var VW = 1200, BALL_R = 11, MIN_PX = 4.5, N = 800;
  var tab = null;              // N+1 points sampled evenly by path length (viewBox units)
  var els = {}, boxW = 0, lastP = 0, lastCtx = null;

  function clamp(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function smooth(x) { x = clamp(x); return x * x * (3 - 2 * x); }

  function buildTable() {
    tab = null;
    var path = els.path;
    if (!path || !path.getTotalLength) return;
    var L = path.getTotalLength(), t = new Array(N + 1), i, pt;
    for (i = 0; i <= N; i++) { pt = path.getPointAtLength(L * i / N); t[i] = [pt.x, pt.y]; }
    tab = t;
  }
  function pointAt(f) {
    if (!tab) return null;
    var s = clamp(f) * N, i = Math.min(N - 1, Math.floor(s)), k = s - i, a = tab[i], b = tab[i + 1];
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  }
  function measure() {
    var w = els.box ? els.box.clientWidth : 0;
    return w > 0 ? w : VW;
  }

  // Club pose: [angle (deg) about the grip pivot, pivot dx, pivot dy]. Backswing (p .22-.34) swings out of
  // frame; after impact the club sweeps up and round and FINISHES in frame (p >= .54): head high at top left,
  // shaft running up out of the top edge. Finish: angle FIN_A, pivot moved by (FIN_X, FIN_Y).
  var FIN_A = -14, FIN_X = -46, FIN_Y = -223, BULGE = -6;
  function clubPose(p) {
    var BACK = 112, u, e;
    if (p <= 0.22) return [0, 0, 0];
    if (p < 0.30) { u = (p - 0.22) / 0.08; return [BACK * smooth(u), 0, 0]; }
    if (p < 0.34) { u = (p - 0.30) / 0.04; return [BACK * (1 - u * u), 0, 0]; }
    if (p < 0.54) {
      u = (p - 0.34) / 0.20; e = 1 - (1 - u) * (1 - u);
      return [FIN_A * e + BULGE * Math.sin(Math.PI * u), FIN_X * e, FIN_Y * e];
    }
    return [FIN_A, FIN_X, FIN_Y];
  }
  function flightAt(p) {
    var u = clamp((p - 0.34) / 0.38);
    return 1 - Math.pow(1 - u, 1.4);
  }
  function shakeAt(p, reduced) {
    if (reduced) return 0;
    var s = (p - 0.72) / 0.08;
    if (s <= 0 || s >= 1) return 0;
    return 4 * (1 - s) * Math.sin(4 * Math.PI * s);
  }

  function draw(p, ctx) {
    var set = ctx.set, sc = ctx.scene, f = flightAt(p), pt = pointAt(f);
    lastP = p;
    var cp = clubPose(p);
    set(sc, '--gf-club', cp[0].toFixed(3));
    set(sc, '--gf-cx', cp[1].toFixed(3));
    set(sc, '--gf-cy', cp[2].toFixed(3));
    set(sc, '--gf-flight', f.toFixed(4));
    set(sc, '--gf-trace', f > 0.001 ? '1' : '0');
    if (pt) {
      var minS = (MIN_PX * VW) / (BALL_R * boxW);
      var s = Math.max(1 - 0.45 * f, minS);
      set(sc, '--gf-bx', pt[0].toFixed(3));
      set(sc, '--gf-by', pt[1].toFixed(3));
      set(sc, '--gf-bs', s.toFixed(4));
    }
    set(sc, '--gf-shake', shakeAt(p, ctx.reduced).toFixed(3));
    set(sc, '--gf-mark', smooth((p - 0.72) / 0.06).toFixed(3));
  }

  (window.POV = window.POV || {}).golf = {
    init: function (ctx) {
      lastCtx = ctx;
      els.box = ctx.box || null;
      els.path = ctx.scene && ctx.scene.querySelector('.gf-tracer');
      buildTable();
      boxW = measure();
      function onSize() {
        var w = measure();
        if (w !== boxW) {
          boxW = w;
          // an act the engine has switched off must not get its variables written back
          if (lastCtx && !(lastCtx.act && lastCtx.act.hasAttribute && lastCtx.act.hasAttribute('data-pov-failed'))) draw(lastP, lastCtx);
        }
      }
      if (window.ResizeObserver && els.box) { new ResizeObserver(onSize).observe(els.box); }
      else { window.addEventListener('resize', onSize, { passive: true }); }
    },
    render: function (p, ctx) {
      lastCtx = ctx;
      if (!tab) buildTable();
      draw(p, ctx);
    }
  };
})();
