var P = require('./logic.js'), assert = require('assert');
function near(a, b, t) { assert.ok(Math.abs(a - b) <= (t || 0.06), a + ' vs ' + b); }
// daily totals match the saved plan
var all = { m1: 1, m2: 1, m3: 1, m4: 1 };
var tr = P.dayTotals('train', all, []), re = P.dayTotals('rest', all, []);
near(tr.p, 170.06); near(tr.c, 174.86); near(tr.f, 79.92); near(tr.kcal, 2099, 1);
near(re.p, 167.77); near(re.c, 140.91); near(re.f, 79.53); near(re.kcal, 1950.5, 1);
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
assert.equal(P.targetFor(inc, 6, hit, '2027-02-08').weight, 135); assert.equal(P.setsFor(inc, 6), 2); assert.equal(P.setsFor(inc, 5), 4);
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
var b = P.batch(7); assert.equal(b.beef.raw, 2695); assert.equal(b.beef.portions, 14); assert.equal(b.thigh.raw, 2030); assert.equal(b.rice.raw, 1155); assert.equal(b.rice.portions, 21);
console.log('all checks passed');
