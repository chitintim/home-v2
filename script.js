/* Departures Board v4 — the runtime. Claude wrote 90% of this; blame it, not me.
   Everything reads from ONE object (window.BOARD in board.js). The game is game.js and is never touched here.
   Idle cost: three intervals (100 ms / 1 s / 30 s), all cleared when the tab hides. Zero requestAnimationFrame. */
(function () {
'use strict';
const Q = new URLSearchParams(location.search);

/* ?demo= mutates BOARD before boot, as if Tim had edited (or broken) board.js. Never a UI. */
(function demo() {
  const d = Q.get('demo'), B = window.BOARD; if (!d) return;
  if (d === 'broken') { window.BOARD = undefined; return; }
  if (!B || !Array.isArray(B.trips)) return;
  if (d === 'missing') { B.trips = []; return; }
  try {
    const ymd = x => { const o = {}; new Intl.DateTimeFormat('en-GB', { timeZone: B.tz || 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit', hour: 'numeric', hour12: false }).formatToParts(x).forEach(p => o[p.type] = p.value); return { s: o.year + '-' + o.month + '-' + o.day, h: +o.hour % 24 }; };
    const at = n => ymd(new Date(Date.now() + n * 864e5)).s;
    const base = { name: 'La Tania', cc: 'FR', people: 10, injuries: 0, url: 'https://chitintim.github.io/dec25-ski/', remark: 'Demo booking. Tim has not actually booked this. Yet.' };
    if (d === 'booked') B.trips.push({ ...base, start: at(96), end: at(104) });
    else if (d === 'pencilled') B.trips.push({ ...base, start: at(96), end: at(104), pencilled: true, remark: 'Not booked. Pencilled in with a very optimistic pencil.' });
    else if (d === 'slopes') B.trips.push({ ...base, start: at(-3), end: at(4) });
    else if (d === 'final') { const n = ymd(new Date()); if (n.h >= 21) B.trips.push({ ...base, start: at(1), end: at(9) }); else { B.departHour = n.h + 3; B.trips.push({ ...base, start: at(0), end: at(8) }); } }
  } catch (e) { /* a broken demo is still just a demo */ }
})();

/* boot guard: a SyntaxError in board.js leaves window.BOARD undefined. The board says so; the page carries on. */
const OK = !!(window.BOARD && Array.isArray(window.BOARD.trips));
const STUB = { tz: 'Europe/London', departHour: 6, handicap: 30, trips: [], resorts: [], gates: [], facts: [],
  taglines: ['board.js is broken. Tim, check the commas.', 'Everything else still works. Probably.', 'All gear, no idea. No data either.'],
  obsessions: ['fixing board.js'], bios: ['The board data failed to load. Everything else is fine. Probably. Tim, check the commas.'], subs: ['Departures · board.js broken'], avatars: ['🤦‍♂️'] };
const FALL = { taglines: ['All gear, no idea', 'Claude did 90% of this'], obsessions: ['skiing'], bios: ['Tim. Hong Kong → London. All gear, no idea.'], subs: ['Departures · HKG → LDN · all gear, no idea'], avatars: ['🤷‍♂️'] };
const B = OK ? window.BOARD : STUB;
const pool = k => (Array.isArray(B[k]) && B[k].length) ? B[k] : (FALL[k] || []);
const list = k => Array.isArray(B[k]) ? B[k] : [];
const ST = (B.statuses && typeof B.statuses === 'object') ? B.statuses : {}; // optional copy in board.js beats the built-in copy below
/* board.js ladders are [ceiling, ...copy]: the first entry whose ceiling > value wins; a null ceiling means "anything else".
   lad() → index of that entry (-1 when the ladder is missing or malformed); ladE() → its copy, else the built-in ladder D's. */
const lad = (L, v) => { if (!Array.isArray(L)) return -1; for (let i = 0; i < L.length; i++) { const e = L[i]; if (Array.isArray(e) && e.length > 1 && (e[0] == null || v < +e[0])) return i; } return -1; };
const ladE = (L, D, v) => { const i = lad(L, v); if (i >= 0) return L[i].slice(1); const j = lad(D, v); return (j >= 0 ? D[j] : D[D.length - 1]).slice(1); };
const sOr = (v, d) => (typeof v === 'string' && v.trim()) ? v : d; // a board string, or the built-in default
const obj = k => (ST[k] && typeof ST[k] === 'object') ? ST[k] : {};
const CLS = ['', 'ok', 'am', 'no', 'bl', 'dm'], clsOf = (v, d) => CLS.includes(v) ? v : d; // only the status colour classes reach a class attribute
const tpl = (t, m) => String(t).replace(/%([snmMN])/g, (x, k) => k in m ? String(m[k]) : x); // %s name · %n day n · %m of m · %M month

/* helpers */
const $ = id => document.getElementById(id);
const RM = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
const pick = a => a[Math.floor(Math.random() * a.length)];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const TZ = typeof B.tz === 'string' ? B.tz : 'Europe/London', HKZ = 'Asia/Hong_Kong', DAY = 864e5;
const DEP_H = Number.isFinite(+B.departHour) ? Math.min(23, Math.max(2, +B.departHour)) : 6; // ≥ 2: 01:00 does not exist on the spring-forward day and is ambiguous on the autumn one
const DTF = {}; // one Intl.DateTimeFormat per zone
const tzParts = (d, tz) => { const f = DTF[tz] || (DTF[tz] = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour12: false, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', weekday: 'short' })); const o = {}; f.formatToParts(d).forEach(p => o[p.type] = p.value); o.hour = +o.hour % 24; return o; };
// London calendar date + hour → instant (formatToParts round-trip, BST-safe): HK and London visitors see the same number
const inLondon = (ymd, h) => { const [y, m, d] = String(ymd).split('-').map(Number); const g = Date.UTC(y, m - 1, d, h); const p = tzParts(new Date(g), TZ); return g - (Date.UTC(+p.year, +p.month - 1, +p.day, p.hour, +p.minute, +p.second) - g); };
const fmtD = (s, o) => { try { return new Date(s + 'T12:00:00Z').toLocaleDateString('en-GB', { timeZone: 'UTC', ...o }); } catch (e) { return String(s); } };
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode: fine */ } } };
const typing = el => !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable === true);
const safe = (name, fn) => { try { fn(); } catch (e) { console.info('%s sulked: %s', name, e && e.message); } };
const isUrl = u => typeof u === 'string' && /^https?:\/\//.test(u);
const ext = url => { try { return new URL(url, location.href).host !== 'chitintim.github.io' ? ' rel="noopener noreferrer"' : ''; } catch (e) { return ''; } };
// status cells flip (320 ms) only when text or class changes; the real class lives in data-cls so the transient .flip cannot confuse the comparison
function setCell(el, txt, cls) { if (!el) return; const c = cls === undefined ? (el.dataset.cls || '') : cls; if (el.textContent === txt && el.dataset.cls === c) return; el.textContent = txt; el.dataset.cls = c; el.className = 'cell' + (c ? ' ' + c : ''); if (!RM) { void el.offsetWidth; el.classList.add('flip'); clearTimeout(el._f); el._f = setTimeout(() => el.classList.remove('flip'), 400); } }
function setText(el, txt) { if (el && el.textContent !== txt) el.textContent = txt; }
function tannoy(msg) { const t = $('tan'); if (!t) { console.info('*bing bong* %s', msg); return; } t.innerHTML = '<b>*bing bong*</b> ' + esc(msg); t.classList.add('on'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('on'), 3800); }
window.tannoy = tannoy;
// row cells: #<id>V/S/R/N, or a generic <li id="snw-<id>"> with .c2 / .c3 / .cell / small inside
const CQ = { V: '.c3', S: '.c4 .cell, .cell', R: '.c4 small, small', N: '.c2' };
const cell = (id, sfx) => { const e = $(id + sfx); if (e) return e; const r = $('snw-' + id); return r ? r.querySelector(CQ[sfx]) : null; };
const setRow = (id, v, s, cls, r) => { setText(cell(id, 'V'), v); if (s !== undefined) setCell(cell(id, 'S'), String(s).toUpperCase(), cls || ''); if (r !== undefined) setText(cell(id, 'R'), r); };
// one row template for innerHTML renders (callers esc() every string first)
const rowHTML = (tag, attrs, c1, c2, c3, st, cls, small) => '<' + tag + ' class="row"' + attrs + '><span class="c1">' + c1 + '</span><span class="c2">' + c2 + '</span><span class="c3">' + c3 + '</span><span class="c4"><span class="cell' + (cls ? ' ' + cls : '') + '">' + st.toUpperCase() + '</span><small>' + small + '</small></span></' + tag + '>';
const NB = obj('notBooked'), PEN = obj('pencilled'), SLP = obj('slopes'), MIS = obj('missing'), BRK = obj('broken');
const BROKEN = sOr(BRK.remark, 'Tim, check the commas. Everything else still works.');

/* trips: instants computed once at boot, on tab return and once a day — not ten times a second */
let TRIPS = [];
function buildTrips() { TRIPS = []; list('trips').forEach(x => { try { if (!x || !/^\d{4}-\d\d-\d\d$/.test(x.start) || !/^\d{4}-\d\d-\d\d$/.test(x.end)) return; const s = inLondon(x.start, DEP_H), e = inLondon(x.end, 23) + 3599e3; if (isFinite(s) && isFinite(e)) TRIPS.push({ ...x, s, e }); } catch (e) { /* one bad trip does not sink the board */ } }); }
function tripState(now) {
  const on = TRIPS.find(x => !x.pencilled && x.s <= now && now <= x.e); if (on) return { mode: 'slopes', trip: on };
  const next = TRIPS.filter(x => x.s > now).sort((a, b) => a.s - b.s)[0]; if (next) return { mode: next.pencilled ? 'pencilled' : 'count', trip: next };
  const past = TRIPS.filter(x => !x.pencilled && x.e < now).sort((a, b) => b.e - a.e); return { mode: 'none', last: past[0] || null };
}
// mood ladder by days to go, board.js shape: [ceiling, colour, status, remark]; the mood name (data-mood) goes by rung
const MOOD = [[1, 'ok', 'Final call', 'Bag packed. Bag unpacked. Bag repacked. Where is my passport.'], [7, 'ok', 'Boarding', '%n DAYS!!! PACK THE BAG!!!'], [31, 'ok', 'Check-in open', 'Can almost smell the powder.'],
  [101, 'am', 'Scheduled', '*cries in spreadsheet*'], [201, 'am', 'Scheduled', '*stares out of the window at the drizzle*'], [null, 'no', 'Delayed (by life)', 'This is fine. Everything is fine.']];
const MOODS = ['ecstatic', 'manic', 'excited', 'suffering', 'suffering', 'despair'];
function moodFor(days) { let L = ST.mood, i = lad(L, days); if (i < 0 || L[i].length < 4) { L = MOOD; i = lad(L, days); } const e = L[i], r = Math.min(i, 5), n = Math.ceil(days); return [clsOf(e[1], MOOD[r][1]), sOr(e[2], 'Scheduled'), tpl(sOr(e[3], ''), { n, N: n }), MOODS[r]]; }
const DROUGHT = [[30, 'Still finding snow in my jacket pockets.'], [90, "Goggle tan's gone. So has the will to live."], [180, 'Skyscanner open in 14 tabs. This is fine.'], [null, 'Legally a withdrawal symptom at this point. Send dates.']];
const drought = (days, hour) => (hour >= 23 || hour < 2) ? sOr(ST.lateNight, "It's 2am-ish. Don't book anything. (He will.)") : String(ladE(ST.drought, DROUGHT, days)[0]);
const fmt = n => { const [i, f] = Math.max(0, n).toFixed(6).split('.'); return i.padStart(3, '0') + '.' + f; };
const DOWN = ['days', 'hours', 'sleeps', 'meetings'], UP = ['days', 'hours', 'meetings'], MEET = 5 / 7 * 6.5;
let unit = 0, powder = 0, LDN = { hour: 12, weekday: 'Mon', minute: '0', second: '0' }, SR = '';
const bigEl = $('big'); let bigT = null, bigU = null;
if (bigEl) { bigU = bigEl.querySelector('em'); for (const n of bigEl.childNodes) if (n.nodeType === 3 && n.data.trim()) { bigT = n; break; } if (!bigT) { bigT = document.createTextNode(''); bigEl.insertBefore(bigT, bigEl.firstChild); } if (!bigU) { bigU = document.createElement('em'); bigEl.appendChild(bigU); } }
function setBig(n, u, cls, mood) { if (!bigEl) return; if (bigT.data !== n) bigT.data = n; setText(bigU, u); const c = 'big' + (cls ? ' ' + cls : '') + (n.length > 10 ? ' long' : ''); if (bigEl.className !== c) bigEl.className = c; if (bigEl.dataset.mood !== mood) bigEl.dataset.mood = mood; }
function tickCountdown() {
  const now = Date.now(), st = tripState(now); let k, m;
  if (!OK) { setBig('???.??????', 'days', '', 'despair'); k = 'DEP · Next ski trip · board.js broken'; m = [clsOf(BRK.cls, 'no'), sOr(BRK.st, 'board.js broken'), BROKEN]; SR = 'The trip data file is broken. Everything else works.'; }
  else if (st.mode === 'slopes') {
    const dayN = Math.floor((now - st.trip.s) / DAY) + 1, dayM = Math.max(dayN, Math.round((st.trip.e - st.trip.s) / DAY));
    setBig(sOr(SLP.big, 'GONE'), sOr(SLP.unit, 'skiing'), 'slopes', 'ecstatic');
    k = 'DEP · ' + tpl(sOr(SLP.kicker, 'Currently at %s · day %n of %m'), { s: st.trip.name, n: dayN, m: dayM });
    m = [clsOf(SLP.cls, 'ok'), sOr(SLP.st, 'On the slopes'), tpl(sOr(SLP.remark, "Back %s. Do not disturb. (Actually do, ask how it's going.)"), { s: fmtD(st.trip.end, { day: 'numeric', month: 'short' }) })];
    SR = 'Tim is on the slopes at ' + st.trip.name + ', day ' + dayN + ' of ' + dayM + '.';
  } else if (st.mode === 'none') {
    if (!st.last) { setBig('???.??????', 'days', '', 'despair'); k = 'DEP · Next ski trip · no trips in board.js at all'; m = [clsOf(MIS.cls, 'no'), sOr(MIS.st, 'Data missing'), sOr(MIS.remark, 'Tim, the trips array is empty. That cannot be right.')]; SR = 'No trip data at all.'; }
    else {
      const d = (now - st.last.e) / DAY, u = UP[unit % UP.length], n = u === 'hours' ? d * 24 : u === 'meetings' ? d * MEET : d;
      setBig(fmt(n), u + ' since', '', d < 30 ? 'suffering' : 'despair');
      k = 'DEP · ' + sOr(NB.kicker, 'Next ski trip · nothing booked (yet)');
      m = [clsOf(NB.cls, 'no'), sOr(NB.st, 'Not yet booked'), tpl(sOr(NB.remark, 'Last skied at %s.'), { s: st.last.name }).trim() + ' ' + drought(d, LDN.hour)];
      SR = 'About ' + Math.floor(d) + ' days since Tim last skied, at ' + st.last.name + '. Nothing booked yet.';
    }
  } else {
    const days = (st.trip.s - now) / DAY; let u = DOWN[unit % DOWN.length];
    if (days < 1) u = 'hours'; // FINAL CALL is always in hours
    const n = u === 'hours' ? days * 24 : u === 'sleeps' ? Math.ceil(days) : u === 'meetings' ? days * MEET : days;
    m = st.mode === 'pencilled' ? [clsOf(PEN.cls, 'am'), sOr(PEN.st, 'Pencilled, not booked'), sOr(st.trip.remark, sOr(PEN.remark, 'Not booked. Pencilled in with a very optimistic pencil.')), 'suffering'] : moodFor(days);
    setBig(fmt(n), u, '', m[3]);
    k = 'DEP · Next ski trip · ' + st.trip.name + (st.trip.cc ? ' (' + st.trip.cc + ')' : '') + (st.mode === 'pencilled' ? ' · pencilled' : '');
    SR = 'About ' + Math.floor(days) + ' days until the next ski trip, ' + st.trip.name + '. Status: ' + m[1] + '.';
  }
  if (powder > now) m = ['ok', 'Powder time', m[2]];
  setText($('depK'), k); setCell($('depSt'), m[1].toUpperCase(), m[0]); setText($('depRm'), m[2]);
}

/* clocks, statuses, coffee, sky */
// LDN / HKG statuses by hour (0–23), board.js shape [ceiling, copy]; statuses.ldn.weekday / .weekend / statuses.hkg win when present
const LDN_WD = [[7, 'Asleep (or 3D printing, 50/50)'], [9, 'Commuting, regretting'], [12, 'In a meeting (kill me)'], [13, 'Meal deal'], [18, 'Making slides (kill me)'], [20, 'Still making slides'], [23, 'Arguing with Claude'], [null, 'Booking flights, impulsively']];
const LDN_WE = [[7, 'Asleep (or 3D printing, 50/50)'], [10, 'Lie-in. Do not call.'], [18, 'Driving range (in the rough)'], [23, 'Definitely not checking Skyscanner'], [null, 'Booking flights, impulsively']];
const HKG_L = [[7, "Home (sort of). Asleep. Don't call."], [10, "Dim sum o'clock"], [19, 'Aircon on arctic. Jumper on.'], [23, "Mum asking when I'm visiting"], [null, "Home (sort of). Asleep. Don't call."]];
const LDN_ST = obj('ldn'), LV = (LDN_ST.leave && typeof LDN_ST.leave === 'object') ? LDN_ST.leave : {};
const LV_MIN = (Number.isFinite(+LV.hour) ? +LV.hour : 17) * 60 + (Number.isFinite(+LV.minute) ? +LV.minute : 30); // home time, in minutes
const LV_B = Array.isArray(LV.before) && LV.before.length === 2 ? LV.before : ['Hours until I can leave', 'Watching the clock'];
const LV_A = Array.isArray(LV.after) && LV.after.length === 2 ? LV.after : ['Hours since I could have left', 'Still here. Obviously.'];
function ldnStatus(p) { const we = p.weekday === 'Sat' || p.weekday === 'Sun'; return String(ladE(we ? LDN_ST.weekend : LDN_ST.weekday, we ? LDN_WE : LDN_WD, p.hour)[0]); }
function hkgStatus(p) { return String(ladE(ST.hkg, HKG_L, p.hour)[0]); }
// live HKG remark suffix: [≥70% humidity, below]. Without the joke the live row was the only one on the board with no personality.
const HK_WX = (Array.isArray(ST.hkgWeather) && typeof ST.hkgWeather[0] === 'string' && ST.hkgWeather[0].trim()) ? [ST.hkgWeather[0], sOr(ST.hkgWeather[1], ST.hkgWeather[0])] : ['humid, obviously', 'not even humid. Suspicious.'];
const SKY = { night: '#1a2350', dawn: '#f6b07a', day: '#5ea6ec', dusk: '#ff9a5c' };
const SKY_TC = { night: '#0b2649', dawn: '#334050', day: '#173e65', dusk: '#343c4b' }; // 18% sky in --bg (#082747): a tint, not a glow
const skyName = h => (h < 5 || h >= 21) ? 'night' : h < 8 ? 'dawn' : h < 17 ? 'day' : 'dusk';
let skyNow = '', skyTicks = 0;
function tickSky() {
  const t = Q.get('t'), n = Object.prototype.hasOwnProperty.call(SKY, t) ? t : skyName(LDN.hour); // allowlisted: ?t=__proto__ gets the real sky
  if (n !== skyNow) { skyNow = n; document.documentElement.style.setProperty('--sky', SKY[n]); const tc = $('themeColor'); if (tc) tc.content = SKY_TC[n]; }
  setText($('ldnR'), tpl(sOr(LDN_ST.skyRemark, 'Sky over London: %s, allegedly.'), { s: n }));
  if (skyTicks++ % 2 === 0) setText($('srSum'), SR); // sr summary once a minute
  setText($('obs'), pick(pool('obsessions')));
  try { const today = tzParts(new Date(), TZ).day; if (tickSky.day !== today) { tickSky.day = today; buildTrips(); } } catch (e) { /* keep yesterday's instants */ }
}
let leaveMode = false, LDN_OFF = 0, titleNow = '';
const LONELY = sOr(ST.lonely, "Come back! I'm lonely... 😢");
function tickClocks() {
  const d = new Date(); let l, h;
  try { l = tzParts(d, TZ); h = tzParts(d, HKZ); } catch (e) { setText($('ldn'), '--:--:--'); setText($('hkg'), '--:--:--'); setRow('ldn', '—', 'Clock sulking', 'am'); return; }
  LDN = l; LDN_OFF = Date.UTC(+l.year, +l.month - 1, +l.day, l.hour, +l.minute, +l.second) - Math.floor(d.getTime() / 1000) * 1000;
  const f = p => [p.hour, p.minute, p.second].map(x => String(x).padStart(2, '0')).join(':');
  setText($('ldn'), f(l)); setText($('hkg'), f(h));
  if (leaveMode) { const secs = LV_MIN * 60 - (l.hour * 3600 + +l.minute * 60 + +l.second), w = secs > 0 ? LV_B : LV_A; setText($('ldnT'), String(w[0])); setRow('ldn', (Math.abs(secs) / 3600).toFixed(6), String(w[1]), 'am'); }
  else { setText($('ldnT'), 'London'); setRow('ldn', f(l), ldnStatus(l), ''); }
  setRow('hkg', f(h) + ' · +' + ((h.hour - l.hour + 24) % 24) + 'h', hkgStatus(h), '');
  const title = (+l.month === 4 && +l.day === 1) ? sOr(ST.aprilFools, 'ALL FLIGHTS CANCELLED') : 'Tim Lam — Departures';
  if (!document.hidden && titleNow !== title) { titleNow = title; if (document.title !== title) document.title = title; }
}
const CAF = [[0.000005, 'Pre-coffee. Do not approach.'], [4, 'Caffeinating'], [null, 'Fully caffeinated. Still tired.']]; // by cups; statuses.caf wins
function tickCoffee() { // 0 → 4 cups over 08:00–16:00 London, from the cached offset (no Intl on the 100 ms tick)
  const mins = (((Date.now() + LDN_OFF) % DAY) + DAY) % DAY / 60000, c = Math.min(4, Math.max(0, (mins - 480) / 480 * 4));
  setText(cell('caf', 'V'), c.toFixed(5) + ' / 4'); setCell(cell('caf', 'S'), String(ladE(ST.caf, CAF, c)[0]).toUpperCase(), c < 0.000005 ? 'no' : c < 4 ? 'am' : '');
}

/* golf: handicap 30, and yes, he is quite bad. statuses.golf { st, remark, cycle[] } supplies the words when present. */
const HCP = B.handicap, IS30 = HCP === 30 || HCP === '30', GOLF = obj('golf');
function golfLines() { // [[status, remark], …]; first pair is the resting state, the rest cycle on click
  const cyc = Array.isArray(GOLF.cycle) ? GOLF.cycle.filter(x => typeof x === 'string' && x.trim()) : [];
  const L = IS30 ? [[sOr(GOLF.st, cyc[0] || 'Not a typo'), sOr(GOLF.remark, 'Thirty. Yes, he is quite bad. More time in the rough than on the fairway, and at peace with it.')]]
    : HCP == null ? [['Unconfirmed', 'Tim refuses to say. Assume worse.']] : [['Allegedly', 'Self-reported. Treat it like a consultant estimate.']];
  if (IS30 && cyc.length < 2) L.push(['Not a joke either', 'Well, it is. Just not on purpose.'], ['Ball donor to nature', 'The woods of Surrey are 40% Tim balls by volume.']);
  const alt = cyc.length > 1 ? cyc.slice(1) : ['More rough than fairway', 'Mini golf, realistically', 'Still not a typo', 'Ask the scorecard'];
  const f = list('facts').find(x => x && (x.k === 'GLF' || /golf/i.test(x.t || ''))); if (f && Array.isArray(f.c)) f.c.forEach((c, i) => L.push([alt[i % alt.length], String(c)]));
  return L;
}
let golfI = 0;
function renderGolf(next) { const L = golfLines(); if (next) golfI = (golfI + 1) % L.length; const p = L[golfI]; setRow('glf', HCP == null ? '??' : String(HCP), p[0], golfI ? 'am' : '', p[1]); }

/* live rows: one Open-Meteo request (resorts + Hong Kong), one GitHub request; cached, honest when they fail. statuses.snow / statuses.git supply the words. */
const SNW = obj('snow'), pair = (v, d) => (Array.isArray(v) && typeof v[0] === 'string' && v[0].trim()) ? [v[0], clsOf(v[1], d[1])] : d; // [status, colour]
const SUMMER = (Array.isArray(SNW.summer) && SNW.summer.length ? SNW.summer : [['Grass. It\'s %M. Tim checked anyway.', 'Open-Meteo model data, not a resort report.'], ['Also grass. He checked twice.', 'Reopens November. Probably.'], ['Still grass. Checking again in November.', 'He knows. He looked anyway.']]).map(s => Array.isArray(s) ? s : [s]);
const SN_DUMP = pair(SNW.dumping, ['Dumping. He is in a steering committee. Pray for him.', 'ok']), SN_DUST = pair(SNW.dusting, ['A dusting. Tim has opened Skyscanner.', 'am']), SN_PRAY = pair(SNW.praying, ['Praying', 'no']);
const SN_PEND = pair(SNW.pending, ['Asking Open-Meteo', 'am']), SN_FAIL = pair(SNW.fail, ['Instruments iced up. Open-Meteo said no.', 'am']), SN_DEPTH = [[40, 'Scraping', 'am'], [100, 'Skiable', 'ok'], [null, 'Powder. Why is he in London?', 'ok']];
const MODEL = sOr(SNW.modelNote, 'Open-Meteo model data, not a resort report.');
function snowVerdict(cm, fresh, month, i) { // summer grass is neutral; red is for bad news in season
  const summer = month >= 4 && month <= 9, M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'June', 'July', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec'][month], rm = i ? '' : MODEL;
  if (fresh >= 20) return [SN_DUMP[0], SN_DUMP[1], rm];
  if (fresh >= 5) return [SN_DUST[0], SN_DUST[1], rm];
  if (cm <= 0) { if (summer) { const s = SUMMER[Math.min(i, SUMMER.length - 1)]; return [tpl(sOr(s[0], 'Grass. Still.'), { M }), '', sOr(s[1], '')]; } return [SN_PRAY[0], SN_PRAY[1], rm]; }
  const e = ladE(SNW.depth, SN_DEPTH, cm); return [String(e[0]), clsOf(e[1], 'ok'), rm];
}
// localStorage cache: 10 min TTL on success, 3 on failure, stale copy (with its age) when the network says no
// A fetch the browser aborted because Tim navigated away (or reloaded mid-request) is not the API sulking: only record a failure while the page is still alive and online.
let unloading = false; addEventListener('pagehide', () => { unloading = true; }, { once: true });
async function cached(key, url) {
  const c = store.get(key), age = c && c.t ? Date.now() - c.t : Infinity, keep = c && (c.d ? { t: c.t, d: c.d } : c.keep && c.keep.d ? c.keep : null);
  if (c && c.d && age < 6e5) return { d: c.d, age };
  if (c && !c.d && age < 18e4) { if (keep) return { d: keep.d, age: Date.now() - keep.t, stale: true }; throw new Error('recent failure'); }
  try { const r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status); const d = await r.json(); store.set(key, { t: Date.now(), d }); return { d, age: 0 }; }
  catch (e) { if (!unloading && !(e instanceof TypeError && navigator.onLine === false)) store.set(key, { t: Date.now(), d: null, keep }); if (keep) return { d: keep.d, age: Date.now() - keep.t, stale: true }; throw e; }
}
const agoMin = ms => ' · as of ' + Math.max(1, Math.round(ms / 6e4)) + ' min ago';
const RESORTS = list('resorts').filter(r => r && r.id && isFinite(+r.lat) && isFinite(+r.lon));
function mountSnowRows() { // a resort in board.js = a row: placeholders (#latV…) reused, others built after CAF, stale ones hidden
  const rows = $('rows'), ids = new Set(RESORTS.map(r => String(r.id)));
  ['lat', 'nis'].forEach(id => { if (!ids.has(id)) { const v = cell(id, 'V'), li = v && v.closest('li'); if (li) li.hidden = true; } });
  RESORTS.forEach(r => {
    const id = String(r.id);
    if (!cell(id, 'V') && rows) { const li = document.createElement('li'); li.className = 'row'; li.id = 'snw-' + id; li.innerHTML = '<span class="c1">SNW</span><span class="c2"></span><span class="c3">—</span><span class="c4"><span class="cell"></span><small></small></span>'; const caf = cell('caf', 'V'), after = caf && caf.closest('li'); rows.insertBefore(li, after ? after.nextSibling : null); }
    setText(cell(id, 'N'), String(r.name || id)); setRow(id, '… cm', SN_PEND[0], SN_PEND[1], '');
  });
}
async function loadSnow() {
  const R = RESORTS, m = new Date().getMonth();
  try {
    // past_days=1: daily[0] is yesterday (complete), daily[1] today (part forecast). Depth from today, fresh from yesterday.
    const q = 'latitude=' + R.map(r => +r.lat).concat(22.30).join(',') + '&longitude=' + R.map(r => +r.lon).concat(114.17).join(',') + '&elevation=' + R.map(r => isFinite(+r.alt) ? +r.alt : 1500).concat(50).join(',');
    const { d: raw, age, stale } = await cached('dep-om', 'https://api.open-meteo.com/v1/forecast?' + q + '&daily=snow_depth_max,snowfall_sum&current=temperature_2m,relative_humidity_2m&past_days=1&forecast_days=1&timezone=UTC');
    const d = Array.isArray(raw) ? raw : [raw];
    R.forEach((r, i) => { const x = d[i] || {}, dy = x.daily || {}, cm = Math.round((+(dy.snow_depth_max || [])[1] || 0) * 100), fr = Math.round(+(dy.snowfall_sum || [])[0] || 0), s = snowVerdict(cm, fr, m, i);
      setRow(String(r.id), cm + ' cm', s[0], s[1], [fr ? '+' + fr + ' cm yesterday' : '', s[2] + (stale ? agoMin(age) : '')].filter(Boolean).join(' · ')); });
    const hk = d[R.length]; if (hk && hk.current && isFinite(+hk.current.temperature_2m)) { const rh = Math.round(+hk.current.relative_humidity_2m); setText($('hkgR'), Math.round(+hk.current.temperature_2m) + '°C · ' + (isFinite(rh) ? rh + '% humidity · ' + (rh >= 70 ? HK_WX[0] : HK_WX[1]) : HK_WX[0]) + (stale ? agoMin(age) : '')); }
  } catch (e) { R.forEach(r => setRow(String(r.id), '?? cm', SN_FAIL[0], SN_FAIL[1], 'Offline or rate-limited. Assume grass.')); }
}
const ago = t => { const h = Math.max(0, Math.round((Date.now() - new Date(t)) / 36e5)); return h < 1 ? 'just now' : h < 48 ? h + 'h ago' : Math.round(h / 24) + 'd ago'; };
const GIT = obj('git'), GIT_V = [[1, 'Probably broke something'], [14, 'Probably broken'], [null, 'Quiet. Suspicious.']]; // by days since the last push; the first rung is amber
const GIT_FAIL = (Array.isArray(GIT.fail) && typeof GIT.fail[0] === 'string' && GIT.fail[0].trim()) ? [GIT.fail[0], sOr(GIT.fail[1], 'Rate-limited or offline. Assume: probably broken.')] : ['GitHub API sulking', 'Rate-limited or offline. Assume: probably broken.'];
async function loadGit() {
  try {
    const { d, age, stale } = await cached('dep-gh', 'https://api.github.com/users/chitintim/repos?sort=pushed&per_page=30');
    if (!Array.isArray(d) || !d[0] || !d[0].pushed_at) throw new Error('no repos');
    const r = d[0], days = (Date.now() - new Date(r.pushed_at)) / DAY, L = lad(GIT.verdicts, days) >= 0 ? GIT.verdicts : GIT_V, vi = lad(L, days), v = [String(L[vi][1]), vi ? '' : 'am'];
    setRow('git', ago(r.pushed_at), v[0], v[1], String(r.name) + (r.language ? ' · ' + r.language : '') + ' · ' + sOr(GIT.remark, 'Claude wrote most of it.') + (stale ? agoMin(age) : ''));
    const row = $('gitRow'); if (row && typeof r.html_url === 'string' && /^https:\/\/github\.com\//.test(r.html_url)) row.href = r.html_url;
    document.querySelectorAll('.gate[data-repo]').forEach(g => { const x = d.find(y => y && y.name === g.dataset.repo), sm = g.querySelector('small'); if (x && x.pushed_at && sm) sm.textContent = 'pushed ' + ago(x.pushed_at) + (x.language ? ' · ' + x.language : ''); });
  } catch (e) { setRow('git', '?', GIT_FAIL[0], 'am', GIT_FAIL[1]); }
}

/* schedule / gates / facts from the same object */
const NEXT = (ST.next && typeof ST.next === 'object') ? ST.next : (B.next && typeof B.next === 'object') ? B.next : {}; // { name, st, cls, remark } for the NEXT row
function renderTrips() {
  const ul = $('trips'); if (!ul) return;
  const now = Date.now(), t = [...TRIPS].sort((a, b) => b.s - a.s);
  const past = t.filter(x => x.e < now && !x.pencilled), people = past.length && past.every(x => x.people) ? past.reduce((a, x) => a + (+x.people || 0), 0) : null, inj = past.reduce((a, x) => a + (+x.injuries || 0), 0);
  setText($('schK'), OK ? 'Trips survived: ' + past.length + ' · Injuries: ' + inj + ' (so far)' + (people ? ' · Mates dragged along: ' + people : '') + " · yes, it's a problem" : 'Trips survived: unknown · board.js is broken · yes, that is also a problem');
  const rows = t.map(x => {
    const nights = Math.max(0, Math.round((inLondon(x.end, 12) - inLondon(x.start, 12)) / DAY));
    const st = x.e < now ? (x.pencilled ? ['Never happened', 'dm'] : ['Survived', 'ok']) : x.pencilled ? ['Pencilled', 'am'] : x.s <= now ? ['On the slopes', 'ok'] : ['Scheduled', 'ok'];
    const url = isUrl(x.url) ? x.url : '';
    return '<li>' + rowHTML(url ? 'a' : 'span', url ? ' href="' + esc(url) + '"' + ext(url) : '', esc(fmtD(x.start, { month: 'short', year: '2-digit' }).toUpperCase()), esc(x.name) + (x.cc ? ' · ' + esc(x.cc) : ''), nights + ' nights', st[0], st[1], esc(x.remark)) + '</li>';
  });
  if (OK && !t.some(x => x.s > now || (!x.pencilled && x.s <= now && now <= x.e))) rows.unshift(rowHTML('li', '', 'NEXT', esc(sOr(NEXT.name, 'Nothing booked')), '? nights', esc(sOr(NEXT.st, 'On hold (his words)')), clsOf(NEXT.cls, 'no'), esc(sOr(NEXT.remark, 'Ski trips are "kind of on hold" this season, he says, with Skyscanner open in another tab. Kind of. Resort suggestions to the usual group chat; booking pending a 2am moment of weakness.'))));
  if (!OK) rows.push(rowHTML('li', '', 'ERR', 'board.js', '0 trips', 'board.js broken', 'no', BROKEN));
  ul.innerHTML = rows.join('');
}
function renderGates() {
  const g = $('gateGrid'); if (!g) return; const gates = list('gates');
  if (!gates.length) { g.innerHTML = '<div class="gate"><span class="g1"><span>Gate ??</span><b><i class="dot red"></i>' + (OK ? 'NO GATES IN BOARD.JS' : 'BOARD.JS BROKEN') + '</b></span><h3>Nothing to see here</h3><p>' + (OK ? 'The gates array is empty. Tim, add some projects.' : BROKEN) + '</p><small>no gate assigned</small></div>'; return; }
  const used = new Set(gates.map(x => ['green', 'blue', 'red', 'black'].includes(x.grade) ? x.grade : 'red'));
  document.querySelectorAll('#gates [data-grade]').forEach(el => { el.hidden = !used.has(el.dataset.grade); }); // the legend only lists colours that are actually on the page
  g.innerHTML = gates.map(x => { const url = isUrl(x.url) ? x.url : '', tag = url ? 'a' : 'div', grade = ['green', 'blue', 'red', 'black'].includes(x.grade) ? x.grade : 'red';
    return '<' + tag + ' class="gate"' + (url ? ' href="' + esc(url) + '"' + ext(url) : '') + (x.repo ? ' data-repo="' + esc(x.repo) + '"' : '') + '><span class="g1"><span>Gate ' + esc(x.n) + '</span><b><i class="dot ' + grade + '"></i>' + esc(x.st) + '</b></span><h3>' + esc(x.name) + '</h3><p>' + esc(x.desc) + '</p><small>' + (url ? esc(url.replace(/^https?:\/\//, '').replace(/\/$/, '')) : 'no gate assigned') + '</small></' + tag + '>'; }).join('');
}
function renderFacts() {
  const ul = $('factRows'); if (!ul) return; const facts = list('facts');
  if (!facts.length) { ul.innerHTML = rowHTML('li', '', 'NIL', OK ? 'No facts in board.js' : 'board.js is broken', 'SEV 5/5', 'Nothing to announce', 'no', OK ? 'The facts array is empty. Tim has no facts. Sounds about right.' : BROKEN); return; }
  ul.innerHTML = facts.map((f, i) => '<li>' + rowHTML('button', ' data-f="' + i + '"', esc(f.k), esc(f.t), 'SEV ' + esc(f.s) + '/5', esc(f.st || golfLines()[0][0]), '', '') + '</li>').join('');
  ul.addEventListener('click', e => { const b = e.target.closest('button[data-f]'); if (!b) return; const f = facts[+b.dataset.f]; if (!f) return; const c = Array.isArray(f.c) && f.c.length ? String(pick(f.c)) : 'No comment. (He has many.)';
    setCell(b.querySelector('.c4 .cell'), 'REMARKS', 'am'); const sm = b.querySelector('small'); if (sm) sm.textContent = 'Tim L. (reviewer) · just now — ' + c + ' · Reply · Resolve · Ignore forever (he will)'; tannoy(c); });
}

/* easter eggs: avatar ×5 shakes #mast (never body), MAKE IT RAIN → SNOW, typing "powder", units, LDN toggle, GLF, terminal */
let clicks = 0, rainT1 = 0, rainT2 = 0;
const RAIN = obj('rain'), RAIN_LINE = sOr(RAIN.tannoy, "RAIN?! ABSOLUTELY NOT! IT'S POWDER TIME! ❄️"), RAIN_ST = sOr(RAIN.st, 'Do not press').toUpperCase(), RAIN_ON = sOr(RAIN.after, 'Snowing. Told you.').toUpperCase();
function makeItRain() {
  tannoy(RAIN_LINE);
  powder = Date.now() + 10000; tickCountdown(); setCell($('rainS'), RAIN_ON, 'ok');
  clearTimeout(rainT1); clearTimeout(rainT2);
  rainT1 = setTimeout(() => { setCell($('rainS'), RAIN_ST, ''); tickCountdown(); }, 10000);
  const s = $('snow'), tk = $('tick');
  if (RM) { if (tk) tk.textContent = '❄ '.repeat(80); rainT2 = setTimeout(buildTicker, 10000); return; }
  if (!s) return; s.innerHTML = '';
  for (let i = 0; i < 70; i++) { const f = document.createElement('i'); f.textContent = i % 3 ? '•' : '❄'; f.style.cssText = 'left:' + (Math.random() * 100).toFixed(1) + 'vw;font-size:' + (8 + Math.random() * 14).toFixed(0) + 'px;animation-duration:' + (4 + Math.random() * 5).toFixed(1) + 's;animation-delay:' + (Math.random() * 2.5).toFixed(1) + 's'; s.appendChild(f); }
  rainT2 = setTimeout(() => { s.innerHTML = ''; }, 10500);
}
window.makeItRain = makeItRain;
let buf = '';
function bindEggs() {
  const av = $('avatar'); if (av) { av.textContent = pick(pool('avatars')); av.addEventListener('click', () => { clicks++; if (clicks % 5) { av.textContent = pick(pool('avatars')); return; } const m = $('mast'); if (m && !RM) { m.classList.remove('shake'); void m.offsetWidth; m.classList.add('shake'); setTimeout(() => m.classList.remove('shake'), 500); } tannoy(sOr(ST.oi, 'Oi. Stop that.')); }); }
  const rain = $('rain'), rs = $('rainS'); if (rain) { rain.addEventListener('click', makeItRain); const sm = rain.querySelector('small'); if (sm) setText(sm, sOr(RAIN.remark, sm.textContent)); } if (rs) { rs.textContent = RAIN_ST; rs.dataset.cls = ''; }
  addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey || typing(e.target) || !e.key || e.key.length !== 1) return; buf = (buf + e.key.toLowerCase()).slice(-6); if (buf === 'powder') { buf = ''; makeItRain(); } }); // no preventDefault: the game's keys are its own
  if (bigEl) bigEl.addEventListener('click', () => { unit++; tickCountdown(); });
  const rows = $('main'); if (rows) rows.addEventListener('click', e => { const b = e.target.closest('button[data-id]'); if (!b) return; if (b.dataset.id === 'ldn') { leaveMode = !leaveMode; tickClocks(); } else if (b.dataset.id === 'glf') renderGolf(true); });
}
/* .screen.running: the canvas only swallows vertical touch scrolling mid-run (styles.css). game.js hides both overlays while a run
   is on and shows one when it is not, so the overlays' hidden attribute is the state, and the canvas itself is never touched here. */
function bindScreen() {
  const a = $('ovStart'), b = $('ovOver'), s = a && a.closest('.screen'); if (!a || !b || !s || !('MutationObserver' in window)) return;
  const sync = () => s.classList.toggle('running', a.hidden && b.hidden);
  const mo = new MutationObserver(sync); mo.observe(a, { attributes: true, attributeFilter: ['hidden'] }); mo.observe(b, { attributes: true, attributeFilter: ['hidden'] }); sync();
}
const TTY = obj('tty'); // what the terminal prints; the commands themselves live here
const EXCUSES = (typeof TTY.excuses === 'string' && TTY.excuses.trim()) ? TTY.excuses.split('\n').map(l => l.replace(/^\s*\d+[.)]\s*/, '').trim()).filter(Boolean) : ['it works on my machine', 'Claude wrote that bit', 'the snow was too good to code', 'it was like that when I got here', 'Safari did it', 'I was in a steering committee'];
const depLine = () => (bigEl ? bigT.data + ' ' + bigU.textContent : '?') + ' — ' + ($('depSt') ? $('depSt').textContent : '') + '. ' + ($('depRm') ? $('depRm').textContent : '');
const cafLine = () => (cell('caf', 'V') ? cell('caf', 'V').textContent : '?') + ' — ' + (cell('caf', 'S') ? cell('caf', 'S').textContent : '');
window.tim = { ski: depLine, coffee: cafLine, excuse: () => pick(EXCUSES), rain: makeItRain, board: () => B };
function bindTerminal() {
  const t = $('term'), o = $('termOut'), i = $('termIn'), b = $('promptBtn'); if (!t || !o || !i || !b) return;
  const open = v => { t.hidden = !v; b.setAttribute('aria-expanded', String(v)); if (v) i.focus(); else if (document.activeElement === i) b.focus(); };
  b.addEventListener('click', () => open(t.hidden));
  addEventListener('keydown', e => { if (e.key === '`' && !typing(e.target) && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); open(t.hidden); } else if (e.key === 'Escape' && !t.hidden) open(false); });
  // no ls, no neofetch, no ASCII banner
  const CMD = { help: () => 'ski · coffee · book <resort> · cat excuses.txt · cat handicap.txt · sudo make-it-rain · whoami · clear · exit',
    'cat excuses.txt': () => EXCUSES.map((x, n) => (n + 1) + '. ' + x).join('\n'),
    'cat handicap.txt': () => HCP == null ? 'unconfirmed. tim refuses to say. assume worse.' : IS30 ? sOr(TTY.handicap, '30\nnot a typo. not a joke either. well, it is.') : String(HCP) + '\nallegedly.',
    'sudo make-it-rain': () => { makeItRain(); return sOr(TTY.sudo, "tim is not in the sudoers file. it's snowing anyway."); },
    ski: depLine, coffee: cafLine, whoami: () => sOr(TTY.whoami, 'all gear, no idea'), clear: () => '', exit: () => { open(false); return 'bye. the board keeps counting.'; } };
  const late = () => LDN.hour >= 23 || LDN.hour < 2; // the same three hours the DEP row calls "2am-ish": the terminal agrees with the board
  const run = c => { const k = c.toLowerCase(); if (Object.prototype.hasOwnProperty.call(CMD, k)) return CMD[k](); if (/^book(\s|$)/.test(k)) { const r = c.slice(5).trim(); return r ? tpl(late() ? sOr(TTY.book2am, 'booking %s… approved. it is 2am. this is exactly how Niseko happened.') : sOr(TTY.book, 'booking %s… declined. reason: no 2am moment of weakness detected. try again at 2am.'), { s: r }) : 'usage: book <resort>. or just message the group chat.'; } return c ? tpl(sOr(TTY.unknown, 'command not found: %s (neither was my talent)'), { s: c }) : ''; };
  i.addEventListener('keydown', e => { if (e.key !== 'Enter') return; const c = i.value.trim(); i.value = ''; const r = run(c); o.textContent = c.toLowerCase() === 'clear' ? '' : (o.textContent + '\n$ ' + c + '\n' + r).slice(-1500); o.scrollTop = 1e6; });
}

/* ticker + chaos pools: new sub-line, avatar, bio and obsession every load */
let TAGS = null; // shuffled once per load: a rebuild (fonts ready, real width change) only changes the copy count, never the order
function buildTicker() { const el = $('tick'); if (!el) return; if (!TAGS) TAGS = [...pool('taglines')].sort(() => Math.random() - .5); const one = TAGS.join('   ···   ') + '   ···   '; let t = one; el.textContent = t;
  if (!RM) { let n = 0; while (el.offsetWidth < innerWidth * 1.1 && n++ < 40) { t += one; el.textContent = t; } el.textContent = t + t; } } // ≥1.1× viewport then doubled: translateX(-50%) loops with no gap at 2560px
function renderPools() {
  setText($('sub'), pick(pool('subs')));
  const b = $('bio'); if (b) { let o = $('obs'); b.textContent = pick(pool('bios')) + ' Perpetually obsessed with '; if (!o) { o = document.createElement('span'); o.id = 'obs'; } o.textContent = pick(pool('obsessions')); b.appendChild(o); b.appendChild(document.createTextNode('.')); }
  setRow('git', '…', 'Asking GitHub', 'am', '');
}

/* go: three intervals, all paused when the tab hides; trip instants rebuilt on return and once a day */
let T1 = 0, T2 = 0, T3 = 0;
function stop() { clearInterval(T1); clearInterval(T2); clearInterval(T3); T1 = T2 = T3 = 0; }
function start() { stop(); tickClocks(); tickCoffee(); tickCountdown(); tickSky(); T1 = setInterval(() => { tickCountdown(); tickCoffee(); }, 100); T2 = setInterval(tickClocks, 1000); T3 = setInterval(tickSky, 30000); }
document.addEventListener('visibilitychange', () => { if (document.hidden) { stop(); if (document.title !== LONELY) document.title = LONELY; } else { titleNow = ''; safe('trips', buildTrips); start(); } });
// width only: iOS Safari fires resize every time the URL bar collapses while scrolling, which is a height change, not a reason to re-measure
let rsz = 0, lastW = innerWidth; addEventListener('resize', () => { if (innerWidth === lastW) return; lastW = innerWidth; clearTimeout(rsz); rsz = setTimeout(buildTicker, 250); });
if (document.fonts && document.fonts.ready) document.fonts.ready.then(buildTicker).catch(() => {});
safe('trips', buildTrips); safe('pools', renderPools); safe('ticker', buildTicker); safe('golf', renderGolf); safe('snow rows', mountSnowRows);
safe('schedule', renderTrips); safe('gates', renderGates); safe('facts', renderFacts); safe('eggs', bindEggs); safe('terminal', bindTerminal); safe('screen', bindScreen);
start();
(window.requestIdleCallback || (f => setTimeout(f, 1500)))(() => { loadSnow(); loadGit(); }); // after first paint (Safari: the timeout is the real path)
console.info('%cGATE INFO', 'background:#ffb000;color:#0b0b0d;padding:2px 6px;font-weight:bold');
console.info('%c%s', 'color:#8f8c85', "You're reading the source. Claude wrote 90% of it — blame it, not me.\nType \"powder\" anywhere. Press ` for a terminal. Everything on the board reads from one object: BOARD.\nAlso: window.tim.ski(), .coffee(), .excuse(), .rain(). Go on, nobody's watching. (Tim is not.)");
})();
