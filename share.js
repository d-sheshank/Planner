// Ways to take a plan out of the page and back in: a file, a link, plain text and a calendar. No page code here.
const Share = (() => {
  const C = typeof Criteria !== 'undefined' ? Criteria : require('./criteria.js');
  const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  const numbers = v => Object.fromEntries(Object.entries(obj(v)).filter(([, n]) => typeof n === 'number' && isFinite(n)).slice(0, 200));

  // Daily entries from a file. Only the shapes the page writes get through.
  function cleanLogs(raw) {
    const out = {};
    for (const [k, l] of Object.entries(obj(raw)).filter(([k]) => /^\d{4}-\d{2}-\d{2}$/.test(k)).slice(-1000)) {
      const d = { date: k }, x = obj(l);
      for (const f of ['done', 'lost', 'm']) if (x[f]) d[f] = numbers(x[f]);
      if (d.lost) { d.lost = Object.fromEntries(Object.entries(d.lost).filter(([k, n]) => C.KINDS[k] && n >= 0)); d.last = (Array.isArray(x.last) ? x.last : []).filter(k => d.lost[k]).slice(-50); }
      if (x.win) d.win = { text: String(obj(x.win).text ?? '').slice(0, 140), done: obj(x.win).done === true };
      if (x.plan) d.plan = C.clean(x.plan);
      out[k] = d;
    }
    return out;
  }
  const toFile = (plan, logs) => JSON.stringify({ app: 'plan-my-week', version: 1, plan, logs }, null, 1);
  // A plan from a saved file, or from the plan copied as text. Null when it is neither.
  function read(raw) {
    const r = obj(raw), plan = C.clean(r.plan || r);
    return plan.areas.some(a => a.activities.length) ? { plan, logs: r.plan && r.logs ? cleanLogs(r.logs) : null } : null;
  }

  // A plan inside a link, after the #, which browsers do not send to the web server.
  const MOST = 300000;
  const to64 = b => { let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const from64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  async function through(bytes, stream) {
    const r = new Blob([bytes]).stream().pipeThrough(stream).getReader(), parts = []; let n = 0;
    for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (n > MOST) { r.cancel().catch(() => {}); throw new Error('too long'); } parts.push(value); }
    return new Uint8Array(await new Blob(parts).arrayBuffer());
  }
  async function pack(plan) {
    const b = new TextEncoder().encode(JSON.stringify(plan));
    return typeof CompressionStream === 'undefined' ? 'j' + to64(b) : 'z' + to64(await through(b, new CompressionStream('deflate-raw')));
  }
  async function unpack(text) {
    const m = /#plan=([jz])([\w-]+)/.exec(text); if (!m || m[2].length > MOST) return null;
    try { let b = from64(m[2]); if (m[1] === 'z') b = await through(b, new DecompressionStream('deflate-raw')); return read(JSON.parse(new TextDecoder().decode(b))); } catch { return null; }
  }

  const blocks = (plan, we) => C.schedule(plan, we).line.filter(x => x.type === 'block' || x.type === 'travel').map(x => ({ id: x.type === 'travel' ? x.name === 'Travel back' ? 'travel-back' : 'travel-out' : x.id, name: x.name, from: Math.round(x.from), to: Math.round(x.to) }));
  const toText = plan => [['Weekdays', false], ['Weekend days', true]].map(([t, we]) => `${t}\n` + [...blocks(plan, we).map(x => `${C.clock(x.from)}-${C.clock(x.to)} ${x.name}`), `${plan.bed} Sleep`].join('\n')).join('\n\n');

  // Calendar times carry no time zone, so they mean local time wherever the calendar is.
  const DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
  const dayNo = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d).getDay(); };
  const stamp = (k, m) => C.shift(k, Math.floor(m / 1440)).replace(/-/g, '') + 'T' + C.clock(m).replace(':', '') + '00';
  const isWe = k => [0, 6].includes(dayNo(k));
  const next = (k, we) => { while (isWe(k) !== we) k = C.shift(k, 1); return k; };
  const rule = (we, from) => 'RRULE:FREQ=WEEKLY;BYDAY=' + (we ? [0, 6] : [1, 2, 3, 4, 5]).map(d => DAYS[(d + Math.floor(from / 1440)) % 7]).join(',');
  const quote = s => s.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');
  // Calendar files allow 75 bytes a line. Longer ones go on after a line break and a space.
  const fold = s => { const out = []; let line = '', n = 0; for (const c of s) { const b = new TextEncoder().encode(c).length; if (n + b > 74) { out.push(line); line = ' '; n = 1; } line += c; n += b; } return [...out, line].join('\r\n'); };
  function calendar(events, now) {
    const made = now.toISOString().replace(/[-:]|\.\d+/g, '');
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Plan my week//EN', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Plan my week',
      ...events.flatMap(e => ['BEGIN:VEVENT', `UID:${e.uid}@plan-my-week`, 'DTSTAMP:' + made, 'DTSTART:' + stamp(e.day, e.from), 'DTEND:' + stamp(e.day, e.to), ...(e.rule ? [e.rule] : []), 'SUMMARY:' + quote(e.name), 'END:VEVENT']), 'END:VCALENDAR', ''].map(fold).join('\r\n');
  }
  // The usual week, repeating until removed.
  const everyWeek = (plan, today, now = new Date()) => calendar([false, true].flatMap(we => { const day = next(today, we); return blocks(plan, we).map(x => ({ ...x, day, uid: `${we ? 'we' : 'wd'}-${x.id}`, rule: rule(we, x.from) })); }), now);
  // The seven days from today, each with the plan that day has.
  const nextDays = (planOf, today, now = new Date()) => calendar(Array.from({ length: 7 }, (_, i) => C.shift(today, i)).flatMap(day => blocks(planOf(day), isWe(day)).map(x => ({ ...x, day, uid: `${day}-${x.id}` }))), now);
  // Google Calendar's own "add event" page with one block filled in. Nothing is added until it is saved there.
  function google(plan, id, d, today) {
    const date = d.length > 2, we = date ? isWe(d) : d === 'we', x = blocks(plan, we).find(x => x.id === id); if (!x) return '';
    const day = date ? d : next(today, we);
    return 'https://calendar.google.com/calendar/render?' + new URLSearchParams({ action: 'TEMPLATE', text: x.name, dates: stamp(day, x.from) + '/' + stamp(day, x.to), ...(date ? {} : { recur: rule(we, x.from) }) });
  }
  return { cleanLogs, toFile, read, pack, unpack, blocks, toText, everyWeek, nextDays, google };
})();
if (typeof module !== 'undefined') module.exports = Share;
