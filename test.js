// Run with: node --test test.js
const test = require('node:test'), assert = require('node:assert');
const C = require('./criteria.js'), example = require('./example.js');
const c = C.clean(example);

test('cleaning is stable and survives rubbish', () => {
  assert.deepEqual(C.clean(c), c);
  for (const x of [null, 5, 'x', [], { areas: 'no' }, { areas: [{ name: '<b>', activities: [{ weekday: 'NaN', start: '99:99' }], metrics: [null, {}] }], order: [1], wasters: [{}], travel: 3 }]) C.schedule(C.clean(x), false);
  const twice = C.clean({ areas: [{ id: 'a', activities: [{ id: 'a' }, { id: 'a' }] }] });
  assert.equal(new Set([twice.areas[0].id, ...twice.areas[0].activities.map(x => x.id)]).size, 3);
});
test('a day runs from waking to bed without gaps or overlaps', () => {
  for (const we of [false, true]) {
    const s = C.schedule(c, we); let t = s.line[0].from; assert.equal(t, 390);
    for (const x of s.line) { assert.ok(Math.abs(x.from - t) < 1e-6); t = x.to; }
    assert.ok(t <= s.bed + 1e-6);
  }
});
test('travel surrounds work, only on workdays', () => {
  assert.deepEqual(C.schedule(c, false).line.filter(x => x.type === 'travel').map(x => x.mins), [25, 35]);
  assert.equal(C.schedule(c, true).line.filter(x => x.type === 'travel').length, 0);
});
test('lost time shows in the day only when counted, and pushes things out', () => {
  assert.ok(!C.schedule(c, false).line.some(x => x.type === 'waster'));
  const on = C.clean({ ...c, wasters: [{ ...c.wasters[0], weekday: 300, counted: true }] }), s = C.schedule(on, false);
  assert.ok(s.line.some(x => x.type === 'waster')); assert.ok(s.cut.length);
});
test('differences between plans are all listed', () => {
  assert.equal(C.diff(c, c).length, 0);
  const n = C.clean({ ...c, bed: '23:00', areas: c.areas.slice(0, 3) }), d = C.diff(c, n);
  assert.ok(d.some(x => x.label === 'In bed' && x.from === '22:30' && x.to === '23:00'));
  assert.ok(d.some(x => x.type === 'gone' && x.label === 'Area: Music')); assert.ok(d.some(x => x.type === 'gone' && x.label === 'Piano practice'));
});
test('a suggestion changes only what it names, on top of later edits', () => {
  const later = C.clean({ ...c, bed: '23:15' }), n = C.apply(later, { remove: ['scroll', 'missing'], notes: ['Concert on 3 May', 'New note'], activities: [{ area: 'a-care', before: 'piano', id: 'dinner', name: 'Dinner', weekday: .5, weekend: .5 }, { area: 'nowhere', id: 'x' }] });
  assert.deepEqual(C.diff(later, n).map(x => x.type + ' ' + x.label), ['new Dinner', 'new Noted', 'gone Time lost: Scrolling in bed']);
  assert.equal(n.bed, '23:15'); assert.equal(n.order.indexOf('dinner'), n.order.indexOf('piano') - 1); assert.deepEqual(C.apply(c, {}), c);
});
test('metrics add up over the right days', () => {
  const [work, health, music] = [1, 2, 3].map(i => c.areas[i]), day = '2027-01-07'; // a Thursday
  const logs = { '2027-01-03': { m: { runs: 5, weight: 80 } }, '2027-01-04': { m: { runs: 1 }, done: { w1: 3.5, w2: 3 } }, '2027-01-06': { m: { weight: 79 } }, '2027-01-07': { m: { runs: 2 }, done: { w1: 3.5 }, lost: { wait: 60, drift: 90 } } };
  const at = (m, a) => C.standing(m, a, logs, day);
  assert.equal(at(health.metrics[0], health).v, 3); assert.equal(at(health.metrics[0], health).met, false);
  assert.equal(at(health.metrics[1], health).v, 79); assert.equal(at(work.metrics[0], work).v, 10);
  assert.equal(at(music.metrics[0], music).v, 2.5); assert.equal(at(music.metrics[0], music).met, false);
  assert.equal(C.standing(health.metrics[0], health, {}, day).v, null);
});

// ---- Moving and resizing blocks
const at = (p, we, id) => C.schedule(p, we).line.find(x => x.id === id), hhmm = x => C.clock(x.from) + '-' + C.clock(x.to);
test('a plan saved before blocks could be moved gives the same days', () => {
  const old = JSON.parse(JSON.stringify(c)); delete old.weekendOrder; for (const a of old.areas) for (const x of a.activities) for (const k of ['weekendStart', 'heldWeekday', 'heldWeekend']) delete x[k];
  assert.deepEqual(C.clean(old), c); assert.equal(C.diff(C.clean(old), c).length, 0);
});
test('moving a block changes the order of that kind of day only', () => {
  const n = C.move(c, false, 'piano', 'run');
  assert.equal(C.schedule(n, false).line[0].id, 'piano'); assert.deepEqual(C.schedule(n, true).line, C.schedule(c, true).line);
  assert.equal(C.move(c, true, 'run', null).weekendOrder.at(-1), 'run');
});
test('a start and a length set by hand are kept, on weekdays and weekend days', () => {
  assert.equal(hhmm(at(C.retime(c, false, 'piano', 20 * 60, 90), false, 'piano')), '20:00-21:30');
  assert.equal(hhmm(at(C.retime(c, true, 'piano', 15 * 60, 45), true, 'piano')), '15:00-15:45');
  const full = C.retime(C.retime(c, false, 'w2', 14 * 60, 360), false, 'piano', 21 * 60, 90);
  assert.equal(Math.round(at(full, false, 'piano').mins), 90);
});
test('a longer block takes time from others and never overlaps them', () => {
  const n = C.retime(c, false, 'piano', at(c, false, 'piano').from, 300), s = C.schedule(n, false); let t = s.line[0].from;
  assert.equal(Math.round(at(n, false, 'piano').mins), 300); assert.ok(s.cut.length || s.spare < 2.5);
  for (const x of s.line) { assert.ok(Math.abs(x.from - t) < 1e-6); t = x.to; }
});
test('a block can be left out, put back and unpinned', () => {
  const out = C.leaveOut(c, false, 'run'); assert.equal(at(out, false, 'run'), undefined); assert.ok(at(out, true, 'run'));
  assert.equal(hhmm(at(C.retime(out, false, 'run', 390, 30), false, 'run')), '06:30-07:00');
  assert.equal(C.find(C.retime(c, false, 'w1', 540, 210, false), 'w1').start, '');
});
test('time before a fixed start is used, and a fixed start is met when it can be', () => {
  const n = C.clean({ ...c, order: ['run', 'dress', 'w1', 'lunch', 'w2', 'piano'], areas: c.areas.map(a => ({ ...a, activities: a.activities.map(x => x.id === 'lunch' ? { ...x, start: '12:30' } : x.id === 'w2' ? { ...x, start: '13:30' } : x) })) });
  for (const [id, t] of [['w1', '09:00'], ['lunch', '12:30'], ['w2', '13:30']]) assert.equal(C.clock(at(n, false, id).from), t);
  assert.ok(at(n, false, 'run') && at(n, false, 'dress'));
});
test('work long after the day at the office is done at home', () => {
  const n = C.clean({ ...c, areas: c.areas.map(a => a.id === 'a-work' ? { ...a, activities: [...a.activities, { id: 'w3', name: 'Work, evening', weekday: 1, start: '20:30' }] } : a) }), l = C.schedule(n, false).line;
  assert.ok(l.findIndex(x => x.name === 'Travel back') < l.findIndex(x => x.id === 'w3'));
});
test('a block moved to a full part of the day stays in the day', () => {
  const n = C.move(c, false, 'lunch', 'w1'), b = at(n, false, 'lunch'); assert.equal(Math.round(b.mins), 30); assert.ok(b.to <= at(n, false, 'w1').from);
});

// ---- The public version's made-up people and its short form
const S = require('./samples.js');
test('every sample day fits, with nothing late or cut', () => {
  for (const p of S.people) for (const we of [false, true]) { const s = C.schedule(C.clean(p.plan), we); assert.deepEqual([p.id, we, s.cut.map(x => x.name), s.late, s.tooShort], [p.id, we, [], [], false]); }
});
test('sample entries stop before today and name real metrics', () => {
  for (const p of S.people) { const l = S.logs(p, '2027-03-02', C), ids = new Set(C.clean(p.plan).areas.flatMap(a => a.metrics.map(m => m.id))); assert.equal(Object.keys(l).sort().at(-1), '2027-03-01'); for (const d of Object.values(l)) for (const m in d.m) assert.ok(ids.has(m), m); }
});
test('the short form makes a usable plan, also without work or wishes', () => {
  const f = { wake: '07:00', bed: '23:00', start: '09:00', work: 8, travel: 20, picks: ['friends', 'exercise'] };
  const c = C.clean(S.fromForm(f)), s = C.schedule(c, false); assert.equal(s.cut.length, 0); assert.equal(C.clock(s.line.find(x => x.id === 'w1').from), '09:00');
  assert.ok(C.schedule(C.clean(S.fromForm({ ...f, work: 0, picks: [] })), false).line.length);
});

// ---- Files, links, text and calendars
const H = require('./share.js');
test('a file and a link bring back the same plan', async () => {
  const p = C.clean(S.people[1].plan), logs = { '2027-01-01': { date: '2027-01-01', done: { w1: 3 }, lost: { wait: 15 }, last: ['wait'] } };
  assert.deepEqual(H.read(JSON.parse(H.toFile(p, logs))), { plan: p, logs });
  const link = 'https://x.test/#plan=' + await H.pack(p); assert.ok(link.length < 4000, link.length); assert.deepEqual((await H.unpack('Look: ' + link)).plan, p);
  for (const x of ['#plan=zAAAA', '#plan=j!!', '#plan=', link.slice(0, -40)]) assert.equal(await H.unpack(x), null);
  for (const x of [null, 5, [], {}, { plan: {} }]) assert.equal(H.read(x), null);
});
test('entries from a file keep only known shapes', () => {
  assert.deepEqual(H.cleanLogs({ '2027-01-01': { done: { a: '<b>', b: 1 }, lost: { wait: 15, bad: 5 }, last: ['wait', 'x'], win: { text: 5 }, x: 1 }, nope: {}, '2027-01-02': null }),
    { '2027-01-01': { date: '2027-01-01', done: { b: 1 }, lost: { wait: 15 }, last: ['wait'], win: { text: '5', done: false } }, '2027-01-02': { date: '2027-01-02' } });
});
test('the calendar repeats on the right days and passes midnight', () => {
  const p = C.clean({ wake: '10:00', bed: '03:00', areas: [{ id: 'a', name: 'A', activities: [{ id: 'x', name: 'Read, write; rest', weekday: 1, weekend: 1, start: '00:30', weekendStart: '00:30' }] }] });
  const ics = H.everyWeek(p, '2027-01-02'); // a Saturday
  assert.match(ics, /DTSTART:20270105T003000\r\nDTEND:20270105T013000\r\nRRULE:FREQ=WEEKLY;BYDAY=TU,WE,TH,FR,SA\r\n/); assert.match(ics, /DTSTART:20270103T003000\r\n.*\r\nRRULE:FREQ=WEEKLY;BYDAY=MO,SU/);
  assert.ok(ics.includes('SUMMARY:Read\\, write\\; rest')); assert.ok(ics.split('\r\n').every(l => Buffer.byteLength(l) <= 75));
  const days = H.nextDays(() => p, '2027-01-02'); assert.equal(days.match(/BEGIN:VEVENT/g).length, 7); assert.ok(!days.includes('RRULE'));
  const g = new URL(H.google(p, 'x', 'wd', '2027-01-02')).searchParams; assert.equal(g.get('dates'), '20270105T003000/20270105T013000'); assert.match(g.get('recur'), /TU/);
  assert.equal(new URL(H.google(p, 'x', '2027-01-02', '2027-01-02')).searchParams.get('recur'), null);
});
