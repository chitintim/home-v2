/* COCKPIT: left seat of a PA-28. render(p, ctx) is a pure function of p and explicit user state (bank).
   Everything the page sees is a CSS custom property on the scene (see pov/cockpit.css for the hero pose defaults). */
(function () {
  'use strict';

  /* ── storyboard constants (the only place to tune the flight) ── */
  var K = {
    holdEnd: 0.06,             // holding on the runway until here
    rollEnd: 0.28,             // end of take-off roll; rotation starts
    liftEnd: 0.38,             // rotate/lift-off done, climb attitude reached
    levelStart: 0.70, levelEnd: 0.90,   // pitch back to level, power back, DG turn
    thrFullBy: 0.14,           // throttle reaches full
    thrCruise: 0.75,
    rpmIdle: 1000, rpmFull: 2400, rpmCruise: 2300,
    asiRoll: 60, asiClimb: 80, asiCruise: 105,
    fieldAlt: 250, cruiseAlt: 5500,
    vsiClimb: 700,
    pitchDeg: 8,               // nose-up climb attitude
    pitchBoxFrac: 0.09,        // world shift at climb pitch, fraction of box height
    wrapH: 787.5, boxH: 900,   // plate wrapper height vs box height (viewBox units)
    plate2In: [0.36, 0.44], plate1Out: [0.44, 0.47], plate2Out: [0.645, 0.655], plate3In: [0.635, 0.645],
    veilUp: [0.58, 0.625], veilDown: [0.655, 0.70],
    cloudSpan: [0.56, 0.72], cloudIn: [0.56, 0.60], cloudOut: [0.66, 0.72],
    veilDrift: [0.58, 0.70], veilDriftPx: 80,   // veil line-art drifts across the windscreen over this p range (viewBox units each way)
    runwayFade: [0.29, 0.40], runwayDrop: 120, runwayDash: 60,
    hdgStart: 92, hdgEnd: 130,
    bankMax: 20, yokeGain: 1.0, worldBankGain: 0.6, bankGate: [0.30, 0.32], groundP: 0.30,
    dragSpan: 0.25,            // box widths for full deflection
    springMs: 600, keyIdleMs: 1200,
    startMs: 1400, startTilt: 12,
    scrollTarget: 0.92
  };
  /* runway: z = distance ahead in aesthetic metres, screen offset below the horizon = kk / z. 16 centreline dashes (period 5, length 2.8)
     give 6+ legible dashes between the near edge and the vanishing point at rest. Threshold keys: 8 stripes, f = lateral position about the centreline. */
  var RW = { vpx: 620, vpy: 257, kk: 1000, period: 5, count: 16, len: 2.8, cut: 330, tilt: 0.2, wk: 0.12,
             farA: 48, farB: 72, keyZ: [5, 11], keyF: [0.45, 0.65, 0.85, 1.05], keyW: 0.06 };

  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function ss(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function r3(v) { return String(Math.round(v * 1000) / 1000); }
  function r1(v) { return String(Math.round(v * 10) / 10); }

  /* altitude = field + (cruise - field) * integral of the VSI profile, so the altimeter and VSI agree */
  function vsiAt(p) { return K.vsiClimb * (ss(K.rollEnd, K.liftEnd, p) - ss(K.levelStart, K.levelEnd, p)); }
  var ALT_N = 1000, altTab = (function () {
    var t = [0], s = 0, i;
    for (i = 1; i <= ALT_N; i++) { s += vsiAt((i - 0.5) / ALT_N) / ALT_N; t.push(s); }
    return t;
  })();
  function altAt(p) {
    var x = clamp(p, 0, 1) * ALT_N, i = Math.min(ALT_N - 1, Math.floor(x)), f = x - i;
    var I = altTab[i] + (altTab[i + 1] - altTab[i]) * f;
    return K.fieldAlt + (K.cruiseAlt - K.fieldAlt) * I / altTab[ALT_N];
  }

  /* the whole storyboard as a plain object, so it can be tested without the DOM */
  function story(p) {
    var s = {}, u = clamp((p - K.holdEnd) / (K.rollEnd - K.holdEnd), 0, 1);
    var pitchK = ss(K.rollEnd, K.liftEnd, p) - ss(K.levelStart, K.levelEnd, p);
    s.thr = ss(K.holdEnd, K.thrFullBy, p) - (1 - K.thrCruise) * ss(K.levelStart, K.levelEnd, p);
    s.rpm = K.rpmIdle + (K.rpmFull - K.rpmIdle) * ss(K.holdEnd, K.thrFullBy, p) - (K.rpmFull - K.rpmCruise) * ss(K.levelStart, K.levelEnd, p);
    s.asi = K.asiRoll * (0.75 * u + 0.25 * ss(0, 1, u)) + (K.asiClimb - K.asiRoll) * ss(K.rollEnd, K.liftEnd, p) +
            (K.asiCruise - K.asiClimb) * ss(K.levelStart, K.levelEnd, p);
    s.vsi = vsiAt(p);
    s.alt = altAt(p);
    s.pitch = K.pitchDeg * pitchK;
    s.dy = pitchK * K.pitchBoxFrac * K.boxH / K.wrapH * 100;      // % of wrapper height
    s.hdg = K.hdgStart + (K.hdgEnd - K.hdgStart) * ss(K.levelStart, K.levelEnd, p);
    s.p1 = 1 - ss(K.plate1Out[0], K.plate1Out[1], p);
    s.p2 = ss(K.plate2In[0], K.plate2In[1], p) * (1 - ss(K.plate2Out[0], K.plate2Out[1], p));
    s.p3 = ss(K.plate3In[0], K.plate3In[1], p);
    s.veil = ss(K.veilUp[0], K.veilUp[1], p) * (1 - ss(K.veilDown[0], K.veilDown[1], p));
    s.clo = ss(K.cloudIn[0], K.cloudIn[1], p) * (1 - ss(K.cloudOut[0], K.cloudOut[1], p));
    s.cl = ss(K.cloudSpan[0], K.cloudSpan[1], p);
    s.rwo = 1 - ss(K.runwayFade[0], K.runwayFade[1], p);
    s.rwdy = K.runwayDrop * ss(K.rollEnd, K.runwayFade[1], p);
    var ur = (clamp(p, K.holdEnd, 0.40) - K.holdEnd) / (K.rollEnd - K.holdEnd);
    s.travel = K.runwayDash * ur * ur;                                 // dash phase ~ (p - 0.06)^2
    s.vd = K.veilDriftPx * (2 * clamp((p - K.veilDrift[0]) / (K.veilDrift[1] - K.veilDrift[0]), 0, 1) - 1);   // veil line-art drift, viewBox units
    s.gate = ss(K.bankGate[0], K.bankGate[1], p);
    return s;
  }

  /* runway centreline dashes: the dash i sits at z = ((i*period - travel) mod span) - len. It leaves through the near end when its far end
     reaches z = 0 (gone: both ends clipped at `cut`), and re-enters at the far end shrunk to nothing (fade over farA..farB), so a recycle never pops. */
  function dashGeom(i, travel) {
    var span = RW.period * RW.count, z = ((((i * RW.period - travel) % span) + span) % span) - RW.len;
    var zf = z + RW.len, on = z > 0.1 ? Math.min(RW.kk / z, RW.cut) : RW.cut;
    var of = zf > RW.kk / RW.cut ? RW.kk / zf : RW.cut;
    var f = 1 - ss(RW.farA, RW.farB, z);
    of = on - (on - of) * f;
    var h = Math.max(0, on - of), mid = (on + of) / 2;
    return { x: RW.vpx + RW.tilt * mid, y: RW.vpy + mid, sx: RW.wk * mid / 0.775, sy: h, of: of, on: on, z: z };
  }
  /* threshold key i (0..7): a stripe between lateral fractions f-w..f+w about the centreline, z from keyZ[0] to keyZ[1] minus the roll; never recycles */
  function keyQuad(i, travel) {
    var sg = i < 4 ? -1 : 1, f = sg * RW.keyF[i % 4], w = RW.keyW;
    var z0 = RW.keyZ[0] - travel, z1 = RW.keyZ[1] - travel;
    var on = z0 > 0.1 ? Math.min(RW.kk / z0, RW.cut) : RW.cut, of = z1 > RW.kk / RW.cut ? RW.kk / z1 : RW.cut;
    if (!(on - of > 0.05)) { var v0 = RW.vpx + ',' + RW.vpy; return v0 + ' ' + v0 + ' ' + v0 + ' ' + v0; }
    function X(o, ff) { return r1(RW.vpx + (RW.tilt + ff) * o); }
    return X(of, f - w) + ',' + r1(RW.vpy + of) + ' ' + X(of, f + w) + ',' + r1(RW.vpy + of) + ' ' + X(on, f + w) + ',' + r1(RW.vpy + on) + ' ' + X(on, f - w) + ',' + r1(RW.vpy + on);
  }
  /* the dash as a true perspective quad: centre x = vp + tilt * offset, half-width = (wk / 2) * offset, so all four
     corners (and so both long sides and the centre line) lie on lines through the vanishing point (RW.vpx, RW.vpy) */
  function dashQuad(g) {
    if (!(g.sy > 0.05)) { var v0 = RW.vpx + ',' + RW.vpy; return v0 + ' ' + v0 + ' ' + v0 + ' ' + v0; }
    var cf = RW.vpx + RW.tilt * g.of, cn = RW.vpx + RW.tilt * g.on, hf = RW.wk * g.of / 2, hn = RW.wk * g.on / 2, yf = RW.vpy + g.of, yn = RW.vpy + g.on;
    return r1(cf - hf) + ',' + r1(yf) + ' ' + r1(cf + hf) + ',' + r1(yf) + ' ' + r1(cn + hn) + ',' + r1(yn) + ' ' + r1(cn - hn) + ',' + r1(yn);
  }

  /* ── the module ── */
  var el = {}, cmd = 0, springRaf = 0, springTimer = 0, keyTimer = 0, drag = null;
  var start = { on: false, t: 1, raf: 0, timer: 0, t0: 0 };
  var thrShown = null, C = null, ariaNow = null, ariaText = null;

  function put(node, name, v) { C.set(node || C.scene, name, v); }

  function bankText(b) {
    var n = Math.round(Math.abs(b));
    return n === 0 ? 'Wings level' : 'Banking ' + (b < 0 ? 'left' : 'right') + ', ' + n + (n === 1 ? ' degree' : ' degrees');
  }

  /* on the ground the bank is gated to nothing in the picture, so the spoken text must not claim a bank */
  function yokeText(b, air) {
    var n = Math.round(Math.abs(b));
    if (n === 0) return 'Wings level';
    return air ? bankText(b) : 'Yoke ' + (b < 0 ? 'left' : 'right') + ', ' + n + (n === 1 ? ' degree' : ' degrees') + ', on the ground';
  }

  function cancelSpring() {
    if (springRaf) cancelAnimationFrame(springRaf); springRaf = 0;
    if (springTimer) clearTimeout(springTimer); springTimer = 0;
    if (keyTimer) clearTimeout(keyTimer); keyTimer = 0;
  }
  function spring() {
    cancelSpring();
    if (cmd === 0) return;
    if (C.reduced) { cmd = 0; C.requestRender(); return; }
    var from = cmd, t0 = performance.now(), dur = K.springMs;
    function done() { cancelSpring(); cmd = 0; C.requestRender(); }
    function tick(now) {
      var t = clamp((now - t0) / dur, 0, 1), e = 1 - Math.pow(1 - t, 3);
      cmd = from * (1 - e); C.requestRender();
      if (t >= 1) done(); else springRaf = requestAnimationFrame(tick);
    }
    springRaf = requestAnimationFrame(tick);
    springTimer = setTimeout(done, dur + 80);
  }

  function endStart() {
    if (!start.on) return;
    start.on = false; start.t = 1;
    if (start.raf) cancelAnimationFrame(start.raf); start.raf = 0;
    if (start.timer) clearTimeout(start.timer); start.timer = 0;
    C.requestRender();
  }
  function beginStart() {
    start.on = true; start.t = 0; start.t0 = performance.now();
    function tick(now) {
      if (!start.on) return;
      start.t = clamp((now - start.t0) / K.startMs, 0, 1); C.requestRender();
      if (start.t >= 1) endStart(); else start.raf = requestAnimationFrame(tick);
    }
    start.raf = requestAnimationFrame(tick);
    start.timer = setTimeout(endStart, K.startMs + 150);
    ['wheel', 'touchstart', 'keydown', 'scroll'].forEach(function (ev) { window.addEventListener(ev, endStart, { passive: true, once: true }); });
  }

  function wireYoke() {
    var g = el.yoke; if (!g) return;
    g.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      cancelSpring();
      var w = (C.box.getBoundingClientRect().width) || 600;
      drag = { id: e.pointerId, x0: e.clientX, c0: cmd, w: w, moved: false };
      try { g.setPointerCapture(e.pointerId); } catch (x) {}
    });
    g.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var dx = e.clientX - drag.x0;
      if (!drag.moved && Math.abs(dx) < 4) return;
      drag.moved = true;
      cmd = clamp(drag.c0 + dx / (drag.w * K.dragSpan) * K.bankMax, -K.bankMax, K.bankMax);
      C.requestRender();
    });
    function up(e) {
      if (!drag || (e && e.pointerId !== drag.id)) return;
      try { g.releasePointerCapture(drag.id); } catch (x) {}
      drag = null; spring();
    }
    g.addEventListener('pointerup', up); g.addEventListener('pointercancel', up); g.addEventListener('lostpointercapture', up);
    g.addEventListener('keydown', function (e) {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      var k = e.key, d = 0;
      if (k === 'ArrowLeft' || k === 'ArrowDown') d = -5;
      else if (k === 'ArrowRight' || k === 'ArrowUp') d = 5;
      else if (k === 'PageDown') d = -10;
      else if (k === 'PageUp') d = 10;
      if (d) {
        cancelSpring(); cmd = clamp(Math.round(cmd / 5) * 5 + d, -K.bankMax, K.bankMax);
        keyTimer = setTimeout(spring, K.keyIdleMs); C.requestRender(); e.preventDefault();
      } else if (k === 'Home' || k === 'Escape') {
        cancelSpring(); cmd = 0; C.requestRender(); e.preventDefault();
      }   /* End and everything else: not handled, default behaviour kept */
    });
  }

  function render(p, ctx) {
    C = ctx;
    var s = story(p), reduced = !!ctx.reduced;
    if (start.on && p > 0.0005) endStart();
    var gate = s.gate, bankW = cmd * gate;
    var run = start.on ? start.t : 1, ek = start.on ? 1 - run * run * (3 - 2 * run) : 0;

    put(null, '--ck-p1', r3(s.p1)); put(null, '--ck-p2', r3(s.p2)); put(null, '--ck-p3', r3(s.p3));
    put(null, '--ck-veil', r3(s.veil));
    put(null, '--ck-vd', r1(s.vd));
    put(null, '--ck-clo', r3(s.clo)); put(null, '--ck-cl', r3(reduced ? 0.5 : s.cl));
    put(null, '--ck-dy', r3(reduced ? 0 : s.dy));
    put(null, '--ck-wrap-rot', r3(reduced ? 0 : -bankW * K.worldBankGain));
    put(null, '--ck-rw-o', r3(s.rwo)); put(null, '--ck-rw-dy', r1(reduced ? 0 : s.rwdy));
    put(null, '--ck-thr', r3(s.thr));
    put(null, '--ck-asi', r1(s.asi)); put(null, '--ck-rpm', r1(s.rpm));
    put(null, '--ck-alt', r1(s.alt)); put(null, '--ck-vsi', r1(s.vsi));
    put(null, '--ck-hdg', r1(s.hdg)); put(null, '--ck-pitch', r3(s.pitch));
    put(null, '--ck-ai-roll', r3(bankW)); put(null, '--ck-ai-erect', r3(K.startTilt * ek));
    put(null, '--ck-tc', r3(bankW));
    put(null, '--ck-yoke', r3(cmd * K.yokeGain));
    put(null, '--ck-blade', r3(start.on ? 1 - ss(0.3, 0.75, run) : 0));
    put(null, '--ck-disc', r3(start.on ? ss(0.3, 0.75, run) : 1));

    if (s.rwo > 0.001) {
      var tr = reduced ? 0 : s.travel;
      for (var i = 0; i < el.dashes.length; i++) {
        var d = dashGeom(i, tr), n = el.dashes[i];
        n.setAttribute('points', dashQuad(d));
      }
      for (var j = 0; j < el.keys.length; j++) el.keys[j].setAttribute('points', keyQuad(j, tr));
    }

    if (el.yoke) {
      var vn = String(Math.round(cmd)), vt = yokeText(cmd, p >= K.groundP);
      if (vn !== ariaNow) { ariaNow = vn; el.yoke.setAttribute('aria-valuenow', vn); }
      if (vt !== ariaText) { ariaText = vt; el.yoke.setAttribute('aria-valuetext', vt); }
    }
    if (el.thr) {
      var air = p >= K.groundP;
      if (thrShown !== air) {
        thrShown = air;
        el.thr.hidden = air;
        if (air) el.thr.setAttribute('inert', ''); else el.thr.removeAttribute('inert');
      }
    }
  }

  function init(ctx) {
    C = ctx;
    var sc = ctx.scene; if (!sc) return;
    el.yoke = sc.querySelector('.ck-yoke-grip'); el.thr = sc.querySelector('.ck-throttle-grip');
    el.dashes = Array.prototype.slice.call(sc.querySelectorAll('.ck-dash'));
    el.keys = Array.prototype.slice.call(sc.querySelectorAll('.ck-pk'));
    wireYoke();
    if (el.thr) el.thr.addEventListener('click', function () {
      /* the button hides once the aircraft is airborne: hand focus to the yoke first so it is not dropped to <body> */
      if (el.yoke && document.activeElement === el.thr) { try { el.yoke.focus({ preventScroll: true }); } catch (x) {} }
      if (C.p < K.groundP && C.scrollToProgress) C.scrollToProgress(K.scrollTarget, true);
    });
    if (ctx.p === 0 && !ctx.reduced) beginStart();
  }

  (window.POV = window.POV || {}).cockpit = { init: init, render: render, _story: story, _K: K, _dash: dashGeom, _quad: dashQuad, _key: keyQuad, _RW: RW };
})();
