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
      rest: { kcal: 1950, p: 170, f: 80, c: 137.5 }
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
      { id: 'pallof', name: 'Pallof hold', sets: 3, note: '20 to 30 seconds' }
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
      { id: 'carry', name: 'Suitcase carry or side plank', sets: 3 }
    ] }
  };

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
      if (real.length && (!best || d > best.date)) best = { date: d, sets: real };
    });
    return best;
  }

  // Weight to load today. Returns { weight, why } or null when the exercise has no tracked load.
  function targetFor(ex, week, lifts, date) {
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
    if (isDeload(week)) return { weight: top, why: 'Deload: same weight, half the sets' };
    var work = last.sets.filter(function (s) { return s.w === top; });
    var hitAll = ex.hi && work.length >= ex.sets && work.every(function (s) { return s.r >= ex.hi; });
    if (hitAll && ex.step) return { weight: top + ex.step, why: 'All sets hit ' + ex.hi + ' last time: add ' + ex.step + ' lb' };
    return { weight: top, why: 'Same as last time until every set reaches ' + (ex.hi || 'the top') };
  }

  function setsFor(ex, week) { return isDeload(week) ? Math.max(1, Math.ceil(ex.sets / 2)) : ex.sets; }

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

  function batch(days) {
    var out = {};
    ['beef', 'thigh', 'rice'].forEach(function (k) {
      out[k] = { raw: PLAN.rawPerDay[k] * days, portions: PLAN.portionsPerDay[k] * days };
    });
    out.oilTbsp = 2 * days;
    return out;
  }

  var api = {
    PLAN: PLAN, MEALS: MEALS, SESSIONS: SESSIONS,
    iso: iso, parse: parse, addDays: addDays, daysBetween: daysBetween, dayKey: dayKey,
    isTrainingDay: isTrainingDay, weekNumber: weekNumber, isDeload: isDeload,
    macros: macros, dayTotals: dayTotals, lastEntry: lastEntry, targetFor: targetFor, setsFor: setsFor,
    weekAvg: weekAvg, rate: rate, ratio: ratio, navyBf: navyBf, verdict: verdict, batch: batch, mean: mean
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Plan = api;
})(this);
