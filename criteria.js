// The criteria behind a plan, and what follows from them. No page code here, so it can be run and checked on its own.
// Criteria are kept in plain terms (times as "HH:MM", hours, minutes) and turned into minutes by schedule().
const Criteria = (() => {
  const KINDS = { wait: 'Waiting', plan: 'Planning, not doing', others: "Other people's demands", drift: 'Drifting' };
  const WORK = 'a-work'; // travel goes around the area with this id
  const num = (v, lo, hi, d) => { const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v; return typeof n === 'number' && isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
  const str = (v, n, d = '') => typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : d;
  const mins = t => { const m = /^(\d{1,2}):(\d{2})$/.exec(t || ''); return m && m[1] < 24 && m[2] < 60 ? m[1] * 60 + +m[2] : null; };
  const time = (v, d) => mins(v) === null ? d : v.padStart(5, '0');
  const clock = m => { m = ((Math.round(m) % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
  const list = (v, n) => Array.isArray(v) ? v.filter(x => x && typeof x === 'object').slice(0, n) : [];

  // Every plan goes through here, whether it was typed, saved earlier or written by Claude.
  function clean(raw) {
    const r = raw && typeof raw === 'object' ? raw : {}, used = new Set();
    const id = (v, name, pre) => {
      let base = String(v || name || pre).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32) || pre, x = base, n = 2;
      while (used.has(x)) x = base + '-' + n++;
      used.add(x); return x;
    };
    const t = r.travel && typeof r.travel === 'object' ? r.travel : null;
    const c = {
      wake: time(r.wake, '06:00'), bed: time(r.bed, '22:00'), minSleep: num(r.minSleep, 3, 12, 6), gap: num(r.gap, 0, 30, 5),
      wasteOk: num(r.wasteOk, 0, 12, 2), wasteHeavy: num(r.wasteHeavy, 0, 16, 5),
      travel: t ? { name: str(t.name, 40, 'work'), out: num(t.out, 0, 240, 0), back: num(t.back, 0, 240, 0) } : null,
      areas: list(r.areas, 12).map((a, i) => ({
        id: id(a.id, a.name, 'area'), name: str(a.name, 50, 'Area'), rank: num(a.rank, 1, 99, i + 1), urgent: a.urgent === true,
        minWeekday: num(a.minWeekday, 0, 16, 0), minWeekend: num(a.minWeekend, 0, 16, 0),
        activities: list(a.activities, 15).map(x => ({ id: id(x.id, x.name, 'activity'), name: str(x.name, 70, 'Activity'), weekday: num(x.weekday, 0, 16, 0), weekend: num(x.weekend, 0, 16, 0), start: time(x.start, ''), weekendStart: time(x.weekendStart, ''), heldWeekday: x.heldWeekday === true, heldWeekend: x.heldWeekend === true })),
        metrics: list(a.metrics, 8).map(x => ({
          id: id(x.id, x.name, 'metric'), name: str(x.name, 60, 'Metric'), unit: str(x.unit, 16), kind: x.kind === 'level' ? 'level' : 'add',
          per: ['day', 'week', 'total'].includes(x.per) ? x.per : 'week', dir: x.dir === 'max' ? 'max' : 'min',
          target: x.target === null || x.target === undefined || x.target === '' ? null : num(x.target, 0, 1e6, null), suggested: x.suggested === true, from: ['hours', 'lost'].includes(x.from) ? x.from : ''
        }))
      })),
      wasters: list(r.wasters, 12).map(x => ({ id: id(x.id, x.name, 'waster'), kind: KINDS[x.kind] ? x.kind : 'wait', name: str(x.name, 70, 'Lost time'), weekday: num(x.weekday, 0, 600, 0), weekend: num(x.weekend, 0, 600, 0), after: str(x.after, 40), fix: str(x.fix, 160), counted: x.counted === true })),
      notes: (Array.isArray(r.notes) ? r.notes : []).map(x => str(x, 240)).filter(Boolean).slice(0, 20),
      questions: (Array.isArray(r.questions) ? r.questions : []).map(x => str(x, 240)).filter(Boolean).slice(0, 3)
    };
    c.wasteHeavy = Math.max(c.wasteHeavy, c.wasteOk);
    const acts = c.areas.flatMap(a => a.activities.map(x => x.id));
    const order = (Array.isArray(r.order) ? r.order : []).map(String).filter((x, i, l) => acts.includes(x) && l.indexOf(x) === i);
    c.order = [...order, ...acts.filter(x => !order.includes(x))];
    // Weekend days have their own order. Anything it does not name goes after whatever comes before it on a weekday.
    c.weekendOrder = Array.isArray(r.weekendOrder) ? r.weekendOrder.map(String).filter((x, i, l) => acts.includes(x) && l.indexOf(x) === i) : [...c.order];
    c.order.forEach((x, i) => { if (!c.weekendOrder.includes(x)) c.weekendOrder.splice(i ? c.weekendOrder.indexOf(c.order[i - 1]) + 1 : 0, 0, x); });
    for (const x of c.wasters) if (!acts.includes(x.after)) x.after = '';
    return c;
  }

  // The names of the fields that hold a weekday's or a weekend day's values.
  const kind = we => we ? { h: 'weekend', at: 'weekendStart', held: 'heldWeekend', min: 'minWeekend', order: 'weekendOrder' } : { h: 'weekday', at: 'start', held: 'heldWeekday', min: 'minWeekday', order: 'order' };

  // Lay the blocks end to end from waking, in order, given how many minutes each one gets.
  // A fixed start leaves free time before it. Without enough time before it, the block starts late.
  function lay(day, got) {
    const line = [], late = {}; let t = day.wake, out = false, home = !day.travel;
    const add = (type, mins, more) => { if (mins > 0.01) line.push({ type, from: t, to: t += mins, mins, ...more }); };
    const losses = after => { for (const w of day.wasters) if (w.after === after) add('waster', w.mins, { id: w.id, name: w.name }); };
    // The way home comes after the last work block, or before a break of two hours or more: work after that is done at home.
    const leaves = i => {
      const rest = day.acts.slice(i + 1).filter(x => got[x.id] > 0), n = rest.findIndex(x => x.area === WORK);
      return n < 0 || rest[n].at !== null && rest[n].at - t >= 120 || rest.slice(0, n).reduce((s, x) => s + got[x.id], 0) >= 120;
    };
    day.acts.forEach((x, i) => {
      const length = got[x.id];
      if (length > 0) {
        const ride = !home && !out && x.area === WORK ? day.travel.out : 0, room = x.at === null ? Infinity : Math.max(0, x.at - ride - t);
        if (line.length) add('change', Math.min(day.gap, room));
        if (!home && x.area === WORK) out = true;
        if (x.at !== null) add('wait', x.at - ride - t, { name: 'Free' });
        if (ride) add('travel', ride, { name: 'Travel to ' + day.travel.name });
        late[x.id] = x.at === null ? 0 : Math.max(0, Math.round(t - x.at));
        add('block', length, { id: x.id, name: x.name, area: x.area, late: late[x.id], short: x.want - length > 0.5 });
        if (out && !home && x.area === WORK && leaves(i)) { home = true; add('travel', day.travel.back, { name: 'Travel back' }); }
      }
      losses(x.id);
    });
    losses('');
    return { line, late, end: t };
  }

  // The day as a list of blocks, plus whatever was asked for and did not fit.
  // Time goes first to blocks with a length or a start set by hand, then to each area's minimum, then to urgent areas and by priority.
  function schedule(c, weekend) {
    const k = kind(weekend), wake = mins(c.wake), bed = wake + ((mins(c.bed) - wake + 1439) % 1440 + 1440) % 1440 + 1, areas = [...c.areas].sort((a, b) => b.urgent - a.urgent || a.rank - b.rank);
    const start = t => t && (mins(t) < wake && mins(t) + 1440 < bed ? mins(t) + 1440 : mins(t));
    const all = areas.flatMap(a => a.activities.map(x => ({ id: x.id, name: x.name, area: a.id, want: x[k.h] * 60, at: x[k.at] ? start(x[k.at]) : null, held: x[k.held] }))).filter(x => x.want > 0);
    const acts = [...all].sort((a, b) => c[k.order].indexOf(a.id) - c[k.order].indexOf(b.id));
    const day = {
      wake, gap: c.gap, acts, travel: weekend ? null : c.travel,
      wasters: c.wasters.filter(w => w.counted).map(w => ({ id: w.id, name: w.name, mins: weekend ? w.weekend : w.weekday, after: c[k.order].includes(w.after) && acts.some(x => x.id === w.after) ? w.after : '' }))
    };
    const got = Object.fromEntries(all.map(x => [x.id, 0]));
    // Give a block up to `most` minutes: as much as leaves the day ending by bedtime and, unless it is set by hand, no fixed start later than it was.
    const give = (x, most) => {
      const was = lay(day, got).late, set = x.held || x.at !== null, base = got[x.id];
      const fits = m => { const l = lay(day, { ...got, [x.id]: m }); return l.end <= bed + 1e-6 && (set || Object.keys(was).every(i => l.late[i] <= was[i])); };
      if (most <= base) return; if (fits(most)) { got[x.id] = most; return; }
      let lo = Math.floor(base), hi = Math.ceil(most); while (hi - lo > 1) { const m = (lo + hi) >> 1; fits(m) ? lo = m : hi = m; }
      got[x.id] = Math.max(base, lo);
    };
    for (const x of all) if (x.held) give(x, x.want);
    for (const x of all) if (x.at !== null) give(x, x.want);
    for (const a of areas) { const mine = all.filter(x => x.area === a.id); for (const x of mine) give(x, Math.min(x.want, a[k.min] * 60 - mine.reduce((s, y) => s + (y === x ? 0 : got[y.id]), 0))); }
    for (const x of all) { give(x, x.want); if (got[x.id] < 10 && got[x.id] < x.want) got[x.id] = 0; } // under ten minutes is not worth starting
    for (const x of all) if (got[x.id]) give(x, x.want);
    const { line, end } = lay(day, got), sleep = 24 - (bed - wake) / 60;
    return {
      line, bed, sleep, tooShort: sleep < c.minSleep, spare: Math.max(0, bed - end) / 60, over: Math.max(0, end - bed),
      cut: all.filter(x => x.want - got[x.id] > 3).map(x => ({ id: x.id, name: x.name, short: (x.want - got[x.id]) / 60 })),
      late: line.filter(x => x.type === 'block' && x.late > 0).map(x => ({ name: x.name, mins: x.late }))
    };
  }

  // Lost hours in a day: nothing lost up to `ok`, 10 points an hour up to `heavy`, then 30 at once and 20 an hour.
  function score(hours, ok, heavy) {
    const mid = Math.max(0, Math.min(hours, heavy) - ok) * 10, top = hours > heavy ? 30 + (hours - heavy) * 20 : 0;
    return { points: Math.max(0, Math.round(100 - mid - top)), state: hours <= ok ? 'good' : hours <= heavy ? 'warn' : 'bad' };
  }

  // Edits to one kind of day. Each takes a plan and gives back a new one.
  const find = (c, id) => c.areas.flatMap(a => a.activities).find(x => x.id === id);
  const reorder = (c, k, id, before) => { const l = c[k.order].filter(x => x !== id), i = l.indexOf(before); l.splice(i < 0 ? l.length : i, 0, id); c[k.order] = l; };
  const edit = change => (plan, we, ...more) => { const c = JSON.parse(JSON.stringify(plan)); change(c, kind(we), we, ...more); return clean(c); };
  // Put a block in front of another one, or last. It then starts when the block before it ends.
  // Where there is no room for it as it was, it keeps its length and the blocks around it give way.
  const move = edit((c, k, we, id, before) => {
    const x = find(c, id), size = () => schedule(c, we).line.find(y => y.id === id && y.type === 'block')?.mins || 0, was = size();
    reorder(c, k, id, before); x[k.at] = '';
    if (was - size() > 1) { x[k.h] = +(was / 60).toFixed(4); x[k.held] = true; }
  });
  // Give a block a start, in minutes after midnight, and a length in minutes. A changed length is kept as set.
  const retime = edit((c, k, we, id, from, length, pin = true) => {
    const x = find(c, id), line = schedule(c, we).line, now = line.find(y => y.id === id && y.type === 'block'), wake = mins(c.wake);
    if (from < wake) from += 1440;
    if (!now || Math.abs(now.from - from) >= 1) reorder(c, k, id, line.find(y => y.type === 'block' && y.id !== id && (find(c, y.id)[k.at] ? y.from : (y.from + y.to) / 2) > from)?.id);
    if (!now || Math.abs(now.mins - length) >= 1) { x[k.h] = +(Math.max(5, length) / 60).toFixed(4); x[k.held] = true; }
    x[k.at] = pin ? clock(from) : '';
  });
  const leaveOut = edit((c, k, we, id) => { const x = find(c, id); x[k.h] = 0; x[k.at] = ''; x[k.held] = false; });

  // What changed between two plans, in words. Worked out here and not by Claude, so nothing can change unseen.
  function facts(c) {
    const f = new Map(), h = n => `${+n.toFixed(2)} h`, put = (k, label, v) => f.set(k, { label, v });
    put('wake', 'Wake up', c.wake); put('bed', 'In bed', c.bed); put('minSleep', 'Least sleep', h(c.minSleep)); put('gap', 'Between blocks', c.gap + ' min');
    put('ok', 'Lost time that is fine', h(c.wasteOk)); put('heavy', 'Lost time that is too much', h(c.wasteHeavy));
    if (c.travel) put('travel', 'Travel to ' + c.travel.name, `${c.travel.out} min there, ${c.travel.back} min back`);
    const word = m => (m.target === null ? 'no target' : `${m.dir === 'max' ? 'at most' : 'at least'} ${m.target} ${m.unit}`.trim()) + (m.kind === 'level' ? '' : m.per === 'total' ? ' in total' : ' a ' + m.per);
    for (const a of c.areas) {
      put('a:' + a.id, 'Area: ' + a.name, `priority ${a.rank}` + (a.urgent ? ', urgent now' : '') + (a.minWeekday ? `, at least ${h(a.minWeekday)} on weekdays` : '') + (a.minWeekend ? `, at least ${h(a.minWeekend)} on weekend days` : ''));
      for (const x of a.activities) put('x:' + x.id, x.name, `${h(x.weekday)} on weekdays, ${h(x.weekend)} on weekend days` + (x.start ? `, at ${x.start}${x.weekendStart ? ' on weekdays' : ''}` : '') + (x.weekendStart ? `, at ${x.weekendStart} on weekend days` : '') + (x.heldWeekday || x.heldWeekend ? ', length kept as set' : ''));
      for (const m of a.metrics) put('m:' + m.id, 'Track: ' + m.name, word(m));
    }
    for (const w of c.wasters) put('w:' + w.id, 'Time lost: ' + w.name, `${w.weekday} min on weekdays, ${w.weekend} min on weekend days` + (w.counted ? ', in the schedule' : ''));
    c.notes.forEach(n => put('n:' + n, 'Noted', n));
    return f;
  }
  function diff(a, b) {
    const x = a ? facts(a) : new Map(), y = facts(b), out = [];
    for (const [k, v] of y) { const o = x.get(k); if (!o) out.push({ type: 'new', label: v.label, to: v.v }); else if (o.v !== v.v || o.label !== v.label) out.push({ type: 'changed', label: v.label, from: o.v, to: v.v }); }
    for (const [k, v] of x) if (!y.has(k)) out.push({ type: 'gone', label: v.label, from: v.v });
    const moved = k => a && a[k].filter(i => b[k].includes(i)).join() !== b[k].filter(i => a[k].includes(i)).join();
    if (moved('order')) out.push({ type: 'changed', label: 'Order of the day', from: '', to: 'moved around' });
    else if (moved('weekendOrder')) out.push({ type: 'changed', label: 'Order of a weekend day', from: '', to: 'moved around' });
    return out;
  }

  // A suggested change is kept as edits, so it lands on the plan as it is when accepted and leaves later changes alone.
  // { remove: [ids of lost-time entries or activities], wasters: [entries], activities: [{ area, before, ...activity }], notes: [text] }
  function apply(plan, s) {
    const c = JSON.parse(JSON.stringify(plan)), gone = new Set(Array.isArray(s.remove) ? s.remove : []), up = (l, x) => { const i = l.findIndex(y => y.id === x.id); i < 0 ? l.push(x) : l[i] = { ...l[i], ...x }; };
    c.wasters = c.wasters.filter(x => !gone.has(x.id));
    for (const a of c.areas) a.activities = a.activities.filter(x => !gone.has(x.id));
    for (const x of list(s.wasters, 12)) up(c.wasters, x);
    for (const { area, before, ...x } of list(s.activities, 12)) {
      const a = c.areas.find(a => a.id === area); if (!a) continue;
      up(a.activities, x); const i = c.order.indexOf(before);
      if (i >= 0 && !c.order.includes(x.id)) c.order.splice(i, 0, x.id);
    }
    for (const n of Array.isArray(s.notes) ? s.notes : []) if (!c.notes.includes(n)) c.notes.push(n);
    return clean(c);
  }

  const key = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const shift = (k, n) => { const [y, m, d] = k.split('-').map(Number); return key(new Date(y, m - 1, d + n)); };
  const lostMins = log => Object.keys(KINDS).reduce((s, k) => s + (log?.lost?.[k] || 0), 0);
  // One day's reading for a metric, or null when nothing was logged.
  function reading(m, area, log) {
    if (!log) return null;
    if (m.from === 'lost') return log.lost ? lostMins(log) / 60 : null;
    if (m.from === 'hours') { const got = area.activities.filter(x => log.done?.[x.id] !== undefined); return got.length ? got.reduce((s, x) => s + log.done[x.id], 0) : null; }
    const v = log.m?.[m.id]; return typeof v === 'number' ? v : null;
  }
  // Where a metric stands today: this day, this week from Monday, or since the start.
  function standing(m, area, logs, today) {
    const [y, mo, d] = today.split('-').map(Number), dow = (new Date(y, mo - 1, d).getDay() + 6) % 7;
    const at = k => reading(m, area, logs[k]), last7 = Array.from({ length: 7 }, (_, i) => { const k = shift(today, i - 6); return { date: k, v: at(k) }; });
    let v = null;
    if (m.kind === 'level') { const k = Object.keys(logs).filter(k => k <= today).sort().reverse().find(k => at(k) !== null); v = k ? at(k) : null; }
    else {
      const from = m.per === 'day' ? today : m.per === 'week' ? shift(today, -dow) : '';
      for (const k of Object.keys(logs)) if (k >= from && k <= today) { const x = at(k); if (x !== null) v = (v || 0) + x; }
    }
    const met = v === null || m.target === null ? null : m.dir === 'max' ? v <= m.target : v >= m.target;
    return { v, met, last7, share: v === null || !m.target ? 0 : Math.min(1, v / m.target) };
  }

  return { KINDS, WORK, clean, schedule, score, kind, find, move, retime, leaveOut, diff, apply, standing, reading, lostMins, clock, mins, key, shift };
})();
if (typeof module !== 'undefined') module.exports = Criteria;
