/* ═══════════════════════════════════════════════════════════════════════════════════════════════
   board.js — THE ONE DATA SOURCE for chitintim.github.io (Departures Board v4)

   Everything on the board reads from this object: the big number, the schedule, the gates, the
   announcements, the snow rows, the golf row, the sub-line, the avatar, the ticker and the bio.
   Edit this file, nothing else. If you have to edit two files to change one fact, shout at Claude.

   ADD A TRIP:  paste a line into `trips` with real London dates, e.g.
     { name: "Val Thorens", cc: "FR", start: "2027-01-09", end: "2027-01-16", people: 6, injuries: 0, url: null, remark: "Booked at 2am. Obviously." },
     ...and the hero counts DOWN to it. Add `pencilled: true` for a maybe (it shows PENCILLED, never a fake booking).
     Trips with dates in the past show as SURVIVED. Leave the array empty and the board says DATA MISSING.
     A trip starts at departHour (06:00 London) on `start` and ends at 23:59:59 London on `end`.

   VALIDATE AFTER EVERY EDIT (a missing comma leaves window.BOARD undefined and the board says BOARD.JS BROKEN):
     node -e "global.window={};require('./board.js');const B=window.BOARD;if(!Array.isArray(B.trips)||!B.trips.every(t=>/^\d{4}-\d\d-\d\d$/.test(t.start)&&/^\d{4}-\d\d-\d\d$/.test(t.end)))throw 'bad trips';console.log('board.js OK:',B.trips.length,'trips')"
     (The untracked .git/hooks/pre-commit runs the same check and refuses the commit if it fails.)

   NOTES:
   - This is a JS object literal, not JSON, on purpose: comments and trailing commas are legal.
   - GitHub Pages' CDN caches board.js for up to ~10 minutes after a push. Hard-refresh, then wait, then blame the CDN.
   - Every string here is plain text. It is HTML-escaped by the runtime before rendering, so no markup, no <b>, no entities.
   - British English or death. Tim flies real aeroplanes (PPL). Nobody is skilled at anything.
   - `statuses` is OPTIONAL copy for the live rows. Ladders are arrays of [ceiling, ...copy]: the runtime takes the first
     entry whose ceiling is greater than the value; a null ceiling means "anything else". If a ladder is missing,
     script.js falls back to its own built-in copy, so deleting a line here cannot break the page.
   ═══════════════════════════════════════════════════════════════════════════════════════════════ */
window.BOARD = {
  version: 4,               // board v4. The previous three were worse.
  tz: "Europe/London",      // every date below is a London calendar date
  departHour: 6,            // a trip "starts" at 06:00 London on its start date (the Geneva flight is always horribly early)
  handicap: 30,             // not a typo. Tim's words: "yes I am quite bad".

  /* ── SCHEDULE ── newest first is handled by the runtime; just append. Past dates → SURVIVED. Future → the hero counts down. ── */
  trips: [
    { name: "La Tania",      cc: "FR", start: "2025-12-18", end: "2025-12-27", people: 8,    injuries: 0, url: "https://chitintim.github.io/dec25-ski/",        remark: "Christmas. 8 mates, ski-in/ski-out chalet. No injuries (somehow)." },
    { name: "Les Menuires",  cc: "FR", start: "2025-12-28", end: "2026-01-04", people: null, injuries: 0, url: "https://chitintim.github.io/dec25-ski-group2/", remark: "NYE. 10 to 12 people, depending on who turned up. Chalet Le Genepi. Peak madness." },
    { name: "Niseko Hirafu", cc: "JP", start: "2026-03-21", end: "2026-03-29", people: null, injuries: 0, url: "https://chitintim.github.io/japan26-ski-w1/",   remark: "Japow. Ruined the Alps for me. Regret nothing, except coming home." },
    // 2026/27: "kind of on hold". Nothing booked. The board says so, honestly. Add a line above when the group chat wakes up.
  ],

  /* ── SNOW ROWS ── one Open-Meteo row per resort (model data, not a resort report). Add a resort, get a row. ── */
  resorts: [
    { id: "lat", name: "La Tania",          lat: 45.43, lon: 6.59,   alt: 2000 },   // altitude lives in alt (the model runs at 2000 m), not in the name, so the row never wraps at 360px
    { id: "nis", name: "Niseko · Hirafu",   lat: 42.86, lon: 140.69, alt: 1000 },
  ],

  /* ── GATES (stuff I made) ── grade: green = works · blue = mostly · red = probably broken · black = the serious one.
     `repo` links the live "pushed Xd ago" line to github.com/chitintim/<repo>. url null = never built, no link, no hover. ── */
  gates: [
    { n: "01", name: "Trips",     repo: "trips",     grade: "blue",  st: "Mostly",               url: "https://trips.fontem.ai/",             desc: "Who is coming, who has paid, who owes who. Splitwise with ideas above its station. Built for the ski group chat, used by the ski group chat, tolerated by the ski group chat." },
    { n: "02", name: "Winddrift", repo: "winddrift", grade: "green", st: "Works (surprisingly)",  url: "https://chitintim.github.io/winddrift/", desc: "Wind drift and headings for flight planning. I have a PPL and actually use this, in a real aeroplane, nervously, while gripping the armrest." },
    { n: "03", name: "Sail",      repo: "sail",      grade: "red",   st: "Probably broken",      url: "https://chitintim.github.io/sail/",      desc: "GPS tracker for sailing. Used it once, probably broken. Still works better than my actual sailing." },
    { n: "04", name: "Veggie",    repo: "veggie",    grade: "blue",  st: "Mostly · nobody asked", url: "https://chitintim.github.io/veggie/",   desc: "125 vegetarian restaurants in Hong Kong, ranked by a score that ignores paid reviews. Nobody asked. Geocoded every single one anyway. Claude helped, obviously." },
    { n: "97", name: "Flight deal finder", repo: null, grade: "red", st: "Cancelled (Google Flights exists)", url: null, desc: "Was going to scrape cheap fares to Geneva every night. Then remembered Google Flights exists and does it better. Never built. Still checking Google Flights too often." },
    { n: "98", name: "Powder alarm",       repo: null, grade: "red", st: "Delayed indefinitely · has a problem", url: null, desc: "Auto-books the Friday 20:05 to Geneva when it dumps. Not built. Would bankrupt me. Has a problem, in every sense." },
  ],

  /* ── ANNOUNCEMENTS (random facts nobody asked for) ── s = severity out of 5 (consultant habit, sorry).
     st null falls back to the handicap status. c = the reviewer comments the row cycles through on click. ── */
  facts: [
    { k: "PPL", s: 4, t: "Has a PPL but scared of heights",       st: "Held, nervously",              c: ["PA28 pilot who still grips the armrest in turbulence", "Has the licence. Has the fear. Has both at once.", "Checks the weather nine times, then goes anyway. Then regrets it at 2,000 ft."] },
    { k: "PPT", s: 5, t: "Makes slides for a living (kill me)",   st: "Daily. Send help.",            c: ["PowerPoint warrior", "Professional meeting attender", "Slide monkey. The alignment tool is his only friend."] },
    { k: "3DP", s: 2, t: "3D prints useless stuff at 2am",        st: "50% yield",                    c: ["Half the prints fail but we don't talk about that", "My room smells like melted plastic", "All gear, no idea, in filament form"] },
    { k: "GLF", s: 3, t: "Golf handicap of 30 (not a typo)",      st: "Quite bad, by his own admission", c: ["More time in the woods than Tiger Woods", "Professional ball donor to nature", "Golf courses hate this one trick: never finding the fairway", "Should probably just take up mini golf", "30. Not a typo. Not a joke either. Well, it is."] },
    { k: "SKY", s: 4, t: "Books flights at 2am on impulse",       st: "Usually at 2am",               c: ["'Just a quick look' at flights = 3 hour rabbit hole", "Trip planning is my cardio", "Booked Niseko at 2am. Regretted nothing. Regretted the 2am."] },
    { k: "SRC", s: 1, t: "Copies code from Stack Overflow",       st: "Legacy. Now Claude.",          c: ["console.log() is my debugging strategy", "// TODO: learn how this actually works", "Now Claude does the copying. This is progress, apparently."] },
  ],

  /* ── COPY POOLS ── one pick per load (the old page's "refresh for chaos", back as data). ── */
  taglines: [
    "Jack of all trades, master of absolutely none",
    "Professional overthinker",
    "Googles everything, remembers nothing",
    "Powered by caffeine and imposter syndrome",
    "Making it up as I go along",
    "Fake it till you... still faking it",
    "10% inspiration, 90% Stack Overflow",
    "Ex-Rolls-Royce (jets, not the cars). Now a slide monkey.",
    "Skiing: it's an addiction and that's fine",
  ],
  obsessions: [
    "skiing",
    "CAD modelling",
    "flying (real planes, badly)",
    "3D printing",
    "optimising spreadsheets",
    "golf (badly)",
    "sailing (occasionally)",
    "Python scripts nobody asked for",
    "skiing (still)",
    "checking Skyscanner",
  ],
  bios: [
    "Hong Kong → London. Stuck in the corporate grind by day, tinkering with random projects by night. All gear, no idea.",
    "Ex-engineer at Rolls-Royce (aero, not cars). Now a slide monkey in London.",
    "Management consultant who'd rather be skiing. Or sailing. Or literally anywhere else.",
    "Professional overthinker with a GitHub account and too much free time.",
    "Tim. Hong Kong → London. Ex-Rolls-Royce engineer (jets, not the cars), now a management consultant who makes slides for a living (kill me). Tinkering with random projects by night, Claude doing 90% of the work. All gear, no idea.",
    "Tim. Management consultant who'd rather be skiing. Or sailing. Or flying (real planes, PPL, still scared of heights). Or literally anywhere else. Hong Kong → London, all gear, no idea.",
  ],
  subs: [
    "Hello, this is Tim's digital mess",
    "Ey up me duck!",
    "Oi, why are you here?",
    "Hello, Tim's random corner",
    "Alright? Tim's weird page",
    "做乜嘢呀？(What you doing?)",
    "Welcome to Tim's chaos",
    "Oh, hey there!",
    "Departures · HKG → LDN · all gear, no idea",
    "Departures · would rather be somewhere else",
    "Departures · perpetually obsessed with skiing",
    "Departures · management consultant who'd rather be skiing",
  ],
  avatars: ["🤷‍♂️", "🎿", "✈️", "⛳", "⛷️", "💻", "🤦‍♂️", "🙃", "😴", "🤔"],

  /* ── STATUS COPY (optional) ── the jokes on the live rows, kept here so the runtime is dull and the data is not.
     Ladders: [ceiling, ...copy] — first entry whose ceiling > value wins; null ceiling = anything else.
     cls: "ok" = green, "am" = amber, "no" = red, "" = plain text. ── */
  statuses: {
    // LDN row status by London hour. Value = hour (0–23). weekend is Sat/Sun.
    ldn: {
      weekday: [
        [7,    "Asleep (or 3D printing, 50/50)"],
        [9,    "Commuting, regretting"],
        [12,   "In a meeting (kill me)"],
        [13,   "Meal deal"],
        [18,   "Making slides (kill me)"],
        [20,   "Still making slides"],
        [23,   "Arguing with Claude"],
        [null, "Booking flights, impulsively"],
      ],
      weekend: [
        [7,    "Asleep (or 3D printing, 50/50)"],
        [10,   "Lie-in. Do not call."],
        [18,   "Driving range (in the rough)"],
        [23,   "Definitely not checking Skyscanner"],
        [null, "Booking flights, impulsively"],
      ],
      // LDN row click toggle: hours until 17:30 London / hours since
      leave: { hour: 17, minute: 30, before: ["Hours until I can leave", "Watching the clock"], after: ["Hours since I could have left", "Still here. Obviously."] },
      skyRemark: "Sky over London: %s, allegedly.",   // %s = night / dawn / day / dusk
    },
    // HKG row status by Hong Kong hour.
    hkg: [
      [7,    "Home (sort of). Asleep. Don't call."],
      [10,   "Dim sum o'clock"],
      [19,   "Aircon on arctic. Jumper on."],
      [23,   "Mum asking when I'm visiting"],
      [null, "Home (sort of). Asleep. Don't call."],
    ],
    // HKG remark suffix once Open-Meteo answers: [70%+ humidity, anything drier]. "31°C · 88% humidity · humid, obviously".
    hkgWeather: ["humid, obviously", "not even humid. Suspicious."],
    // CAF row status by cups (0 → 4 over 08:00–16:00 London). First ceiling is "still reads 0.00000".
    caf: [
      [0.000005, "Pre-coffee. Do not approach."],
      [4,        "Caffeinating"],
      [null,     "Fully caffeinated. Still tired."],
    ],
    // DEP row, nothing booked: remark by raw days since the last trip ended (unaffected by which unit is on screen).
    drought: [
      [30,   "Still finding snow in my jacket pockets."],
      [90,   "Goggle tan's gone. So has the will to live."],
      [180,  "Skyscanner open in 14 tabs. This is fine."],
      [null, "Legally a withdrawal symptom at this point. Send dates."],
    ],
    lateNight: "It's 2am-ish. Don't book anything. (He will.)",   // 23:00–02:00 London, overrides the drought/mood remark
    notBooked: { st: "Not yet booked", cls: "no", kicker: "Next ski trip · nothing booked (yet)", remark: "Last skied at %s. " },   // %s = last trip name; drought line follows
    // DEP row, trip booked: [ceiling in days, cls, status, remark]. %n = whole days left.
    mood: [
      [1,    "ok", "Final call",        "Bag packed. Bag unpacked. Bag repacked. Where is my passport."],
      [7,    "ok", "Boarding",          "%n DAYS!!! PACK THE BAG!!!"],
      [31,   "ok", "Check-in open",     "Can almost smell the powder."],
      [101,  "am", "Scheduled",         "*cries in spreadsheet*"],
      [201,  "am", "Scheduled",         "*stares out of the window at the drizzle*"],
      [null, "no", "Delayed (by life)", "This is fine. Everything is fine."],
    ],
    pencilled: { st: "Pencilled, not booked", cls: "am", remark: "Not booked. Pencilled in with a very optimistic pencil." },
    slopes:    { st: "On the slopes", cls: "ok", big: "GONE", unit: "skiing", kicker: "Currently at %s · day %n of %m", remark: "Back %s. Do not disturb. (Actually do, ask how it's going.)" },
    missing:   { st: "Data missing", cls: "no", remark: "Tim, the trips array is empty. That cannot be right." },
    broken:    { st: "board.js broken", cls: "no", remark: "Tim, check the commas. Everything else still works." },
    // SCHEDULE: the NEXT row, shown only when nothing is booked or in progress.
    next: { name: "Nothing booked", st: "Awaiting booking", cls: "no", remark: "2026/27 is 'kind of on hold', which is Tim for 'nobody has opened the group chat yet'. Resort suggestions welcome. Booking pending a 2am moment of weakness." },
    // GLF row: value is BOARD.handicap. Click cycles `cycle`.
    // cycle[1..] pairs by position with facts GLF c[] (status ↔ punchline), so keep the two lists in the same order.
    golf: { st: "Not a typo", remark: "More time in the rough than on the fairway. His words: 'yes I am quite bad'.", cycle: ["Not a typo", "More rough than fairway", "Sponsor of local wildlife", "Round in 100. Shots, not minutes.", "Mini golf, realistically", "Quite bad, by his own admission"] },
    // SNW rows (Open-Meteo). summer = per-row ladder for 0 cm out of season (never the same joke twice); %M = month name.
    snow: {
      summer: [
        ["Grass. It's %M. Tim checked anyway.",       "Open-Meteo model data at 2,000 m, not a resort report."],
        ["Also grass. He checked twice.",             "Reopens November. Probably."],
        ["Still grass. Checking again in November.",  ""],
      ],
      modelNote: "Open-Meteo model data at 2,000 m, not a resort report.",   // first row only
      praying:  ["Praying", "no"],                                                   // in season, 0 cm
      dumping:  ["Dumping. He is in a steering committee. Pray for him.", "ok"],      // ≥ 20 cm fell yesterday
      dusting:  ["A dusting. Tim has opened Skyscanner.", "am"],                      // ≥ 5 cm fell yesterday
      depth: [                                                                        // otherwise, by depth in cm
        [40,   "Scraping", "am"],
        [100,  "Skiable",  "ok"],
        [null, "Powder. Why is he in London?", "ok"],
      ],
      pending: ["Asking Open-Meteo", "am"],
      fail:    ["Instruments iced up. Open-Meteo said no.", "am"],
    },
    // GIT row (GitHub API): status by days since the last push.
    git: {
      verdicts: [
        [1,    "Probably broke something"],
        [7,    "Probably broke something, recently"],
        [30,   "Probably broken"],
        [null, "Abandoned. Like the fairway."],
      ],
      remark: "Claude wrote most of it.",
      fail:   ["GitHub API sulking", "Rate-limited or offline. Assume: probably broken."],
    },
    // RAIN row. It will not rain. It has never rained.
    rain: { st: "Do not press", remark: "It will not rain. It has never rained. Also try typing 'powder'.", after: "Snowing. Told you.", tannoy: "RAIN?! ABSOLUTELY NOT! IT'S POWDER TIME! ❄️" },
    // Masthead shake on the 5th avatar click.
    oi: "Oi. Stop that.",
    // Tab title while hidden, and the one day a year the board is honest about everything.
    lonely: "Come back! I'm lonely... 😢",
    aprilFools: "ALL FLIGHTS CANCELLED",
    // Terminal answers (the runtime owns the commands; this is just what they print).
    tty: {
      whoami:   "all gear, no idea",
      handicap: "30\nnot a typo. not a joke either. well, it is.",
      excuses:  "1. it works on my machine\n2. Claude wrote that bit\n3. the snow was too good to code\n4. the deck was due at 9",
      book:     "booking %s... declined. reason: no 2am moment of weakness detected. try again at 2am.",
      book2am:  "booking %s... approved. it is 2am. this is exactly how Niseko happened.",   // 23:00–02:00 London, when the DEP row is also worried
      sudo:     "tim is not in the sudoers file. it's snowing anyway.",
      unknown:  "command not found: %s (neither was my talent)",
    },
  },
};
