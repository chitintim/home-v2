/* The chairlift, seen from the rider's seat. One camera, one small world in metres.
   Specification: v3/build/lift/PLAN.md. x right, y up, z forward; s = metres along the rope.
   Three places on one rope: Hong Kong harbour, the Thames, the Alps, joined by cloud. */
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
var TRAVEL = [[0, 0], [.05, 5], [.09, 16], [.13, 40], [.20, 62], [.25, 108], [.285, 134], [.32, 156], [.395, 170], [.46, 228], [.50, 262], [.535, 284],
 [.565, 294], [.635, 301], [.68, 337], [.745, 342], [.80, 384], [.835, 408], [.89, 480], [.94, 498], [1, 542]];
var POSES = [[0, AHEAD], [.53, AHEAD], [.57, DOWN], [.74, DOWN], [.80, STEEP], [.84, STEEP], [.89, CREST], [1, CREST]];
/* fade in from, to; fade out from, to */
var BEATS = [[-2, -1, .065, .085], [.105, .13, .20, .22], [.315, .34, .40, .425], [.55, .575, .63, .65], [.675, .695, .74, .76], [.87, .892, .94, .955], [.965, .982, 2, 3]];
var LABELS = [
 'The view from a chairlift seat leaving a pier: chairs going out over Hong Kong harbour towards the towers and the Peak',
 'High over the harbour, with a Star Ferry and a junk on the water and the Hong Kong skyline ahead',
 'Riding up the Thames towards Tower Bridge, with the Shard and the Gherkin behind it',
 'First snow: looking down past your own skis at the piste five metres below',
 'Looking down as the ground drops away into a gully, with treetops and small skiers far below',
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
var S0 = -12, S1 = 672, DS = .5, TOP = 570, ROPE = 2.6, SKI = 1.14;
var tabZ = [], tabR = [];
/* The rope runs almost straight from tower to tower and changes angle only where a tower holds it:
   [tower, degrees after it]. Each span sags by about a quarter of a metre. */
var A = 252; /* where the Alps ride's own metres begin */
var LINE = [[S0, 6], [22, 6], [66, 6], [108, 8], [152, 1], [200, .6], [268, 11.5], [A + 64, 23], [A + 118, 23], [A + 162, 23], [A + 206, 14], [A + 222, 5], [A + 262, 3.5], [TOP, 0]];
/* The two changes of place happen inside cloud. No tower stands within sight of either. */
var SWAP1 = 130, SWAP2 = 280, HK = 0, LN = 1, AL = 2;
function placeAt(s) { return s < SWAP1 ? HK : s < SWAP2 ? LN : AL; }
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
function clear(s) { /* metres of air under the skis, in the Alps ride's own metres */
 var g = (s - 92) / 14.5;
 return 4.4 + .7 * ss(0, 30, s) + 10.9 * Math.exp(-g * g / 2) + 1.6 * ss(128, 160, s) * (1 - ss(190, 226, s)) - 3.5 * ss(262, 312, s);
}
function ground(x, sg) {
 var s = sg - A, ax = Math.abs(x + 2), a = ss(7, 38, ax);
 var side = .06 * Math.max(0, ax - 12) * (1 - ss(200, 250, s));
 return R(sg) - ROPE - SKI - clear(s) + side + a * (.9 * Math.sin(x / 17 + s / 31) + 1.3 * Math.sin(x / 41 + 1.3));
}

/* water level: the rope leaves the pier 8 m up, and runs 25 m above the Thames */
var SEA = R(0) - 8, THAMES = R(200) - 25, water = 0;

/* ---------- 3. the camera ---------- */
var W = 0, H = 0, F = 0, dpr = 1, sinP = 0, cosP = 1, Ey = 0, Ez = 0, U = 1;
function proj(x, y, z) {
 y -= Ey; z -= Ez;
 var d = y * sinP + z * cosP;
 if (d <= .05) return null;
 return { x: W / 2 + F * x / d, y: H / 2 - F * (y * cosP - z * sinP) / d, d: d };
}

/* ---------- 4. sprites: smaller copies for distance, paler with depth ---------- */
var DIR = '../art/sprites/lift/', CITY = '../art/sprites/globe/', FADES = [0, .2, .38, .54], sprites = {};
function load(name, src, clean, dir) {
 var im = new Image(), sp = sprites[name] = { ok: false, v: {} };
 im.onload = function () {
  var c = document.createElement('canvas'); c.width = sp.w = im.naturalWidth; c.height = sp.h = im.naturalHeight;
  var g = c.getContext('2d'); g.drawImage(im, 0, 0);
  (clean || []).forEach(function (r) { g.clearRect(r[0], r[1], r[2], r[3]); }); /* rope stubs: the real rope is drawn by projection */
  sp.v['0/0'] = c; sp.ok = true; dirty = true; request();
 };
 im.src = (dir || DIR) + src + '.webp';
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
/* the Alps ride: everything here is placed in its own metres; nothing stands near enough to the cloud to appear suddenly */
var FIRST = 49;
function tree(x, s, h, kind) { if (s >= FIRST) put(A + s, { t: 'tree', x: x, h: h, k: kind }); }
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
[[4.8, 56], [-8.2, 60], [4.4, 134], [4.9, 147], [4.5, 160], [4.8, 173], [4.6, 186], [-8.2, 142], [-8.1, 156], [-8.3, 170], [-8.2, 184], [-9, 226], [-9.2, 238], [-9.1, 250], [-9.3, 262], [-9, 274], [4.7, 308]].forEach(function (q) { put(A + q[1], { t: 'pole', x: q[0] }); });
for (i = 0; i < 14; i++) put(A + 233 + i * 3, { t: 'fence', x: 6.4 + .5 * Math.sin(i / 3), x2: 6.4 + .5 * Math.sin((i + 1) / 3) });
LINE.slice(1, -1).forEach(function (q) { if (q[0] > SWAP2) put(q[0], { t: 'tower' }); });
put(TOP + 5, { t: 'hut', x: 5.4, w: 3.6, h: 3 });
put(TOP, { t: 'station' });

/* strokes on the snow, cut into short runs and filed under the strip they lie in */
function stroke(pts, w, a) { for (var i = 1; i < pts.length; i++) { var p = pts[i - 1], q = pts[i], m = Math.min(p[1], q[1]); if (m >= FIRST - 2) put(A + m, { t: 'ink', a: [p[0], A + p[1]], b: [q[0], A + q[1]], w: w, o: a }); } }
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
function upright(name, x, top, z, w, cx, list, fade) {
 var sp = sprites[name], end = list[list.length - 1][3], a = depth(top, z), b = depth(top - end, z), mid = Math.max(1, (a + b) / 2);
 var im = pick(name, fade === undefined ? fadeAt(mid) : fade, w * F / mid * dpr), ky = im.height / sp.h;
 var total = clamp(Math.ceil(Math.abs(a - b) / Math.max(.8, Math.min(a, b)) / .007), 1, 140);
 list.forEach(function (q) {
  var n = Math.max(1, Math.round(total * (q[3] - q[2]) / end)), h = (q[3] - q[2]) / n, i, ya, p, r, m;
  for (i = 0; i < n; i++) {
   ya = top - q[2] - h * i; if (depth(ya, z) < .7 || depth(ya - h, z) < .7) continue;
   p = proj(x, ya, z); r = proj(x, ya - h, z); if (r.y < -2 || p.y > H + 2) continue;
   m = 2 * F / (p.d + r.d);
   ctx.setTransform(m * dpr, 0, (r.x - p.x) / h * dpr, (r.y - p.y) / h * dpr, p.x * dpr, p.y * dpr);
   ctx.drawImage(im, 0, (q[0] + (q[1] - q[0]) * i / n) * ky, im.width, (q[1] - q[0])  / n * ky, -cx + (1 - (q[4] || 1)) * w * .5, 0, w * (q[4] || 1), h + (ya - h > top - end + .001 ? .6 / m : 0));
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
function tower(s, base) {
 if (!sprites.tower.ok) return;
 var m = 5 / 431, c = 128 * m, top = R(s) + c, h = top - base + .1, y = 387 * m, end = h - 126 * m, close = Z(s) - Ez < 45, i, list = [[0, 212, 0, 212 * m], [212, 387, 212 * m, y]];
 /* a tall mast is more rungs, not longer ones: one rung repeated, a little wider each time, or nine at once when far off */
 var from = close ? 401 : 382, run = close ? 28 : 252, n = Math.max(1, Math.round((end - y) / (run * m)));
 for (i = 0; i < n; i++) list.push([from, from + run, lerp(y, end, i / n), lerp(y, end, (i + 1) / n), close ? lerp(62, 69, (i + .5) / n) / 63.5 : 1]);
 list.push([634, 690, end, h - 70 * m], [690, 760, h - 70 * m, h]);
 upright('tower', -2.5, top, Z(s), 510 * m, 262 * m, list);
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

/* ---------- 6b. the two cities: true sizes at true distances, on flat water ---------- */
/* [sprite, x, metres along, height, paleness]; the drawing's own proportions give the width */
var BRIDGE = 245, SPRX = -2.5;
var MARKS = [
 [['peak', 60, 2400, 552, 2], ['boc', -330, 1000, 367, 1], ['hsbc', -190, 1050, 179, 1], ['jardine', 160, 930, 179, 1], ['ifc', 285, 900, 412, 1]],
 [['elizabeth', -262, BRIDGE + 720, 96, 1], ['stpauls', 168, BRIDGE + 540, 111, 1], ['shard', -108, BRIDGE + 520, 310, 1], ['gherkin', 72, BRIDGE + 390, 180, 1]]];
/* [sprite, x when we are at the last figure, metres along, length, drift per metre we travel, that figure] */
var BOATS = [[['junk', -31, 152, 26, .06, 50], ['ferry', 18.5, 100, 34, .12, 50]], [['boat', 24, 229, 30, .2, 165]]];
var SHORE = [880, BRIDGE + 340], ENDS = [138, SWAP2 + 8], PUFF = [127, 276];
/* low rooftops behind each waterfront: one stepped outline */
var ROOFS = [[], []], RIPPLES = [];
(function () {
 [[70, 22, 80], [26, 8, 18]].forEach(function (q, c) { for (var x = -900; x < 900;) { var w = q[0] * (.4 + rnd()); ROOFS[c].push([x, x + w, q[1] + q[2] * rnd() * rnd()]); x += w; } });
 /* ripples lie across the view, evenly over the water; each is dropped beyond its own distance, so far water is not crowded */
 for (var z = 0; z < 560; z += .34) { var u = rnd(), far = 16 + 14 / (.045 + u); RIPPLES.push([(rnd() - .5) * 1.3 * Math.min(far, 230), z, .6 + rnd() * 1.6 + far * .012, rnd() < .5 ? 1 : -1, far]); }
})();
/* visibility: how far we can see at s. It closes to 20 m around each change of place */
function sight(s) {
 var a = s < 200 ? ss(96, 116, s) * (1 - ss(134, 157, s)) : ss(255, 272, s) * (1 - ss(283, 303, s));
 return a <= 0 ? 0 : Math.exp(lerp(Math.log(8000), Math.log(20), a));
}
var sightNow = 0, veilAt = 0;
function seen(d) { return sightNow ? 1 - ss(.3 * sightNow, sightNow, d) : 1; }
/* Cloud: coming nearer, thin out all that is drawn so far, so each thing ends up as faint as its distance asks.
   It is rubbed out rather than painted over: many thin coats of paper colour would drift in tint */
function veil(d) {
 if (!sightNow) return;
 var q = seen(veilAt) / Math.max(1e-6, seen(d)); if (d > .1 && q > (sightNow < 30 ? .985 : .88)) return; /* exact where the places change, coarser (and cheaper) elsewhere */
 veilAt = d; if (q > .999) return;
 ctx.globalCompositeOperation = 'destination-out'; ctx.globalAlpha = 1 - q; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
}
function mark(q) {
 var sp = sprites[q[0]]; if (!sp.ok) return; var w = q[3] * sp.w / sp.h;
 upright(q[0], q[1], water + q[3], q[2], w, w / 2, [[0, sp.h, 0, q[3]]], q[4]);
}
function roofs(c, z) {
 var p = [[-900, water, z]]; ROOFS[c].forEach(function (q) { p.push([q[0], water + q[2], z], [q[1], water + q[2], z]); }); p.push([900, water, z]);
 ctx.globalAlpha = .55; face(p, '#ebeaee', .8 * U); ctx.globalAlpha = 1;
 /* the sea wall */
 face([[-900, water, z - 12], [900, water, z - 12], [900, water + 4, z - 12], [-900, water + 4, z - 12]], PAPER, 1.1 * U);
}
function boat(q, s) {
 var sp = sprites[q[0]]; if (!sp.ok) return; var h = q[3] * sp.h / sp.w, x = q[1] + q[4] * (s - q[5]), z = q[2], i;
 upright(q[0], x, water + h, z, q[3], q[3] / 2, [[0, sp.h, 0, h]], 0);
 for (i = 0; i < 3; i++) face([[x - q[3] * (.56 - .1 * i), water, z - .5 - i], [x + q[3] * (.5 - .13 * i), water, z - .5 - i]], null, 1.1 * U, true);
}
function ripples(s) {
 var sets = [[], [], [], []];
 RIPPLES.forEach(function (q) {
  /* the pattern repeats every 420 m, far beyond what matters */
  var z = Z(q[1]), a = proj(q[0] - q[2] / 2, water, z), b; if (z < Ez || !a || a.d < 3) return;
  b = proj(q[0] + q[2] / 2, water, z); if (!b || b.x < 0 || a.x > W || a.y > H) return;
  var o = seen(a.d) * (1 - .55 * ss(40, 260, a.d)) * (1 - ss(.8 * q[4], q[4], a.d)); if (o > .04) sets[Math.min(3, o * 4 | 0)].push(a, b, q[3]);
 });
 ctx.strokeStyle = INK; ctx.lineWidth = 1.1 * U;
 sets.forEach(function (l, n) { ctx.globalAlpha = (n + .6) / 4 * .62; ctx.beginPath(); for (var i = 0; i < l.length; i += 3) { var a = l[i], b = l[i + 1]; ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo((a.x + b.x) / 2, a.y + l[i + 2] * Math.min(4, (b.x - a.x) * .1), b.x, b.y); } ctx.stroke(); });
 ctx.globalAlpha = 1;
}
/* a lift tower's concrete footing, standing in the water */
function footing(s) {
 var z = Z(s), x0 = -4.3, x1 = -.7, y0 = water, y1 = water + 1.3, za = z - 1.8, zb = z + 1.8, lw = clamp(.05 * F / Math.max(3, z - Ez), .7, 2);
 face([[x0, y1, za], [x1, y1, za], [x1, y1, zb], [x0, y1, zb]], WHITE, lw);
 face([[x0, y0, za], [x1, y0, za], [x1, y1, za], [x0, y1, za]], TINT, lw);
 face([[x0 - .8, y0, za - .5], [x1 + .9, y0, za - .5]], null, lw * .7, true);
}
/* the pier we set out from: a plank deck 2.2 m above the water, with a rail and a gap for the line */
function pier() {
 var y = water + 2.2, x0 = -9.5, x1 = 4.6, z1 = Z(15), z0 = Z(-6), z, x, i, near = Math.max(z0, Ez - 1), lw = function (z) { return clamp(.035 * F / Math.max(2, z - Ez), .6, 2); };
 if (z1 < Ez) return;
 face([[x0, y, near], [x1, y, near], [x1, y, z1], [x0, y, z1]], WHITE, lw(z1));
 ctx.globalAlpha = .4; for (z = Math.ceil(near / .6) * .6; z < z1; z += .6) face([[x0, y, z], [x1, y, z]], null, lw(z) * .6, true); ctx.globalAlpha = 1;
 function rail(xa, za, xb, zb) {
  [.55, 1.1].forEach(function (h) { face([[xa, y + h, za], [xb, y + h, zb]], null, lw((za + zb) / 2) * 1.3, true); });
 }
 function post(x, z) { face([[x - .05, y, z], [x + .05, y, z], [x + .05, y + 1.18, z], [x - .05, y + 1.18, z]], TINT, lw(z)); }
 rail(x0, z1, -7.2, z1); rail(2.2, z1, x1, z1); [x0, -7.2, 2.2, x1].forEach(function (x) { post(x, z1); });
 for (i = 7; i > 0; i--) { z = z1 - i * 2 + 2; [x0, x1].forEach(function (x) { rail(x, Math.max(near, z - 2), x, z); if (z - 2 > Ez) post(x, z - 2); }); }
}
/* Tower Bridge stands square across the line: 61 m clear between towers 65 m high. The drawing sets the picture from
   far off; close to, the road is drawn as a real roadway with depth, because we look down on it as we go over. */
function bridge(s) {
 var sp = sprites.bridge; if (!sp.ok) return;
 var mx = 61 / 400, my = 65 / 484, z = Z(BRIDGE), d = z - Ez, near = 1 - ss(46, 66, d), lw = clamp(.07 * F / Math.max(6, d), .7, 2);
 if (d > 14) upright('bridge', SPRX, water + 65, z, 1600 * mx, 800 * mx, [[0, 484, 0, 65]], 0);
 if (near > 0) {
  ctx.globalAlpha = near;
  var y = water + ROAD, x0 = SPRX - 30.5, x1 = SPRX + 30.5, za = z - 7, zb = z + 7, i, x;
  face([[x0, y - 2.6, zb], [x1, y - 2.6, zb], [x1, y + 1.2, zb], [x0, y + 1.2, zb]], TINT, lw);
  face([[x0, y, za], [x1, y, za], [x1, y, zb], [x0, y, zb]], WHITE, lw);
  [za + 2.6, zb - 2.6].forEach(function (q) { face([[x0, y, q], [x1, y, q]], null, lw * .8, true); });
  for (x = x0 + 1; x < x1; x += 5) face([[x, y, z - .08], [x + 2.4, y, z - .08], [x + 2.4, y, z + .08], [x, y, z + .08]], INK, 0);
  bus(s, z - 2);
  ctx.globalAlpha = near;
  face([[x0, y - 2.6, za], [x1, y - 2.6, za], [x1, y + 1.2, za], [x0, y + 1.2, za]], WHITE, lw);
  face([[x0, y - .2, za], [x1, y - .2, za]], null, lw * .8, true); face([[x0, y + .95, za], [x1, y + .95, za]], null, lw * .8, true);
  for (i = 0; i < 25; i++) { x = lerp(x0, x1, i / 24); face([[x, y - 2.6, za], [x, y + 1.2, za]], null, lw * .7, true); if (i < 24) face([[x, y - (i % 2 ? .2 : 2.6), za], [lerp(x0, x1, (i + 1) / 24), y - (i % 2 ? 2.6 : .2), za]], null, lw * .5, true); }
  ctx.globalAlpha = 1;
 }
 if (near < 1) { ctx.globalAlpha = 1 - near; bus(s, z - .5); ctx.globalAlpha = 1; }
}
var ROAD = 10.8;
function bus(s, z) {
 var sp = sprites.bus; if (!sp.ok) return; var x = -21 + .46 * (s - 158);
 if (Math.abs(x - SPRX) > 26) return; /* behind the bridge's towers */
 upright('bus', x, water + ROAD + 4.4, z, 11, 5.5, [[0, sp.h, 0, 4.4]], 0);
}
/* the bank of cloud the rope runs into: soft paper, with a few faint lines along its top until we are close */
function puff(c) {
 var s0 = PUFF[c], z = Z(s0), y = R(s0) - 1.5, q = proj(-2.5, y, z); if (!q || q.d < 2) return;
 var m = F / q.d, a = ss(7, 20, q.d), line = ss(22, 45, q.d) * .75; if (!a) return;
 [[-16, -3, 6], [16, -3, 6], [-9.5, 0, 9], [10, -.5, 8.5], [-3.5, 2.5, 10], [4, 1.5, 10], [0, -2, 10]].forEach(function (b) {
  var x = q.x + b[0] * m, v = q.y - b[1] * m, g = ctx.createRadialGradient(x, v, 0, x, v, b[2] * m);
  g.addColorStop(0, 'rgba(245,242,235,' + a + ')'); g.addColorStop(.6, 'rgba(245,242,235,' + .92 * a + ')'); g.addColorStop(1, 'rgba(245,242,235,0)');
  ctx.fillStyle = g; ctx.fillRect(x - b[2] * m, v - b[2] * m, 2 * b[2] * m, 2 * b[2] * m);
 });
 if (!line) return;
 ctx.globalAlpha = line; ctx.strokeStyle = '#8d92a8'; ctx.lineWidth = 1.1 * U; ctx.beginPath();
 [[-3.5, 1.8, 6.2, 3.3, 5.5], [4.6, 1, 5.4, 4.1, 6.1], [-11, -1.2, 4.4, 3.1, 4.9], [11.5, -1.6, 4, 4.5, 6.2]].forEach(function (b) { ctx.moveTo(q.x + (b[0] + b[2] * Math.cos(b[3])) * m, q.y + (-b[1] + b[2] * Math.sin(b[3])) * m); ctx.arc(q.x + b[0] * m, q.y - b[1] * m, b[2] * m, b[3], b[4]); });
 ctx.stroke(); ctx.globalAlpha = 1;
}
function city(c, s) {
 var items = [], k, v, end = Math.max(ENDS[c], s + 24), add = function (z, fn) { if (z - Ez > .8 && seen(z - Ez) > .015) items.push([z, fn]); };
 water = c === HK ? SEA : THAMES;
 ripples(s);
 veilAt = 9000;
 MARKS[c].forEach(function (q) { add(q[2], function () { mark(q); }); });
 add(SHORE[c] + 12, function () { roofs(c, SHORE[c] + 12); });
 BOATS[c].forEach(function (q) { add(q[2], function () { boat(q, s); }); });
 LINE.slice(1, -1).forEach(function (q) { if (placeAt(q[0]) === c) add(Z(q[0]), function () { footing(q[0]); tower(q[0], water + 1.2); }); });
 for (k = 1; (v = s + 13 * k) < end; k++) (function (v, k) { add(Z(v), function () { chair(k % 4 === 3 ? 'empty' : 'riders', 0, v); }); })(v, k);
 for (k = Math.ceil(2 * s / 13); (v = 13 * k + 3 - s) < end; k++) if (v > s + 1) (function (v) { add(Z(v), function () { chair('empty', -5, v); }); })(v);
 for (v = Math.floor(s / STEP) * STEP; v < end; v += STEP) (function (v) { add(Z(v + STEP) + .01, function () { ropes(v); }); })(v);
 add(Z(PUFF[c]), function () { puff(c); });
 if (c === HK && s < 16) items.push([Z(15) - .01, pier]);
 if (c === LN) add(Z(BRIDGE), function () { bridge(s); });
 items.sort(function (a, b) { return b[0] - a[0]; });
 items.forEach(function (q) { veil(q[0] - Ez); q[1](); });
 veil(0);
}

var COLS = [-260, -170, -110, -75, -50, -34, -22, -14, -8, -4, 0, 4, 8, 14, 22, 34, 50, 75, 110, 170, 260];
/* skiers: when we are at the first figure, they are at the second, on a line this far across. They move only as we do. */
var SKIERS = [[88, 102, 1.2], [88, 98.5, -3.6], [141, 151, 2.2], [141, 165, -7], [237, 248, 2.6], [237, 263, -6.8], [288, 302, 2.4]];
var sNow = 0, cam = null;
function draw(f) {
 var po = pose(f), s = metres(f), p = po.p; sNow = s;
 cam = { W: W, H: H, F: F, pitch: p, eye: [0, po.y, po.z], swing: 0 };
 sinP = Math.sin(p); cosP = Math.cos(p); Ey = R(s) - ROPE + po.y; Ez = Z(s) + po.z;
 flat(); ctx.globalAlpha = 1; ctx.clearRect(0, 0, W, H); /* the paper is the window's own background */
 ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.lineCap = ctx.lineJoin = 'round';
 sightNow = sight(s);
 if (placeAt(s) !== AL) { city(placeAt(s), s); range(p, f); return; }
 alps(p); veilAt = 9000;

 /* what moves with the rope: our line keeps its distance, the return line comes at twice our speed */
 var live = {}, add = function (sv, o) { o.s = sv; var c = cell(sv); (live[c] = live[c] || []).push(o); }, k, v;
 for (k = 1; (v = s + 13 * k) < TOP - 4; k++) add(v, { t: 'chair', x: 0, k: k % 4 === 3 ? 'empty' : 'riders' });
 for (k = Math.ceil(2 * s / 13); (v = 13 * k + 3 - s) < TOP - 4; k++) if (v > s + 1) add(v, { t: 'chair', x: -5, k: 'empty' });
 SKIERS.forEach(function (q, i) { i += 2; var u = q[1] - .55 * (s - A - q[0]) + A; if (u < TOP - 2 && u > s) add(u, { t: 'skier', x: q[2] + 1.1 * Math.sin((u - A) / 5 + i), l: Math.cos((u - A) / 5 + i) }); });

 var first = Math.max(0, cell(s) - 1), rows = [], i, j, c, q, a, b;
 for (i = first; i <= N; i++) { var sv = S0 + i * STEP, row = []; for (j = 0; j < COLS.length; j++) row.push(proj(COLS[j], ground(COLS[j], sv), Z(sv))); rows[i] = row; }
 var sky = skyline(first + 2);

 var late = [];
 for (i = N - 1; i >= first; i--) {
  var away = Z(S0 + i * STEP) - Ez; if (seen(away) < .015) continue; veil(Math.max(.2, Z(S0 + (i + 1) * STEP) - Ez));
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
  for (j = 0; j < solid.length; j++) { c = solid[j]; var z = Z(c.s); if (z - Ez < .8 || seen(z - Ez) < .015) continue; veil(z - Ez);
   if (c.t === 'tree') drawTree(c, z); else if (c.t === 'chair') chair(c.k, c.x, c.s); else if (c.t === 'tower') tower(c.s, ground(-2.5, c.s));
   else if (c.t === 'hut') hut(c, z); else if (c.t === 'station') station(z); else if (c.t === 'skier') skier(c.x, c.s, c.l); else if (c.t === 'pole') pole(c.x, c.s); else if (c.t === 'fence') fence(c, z); }
 }
 veil(0);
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
 var o = ss(.955, .988, f); rangeEl.style.opacity = o; rangeEl.style.visibility = o ? 'visible' : 'hidden';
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
rainBtn.addEventListener('click', function () { raining = !raining; rainBtn.setAttribute('aria-pressed', raining); var quip = $('quip'); if (quip) quip.hidden = !raining; paintSnow(0); if (raining && !reduced.matches && !snowRaf) { snowT = performance.now(); snowRaf = requestAnimationFrame(snowing); } });

/* sprites; the rope stubs drawn on them are rubbed out */
load('riders', 'chair-ahead', [[228, 0, 27, 49], [228, 77, 26, 50]]);
load('empty', 'chair-empty', [[284, 0, 30, 34], [252, 60, 32, 56]]);
load('tower', 'tower', [[0, 80, 41, 43], [469, 80, 41, 43], [80, 207, 32, 45], [396, 207, 32, 45]]);
load('tall', 'spruce-tall'); load('small', 'spruce-small'); load('pair', 'spruce-pair'); load('alps', 'alps-range');
['peak', 'boc', 'hsbc', 'jardine', 'ifc', 'ferry', 'junk'].forEach(function (n) { load(n, 'hk-' + n, null, CITY); });
['bridge', 'shard', 'gherkin', 'stpauls', 'elizabeth', 'bus', 'boat'].forEach(function (n) { load(n, 'ldn-' + n, null, CITY); });

window.LiftScene = {
 cam: function () { return cam; },
 setProgress: function (f) { forced = clamp(f, 0, 1); amp = 0; if (raf) { cancelAnimationFrame(raf); raf = 0; } tick(performance.now()); return cam; },
 metres: function (f) { return f === undefined ? sNow : metres(f); },
 world: { rope: R, ground: ground, clear: clear, plan: Z }
};
size();
})();
