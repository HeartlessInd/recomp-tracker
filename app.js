/* Screens and storage. Plan rules live in logic.js. */
(function () {
  'use strict';
  var P = window.Plan;
  var KEY = 'recomp.v1';
  var view = document.getElementById('view');
  var toastEl = document.getElementById('toast');
  var tab = 'today';
  var liftDay = null;

  function blank() { return { v: 1, start: P.PLAN.start, days: {}, lifts: {}, checks: {}, portions: {}, units: {}, equip: { bar: 45, barPlates: '45, 35, 25, 10, 5, 2.5', ez: null, dbHandle: null, dbPlates: '' } }; }
  var memoryOnly = false;
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return blank();
      var d = JSON.parse(raw), b = blank(), k;
      for (k in b) if (d[k] === undefined) d[k] = b[k];
      return d;
    } catch (e) { memoryOnly = true; return blank(); }
  }
  var S = load();
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); memoryOnly = false; }
    catch (e) { memoryOnly = true; toast('Could not save on this phone. Use Backup in More.'); }
  }

  function today() { return P.iso(new Date()); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function num(v) { var n = parseFloat(v); return isNaN(n) ? null : n; }
  function fmt(n, d) { return n === null || n === undefined ? '–' : Number(n).toFixed(d === undefined ? 1 : d); }
  function nice(s) { return P.parse(s).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' }); }
  var toastTimer;
  function toast(msg) {
    toastEl.textContent = msg; toastEl.className = 'on';
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { toastEl.className = ''; }, 2600);
  }
  function day(d) {
    if (!S.days[d]) S.days[d] = { meals: {}, extra: [] };
    if (!S.days[d].meals) S.days[d].meals = {};
    if (!S.days[d].extra) S.days[d].extra = [];
    return S.days[d];
  }
  function vacOn() { return !!(S.vacation && S.vacation.on); }
  function dayType(d) {
    var x = S.days[d];
    if (d === today() && vacOn()) return 'vac';
    if (x && x.type && !(x.type === 'vac' && d === today())) return x.type;
    return P.isTrainingDay(d) ? 'train' : 'rest';
  }
  function phaseLine(d) {
    var w = P.weekNumber(d, S.start);
    if (w === 0) return 'Plan starts ' + nice(S.start);
    var s = 'Week ' + w + ' of the cut';
    if (w <= 3) s += ' · ramp-back';
    if (P.isDeload(w)) s += ' · deload week';
    if (vacOn() && d === today()) s += ' · vacation mode';
    return s;
  }

  function unitOf(ex) { return S.units[ex.id] || (P.guideFor(ex).db ? 'kg' : 'lb'); }
  function trim(n) { return String(Math.round(n * 100) / 100); }
  function toDisp(lb, unit, snap) {
    if (!lb) return '';
    if (unit !== 'kg') return trim(lb);
    var kg = lb / P.KG; return trim(snap ? Math.round(kg * 2) / 2 : kg);
  }
  function fromDisp(v, unit) { return unit === 'kg' ? v * P.KG : v; }
  // "125 lb = 56.7 kg", written from whichever unit the lift is set to.
  function convText(lb, unit) {
    if (!lb) return '';
    return unit === 'kg' ? trim(lb / P.KG) + ' kg = ' + (Math.round(lb * 10) / 10) + ' lb' : trim(lb) + ' lb = ' + (Math.round(lb / P.KG * 10) / 10) + ' kg';
  }
  function other(lb, unit) { return unit === 'kg' ? (Math.round(lb * 10) / 10) + ' lb' : (Math.round(lb / P.KG * 10) / 10) + ' kg'; }
  function loadText(target, base, sizes, unit, emptyWord) {
    var pl = P.platesFor(target, base, sizes);
    if (pl !== null) return pl.length ? pl.join(' + ') + ' ' + unit : emptyWord;
    if (target < base) return 'lighter than the ' + emptyWord.replace('nothing, ', '') + ' (' + base + ' ' + unit + ')';
    var n = P.platesNear(target, base, sizes);
    return 'cannot be made exactly. Closest under it: ' + (n.plates.length ? n.plates.join(' + ') + ' ' + unit : emptyWord) + ' = ' + n.total + ' ' + unit;
  }
  function plateLine(ex, lb) {
    var g = P.guideFor(ex), e = S.equip, pl;
    if (!lb) return '';
    if (g.bar) {
      return 'Each side of the ' + (e.bar || 45) + ' lb bar: ' + loadText(Math.round(lb * 100) / 100, e.bar || 45, P.parseList(e.barPlates), 'lb', 'nothing, empty bar');
    }
    if (g.ez) {
      if (!e.ez) return 'Add your EZ-bar weight in More to see plates.';
      return 'Each side of the ' + e.ez + ' lb EZ-bar: ' + loadText(Math.round(lb * 100) / 100, e.ez, P.parseList(e.barPlates), 'lb', 'nothing, empty bar');
    }
    if (g.db) {
      if (!e.dbHandle || !P.parseList(e.dbPlates).length) return 'Add your dumbbell handle and plates in More to see what to load.';
      return 'Each end of each dumbbell: ' + loadText(Math.round(lb / P.KG * 100) / 100, e.dbHandle, P.parseList(e.dbPlates), 'kg', 'nothing, bare handle');
    }
    return '';
  }

  // One group per line: "5:00 am = Creatine, Zinc 25 mg". A line with no "=" is an untimed list.
  function suppList() {
    var out = [];
    String(S.supps === undefined ? 'Creatine' : S.supps).split(/[\n;]+/).forEach(function (line) {
      var i = line.indexOf('='), group = i === -1 ? '' : line.slice(0, i).trim(), rest = i === -1 ? line : line.slice(i + 1);
      rest.split(',').forEach(function (t) {
        var name = t.trim();
        if (name) out.push({ name: name, group: group, key: group ? group + ' | ' + name : name });
      });
    });
    return out;
  }
  function suppNote(name, d) {
    if (!/^creatine$/i.test(name)) return '';
    return P.weekNumber(d, S.start) <= 1 ? '20 g a day this week: 5 g with each of your four meals' : '10 g';
  }
  function doBackup(box) { S.lastBackup = today(); save(); copyText(JSON.stringify(S), box); }
  function flagsHtml(d) {
    return P.flags(S, d).map(function (f) { return '<div class="card flag ' + f.level + '">' + esc(f.text) + '</div>'; }).join('');
  }

  /* ---------- Today ---------- */
  function renderToday() {
    var d = today(), x = day(d), type = dayType(d), tg = P.PLAN.targets[type];
    var h = '<h1>' + esc(nice(d)) + '</h1><div class="sub">' + esc(phaseLine(d)) + '</div>';
    h += flagsHtml(d);
    if (memoryOnly) h += '<div class="card bad">This phone is not saving data. Add the app to your Home Screen and open it from there.</div>';

    var hasData = Object.keys(S.days).length > 3 || Object.keys(S.lifts).length > 0;
    if (hasData && (!S.lastBackup || P.daysBetween(S.lastBackup, d) >= 7)) {
      h += '<div class="card flag"><p>' + (S.lastBackup ? 'Last backup was ' + P.daysBetween(S.lastBackup, d) + ' days ago.' : 'You have not backed up yet.') + ' Your data lives only on this phone.</p><button type="button" class="ghost" id="nudge-backup">Copy backup now</button></div>';
    }
    if (type === 'vac') {
      if (x.type !== 'vac') { x.type = 'vac'; save(); }
      h += '<div class="card flag"><b>Vacation mode</b><p style="margin:6px 0 0">Maintenance: about 2,390 kcal. Protein first, keep walking, two band or bodyweight sessions if convenient. Switch it off in More when you are home.</p></div>';
    } else {
      h += '<div class="card"><h2>Day type</h2><div class="row">' +
        '<button type="button" class="' + (type === 'train' ? '' : 'ghost') + '" data-type="train">Training · 2,100</button>' +
        '<button type="button" class="' + (type === 'rest' ? '' : 'ghost') + '" data-type="rest">Rest · 1,950</button></div></div>';
    }

    h += '<div class="card"><h2>Body</h2><div class="row">' +
      '<div><label for="f-weight">Weight (lb)</label><input id="f-weight" inputmode="decimal" value="' + (x.weight || '') + '"></div>' +
      '<div><label for="f-steps">Steps</label><input id="f-steps" inputmode="numeric" value="' + (x.steps || '') + '"></div></div>' +
      '<div class="row" style="margin-top:10px">' +
      '<div><label for="f-sh">Sleep hours</label><input id="f-sh" inputmode="numeric" value="' + (x.sleepH === undefined || x.sleepH === null ? '' : x.sleepH) + '"></div>' +
      '<div><label for="f-sm">Sleep minutes</label><input id="f-sm" inputmode="numeric" value="' + (x.sleepM === undefined || x.sleepM === null ? '' : x.sleepM) + '"></div></div></div>';

    var supps = suppList();
    function takeWith(time) {
      var names = supps.filter(function (q) { return q.group && q.group.toLowerCase().indexOf(time.toLowerCase()) === 0; }).map(function (q) { return q.name; });
      return names.length ? '<small style="display:block;color:var(--warn)">Take: ' + esc(names.join(', ')) + '</small>' : '';
    }
    h += '<div class="card"><h2>Meals</h2>';
    P.MEALS[type].forEach(function (m) {
      var mm = P.macros(m.items), on = !!x.meals[m.id];
      h += '<div class="meal"><button type="button" class="tick' + (on ? ' on' : '') + '" data-meal="' + m.id + '" aria-pressed="' + on + '" aria-label="' + esc(m.name) + '">✓</button>' +
        '<div><b>' + esc(m.name) + '</b><small>' + esc(m.time) + ' · ' + fmt(mm.p) + ' P · ' + fmt(mm.c) + ' C · ' + fmt(mm.f) + ' F · ' + fmt(mm.kcal, 0) + ' kcal</small>' + takeWith(m.time) + '</div></div>';
    });
    var pw = S.portions || {};
    if (pw.beef || pw.thigh || pw.rice) {
      h += '<p class="dim" style="margin-top:8px">Your cooked portions: beef ' + fmt(pw.beef, 0) + ' g · thigh ' + fmt(pw.thigh, 0) + ' g · rice ' + fmt(pw.rice, 0) + ' g</p>';
    }
    h += '</div>';

    if (supps.length) {
      if (!x.supps) x.supps = {};
      h += '<div class="card"><h2>Supplements</h2>';
      var lastGroup = null;
      supps.forEach(function (q, i) {
        var on = !!x.supps[q.key], note = suppNote(q.name, d);
        if (q.group && q.group !== lastGroup) h += '<div class="grp">' + esc(q.group) + '</div>';
        lastGroup = q.group;
        h += '<div class="meal"><button type="button" class="tick' + (on ? ' on' : '') + '" data-supp="' + i + '" aria-pressed="' + on + '" aria-label="' + esc(q.name) + '">✓</button><div><b>' + esc(q.name) + '</b>' + (note ? '<small>' + note + '</small>' : '') + '</div></div>';
      });
      h += '</div>';
    }
    h += '<div class="card"><h2>Off plan</h2><div id="extras"></div>' +
      '<label for="e-name">Food</label><input id="e-name" placeholder="What you ate">' +
      '<div class="row" style="margin-top:8px"><div><label for="e-p">Protein g</label><input id="e-p" inputmode="decimal"></div>' +
      '<div><label for="e-c">Carbs g</label><input id="e-c" inputmode="decimal"></div>' +
      '<div><label for="e-f">Fat g</label><input id="e-f" inputmode="decimal"></div></div>' +
      '<button type="button" class="ghost" id="e-add" style="margin-top:10px">Add item</button></div>';

    h += '<div class="card"><h2>Totals</h2><div id="totals"></div></div>';
    h += '<button type="button" class="ghost" id="send-today">Send to Claude</button>';
    view.innerHTML = h;
    document.getElementById('send-today').onclick = function () { renderSend({ back: 'today' }); };
    drawExtras(); drawTotals();

    bindInput('f-weight', function (v) { x.weight = num(v); });
    bindInput('f-steps', function (v) { x.steps = num(v); });
    bindInput('f-sh', function (v) { x.sleepH = num(v); });
    bindInput('f-sm', function (v) { x.sleepM = num(v); });
    each('[data-type]', function (b) { b.onclick = function () { x.type = b.getAttribute('data-type'); save(); renderToday(); }; });
    each('[data-supp]', function (b) {
      b.onclick = function () {
        var n = supps[+b.getAttribute('data-supp')].key; x.supps[n] = !x.supps[n]; save();
        b.className = 'tick' + (x.supps[n] ? ' on' : ''); b.setAttribute('aria-pressed', !!x.supps[n]);
      };
    });
    var nb = document.getElementById('nudge-backup');
    if (nb) nb.onclick = function () { doBackup(null); renderToday(); };
    each('[data-meal]', function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-meal'); x.meals[id] = !x.meals[id]; save();
        b.className = 'tick' + (x.meals[id] ? ' on' : ''); b.setAttribute('aria-pressed', !!x.meals[id]); drawTotals();
      };
    });
    document.getElementById('e-add').onclick = function () {
      var name = document.getElementById('e-name').value.trim();
      var p = num(document.getElementById('e-p').value) || 0, c = num(document.getElementById('e-c').value) || 0, f = num(document.getElementById('e-f').value) || 0;
      if (!name && !p && !c && !f) { toast('Enter a food or its macros first'); return; }
      x.extra.push({ name: name || 'Item', p: p, c: c, f: f }); save();
      ['e-name', 'e-p', 'e-c', 'e-f'].forEach(function (i) { document.getElementById(i).value = ''; });
      drawExtras(); drawTotals();
    };

    function drawExtras() {
      var el = document.getElementById('extras'), s = '';
      x.extra.forEach(function (e, i) {
        s += '<div class="meal"><div><b>' + esc(e.name) + '</b><small>' + fmt(e.p) + ' P · ' + fmt(e.c) + ' C · ' + fmt(e.f) + ' F · ' + fmt(e.p * 4 + e.c * 4 + e.f * 9, 0) + ' kcal</small></div>' +
          '<button type="button" class="ghost small" style="flex:0 0 auto" data-del="' + i + '">Remove</button></div>';
      });
      el.innerHTML = s;
      each('[data-del]', function (b) { b.onclick = function () { x.extra.splice(+b.getAttribute('data-del'), 1); save(); drawExtras(); drawTotals(); }; });
    }
    function drawTotals() {
      var t = P.dayTotals(type, x.meals, x.extra), s = '';
      [['Calories', t.kcal, tg.kcal, 0, ''], ['Protein', t.p, tg.p, 1, ' g'], ['Carbs', t.c, tg.c, 1, ' g'], ['Fat', t.f, tg.f, 1, ' g']].forEach(function (r) {
        var pct = Math.min(100, Math.round(r[1] / r[2] * 100));
        s += '<div class="stat"><span>' + r[0] + '</span><b>' + fmt(r[1], r[3]) + ' / ' + r[2] + r[4] + '</b></div><div class="bar"><i style="width:' + pct + '%"></i></div>';
      });
      var st = x.steps || 0;
      s += '<div class="stat"><span>Steps</span><b class="' + (st >= P.PLAN.stepsTarget ? 'ok' : st >= P.PLAN.stepsFloor ? 'warn' : '') + '">' + (st ? st.toLocaleString() : '–') + ' / 12,000</b></div>';
      document.getElementById('totals').innerHTML = s;
    }
  }

  /* ---------- Lift ---------- */
  function renderLift() {
    var d = today(), wk = P.weekNumber(d, S.start);
    if (!liftDay) liftDay = P.SESSIONS[P.dayKey(d)] ? P.dayKey(d) : 'mon';
    var ses = P.SESSIONS[liftDay];
    var saved = S.lifts[d] && S.lifts[d].session === liftDay ? S.lifts[d] : null;
    var h = '<h1>Lift</h1><div class="sub">' + esc(phaseLine(d)) + '</div>';
    h += '<div class="card"><label for="ses">Session</label><select id="ses">';
    Object.keys(P.SESSIONS).forEach(function (k) { h += '<option value="' + k + '"' + (k === liftDay ? ' selected' : '') + '>' + esc(P.SESSIONS[k].name) + '</option>'; });
    h += '</select>';
    if (P.isDeload(wk)) h += '<p class="warn" style="margin:10px 0 0">Deload week: half the sets, same weights.</p>';
    if (wk >= 1 && wk <= 3) h += '<p class="dim" style="margin:10px 0 0">Warm up first, then every working set at the target weight. Stop about three reps short of failure.</p>';
    h += '</div><div class="card">';
    ses.ex.forEach(function (ex, xi) {
      var n = P.setsFor(ex, wk), tgt = P.targetFor(ex, wk, S.lifts, d, S.breakEnd), last = P.lastEntry(S.lifts, ex.id, d);
      var range = ex.lo ? (ex.lo === ex.hi ? ex.lo : ex.lo + '–' + ex.hi) + ' reps' : '';
      h += '<div class="ex"><h3>' + esc(ex.name) + '</h3><div class="dim">' + n + ' sets' + (range ? ' × ' + range : '') + (ex.note ? ' · ' + esc(ex.note) : '') + '</div>';
      var unit = unitOf(ex), sv0 = saved && saved.ex[ex.id] && saved.ex[ex.id][0];
      if (tgt) h += '<div class="target">Load ' + toDisp(tgt.weight, unit, true) + ' ' + unit + ' (' + other(unit === 'kg' ? Math.round(tgt.weight / P.KG * 2) / 2 * P.KG : tgt.weight, unit) + ') · ' + esc(tgt.why) + '</div>';
      if (last) h += '<div class="dim" style="margin-bottom:8px">Last (' + esc(last.date.slice(5)) + '): ' + setsLine(last.sets, unit) + (last.rir !== null ? ' · ' + (last.rir >= 4 ? '4+' : last.rir) + ' left' : '') + '</div>';
      var g = P.guideFor(ex), det = '', firstLb = sv0 && sv0.w ? sv0.w : (tgt ? tgt.weight : 0);
      if (g.bar || g.ez || g.db) h += '<div class="plates"><div id="cv-' + xi + '">' + esc(convText(firstLb, unit)) + '</div><div id="pl-' + xi + '">' + esc(plateLine(ex, firstLb) || 'Enter a weight in set 1 to see what to load.') + '</div></div>';
      else h += '<div class="dim" id="cv-' + xi + '" style="margin-bottom:6px">' + esc(convText(firstLb, unit)) + '</div>';
      if (g.bar && tgt) {
        var wu = P.warmups(tgt.weight);
        if (wu.length) det += '<p><b>Warm-up:</b> ' + wu.map(function (u) { return toDisp(u.w, unit, true) + ' ' + unit + ' × ' + u.r; }).join(', ') + '</p>';
      }
      if (g.cue) det += '<p><b>Cues:</b> ' + esc(g.cue) + '</p>';
      det += '<p><b>Rest:</b> ' + (P.restFor(ex) === 150 ? '2 to 3 minutes' : '60 to 90 seconds') + '</p>';
      h += '<details><summary>Warm-up and cues</summary>' + det + '</details>';
      h += '<div class="sets"><span></span><button type="button" class="ghost small unit" data-unit="' + xi + '" aria-label="' + esc(ex.name) + ' unit, now ' + unit + '">' + unit + ' · change</button><span>reps</span>';
      for (var i = 0; i < n; i++) {
        var sv = saved && saved.ex[ex.id] && saved.ex[ex.id][i];
        var w = sv && sv.w ? toDisp(sv.w, unit) : (tgt ? toDisp(tgt.weight, unit, true) : '');
        h += '<span>' + (i + 1) + '</span><input inputmode="decimal" aria-label="' + esc(ex.name) + ' set ' + (i + 1) + ' weight" data-x="' + xi + '" data-s="' + i + '" data-k="w" value="' + w + '">' +
          '<input inputmode="numeric" aria-label="' + esc(ex.name) + ' set ' + (i + 1) + ' reps" data-x="' + xi + '" data-s="' + i + '" data-k="r" value="' + (sv && sv.r ? sv.r : '') + '">';
      }
      h += '</div>';
      if (ex.step) {
        var sr = saved && saved.rir ? saved.rir[ex.id] : null;
        h += '<label for="rir-' + xi + '" style="margin-top:10px">Reps you had left on the last set</label><select id="rir-' + xi + '" data-rir="' + xi + '"><option value="">Not logged</option>';
        [[0, '0: nothing left'], [1, '1'], [2, '2'], [3, '3'], [4, '4 or more']].forEach(function (o) { h += '<option value="' + o[0] + '"' + (sr === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; });
        h += '</select>';
      }
      h += '<button type="button" class="ghost small" style="margin-top:10px" data-form="' + xi + '">Form check</button></div>';
    });
    h += '</div><button type="button" id="lift-save">Save session</button><button type="button" class="ghost" id="send-lift" style="margin-top:8px">Send session to Claude</button><p class="dim" style="margin-top:8px">Sets save as you type. Leave reps empty for sets you skipped.</p>';
    view.innerHTML = h;

    document.getElementById('ses').onchange = function () { liftDay = this.value; renderLift(); };
    function collect() {
      var rec = { session: liftDay, ex: {}, rir: {} }, any = false;
      each('select[data-rir]', function (sel) { if (sel.value !== '') rec.rir[ses.ex[+sel.getAttribute('data-rir')].id] = +sel.value; });
      each('input[data-x]', function (inp) {
        var ex = ses.ex[+inp.getAttribute('data-x')], si = +inp.getAttribute('data-s'), k = inp.getAttribute('data-k');
        if (!rec.ex[ex.id]) rec.ex[ex.id] = [];
        if (!rec.ex[ex.id][si]) rec.ex[ex.id][si] = { w: 0, r: 0 };
        var val = num(inp.value) || 0;
        rec.ex[ex.id][si][k] = k === 'w' ? fromDisp(val, unitOf(ex)) : val;
      });
      Object.keys(rec.ex).forEach(function (id) { rec.ex[id].forEach(function (s) { if (s.r > 0) any = true; }); });
      if (any) { S.lifts[d] = rec; save(); }
      return any;
    }
    each('input[data-x]', function (inp) {
      inp.addEventListener('change', function () {
        collect();
        if (inp.getAttribute('data-k') === 'r' && num(inp.value) > 0) startRest(P.restFor(ses.ex[+inp.getAttribute('data-x')]));
      });
    });
    each('select[data-rir]', function (sel) { sel.addEventListener('change', collect); });
    each('input[data-k="w"][data-s="0"]', function (inp) {
      inp.addEventListener('input', function () {
        var xi = +inp.getAttribute('data-x'), ex = ses.ex[xi], el = document.getElementById('pl-' + xi), cv = document.getElementById('cv-' + xi);
        var lbNow = fromDisp(num(inp.value) || 0, unitOf(ex));
        if (cv) cv.textContent = convText(lbNow, unitOf(ex));
        if (el) el.textContent = plateLine(ex, lbNow) || 'Enter a weight in set 1 to see what to load.';
      });
    });
    each('[data-unit]', function (b) {
      b.onclick = function () {
        var ex = ses.ex[+b.getAttribute('data-unit')], y = window.scrollY;
        collect(); S.units[ex.id] = unitOf(ex) === 'kg' ? 'lb' : 'kg'; save(); renderLift(); window.scrollTo(0, y);
      };
    });
    document.getElementById('lift-save').onclick = function () { toast(collect() ? 'Session saved' : 'Enter reps for at least one set'); };
    document.getElementById('send-lift').onclick = function () { collect(); renderSend({ back: 'lift', session: liftDay }); };
    each('[data-form]', function (b) { b.onclick = function () { collect(); renderSend({ back: 'lift', session: liftDay, ex: ses.ex[+b.getAttribute('data-form')] }); }; });
  }

  /* ---------- Send to Claude ---------- */
  function setsLine(sets, unit) {
    var u = unit || 'lb', any = false;
    var out = sets.filter(function (x) { return x && x.r > 0; }).map(function (x) { if (x.w) any = true; return (x.w ? toDisp(x.w, u) + '×' : '') + x.r; }).join(', ');
    return out + (any ? ' (' + u + ')' : '');
  }
  function sessionLines(d) {
    var lf = S.lifts[d], out = [];
    if (!lf) return out;
    P.SESSIONS[lf.session].ex.forEach(function (ex) {
      var line = setsLine(lf.ex[ex.id] || [], unitOf(ex));
      if (line) out.push(ex.name + ': ' + line);
    });
    return out;
  }
  function todayText() {
    var d = today(), x = day(d), type = dayType(d), t = P.dayTotals(type, x.meals, x.extra), tg = P.PLAN.targets[type], L = [];
    L.push('RECOMP CHECK-IN, ' + d + ' (' + phaseLine(d) + '), ' + (type === 'train' ? 'training day' : 'rest day'));
    L.push('Weight ' + (x.weight ? x.weight + ' lb' : 'not logged') + ' | Steps ' + (x.steps || 'not logged') + ' | Sleep ' + (x.sleepH === null || x.sleepH === undefined ? 'not logged' : x.sleepH + 'h ' + (x.sleepM || 0) + 'm'));
    var eaten = P.MEALS[type].filter(function (m) { return x.meals[m.id]; }).map(function (m) { return m.name; });
    L.push('Plan meals eaten: ' + (eaten.join('; ') || 'none yet'));
    if (x.extra.length) L.push('Off plan: ' + x.extra.map(function (e) { return e.name + ' (' + e.p + 'P ' + e.c + 'C ' + e.f + 'F)'; }).join('; '));
    L.push('Totals so far: ' + fmt(t.kcal, 0) + '/' + tg.kcal + ' kcal, ' + fmt(t.p) + '/' + tg.p + ' g protein, ' + fmt(t.c) + '/' + tg.c + ' g carbs, ' + fmt(t.f) + '/' + tg.f + ' g fat');
    var sl = sessionLines(d);
    if (sl.length) L.push('Session (' + S.lifts[d].session.toUpperCase() + '): ' + sl.join('; '));
    return L.join('\n');
  }
  function formText(ex) {
    var d = today(), wk = P.weekNumber(d, S.start), tgt = P.targetFor(ex, wk, S.lifts, d, S.breakEnd), last = P.lastEntry(S.lifts, ex.id, d), L = [];
    var unit = unitOf(ex), now = S.lifts[d] && S.lifts[d].ex[ex.id] ? setsLine(S.lifts[d].ex[ex.id], unit) : '';
    L.push('FORM CHECK: ' + ex.name + ', ' + d + ' (' + phaseLine(d) + ')');
    L.push('Plan: ' + P.setsFor(ex, wk) + ' sets' + (ex.lo ? ' x ' + ex.lo + '-' + ex.hi + ' reps' : '') + (tgt ? ', target ' + toDisp(tgt.weight, unit, true) + ' ' + unit : ''));
    if (now) L.push('Today: ' + now);
    if (last) L.push('Last time (' + last.date + '): ' + setsLine(last.sets, unit));
    return L.join('\n');
  }
  function loadVideo(file) {
    return new Promise(function (resolve, reject) {
      var v = document.createElement('video'), done = false;
      v.muted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'auto';
      var timer = setTimeout(function () { if (!done) { done = true; reject(new Error('timeout')); } }, 15000);
      v.onloadeddata = function () { if (!done) { done = true; clearTimeout(timer); resolve(v); } };
      v.onerror = function () { if (!done) { done = true; clearTimeout(timer); reject(new Error('video')); } };
      v.src = URL.createObjectURL(file); v.load();
    });
  }
  function seek(v, t) {
    return new Promise(function (resolve, reject) {
      var timer = setTimeout(function () { v.onseeked = null; reject(new Error('seek')); }, 6000);
      v.onseeked = function () { clearTimeout(timer); v.onseeked = null; resolve(); };
      v.currentTime = t;
    });
  }
  // Pull evenly spaced still frames out of a video, so they can be sent as pictures.
  function framesFromVideo(file, count) {
    return loadVideo(file).then(function (v) {
      var dur = v.duration, w = v.videoWidth, h = v.videoHeight;
      if (!isFinite(dur) || !dur || !w) throw new Error('video');
      var scale = Math.min(1, 1280 / Math.max(w, h)), cv = document.createElement('canvas');
      cv.width = Math.round(w * scale); cv.height = Math.round(h * scale);
      var ctx = cv.getContext('2d'), out = [], i = 0;
      function next() {
        if (i >= count) { URL.revokeObjectURL(v.src); return out; }
        var t = dur * (0.06 + 0.88 * (count === 1 ? 0.5 : i / (count - 1)));
        return seek(v, t).then(function () {
          ctx.drawImage(v, 0, 0, cv.width, cv.height);
          return new Promise(function (res) { cv.toBlob(res, 'image/jpeg', 0.85); });
        }).then(function (blob) {
          i++;
          if (blob) out.push(new File([blob], 'frame-' + i + '.jpg', { type: 'image/jpeg' }));
          return next();
        });
      }
      return next();
    });
  }
  function renderSend(o) {
    var files = [], busy = false, base = o.ex ? formText(o.ex) : todayText();
    var h = '<h1>' + (o.ex ? 'Form check' : 'Send to Claude') + '</h1><div class="sub">' + esc(o.ex ? o.ex.name : 'Your numbers so far today') + '</div>';
    h += '<div class="card"><label for="q">Your question (optional)</label><textarea id="q" style="min-height:70px;font-size:16px" placeholder="' + (o.ex ? 'What should I fix?' : 'Anything you want checked') + '"></textarea></div>';
    var nFrames = o.ex ? 8 : 6;
    if (o.ex) {
      var g = P.guideFor(o.ex);
      h += '<div class="card"><h2>How to film this lift</h2><p>' + esc(g.film || 'From the side, whole body in frame.') + '</p><p class="dim" style="margin:0">' + esc(P.FILM_GENERAL) + '</p></div>';
    }
    h += '<div class="card"><h2>Camera</h2><p class="dim">Opens the camera only. This app never reads your photo library. A video is turned into ' + nFrames + ' still pictures and is not saved.</p>' +
      '<div class="row"><label class="btn" for="cam-v">Record video</label><label class="btn ghost" for="cam-p">Take photo</label></div>' +
      '<input id="cam-v" class="hide" type="file" accept="video/*" capture="environment"><input id="cam-p" class="hide" type="file" accept="image/*" capture="environment">' +
      '<div id="thumbs" style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:10px"></div><p class="dim" id="pstat" style="margin:8px 0 0"></p></div>';
    h += '<div class="card"><h2>What gets sent</h2><textarea id="out" readonly aria-label="Message text"></textarea></div>';
    h += '<button type="button" id="share">Share to Claude</button><button type="button" class="ghost" id="copyonly" style="margin-top:8px">Copy text only</button>' +
      '<button type="button" class="ghost" id="back" style="margin-top:8px">Back</button>' +
      '<p class="dim" style="margin-top:10px">Share opens your phone\'s share sheet. Pick Claude, then choose this project\'s chat. If Claude is not listed, use Copy text only and attach the pictures in the chat yourself.</p>';
    view.innerHTML = h; window.scrollTo(0, 0);
    var q = document.getElementById('q'), out = document.getElementById('out'), stat = document.getElementById('pstat'), thumbs = document.getElementById('thumbs');
    function text() { var v = q.value.trim(); return base + (v ? '\nQuestion: ' + v : '') + (files.length ? '\nAttached: ' + files.length + ' picture' + (files.length === 1 ? '' : 's') : ''); }
    function refresh() {
      out.value = text(); thumbs.innerHTML = '';
      files.forEach(function (f) {
        var im = document.createElement('img'); im.alt = f.name; im.style.cssText = 'width:100%;border-radius:6px;display:block';
        im.src = URL.createObjectURL(f); im.onload = function () { URL.revokeObjectURL(im.src); }; thumbs.appendChild(im);
      });
    }
    q.addEventListener('input', refresh); refresh();
    document.getElementById('cam-v').onchange = document.getElementById('cam-p').onchange = function () {
      var picked = Array.prototype.slice.call(this.files || []), chain = Promise.resolve(), failed = 0, input = this;
      if (!picked.length) return;
      busy = true; stat.textContent = 'Preparing…';
      picked.forEach(function (f) {
        chain = chain.then(function () {
          if (f.type.indexOf('video') === 0) {
            return framesFromVideo(f, nFrames).then(function (fr) { files = files.concat(fr); }, function () { failed++; });
          }
          files.push(f);
        });
      });
      chain.then(function () {
        busy = false; files = files.slice(-10); input.value = '';
        stat.innerHTML = files.length + ' picture' + (files.length === 1 ? '' : 's') + ' ready' + (failed ? '. The video could not be read. Take photos at the start, bottom and top of a rep instead.' : '.') + (files.length ? ' <button type="button" class="ghost small" id="clear">Clear</button>' : '');
        var cl = document.getElementById('clear'); if (cl) cl.onclick = function () { files = []; stat.textContent = ''; refresh(); };
        refresh();
      });
    };
    document.getElementById('share').onclick = function () {
      if (busy) { toast('Still preparing the pictures'); return; }
      var data = { text: text() };
      if (files.length) data.files = files;
      if (!navigator.share || (files.length && navigator.canShare && !navigator.canShare(data))) {
        copyText(text(), out); toast('Sharing is not available here. Text copied: paste it in the chat and attach the pictures.'); return;
      }
      navigator.share(data).then(function () { toast('Shared'); }, function (e) { if (!e || e.name !== 'AbortError') copyText(text(), out); });
    };
    document.getElementById('copyonly').onclick = function () { copyText(text(), out); };
    document.getElementById('back').onclick = function () { show(o.back || 'today'); };
  }

  /* ---------- Week ---------- */
  function lastCheck() {
    var ks = Object.keys(S.checks).sort();
    return ks.length ? { date: ks[ks.length - 1], v: S.checks[ks[ks.length - 1]] } : null;
  }
  function weekStats(end) {
    var w = [], st = [], sl = [], meals = 0, mealSlots = 0, kcal = [], prot = [], sessions = 0, logged = 0;
    for (var i = 6; i >= 0; i--) {
      var d = P.addDays(end, -i), x = S.days[d];
      if (S.lifts[d]) sessions++;
      if (!x) continue;
      var touched = false;
      if (x.weight > 0) { w.push(x.weight); touched = true; }
      if (x.steps > 0) { st.push(x.steps); touched = true; }
      if (x.sleepH !== null && x.sleepH !== undefined) { sl.push(x.sleepH * 60 + (x.sleepM || 0)); touched = true; }
      var type = dayType(d), t = P.dayTotals(type, x.meals, x.extra);
      if (t.kcal > 0) {
        touched = true; kcal.push(t.kcal); prot.push(t.p); mealSlots += 4;
        P.MEALS[type].forEach(function (m) { if (x.meals[m.id]) meals++; });
      }
      if (touched) logged++;
    }
    return { w: w, weightAvg: P.mean(w), steps: P.mean(st), sleep: P.mean(sl), kcal: P.mean(kcal), prot: P.mean(prot), meals: meals, mealSlots: mealSlots, sessions: sessions, logged: logged };
  }
  function chart() {
    var pts = [], end = today(), i;
    for (i = 41; i >= 0; i--) { var d = P.addDays(end, -i), x = S.days[d]; if (x && x.weight > 0) pts.push({ i: 41 - i, w: +x.weight }); }
    if (pts.length < 2) return '<p class="dim">The weight chart appears after two weigh-ins.</p>';
    var lo = Math.min.apply(null, pts.map(function (p) { return p.w; })) - 1, hi = Math.max.apply(null, pts.map(function (p) { return p.w; })) + 1;
    var W = 320, H = 130, X = function (v) { return 34 + v / 41 * (W - 42); }, Y = function (v) { return 8 + (hi - v) / (hi - lo) * (H - 28); };
    var path = pts.map(function (p, k) { return (k ? 'L' : 'M') + X(p.i).toFixed(1) + ' ' + Y(p.w).toFixed(1); }).join(' ');
    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Weight over the last six weeks">';
    [hi, (hi + lo) / 2, lo].forEach(function (v) {
      s += '<line x1="34" x2="' + (W - 8) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" stroke="#2e3138"/><text x="0" y="' + (Y(v) + 4) + '" fill="#a39e92" font-size="10">' + v.toFixed(1) + '</text>';
    });
    s += '<path d="' + path + '" fill="none" stroke="#b8492f" stroke-width="2"/>';
    pts.forEach(function (p) { s += '<circle cx="' + X(p.i) + '" cy="' + Y(p.w) + '" r="2.4" fill="#efece5"/>'; });
    s += '<text x="34" y="' + (H - 2) + '" fill="#a39e92" font-size="10">6 weeks ago</text><text x="' + (W - 8) + '" y="' + (H - 2) + '" fill="#a39e92" font-size="10" text-anchor="end">today</text></svg>';
    return s;
  }
  function lineChart(pts, label, fmtv) {
    var lo = Math.min.apply(null, pts.map(function (p) { return p.v; })), hi = Math.max.apply(null, pts.map(function (p) { return p.v; }));
    var padv = (hi - lo) * 0.15 || Math.abs(hi) * 0.02 || 1; lo -= padv; hi += padv;
    var W = 320, H = 110, n = pts.length, X = function (i) { return 40 + (n === 1 ? 0.5 : i / (n - 1)) * (W - 50); }, Y = function (v) { return 8 + (hi - v) / (hi - lo) * (H - 28); };
    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + label + '">';
    [hi, lo].forEach(function (v) { s += '<line x1="40" x2="' + (W - 8) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" stroke="#2e3138"/><text x="0" y="' + (Y(v) + 4) + '" fill="#a39e92" font-size="10">' + fmtv(v) + '</text>'; });
    s += '<path d="' + pts.map(function (p, i) { return (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(p.v).toFixed(1); }).join(' ') + '" fill="none" stroke="#b8492f" stroke-width="2"/>';
    pts.forEach(function (p, i) { s += '<circle cx="' + X(i) + '" cy="' + Y(p.v) + '" r="2.6" fill="#efece5"/>'; });
    s += '<text x="40" y="' + (H - 2) + '" fill="#a39e92" font-size="10">' + pts[0].d.slice(5) + '</text><text x="' + (W - 8) + '" y="' + (H - 2) + '" fill="#a39e92" font-size="10" text-anchor="end">' + pts[n - 1].d.slice(5) + '</text></svg>';
    return s;
  }
  function tapeTrend() {
    var ks = Object.keys(S.checks).sort(), waist = [], rat = [], rows = '';
    ks.forEach(function (k) {
      var v = S.checks[k], r = P.ratio(v.shoulders, v.waist);
      if (v.waist > 0) waist.push({ d: k, v: +v.waist });
      if (r) rat.push({ d: k, v: r });
    });
    if (!ks.length) return '<p class="dim">Your waist and ratio history appears here after the first check-in.</p>';
    ks.slice(-6).reverse().forEach(function (k) {
      var v = S.checks[k];
      rows += '<tr><td>' + esc(k.slice(5)) + '</td><td>' + fmt(v.waist) + '</td><td>' + fmt(v.navel) + '</td><td>' + fmt(v.shoulders) + '</td><td>' + fmt(P.ratio(v.shoulders, v.waist), 3) + '</td></tr>';
    });
    var h = '';
    if (waist.length >= 2) h += '<p class="dim" style="margin-bottom:4px">Narrowest waist (in). Goal 30 to 30.5.</p>' + lineChart(waist, 'Narrowest waist over time', function (v) { return v.toFixed(1); });
    if (rat.length >= 2) h += '<p class="dim" style="margin:10px 0 4px">Shoulder to waist ratio. Goal 1.618.</p>' + lineChart(rat, 'Shoulder to waist ratio over time', function (v) { return v.toFixed(2); });
    if (waist.length < 2) h += '<p class="dim">Charts appear after two check-ins.</p>';
    return h + '<table style="margin-top:10px"><tr><th>Date</th><th>Waist</th><th>Navel</th><th>Shldr</th><th>Ratio</th></tr>' + rows + '</table>';
  }
  function summaryText() {
    var d = today(), st = weekStats(d), r = P.rate(S.days, d), lc = lastCheck(), L = [];
    L.push('RECOMP WEEKLY LOG, week ending ' + d + ' (' + phaseLine(d) + ')');
    L.push('Weight: 7-day avg ' + fmt(st.weightAvg) + ' lb from ' + st.w.length + (st.w.length === 1 ? ' weigh-in' : ' weigh-ins') + '; readings ' + (st.w.join(', ') || 'none'));
    L.push('Rate: ' + (r === null ? 'not enough data' : fmt(r, 2) + ' lb lost vs previous 7-day avg'));
    L.push('Steps avg: ' + fmt(st.steps, 0) + ' | Sleep avg: ' + (st.sleep === null ? '–' : Math.floor(st.sleep / 60) + 'h ' + Math.round(st.sleep % 60) + 'm'));
    L.push('Food: avg ' + fmt(st.kcal, 0) + ' kcal, ' + fmt(st.prot, 0) + ' g protein on logged days; plan meals eaten ' + st.meals + '/' + st.mealSlots + '; days logged ' + st.logged + '/7');
    if (lc) {
      var v = lc.v, ra = P.ratio(v.shoulders, v.waist), bf = P.navyBf(v.navel, v.neck || P.PLAN.neckIn, P.PLAN.heightIn);
      L.push('Tape (' + lc.date + '): waist ' + fmt(v.waist) + ', navel ' + fmt(v.navel) + ', shoulders ' + fmt(v.shoulders) + ', ratio ' + fmt(ra, 3) + ', tape body fat ' + fmt(bf) + '%');
    } else L.push('Tape: no check-in yet');
    var sup = suppList(), vacDays = 0;
    if (sup.length) L.push('Supplements (days ticked of 7): ' + sup.map(function (q) {
      var c = 0; for (var j = 0; j < 7; j++) { var e0 = S.days[P.addDays(d, -j)]; if (e0 && e0.supps && e0.supps[q.key]) c++; }
      return q.name + (q.group ? ' [' + q.group + ']' : '') + ' ' + c;
    }).join(', '));
    for (var j2 = 0; j2 < 7; j2++) { var e1 = S.days[P.addDays(d, -j2)]; if (e1 && e1.type === 'vac') vacDays++; }
    if (vacDays) L.push('Vacation mode days this week: ' + vacDays + ' (maintenance calories, flags paused)');
    L.push('Sessions logged: ' + st.sessions);
    for (var i = 6; i >= 0; i--) {
      var dd = P.addDays(d, -i), lf = S.lifts[dd];
      if (!lf) continue;
      var parts = [];
      P.SESSIONS[lf.session].ex.forEach(function (ex) {
        var sets = (lf.ex[ex.id] || []).filter(function (s) { return s && s.r > 0; });
        if (sets.length) parts.push(ex.name + ' ' + setsLine(sets, unitOf(ex)));
      });
      L.push(dd + ' ' + lf.session.toUpperCase() + ': ' + parts.join('; '));
    }
    var off = [];
    for (i = 6; i >= 0; i--) { var e = S.days[P.addDays(d, -i)]; if (e && e.extra) e.extra.forEach(function (it) { off.push(it.name); }); }
    if (off.length) L.push('Off-plan items: ' + off.join(', '));
    return L.join('\n');
  }
  function renderWeek() {
    var d = today(), st = weekStats(d), r = P.rate(S.days, d), lc = lastCheck(), cur = S.checks[d] || {};
    var h = '<h1>Week</h1><div class="sub">' + esc(phaseLine(d)) + '</div>' + flagsHtml(d);
    h += '<div class="card"><h2>Rate of loss</h2><div class="big">' + (r === null ? '–' : fmt(r, 2) + ' lb') + '</div><p class="dim">Target about 1.2 lb a week. ' + esc(P.verdict(r)) + '</p>' + chart() + '</div>';
    h += '<div class="card"><h2>Last 7 days</h2><table><tr><th>Measure</th><th>Average</th><th>Target</th></tr>' +
      '<tr><td>Weight</td><td>' + fmt(st.weightAvg) + ' lb</td><td>trend down</td></tr>' +
      '<tr><td>Steps</td><td>' + fmt(st.steps, 0) + '</td><td>12,000</td></tr>' +
      '<tr><td>Sleep</td><td>' + (st.sleep === null ? '–' : Math.floor(st.sleep / 60) + 'h ' + Math.round(st.sleep % 60) + 'm') + '</td><td>7h</td></tr>' +
      '<tr><td>Calories</td><td>' + fmt(st.kcal, 0) + '</td><td>1,950–2,100</td></tr>' +
      '<tr><td>Protein</td><td>' + fmt(st.prot, 0) + ' g</td><td>170 g</td></tr>' +
      '<tr><td>Sessions</td><td>' + st.sessions + '</td><td>5 (3 minimum)</td></tr></table></div>';
    h += '<div class="card"><h2>Tape check-in</h2><p class="dim">Same morning each week, before eating.</p>' +
      '<div class="row"><div><label for="c-waist">Narrowest waist (in)</label><input id="c-waist" inputmode="decimal" value="' + (cur.waist || '') + '"></div>' +
      '<div><label for="c-navel">Waist at navel (in)</label><input id="c-navel" inputmode="decimal" value="' + (cur.navel || '') + '"></div></div>' +
      '<div class="row" style="margin-top:10px"><div><label for="c-sh">Shoulders (in)</label><input id="c-sh" inputmode="decimal" value="' + (cur.shoulders || '') + '"></div>' +
      '<div><label for="c-neck">Neck (in)</label><input id="c-neck" inputmode="decimal" value="' + (cur.neck || (lc && lc.v.neck) || P.PLAN.neckIn) + '"></div></div>' +
      '<button type="button" id="c-save" style="margin-top:12px">Save check-in</button><div id="c-out" style="margin-top:12px"></div></div>';
    h += '<div class="card"><h2>Tape trend</h2>' + tapeTrend() + '</div>';
    h += '<div class="card"><h2>Send to Claude</h2><p class="dim">Copies this week\'s numbers. Paste them into your project chat for a review.</p><button type="button" id="copy">Copy week for Claude</button><textarea id="sum" readonly aria-label="Weekly summary" style="margin-top:10px"></textarea></div>';
    view.innerHTML = h;
    document.getElementById('sum').value = summaryText();
    drawCheck();
    document.getElementById('c-save').onclick = function () {
      var v = { waist: num(document.getElementById('c-waist').value), navel: num(document.getElementById('c-navel').value), shoulders: num(document.getElementById('c-sh').value), neck: num(document.getElementById('c-neck').value) };
      if (!v.waist && !v.navel && !v.shoulders) { toast('Enter at least one measurement'); return; }
      S.checks[d] = v; save(); toast('Check-in saved'); drawCheck(); document.getElementById('sum').value = summaryText();
    };
    document.getElementById('copy').onclick = function () { copyText(summaryText(), document.getElementById('sum')); };
    function drawCheck() {
      var c = lastCheck(), el = document.getElementById('c-out');
      if (!c) { el.innerHTML = ''; return; }
      var ra = P.ratio(c.v.shoulders, c.v.waist), bf = P.navyBf(c.v.navel, c.v.neck || P.PLAN.neckIn, P.PLAN.heightIn);
      var need = c.v.shoulders ? c.v.shoulders / 1.618 : null;
      el.innerHTML = '<div class="stat"><span>Shoulder to waist ratio</span><b>' + fmt(ra, 3) + ' / 1.618</b></div>' +
        '<div class="stat"><span>Waist that hits 1.618 at these shoulders</span><b>' + fmt(need) + ' in</b></div>' +
        '<div class="stat"><span>Tape body fat estimate</span><b>' + fmt(bf) + '%</b></div>' +
        '<p class="dim" style="margin-top:6px">From ' + esc(c.date) + '. The tape estimate is a formula, not a measurement.</p>';
    }
  }

  /* ---------- Prep ---------- */
  function renderPrep() {
    var pd = S.prepDays || 7, b = P.batch(pd), pw = S.portions || {};
    var h = '<h1>Prep</h1><div class="sub">Weigh the cooked batch once, then divide.</div>';
    h += '<div class="card"><label for="p-days">Days to cook for</label><input id="p-days" inputmode="numeric" value="' + pd + '">' +
      '<table style="margin-top:10px"><tr><th>Batch</th><th>Raw</th><th>Portions</th></tr>' +
      '<tr><td>Ground beef</td><td>' + b.beef.raw.toLocaleString() + ' g</td><td>' + b.beef.portions + '</td></tr>' +
      '<tr><td>Chicken thigh</td><td>' + b.thigh.raw.toLocaleString() + ' g</td><td>' + b.thigh.portions + '</td></tr>' +
      '<tr><td>Rice, dry</td><td>' + b.rice.raw.toLocaleString() + ' g</td><td>' + b.rice.portions + '</td></tr>' +
      '<tr><td>Olive oil</td><td>' + b.oilTbsp + ' tbsp</td><td>at the table</td></tr></table></div>';
    h += '<div class="card"><h2>Portion calculator</h2>';
    [['beef', 'Cooked beef total, with juices (g)'], ['thigh', 'Cooked thigh total (g)'], ['rice', 'Cooked rice total (g)']].forEach(function (r) {
      h += '<label for="t-' + r[0] + '" style="margin-top:8px">' + r[1] + '</label><input id="t-' + r[0] + '" inputmode="decimal" value="' + ((S.totals && S.totals[r[0]]) || '') + '">' +
        '<div class="stat" style="margin-top:4px"><span>Each portion</span><b id="o-' + r[0] + '">' + (pw[r[0]] ? fmt(pw[r[0]], 0) + ' g' : '–') + '</b></div>';
    });
    h += '<p class="dim" style="margin-top:10px">Expect roughly 139 g beef, 218 g thigh and 156 g rice per portion. Chili: weigh the pot and divide by its dinner count. Same for BBQ.</p></div>';
    h += '<div class="card"><h2>Cook order</h2><ol><li>Rice in the rice cooker.</li><li>Thighs: dry rub, 425°F for 20 to 25 minutes, at least 165°F inside.</li><li>Brown all the beef in one pot. Do not drain.</li><li>Weigh the beef and split: half taco, the rest between chili and BBQ.</li><li>Taco: chili powder, cumin, smoked paprika, garlic, onion, oregano, salt.</li><li>Chili: diced tomatoes, 2 tbsp tomato paste, onion, garlic, chili powder, cumin. Simmer 15 minutes.</li><li>BBQ: 3 tbsp tomato paste, 2 tbsp cider vinegar, smoked paprika, garlic, mustard powder.</li><li>Box it. Fridge for 4 days, freeze the rest.</li></ol></div>';
    view.innerHTML = h;
    bindInput('p-days', function (v) { var n = Math.round(num(v) || 0); if (n >= 1 && n <= 14) { S.prepDays = n; } }, function () { renderPrep(); });
    ['beef', 'thigh', 'rice'].forEach(function (k) {
      bindInput('t-' + k, function (v) {
        if (!S.totals) S.totals = {}; if (!S.portions) S.portions = {};
        var n = num(v); S.totals[k] = n;
        S.portions[k] = n ? n / P.batch(S.prepDays || 7)[k].portions : null;
        document.getElementById('o-' + k).textContent = S.portions[k] ? fmt(S.portions[k], 0) + ' g' : '–';
      });
    });
  }

  /* ---------- More ---------- */
  function renderMore() {
    var h = '<h1>More</h1><div class="sub">Plan rules and backup.</div>';
    h += '<div class="card"><h2>Plan</h2><table>' +
      '<tr><td>Calories</td><td>2,100 training · 1,950 rest</td></tr><tr><td>Protein</td><td>170 g or more</td></tr><tr><td>Fat</td><td>80 g or more</td></tr>' +
      '<tr><td>Carbs</td><td>137.5–175 g</td></tr><tr><td>Steps</td><td>10,000 floor · 12,000 target</td></tr><tr><td>Deloads</td><td>Weeks 6 and 12</td></tr></table></div>';
    h += '<div class="card"><h2>Rules</h2><ol><li>Losing more than 1.5 lb a week for two weeks after week 2: eat 2,100 every day.</li><li>Lifts dropping two sessions running: eat 2,100 every day.</li><li>Stalled more than 10 days: add steps before cutting food.</li><li>Minimum week: Monday, Tuesday and Thursday sessions.</li><li>After any break: first scheduled day back, at 90% of your last weights.</li></ol></div>';
    var vo = vacOn();
    h += '<div class="card"><h2>Vacation mode</h2><p class="dim">Sets maintenance calories and pauses the warning flags. When you switch it off after 5 or more days, lifts restart at 90%.</p>' +
      '<button type="button" class="' + (vo ? '' : 'ghost') + '" id="vac">' + (vo ? 'On since ' + esc(S.vacation.since) + ' · switch off' : 'Switch on') + '</button></div>';
    h += '<div class="card"><label for="s-supps">Daily supplements</label><textarea id="s-supps" style="font-size:15px;min-height:130px">' + esc(S.supps === undefined ? 'Creatine' : S.supps) + '</textarea><p class="dim" style="margin:8px 0 0">One time of day per line, like: 5:00 am = Creatine, Zinc 25 mg. A time that matches a meal also shows under that meal. Leave empty to hide the list.</p></div>';
    var e = S.equip;
    h += '<div class="card"><h2>Equipment</h2><p class="dim">Used for the loading guide under each lift.</p>' +
      '<div class="row"><div><label for="q-bar">Barbell (lb)</label><input id="q-bar" inputmode="decimal" value="' + (e.bar || '') + '"></div>' +
      '<div><label for="q-ez">EZ-bar (lb)</label><input id="q-ez" inputmode="decimal" value="' + (e.ez || '') + '"></div></div>' +
      '<label for="q-bp" style="margin-top:10px">Barbell plate sizes (lb)</label><input id="q-bp" value="' + esc(e.barPlates || '') + '">' +
      '<div class="row" style="margin-top:10px"><div><label for="q-dh">Dumbbell handle (kg)</label><input id="q-dh" inputmode="decimal" value="' + (e.dbHandle || '') + '"></div></div>' +
      '<label for="q-dp" style="margin-top:10px">Dumbbell plate sizes (kg), separated by commas</label><input id="q-dp" placeholder="2.5, 1.25, 0.5" value="' + esc(e.dbPlates || '') + '"></div>';
    h += '<div class="card"><label for="s-start">Plan start date</label><input id="s-start" type="date" value="' + esc(S.start) + '"></div>';
    h += '<div class="card"><h2>Backup</h2><p class="dim">Your data lives only on this phone. Copy a backup now and then, and keep it in Notes.</p>' +
      '<button type="button" id="b-copy">Copy backup</button>' +
      '<label for="b-in" style="margin-top:12px">Restore: paste a backup here</label><textarea id="b-in"></textarea>' +
      '<button type="button" class="ghost" id="b-restore" style="margin-top:8px">Restore from pasted backup</button></div>';
    h += '<div class="card"><h2>Erase</h2><button type="button" class="ghost" id="erase">Erase all data on this phone</button><div id="erase2" style="display:none;margin-top:8px"><p class="bad">This cannot be undone.</p><button type="button" id="erase-yes">Yes, erase everything</button></div></div>';
    view.innerHTML = h;
    document.getElementById('vac').onclick = function () {
      var d = today();
      if (vacOn()) {
        var len = P.daysBetween(S.vacation.since, d);
        if (len >= 5) S.breakEnd = d;
        if (S.days[d] && S.days[d].type === 'vac') delete S.days[d].type;
        S.vacation = { on: false }; save(); toast(len >= 5 ? 'Vacation off. Lifts restart at 90%.' : 'Vacation off.');
      } else { S.vacation = { on: true, since: d }; save(); toast('Vacation mode on'); }
      renderMore();
    };
    bindInput('s-supps', function (v) { S.supps = v; });
    bindInput('q-bar', function (v) { S.equip.bar = num(v); });
    bindInput('q-ez', function (v) { S.equip.ez = num(v); });
    bindInput('q-bp', function (v) { S.equip.barPlates = v; });
    bindInput('q-dh', function (v) { S.equip.dbHandle = num(v); });
    bindInput('q-dp', function (v) { S.equip.dbPlates = v; });
    document.getElementById('s-start').onchange = function () { if (this.value) { S.start = this.value; save(); toast('Start date saved'); } };
    document.getElementById('b-copy').onclick = function () { doBackup(document.getElementById('b-in')); };
    document.getElementById('b-restore').onclick = function () {
      try {
        var d = JSON.parse(document.getElementById('b-in').value);
        if (!d || typeof d !== 'object' || !d.days || !d.lifts) throw new Error('bad');
        var b = blank(), k; for (k in b) if (d[k] === undefined) d[k] = b[k];
        S = d; save(); toast('Backup restored');
      } catch (e) { toast('That is not a valid backup'); }
    };
    document.getElementById('erase').onclick = function () { document.getElementById('erase2').style.display = 'block'; };
    document.getElementById('erase-yes').onclick = function () { S = blank(); save(); toast('Erased'); renderMore(); };
  }

  /* ---------- helpers ---------- */
  function each(sel, fn) { Array.prototype.forEach.call(view.querySelectorAll(sel), fn); }
  function bindInput(id, set, after) {
    var el = document.getElementById(id);
    el.addEventListener('input', function () { set(el.value); save(); });
    if (after) el.addEventListener('change', after);
  }
  function copyText(text, fallback) {
    function manual() {
      if (fallback) { fallback.value = text; fallback.removeAttribute('readonly'); fallback.focus(); fallback.select(); try { fallback.setSelectionRange(0, text.length); } catch (e) {} }
      var ok = false; try { ok = document.execCommand('copy'); } catch (e) {}
      toast(ok ? 'Copied' : fallback ? 'Select the text in the box and copy it' : 'Could not copy here. Use Backup in More.');
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast('Copied'); }, manual);
    } else manual();
  }
  var restEl = document.getElementById('rest'), restEnd = 0, restTick = null;
  function startRest(sec) {
    restEnd = Date.now() + sec * 1000; clearInterval(restTick); drawRest(); restTick = setInterval(drawRest, 500);
  }
  function drawRest() {
    var left = Math.ceil((restEnd - Date.now()) / 1000);
    if (left < -90) { stopRest(); return; }
    restEl.className = left > 0 ? 'on' : 'on go';
    restEl.textContent = left > 0 ? 'Rest ' + Math.floor(left / 60) + ':' + (left % 60 < 10 ? '0' : '') + (left % 60) + ' · tap to clear' : 'Go · next set';
  }
  function stopRest() { clearInterval(restTick); restTick = null; restEl.className = ''; }
  restEl.onclick = stopRest;

  var screens = { today: renderToday, lift: renderLift, week: renderWeek, prep: renderPrep, more: renderMore };
  function show(t) {
    tab = t;
    Array.prototype.forEach.call(document.querySelectorAll('#nav button'), function (b) { b.className = b.getAttribute('data-tab') === t ? 'on' : ''; });
    screens[t](); window.scrollTo(0, 0);
  }
  Array.prototype.forEach.call(document.querySelectorAll('#nav button'), function (b) { b.onclick = function () { show(b.getAttribute('data-tab')); }; });
  show('today');

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  }
})();
