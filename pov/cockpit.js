/* COCKPIT: left seat of a PA-28, the full flight. render(p, ctx) is a pure function of p and explicit user state (bank).
   Everything the page sees is a CSS custom property on the scene (see pov/cockpit.css for the hero pose defaults).
   Storyboard (p of the pinned act): 0-.10 hold on the runway | .10-.16 full power, take-off roll | .16-.20 rotate, lift off |
   .20-.30 climb to 2,000 ft (airfield -> london cross-fade .22-.27) | .30-.46 London, 95 kt, zooming in | .46-.50 climb through cloud,
   swap london -> alps at .48 | .50-.64 Alps 5,500 ft, 105 kt | .64-.68 cloud, swap alps -> hong kong at .66 | .68-.82 Hong Kong, descending
   3,000 -> 1,500 ft | .82-.86 cloud, swap hong kong -> airfield at .84 | .86-.94 final approach (runway grows from far) |
   .94-.97 flare and touchdown (.955) | .97-.995 roll-out to a stop | .995-1 shut-down: the tacho has fallen to 0 and everything rests (the camera pulls back .955-.99 to the whole cockpit). Opening beat (one-shot at load, <= 1.4 s):
   the gyro erects, the tacho needle rises from 0 to idle, the airspeed and altimeter needles give one small settle. No propeller is drawn. */
(function () {
  'use strict';

  /* ── storyboard (the only place to tune the flight). Tables are [p, value] keyframes, smoothstep inside each segment. ── */
  var K = {
    asi:   [[0, 0], [0.10, 0], [0.16, 60], [0.20, 72], [0.30, 95], [0.46, 95], [0.50, 105], [0.64, 105], [0.68, 95], [0.82, 85], [0.86, 70], [0.94, 68], [0.97, 55], [0.995, 0], [1, 0]],
    thr:   [[0, 0.12], [0.10, 0.12], [0.16, 1], [0.30, 1], [0.34, 0.75], [0.455, 0.75], [0.47, 1], [0.50, 1], [0.52, 0.75], [0.635, 0.75], [0.68, 0.4], [0.82, 0.4], [0.86, 0.35], [0.94, 0.35], [0.97, 0.08], [0.995, 0], [1, 0]],
    rpm:   [[0, 900], [0.10, 900], [0.16, 2400], [0.30, 2400], [0.34, 2300], [0.455, 2300], [0.47, 2400], [0.50, 2400], [0.52, 2300], [0.64, 2300], [0.68, 1900], [0.82, 1900], [0.86, 1700], [0.94, 1700], [0.97, 1000], [0.985, 900], [0.995, 0], [1, 0]],
    hdg:   [[0, 92], [0.20, 92], [0.30, 130], [0.46, 130], [0.50, 160], [0.64, 160], [0.68, 75], [0.82, 75], [0.86, 92], [1, 92]],
    pitch: [[0, 0], [0.16, 0], [0.20, 8], [0.26, 7], [0.30, 0], [0.455, 0], [0.47, 6], [0.49, 6], [0.505, 0], [0.635, 0], [0.65, -2], [0.68, -3], [0.82, -3], [0.86, -2], [0.94, -2], [0.95, 4], [0.97, 3], [0.985, 0], [1, 0]],
    vsi:   [[0, 0], [0.16, 0], [0.205, 700], [0.27, 700], [0.30, 0], [0.455, 0], [0.47, 1400], [0.49, 1400], [0.505, 0], [0.635, 0], [0.648, -900], [0.66, -300], [0.82, -300], [0.86, -500], [0.94, -500], [0.955, 0], [1, 0]],
    fieldAlt: 250,
    /* altitude segments: the altimeter is the integral of the VSI profile, scaled per segment (story minutes per unit p; the cloud segments skip time) */
    altSeg: [ { a: 0.16, b: 0.30, dA: 1750 }, { a: 0.455, b: 0.505, dA: 3500 }, { a: 0.635, b: 0.66, dA: -2500 },
              { a: 0.66, b: 0.84, via: 0.82, dA: -1500 }, { a: 0.84, b: 0.955, end: 250 } ],
    pitchBoxFrac: 0.09, pitchDeg: 8,   // world shift at 8 degrees nose-up, fraction of box height
    wrapH: 1215, boxH: 900,            // plate wrapper height (1.80 scene widths, 16:9) vs box height (viewBox units)
    vp: [0.375, 0.36],                 // MIRROR of --ck-vp-x / --ck-vp-y in pov/cockpit.css (documentation only: the world SVG is drawn about the vanishing point)
    /* plates: london fades in over the airfield .22-.27 (airfield stays opaque underneath until .27); the three swaps cross-fade inside the fully opaque veil */
    plate: { lonIn: [0.22, 0.27], airOut: [0.27, 0.275], swap1: [0.474, 0.486], swap2: [0.654, 0.666], swap3: [0.834, 0.846] },
    veilAt: [0.48, 0.66, 0.84], veilRamp: [0.025, 0.012],   // veil: up c-.025..c-.012, opaque to c+.012, down to c+.025
    cloudRamp: [0.025, 0.010], cloudWin: 0.04, veilDriftPx: 80,
    /* forward zoom (fly INTO the scene), scale about the horizon point: [from p, to p, scale at from, scale at to] */
    zoom: { air1: [0.20, 0.27, 1, 1.15], lon: [0.27, 0.48, 1, 1.45], alp: [0.48, 0.66, 1, 1.35], hk: [0.66, 0.84, 1, 1.60], fin: [0.86, 0.94, 1, 1.25] },
    /* runway overlay: ground size = 1; far size on final, growing to 1 at touchdown */
    rwFade: [0.20, 0.27], rwDrop: 120, rwIn: [0.845, 0.87], rwScale: [0.86, 0.955], rwFar: 0.08,
    keyLand: 0.07,                     // share of the landing-roll travel the threshold keys follow (they stay in view at rest)
    dashSpeed: 18,                     // dash travel (aesthetic metres) per unit of integrated ASI
    start: { rpm: [0.05, 0.75], asi: 5, alt: 15 },   // opening beat: tacho rise (fraction of the beat), amplitude of the ASI (kt) and altimeter (ft) settle
    /* SCRIPTED BANK (degrees, + = right wing down): [p, deg] keyframes, smoothstep between them; zero on the ground, at every veiled swap (.48 .66 .84), at the
       no-JS hero pose (.57) and from short final to the end. Total bank = scripted + the visitor's yoke command, clamped to +-bankTotal. Pure in p: nothing moves while the page rests. */
    bankS: [[0, 0], [0.20, 0], [0.235, 6], [0.28, 0], [0.33, -9], [0.385, 0], [0.425, 7], [0.465, 0], [0.48, 0], [0.52, -8], [0.57, 0], [0.61, 8], [0.648, 0],
            [0.66, 0], [0.70, 10], [0.75, 0], [0.79, -7], [0.825, 0], [0.84, 0], [0.875, -5], [0.905, 0], [1, 0]],
    kTurn: 60,                         // deg of heading per (deg of bank x unit of p): 10 deg held over .05 of p = 30 deg on the DG
    pitchBank: 0.1, undAmp: 1, und: [[0.30, 0.48], [0.48, 0.66], [0.66, 0.84]],   // +1 deg nose-up per 10 deg of bank; one +-1 deg cycle per cruise scene, zero at its ends and middle
    bankTotal: 25, hdgFix: [0.905, 0.94],   // the net turning of the table (+1.5 deg) is eased out between these p so final lines up with the runway heading
    /* CAMERA (pure in p): the scene (4:3, 188.68% of the 5:6 box wide) is a close crop of the pilot's side until touchdown, then pulls back to the whole cockpit.
       --ck-cam-s scale (1 focused .. .53 wide), --ck-cam-x / --ck-cam-y translation as fractions of the scene's own size (applied before the scale, origin 0 0):
       focused (-.07, -.13) puts scene x .07 / y .13 at the box's top-left; wide (s .848 = box height / scene height, x -.159, y 0) puts scene (.5, .5) at the box
       centre: the box shows scene x .1875-.8125, y 0-1, the drawing fills the frame with no paper (5:6 box). */
    cam: { a: 0.955, b: 0.99, cut: 0.975, s1: 0.848, x0: -0.07, y0: -0.13, x1: -0.159, y1: 0 },
    /* SLIDE: a turn changes heading, so the world slides across the windscreen (inside the rotating wrapper). Fractions of the SCENE width: panK per degree of
       scripted heading offset (turning right moves scenery left), panUser per degree of the visitor's own bank; clamped to +-slideMax. wrapW = wrapper width in scene units (of 1200). */
    panK: 0.0055, panUser: 0.0045, slideMax: 0.26, wrapW: 2160,
    wisp: [0.21, 0.26, 0.90, 0.93],    // ambient forward-flight streaks: opacity gate (in, in, out, out), also closed by the veil and clouds
    bankMax: 20, yokeGain: 0.7, worldBankGain: 0.6, air: [[0.19, 0.21], [0.93, 0.95]],   // bank is live only when airborne
    dragSpan: 0.25,                    // box widths for full deflection
    springMs: 600, keyIdleMs: 1200,
    startMs: 1400, startTilt: 12,
    cueEnd: 0.12, scrollTarget: 0.2    // throttle cue shown while p < cueEnd; press scrolls to scrollTarget (take-off into the DEP chapter)
  };
  /* runway: z = distance ahead in aesthetic metres, screen offset below the horizon = kk / z. 16 centreline dashes (period 5, length 2.8) give 6+ legible dashes
     between the near edge and the vanishing point at rest. vpx/vpy = 0: the world SVG's origin IS the vanishing point (see the fragment); kk is in box units.
     ONE SHAPE PARAMETER u = (--ck-rw-s - rwFar) / (1 - rwFar), 0 at the first glimpse on final .. 1 on the ground, a pure function of p, sets the whole shape (rwShape):
       edge slope hw (half-width = hw * offset below the horizon): hwF .. hwG; near end yn: ynF .. ynG; far end yf: yfF .. 0 (an apex at the vanishing point on the ground).
     Ground: hwG = 4.52 puts the edges at x = -.10 and .85 of the box at the glareshield line (y = .50, 126 box units below the vanishing point). Everything else
     (dashes, keys) is laid out with the same slope, so every line of the runway runs through the vanishing point. Threshold keys: 4 stripes each side, f = fraction of hw. */
  var RW = { vpx: 0, vpy: 0, kk: 450, period: 5, count: 16, len: 2.8, cut: 260, tilt: 0, wkRel: 0.1125,
             farA: 48, farB: 72, keyZ: [5, 11], keyF: [0.20, 0.38, 0.56, 0.74], keyW: 0.07,
             hwG: 4.52, hwF: 0.9, ynG: 600, ynF: 34, yfF: 10 };
  var cur = { hw: RW.hwG, yn: RW.ynG, yf: 0 };   // the shape of the moment, set by render() before the polygons are laid out
  function rwShape(u) {
    u = clamp(u, 0, 1);
    return { hw: RW.hwF * Math.pow(RW.hwG / RW.hwF, u), yn: RW.ynF * Math.pow(RW.ynG / RW.ynF, u), yf: RW.yfF * (1 - u) };
  }

  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function ss(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function r3(v) { return String(Math.round(v * 1000) / 1000); }
  function r1(v) { return String(Math.round(v * 10) / 10); }


  /* runway centreline dashes: the dash i sits at z = ((i*period - travel) mod span) - len. It leaves through the near end when its far end
     reaches z = 0 (gone: both ends clipped at `cut`), and re-enters at the far end shrunk to nothing (fade over farA..farB), so a recycle never pops. */
  function dashGeom(i, travel) {
    var span = RW.period * RW.count, z = ((((i * RW.period - travel) % span) + span) % span) - RW.len;
    var zf = z + RW.len, on = z > 0.1 ? Math.min(RW.kk / z, RW.cut) : RW.cut;
    var of = zf > RW.kk / RW.cut ? RW.kk / zf : RW.cut;
    var f = 1 - ss(RW.farA, RW.farB, z);
    of = on - (on - of) * f;
    on = Math.min(on, cur.yn); of = Math.max(of, cur.yf);       // the runway has a far and a near end on final
    var h = Math.max(0, on - of), mid = (on + of) / 2;
    return { x: RW.vpx + RW.tilt * mid, y: RW.vpy + mid, sy: h, of: of, on: on, z: z };
  }
  /* threshold key i (0..7): a stripe between lateral fractions f-w..f+w about the centreline, z from keyZ[0] to keyZ[1] minus the roll; never recycles */
  function keyQuad(i, travel) {
    var sg = i < 4 ? -1 : 1, f = sg * RW.keyF[i % 4] * cur.hw, w = RW.keyW * cur.hw;
    var z0 = RW.keyZ[0] - travel, z1 = RW.keyZ[1] - travel;
    var on = z0 > 0.1 ? Math.min(RW.kk / z0, RW.cut) : RW.cut, of = z1 > RW.kk / RW.cut ? RW.kk / z1 : RW.cut;
    on = Math.min(on, cur.yn); of = Math.max(of, cur.yf);
    if (!(on - of > 0.05)) { var v0 = RW.vpx + ',' + RW.vpy; return v0 + ' ' + v0 + ' ' + v0 + ' ' + v0; }
    function X(o, ff) { return r1(RW.vpx + (RW.tilt + ff) * o); }
    return X(of, f - w) + ',' + r1(RW.vpy + of) + ' ' + X(of, f + w) + ',' + r1(RW.vpy + of) + ' ' + X(on, f + w) + ',' + r1(RW.vpy + on) + ' ' + X(on, f - w) + ',' + r1(RW.vpy + on);
  }
  /* the dash as a true perspective quad: centre x = vp + tilt * offset, half-width = (wkRel * hw / 2) * offset, so all four
     corners (and so both long sides and the centre line) lie on lines through the vanishing point (RW.vpx, RW.vpy) */
  function dashQuad(g) {
    if (!(g.sy > 0.05)) { var v0 = RW.vpx + ',' + RW.vpy; return v0 + ' ' + v0 + ' ' + v0 + ' ' + v0; }
    var cf = RW.vpx + RW.tilt * g.of, cn = RW.vpx + RW.tilt * g.on, hf = RW.wkRel * cur.hw * g.of / 2, hn = RW.wkRel * cur.hw * g.on / 2, yf = RW.vpy + g.of, yn = RW.vpy + g.on;
    return r1(cf - hf) + ',' + r1(yf) + ' ' + r1(cf + hf) + ',' + r1(yf) + ' ' + r1(cn + hn) + ',' + r1(yn) + ' ' + r1(cn - hn) + ',' + r1(yn);
  }

  /* ── the storyboard as plain pure functions of p, testable without the DOM ── */
  function kf(t, p) {
    if (p <= t[0][0]) return t[0][1];
    for (var i = 1; i < t.length; i++) if (p <= t[i][0]) { var a = t[i - 1], b = t[i]; return a[1] + (b[1] - a[1]) * ss(a[0], b[0], p); }
    return t[t.length - 1][1];
  }
  var N = 4000;
  /* altimeter: per-segment scale tau (story minutes per unit p) chosen so each segment lands exactly on its altitude; alt = field + integral of vsi*tau */
  var seg = (function () {
    var out = [], A = K.fieldAlt, i, s, I, I2;
    function integ(a, b) { var sum = 0, k0 = Math.round(a * N), k1 = Math.round(b * N), k; for (k = k0; k < k1; k++) sum += kf(K.vsi, (k + 0.5) / N) / N; return sum; }
    for (i = 0; i < K.altSeg.length; i++) {
      s = K.altSeg[i]; I = integ(s.a, s.b);
      var tau, dA;
      if (s.via) { I2 = integ(s.a, s.via); tau = s.dA / I2; dA = tau * I; }
      else { dA = s.end !== undefined ? s.end - A : s.dA; tau = dA / I; }
      out.push({ a: s.a, b: s.b, tau: tau, A0: A }); A += dA;
    }
    return out;
  })();
  var cum = (function () {
    var t = [0], s = 0, i, m, j;
    for (i = 0; i < N; i++) {
      m = (i + 0.5) / N; for (j = 0; j < seg.length; j++) if (m >= seg[j].a && m < seg[j].b) { s += kf(K.vsi, m) * seg[j].tau / N; break; }
      t.push(s);
    }
    return t;
  })();
  var gt = (function () {
    var t = [0], s = 0, i, m;
    for (i = 0; i < N; i++) { m = (i + 0.5) / N; if ((m >= 0.10 && m <= 0.20) || m >= 0.955) s += kf(K.asi, m) / N; t.push(s); }
    return t;
  })();
  /* heading offset: kTurn x the integral of the scripted bank, tabulated once */
  var hi = (function () {
    var t = [0], s = 0, i;
    for (i = 0; i < N; i++) { s += kf(K.bankS, (i + 0.5) / N) / N; t.push(s); }
    return t;
  })();
  var PHI;   // set once below, after the tables exist
  function tab(t, p) { var x = clamp(p, 0, 1) * N, i = Math.min(N - 1, Math.floor(x)); return t[i] + (t[i + 1] - t[i]) * (x - i); }
  PHI = (K.dashSpeed * tab(gt, 1)) % (RW.period * RW.count);   // the phase the whole flight leaves the dashes in (see story)
  function zoomOf(z, p) { return z[2] + (z[3] - z[2]) * ss(z[0], z[1], p); }
  function gate(p) { return ss(K.air[0][0], K.air[0][1], p) * (1 - ss(K.air[1][0], K.air[1][1], p)); }

  function bankS(p) { return kf(K.bankS, p); }
  function undulation(p) {
    for (var i = 0; i < K.und.length; i++) if (p > K.und[i][0] && p < K.und[i][1]) return K.undAmp * Math.sin(2 * Math.PI * (p - K.und[i][0]) / (K.und[i][1] - K.und[i][0]));
    return 0;
  }
  /* scripted = false (reduced motion): no scripted bank, heading offset or pitch term */
  function story(p, scripted) {
    var s = {}, c = K.plate, i, v, ev, d;
    if (scripted === undefined) scripted = true;
    s.asi = kf(K.asi, p); s.thr = kf(K.thr, p); s.rpm = kf(K.rpm, p); s.hdg = kf(K.hdg, p); s.pitch = kf(K.pitch, p);
    s.bs = scripted ? bankS(p) : 0; s.hoff = 0;
    if (scripted) {
      s.hoff = K.kTurn * (tab(hi, p) - tab(hi, 1) * ss(K.hdgFix[0], K.hdgFix[1], p));
      s.hdg += s.hoff;
      s.pitch += K.pitchBank * Math.abs(s.bs) + undulation(p);
    }
    s.vsi = clamp(kf(K.vsi, p), -2000, 2000); s.alt = K.fieldAlt + tab(cum, p);
    s.dy = s.pitch / K.pitchDeg * K.pitchBoxFrac * K.boxH / K.wrapH * 100;      // % of wrapper height
    s.p1 = p < 0.5 ? 1 - ss(c.airOut[0], c.airOut[1], p) : ss(c.swap3[0], c.swap3[1], p);
    s.p2 = ss(c.lonIn[0], c.lonIn[1], p) * (1 - ss(c.swap1[0], c.swap1[1], p));
    s.p3 = ss(c.swap1[0], c.swap1[1], p) * (1 - ss(c.swap2[0], c.swap2[1], p));
    s.p4 = ss(c.swap2[0], c.swap2[1], p) * (1 - ss(c.swap3[0], c.swap3[1], p));
    s.z1 = p < 0.5 ? 1 + (K.zoom.air1[3] - 1) * ss(K.zoom.air1[0], K.zoom.air1[1], p) * (1 - ss(0.28, 0.30, p)) : zoomOf(K.zoom.fin, p);
    s.z2 = zoomOf(K.zoom.lon, p); s.z3 = zoomOf(K.zoom.alp, p); s.z4 = zoomOf(K.zoom.hk, p);
    s.veil = 0; s.clo = 0; s.cl = 0;
    for (i = 0; i < K.veilAt.length; i++) {
      v = K.veilAt[i];
      s.veil = Math.max(s.veil, ss(v - K.veilRamp[0], v - K.veilRamp[1], p) * (1 - ss(v + K.veilRamp[1], v + K.veilRamp[0], p)));
      s.clo = Math.max(s.clo, ss(v - K.cloudRamp[0], v - K.cloudRamp[1], p) * (1 - ss(v + K.cloudRamp[1], v + K.cloudRamp[0], p)));
      if (Math.abs(p - v) < K.cloudWin) s.cl = (p - (v - K.cloudWin)) / (2 * K.cloudWin);
    }
    s.wisp = ss(K.wisp[0], K.wisp[1], p) * (1 - ss(K.wisp[2], K.wisp[3], p)) * (1 - s.veil) * (1 - s.clo);
    ev = p < 0.57 ? K.veilAt[0] : p < 0.75 ? K.veilAt[1] : K.veilAt[2];
    s.vd = K.veilDriftPx * (2 * clamp((p - (ev - 0.025)) / 0.05, 0, 1) - 1);
    s.rwo = p < 0.5 ? 1 - ss(K.rwFade[0], K.rwFade[1], p) : ss(K.rwIn[0], K.rwIn[1], p);
    s.rws = p < 0.5 ? 1 - (1 - K.rwFar) * ss(0.27, 0.30, p) : K.rwFar + (1 - K.rwFar) * ss(K.rwScale[0], K.rwScale[1], p);   // the runway SHAPE parameter (see RW)
    s.rwdy = K.rwDrop * ss(0.16, K.rwFade[1], p) * (1 - ss(0.82, 0.84, p));
    /* dash travel: after the flight the phase is eased (while the runway is invisible, p .5-.8) by PHI so that the stopped aircraft at p = 1 stands on EXACTLY the lattice of
       the stopped aircraft at p = 0 (travel = 0 mod the dash span). The threshold keys start fresh for the landing roll and creep by only K.keyLand of the roll. */
    s.travel = K.dashSpeed * tab(gt, p) - (p < 0.5 ? 0 : PHI * ss(0.5, 0.8, p));
    s.keyTravel = p < 0.5 ? K.dashSpeed * tab(gt, p) : K.keyLand * K.dashSpeed * (tab(gt, p) - tab(gt, 0.5));
    s.gate = gate(p);
    return s;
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
    var reduced = !!ctx.reduced, s = story(p, !reduced);
    if (start.on && p > 0.0005) endStart();
    var gt = s.gate, bankW = clamp(s.bs + cmd * gt, -K.bankTotal, K.bankTotal), yokeW = clamp(s.bs + cmd, -K.bankTotal, K.bankTotal);
    var run = start.on ? start.t : 1, ek = start.on ? 1 - run * run * (3 - 2 * run) : 0;

    put(null, '--ck-p1', r3(s.p1)); put(null, '--ck-p2', r3(s.p2)); put(null, '--ck-p3', r3(s.p3)); put(null, '--ck-p4', r3(s.p4));
    put(null, '--ck-z1', r3(reduced ? 1 : s.z1)); put(null, '--ck-z2', r3(reduced ? 1 : s.z2));
    put(null, '--ck-z3', r3(reduced ? 1 : s.z3)); put(null, '--ck-z4', r3(reduced ? 1 : s.z4));
    var ct = reduced ? (p >= K.cam.cut ? 1 : 0) : ss(K.cam.a, K.cam.b, p), cm = K.cam;
    put(null, '--ck-cam-s', r3(1 + (cm.s1 - 1) * ct)); put(null, '--ck-cam-x', r3(cm.x0 + (cm.x1 - cm.x0) * ct)); put(null, '--ck-cam-y', r3(cm.y0 + (cm.y1 - cm.y0) * ct));
    var slide = reduced ? 0 : clamp(-K.panK * s.hoff - K.panUser * cmd * gt, -K.slideMax, K.slideMax);
    put(null, '--ck-slide', r3(slide * 1200 / K.wrapW * 100));
    put(null, '--ck-wisp-o', r3(reduced ? 0 : s.wisp));
    put(null, '--ck-veil', r3(s.veil));
    put(null, '--ck-vd', r1(reduced ? 0 : s.vd));
    put(null, '--ck-clo', r3(s.clo)); put(null, '--ck-cl', r3(reduced ? 0.5 : s.cl));
    put(null, '--ck-dy', r3(reduced ? 0 : s.dy));
    put(null, '--ck-wrap-rot', r3(reduced ? 0 : -bankW * K.worldBankGain));
    put(null, '--ck-rw-o', r3(s.rwo)); put(null, '--ck-rw-dy', r1(reduced ? 0 : s.rwdy)); put(null, '--ck-rw-s', r3(s.rws));
    put(null, '--ck-thr', r3(s.thr));
    /* opening beat (start.on only, never after the first scroll): tacho rises from 0, ASI and altimeter settle once */
    var bk = K.start, sa = start.on ? Math.max(0, s.asi + bk.asi * Math.sin(run * Math.PI * 3) * (1 - run)) : s.asi, sl = start.on ? s.alt + bk.alt * Math.sin(run * Math.PI * 2.5) * (1 - run) : s.alt,
        sr = start.on ? s.rpm * ss(bk.rpm[0], bk.rpm[1], run) : s.rpm;
    put(null, '--ck-asi', r1(sa)); put(null, '--ck-rpm', r1(sr));
    put(null, '--ck-alt', r1(sl)); put(null, '--ck-vsi', r1(s.vsi));
    put(null, '--ck-hdg', r1(s.hdg)); put(null, '--ck-pitch', r3(s.pitch));
    put(null, '--ck-ai-roll', r3(bankW)); put(null, '--ck-ai-erect', r3(K.startTilt * ek));
    put(null, '--ck-tc', r3(bankW));
    put(null, '--ck-yoke', r3(yokeW * K.yokeGain));

    if (s.rwo > 0.001) {
      var tr = reduced ? 0 : s.travel, ktr = reduced ? 0 : s.keyTravel, sh = rwShape((s.rws - K.rwFar) / (1 - K.rwFar)), ym = Math.min(sh.yn, RW.cut);
      cur.hw = sh.hw; cur.yn = sh.yn; cur.yf = sh.yf;
      if (el.surf && el.edgeL && el.edgeR) {
        el.surf.setAttribute('points', r1(-sh.hw * sh.yf) + ',' + r1(sh.yf) + ' ' + r1(sh.hw * sh.yf) + ',' + r1(sh.yf) + ' ' + r1(sh.hw * ym) + ',' + r1(ym) + ' ' + r1(-sh.hw * ym) + ',' + r1(ym));
        el.edgeL.setAttribute('points', r1(-sh.hw * sh.yf) + ',' + r1(sh.yf) + ' ' + r1(-sh.hw * ym) + ',' + r1(ym));
        el.edgeR.setAttribute('points', r1(sh.hw * sh.yf) + ',' + r1(sh.yf) + ' ' + r1(sh.hw * ym) + ',' + r1(ym));
      }
      for (var i = 0; i < el.dashes.length; i++) {
        var d = dashGeom(i, tr), n = el.dashes[i];
        n.setAttribute('points', dashQuad(d));
      }
      for (var j = 0; j < el.keys.length; j++) el.keys[j].setAttribute('points', keyQuad(j, ktr));
    }

    if (el.yoke) {
      var vn = String(Math.round(cmd)), vt = yokeText(cmd, gt > 0.5);
      if (vn !== ariaNow) { ariaNow = vn; el.yoke.setAttribute('aria-valuenow', vn); }
      if (vt !== ariaText) { ariaText = vt; el.yoke.setAttribute('aria-valuetext', vt); }
    }
    if (el.thr) {
      var cue = p < K.cueEnd;
      if (thrShown !== cue) {
        thrShown = cue;
        el.thr.hidden = !cue;
        if (!cue) el.thr.setAttribute('inert', ''); else el.thr.removeAttribute('inert');
      }
    }
  }

  function init(ctx) {
    C = ctx;
    var sc = ctx.scene; if (!sc) return;
    el.yoke = sc.querySelector('.ck-yoke-grip'); el.thr = sc.querySelector('.ck-throttle-grip');
    el.dashes = Array.prototype.slice.call(sc.querySelectorAll('.ck-dash'));
    el.keys = Array.prototype.slice.call(sc.querySelectorAll('.ck-pk'));
    el.surf = sc.querySelector('.ck-rw-surface'); el.edgeL = sc.querySelector('.ck-rw-el'); el.edgeR = sc.querySelector('.ck-rw-er');
    wireYoke();
    if (el.thr) el.thr.addEventListener('click', function () {
      /* the button hides once the aircraft is airborne: hand focus to the yoke first so it is not dropped to <body> */
      if (el.yoke && document.activeElement === el.thr) { try { el.yoke.focus({ preventScroll: true }); } catch (x) {} }
      if (C.p < K.cueEnd && C.scrollToProgress) C.scrollToProgress(K.scrollTarget, true);
    });
    if (ctx.p === 0 && !ctx.reduced) beginStart();
  }

  (window.POV = window.POV || {}).cockpit = { init: init, render: render, _story: story, _K: K, _gate: gate, _dash: dashGeom, _quad: dashQuad, _key: keyQuad, _RW: RW, _shape: rwShape, _bankS: bankS, _slide: function (p, cmdv, scripted) { var st = story(p, scripted !== false), g2 = gate(p); return clamp(-K.panK * st.hoff - K.panUser * cmdv * g2, -K.slideMax, K.slideMax); } };
})();
