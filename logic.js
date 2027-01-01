/* Pure plan logic. No DOM here, so it can be tested on its own. */
(function (root) {
  'use strict';

  var PLAN = {
    start: '2027-01-04',
    deloadWeeks: [6, 12],
    heightIn: 71,
    neckIn: 16.0,
    targets: {
      train: { kcal: 2100, p: 170, f: 80, c: 175 },
      rest: { kcal: 1950, p: 170, f: 80, c: 137.5 },
      vac: { kcal: 2390, p: 170, f: 80, c: 247.5 }
    },
    stepsFloor: 10000,
    stepsTarget: 12000,
    rate: { low: 0.9, high: 1.5, goal: 1.2 },
    // grams per single item or portion: [protein, carbs, fat]
    foods: {
      beef: [38.5, 0, 19.25],
      thigh: [57.01, 0, 11.95],
      rice: [3.92, 43.97, 0.36],
      oil: [0, 0, 13.5],
      scoop: [21, 2, 1],
      banana: [1.29, 26.95, 0.39],
      cake: [1, 7, 0]
    },
    // raw grams per day, used for shopping and batch maths
    rawPerDay: { beef: 385, thigh: 290, rice: 165 },
    portionsPerDay: { beef: 2, thigh: 1, rice: 3 }
  };

  var MEALS = {
    train: [
      { id: 'm1', time: '5:00 am', name: 'Taco beef, rice, olive oil', items: { beef: 1, rice: 1, oil: 1 } },
      { id: 'm2', time: '11:00 am', name: 'Chicken thigh, rice', items: { thigh: 1, rice: 1 } },
      { id: 'm3', time: '3:30 pm', name: 'Protein scoop, banana, 2 rice cakes', items: { scoop: 1, banana: 1, cake: 2 } },
      { id: 'm4', time: '6:30 pm', name: 'Chili or BBQ beef, rice, olive oil', items: { beef: 1, rice: 1, oil: 1 } }
    ],
    rest: [
      { id: 'm1', time: '5:00 am', name: 'Taco beef, rice, olive oil', items: { beef: 1, rice: 1, oil: 1 } },
      { id: 'm2', time: '11:00 am', name: 'Chicken thigh, rice', items: { thigh: 1, rice: 1 } },
      { id: 'm3', time: '3:30 pm', name: 'Protein scoop, 1 rice cake', items: { scoop: 1, cake: 1 } },
      { id: 'm4', time: '6:30 pm', name: 'Chili or BBQ beef, rice, olive oil', items: { beef: 1, rice: 1, oil: 1 } }
    ]
  };

  MEALS.vac = MEALS.train;

  // Food values the user can override: per 100 g raw or dry, per item, and raw grams per day.
  var FOOD_DEFAULTS = {
    per100: { beef: [20, 0, 10], thigh: [18.6, 0, 7.9], rice: [7.13, 79.95, 0.66] },
    raw: { beef: 385, thigh: 320, rice: 165 },
    unit: { oil: [0, 0, 13.5], scoop: [21, 2, 1], banana: [1.29, 26.95, 0.39], cake: [1, 7, 0] },
    oil: { m1: 0, m4: 1 }
  };
  function foodConfig(custom) {
    var c = custom || {}, out = { per100: {}, raw: {}, unit: {}, oil: {} };
    function triple(v, d) { return v && v.length === 3 && v.every(function (n) { return typeof n === 'number' && n >= 0; }) ? v : d; }
    ['beef', 'thigh', 'rice'].forEach(function (k) {
      out.per100[k] = triple(c.per100 && c.per100[k], FOOD_DEFAULTS.per100[k]);
      out.raw[k] = c.raw && c.raw[k] > 0 ? c.raw[k] : FOOD_DEFAULTS.raw[k];
    });
    ['oil', 'scoop', 'banana', 'cake'].forEach(function (k) { out.unit[k] = triple(c.unit && c.unit[k], FOOD_DEFAULTS.unit[k]); });
    ['m1', 'm4'].forEach(function (k) { out.oil[k] = c.oil && c.oil[k] >= 0 ? c.oil[k] : FOOD_DEFAULTS.oil[k]; });
    return out;
  }
  // Apply food values to the plan. Call with nothing for the defaults.
  function setFood(custom) {
    var f = foodConfig(custom);
    ['beef', 'thigh', 'rice'].forEach(function (k) {
      var g = f.raw[k] / PLAN.portionsPerDay[k];
      PLAN.rawPerDay[k] = f.raw[k];
      PLAN.foods[k] = f.per100[k].map(function (v) { return v * g / 100; });
    });
    ['oil', 'scoop', 'banana', 'cake'].forEach(function (k) { PLAN.foods[k] = f.unit[k]; });
    function beefMeal(id, time, label, n) {
      var items = { beef: 1, rice: 1 }; if (n > 0) items.oil = n;
      return { id: id, time: time, name: label + ', rice' + (n > 0 ? ', ' + (n === 1 ? '1 tbsp' : n + ' tbsp') + ' olive oil' : ''), items: items };
    }
    function build(snack) {
      return [beefMeal('m1', '5:00 am', 'Taco beef', f.oil.m1), { id: 'm2', time: '11:00 am', name: 'Chicken thigh, rice', items: { thigh: 1, rice: 1 } }, snack, beefMeal('m4', '6:30 pm', 'Chili or BBQ beef', f.oil.m4)];
    }
    var tr = build({ id: 'm3', time: '3:30 pm', name: 'Protein scoop, banana, 2 rice cakes', items: { scoop: 1, banana: 1, cake: 2 } });
    var re = build({ id: 'm3', time: '3:30 pm', name: 'Protein scoop, 1 rice cake', items: { scoop: 1, cake: 1 } });
    MEALS.train.length = 0; tr.forEach(function (m) { MEALS.train.push(m); });
    MEALS.rest.length = 0; re.forEach(function (m) { MEALS.rest.push(m); });
    return f;
  }
  setFood(null);

  // ramp: week 1, week 2, week 3 weights. step: pounds added when the top of the range is reached.
  var SESSIONS = {
    mon: { name: 'Monday: chest, side delts', ex: [
      { id: 'incline_mon', name: 'Incline barbell press', sets: 4, lo: 6, hi: 8, ramp: [115, 125, 135], step: 5 },
      { id: 'bench', name: 'Flat barbell bench', sets: 3, lo: 6, hi: 8, ramp: [125, 135, 145], step: 5 },
      { id: 'dip', name: 'Dip', sets: 2, lo: 8, hi: 12 },
      { id: 'deficit_pushup', name: 'Deficit push-up', sets: 2, note: 'near failure' },
      { id: 'band_fly', name: 'Single-arm band fly', sets: 2, lo: 12, hi: 15, note: 'per side' },
      { id: 'lateral', name: 'Dumbbell lateral raise', sets: 3, lo: 12, hi: 15, note: '3-second lowering, then partials' },
      { id: 'band_lateral', name: 'Band lateral raise', sets: 2, lo: 20, hi: 25 },
      { id: 'serratus', name: 'Serratus punch', sets: 2, lo: 12, hi: 15 },
      { id: 'vacuum', name: 'Stomach vacuum', sets: 3, note: '30 seconds each' }
    ] },
    tue: { name: 'Tuesday: back width, biceps', ex: [
      { id: 'pullup_wide', name: 'Wide-grip pull-up', sets: 4, lo: 5, hi: 8, note: 'band-assisted until 8 to 10 clean reps' },
      { id: 'row_cs', name: 'Chest-supported barbell row', sets: 3, lo: 10, hi: 12, ramp: [65, 70, 75], step: 5 },
      { id: 'band_pulldown', name: 'Straight-arm band pulldown', sets: 3, lo: 15, hi: 15 },
      { id: 'preacher', name: 'Preacher curl', sets: 3, lo: 8, hi: 10, ramp: [25, 27.5, 30], step: 2.5 },
      { id: 'pull_apart', name: 'Band pull-apart or face pull', sets: 3, lo: 15, hi: 20 },
      { id: 'pallof', name: 'Pallof hold', sets: 2, sides: true }
    ] },
    thu: { name: 'Thursday: delts, upper chest', ex: [
      { id: 'ohp', name: 'Barbell overhead press', sets: 4, lo: 5, hi: 8, ramp: [65, 70, 75], step: 5 },
      { id: 'lateral_lean', name: 'Lean-away lateral raise', sets: 3, lo: 12, hi: 15, note: 'one arm at a time' },
      { id: 'incline_thu', name: 'Incline barbell press', sets: 3, lo: 8, hi: 10, ramp: [90, 100, 105], step: 5 },
      { id: 'rear_fly', name: 'Rear-delt fly (band)', sets: 3, lo: 15, hi: 20 },
      { id: 'serratus', name: 'Serratus punch', sets: 2, lo: 12, hi: 15 },
      { id: 'vacuum', name: 'Stomach vacuum', sets: 3, note: '30 seconds each' }
    ] },
    fri: { name: 'Friday: legs', ex: [
      { id: 'squat', name: 'Back squat', sets: 3, lo: 6, hi: 8, ramp: [135, 140, 145], step: 5, note: 'moderate stance' },
      { id: 'rdl', name: 'Romanian deadlift', sets: 3, lo: 6, hi: 8, ramp: [115, 120, 125], step: 5 },
      { id: 'leg_ext', name: 'Leg extension', sets: 2, lo: 12, hi: 15, step: 5 },
      { id: 'leg_curl', name: 'Leg curl', sets: 2, lo: 12, hi: 15, step: 5 },
      { id: 'calf', name: 'Standing calf raise', sets: 3, lo: 12, hi: 15, step: 5 },
      { id: 'leg_raise', name: 'Hanging leg raise', sets: 3, lo: 12, hi: 15 },
      { id: 'vacuum', name: 'Stomach vacuum', sets: 3, note: '30 seconds each' }
    ] },
    sat: { name: 'Saturday: back thickness, arms', ex: [
      { id: 'pullup_neutral', name: 'Neutral or close-grip pull-up', sets: 3, note: 'as many as possible' },
      { id: 'row_bent', name: 'Bent-over barbell row', sets: 3, lo: 10, hi: 12, step: 5 },
      { id: 'tri_ext', name: 'Overhead triceps extension', sets: 3, lo: 8, hi: 10, step: 2.5 },
      { id: 'curl', name: 'Barbell or EZ-bar curl', sets: 2, lo: 10, hi: 12, step: 2.5 },
      { id: 'cg_pushup', name: 'Close-grip push-up or dip', sets: 2, note: 'as many as possible' },
      { id: 'lateral_drop', name: 'Lateral raise into band', sets: 3, lo: 15, hi: 20 },
      { slot: 'sat_core', options: [
        { id: 'side_plank', name: 'Side plank', sets: 2, sides: true },
        { id: 'carry', name: 'Suitcase carry', sets: 2, sides: true, hi: 30, step: 5 }
      ] }
    ] }
  };

  // Per-exercise coaching notes. cue: how to do it. film: how to record it. bar: loaded on the 45 lb barbell.
  var GUIDE = {
    incline_mon: { bar: 1, cue: 'Shoulder blades pinned back and down. Lower for 3 seconds to the upper chest and pause 1 second. Forearms vertical at the bottom.', film: 'Phone sideways, level with the bench, 6 to 8 feet to your side. Bar, elbows and hips all in frame. A second clip from a 45 degree angle past your feet shows elbow flare.' },
    incline_thu: { bar: 1, cue: 'Same setup as Monday, lighter and controlled. Stop with about two reps left.', film: 'Phone sideways, level with the bench, 6 to 8 feet to your side. Bar, elbows and hips all in frame.' },
    bench: { bar: 1, cue: 'Shoulder blades back, feet planted. Lower for 2 seconds to mid-chest with a brief pause. Elbows roughly halfway between tucked and flared.', film: 'Phone sideways, level with the bench, 6 to 8 feet to your side. A second clip from a 45 degree angle past your feet shows bar path and elbow flare.' },
    dip: { cue: 'Slight forward lean. Lower until the upper arm is about level, then press. Stop short of any shoulder pain.', film: 'From the side at hip height, far enough back to see shoulders and knees.' },
    deficit_pushup: { cue: 'Body rigid from head to heels. 3 seconds down, 1 second pause in the stretch.', film: 'Phone on the floor to your side, whole body in frame.' },
    band_fly: { cue: 'Slight bend in the elbow. Squeeze for 2 seconds at the peak.', film: 'From the front at chest height, working arm fully in frame.' },
    lateral: { db: 1, cue: 'Lead with the elbows to shoulder height. 3 seconds down. No swing.', film: 'From the front at chest height, far enough back that both arms fit at full width.' },
    band_lateral: { cue: 'Keep the band tight the whole way. Small, steady reps.', film: 'From the front at chest height, both arms in frame.' },
    serratus: { cue: 'Reach long and hold 1 second with the shoulder blade pushed forward.', film: 'From the side at shoulder height.' },
    vacuum: { cue: 'Full exhale, draw the navel in, hold.', film: 'No video needed.' },
    pullup_wide: { cue: 'Start from a full hang. Pull chest to the bar. 3 seconds down.', film: 'From directly behind, far enough back to see the bar and your feet. A side clip shows swinging.' },
    pullup_neutral: { cue: 'Full hang, pull high, 3 seconds down. Add partial reps at the end.', film: 'From directly behind, bar and feet in frame.' },
    row_cs: { bar: 1, cue: 'Chest stays on the pad. Squeeze 1 second at the top, 2 seconds down.', film: 'From the side at bench height, bar and shoulders in frame.' },
    row_bent: { bar: 1, cue: 'Flat back, torso about 45 degrees. Pull to the lower ribs without jerking.', film: 'From the side at hip height, whole body and bar in frame.' },
    band_pulldown: { cue: 'Arms straight. Squeeze 2 seconds at the hips.', film: 'From the side, anchor point and hips in frame.' },
    preacher: { ez: 1, cue: '3 seconds down to a full stretch. No bounce at the bottom.', film: 'From the side at elbow height.' },
    curl: { ez: 1, cue: 'Elbows stay at your sides. No swing.', film: 'From the side at elbow height, hips in frame to show any lean.' },
    pull_apart: { cue: 'Shoulders down. Squeeze 2 seconds.', film: 'From the front at chest height.' },
    rear_fly: { cue: 'Lead with the elbows. Squeeze 2 seconds.', film: 'From the front at chest height, both arms in frame.' },
    pallof: { cue: 'Braced and square. Do not let the band turn you. Hold with the band on your left, then on your right.', film: 'From the front at chest height.' },
    ohp: { bar: 1, cue: 'Squeeze glutes, ribs down. Bar travels over mid-foot. 3 seconds down, 1 second pause at the bottom.', film: 'Phone upright, from the side at chest height, far enough back that your feet and the bar at lockout both fit.' },
    lateral_lean: { db: 1, cue: 'Lean away from a support. Deep stretch at the bottom, 2 seconds down.', film: 'From the front at chest height, working arm fully in frame.' },
    squat: { bar: 1, cue: 'Brace before you descend. 3 seconds down, knees tracking over toes. Moderate stance, depth to comfort.', film: 'Phone upright, from the side at hip height, feet and bar both in frame. A second clip from the front shows knee and hip tracking.' },
    rdl: { bar: 1, cue: 'Hips back, soft knees, bar close to the legs, flat back. 3 seconds down to the stretch.', film: 'Phone upright, from the side at hip height, whole body and bar in frame.' },
    leg_ext: { cue: 'Squeeze 1 second at the top.', film: 'From the side at knee height.' },
    leg_curl: { cue: 'Squeeze 1 second at the top.', film: 'From the side at knee height.' },
    calf: { cue: '2 second stretch at the bottom, 1 second hold at the top.', film: 'From the side at ankle height.' },
    leg_raise: { cue: 'No swing. Curl the pelvis up at the top.', film: 'From the side, bar and feet in frame.' },
    tri_ext: { ez: 1, cue: 'Elbows point up. 3 seconds down into a deep stretch.', film: 'From the side at head height.' },
    cg_pushup: { cue: 'Elbows close to your sides.', film: 'Phone on the floor to your side, whole body in frame.' },
    lateral_drop: { db: 1, cue: 'Go straight from dumbbells to the band with no rest.', film: 'From the front at chest height, both arms in frame.' },
    side_plank: { cue: 'Elbow under shoulder, body in one straight line, hips high. Left side, then right.', film: 'From the front at floor level, whole body in frame.' },
    carry: { cue: 'Hold the weight in one hand, stand tall with no lean toward it. Walk laps of your space, turning as needed, until the timer ends. Left hand, then right. Add weight once every hold reaches 30 seconds.', film: 'From the front as you walk toward the phone, whole body in frame.' }
  };
  var FILM_GENERAL = 'Prop the phone so it cannot move. Good light, no window behind you. Record one working set of 3 to 5 reps.';

  // How an exercise is logged: 'load' (weight and reps), 'reps' (reps only), 'time' (seconds held).
  var TIMED = { vacuum: 30, pallof: 30, carry: 30, side_plank: 30 };
  var TIMED_LOAD = ['carry'];   // seconds held with a weight
  var SPLIT_HOLD = ['vacuum'];  // total time plus the first unbroken hold
  var REPS_ONLY = ['dip', 'deficit_pushup', 'band_fly', 'band_lateral', 'serratus', 'pullup_wide', 'band_pulldown', 'pull_apart', 'pullup_neutral', 'rear_fly', 'leg_raise', 'cg_pushup'];
  function kindOf(ex) { return TIMED_LOAD.indexOf(ex.id) !== -1 ? 'timeload' : TIMED[ex.id] ? 'time' : REPS_ONLY.indexOf(ex.id) !== -1 ? 'reps' : 'load'; }
  function holdFor(ex) { return TIMED[ex.id] || 0; }
  function splitHold(ex) { return SPLIT_HOLD.indexOf(ex.id) !== -1; }
  // The exercises of a session with each either-or slot resolved to the chosen option.
  function exList(k, variants) {
    return SESSIONS[k].ex.map(function (e) {
      if (!e.options) return e;
      var want = variants && variants[e.slot], pick = e.options[0];
      e.options.forEach(function (o) { if (o.id === want) pick = o; });
      return { id: pick.id, name: pick.name, sets: pick.sets, sides: pick.sides, hi: pick.hi, lo: pick.lo, step: pick.step, note: pick.note, slot: e.slot, options: e.options };
    });
  }
  // Every exercise a session can contain, including both sides of each either-or slot.
  function exAll(k) {
    var out = [];
    SESSIONS[k].ex.forEach(function (e) { if (e.options) e.options.forEach(function (o) { out.push(o); }); else out.push(e); });
    return out;
  }
  function guideFor(ex) { return GUIDE[ex.id] || {}; }
  function restFor(ex) { return ex.ramp || guideFor(ex).bar ? 150 : 75; }
  function round5(w) { return Math.round(w / 5) * 5; }

  // Warm-up sets before a barbell working weight.
  function warmups(w) {
    var out = [], seen = {};
    [[0, 10], [0.5, 5], [0.7, 3], [0.85, 1]].forEach(function (r) {
      var x = r[0] === 0 ? 45 : Math.max(45, round5(w * r[0]));
      if (x < w && !seen[x]) { seen[x] = 1; out.push({ w: x, r: r[1] }); }
    });
    return out;
  }
  // Plates for one side of a 45 lb bar. Returns null if the weight cannot be loaded.
  function plates(w) {
    var side = (w - 45) / 2, out = [];
    if (side < 0) return null;
    [45, 35, 25, 10, 5, 2.5].forEach(function (p) { while (side >= p - 1e-9) { out.push(p); side -= p; } });
    return side > 1e-6 ? null : out;
  }
  var KG = 2.20462;
  // Plates for one side of a bar or one end of a dumbbell. total and base share a unit with sizes.
  function platesFor(total, base, sizes) {
    var side = (total - base) / 2, out = [];
    if (!(base >= 0) || side < -1e-6) return null;
    sizes.slice().sort(function (x, y) { return y - x; }).forEach(function (p) { while (p > 0 && side >= p - 1e-6) { out.push(p); side -= p; } });
    return side > 0.011 ? null : out;
  }
  // Heaviest load at or under the target that the plates can make.
  function platesNear(total, base, sizes) {
    var side = Math.max(0, (total - base) / 2), out = [], sum = 0;
    sizes.slice().sort(function (x, y) { return y - x; }).forEach(function (p) { while (p > 0 && side >= p - 1e-6) { out.push(p); side -= p; sum += p; } });
    return { plates: out, total: Math.round((base + sum * 2) * 100) / 100 };
  }
  function parseList(str) {
    return String(str || '').split(/[\s,]+/).map(parseFloat).filter(function (n) { return n > 0; });
  }
  function e1rm(sets) {
    var best = 0;
    sets.forEach(function (s) { if (s.w > 0 && s.r > 0) { var v = s.w * (1 + s.r / 30); if (v > best) best = v; } });
    return best;
  }
  function history(lifts, exId, upTo) {
    var out = [];
    Object.keys(lifts || {}).sort().forEach(function (d) {
      if (upTo && d > upTo) return;
      var sets = ((lifts[d].ex && lifts[d].ex[exId]) || []).filter(function (s) { return s && s.r > 0; });
      if (sets.length) out.push({ date: d, sets: sets });
    });
    return out;
  }
  // Plan guardrails that have tripped as of a date. Each item: { level, text }.
  function flags(S, date) {
    var out = [], wk = weekNumber(date, S.start), r1 = rate(S.days, date), r0 = rate(S.days, addDays(date, -7));
    if (S.vacation && S.vacation.on) return out;
    var recentVac = false;
    for (var v = 0; v < 21; v++) { var dv = S.days[addDays(date, -v)]; if (dv && dv.type === 'vac') recentVac = true; }
    if (recentVac) { r1 = null; r0 = null; }
    if (wk > 2 && r1 !== null && r0 !== null && r1 > PLAN.rate.high && r0 > PLAN.rate.high) {
      out.push({ level: 'bad', text: 'Losing more than 1.5 lb a week for two weeks. Eat 2,100 every day.' });
    }
    var a = weekAvg(S.days, date), b = weekAvg(S.days, addDays(date, -10));
    if (!recentVac && wk > 3 && a.n >= 3 && b.n >= 3 && b.avg - a.avg < 0.2) {
      out.push({ level: 'warn', text: 'Weight has not moved in 10 days. Add steps before cutting food.' });
    }
    var dropped = [];
    Object.keys(SESSIONS).forEach(function (k) {
      exAll(k).forEach(function (ex) {
        if (!ex.step || kindOf(ex) !== 'load' || dropped.indexOf(ex.name) !== -1) return;
        var h = history(S.lifts, ex.id, date);
        if (h.length < 3) return;
        var x = e1rm(h[h.length - 1].sets), y = e1rm(h[h.length - 2].sets), z = e1rm(h[h.length - 3].sets);
        if (x && y && z && x < y && y < z) dropped.push(ex.name);
      });
    });
    if (dropped.length) out.push({ level: 'bad', text: 'Down two sessions running: ' + dropped.join(', ') + '. Eat 2,100 every day and check sleep.' });
    return out;
  }

  var DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parse(s) { var a = s.split('-'); return new Date(+a[0], +a[1] - 1, +a[2], 12); }
  function addDays(s, n) { var d = parse(s); d.setDate(d.getDate() + n); return iso(d); }
  function daysBetween(a, b) { return Math.round((parse(b) - parse(a)) / 86400000); }
  function dayKey(s) { return DAY_KEYS[parse(s).getDay()]; }
  function isTrainingDay(s) { return !!SESSIONS[dayKey(s)]; }

  // Week 1 starts on the plan start date. Dates before the start return 0.
  function weekNumber(s, start) {
    var n = daysBetween(start || PLAN.start, s);
    return n < 0 ? 0 : Math.floor(n / 7) + 1;
  }
  function isDeload(week) { return PLAN.deloadWeeks.indexOf(week) !== -1; }

  function macros(items) {
    var p = 0, c = 0, f = 0, k;
    for (k in items) {
      var m = PLAN.foods[k], n = items[k];
      p += m[0] * n; c += m[1] * n; f += m[2] * n;
    }
    return { p: p, c: c, f: f, kcal: p * 4 + c * 4 + f * 9 };
  }

  // Totals for a logged day: ticked plan meals plus any off-plan items.
  function dayTotals(type, ticked, extras) {
    var t = { p: 0, c: 0, f: 0, kcal: 0 };
    MEALS[type].forEach(function (m) {
      if (ticked && ticked[m.id]) {
        var x = macros(m.items);
        t.p += x.p; t.c += x.c; t.f += x.f; t.kcal += x.kcal;
      }
    });
    (extras || []).forEach(function (e) {
      var p = +e.p || 0, c = +e.c || 0, f = +e.f || 0;
      t.p += p; t.c += c; t.f += f;
      t.kcal += e.kcal ? +e.kcal : p * 4 + c * 4 + f * 9;
    });
    return t;
  }

  // Most recent saved entry for an exercise before the given date.
  function lastEntry(lifts, exId, before) {
    var best = null;
    Object.keys(lifts || {}).forEach(function (d) {
      if (before && d >= before) return;
      var sets = lifts[d].ex && lifts[d].ex[exId];
      if (!sets) return;
      var real = sets.filter(function (s) { return s && s.r > 0; });
      if (real.length && (!best || d > best.date)) {
        var rir = lifts[d].rir ? lifts[d].rir[exId] : null;
        best = { date: d, sets: real, rir: rir === undefined ? null : rir };
      }
    });
    return best;
  }

  // Weight to load today. Returns { weight, why } or null when the exercise has no tracked load.
  // breakEnd: the date vacation mode was switched off, if the break was long enough to need a restart.
  function targetFor(ex, week, lifts, date, breakEnd) {
    var last = lastEntry(lifts, ex.id, date);
    if (ex.ramp && week < 1) return { weight: ex.ramp[0], why: 'Week 1 starting weight' };
    if (ex.ramp && week <= 3) {
      return { weight: ex.ramp[week - 1], why: 'Ramp-back week ' + week };
    }
    if (!last) {
      if (ex.ramp) return { weight: ex.ramp[2], why: 'Your logged weight' };
      return null;
    }
    var top = 0;
    last.sets.forEach(function (s) { if (s.w > top) top = s.w; });
    if (!top) return null;
    if (ex.step && date && (daysBetween(last.date, date) >= 13 || (breakEnd && last.date < breakEnd))) {
      var unit = ex.step < 5 ? 2.5 : 5;
      return { weight: Math.round(top * 0.9 / unit) * unit, why: 'Back after a break: 90% of ' + top + ' lb' };
    }
    if (isDeload(week)) return { weight: top, why: 'Deload: same weight, half the sets' };
    var work = last.sets.filter(function (s) { return s.w === top; });
    var hitAll = ex.hi && work.length >= ex.sets && work.every(function (s) { return s.r >= ex.hi; });
    if (hitAll && ex.step && last.rir === 0) return { weight: top, why: 'All sets hit ' + ex.hi + ' but with nothing left: repeat it' };
    if (hitAll && ex.step) return { weight: top + ex.step, why: 'All sets hit ' + ex.hi + ' last time: add ' + ex.step + ' lb' };
    return { weight: top, why: 'Same as last time until every set reaches ' + (ex.hi || 'the top') };
  }

  function setsFor(ex, week) { return isDeload(week) ? Math.max(1, Math.ceil(ex.sets / 2)) : ex.sets; }

  function topSet(sets) {
    var best = null;
    sets.forEach(function (x) { if (x.r > 0 && (!best || x.w > best.w || (x.w === best.w && x.r > best.r))) best = x; });
    return best;
  }
  // Everything since the plan began, for the overall screen.
  function overall(S, date) {
    var dks = Object.keys(S.days).filter(function (d) { return S.days[d].weight > 0 && d <= date; }).sort();
    var o = { weighIns: dks.length, first: null, last: null, weeks: 0, perWeek: null, sessions: 0, lifts: [], checks: null };
    if (dks.length) {
      var f = [], l = [], d0 = dks[0], d1 = dks[dks.length - 1];
      dks.forEach(function (d) { if (daysBetween(d0, d) < 7) f.push(+S.days[d].weight); if (daysBetween(d, d1) < 7) l.push(+S.days[d].weight); });
      o.first = mean(f); o.last = mean(l); o.firstDate = d0; o.lastDate = d1;
      o.weeks = daysBetween(d0, d1) / 7;
      if (o.weeks >= 1) o.perWeek = (o.first - o.last) / o.weeks;
    }
    o.sessions = Object.keys(S.lifts).filter(function (d) { return d <= date; }).length;
    var seen = {};
    Object.keys(SESSIONS).forEach(function (k) {
      exAll(k).forEach(function (ex) {
        if (seen[ex.id] || (kindOf(ex) !== 'load' && kindOf(ex) !== 'timeload')) return; seen[ex.id] = 1;
        var h = history(S.lifts, ex.id, date);
        if (h.length) o.lifts.push({ ex: ex, first: topSet(h[0].sets), last: topSet(h[h.length - 1].sets), n: h.length, firstDate: h[0].date, lastDate: h[h.length - 1].date });
      });
    });
    var cks = Object.keys(S.checks).filter(function (d) { return d <= date; }).sort();
    if (cks.length) {
      // first and latest value of each measure, so a partial check-in does not blank the rest
      var first = {}, last = {};
      ['waist', 'navel', 'shoulders', 'bf', 'ffm'].forEach(function (f) {
        cks.forEach(function (d) { var v = S.checks[d][f]; if (v > 0) { if (first[f] === undefined) first[f] = v; last[f] = v; } });
      });
      o.checks = { first: first, last: last, firstDate: cks[0], lastDate: cks[cks.length - 1], n: cks.length };
    }
    return o;
  }
  function mean(a) { return a.length ? a.reduce(function (x, y) { return x + y; }, 0) / a.length : null; }

  // Average of logged weights in the 7 days ending on `end` (inclusive).
  function weekAvg(days, end) {
    var w = [];
    for (var i = 0; i < 7; i++) {
      var d = days[addDays(end, -i)];
      if (d && d.weight > 0) w.push(+d.weight);
    }
    return { avg: mean(w), n: w.length };
  }

  // Loss per week: previous 7-day average minus the latest 7-day average. Needs 3+ weigh-ins in each.
  function rate(days, end) {
    var a = weekAvg(days, end), b = weekAvg(days, addDays(end, -7));
    if (a.n < 3 || b.n < 3) return null;
    return b.avg - a.avg;
  }

  function ratio(shoulders, waist) { return shoulders > 0 && waist > 0 ? shoulders / waist : null; }

  // US Navy tape estimate for men, inches.
  function navyBf(navel, neck, height) {
    if (!(navel > 0) || !(neck > 0) || navel <= neck) return null;
    return 86.010 * Math.log10(navel - neck) - 70.041 * Math.log10(height) + 36.76;
  }

  function verdict(r) {
    if (r === null) return 'Not enough weigh-ins yet. Three in each of the last two weeks are needed.';
    if (r > PLAN.rate.high) return 'Losing faster than 1.5 lb a week. If this repeats next week, eat 2,100 every day.';
    if (r < 0.25) return 'Little or no loss this week. If it lasts past 10 days, add steps before cutting food.';
    if (r < PLAN.rate.low) return 'A little slower than planned. Check steps first.';
    return 'On pace.';
  }

  // Cooked weight per raw weight. Starting guesses, replaced by the user's own numbers after a cook.
  var YIELD = { beef: 0.72, thigh: 0.75, rice: 2.84 };
  function portionTarget(kind, days, yieldFactor) {
    var bt = batch(days)[kind];
    return bt.raw * (yieldFactor || YIELD[kind]) / bt.portions;
  }
  // After filling every box to the target: what was left in the pot (positive) or missing (negative).
  function calibrate(kind, days, target, leftover) {
    var bt = batch(days)[kind], total = bt.portions * target + leftover;
    return { total: total, portion: total / bt.portions, perBox: leftover / bt.portions, yieldFactor: total / bt.raw };
  }
  function batch(days) {
    var out = {};
    ['beef', 'thigh', 'rice'].forEach(function (k) {
      out[k] = { raw: PLAN.rawPerDay[k] * days, portions: PLAN.portionsPerDay[k] * days };
    });
    var oilPer = 0; MEALS.train.forEach(function (m) { oilPer += m.items.oil || 0; });
    out.oilTbsp = oilPer * days;
    return out;
  }

  var api = {
    PLAN: PLAN, MEALS: MEALS, SESSIONS: SESSIONS,
    iso: iso, parse: parse, addDays: addDays, daysBetween: daysBetween, dayKey: dayKey,
    isTrainingDay: isTrainingDay, weekNumber: weekNumber, isDeload: isDeload,
    macros: macros, dayTotals: dayTotals, lastEntry: lastEntry, targetFor: targetFor, setsFor: setsFor,
    kindOf: kindOf, holdFor: holdFor, splitHold: splitHold, exList: exList, exAll: exAll, overall: overall, topSet: topSet,
    FOOD_DEFAULTS: FOOD_DEFAULTS, foodConfig: foodConfig, setFood: setFood,
    KG: KG, platesFor: platesFor, platesNear: platesNear, parseList: parseList,
    GUIDE: GUIDE, FILM_GENERAL: FILM_GENERAL, guideFor: guideFor, restFor: restFor, warmups: warmups, plates: plates, flags: flags, history: history,
    YIELD: YIELD, portionTarget: portionTarget, calibrate: calibrate,
    weekAvg: weekAvg, rate: rate, ratio: ratio, navyBf: navyBf, verdict: verdict, batch: batch, mean: mean
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Plan = api;
})(this);
