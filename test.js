var P = require('./logic.js'), assert = require('assert');
function near(a, b, t) { assert.ok(Math.abs(a - b) <= (t || 0.06), a + ' vs ' + b); }
// daily totals match the saved plan
var all = { m1: 1, m2: 1, m3: 1, m4: 1 };
var tr = P.dayTotals('train', all, []), re = P.dayTotals('rest', all, []);
near(tr.p, 172.57); near(tr.c, 174.87); near(tr.f, 79.76); near(tr.kcal, 2107.6, 1);
near(re.p, 170.28); near(re.c, 140.92); near(re.f, 79.37); near(re.kcal, 1959.1, 1);
// off-plan item adds in
near(P.dayTotals('train', {}, [{ p: 10, c: 20, f: 5 }]).kcal, 165);
// calendar
assert.equal(P.weekNumber('2027-01-04'), 1); assert.equal(P.weekNumber('2027-01-10'), 1);
assert.equal(P.weekNumber('2027-01-11'), 2); assert.equal(P.weekNumber('2027-01-03'), 0);
assert.equal(P.weekNumber('2027-02-08'), 6); assert.equal(P.weekNumber('2027-03-22'), 12);
assert.ok(P.isDeload(6) && P.isDeload(12) && !P.isDeload(5));
assert.equal(P.dayKey('2027-01-04'), 'mon'); assert.ok(!P.isTrainingDay('2027-01-06')); assert.ok(P.isTrainingDay('2027-01-09'));
// ramp
var inc = P.SESSIONS.mon.ex[0];
assert.equal(P.targetFor(inc, 1, {}, '2027-01-04').weight, 115);
assert.equal(P.targetFor(inc, 2, {}, '2027-01-11').weight, 125);
assert.equal(P.targetFor(inc, 3, {}, '2027-01-18').weight, 135);
assert.equal(P.targetFor(inc, 0, {}, '2027-01-01').weight, 115);
// progression after ramp
var hit = { '2027-01-18': { session: 'mon', ex: { incline_mon: [{ w: 135, r: 8 }, { w: 135, r: 8 }, { w: 135, r: 8 }, { w: 135, r: 8 }] } } };
assert.equal(P.targetFor(inc, 4, hit, '2027-01-25').weight, 140);
var miss = { '2027-01-18': { session: 'mon', ex: { incline_mon: [{ w: 135, r: 8 }, { w: 135, r: 8 }, { w: 135, r: 7 }, { w: 135, r: 6 }] } } };
assert.equal(P.targetFor(inc, 4, miss, '2027-01-25').weight, 135);
// deload holds weight and halves sets even after a full hit
var hit5 = { '2027-02-01': hit['2027-01-18'] };
assert.equal(P.targetFor(inc, 6, hit5, '2027-02-08').weight, 135); assert.equal(P.setsFor(inc, 6), 2); assert.equal(P.setsFor(inc, 5), 4);
// same-day entry is not treated as "last time"
assert.equal(P.lastEntry(hit, 'incline_mon', '2027-01-18'), null);
// no tracked load for bodyweight work with no history
assert.equal(P.targetFor(P.SESSIONS.mon.ex[2], 4, {}, '2027-01-25'), null);
// trend
var days = {}; for (var i = 0; i < 14; i++) days[P.addDays('2027-01-17', -i)] = { weight: 170 - (13 - i) * 0.17 };
near(P.rate(days, '2027-01-17'), 1.19, 0.01);
assert.equal(P.rate({ '2027-01-17': { weight: 170 } }, '2027-01-17'), null);
// tape
near(P.ratio(48.5, 32.5), 1.4923, 0.001); near(P.navyBf(34, 16, 71), 15.06, 0.02);
// batch
var b = P.batch(7); assert.equal(b.beef.raw, 2695); assert.equal(b.beef.portions, 14); assert.equal(b.thigh.raw, 2240); assert.equal(b.oilTbsp, 7); assert.equal(b.rice.raw, 1155); assert.equal(b.rice.portions, 21);

// every exercise has a cue and filming note
Object.keys(P.SESSIONS).forEach(function (k) { P.exAll(k).forEach(function (ex) { var g = P.guideFor(ex); assert.ok(g.cue && g.film, 'guide missing for ' + ex.id); }); });
// warm-ups and plates
assert.deepEqual(P.warmups(135), [{ w: 45, r: 10 }, { w: 70, r: 5 }, { w: 95, r: 3 }, { w: 115, r: 1 }]);
assert.deepEqual(P.warmups(65), [{ w: 45, r: 10 }, { w: 55, r: 1 }]);
assert.deepEqual(P.plates(135), [45]); assert.deepEqual(P.plates(115), [35]); assert.deepEqual(P.plates(125), [35, 5]);
assert.deepEqual(P.plates(65), [10]); assert.deepEqual(P.plates(45), []); assert.equal(P.plates(47), null);
assert.equal(P.restFor(inc), 150); assert.equal(P.restFor(P.SESSIONS.mon.ex[5]), 75);
// effort: top of range with nothing left repeats the weight
var grind = JSON.parse(JSON.stringify(hit)); grind['2027-01-18'].rir = { incline_mon: 0 };
assert.equal(P.targetFor(inc, 4, grind, '2027-01-25').weight, 135);
grind['2027-01-18'].rir = { incline_mon: 2 }; assert.equal(P.targetFor(inc, 4, grind, '2027-01-25').weight, 140);
// restart after a break: 90%, rounded to 5
assert.equal(P.targetFor(inc, 5, hit, '2027-02-01').weight, 120);
assert.equal(P.targetFor(inc, 4, hit, '2027-01-30').weight, 140);
// flags
function wdays(end, n, fn) { var o = {}; for (var j = 0; j < n; j++) o[P.addDays(end, -j)] = { weight: fn(j) }; return o; }
var fast = { start: '2027-01-04', lifts: {}, days: wdays('2027-02-07', 21, function (j) { return 160 + j * 0.3; }) };
assert.ok(P.flags(fast, '2027-02-07').some(function (f) { return /1\.5 lb/.test(f.text); }));
var flat = { start: '2027-01-04', lifts: {}, days: wdays('2027-02-07', 21, function () { return 165; }) };
assert.ok(P.flags(flat, '2027-02-07').some(function (f) { return /10 days/.test(f.text); }));
var okp = { start: '2027-01-04', lifts: {}, days: wdays('2027-02-07', 21, function (j) { return 160 + j * 0.17; }) };
assert.equal(P.flags(okp, '2027-02-07').length, 0);
function L(w, r) { return { session: 'mon', ex: { incline_mon: [{ w: w, r: r }, { w: w, r: r }] } }; }
var drop = { start: '2027-01-04', days: {}, lifts: { '2027-01-25': L(135, 8), '2027-02-01': L(135, 7), '2027-02-08': L(135, 6) } };
assert.ok(P.flags(drop, '2027-02-08').some(function (f) { return /Incline/.test(f.text); }));
assert.equal(P.flags({ start: '2027-01-04', days: {}, lifts: {} }, '2027-01-05').length, 0);

// generic plates: barbell in lb, dumbbell in kg
assert.deepEqual(P.platesFor(125, 45, [45, 35, 25, 10, 5, 2.5]), [35, 5]);
assert.deepEqual(P.platesFor(9.5, 2, [2.5, 1.25, 0.5]), [2.5, 1.25]);
assert.deepEqual(P.platesNear(10, 2, [2.5, 1.25]), { plates: [2.5, 1.25], total: 9.5 });
assert.equal(P.platesFor(10, 2, [2.5]), null); assert.equal(P.platesFor(1, 2, [2.5]), null);
assert.deepEqual(P.parseList('2.5, 1.25 0.5'), [2.5, 1.25, 0.5]); assert.deepEqual(P.parseList(''), []);
assert.ok(P.guideFor(P.SESSIONS.mon.ex[5]).db && P.guideFor(P.SESSIONS.tue.ex[3]).ez);

// vacation: maintenance target, flags off, 90% restart for lifts not done since the break
near(P.PLAN.targets.vac.p * 4 + P.PLAN.targets.vac.c * 4 + P.PLAN.targets.vac.f * 9, 2390, 0.01);
fast.vacation = { on: true, since: '2027-02-01' }; assert.equal(P.flags(fast, '2027-02-07').length, 0); delete fast.vacation;
fast.days['2027-02-01'].type = 'vac'; assert.equal(P.flags(fast, '2027-02-07').length, 0); delete fast.days['2027-02-01'].type;
assert.equal(P.targetFor(inc, 4, hit, '2027-01-26', '2027-01-25').weight, 120);
assert.equal(P.targetFor(inc, 4, hit, '2027-01-26', '2027-01-10').weight, 140);

// logging kinds
assert.equal(P.kindOf(P.SESSIONS.mon.ex[8]), 'time'); assert.equal(P.holdFor(P.SESSIONS.mon.ex[8]), 30);
assert.equal(P.kindOf(P.SESSIONS.mon.ex[2]), 'reps'); assert.equal(P.kindOf(inc), 'load'); assert.equal(P.kindOf(P.SESSIONS.mon.ex[5]), 'load');
// overall
var ov = P.overall({ start: '2027-01-04', checks: { '2027-01-04': { waist: 32.5 }, '2027-02-01': { waist: 31.5 } },
  days: wdays('2027-02-07', 35, function (j) { return 164 + j * 0.2; }),
  lifts: { '2027-01-04': L(115, 8), '2027-02-01': L(135, 7) } }, '2027-02-07');
assert.equal(ov.weighIns, 35); near(ov.first, 170.2, 0.01); near(ov.last, 164.6, 0.01); near(ov.perWeek, 5.6 / (34 / 7), 0.01);
assert.equal(ov.sessions, 2); assert.equal(ov.lifts[0].first.w, 115); assert.equal(ov.lifts[0].last.w, 135); assert.equal(ov.checks.n, 2); assert.equal(ov.checks.first.waist, 32.5); assert.equal(ov.checks.last.waist, 31.5);
var part = P.overall({ start: '2027-01-04', days: {}, lifts: {}, checks: { '2027-01-04': { waist: 32.5, shoulders: 48.5 }, '2027-01-11': { waist: 32 } } }, '2027-01-12');
assert.equal(part.checks.last.shoulders, 48.5); assert.equal(part.checks.last.waist, 32);
assert.equal(P.overall({ start: '2027-01-04', days: {}, lifts: {}, checks: {} }, '2027-01-05').weighIns, 0);

// either-or slot, weighted carry, split holds
var satD = P.exList('sat', {}), satC = P.exList('sat', { sat_core: 'carry' });
assert.equal(satD[6].id, 'side_plank'); assert.equal(satC[6].id, 'carry'); assert.equal(P.exAll('sat').length, 8); assert.equal(satD.length, 7);
assert.equal(P.kindOf(satD[6]), 'time'); assert.equal(P.kindOf(satC[6]), 'timeload'); assert.ok(P.splitHold(P.SESSIONS.mon.ex[8]) && !P.splitHold(satD[6]));
var cl = { '2027-01-09': { session: 'sat', ex: { carry: [{ w: 45, r: 30 }, { w: 45, r: 30 }, { w: 45, r: 30 }, { w: 45, r: 30 }] } } };
assert.equal(P.targetFor(satC[6], 4, cl, '2027-01-16').weight, 50);
cl['2027-01-09'].ex.carry[3].r = 24; assert.equal(P.targetFor(satC[6], 4, cl, '2027-01-16').weight, 45);
assert.equal(P.targetFor(satC[6], 4, {}, '2027-01-16'), null);
assert.equal(P.flags({ start: '2027-01-04', days: {}, lifts: { '2027-01-09': cl['2027-01-09'], '2027-01-16': cl['2027-01-09'], '2027-01-23': cl['2027-01-09'] } }, '2027-01-23').length, 0);

// portion targets and calibration
near(P.portionTarget('beef', 7), 138.6, 0.01); near(P.portionTarget('thigh', 7), 240, 0.01); near(P.portionTarget('rice', 7), 156.2, 0.01);
var cal = P.calibrate('beef', 7, 139, 70); near(cal.total, 2016, 0.01); near(cal.portion, 144, 0.01); near(cal.perBox, 5, 0.01); near(cal.yieldFactor, 2016 / 2695, 1e-6);
near(P.calibrate('beef', 7, 139, -42).portion, 136, 0.01); near(P.portionTarget('beef', 7, cal.yieldFactor), 144, 0.01);
near(P.portionTarget('beef', 4, cal.yieldFactor), 144, 0.01);

// custom food values: label entry changes totals, bad input falls back, reset restores
P.setFood({ per100: { thigh: [19.66, 0, 4.12], beef: [18.2, 0, 12.8], rice: 'x' }, raw: { thigh: 290 }, oil: { m1: 1, m4: 1 } });
var cu = P.dayTotals('train', all, []);
near(cu.p, 70.07 + 57.014 + 11.7645 + 21 + 1.29 + 2, 0.02); near(cu.f, 49.28 + 11.948 + 1.089 + 1 + 0.39 + 27, 0.02);
assert.equal(P.batch(7).thigh.raw, 2030); assert.equal(P.batch(7).oilTbsp, 14); assert.ok(/1 tbsp olive oil/.test(P.MEALS.train[0].name));
assert.equal(P.MEALS.vac, P.MEALS.train);
P.setFood(null); near(P.dayTotals('train', all, []).kcal, 2107.6, 1); assert.ok(!/olive/.test(P.MEALS.train[0].name)); assert.ok(/olive/.test(P.MEALS.train[3].name));
console.log('all checks passed');
