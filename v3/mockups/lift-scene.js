/* The chairlift, seen from the rider's seat. One camera, one small world in metres.
   Specification: v3/build/lift/PLAN.md. x right, y up, z forward; s = metres along the rope. */
(function () {
'use strict';
var $ = function (id) { return document.getElementById(id); };
var view = $('view'), cv = $('scene'), ctx = cv.getContext('2d'), snowCv = $('snow'), sctx = snowCv.getContext('2d');
var track = $('top'), rangeEl = $('range'), rainBtn = $('rain');
var PAPER = '#f5f2eb', INK = '#3d4350', TINT = '#dcdde9', WHITE = '#fdfcf9';
var RAD = Math.PI / 180, reduced = matchMedia('(prefers-reduced-motion: reduce)');
var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
var ss = function (a, b, v) { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
var lerp = function (a, b, t) { return a + (b - a) * t; };

/* ---------- 1. the journey: scroll fraction to metres and pose ---------- */
var AHEAD = { y: 0, z: 0, p: -8 }, STEEP = { y: 0, z: 0, p: -4 }, DOWN = { y: -0.06, z: 0.30, p: -50 }, CREST = { y: 0, z: 0, p: -5 };
var TRAVEL = [[0, 0], [.13, 10], [.20, 28], [.34, 42], [.43, 85], [.53, 90], [.61, 132], [.74, 150], [.82, 228], [.90, 246], [1, 290]];
var POSES = [[0, AHEAD], [.12, AHEAD], [.20, DOWN], [.52, DOWN], [.61, STEEP], [.74, STEEP], [.82, CREST], [1, CREST]];
/* fade in from, to; fade out from, to */
var BEATS = [[-2, -1, .115, .14], [.17, .20, .335, .36], [.385, .41, .52, .545], [.60, .63, .735, .76], [.80, .825, .90, .92], [.935, .96, 2, 3]];
var LABELS = [
 'The view from a chairlift seat just above the bottom station: the chair ahead with two riders, a lift tower and spruces up the slope',
 'Looking down past your own skis at the piste five metres below',
 'Looking down as the ground drops away into a gully, with treetops and small skiers far below',
 'Looking up the steep part of the line, with a tower and empty chairs coming down',
 'The crest of the climb, with the Alps rising over the ridge',
 'The top station in the snow, with the whole Alps range behind it'];

/* monotone cubic through the travel keys (Fritsch-Carlson), so the lift never runs backwards */
var tan = (function () {
 var n = TRAVEL.length, d = [], m = [], i;
 for (i = 0; i < n - 1; i++) d[i] = (TRAVEL[i + 1][1] - TRAVEL[i][1]) / (TRAVEL[i + 1][0] - TRAVEL[i][0]);
 m[0] = d[0]; m[n - 1] = d[n - 2];
 for (i = 1; i < n - 1; i++) m[i] = 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]);
 return m;
})();
function metres(f) {
 var i = 0; while (i < TRAVEL.length - 2 && f > TRAVEL[i + 1][0]) i++;
 var a = TRAVEL[i], b = TRAVEL[i + 1], h = b[0] - a[0], t = clamp((f - a[0]) / h, 0, 1), t2 = t * t, t3 = t2 * t;
 return (2 * t3 - 3 * t2 + 1) * a[1] + (t3 - 2 * t2 + t) * h * tan[i] + (-2 * t3 + 3 * t2) * b[1] + (t3 - t2) * h * tan[i + 1];
}
function pose(f) {
 var i = 0; while (i < POSES.length - 2 && f > POSES[i + 1][0]) i++;
 var a = POSES[i][1], b = POSES[i + 1][1], t = ss(POSES[i][0], POSES[i + 1][0], f);
 return { y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t), p: lerp(a.p, b.p, t) * RAD };
}

/* ---------- 2. the line and the ground ---------- */
var S0 = -12, S1 = 420, DS = .5, TOP = 318, ROPE = 2.6, SKI = 1.14;
var tabZ = [], tabR = [];
/* The rope runs almost straight from tower to tower and changes angle only where a tower holds it:
   [tower, degrees after it]. Each span sags by about a quarter of a metre. */
var LINE = [[S0, 8], [20, 11.5], [64, 23], [118, 23], [162, 23], [206, 14], [222, 5], [262, 3.5], [TOP, 0]];
function slope(s) {
 var i = 0; while (i < LINE.length - 1 && s >= LINE[i + 1][0]) i++;
 var a = LINE[0][1], k; for (k = 1; k < LINE.length; k++) a += (LINE[k][1] - LINE[k - 1][1]) * ss(LINE[k][0] - 4, LINE[k][0] + 4, s);
 if (i < LINE.length - 1) { k = (s - LINE[i][0]) / (LINE[i + 1][0] - LINE[i][0]); a += 1.3 * (2 * k - 1) * ss(0, .1, k) * (1 - ss(.9, 1, k)); }
 return a;
}
(function () {
 var z = 0, r = 0, i, n = (S1 - S0) / DS;
 for (i = 0; i <= n; i++) {
  var s = S0 + i * DS, a = slope(s) - 26 * ss(TOP + 12, TOP + 60, s);
  tabZ[i] = z; tabR[i] = r; z += Math.cos(a * RAD) * DS; r += Math.sin(a * RAD) * DS;
 }
})();
function tab(t, s) { var k = clamp((s - S0) / DS, 0, t.length - 1.001), i = k | 0; return t[i] + (t[i + 1] - t[i]) * (k - i); }
var Z = function (s) { return tab(tabZ, s); }, R = function (s) { return tab(tabR, s); };
function clear(s) { /* metres of air under the skis */
 var g = (s - 92) / 14.5;
 return 4.4 + .7 * ss(0, 30, s) + 10.9 * Math.exp(-g * g / 2) + 1.6 * ss(128, 160, s) * (1 - ss(190, 226, s)) - 3.5 * ss(262, 312, s);
}
function ground(x, s) {
 var ax = Math.abs(x + 2), a = ss(7, 38, ax);
 var side = .06 * Math.max(0, ax - 12) * (1 - ss(200, 250, s));
 return R(s) - ROPE - SKI - clear(s) + side + a * (.9 * Math.sin(x / 17 + s / 31) + 1.3 * Math.sin(x / 41 + 1.3));
}

/* ---------- 3. the camera ---------- */
var W = 0, H = 0, F = 0, dpr = 1, sinP = 0, cosP = 1, Ey = 0, Ez = 0, U = 1;
function proj(x, y, z) {
 y -= Ey; z -= Ez;
 var d = y * sinP + z * cosP;
 if (d <= .05) return null;
 return { x: W / 2 + F * x / d, y: H / 2 - F * (y * cosP - z * sinP) / d, d: d };
}

/* ---------- 4. sprites: smaller copies for distance, paler with depth ---------- */
var DIR = '../art/sprites/lift/', FADES = [0, .2, .38, .54], sprites = {};
function load(name, src, clean) {
 var im = new Image(), sp = sprites[name] = { ok: false, v: {} };
 im.onload = function () {
  var c = document.createElement('canvas'); c.width = sp.w = im.naturalWidth; c.height = sp.h = im.naturalHeight;
  var g = c.getContext('2d'); g.drawImage(im, 0, 0);
  (clean || []).forEach(function (r) { g.clearRect(r[0], r[1], r[2], r[3]); }); /* rope stubs: the real rope is drawn by projection */
  sp.v['0/0'] = c; sp.ok = true; dirty = true; request();
 };
 im.src = DIR + src + '.webp';
}
function pick(name, fade, px) { /* px: wanted width in device pixels */
 var sp = sprites[name], l = 0;
 while (l < 6 && sp.w / Math.pow(2, l + 1) >= px) l++;
 return variant(sp, l, fade);
}
function variant(sp, l, fade) {
 var k = l + '/' + fade; if (sp.v[k]) return sp.v[k];
 var from = l ? variant(sp, l - 1, fade) : variant(sp, 0, 0), c = document.createElement('canvas');
 c.width = Math.max(1, Math.round(sp.w / Math.pow(2, l))); c.height = Math.max(1, Math.round(sp.h / Math.pow(2, l)));
 var g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(from, 0, 0, c.width, c.height);
 if (!l && fade) { g.globalCompositeOperation = 'source-atop'; g.globalAlpha = FADES[fade]; g.fillStyle = PAPER; g.fillRect(0, 0, c.width, c.height); }
 return sp.v[k] = c;
}
var fadeAt = function (d) { return d < 55 ? 0 : d < 100 ? 1 : d < 165 ? 2 : 3; };

/* An upright board standing at (x, z): puts the canvas into metres, origin at the top, y running down. */
function board(x, yTop, yBot, z) {
 var a = proj(x, yTop, z), b = proj(x, yBot, z);
 if (!a || !b || a.d < .8 || b.d < .8) return null;
 var m = F / ((a.d + b.d) / 2), h = yTop - yBot;
 ctx.setTransform(m * dpr, 0, (b.x - a.x) / h * dpr, (b.y - a.y) / h * dpr, a.x * dpr, a.y * dpr);
 return { m: m, d: (a.d + b.d) / 2, a: a, b: b };
}
var flat = function () { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
/* list: [source y0, y1, metres from, metres to] */
function slices(name, fade, wantW, mpp, cx, list, flip) {
 var im = pick(name, fade, wantW), sp = sprites[name], ky = im.height / sp.h;
 if (flip) ctx.scale(-1, 1);
 for (var i = 0; i < list.length; i++) { var q = list[i];
  ctx.drawImage(im, 0, q[0] * ky, im.width, (q[1] - q[0]) * ky, -cx * mpp, q[2], sp.w * mpp, q[3] - q[2] + (i < list.length - 1 ? .012 : 0)); }
}

/* ---------- 5. what stands in the world ---------- */
var STEP = 3, N = Math.floor((S1 - S0) / STEP), cells = [], seed = 20;
var rnd = function () { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
for (var i = 0; i <= N; i++) cells.push([]);
var cell = function (s) { return clamp(Math.floor((s - S0) / STEP), 0, N); };
var put = function (s, o) { o.s = s; cells[cell(s)].push(o); };

/* trunk position across the sprite, width over height */
var TREES = { tall: [205 / 415, 415 / 760], small: [184 / 372, 372 / 520], pair: [207 / 582, 582 / 760] };
function tree(x, s, h, kind) { put(s, { t: 'tree', x: x, h: h, k: kind }); }
(function () {
 var s, side, row, x, h, w;
 var glade = function (s, x) { return s > 82 && s < 126 && Math.abs(x) < 19; }; /* the gully is planted by hand */
 /* the edge of the cut: big trees 9 to 18 m either side of our rope, branches clear of both ropes */
 for (side = -1; side < 2; side += 2) for (row = 0; row < 2; row++) for (s = row ? 10 : 8; s < 204; s += (row ? 5.5 : 4.2) + rnd() * 3) {
  h = 11 + rnd() * 7; h *= 1 - .3 * ss(178, 204, s); h = Math.max(8, h); w = rnd() < .72 ? 'tall' : 'small';
  var reach = h * TREES[w][1] / 2, near = Math.max(9, (side > 0 ? 4.3 : 6.8) + reach);
  x = side * Math.min(18, near + (row ? 3.4 : 0) + rnd() * (row ? 4 : 1.2));
  if (glade(s, x) || (side > 0 && s > 17 && s < 28 && x < 13.5)) continue; /* room for the hut */
  tree(x, s, h, w);
 }
 /* the forest behind it, thinning to a few small trees at the top */
 for (s = 4; s < 330; s += 2.6) for (side = -1; side < 2; side += 2) for (row = 0; row < 3; row++) {
  var high = ss(190, 212, s), r = rnd(), r2 = rnd(), k = rnd(); x = side * (19 + row * 9 + rnd() * 8);
  var wood = .5 + .5 * Math.sin(s / 19 + side * 1.7 + row * .8);
  if (r > (.24 + .42 * wood) * (1 - .84 * high) || glade(s, x)) continue;
  tree(x, s + rnd() * 2, Math.max(8 - 2.5 * high, lerp(9, 17, r2) * (1 - .45 * high)), k < .5 ? 'tall' : k < .75 ? 'pair' : 'small');
 }
 [[5.4, 97, 8, 'small'], [8.6, 93, 9, 'tall'], [5.2, 90, 8, 'tall'], [9.8, 98, 8.2, 'tall'], [-7.8, 98, 8, 'tall'], [-8.6, 93.5, 8.4, 'small'], [-7.2, 89, 8, 'tall'], [-11.5, 97, 9, 'tall'], [9.4, 87, 9, 'small'], [6.4, 94, 8, 'tall'], [-6.9, 95, 8, 'tall']].forEach(function (q) { tree(q[0], q[1], q[2], q[3]); });
})();
/* piste poles, and a snow fence along the open crest */
[[4.6, 9], [4.8, 33], [-8.4, 15], [-8.2, 34], [4.4, 134], [4.9, 147], [4.5, 160], [4.8, 173], [4.6, 186], [-8.2, 142], [-8.1, 156], [-8.3, 170], [-8.2, 184], [-9, 226], [-9.2, 238], [-9.1, 250], [-9.3, 262], [-9, 274], [4.7, 308]].forEach(function (q) { put(q[1], { t: 'pole', x: q[0] }); });
for (i = 0; i < 14; i++) put(233 + i * 3, { t: 'fence', x: 6.4 + .5 * Math.sin(i / 3), x2: 6.4 + .5 * Math.sin((i + 1) / 3) });
LINE.slice(1, -1).forEach(function (q) { put(q[0], { t: 'tower' }); });
put(23, { t: 'hut', x: 5.2, w: 2.8, h: 2.7 });
put(TOP + 5, { t: 'hut', x: 5.4, w: 3.6, h: 3 });
put(TOP, { t: 'station' });

/* strokes on the snow, cut into short runs and filed under the strip they lie in */
function stroke(pts, w, a) { for (var i = 1; i < pts.length; i++) { var p = pts[i - 1], q = pts[i]; put(Math.min(p[1], q[1]), { t: 'ink', a: p, b: q, w: w, o: a }); } }
(function () {
 var s, i, p, q, k;
 /* a pair of tracks per skier */
 [[1.8, -2, 178, 2.1, 6.4, 0], [-7.6, 26, 150, 1.6, 5.1, 2], [4.4, 34, 205, 1.3, 7.7, 1], [3.4, 222, 316, 1.5, 9, 0], [-8.8, 236, 312, 1.1, 7, 1], [-1.2, 124, 208, 1.7, 5.7, 2]].forEach(function (t) {
  p = []; q = [];
  for (s = t[1]; s <= t[2]; s += 1) { var c = t[0] + t[3] * Math.sin(s / t[4] + t[5]), w = .16; p.push([c - w, s]); q.push([c + w, s]); }
  stroke(p, .03, .42); stroke(q, .03, .42);
 });
 /* piste edges, broken */
 [[7.4, 1], [-11.6, -1]].forEach(function (e) {
  for (s = 0; s < 300; s += 17) { p = []; k = s + 7 + rnd() * 7; for (i = s; i < k; i += 1.5) p.push([e[0] + 1.1 * Math.sin(i / 15 + e[1]) - e[1] * 1.6 * Math.exp(-Math.pow((i - 94) / 16, 2)), i]); stroke(p, .05, .6); }
 });
 /* contours: short strokes across the slope */
 for (i = 0; i < 215; i++) {
  s = i < 150 ? rnd() * 326 : i < 170 ? rnd() * 24 : 130 + rnd() * 75; var x = (rnd() - .5) * (i < 150 ? 90 : 20), len = 2 + rnd() * 6; p = [];
  for (k = 0; k <= 12; k++) p.push([x + len * k / 12, s + .1 * len * Math.sin(k / 12 * 3.1) * (i % 2 ? 1 : -1)]);
  stroke(p, .035, .34);
 }
})();

/* ---------- 6. drawing ---------- */
function drawTree(o, z) {
 var sp = sprites[o.k]; if (!sp.ok) return;
 var T = TREES[o.k], w = o.h * T[1], y0 = ground(o.x, o.s) - .15, y1 = y0 + o.h, dz = Math.hypot(z - Ez, o.x);
 /* from above, the near branches hang below the trunk's foot */
 var down = Math.max(0, Ey - (y0 + o.h / 2)), hyp = Math.hypot(down, dz);
 y0 -= Math.min(.32 * w * down / hyp / Math.max(.25, dz / hyp), .4 * o.h);
 var a = depth(y1, z), b = depth(y0, z), far = Math.max(a, b);
 if (far < .8 || (Math.abs(o.x) - w) * F / far > W / 2) return;
 upright(o.k, o.x, y1, z, w, T[0] * w, [[0, sp.h, 0, y1 - y0]]);
}
var depth = function (y, z) { return (y - Ey) * sinP + (z - Ez) * cosP; };
/* Something tall and close has its foot and its top at different depths, so it is drawn in bands, each at its
   own depth. list: [source y0, y1, metres below the top from, to]; cx: metres from the left edge to the axis. */
function upright(name, x, top, z, w, cx, list) {
 var sp = sprites[name], end = list[list.length - 1][3], a = depth(top, z), b = depth(top - end, z), mid = Math.max(1, (a + b) / 2);
 var im = pick(name, fadeAt(mid), w * F / mid * dpr), ky = im.height / sp.h;
 var total = clamp(Math.ceil(Math.abs(a - b) / Math.max(.8, Math.min(a, b)) / .007), 1, 140);
 list.forEach(function (q) {
  var n = Math.max(1, Math.round(total * (q[3] - q[2]) / end)), h = (q[3] - q[2]) / n, i, ya, p, r, m;
  for (i = 0; i < n; i++) {
   ya = top - q[2] - h * i; if (depth(ya, z) < .7 || depth(ya - h, z) < .7) continue;
   p = proj(x, ya, z); r = proj(x, ya - h, z); if (r.y < -2 || p.y > H + 2) continue;
   m = 2 * F / (p.d + r.d);
   ctx.setTransform(m * dpr, 0, (r.x - p.x) / h * dpr, (r.y - p.y) / h * dpr, p.x * dpr, p.y * dpr);
   ctx.drawImage(im, 0, (q[0] + (q[1] - q[0]) * i / n) * ky, im.width, (q[1] - q[0]) / n * ky, -cx, 0, w, h + (ya - h > top - end + .001 ? .6 / m : 0));
  }
 });
 flat();
}
function chair(kind, x, s) {
 var sp = sprites[kind]; if (!sp.ok) return;
 var y = R(s), z = Z(s), b = board(x, y, y - 3.8, z), m, e, c; if (!b) return flat();
 if (b.a.x < -b.m * 2 || b.a.x > W + b.m * 2) return flat();
 /* the sprite's hanger is short: only its straight arm is lengthened, to the 2.6 m of the plan */
 if (kind === 'riders') { m = 2.2 / 488; e = 1.2; c = 62;
  slices(kind, fadeAt(b.d), 2.2 * b.m * dpr, m, 244, [[0, 86, -c * m, (86 - c) * m], [86, 178, (86 - c) * m, (178 - c) * m + e], [178, 640, (178 - c) * m + e, (640 - c) * m + e]]);
 } else { m = 2.2 / 522; e = 1.3; c = 47;
  slices(kind, fadeAt(b.d), 2.2 * b.m * dpr, m, 291, [[0, 72, -c * m, (72 - c) * m], [72, 178, (72 - c) * m, (178 - c) * m + e], [178, 640, (178 - c) * m + e, (640 - c) * m + e]], x < -1);
 }
 flat();
}
function tower(s) {
 if (!sprites.tower.ok) return;
 var m = 5 / 431, c = 128 * m, top = R(s) + c, h = top - ground(-2.5, s) + .1;
 upright('tower', -2.5, top, Z(s), 510 * m, 262 * m, [[0, 212, 0, 212 * m], [212, 690, 212 * m, h - 70 * m], [690, 760, h - 70 * m, h]]);
}
function face(pts, fill, lw, open) {
 /* cut off whatever lies behind the eye, so a wall we are passing keeps its shape */
 var out = [], i, a, b, da, db, t, q, near = .4, n = pts.length;
 for (i = 0; i < n; i++) {
  a = pts[i]; b = pts[(i + 1) % n]; da = depth(a[1], a[2]) - near; db = depth(b[1], b[2]) - near;
  if (da >= 0) out.push(a);
  if ((da < 0) !== (db < 0) && !(open && i === n - 1)) { t = da / (da - db); out.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]); }
 }
 if (out.length < 2) return;
 ctx.beginPath();
 for (i = 0; i < out.length; i++) { q = proj(out[i][0], out[i][1], out[i][2]); if (i) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); }
 if (!open) ctx.closePath();
 if (fill) { ctx.fillStyle = fill; ctx.fill(); }
 if (lw) { ctx.lineWidth = lw; ctx.strokeStyle = INK; ctx.stroke(); }
}
function foot(xa, xb, s, z, lw) { /* drifted snow where something stands */
 var p = [], i, u; for (i = 0; i <= 8; i++) { u = i / 8; p.push([lerp(xa, xb, u), ground(lerp(xa, xb, u), s) - .1 + .22 * Math.sin(Math.PI * u), z - .1]); }
 face(p, PAPER, 0); face(p, null, lw * .8, true);
}
function hut(o, z) {
 if (z - Ez < .5) return;
 var x0 = o.x, x1 = o.x + o.w, z1 = z + 2.6, g = ground(x0, o.s) - .3, t = g + o.h, lw = clamp(.045 * F / Math.max(1, z - Ez), .7, 2.2), e = .3, sn = .3;
 var xm = (x0 + x1) / 2, pk = t + .9;
 face([[x0, g, z], [x0, g, z1], [x0, t, z1], [x0, t, z]], TINT, lw);
 face([[x0, g, z], [x1, g, z], [x1, t, z], [xm, pk, z], [x0, t, z]], WHITE, lw);
 face([[x0 + .3, g + .1, z], [x0 + 1.1, g + .1, z], [x0 + 1.1, g + 2, z], [x0 + .3, g + 2, z]], TINT, lw * .8);
 face([[x1 - 1.2, g + 1.1, z], [x1 - .35, g + 1.1, z], [x1 - .35, g + 1.9, z], [x1 - 1.2, g + 1.9, z]], '#c9ccdd', lw * .8);
 foot(x0 - .7, x1 + .7, o.s, z, lw);
 [[x0 - e, x0], [x1 + e, x1]].forEach(function (q) { var y = t - .25;
  face([[xm, pk + sn, z - e], [q[0], y + sn, z - e], [q[0], y + sn, z1 + e], [xm, pk + sn, z1 + e]], WHITE, lw);
  face([[xm, pk, z - e], [q[0], y, z - e], [q[0], y + sn, z - e], [xm, pk + sn, z - e]], WHITE, lw);
 });
}
function station(z) {
 var y = R(TOP), lw = clamp(.05 * F / (z - Ez), .8, 2.4), a = [], b = [], i, q;
 function post(x, zz) { var g0 = ground(x, TOP) - .2; face([[x - .14, g0, zz], [x + .14, g0, zz], [x + .14, y + .9, zz], [x - .14, y + .9, zz]], TINT, lw); foot(x - .7, x + .7, TOP, zz, lw); }
 post(-6.3, z + 5); post(1.3, z + 5);
 for (i = 0; i <= 40; i++) { q = i / 40 * Math.PI * 2; a.push([-2.5 + 2.5 * Math.cos(q), y + .06, z + 2 + 2.5 * Math.sin(q)]); b.push([-2.5 + 2.5 * Math.cos(q), y - .16, z + 2 + 2.5 * Math.sin(q)]); }
 face(b, TINT, lw); face(a, null, lw);
 for (i = 0; i < 6; i++) { q = i / 6 * Math.PI; face([[-2.5 - 2.5 * Math.cos(q), y, z + 2 - 2.5 * Math.sin(q)], [-2.5 + 2.5 * Math.cos(q), y, z + 2 + 2.5 * Math.sin(q)]], null, lw * .7, true); }
 face([[-2.7, y - .5, z + 2], [-2.3, y - .5, z + 2], [-2.3, y + .9, z + 2], [-2.7, y + .9, z + 2]], WHITE, lw);
 post(-6.3, z - 1); post(1.3, z - 1);
 /* roof: a slab with snow on it */
 face([[-7, y + .9, z - 1.6], [2, y + .9, z - 1.6], [2, y + .9, z + 5.6], [-7, y + .9, z + 5.6]], TINT, lw);
 face([[-7, y + .9, z - 1.6], [2, y + .9, z - 1.6], [2, y + 1.3, z - 1.6], [-7, y + 1.3, z - 1.6]], TINT, lw);
 var cap = [[-7.1, y + 1.3, z - 1.6]]; for (i = 0; i <= 16; i++) cap.push([-7.1 + 9.2 * i / 16, y + 1.72 + .1 * Math.sin(i * .9) - .34 * Math.pow(Math.abs(i - 8) / 8, 6), z - 1.6]); cap.push([2.1, y + 1.3, z - 1.6]);
 face(cap, WHITE, lw);
}
/* a skier coming down towards us, 1.75 m, in metres with the feet at y = 1.75; turn runs from -1 to 1 */
function skier(x, s, turn) {
 var g = ground(x, s), z = Z(s), b = board(x, g + 1.75, g, z); if (!b || b.d < 2.5) return flat();
 var lw = clamp(1.3 * U / b.m, .016, .07), c = turn, i;
 function line(p) { ctx.beginPath(); for (var i = 0; i < p.length; i += 2) { if (i) ctx.lineTo(p[i], p[i + 1]); else ctx.moveTo(p[i], p[i + 1]); } }
 function limb(w, p, fill) { line(p); ctx.strokeStyle = INK; ctx.lineWidth = w + 2 * lw; ctx.stroke(); ctx.strokeStyle = fill; ctx.lineWidth = w; ctx.stroke(); }
 var fx = .16 * c, dx = .8 * Math.sin(c), dy = .42 * Math.cos(c);
 for (i = -1; i < 2; i += 2) limb(.07, [fx + i * .15 - dx * .8, 1.75 - dy * .8, fx + i * .15 + dx, 1.75 + dy], WHITE);
 for (i = -1; i < 2; i += 2) { ctx.strokeStyle = INK; ctx.lineWidth = lw; line([-.1 * c + i * .42, .92, -.1 * c + i * .7, 1.62]); ctx.stroke(); }
 for (i = -1; i < 2; i += 2) limb(.15, [-.04 * c + i * .1, .95, .1 * c + i * .19, 1.32, fx + i * .15, 1.68], '#a9adc6');
 for (i = -1; i < 2; i += 2) limb(.11, [-.1 * c + i * .2, .46, -.1 * c + i * .36, .72, -.1 * c + i * .42, .92], TINT);
 line([-.1 * c - .2, .36, -.1 * c + .2, .36, -.1 * c + .27, .62, -.03 * c + .22, 1.06, -.03 * c - .22, 1.06, -.1 * c - .27, .62]); ctx.closePath();
 ctx.fillStyle = TINT; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = lw; ctx.stroke();
 line([-.1 * c, .36, -.05 * c, 1.06]); ctx.stroke();
 ctx.beginPath(); ctx.arc(-.12 * c, .17, .165, 0, 7); ctx.fillStyle = WHITE; ctx.fill(); ctx.stroke();
 ctx.beginPath(); ctx.ellipse(-.12 * c + .03 * c, .2, .11, .055, 0, 0, 7); ctx.fillStyle = INK; ctx.fill();
 flat();
}
function pole(x, s) {
 var g = ground(x, s), z = Z(s), b = board(x, g + 1.9, g - .05, z); if (!b || b.d < 1.5) return flat();
 var lw = clamp(1.2 * U / b.m, .014, .06);
 ctx.fillStyle = INK; ctx.fillRect(-.035 - lw, -lw, .07 + 2 * lw, 1.95 + lw); ctx.fillStyle = WHITE; ctx.fillRect(-.035, .5, .07, 1.45);
 ctx.beginPath(); ctx.arc(0, .16, .17, 0, 7); ctx.fillStyle = TINT; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = lw; ctx.stroke();
 flat();
}
/* a 3 m run of slatted snow fence, going away from us */
function fence(o, z) {
 var z1 = Z(o.s + 3), g0 = ground(o.x, o.s), g1 = ground(o.x2, o.s + 3), d = Math.max(1.5, z - Ez), lw = clamp(.022 * F / d, .2, 2), i, u, x, g, zz;
 if (z - Ez < 1) return;
 [.4, .95].forEach(function (h) { face([[o.x, g0 + h, z], [o.x2, g1 + h, z1]], null, lw * .8, true); });
 for (i = 0; i < 12; i++) { u = i / 12; x = lerp(o.x, o.x2, u); g = lerp(g0, g1, u); zz = lerp(z, z1, u); face([[x, g + .12, zz - .045], [x, g + .12, zz + .045], [x, g + 1.15, zz + .045], [x, g + 1.15, zz - .045]], WHITE, lw * .7); }
 face([[o.x - .05, g0 - .1, z], [o.x + .05, g0 - .1, z], [o.x + .05, g0 + 1.4, z], [o.x - .05, g0 + 1.4, z]], TINT, lw);
}

/* The range is fixed to angles: foot at -4 degrees, highest peak at +17, no parallax. */
var PEAK = 1800, BEARING = 13;
function rangeAt(p) {
 var c = CREST.p * RAD, k = F * (Math.tan(17 * RAD - c) - Math.tan(-4 * RAD - c)) / 552;
 return { k: k, x: W / 2 + F * Math.tan(BEARING * RAD) - PEAK * k, y: H / 2 - F * Math.tan(-4 * RAD - p) - 552 * k };
}
function alps(p) {
 if (!sprites.alps.ok) return;
 var r = rangeAt(p), w = 2880 * r.k, h = 552 * r.k; if (r.y > H || r.y + h < 0) return;
 var im = pick('alps', 0, w * dpr);
 ctx.drawImage(im, r.x, r.y, w, h); /* one copy is always wider than the window */
}

var COLS = [-260, -170, -110, -75, -50, -34, -22, -14, -8, -4, 0, 4, 8, 14, 22, 34, 50, 75, 110, 170, 260];
/* skiers: when we are at the first figure, they are at the second, on a line this far across. They move only as we do. */
var SKIERS = [[4, 19, 2.4], [4, 33, 1.6], [88, 102, 1.2], [88, 98.5, -3.6], [141, 151, 2.2], [141, 165, -7], [237, 248, 2.6], [237, 263, -6.8], [288, 302, 2.4]];
var sNow = 0, cam = null;
function draw(f) {
 var po = pose(f), s = metres(f), p = po.p; sNow = s;
 cam = { W: W, H: H, F: F, pitch: p, eye: [0, po.y, po.z], swing: 0 };
 sinP = Math.sin(p); cosP = Math.cos(p); Ey = R(s) - ROPE + po.y; Ez = Z(s) + po.z;
 flat(); ctx.globalAlpha = 1; ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H);
 ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.lineCap = ctx.lineJoin = 'round';
 alps(p);

 /* what moves with the rope: our line keeps its distance, the return line comes at twice our speed */
 var live = {}, add = function (sv, o) { o.s = sv; var c = cell(sv); (live[c] = live[c] || []).push(o); }, k, v;
 for (k = 1; (v = s + 13 * k) < TOP - 4; k++) add(v, { t: 'chair', x: 0, k: k % 4 === 3 ? 'empty' : 'riders' });
 for (k = Math.ceil(2 * s / 13); (v = 13 * k + 6 - s) < TOP - 4; k++) if (v > s + 1) add(v, { t: 'chair', x: -5, k: 'empty' });
 SKIERS.forEach(function (q, i) { var u = q[1] - .55 * (s - q[0]); if (u < TOP - 2 && u > s) add(u, { t: 'skier', x: q[2] + 1.1 * Math.sin(u / 5 + i), l: Math.cos(u / 5 + i) }); });

 var first = Math.max(0, cell(s) - 1), rows = [], i, j, c, q, a, b;
 for (i = first; i <= N; i++) { var sv = S0 + i * STEP, row = []; for (j = 0; j < COLS.length; j++) row.push(proj(COLS[j], ground(COLS[j], sv), Z(sv))); rows[i] = row; }
 var sky = skyline(first + 2);

 var late = [];
 for (i = N - 1; i >= first; i--) {
  var far = rows[i + 1], near = rows[i], ok = true;
  for (j = 0; j < COLS.length; j++) if (!far[j] || !near[j]) ok = false;
  if (ok) {
   ctx.beginPath(); ctx.moveTo(far[0].x, far[0].y);
   for (j = 1; j < COLS.length; j++) ctx.lineTo(far[j].x, far[j].y);
   for (j = COLS.length - 1; j >= 0; j--) ctx.lineTo(near[j].x, near[j].y);
   ctx.closePath(); ctx.fillStyle = PAPER; ctx.fill(); ctx.strokeStyle = PAPER; ctx.lineWidth = .8; ctx.stroke();
  }
  if (sky && i === sky.i) { ctx.strokeStyle = INK; ctx.lineWidth = 1.5 * U; ctx.beginPath(); sky.p.forEach(function (q, n) { if (n) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); }); ctx.stroke(); }
  var list = cells[i], solid = late; late = [];
  for (j = 0; j < list.length; j++) { q = list[j]; if (q.t !== 'ink') { if (q.t === 'tree' && Ey - ground(q.x, q.s) - q.h / 2 > .35 * (Z(q.s) - Ez) && i > first) late.push(q); else solid.push(q); continue; } /* seen from above, a tree waits one strip, so that nearer snow does not cut off its skirt */
   a = proj(q.a[0], ground(q.a[0], q.a[1]), Z(q.a[1])); b = proj(q.b[0], ground(q.b[0], q.b[1]), Z(q.b[1]));
   if (!a || !b || a.d < 1 || b.d < 1) continue;
   ctx.globalAlpha = q.o * (1 - .6 * ss(50, 190, a.d)); ctx.strokeStyle = INK; ctx.lineWidth = clamp(q.w * F / a.d, .6, 2 * U);
   ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
  ctx.globalAlpha = 1;
  ropes(S0 + i * STEP);
  if (live[i]) solid = solid.concat(live[i]);
  solid.sort(function (a, b) { return b.s - a.s; });
  for (j = 0; j < solid.length; j++) { c = solid[j]; var z = Z(c.s); if (z - Ez < .8) continue;
   if (c.t === 'tree') drawTree(c, z); else if (c.t === 'chair') chair(c.k, c.x, c.s); else if (c.t === 'tower') tower(c.s);
   else if (c.t === 'hut') hut(c, z); else if (c.t === 'station') station(z); else if (c.t === 'skier') skier(c.x, c.s, c.l); else if (c.t === 'pole') pole(c.x, c.s); else if (c.t === 'fence') fence(c, z); }
 }
 range(p, f);
}
function ropes(s) {
 var e = Math.min(s + STEP, TOP + 2); if (s >= TOP + 2 || Z(s) - Ez < .8) return;
 for (var n = 0; n < 2; n++) { var x = n ? -5 : 0, a = proj(x, R(s), Z(s)), b = proj(x, R(e), Z(e));
  if (!a || !b) continue;
  ctx.globalAlpha = 1 - .5 * ss(60, 200, a.d); ctx.strokeStyle = INK; ctx.lineWidth = clamp(.036 * F / a.d, .8, 3 * U);
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
 ctx.globalAlpha = 1;
}
/* the outline of the ground against the sky: for each bearing, the highest point the snow reaches */
function skyline(from) {
 var pts = [], idx = [], n, i;
 for (n = 0; n <= 56; n++) {
  var t = (W * (-.03 + 1.06 * n / 56) - W / 2) / F, best = 1e9, bi = -1, ys = [];
  for (i = from; i <= N; i++) { var sv = S0 + i * STEP, z = Z(sv), x = t * (z - Ez) * cosP, q = proj(x, ground(x, sv), z); ys[i] = q ? q.y : 1e9; if (q && q.y < best) { best = q.y; bi = i; } }
  if (bi < 0) return null;
  if (ys[bi - 1] < 1e8 && ys[bi + 1] < 1e8) { var a = ys[bi - 1], b = ys[bi + 1], den = a - 2 * best + b; if (den > 1e-6) best -= (a - b) * (a - b) / (8 * den); }
  pts.push([W / 2 + F * t, best]); idx.push(bi);
 }
 idx.sort(function (a, b) { return a - b; });
 return { p: pts, i: Math.min(idx[4], N - 1) };
}

/* at the end the range runs on across the page, in register with the part inside the window */
/* [shift, flipped, soft edge from-to on the left, and on the right], in the drawing's own pixels. The second
   copy is turned round and joined where its skyline is as high as the first one's left edge. */
[[-4800, 0], [960, 1, 840, 960], [2760, 0, 0, 120], [0, 0, 0, 120, 2760, 2880]].forEach(function (t) {
 var im = new Image(), m; im.alt = ''; im.src = DIR + 'alps-range.webp';
 im.style.transformOrigin = '0 0'; im.style.transform = 'translateX(' + t[0] + 'px)' + (t[1] ? ' scaleX(-1)' : '');
 if (t.length > 2) { m = 'linear-gradient(90deg,transparent ' + t[2] + 'px,#000 ' + t[3] + 'px' + (t[4] ? ',#000 ' + t[4] + 'px,transparent ' + t[5] + 'px' : '') + ')'; im.style.webkitMaskImage = m; im.style.maskImage = m; }
 rangeEl.appendChild(im);
});
function range(p, f) {
 var o = ss(.90, .975, f); rangeEl.style.opacity = o; rangeEl.style.visibility = o ? 'visible' : 'hidden';
 if (!o) return;
 var r = rangeAt(p); rangeEl.style.transform = 'translate(' + (view.offsetLeft + r.x) + 'px,' + (view.offsetTop + r.y) + 'px) scale(' + r.k + ')';
}

/* ---------- 7. words ---------- */
var beats = BEATS.map(function (b, i) { return $('b' + i); }), shown = -1;
function words(f) {
 var now = 0;
 beats.forEach(function (el, i) { var b = BEATS[i], o = Math.min(ss(b[0], b[1], f), 1 - ss(b[2], b[3], f));
  el.style.opacity = o; el.style.pointerEvents = o > .5 ? 'auto' : 'none';
  el.style.transform = 'translateY(' + (f < b[1] ? 15 * (1 - o) : -15 * (1 - o)).toFixed(2) + 'px)';
  if (f >= b[0]) now = i; });
 if (now !== shown) { shown = now; view.setAttribute('aria-label', LABELS[now]); }
}
/* tabbing to the link or the control (both in the last beat) brings its words into view */
document.addEventListener('focusin', function (e) { var el = e.target.closest && e.target.closest('.beat'); if (el && +getComputedStyle(el).opacity < .5) scrollTo(0, span()); });

/* ---------- 8. the loop: the world is redrawn only when scroll, size or art changed ---------- */
var raf = 0, forced = null, lastY = scrollY, speed = 0, stopAt = 0, amp = 0, moved = 0, dirty = true, drawn = -1;
function span() { return Math.max(1, track.offsetHeight - innerHeight); }
function progress() { return forced !== null ? forced : clamp(scrollY / span(), 0, 1); }
function request() { if (!raf) raf = requestAnimationFrame(tick); }
function tick(t) {
 raf = 0; if (!W) return;
 var f = progress(), swing = 0, u;
 if (dirty || f !== drawn) { draw(f); words(f); drawn = f; dirty = false; }
 /* the chair settling: our own skis and bar sway a few pixels and die away within two seconds */
 if (amp) { u = (t - stopAt) / 1000; if (u > 2) amp = 0; else { if (u > 0) swing = amp * Math.exp(-u / .5) * Math.sin(u * 2 * Math.PI / 1.25) * (1 - ss(1.6, 2, u)); request(); } }
 cam.swing = swing;
 if (window.LiftFG && window.LiftFG.place) window.LiftFG.place(cam);
}
addEventListener('scroll', function () {
 forced = null; var now = performance.now(), y = scrollY;
 if (!reduced.matches && y !== lastY) { speed = Math.max(Math.abs(y - lastY) / Math.max(8, now - moved), now - moved < 200 ? speed * .8 : 0); amp = clamp(speed * 2.5, 0, 5); stopAt = now + 130; }
 lastY = y; moved = now; request();
}, { passive: true });
function size() {
 var w = view.clientWidth, h = view.clientHeight, d = Math.min(window.devicePixelRatio || 1, 2);
 dirty = true;
 if (w && (w !== W || h !== H || d !== dpr)) {
  W = w; H = h; dpr = d; F = .6516 * H; U = clamp(H / 800, .7, 1.1);
  [cv, snowCv].forEach(function (c) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); });
  if (raining) paintSnow(0);
 }
 request();
}
addEventListener('resize', size);

/* ---------- 9. "Make it rain": it snows ---------- */
var raining = false, flakes = null, snowT = 0, snowRaf = 0;
function paintSnow(dt) {
 var i, q, n;
 if (!flakes) { flakes = []; for (i = 0; i < 130; i++) { n = Math.pow(Math.random(), 2.2); flakes.push({ x: Math.random(), y: Math.random(), n: n, a: Math.random() * 6.3 }); } flakes.sort(function (a, b) { return a.n - b.n; }); }
 sctx.setTransform(dpr, 0, 0, dpr, 0, 0); sctx.clearRect(0, 0, W, H); if (!raining) return;
 sctx.strokeStyle = '#7f87a0'; sctx.fillStyle = WHITE; sctx.lineWidth = .9;
 for (i = 0; i < flakes.length; i++) { q = flakes[i]; q.y += dt * (.07 + .2 * q.n); q.a += dt * .9; if (q.y > 1.02) { q.y = -.02; q.x = Math.random(); }
  sctx.beginPath(); sctx.arc((q.x + .012 * Math.sin(q.a)) * W, q.y * H, (1.3 + 3.6 * q.n) * U, 0, 7); sctx.fill(); sctx.stroke(); }
}
function snowing(t) { snowRaf = 0; if (!raining || reduced.matches) return; paintSnow(clamp((t - snowT) / 1000, 0, .05)); snowT = t; snowRaf = requestAnimationFrame(snowing); }
rainBtn.addEventListener('click', function () { raining = !raining; rainBtn.setAttribute('aria-pressed', raining); paintSnow(0); if (raining && !reduced.matches && !snowRaf) { snowT = performance.now(); snowRaf = requestAnimationFrame(snowing); } });

/* sprites; the rope stubs drawn on them are rubbed out */
load('riders', 'chair-ahead', [[228, 0, 27, 49], [228, 77, 26, 50]]);
load('empty', 'chair-empty', [[284, 0, 30, 34], [252, 60, 32, 56]]);
load('tower', 'tower', [[0, 80, 41, 43], [469, 80, 41, 43], [80, 207, 32, 45], [396, 207, 32, 45]]);
load('tall', 'spruce-tall'); load('small', 'spruce-small'); load('pair', 'spruce-pair'); load('alps', 'alps-range');

window.LiftScene = {
 cam: function () { return cam; },
 setProgress: function (f) { forced = clamp(f, 0, 1); amp = 0; if (raf) { cancelAnimationFrame(raf); raf = 0; } tick(performance.now()); return cam; },
 metres: function (f) { return f === undefined ? sNow : metres(f); },
 world: { rope: R, ground: ground, clear: clear, plan: Z }
};
size();
})();
