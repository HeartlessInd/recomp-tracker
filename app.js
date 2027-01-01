/* Screens and storage. Plan rules live in logic.js. */
(function () {
  'use strict';
  var P = window.Plan;
  var KEY = 'recomp.v1', VERSION = 12;
  var view = document.getElementById('view');
  var toastEl = document.getElementById('toast');
  var tab = 'today';
  var liftDay = null;

  function blank() { return { variants: {}, v: 1, start: P.PLAN.start, days: {}, lifts: {}, checks: {}, portions: {}, units: {}, equip: { bar: 45, barPlates: '45, 35, 25, 10, 5, 2.5', ez: null, dbHandle: null, dbPlates: '' } }; }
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
  P.setFood(S.food);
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
    var ses = P.SESSIONS[liftDay], exs = P.exList(liftDay, S.variants);
    var saved = S.lifts[d] && S.lifts[d].session === liftDay ? S.lifts[d] : null;
    var h = '<h1>Lift</h1><div class="sub">' + esc(phaseLine(d)) + '</div>';
    h += '<div class="card"><label for="ses">Session</label><select id="ses">';
    Object.keys(P.SESSIONS).forEach(function (k) { h += '<option value="' + k + '"' + (k === liftDay ? ' selected' : '') + '>' + esc(P.SESSIONS[k].name) + '</option>'; });
    h += '</select>';
    if (P.isDeload(wk)) h += '<p class="warn" style="margin:10px 0 0">Deload week: half the sets, same weights.</p>';
    if (wk >= 1 && wk <= 3) h += '<p class="dim" style="margin:10px 0 0">Warm up first, then every working set at the target weight. Stop about three reps short of failure.</p>';
    h += '</div><div class="card">';
    exs.forEach(function (ex, xi) {
      var n = P.setsFor(ex, wk), tgt = P.targetFor(ex, wk, S.lifts, d, S.breakEnd), last = P.lastEntry(S.lifts, ex.id, d);
      var range = ex.lo ? (ex.lo === ex.hi ? ex.lo : ex.lo + '–' + ex.hi) + ' reps' : '';
      var rows = ex.sides ? n * 2 : n;
      var kind0 = P.kindOf(ex);
      if (kind0 === 'time' || kind0 === 'timeload') range = '';
      h += '<div class="ex"><h3>' + esc(ex.name) + '</h3>';
      if (ex.options) {
        h += '<div class="row" style="margin:6px 0 8px">';
        ex.options.forEach(function (o) { h += '<button type="button" class="small ' + (o.id === ex.id ? '' : 'ghost') + '" data-variant="' + esc(ex.slot) + '" data-vid="' + esc(o.id) + '">' + esc(o.name) + '</button>'; });
        h += '</div>';
      }
      h += '<div class="dim">' + n + (n === 1 ? ' set' : ' sets') + (ex.sides ? ' per side' : '') + (range ? ' × ' + range : '') + (P.holdFor(ex) && !ex.note ? ' · ' + P.holdFor(ex) + ' seconds each' : '') + (ex.note ? ' · ' + esc(ex.note) : '') + '</div>';
      var unit = unitOf(ex), sv0 = saved && saved.ex[ex.id] && saved.ex[ex.id][0], kind = P.kindOf(ex), hold = P.holdFor(ex);
      if (tgt) h += '<div class="target">Load ' + toDisp(tgt.weight, unit, true) + ' ' + unit + ' (' + other(unit === 'kg' ? Math.round(tgt.weight / P.KG * 2) / 2 * P.KG : tgt.weight, unit) + ') · ' + esc(tgt.why) + '</div>';
      if (last) h += '<div class="dim" style="margin-bottom:8px">Last (' + esc(last.date.slice(5)) + '): ' + setsLine(last.sets, unit, kind) + (last.rir !== null ? ' · ' + (last.rir >= 4 ? '4+' : last.rir) + ' left' : '') + '</div>';
      var g = P.guideFor(ex), det = '', firstLb = sv0 && sv0.w ? sv0.w : (tgt ? tgt.weight : 0);
      if (kind === 'timeload') h += '<div class="dim" id="cv-' + xi + '" style="margin-bottom:6px">' + esc(convText(firstLb, unit)) + '</div>';
      else if (kind !== 'load') { /* no weight to convert or load */ }
      else if (g.bar || g.ez || g.db) h += '<div class="plates"><div id="cv-' + xi + '">' + esc(convText(firstLb, unit)) + '</div><div id="pl-' + xi + '">' + esc(plateLine(ex, firstLb) || 'Enter a weight in set 1 to see what to load.') + '</div></div>';
      else h += '<div class="dim" id="cv-' + xi + '" style="margin-bottom:6px">' + esc(convText(firstLb, unit)) + '</div>';
      if (g.bar && tgt) {
        var wu = P.warmups(tgt.weight);
        if (wu.length) det += '<p><b>Warm-up:</b> ' + wu.map(function (u) { return toDisp(u.w, unit, true) + ' ' + unit + ' × ' + u.r; }).join(', ') + '</p>';
      }
      if (g.cue) det += '<p><b>Cues:</b> ' + esc(g.cue) + '</p>';
      det += '<p><b>Rest:</b> ' + (P.restFor(ex) === 150 ? '2 to 3 minutes' : '60 to 90 seconds') + '</p>';
      h += '<details><summary>' + (kind === 'load' ? 'Warm-up and cues' : 'Cues') + '</summary>' + det + '</details>';
      var i, sv;
      if (kind === 'time' || kind === 'timeload') {
        var split = P.splitHold(ex), four = split || kind === 'timeload';
        if (split) h += '<p class="dim" style="margin:0 0 8px">If you have to release and re-engage, tap the timer bar when you first release. The set still counts for the full time, and your first unbroken hold is recorded so you can watch it grow.</p>';
        h += '<div class="sets' + (four ? ' four' : '') + '"><span></span>' +
          (kind === 'timeload' ? '<button type="button" class="ghost small unit" data-unit="' + xi + '" aria-label="' + esc(ex.name) + ' unit, now ' + unit + '">' + unit + '</button>' : '') +
          '<span>' + (split ? 'total s' : 'seconds') + '</span>' + (split ? '<span>first hold s</span>' : '') + '<span>timer</span>';
        for (i = 0; i < rows; i++) {
          sv = saved && saved.ex[ex.id] && saved.ex[ex.id][i];
          var lab = ex.sides ? (Math.floor(i / 2) + 1) + (i % 2 ? 'R' : 'L') : (i + 1);
          h += '<span>' + lab + '</span>';
          if (kind === 'timeload') h += '<input inputmode="decimal" aria-label="' + esc(ex.name) + ' set ' + lab + ' weight" data-x="' + xi + '" data-s="' + i + '" data-k="w" value="' + (sv && sv.w ? toDisp(sv.w, unit) : (tgt ? toDisp(tgt.weight, unit, true) : '')) + '">';
          h += '<input inputmode="numeric" aria-label="' + esc(ex.name) + ' set ' + lab + ' seconds" data-x="' + xi + '" data-s="' + i + '" data-k="r" value="' + (sv && sv.r ? sv.r : '') + '">';
          if (split) h += '<input inputmode="numeric" aria-label="' + esc(ex.name) + ' set ' + lab + ' first hold seconds" data-x="' + xi + '" data-s="' + i + '" data-k="f" value="' + (sv && sv.f ? sv.f : '') + '">';
          h += '<button type="button" class="ghost small hold" data-hold="' + xi + '" data-hs="' + i + '">' + hold + ' s</button>';
        }
        h += '</div>';
      } else if (kind === 'reps') {
        h += '<div class="sets two"><span></span><span>reps</span>';
        for (i = 0; i < n; i++) {
          sv = saved && saved.ex[ex.id] && saved.ex[ex.id][i];
          h += '<span>' + (i + 1) + '</span><input inputmode="numeric" aria-label="' + esc(ex.name) + ' set ' + (i + 1) + ' reps" data-x="' + xi + '" data-s="' + i + '" data-k="r" value="' + (sv && sv.r ? sv.r : '') + '">';
        }
        h += '</div>';
      } else {
        h += '<div class="sets"><span></span><button type="button" class="ghost small unit" data-unit="' + xi + '" aria-label="' + esc(ex.name) + ' unit, now ' + unit + '">' + unit + ' · change</button><span>reps</span>';
        for (i = 0; i < n; i++) {
          sv = saved && saved.ex[ex.id] && saved.ex[ex.id][i];
          var w = sv && sv.w ? toDisp(sv.w, unit) : (tgt ? toDisp(tgt.weight, unit, true) : '');
          h += '<span>' + (i + 1) + '</span><input inputmode="decimal" aria-label="' + esc(ex.name) + ' set ' + (i + 1) + ' weight" data-x="' + xi + '" data-s="' + i + '" data-k="w" value="' + w + '">' +
            '<input inputmode="numeric" aria-label="' + esc(ex.name) + ' set ' + (i + 1) + ' reps" data-x="' + xi + '" data-s="' + i + '" data-k="r" value="' + (sv && sv.r ? sv.r : '') + '">';
        }
        h += '</div>';
      }
      if (ex.step && kind === 'load') {
        var sr = saved && saved.rir ? saved.rir[ex.id] : null;
        h += '<label for="rir-' + xi + '" style="margin-top:10px">Reps you had left on the last set</label><select id="rir-' + xi + '" data-rir="' + xi + '"><option value="">Not logged</option>';
        [[0, '0: nothing left'], [1, '1'], [2, '2'], [3, '3'], [4, '4 or more']].forEach(function (o) { h += '<option value="' + o[0] + '"' + (sr === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; });
        h += '</select>';
      }
      h += '<button type="button" class="ghost small" style="margin-top:10px" data-form="' + xi + '">Form check</button></div>';
    });
    h += '</div><button type="button" id="lift-save">Save session</button><button type="button" class="ghost" id="send-lift" style="margin-top:8px">Send session to Claude</button><p class="dim" style="margin-top:8px">Sets save as you type. Leave a set empty if you skipped it. Exercises with no weight only ask for reps or seconds.</p>';
    view.innerHTML = h;

    document.getElementById('ses').onchange = function () { liftDay = this.value; renderLift(); };
    function collect() {
      var rec = { session: liftDay, ex: {}, rir: {} }, any = false, prev = S.lifts[d] && S.lifts[d].session === liftDay ? S.lifts[d] : null;
      if (prev) Object.keys(prev.ex).forEach(function (id) { if (!exs.some(function (e) { return e.id === id; })) rec.ex[id] = prev.ex[id]; });
      each('select[data-rir]', function (sel) { if (sel.value !== '') rec.rir[exs[+sel.getAttribute('data-rir')].id] = +sel.value; });
      each('input[data-x]', function (inp) {
        var ex = exs[+inp.getAttribute('data-x')], si = +inp.getAttribute('data-s'), k = inp.getAttribute('data-k');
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
        if (inp.getAttribute('data-k') === 'r' && num(inp.value) > 0) startRest(P.restFor(exs[+inp.getAttribute('data-x')]));
      });
    });
    each('select[data-rir]', function (sel) { sel.addEventListener('change', collect); });
    each('[data-hold]', function (b) {
      b.onclick = function () {
        var ex = exs[+b.getAttribute('data-hold')];
        var inp = view.querySelector('input[data-x="' + b.getAttribute('data-hold') + '"][data-s="' + b.getAttribute('data-hs') + '"]');
        var sel = 'input[data-x="' + b.getAttribute('data-hold') + '"][data-s="' + b.getAttribute('data-hs') + '"]';
        inp = view.querySelector(sel + '[data-k="r"]');
        var fin = view.querySelector(sel + '[data-k="f"]');
        startHold(P.holdFor(ex), P.splitHold(ex), function (held, first) {
          if (held > 0 && inp) { inp.value = held; if (fin) fin.value = first || held; collect(); }
          if (held >= P.holdFor(ex)) startRest(P.restFor(ex));
        });
      };
    });
    each('input[data-k="w"][data-s="0"]', function (inp) {
      inp.addEventListener('input', function () {
        var xi = +inp.getAttribute('data-x'), ex = exs[xi], el = document.getElementById('pl-' + xi), cv = document.getElementById('cv-' + xi);
        var lbNow = fromDisp(num(inp.value) || 0, unitOf(ex));
        if (cv) cv.textContent = convText(lbNow, unitOf(ex));
        if (el) el.textContent = plateLine(ex, lbNow) || 'Enter a weight in set 1 to see what to load.';
      });
    });
    each('[data-variant]', function (b) {
      b.onclick = function () {
        var y = window.scrollY; collect(); S.variants[b.getAttribute('data-variant')] = b.getAttribute('data-vid'); save(); renderLift(); window.scrollTo(0, y);
      };
    });
    each('[data-unit]', function (b) {
      b.onclick = function () {
        var ex = exs[+b.getAttribute('data-unit')], y = window.scrollY;
        collect(); S.units[ex.id] = unitOf(ex) === 'kg' ? 'lb' : 'kg'; save(); renderLift(); window.scrollTo(0, y);
      };
    });
    document.getElementById('lift-save').onclick = function () { toast(collect() ? 'Session saved' : 'Enter reps for at least one set'); };
    document.getElementById('send-lift').onclick = function () { collect(); renderSend({ back: 'lift', session: liftDay }); };
    each('[data-form]', function (b) { b.onclick = function () { collect(); renderSend({ back: 'lift', session: liftDay, ex: exs[+b.getAttribute('data-form')] }); }; });
  }

  /* ---------- Send to Claude ---------- */
  function setsLine(sets, unit, kind) {
    var u = unit || 'lb', any = false;
    if (kind === 'time') return sets.filter(function (x) { return x && x.r > 0; }).map(function (x) { return x.r + 's' + (x.f && x.f < x.r ? ' (first hold ' + x.f + 's)' : ''); }).join(', ');
    if (kind === 'timeload') { var tl = sets.filter(function (x) { return x && x.r > 0; }).map(function (x) { if (x.w) any = true; return (x.w ? toDisp(x.w, u) + ' for ' : '') + x.r + 's'; }).join(', '); return tl + (any ? ' (' + u + ')' : ''); }
    var out = sets.filter(function (x) { return x && x.r > 0; }).map(function (x) { if (x.w) any = true; return (x.w ? toDisp(x.w, u) + '×' : '') + x.r; }).join(', ');
    return out + (any ? ' (' + u + ')' : '');
  }
  function sessionLines(d) {
    var lf = S.lifts[d], out = [];
    if (!lf) return out;
    P.exAll(lf.session).forEach(function (ex) {
      var line = setsLine(lf.ex[ex.id] || [], unitOf(ex), P.kindOf(ex));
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
    var unit = unitOf(ex), now = S.lifts[d] && S.lifts[d].ex[ex.id] ? setsLine(S.lifts[d].ex[ex.id], unit, P.kindOf(ex)) : '';
    L.push('FORM CHECK: ' + ex.name + ', ' + d + ' (' + phaseLine(d) + ')');
    L.push('Plan: ' + P.setsFor(ex, wk) + ' sets' + (ex.lo ? ' x ' + ex.lo + '-' + ex.hi + ' reps' : '') + (tgt ? ', target ' + toDisp(tgt.weight, unit, true) + ' ' + unit : '') + (P.holdFor(ex) ? ', ' + P.holdFor(ex) + ' s holds' : ''));
    if (now) L.push('Today: ' + now);
    if (last) L.push('Last time (' + last.date + '): ' + setsLine(last.sets, unit, P.kindOf(ex)));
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
      rows += '<tr><td>' + esc(k.slice(5)) + '</td><td>' + fmt(v.waist) + '</td><td>' + fmt(P.ratio(v.shoulders, v.waist), 3) + '</td><td>' + fmt(v.bf) + '</td><td>' + fmt(v.ffm) + '</td></tr>';
    });
    var h = '';
    if (waist.length >= 2) h += '<p class="dim" style="margin-bottom:4px">Narrowest waist (in). Goal 30 to 30.5.</p>' + lineChart(waist, 'Narrowest waist over time', function (v) { return v.toFixed(1); });
    if (rat.length >= 2) h += '<p class="dim" style="margin:10px 0 4px">Shoulder to waist ratio. Goal 1.618.</p>' + lineChart(rat, 'Shoulder to waist ratio over time', function (v) { return v.toFixed(2); });
    if (waist.length < 2) h += '<p class="dim">Charts appear after two check-ins.</p>';
    var lean = [];
    ks.forEach(function (k) { if (S.checks[k].ffm > 0) lean.push({ d: k, v: +S.checks[k].ffm }); });
    if (lean.length >= 2) h += '<p class="dim" style="margin:10px 0 4px">Fat-free weight from your scale (lb).</p>' + lineChart(lean, 'Fat-free weight over time', function (v) { return v.toFixed(1); });
    return h + '<table style="margin-top:10px"><tr><th>Date</th><th>Waist</th><th>Ratio</th><th>BF %</th><th>Lean lb</th></tr>' + rows + '</table>';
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
      L.push('Tape (' + lc.date + '): waist ' + fmt(v.waist) + ', navel ' + fmt(v.navel) + ', shoulders ' + fmt(v.shoulders) + ', ratio ' + fmt(ra, 3) + ', tape body fat ' + fmt(bf) + '%' + (v.bf ? ', scale body fat ' + fmt(v.bf) + '%' : '') + (v.ffm ? ', fat-free weight ' + fmt(v.ffm) + ' lb' : ''));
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
      P.exAll(lf.session).forEach(function (ex) {
        var sets = (lf.ex[ex.id] || []).filter(function (s) { return s && s.r > 0; });
        if (sets.length) parts.push(ex.name + ' ' + setsLine(sets, unitOf(ex), P.kindOf(ex)));
      });
      L.push(dd + ' ' + lf.session.toUpperCase() + ': ' + parts.join('; '));
    }
    var off = [];
    for (i = 6; i >= 0; i--) { var e = S.days[P.addDays(d, -i)]; if (e && e.extra) e.extra.forEach(function (it) { off.push(it.name); }); }
    if (off.length) L.push('Off-plan items: ' + off.join(', '));
    return L.join('\n');
  }
  var weekView = 'week';
  function delta(a, b, dp, unit) {
    if (a === null || a === undefined || b === null || b === undefined || !(a > 0) || !(b > 0)) return '–';
    var x = b - a; return (x > 0 ? '+' : '') + x.toFixed(dp) + (unit || '');
  }
  function overallText() {
    var d = today(), o = P.overall(S, d), L = ['RECOMP OVERALL as of ' + d + ' (' + phaseLine(d) + ')'];
    if (o.first !== null) L.push('Weight: ' + fmt(o.first) + ' lb (first week avg, from ' + o.firstDate + ') to ' + fmt(o.last) + ' lb (latest week avg), change ' + delta(o.first, o.last, 1, ' lb') + (o.perWeek !== null ? ', ' + fmt(o.perWeek, 2) + ' lb lost per week over ' + fmt(o.weeks, 1) + ' weeks' : '') + ', ' + o.weighIns + ' weigh-ins');
    if (o.checks) {
      var a = o.checks.first, b = o.checks.last;
      L.push('Check-ins: ' + o.checks.n + ' (' + o.checks.firstDate + ' to ' + o.checks.lastDate + ')');
      L.push('Waist ' + fmt(a.waist) + ' to ' + fmt(b.waist) + ' in | Ratio ' + fmt(P.ratio(a.shoulders, a.waist), 3) + ' to ' + fmt(P.ratio(b.shoulders, b.waist), 3) + ' | Scale body fat ' + fmt(a.bf) + ' to ' + fmt(b.bf) + '% | Fat-free weight ' + fmt(a.ffm) + ' to ' + fmt(b.ffm) + ' lb');
    }
    L.push('Sessions logged in total: ' + o.sessions);
    o.lifts.forEach(function (x) {
      var u = unitOf(x.ex);
      var tm = P.kindOf(x.ex) === 'timeload' ? 's' : '';
      L.push(x.ex.name + ': ' + toDisp(x.first.w, u) + '×' + x.first.r + tm + ' to ' + toDisp(x.last.w, u) + '×' + x.last.r + tm + ' ' + u + ' (' + x.n + (x.n === 1 ? ' session)' : ' sessions)'));
    });
    return L.join('\n');
  }
  function allTimeChart() {
    var ks = Object.keys(S.days).filter(function (k) { return S.days[k].weight > 0; }).sort();
    if (ks.length < 2) return '<p class="dim">The chart appears after two weigh-ins.</p>';
    var span = P.daysBetween(ks[0], ks[ks.length - 1]) || 1, pts = ks.map(function (k) { return { x: P.daysBetween(ks[0], k) / span, w: +S.days[k].weight }; });
    var lo = Math.min.apply(null, pts.map(function (p) { return p.w; })) - 1, hi = Math.max.apply(null, pts.map(function (p) { return p.w; })) + 1;
    var W = 320, H = 140, X = function (v) { return 34 + v * (W - 42); }, Y = function (v) { return 8 + (hi - v) / (hi - lo) * (H - 28); };
    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Weight since the first weigh-in">';
    [hi, (hi + lo) / 2, lo].forEach(function (v) { s += '<line x1="34" x2="' + (W - 8) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" stroke="#2e3138"/><text x="0" y="' + (Y(v) + 4) + '" fill="#a39e92" font-size="10">' + v.toFixed(1) + '</text>'; });
    pts.forEach(function (p) { s += '<circle cx="' + X(p.x).toFixed(1) + '" cy="' + Y(p.w).toFixed(1) + '" r="1.8" fill="#6f6b62"/>'; });
    var avg = [];
    ks.forEach(function (k) { var a = P.weekAvg(S.days, k); if (a.n >= 3) avg.push({ x: P.daysBetween(ks[0], k) / span, w: a.avg }); });
    if (avg.length > 1) s += '<path d="' + avg.map(function (p, i) { return (i ? 'L' : 'M') + X(p.x).toFixed(1) + ' ' + Y(p.w).toFixed(1); }).join(' ') + '" fill="none" stroke="#b8492f" stroke-width="2.2"/>';
    s += '<text x="34" y="' + (H - 2) + '" fill="#a39e92" font-size="10">' + ks[0].slice(5) + '</text><text x="' + (W - 8) + '" y="' + (H - 2) + '" fill="#a39e92" font-size="10" text-anchor="end">' + ks[ks.length - 1].slice(5) + '</text></svg>';
    return s + '<p class="dim" style="margin-top:6px">Dots are daily readings. The line is the 7-day average.</p>';
  }
  function renderOverall(d) {
    var o = P.overall(S, d), h = '';
    h += '<div class="card"><h2>Weight since the start</h2>';
    if (o.first === null) h += '<p class="dim">Nothing logged yet.</p>';
    else h += '<div class="big">' + delta(o.first, o.last, 1, ' lb') + '</div><p class="dim">' + fmt(o.first) + ' lb to ' + fmt(o.last) + ' lb, first week average against the latest' + (o.perWeek !== null ? '. ' + fmt(o.perWeek, 2) + ' lb a week over ' + fmt(o.weeks, 1) + ' weeks' : '') + '.</p>' + allTimeChart();
    h += '</div>';
    h += '<div class="card"><h2>Body since the first check-in</h2>';
    if (!o.checks) h += '<p class="dim">Appears after your first weekly check-in.</p>';
    else {
      var a = o.checks.first, b = o.checks.last, ra = P.ratio(a.shoulders, a.waist), rb = P.ratio(b.shoulders, b.waist);
      h += '<table><tr><th>Measure</th><th>First</th><th>Latest</th><th>Change</th></tr>' +
        '<tr><td>Waist (in)</td><td>' + fmt(a.waist) + '</td><td>' + fmt(b.waist) + '</td><td>' + delta(a.waist, b.waist, 1) + '</td></tr>' +
        '<tr><td>Navel (in)</td><td>' + fmt(a.navel) + '</td><td>' + fmt(b.navel) + '</td><td>' + delta(a.navel, b.navel, 1) + '</td></tr>' +
        '<tr><td>Shoulders (in)</td><td>' + fmt(a.shoulders) + '</td><td>' + fmt(b.shoulders) + '</td><td>' + delta(a.shoulders, b.shoulders, 1) + '</td></tr>' +
        '<tr><td>Ratio</td><td>' + fmt(ra, 3) + '</td><td>' + fmt(rb, 3) + '</td><td>' + delta(ra, rb, 3) + '</td></tr>' +
        '<tr><td>Scale body fat %</td><td>' + fmt(a.bf) + '</td><td>' + fmt(b.bf) + '</td><td>' + delta(a.bf, b.bf, 1) + '</td></tr>' +
        '<tr><td>Fat-free weight (lb)</td><td>' + fmt(a.ffm) + '</td><td>' + fmt(b.ffm) + '</td><td>' + delta(a.ffm, b.ffm, 1) + '</td></tr></table>' +
        '<p class="dim" style="margin-top:8px">' + esc(o.checks.firstDate) + ' to ' + esc(o.checks.lastDate) + ', ' + o.checks.n + ' check-ins. Goal: ratio 1.618 with a 30 to 30.5 inch waist.</p>';
    }
    h += '</div><div class="card"><h2>Lifts since the start</h2>';
    if (!o.lifts.length) h += '<p class="dim">Appears after your first logged session.</p>';
    else {
      h += '<table><tr><th>Lift</th><th>First</th><th>Latest</th></tr>';
      o.lifts.forEach(function (x) { var u = unitOf(x.ex); h += '<tr><td>' + esc(x.ex.name) + '</td><td>' + toDisp(x.first.w, u) + '×' + x.first.r + '</td><td>' + toDisp(x.last.w, u) + '×' + x.last.r + ' ' + u + '</td></tr>'; });
      h += '</table><p class="dim" style="margin-top:8px">Best set of the first and latest session. ' + o.sessions + ' sessions logged in total.</p>';
    }
    h += '</div><div class="card"><h2>Tape trend</h2>' + tapeTrend() + '</div>';
    h += '<div class="card"><h2>Send to Claude</h2><button type="button" id="copy-all">Copy overall for Claude</button><textarea id="sum-all" readonly aria-label="Overall summary" style="margin-top:10px"></textarea></div>';
    return h;
  }
  function renderWeek() {
    var d = today(), st = weekStats(d), r = P.rate(S.days, d), lc = lastCheck(), cur = S.checks[d] || {};
    var h = '<h1>Progress</h1><div class="sub">' + esc(phaseLine(d)) + '</div>' + flagsHtml(d);
    h += '<div class="row" style="margin-bottom:12px"><button type="button" class="' + (weekView === 'week' ? '' : 'ghost') + '" data-wv="week">This week</button><button type="button" class="' + (weekView === 'all' ? '' : 'ghost') + '" data-wv="all">Overall</button></div>';
    if (weekView === 'all') {
      view.innerHTML = h + renderOverall(d);
      document.getElementById('sum-all').value = overallText();
      document.getElementById('copy-all').onclick = function () { copyText(overallText(), document.getElementById('sum-all')); };
      each('[data-wv]', function (b) { b.onclick = function () { weekView = b.getAttribute('data-wv'); renderWeek(); }; });
      return;
    }
    h += '<div class="card"><h2>Rate of loss</h2><div class="big">' + (r === null ? '–' : fmt(r, 2) + ' lb') + '</div><p class="dim">Target about 1.2 lb a week. ' + esc(P.verdict(r)) + '</p>' + chart() + '</div>';
    h += '<div class="card"><h2>Last 7 days</h2><table><tr><th>Measure</th><th>Average</th><th>Target</th></tr>' +
      '<tr><td>Weight</td><td>' + fmt(st.weightAvg) + ' lb</td><td>trend down</td></tr>' +
      '<tr><td>Steps</td><td>' + fmt(st.steps, 0) + '</td><td>12,000</td></tr>' +
      '<tr><td>Sleep</td><td>' + (st.sleep === null ? '–' : Math.floor(st.sleep / 60) + 'h ' + Math.round(st.sleep % 60) + 'm') + '</td><td>7h</td></tr>' +
      '<tr><td>Calories</td><td>' + fmt(st.kcal, 0) + '</td><td>1,950–2,100</td></tr>' +
      '<tr><td>Protein</td><td>' + fmt(st.prot, 0) + ' g</td><td>170 g</td></tr>' +
      '<tr><td>Sessions</td><td>' + st.sessions + '</td><td>5 (3 minimum)</td></tr></table></div>';
    h += '<div class="card"><h2>Weekly check-in</h2><p class="dim">Same morning each week, before eating.</p>' +
      '<div class="row"><div><label for="c-waist">Narrowest waist (in)</label><input id="c-waist" inputmode="decimal" value="' + (cur.waist || '') + '"></div>' +
      '<div><label for="c-navel">Waist at navel (in)</label><input id="c-navel" inputmode="decimal" value="' + (cur.navel || '') + '"></div></div>' +
      '<div class="row" style="margin-top:10px"><div><label for="c-sh">Shoulders (in)</label><input id="c-sh" inputmode="decimal" value="' + (cur.shoulders || '') + '"></div>' +
      '<div><label for="c-neck">Neck (in)</label><input id="c-neck" inputmode="decimal" value="' + (cur.neck || (lc && lc.v.neck) || P.PLAN.neckIn) + '"></div></div>' +
      '<div class="row" style="margin-top:10px"><div><label for="c-bf">Scale body fat (%)</label><input id="c-bf" inputmode="decimal" value="' + (cur.bf || '') + '"></div>' +
      '<div><label for="c-ffm">Fat-free weight (lb)</label><input id="c-ffm" inputmode="decimal" value="' + (cur.ffm || '') + '"></div></div>' +
      '<p class="dim" style="margin:8px 0 0">The last two come from your scale\'s app. Treat them as a trend: water and creatine move them.</p>' +
      '<button type="button" id="c-save" style="margin-top:12px">Save check-in</button><div id="c-out" style="margin-top:12px"></div></div>';
    h += '<div class="card"><h2>Send to Claude</h2><p class="dim">Copies this week\'s numbers. Paste them into your project chat for a review.</p><button type="button" id="copy">Copy week for Claude</button><textarea id="sum" readonly aria-label="Weekly summary" style="margin-top:10px"></textarea></div>';
    view.innerHTML = h;
    each('[data-wv]', function (b) { b.onclick = function () { weekView = b.getAttribute('data-wv'); renderWeek(); }; });
    document.getElementById('sum').value = summaryText();
    drawCheck();
    document.getElementById('c-save').onclick = function () {
      var v = { waist: num(document.getElementById('c-waist').value), navel: num(document.getElementById('c-navel').value), shoulders: num(document.getElementById('c-sh').value), neck: num(document.getElementById('c-neck').value), bf: num(document.getElementById('c-bf').value), ffm: num(document.getElementById('c-ffm').value) };
      if (!v.waist && !v.navel && !v.shoulders && !v.bf && !v.ffm) { toast('Enter at least one measurement'); return; }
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
        (c.v.bf ? '<div class="stat"><span>Scale body fat</span><b>' + fmt(c.v.bf) + '%</b></div>' : '') +
        (c.v.ffm ? '<div class="stat"><span>Fat-free weight</span><b>' + fmt(c.v.ffm) + ' lb</b></div>' : '') +
        '<p class="dim" style="margin-top:6px">From ' + esc(c.date) + '. The tape estimate is a formula, not a measurement.</p>';
    }
  }

  /* ---------- Prep ---------- */
  function renderPrep() {
    var pd = S.prepDays || 7, b = P.batch(pd), pw = S.portions || {};
    var h = '<h1>Prep</h1><div class="sub">Cook in bulk, portion box by box.</div>';
    h += '<div class="card"><label for="p-days">Days to cook for</label><input id="p-days" inputmode="numeric" value="' + pd + '">' +
      '<table style="margin-top:10px"><tr><th>Batch</th><th>Raw</th><th>Portions</th></tr>' +
      '<tr><td>Ground beef</td><td>' + b.beef.raw.toLocaleString() + ' g</td><td>' + b.beef.portions + '</td></tr>' +
      '<tr><td>Chicken thigh</td><td>' + b.thigh.raw.toLocaleString() + ' g</td><td>' + b.thigh.portions + '</td></tr>' +
      '<tr><td>Rice, dry</td><td>' + b.rice.raw.toLocaleString() + ' g</td><td>' + b.rice.portions + '</td></tr>' +
      '<tr><td>Olive oil</td><td>' + b.oilTbsp + ' tbsp</td><td>at the table</td></tr></table></div>';
    if (!S.yields) S.yields = {};
    if (!S.pots) S.pots = {};
    var NAMES = { beef: 'Ground beef', thigh: 'Chicken thigh', rice: 'Rice' };
    h += '<div class="card"><h2>Portioning</h2><p class="dim">No need to weigh the whole batch. Put a box on the scale, zero it, and fill to the target. Stir the pot before and as you go so the juices spread evenly.</p></div>';
    ['beef', 'thigh', 'rice'].forEach(function (k) {
      var tgt = P.portionTarget(k, pd, S.yields[k]);
      h += '<div class="card"><h2>' + NAMES[k] + ' · ' + b[k].portions + ' boxes</h2>' +
        '<div class="big">' + fmt(tgt, 0) + ' g</div><p class="dim">per box. ' + (S.yields[k] ? 'From your last cook.' : 'An estimate until you do step 2 once.') + '</p>' +
        '<ol><li>Fill every box to ' + fmt(tgt, 0) + ' g.</li><li>Then say what happened:</li></ol>' +
        '<div class="row" style="margin-top:8px"><div><label for="lo-' + k + '">Grams</label><input id="lo-' + k + '" inputmode="decimal"></div>' +
        '<div><label for="lw-' + k + '">Which way</label><select id="lw-' + k + '"><option value="1">left in the pot</option><option value="-1">short on the last box</option></select></div></div>' +
        '<div id="lr-' + k + '" class="plates" style="margin-top:10px;display:none"></div>' +
        '<button type="button" class="ghost" id="ls-' + k + '" style="margin-top:8px;display:none">Use this for next cook</button>' +
        '<details><summary>Or weigh the whole pot</summary>' +
        '<label for="pe-' + k + '" style="margin-top:8px">Empty pot or pan (g), saved for next time</label><input id="pe-' + k + '" inputmode="decimal" value="' + (S.pots[k] || '') + '">' +
        '<label for="pf-' + k + '" style="margin-top:8px">Pot with the cooked food (g)</label><input id="pf-' + k + '" inputmode="decimal">' +
        '<div class="stat" style="margin-top:8px"><span>Each box</span><b id="pp-' + k + '">–</b></div>' +
        '<p class="dim" style="margin-top:6px">Set the hot pot on a folded towel and zero the scale first. Check the pot plus food is under your scale\'s limit, often 5 kg.</p></details></div>';
    });
    h += '<div class="card"><h2>Cook order</h2><ol><li>Rice in the rice cooker.</li><li>Thighs: dry rub, 425°F for 20 to 25 minutes, at least 165°F inside.</li><li>Brown all the beef in one pot. Do not drain.</li><li>Box the breakfast portions plain, with taco seasoning. Keep back the dinner portions for chili and BBQ.</li><li>Taco: chili powder, cumin, smoked paprika, garlic, onion, oregano, salt.</li><li>Chili: diced tomatoes, 2 tbsp tomato paste, onion, garlic, chili powder, cumin. Simmer 15 minutes.</li><li>BBQ: 3 tbsp tomato paste, 2 tbsp cider vinegar, smoked paprika, garlic, mustard powder.</li><li>Chili and BBQ: the sauce adds weight, so fill their boxes by eye, then weigh two and even them out.</li><li>Fridge for 4 days, freeze the rest.</li></ol></div>';
    view.innerHTML = h;
    bindInput('p-days', function (v) { var n = Math.round(num(v) || 0); if (n >= 1 && n <= 14) { S.prepDays = n; } }, function () { renderPrep(); });
    ['beef', 'thigh', 'rice'].forEach(function (k) {
      var tgt = Math.round(P.portionTarget(k, pd, S.yields[k])), pending = null;
      function left() {
        var g = num(document.getElementById('lo-' + k).value), way = +document.getElementById('lw-' + k).value, out = document.getElementById('lr-' + k), btn = document.getElementById('ls-' + k);
        if (g === null) { out.style.display = 'none'; btn.style.display = 'none'; pending = null; return; }
        pending = P.calibrate(k, pd, tgt, g * way);
        var per = Math.abs(pending.perBox);
        out.style.display = 'block'; btn.style.display = 'block';
        out.textContent = (g === 0 ? 'Spot on. ' : way > 0 ? 'Add about ' + fmt(per, 0) + ' g to each box to use it up. ' : 'Take about ' + fmt(per, 0) + ' g from each full box to top up the last one. ') + 'True portion: ' + fmt(pending.portion, 0) + ' g.';
      }
      document.getElementById('lo-' + k).addEventListener('input', left);
      document.getElementById('lw-' + k).addEventListener('change', left);
      document.getElementById('ls-' + k).onclick = function () {
        if (!pending) return;
        S.yields[k] = pending.yieldFactor; if (!S.portions) S.portions = {}; S.portions[k] = pending.portion; save(); toast('Saved. Next cook targets ' + fmt(pending.portion, 0) + ' g.'); renderPrep();
      };
      function pot() {
        var e = num(document.getElementById('pe-' + k).value), f = num(document.getElementById('pf-' + k).value), o = document.getElementById('pp-' + k);
        if (e !== null) { S.pots[k] = e; save(); }
        if (e === null || f === null || f <= e) { o.textContent = '–'; return; }
        var food = f - e, each = food / b[k].portions;
        o.textContent = fmt(each, 0) + ' g';
        S.yields[k] = food / b[k].raw; if (!S.portions) S.portions = {}; S.portions[k] = each; save();
      }
      document.getElementById('pe-' + k).addEventListener('input', pot);
      document.getElementById('pf-' + k).addEventListener('input', pot);
    });
  }

  /* ---------- More ---------- */
  function renderMore() {
    var h = '<h1>More</h1><div class="sub">Plan rules and backup. App version ' + VERSION + '.</div>';
    h += '<div class="card"><h2>Plan</h2><table>' +
      '<tr><td>Calories</td><td>2,100 training · 1,950 rest</td></tr><tr><td>Protein</td><td>170 g or more</td></tr><tr><td>Fat</td><td>80 g or more</td></tr>' +
      '<tr><td>Carbs</td><td>137.5–175 g</td></tr><tr><td>Steps</td><td>10,000 floor · 12,000 target</td></tr><tr><td>Deloads</td><td>Weeks 6 and 12</td></tr></table></div>';
    h += '<div class="card"><h2>Rules</h2><ol><li>Losing more than 1.5 lb a week for two weeks after week 2: eat 2,100 every day.</li><li>Lifts dropping two sessions running: eat 2,100 every day.</li><li>Stalled more than 10 days: add steps before cutting food.</li><li>Minimum week: Monday, Tuesday and Thursday sessions.</li><li>After any break: first scheduled day back, at 90% of your last weights.</li></ol></div>';
    var vo = vacOn();
    h += '<div class="card"><h2>Vacation mode</h2><p class="dim">Sets maintenance calories and pauses the warning flags. When you switch it off after 5 or more days, lifts restart at 90%.</p>' +
      '<button type="button" class="' + (vo ? '' : 'ghost') + '" id="vac">' + (vo ? 'On since ' + esc(S.vacation.since) + ' · switch off' : 'Switch on') + '</button></div>';
    h += '<div class="card"><label for="s-supps">Daily supplements</label><textarea id="s-supps" style="font-size:15px;min-height:130px">' + esc(S.supps === undefined ? 'Creatine' : S.supps) + '</textarea><p class="dim" style="margin:8px 0 0">One time of day per line, like: 5:00 am = Creatine, Zinc 25 mg. A time that matches a meal also shows under that meal. Leave empty to hide the list.</p></div>';
    var fc = P.foodConfig(S.food), fl = (S.food && S.food.label) || {};
    var FN = { beef: 'Ground beef, raw', thigh: 'Chicken thigh, raw', rice: 'Rice, dry' };
    h += '<div class="card"><h2>Food values</h2><p class="dim">Type in what your package label says. Leave a food alone to keep the plan\'s figure. Butcher beef with no label: 90% lean is about 20 protein and 10 fat per 100 g; 87% is about 18 and 13.</p>';
    ['beef', 'thigh', 'rice'].forEach(function (k) {
      var L = fl[k] || { g: 100, p: fc.per100[k][0], c: fc.per100[k][1], f: fc.per100[k][2] };
      h += '<div class="grp" style="margin-top:14px">' + FN[k] + '</div>' +
        '<div class="row" style="margin-top:6px"><div><label for="fv-' + k + '-g">Serving (g)</label><input id="fv-' + k + '-g" inputmode="decimal" value="' + trim(L.g) + '"></div>' +
        '<div><label for="fv-' + k + '-p">Protein</label><input id="fv-' + k + '-p" inputmode="decimal" value="' + trim(L.p) + '"></div>' +
        '<div><label for="fv-' + k + '-c">Carbs</label><input id="fv-' + k + '-c" inputmode="decimal" value="' + trim(L.c) + '"></div>' +
        '<div><label for="fv-' + k + '-f">Fat</label><input id="fv-' + k + '-f" inputmode="decimal" value="' + trim(L.f) + '"></div></div>' +
        '<label for="fr-' + k + '" style="margin-top:8px">' + (k === 'rice' ? 'Dry' : 'Raw') + ' grams per day</label><input id="fr-' + k + '" inputmode="decimal" value="' + trim(fc.raw[k]) + '">';
    });
    [['scoop', 'Protein powder, 1 scoop'], ['cake', 'Rice cake, 1 cake']].forEach(function (r) {
      var u = fc.unit[r[0]];
      h += '<div class="grp" style="margin-top:14px">' + r[1] + '</div><div class="row" style="margin-top:6px">' +
        '<div><label for="fu-' + r[0] + '-p">Protein</label><input id="fu-' + r[0] + '-p" inputmode="decimal" value="' + trim(u[0]) + '"></div>' +
        '<div><label for="fu-' + r[0] + '-c">Carbs</label><input id="fu-' + r[0] + '-c" inputmode="decimal" value="' + trim(u[1]) + '"></div>' +
        '<div><label for="fu-' + r[0] + '-f">Fat</label><input id="fu-' + r[0] + '-f" inputmode="decimal" value="' + trim(u[2]) + '"></div></div>';
    });
    h += '<div class="grp" style="margin-top:14px">Olive oil, tablespoons</div><div class="row" style="margin-top:6px">' +
      '<div><label for="fo-m1">With breakfast</label><input id="fo-m1" inputmode="numeric" value="' + fc.oil.m1 + '"></div>' +
      '<div><label for="fo-m4">With dinner</label><input id="fo-m4" inputmode="numeric" value="' + fc.oil.m4 + '"></div></div>' +
      '<div id="food-out" class="plates" style="margin-top:14px"></div>' +
      '<button type="button" class="ghost" id="food-reset" style="margin-top:8px">Reset to plan figures</button></div>';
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
    function foodOut() {
      var all = { m1: 1, m2: 1, m3: 1, m4: 1 }, a = P.dayTotals('train', all, []), b = P.dayTotals('rest', all, []), t = P.PLAN.targets;
      function line(name, x, g) { return name + ': ' + fmt(x.kcal, 0) + ' kcal · ' + fmt(x.p) + ' P · ' + fmt(x.c) + ' C · ' + fmt(x.f) + ' F (target ' + g.kcal + ', ' + g.p + ' P, ' + g.f + ' F)'; }
      document.getElementById('food-out').innerHTML = '<div>' + esc(line('Training day', a, t.train)) + '</div><div style="color:var(--ink);font-weight:400;margin-top:4px">' + esc(line('Rest day', b, t.rest)) + '</div>';
    }
    function foodRead() {
      if (!S.food) S.food = {};
      var F = S.food; F.label = F.label || {}; F.per100 = F.per100 || {}; F.raw = F.raw || {}; F.unit = F.unit || {}; F.oil = F.oil || {};
      ['beef', 'thigh', 'rice'].forEach(function (k) {
        var g = num(document.getElementById('fv-' + k + '-g').value), pp = num(document.getElementById('fv-' + k + '-p').value), cc = num(document.getElementById('fv-' + k + '-c').value), ff = num(document.getElementById('fv-' + k + '-f').value), raw = num(document.getElementById('fr-' + k).value);
        if (g > 0 && pp !== null && cc !== null && ff !== null && pp >= 0 && cc >= 0 && ff >= 0) { F.label[k] = { g: g, p: pp, c: cc, f: ff }; F.per100[k] = [pp * 100 / g, cc * 100 / g, ff * 100 / g]; }
        if (raw > 0) F.raw[k] = raw;
      });
      ['scoop', 'cake'].forEach(function (k) {
        var pp = num(document.getElementById('fu-' + k + '-p').value), cc = num(document.getElementById('fu-' + k + '-c').value), ff = num(document.getElementById('fu-' + k + '-f').value);
        if (pp !== null && cc !== null && ff !== null && pp >= 0 && cc >= 0 && ff >= 0) F.unit[k] = [pp, cc, ff];
      });
      ['m1', 'm4'].forEach(function (k) { var n = num(document.getElementById('fo-' + k).value); if (n !== null && n >= 0 && n <= 4) F.oil[k] = n; });
      P.setFood(F); save(); foodOut();
    }
    each('[id^="fv-"],[id^="fr-"],[id^="fu-"],[id^="fo-"]', function (el) { el.addEventListener('input', foodRead); });
    document.getElementById('food-reset').onclick = function () { delete S.food; P.setFood(null); save(); toast('Food values reset'); renderMore(); };
    foodOut();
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
        S = d; P.setFood(S.food); save(); toast('Backup restored');
      } catch (e) { toast('That is not a valid backup'); }
    };
    document.getElementById('erase').onclick = function () { document.getElementById('erase2').style.display = 'block'; };
    document.getElementById('erase-yes').onclick = function () { S = blank(); P.setFood(null); save(); toast('Erased'); renderMore(); };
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
  var restEl = document.getElementById('rest'), restEnd = 0, restTick = null, holdState = null, audio = null;
  function clock(left) { return Math.floor(left / 60) + ':' + (left % 60 < 10 ? '0' : '') + (left % 60); }
  function startRest(sec) {
    holdState = null; restEnd = Date.now() + sec * 1000; clearInterval(restTick); drawRest(); restTick = setInterval(drawRest, 500);
  }
  function drawRest() {
    var left = Math.ceil((restEnd - Date.now()) / 1000);
    if (left < -90) { stopRest(); return; }
    restEl.className = left > 0 ? 'on' : 'on go';
    restEl.textContent = left > 0 ? 'Rest ' + clock(left) + ' · tap to clear' : 'Go · next set';
  }
  function stopRest() { clearInterval(restTick); restTick = null; restEl.className = ''; }
  // Beeps are scheduled at tap time so the phone allows them. They follow the ringer switch.
  function beepAt(ctx, when, freq, len) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = freq; g.gain.value = 0.25; o.connect(g); g.connect(ctx.destination); o.start(when); o.stop(when + len);
  }
  // A 3 second get-set count, then the hold. done(secondsHeld) runs at the end or when stopped early.
  function startHold(sec, split, done) {
    var lead = 3, t0 = Date.now();
    clearInterval(restTick);
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (AC) { audio = audio || new AC(); if (audio.resume) audio.resume(); var n0 = audio.currentTime; beepAt(audio, n0 + lead, 880, 0.15); beepAt(audio, n0 + lead + sec, 1320, 0.2); beepAt(audio, n0 + lead + sec + 0.3, 1320, 0.35); }
    } catch (e) {}
    holdState = { start: t0 + lead * 1000, end: t0 + (lead + sec) * 1000, sec: sec, done: done, split: split, first: 0 };
    drawHold(); restTick = setInterval(drawHold, 200);
  }
  function drawHold() {
    var h = holdState, now = Date.now();
    if (!h) return;
    if (now < h.start) { restEl.className = 'on'; restEl.textContent = 'Get set ' + Math.ceil((h.start - now) / 1000); return; }
    if (now >= h.end) { holdState = null; clearInterval(restTick); restTick = null; restEl.className = ''; h.done(h.sec, h.first || h.sec); return; }
    var left = clock(Math.ceil((h.end - now) / 1000));
    restEl.className = 'on hold';
    restEl.textContent = h.split && !h.first ? 'Hold ' + left + ' · tap when you release' : h.split ? 'Re-engage ' + left + ' · first hold ' + h.first + ' s · tap to stop' : 'Hold ' + left + ' · tap to stop';
  }
  restEl.onclick = function () {
    var h = holdState;
    if (h && Date.now() < h.start) { holdState = null; stopRest(); try { if (audio && audio.suspend) { audio.suspend(); audio = null; } } catch (e0) {} return; }
    if (h && h.split && !h.first) { h.first = Math.max(1, Math.floor((Date.now() - h.start) / 1000)); drawHold(); return; }
    if (h) {
      holdState = null; stopRest();
      try { if (audio && audio.suspend) { audio.suspend(); audio = null; } } catch (e) {}
      var heldNow = Math.max(0, Math.floor((Date.now() - h.start) / 1000));
      h.done(heldNow, h.first || heldNow);
      return;
    }
    stopRest();
  };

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
