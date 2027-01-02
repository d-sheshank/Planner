{
  const $ = id => document.getElementById(id), C = Criteria;
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const COLORS = ['#8fb8ff', '#ff9d7a', '#7fd6c2', '#f2a7cf', '#c3b0ff', '#c9dc6a', '#f0b45a', '#a9c7d4'];
  const color = id => COLORS[Math.max(0, plan.areas.findIndex(a => a.id === id)) % COLORS.length];
  const n1 = v => String(+(+v).toFixed(1));
  const span = m => { m = Math.round(m); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + m % 60 + ' min' : ''); };
  const today = () => C.key(new Date());

  let plan = null, prev = null, logs = {}, ready = false, tab = '', weekend = [0, 6].includes(new Date().getDay()), proposal = null, busy = false;
  let sample = null, who = 'maya', seed = {}, edits = {}; // whose week is shown, its made-up entries, and the entries changed by the visitor
  const open = new Set();
  let weekAt = 0, picked = '', spot = '', dragging = false, stale = false, swallow = false; // week shown, day opened below it, priority picked out

  const say = t => { $('status').textContent = t; $('status').hidden = !t; };

  // Saving. Everything stays in this browser: { who, people: { id: { plan, prev, logs } } }.
  const KEY = 'public-planner', tryIt = f => { try { return f(); } catch { return null; } };
  const person = () => Samples.people.find(p => p.id === who);
  let all = tryIt(() => JSON.parse(localStorage.getItem(KEY))) || {}, kept = true;
  if (!all.people || typeof all.people !== 'object') all = { people: {} };
  function save(changed = true) {
    if (plan && changed) all.people[who] = { plan, prev, logs: edits }; all.who = who;
    kept = tryIt(() => { localStorage.setItem(KEY, JSON.stringify(all)); return true; }) || false;
    say(kept ? '' : 'This browser is not letting the page save. Your changes last until you close it.'); renderWho();
  }
  const savePlan = save;
  function setPlan(next, keepOld) { if (keepOld) prev = plan; plan = C.clean(next); savePlan(); }
  // Switch to one of the made-up people, or to the visitor's own plan.
  function load(id) {
    who = Samples.people.some(p => p.id === id) ? id : 'mine';
    const was = all.people[who], p = person();
    plan = was?.plan ? C.clean(was.plan) : p ? C.clean(p.plan) : null; prev = was?.prev || null;
    seed = p ? Samples.logs(p, today(), C) : {}; edits = was?.logs && typeof was.logs === 'object' ? was.logs : {}; logs = { ...seed, ...edits };
    proposal = null; weekAt = 0; picked = spot = ''; open.clear(); toast(''); $('heard').textContent = ''; ready = true;
  }
  function renderWho() {
    const p = person();
    $('who').innerHTML = [...Samples.people.map(x => [x.id, x.name]), ['mine', 'My own']].map(([id, name]) => `<button data-who="${id}" aria-pressed="${who === id}">${esc(name)}</button>`).join('');
    $('about').innerHTML = p ? `${esc(p.name)} is made up. ${esc(p.about)}. Change anything you like.${all.people[who] ? ' <button class="bare" data-reset>Start over</button>' : ''}` : plan ? 'Your plan is saved only in this browser.' : 'Answer a few questions to get your week.';
  }
  function setLog(change, k = today()) {
    const log = JSON.parse(JSON.stringify(logs[k] || { date: k }));
    change(log); logs = { ...logs, [k]: log }; edits = { ...edits, [k]: log }; save();
  }

  // ---- Which day a schedule stands for: a date, or 'wd' and 'we' for the usual weekday and weekend day.
  // A date can have its own copy of the plan, kept in that day's log, when it was changed for that day alone.
  const isDate = d => d.length > 2, dateOf = d => { const [y, m, n] = d.split('-').map(Number); return new Date(y, m - 1, n); };
  const isWe = d => isDate(d) ? [0, 6].includes(dateOf(d).getDay()) : d === 'we';
  const own = new WeakMap();
  const ownPlan = d => { const p = isDate(d) && logs[d]?.plan; if (!p) return null; if (!own.has(p)) own.set(p, C.clean(p)); return own.get(p); };
  const planOf = d => ownPlan(d) || plan, dayOf = d => C.schedule(planOf(d), isWe(d));
  const setOwn = (d, p) => setLog(l => { if (!p || JSON.stringify(p) === JSON.stringify(plan)) delete l.plan; else l.plan = p; }, d);
  const long = d => dateOf(d).toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long' });
  const every = d => isWe(d) ? 'every weekend day' : 'every weekday';
  const when = d => !isDate(d) ? every(d) : d === today() ? 'today' : 'on ' + dateOf(d).toLocaleDateString('en', { weekday: 'long' });

  // ---- Schedule, shared by Today, Week and Plan
  function dayList(d, live) {
    const p = planOf(d), s = dayOf(d), log = logs[d] || {}, now = new Date().getHours() * 60 + new Date().getMinutes(), times = (x, body) => `<li><time>${x}</time>${body}</li>`;
    return `<ol class="day" data-day="${d}">` + s.line.filter(x => x.type !== 'change' && !(x.type === 'wait' && x.mins < 5)).map(x => {
      const on = live && now >= x.from && now < x.to, h = Math.max(52, Math.min(150, x.mins * .55)), name = esc(x.name), done = log.done?.[x.id] !== undefined;
      if (x.type === 'travel') return times(C.clock(x.from), `<button class="block thin ${on ? 'now' : ''}" data-times="${d}"><span>${name}<small>${span(x.mins)}</small></span></button>`);
      if (x.type !== 'block') return times(C.clock(x.from), `<div class="block thin ${on ? 'now' : ''}"><span>${name}<small>${span(x.mins)}</small></span></div>`);
      return `<li data-block="${esc(x.id)}"><time>${C.clock(x.from)}</time><div class="block ${on ? 'now' : ''} ${live && done ? 'done' : ''}" style="--c:${color(x.area)};min-height:${h}px"><button class="open" data-open="${esc(x.id)}" data-on="${d}">${name}<small>${span(x.mins)}, until ${C.clock(x.to)}${x.late > 5 ? `. Starts ${span(x.late)} late` : ''}</small></button>${live ? `<button class="tick" data-tick="${esc(x.id)}" data-h="${x.mins / 60}" aria-pressed="${done}" aria-label="Done: ${name}">${done ? '✓' : ''}</button>` : ''}<button class="grip" data-grip data-open="${esc(x.id)}" data-on="${d}" aria-label="Move ${name}"></button></div></li>`;
    }).join('') + times(esc(p.bed), `<button class="block thin" data-times="${d}"><span>Sleep<small>${n1(s.sleep)} h, up at ${esc(p.wake)}</small></span></button>`) + `</ol>
      <div class="row" style="margin-top:10px"><button data-put="${d}">Add a block</button>${ownPlan(d) ? `<button class="bare" data-usual="${d}">Use the usual day</button>` : ''}</div>`;
  }
  const changed = d => ownPlan(d) ? `<p class="soft">Changed for ${d === today() ? 'today' : 'this day'} only.</p>` : '';
  const missing = s => (s.cut.length ? `<p class="warn">Doesn't fit: ${s.cut.map(x => `${esc(x.name)} (${span(x.short * 60)} short)`).join(', ')}.</p>` : '') +
    (s.tooShort ? `<p class="warn">These times leave less than your ${n1(plan.minSleep)} hours of sleep.</p>` : '');

  function renderToday() {
    const el = $('view-today'); if (!plan) return; if (dragging) { stale = true; return; }
    const d = new Date(), s = dayOf(today()), log = logs[today()] || {}, now = d.getHours() * 60 + d.getMinutes();
    const cur = s.line.find(x => x.type !== 'change' && now >= x.from && now < x.to), next = s.line.find(x => x.type === 'block' && x.from > now);
    const lost = C.lostMins(log), sc = C.score(lost / 60, plan.wasteOk, plan.wasteHeavy), top = Math.max(plan.wasteHeavy * 1.2, lost / 60, 1);
    const word = { good: 'within what you allow', warn: 'more than you want', bad: 'far more than you want' }[sc.state];
    const typing = document.activeElement?.id === 'win'; if (typing) return;
    el.innerHTML = `<section class="lead"><h1>${esc(cur ? cur.name : next ? 'Free until ' + C.clock(next.from) : 'The day is done')}</h1>
      <p>${cur ? 'Until ' + C.clock(cur.to) + '. ' : ''}${next ? 'Next: ' + esc(next.name) + ' at ' + C.clock(next.from) + '.' : 'Time to wind down and sleep.'}</p></section>
      <div class="two"><section><h2>${esc(d.toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long' }))}</h2>${changed(today())}${missing(s)}<p class="soft">Tap a block to change its times. Drag the dots to move it.</p>${dayList(today(), true)}</section>
      <section><h2>One thing to finish today</h2>
        <div class="row" style="flex-wrap:nowrap;margin-bottom:30px"><input id="win" aria-label="One thing to finish today" maxlength="140" value="${esc(log.win?.text)}" placeholder="Something small that would make today count"><button class="tick" style="--on:var(--ink)" data-win aria-pressed="${!!log.win?.done}" aria-label="Finished">${log.win?.done ? '✓' : ''}</button></div>
        <h2>Time lost today</h2><div class="big ${sc.state === 'good' ? '' : 'bad'}">${span(lost)}</div>
        <div class="meter" style="--c:${sc.state === 'good' ? 'var(--good)' : 'var(--bad)'}"><i style="width:${lost / 60 / top * 100}%"></i><u style="left:${plan.wasteOk / top * 100}%"></u><u style="left:${plan.wasteHeavy / top * 100}%"></u></div>
        <p class="soft">${lost ? 'This is ' + word + '. ' : ''}Up to ${n1(plan.wasteOk)} h is fine, over ${n1(plan.wasteHeavy)} h is too much.</p>
        <div class="lost">${Object.entries(C.KINDS).map(([k, v]) => `<button data-lost="${k}">${esc(v)}<b>${log.lost?.[k] ? span(log.lost[k]) + ', add 15' : 'Add 15 min'}</b></button>`).join('')}</div>
        ${lost ? '<button class="bare" data-unlose>Take back the last 15 min</button>' : ''}</section></div>`;
  }

  // ---- Plan
  function renderProposal() {
    const next = proposal, el = $('proposal'); el.hidden = !next; if (!next) return;
    const list = C.diff(plan, next);
    el.innerHTML = `<h2>${list.length ? 'Is this right?' : 'Nothing changes'}</h2><ul class="change">${list.map(x => `<li><b>${esc(x.label)}</b><br>${x.type === 'gone' ? `Removed <s>${esc(x.from)}</s>` : `${x.from ? `<s>${esc(x.from)}</s> ` : ''}${esc(x.to)}`}</li>`).join('')}</ul>
      <div class="row"><button class="main" data-accept>${plan ? 'Use these changes' : 'Use this plan'}</button><button data-reject>Discard</button></div>`;
    $('proposal').querySelector('[data-accept]').hidden = !list.length;
  }
  function renderDays() {
    if (!plan) { $('days').innerHTML = $('losses').innerHTML = $('edit').innerHTML = ''; return; }
    if (dragging) { stale = true; return; }
    const day = weekend ? 'we' : 'wd', s = dayOf(day);
    $('days').innerHTML = `<h2>Your ${weekend ? 'weekend day' : 'weekday'}</h2><div class="seg"><button data-we="0" aria-pressed="${!weekend}">Weekday</button><button data-we="1" aria-pressed="${weekend}">Weekend</button></div>${missing(s)}
      ${s.spare > .2 ? `<p class="soft">${span(s.spare * 60)} left free.</p>` : ''}<p class="soft">Tap a block to change its times. Drag the dots to move it. This changes ${every(day)}.</p>${dayList(day, false)}
      ${plan.questions.length ? `<h2 style="margin-top:28px">Worth telling me next</h2><ul>${plan.questions.map(q => `<li>${esc(q)}</li>`).join('')}</ul>` : ''}
      ${plan.notes.length ? `<h2 style="margin-top:28px">Also noted</h2><ul>${plan.notes.map(q => `<li>${esc(q)}</li>`).join('')}</ul>` : ''}
      ${prev ? '<button data-undo style="margin-top:12px">Go back to the previous plan</button>' : ''}`;
  }
  function renderLosses() {
    if (!plan) return;
    $('losses').innerHTML = !plan.wasters.length ? '' : `<h2>What if this keeps happening?</h2><p class="soft">Switch one on to see what it does to your day.</p>` + plan.wasters.map(w =>
      `<label class="switch"><input type="checkbox" id="w-${esc(w.id)}" data-waster="${esc(w.id)}" ${w.counted ? 'checked' : ''}><span>${esc(w.name)}, ${span(weekend ? w.weekend : w.weekday)} <small>${esc(C.KINDS[w.kind])}. ${esc(w.fix)}</small></span></label>`).join('');
  }
  const field = (label, path, value, more = 'type="text"') => `<label>${label}<input id="f-${path.replace(/\W+/g, '-')}" data-path="${path}" value="${esc(value)}" ${more}></label>`;
  const pick = (label, path, value, opts) => `<label>${label}<select id="f-${path.replace(/\W+/g, '-')}" data-path="${path}">${opts.map(([k, t]) => `<option value="${k}" ${k === value ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`;
  const number = (max, step) => `type="number" inputmode="decimal" min="0" max="${max}" step="${step}"`;
  function renderEdit() {
    if (!plan) return;
    const box = (key, name, body, c) => `<details data-key="${key}" ${open.has(key) ? 'open' : ''} style="--c:${c || 'var(--line)'}"><summary>${esc(name)}</summary>${body}</details>`;
    $('edit').innerHTML = '<h2>Change it by hand</h2>' + box('times', 'Times and limits', `<div class="fields">${field('Wake up', 'wake', plan.wake, 'type="time"')}${field('In bed', 'bed', plan.bed, 'type="time"')}${field('Least sleep (h)', 'minSleep', plan.minSleep, number(12, .5))}${field('Between blocks (min)', 'gap', plan.gap, number(30, 1))}${field('Lost time that is fine (h)', 'wasteOk', plan.wasteOk, number(12, .5))}${field('Too much lost time (h)', 'wasteHeavy', plan.wasteHeavy, number(16, .5))}${plan.travel ? field('Travel there (min)', 'travel.out', plan.travel.out, number(240, 5)) + field('Travel back (min)', 'travel.back', plan.travel.back, number(240, 5)) : ''}</div>`)
      + plan.areas.map((a, i) => box(a.id, a.name, `<div class="fields">${field('Name', `areas.${i}.name`, a.name)}${field('Priority (1 is first)', `areas.${i}.rank`, a.rank, number(99, 1))}${field('At least, weekdays (h)', `areas.${i}.minWeekday`, a.minWeekday, number(16, .25))}${field('At least, weekends (h)', `areas.${i}.minWeekend`, a.minWeekend, number(16, .25))}</div>
        <h3>In the schedule</h3>${a.activities.map((x, j) => `<div class="item"><div class="fields">${field('What', `areas.${i}.activities.${j}.name`, x.name)}${field('Weekday (h)', `areas.${i}.activities.${j}.weekday`, +x.weekday.toFixed(2), number(16, 'any'))}${field('Weekend day (h)', `areas.${i}.activities.${j}.weekend`, +x.weekend.toFixed(2), number(16, 'any'))}${field('Weekday start, if fixed', `areas.${i}.activities.${j}.start`, x.start, 'type="time"')}${field('Weekend start, if fixed', `areas.${i}.activities.${j}.weekendStart`, x.weekendStart, 'type="time"')}</div><button class="bare" data-del="areas.${i}.activities.${j}">Remove</button></div>`).join('')}<button data-add="areas.${i}.activities">Add something to the schedule</button>
        <h3 style="margin-top:24px">What to track</h3>${a.metrics.map((x, j) => `<div class="item"><div class="fields">${field('What', `areas.${i}.metrics.${j}.name`, x.name)}${field('Unit', `areas.${i}.metrics.${j}.unit`, x.unit)}${pick('Aim for', `areas.${i}.metrics.${j}.dir`, x.dir, [['min', 'At least'], ['max', 'At most']])}${field('Target', `areas.${i}.metrics.${j}.target`, x.target ?? '', number(1000000, 'any'))}${pick('Counted', `areas.${i}.metrics.${j}.per`, x.per, [['day', 'Each day'], ['week', 'Each week'], ['total', 'In total']])}</div><button class="bare" data-del="areas.${i}.metrics.${j}">Remove</button></div>`).join('')}<button data-add="areas.${i}.metrics">Add a metric</button>
        <p style="margin-top:20px"><button class="bare" data-del="areas.${i}">Remove this area</button></p>`, color(a.id))).join('') + '<button data-add="areas" style="margin-top:16px">Add an area</button>';
  }
  // ---- The short form that makes a first plan. What is typed stays put until the plan is made.
  const FORM = { wake: '07:00', bed: '23:00', start: '09:00', work: 8, travel: 20, picks: ['exercise', 'friends', 'learning'] };
  let form = { ...FORM, ...(tryIt(() => JSON.parse(localStorage.getItem(KEY + '-form'))) || {}) }; if (!Array.isArray(form.picks)) form.picks = [...FORM.picks];
  function renderStarter() {
    const el = $('starter'); el.hidden = !!plan; if (plan) return;
    el.innerHTML = `<h1>Make your own week</h1><p>You can change all of this later.</p><form id="starter-form">
      <div class="fields"><label>Wake up<input type="time" name="wake" id="q-wake" value="${esc(form.wake)}" required></label><label>In bed<input type="time" name="bed" id="q-bed" value="${esc(form.bed)}" required></label>
      <label>Work or study, hours a weekday<input name="work" id="q-work" value="${esc(form.work)}" type="number" inputmode="decimal" min="0" max="14" step="0.5" required></label><label>It starts at<input type="time" name="start" id="q-start" value="${esc(form.start)}" required></label><label>Travel each way (min)<input name="travel" id="q-travel" value="${esc(form.travel)}" type="number" inputmode="numeric" min="0" max="180" step="1" required></label></div>
      <fieldset><legend>What do you want time for? Tap the most important first.</legend><div class="row">${Samples.choices.map(x => { const i = form.picks.indexOf(x.id); return `<button type="button" data-choice="${x.id}" aria-pressed="${i >= 0}">${i >= 0 ? `<b>${i + 1}</b> ` : ''}${x.name}</button>`; }).join('')}</div></fieldset>
      <button class="main">Make my week</button></form>`;
  }
  const keepForm = () => tryIt(() => localStorage.setItem(KEY + '-form', JSON.stringify(form)));
  const inClaude = !!window.claude, HOME = 'https://d-sheshank.github.io/Planner/'; // claude.ai blocks downloads and sharing from a page
  const tell = t => { if ($('kept')) $('kept').textContent = t; };
  function download(name, type, text) {
    const a = document.createElement('a'), url = URL.createObjectURL(new Blob([text], { type })); a.href = url; a.download = name;
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  const copyText = (text, done) => Promise.resolve().then(() => navigator.clipboard.writeText(text)).then(() => tell(done), () => { open.add('paste'); $('paste').closest('details').open = true; $('paste').value = text; $('paste').select(); tell('Copy the selected text in the box above.'); });
  async function send(kind) {
    const text = kind === 'text' ? Share.toText(plan) : '', url = text ? '' : location.href.split('#')[0] + '#plan=' + await Share.pack(plan);
    if (navigator.share) try { await navigator.share(text ? { title: 'My week', text } : { title: 'A plan for the week', url }); return; } catch (e) { if (e.name === 'AbortError') return; }
    copyText(text || url, text ? 'Copied as text.' : 'Link copied. Paste it in a message to send it.');
  }
  // Make a plan from a file, a link or pasted text the visitor's own. Days changed by hand belong to the old plan, so they go.
  function adopt(got) {
    load('mine'); prev = plan; plan = got.plan; edits = got.logs || Object.fromEntries(Object.entries(edits).map(([k, { plan: _, ...l }]) => [k, l])); logs = { ...edits };
    save(); show('today'); scrollTo(0, 0);
  }
  let arrived = null;
  // Ask before a plan from outside takes the place of one that is already here.
  function offer(got, from) {
    if (!got) return false; arrived = got; const mine = all.people.mine?.plan;
    $('sheet').innerHTML = `<div class="page"><h2 tabindex="-1" autofocus>${from}</h2><p>It has ${got.plan.areas.map(a => esc(a.name)).join(', ')}.</p><p>${mine ? `It takes the place of your own plan${got.logs ? ' and your daily entries' : ''}. ${got.logs ? 'Save yours as a file first if you want to keep it.' : 'You can go back to the previous plan under Plan.'}` : 'It becomes your own plan, saved in this browser.'}</p>
      <div class="row"><button class="main" data-adopt>${mine ? 'Replace my plan' : 'Use this plan'}</button><button data-close>Not now</button></div></div>`;
    $('sheet').showModal(); return true;
  }
  async function fromLink() {
    if (!location.hash.startsWith('#plan=')) return;
    const got = await Share.unpack(location.hash); tryIt(() => history.replaceState(null, '', location.pathname + location.search));
    if ($('sheet').open) $('sheet').close(); if (!offer(got, 'Someone shared a plan')) say('This link does not hold a whole plan. Ask for it again.');
  }
  // Google Calendar takes one filled-in event at a time from a link, so the week is a short list to work through.
  function openGoogle() {
    $('sheet').innerHTML = `<div class="page"><h2 tabindex="-1" autofocus>Add to Google Calendar</h2><p>Tap a block, check its time in Google Calendar and save it. Then come back for the next one.</p><p>If Google Calendar shows "Does not repeat", set the days it repeats on before you save.</p>
      ${[['wd', 'Weekdays, Monday to Friday'], ['we', 'Weekend, Saturday and Sunday']].map(([d, t]) => `<h3>${t}</h3><ul class="gcal">${Share.blocks(plan, d === 'we').map(x => `<li><a class="button" target="_blank" rel="noopener" data-added href="${esc(Share.google(plan, x.id, d, today()))}"><span>${esc(x.name)}<small>${C.clock(x.from)} to ${C.clock(x.to)}</small></span><b>Add</b></a></li>`).join('')}</ul>`).join('')}
      <div class="row"><button class="main" data-close>Close</button></div></div>`;
    $('sheet').showModal(); $('sheet').scrollTop = 0;
  }
  function openHelp() {
    const part = (t, body) => `<h3>${t}</h3>${body}`;
    $('sheet').innerHTML = `<div class="page"><h2 tabindex="-1" autofocus>How to use this planner</h2>
      ${part('Make your plan', `<ol><li>Tap <b>My own</b> at the top. Maya, Leo and Nora are made-up examples.</li><li>Fill in your times and pick what you want time for, most important first.</li><li>Tap <b>Make my week</b>.</li></ol>`)}
      ${part('Use it every day', `<ul><li><b>Today:</b> tick things off and log lost time.</li><li><b>Week:</b> see your hours and drag blocks to another time or day.</li><li><b>Plan:</b> change times, priorities and targets.</li><li><b>Areas:</b> see how you stand against your targets.</li></ul>`)}
      ${part('Come back to it later', `<p>Your plan is saved in this browser and is here when you open the page again. An incognito tab forgets it, and clearing browsing data deletes it. Safari can also clear it after a week without a visit. To be safe, go to <b>Plan</b> and tap <b>Save as a file</b>. <b>Open a saved file</b> brings it back on any device.</p>`)}
      ${part('Share it or move it', `<p>Go to <b>Plan</b> and tap <b>Share a link</b>. Whoever opens it gets their own copy, and later changes don't carry over. <b>Share as text</b> sends the times to a chat or notes app.</p>`)}
      ${part('Use it with Google Calendar', `<ul><li><b>On a phone:</b> go to <b>Plan</b> and tap <b>Add to Google Calendar</b>. Tap a block, check its time and repeat days, and save it there. You can also tap any block in your schedule and add just that one.</li><li><b>The whole week at once, on a computer:</b> go to <b>Plan</b> and use <b>Save calendar file</b>. At calendar.google.com, open Settings, then <b>Import &amp; export</b>, and choose the file. Importing into a separate calendar makes it easy to remove later.</li></ul><p>Google Calendar doesn't follow later changes you make here.</p>`)}
      ${part('Open it like an app', `<p>On Android, open the Chrome menu and choose <b>Add to Home screen</b>. On iPhone, use Share, then <b>Add to Home Screen</b>. The iPhone version keeps its own plans, so bring yours in with a file.</p>`)}
      ${part('More than one person', `<p>Each person uses their own phone or browser profile. On a shared browser there is one <b>My own</b> plan.</p>`)}
      ${inClaude ? `<p>Files, links and calendars work in the <a href="${HOME}">full version</a>.</p>` : ''}
      <div class="row"><button class="main" data-close>Close</button></div></div>`;
    $('sheet').showModal(); $('sheet').scrollTop = 0;
  }
  function renderKeep() {
    const my = who === 'mine' ? 'my' : 'this';
    $('keep').innerHTML = `<h2>Save, share and use elsewhere</h2><p class="soft">Plans are kept only in this browser. <button class="bare inline" data-help>How this works</button></p>
      ${inClaude ? `<p>To save files, share links and fill a calendar, use the <a href="${HOME}">full version</a>. Copy a plan here and paste it there.</p>` : `${plan ? `<h3>Keep it for later</h3><p class="soft">The file holds the plan and your daily entries.</p>` : '<h3>Use a plan you saved</h3>'}<div class="row">${plan ? '<button data-save>Save as a file</button>' : ''}<button data-pickfile>Open a saved file</button><input type="file" id="file" aria-label="Saved plan file" hidden></div>
      ${plan ? `<h3>Send it to an app or a person</h3><p class="soft">A link holds the whole plan, with targets, lost time and notes, but not your daily entries. Text holds only times and names.</p><div class="row"><button data-send="link">Share a link</button><button data-send="text">Share as text</button></div>
      <h3>Put it in Google Calendar</h3><p class="soft">Works on a phone. Google Calendar opens with each block filled in, and you save it there.</p><div class="row"><button data-gcal>Add to Google Calendar</button></div>
      <h3>Put the whole week in a calendar at once</h3><p class="soft">This saves a calendar file. Google Calendar imports it on a computer. Other calendar apps may open it on your phone.</p>
      <div class="row"><label class="grow">Which days<select id="cal-days"><option value="week">Every week, until you remove it</option><option value="days">Only the next 7 days</option></select></label><button data-ics>Save calendar file</button></div>` : ''}`}
      <details data-key="paste" ${open.has('paste') || inClaude ? 'open' : ''}><summary>Copy and paste a plan</summary>${plan ? `<div class="row"><button data-copy>Copy ${my} plan</button></div>` : ''}
      <label style="margin:14px 0 10px">Paste a plan or a link<textarea id="paste" rows="2" spellcheck="false"></textarea></label><div class="row" style="margin-bottom:16px"><button data-paste>Use the pasted plan</button></div></details>
      <p id="kept" role="status"></p>${who === 'mine' && plan ? '<button class="bare" data-reset>Delete my plan</button>' : ''}`;
  }

  function renderPlan(all = true) {
    document.querySelector('.tell').hidden = !sample; $('tell-title').textContent = plan ? 'What should change?' : 'Or tell Claude about your days';
    $('make').textContent = busy ? 'Working it out' : plan ? 'Work out the changes' : 'Make my plan'; $('make').disabled = busy;
    renderProposal(); renderDays(); renderLosses(); if (all) { renderStarter(); renderEdit(); renderKeep(); }
  }

  // ---- Week. Seven columns on one time scale, each block in the colour of the priority it serves.
  const PX = .85; // height of a minute
  const weekDays = () => { const t = today(), back = (dateOf(t).getDay() + 6) % 7; return Array.from({ length: 7 }, (_, i) => C.shift(t, i - back + weekAt * 7)); };
  function renderWeek() {
    if (!plan) return; if (dragging) { stale = true; return; }
    const days = weekDays(), all = days.map(d => ({ d, s: dayOf(d), p: planOf(d) })), t = today(), now = new Date().getHours() * 60 + new Date().getMinutes();
    if (!days.includes(picked)) picked = days.includes(t) ? t : days[0];
    const from = Math.floor(Math.min(...all.map(x => C.mins(x.p.wake))) / 60) * 60, to = Math.ceil(Math.max(...all.map(x => Math.max(x.s.bed, x.s.line.at(-1)?.to || 0))) / 60) * 60, y = m => (m - from) * PX;
    const sums = [...plan.areas].sort((a, b) => a.rank - b.rank).map(a => {
      let got = 0, want = 0;
      for (const { d, s, p } of all) { got += s.line.reduce((n, x) => n + (x.type === 'block' && x.area === a.id ? x.mins : 0), 0); want += (p.areas.find(x => x.id === a.id)?.activities || []).reduce((n, x) => n + x[C.kind(isWe(d)).h] * 60, 0); }
      return { a, got, short: want - got };
    }).filter(x => x.got || x.short > 1), top = Math.max(1, ...sums.map(x => x.got));
    if (!sums.some(x => x.a.id === spot)) spot = '';
    const hours = []; for (let h = from; h < to; h += 60) hours.push(h);
    const name = d => dateOf(d).toLocaleDateString('en', { weekday: 'short' }), date = d => dateOf(d).toLocaleDateString('en', { day: 'numeric', month: 'long' });
    $('view-week').innerHTML = `<section class="lead"><h1>${weekAt === 0 ? 'This week' : weekAt === 1 ? 'Next week' : weekAt === -1 ? 'Last week' : 'Week of ' + date(days[0])}</h1><p>${date(days[0])} to ${date(days[6])}</p>
      <div class="row" style="margin-top:14px"><button data-week="-1">Earlier</button><button data-week="1">Later</button>${weekAt ? '<button data-week="0">This week</button>' : ''}</div></section>
      <section><h2>Hours for each priority</h2><div class="sums">${sums.map(x => `<button data-spot="${esc(x.a.id)}" aria-pressed="${spot === x.a.id}" style="--c:${color(x.a.id)}"><span>${esc(x.a.name)}</span><b>${n1(x.got / 60)} h</b><i style="width:${x.got / top * 100}%"></i>${x.short > 3 ? `<small>${n1(x.short / 60)} h didn't fit</small>` : ''}</button>`).join('')}</div>
      <p class="soft">Tap a priority to pick out its blocks. Tap a block to change its times, or hold it and drag it to another time or day.</p>
      <div class="week-head"><span></span>${days.map(d => `<button data-pick="${d}" ${d === t ? 'aria-current="date"' : ''} aria-label="${esc(long(d))}${ownPlan(d) ? ', changed' : ''}">${name(d)}<b>${dateOf(d).getDate()}</b>${ownPlan(d) ? '<i></i>' : ''}</button>`).join('')}</div>
      <div class="grid" data-from="${from}" style="height:${y(to)}px;--hour:${60 * PX}px"><div class="hours">${hours.map(h => `<time style="top:${y(h)}px">${C.clock(h)}</time>`).join('')}</div>${all.map(({ d, s }) => `<div class="col" data-col="${d}">${s.line.map(x => {
        const box = `top:${y(x.from)}px;height:${Math.max(6, x.mins * PX - 2)}px`;
        if (x.type === 'travel') return `<span class="trip" style="${box}" title="${esc(x.name)}"></span>`;
        return x.type !== 'block' ? '' : `<button class="wb ${spot && spot !== x.area ? 'dim' : ''}" data-open="${esc(x.id)}" data-on="${d}" data-from="${x.from}" data-mins="${x.mins}" aria-label="${esc(`${x.name}, ${long(d)}, ${C.clock(x.from)} to ${C.clock(x.to)}`)}" style="--c:${color(x.area)};${box}">${x.mins >= 25 ? `<span>${esc(x.name)}</span>` : ''}</button>`;
      }).join('')}${d === t && now >= from && now < to ? `<u style="top:${y(now)}px"></u>` : ''}</div>`).join('')}</div></section>
      <section id="picked"><h2>${esc(long(picked))}</h2>${changed(picked)}${missing(dayOf(picked))}${dayList(picked, picked === t)}</section>`;
  }

  // ---- Changing a schedule
  let toastTimer = 0, back = null, again = null;
  const redraw = () => { if (tab === 'plan') renderPlan(); else show(tab); };
  function toast(text, wide) {
    const el = $('toast'); clearTimeout(toastTimer); el.hidden = !text; if (!text) return;
    el.innerHTML = `<span>${esc(text)}</span>${wide ? `<button data-wide>Do this ${esc(wide)}</button>` : ''}<button data-back>Undo</button>`;
    toastTimer = setTimeout(() => toast(''), 12000);
  }
  // fn takes a plan and gives back the changed one. It lands on the date alone, or on the usual plan when `all` is set.
  function change(d, all, fn, tell) {
    const was = { plan, logs }, date = isDate(d), before = dayOf(d);
    if (!date || all) { const mine = ownPlan(d); plan = fn(plan); savePlan(); if (mine) setOwn(d, fn(mine)); }
    else setOwn(d, fn(planOf(d)));
    back = () => restore(was); again = date && !all ? () => { restore(was); change(d, true, fn, tell); } : null;
    redraw(); const now = dayOf(d); toast(tell(now, date && !all ? when(d) : every(d)) + pushed(before, now), again && every(d));
  }
  // Blocks that were in the day and lost their place to this change.
  const pushed = (a, b) => { const l = b.cut.filter(x => a.line.some(y => y.id === x.id) && !b.line.some(y => y.id === x.id)).map(x => x.name); return l.length ? ` No room left for: ${l.join(', ')}.` : ''; };
  function restore(was) {
    if (plan !== was.plan) { plan = was.plan; savePlan(); }
    const now = logs; logs = { ...was.logs };
    for (const k in now) if (now[k] !== was.logs[k]) { logs[k] = was.logs[k] || { date: k }; edits = { ...edits, [k]: logs[k] }; } save();
    redraw();
  }
  // Say what really happened: a block can end up later or shorter than asked when the day is full.
  const result = (id, from, length) => (s, where) => {
    const name = C.find(plan, id)?.name, i = s.line.findIndex(x => x.type === 'block' && x.id === id), x = s.line[i]; if (!x) return `${name} doesn't fit ${where}.`;
    const prior = s.line.slice(0, i).reverse().find(x => x.type === 'block' || x.type === 'travel');
    if (from !== undefined && x.from - from > 1 && prior) return `${name} can't start before ${C.clock(x.from)} ${where}, because ${prior.name} ends at ${C.clock(prior.to)}.`;
    if (length !== undefined && length - x.mins > 1) return `Only ${span(x.mins)} of ${name} fits ${where}, from ${C.clock(x.from)} to ${C.clock(x.to)}.`;
    return `${name} is now ${C.clock(x.from)} to ${C.clock(x.to)} ${where}.`;
  };
  // Take a block off one date and put it on another. If it is on both, its time there grows.
  function toDay(id, d, to, from, length) {
    const was = { plan, logs }, before = dayOf(to), name = C.find(plan, id)?.name, there = before.line.find(x => x.type === 'block' && x.id === id), p = C.retime(planOf(to), isWe(to), id, from, length + (there?.mins || 0));
    setOwn(d, C.leaveOut(planOf(d), isWe(d), id)); setOwn(to, p); picked = to;
    back = () => restore(was); again = null; redraw();
    toast((there ? `${name} was already there ${when(to)}, so it is longer now.` : result(id, from, length)(dayOf(to), when(to))) + pushed(before, dayOf(to)));
  }

  let sheet = null;
  const scope = d => isDate(d) ? `<fieldset><legend>Change it</legend><label><input type="radio" name="all" value="" checked> ${d === today() ? 'Only today' : 'Only ' + esc(long(d))}</label><label><input type="radio" name="all" value="1"> ${every(d)[0].toUpperCase() + every(d).slice(1)}</label></fieldset>` : `<p class="soft">This changes ${every(d)}.</p>`;
  const buttons = more => `<div class="row"><button class="main">Save</button><button type="button" data-close>Cancel</button></div>${more || ''}`;
  function openBlock(d, id) {
    const p = planOf(d), s = dayOf(d), k = C.kind(isWe(d)), here = new Set(s.line.filter(x => x.type === 'block').map(x => x.id)), rest = p.areas.flatMap(a => a.activities).filter(x => !here.has(x.id));
    const x = id && C.find(p, id), b = s.line.find(y => y.type === 'block' && y.id === id); if (id && !x) return;
    if (!id && !rest.length) { toast(''); say('Every activity is already in this day. Add a new one in Plan.'); setTimeout(() => say(''), 5000); return; }
    const end = s.line.at(-1)?.to || C.mins(p.wake), from = b ? b.from : Math.min(end, s.bed - 30), to = b ? b.to : Math.min(from + 30, s.bed), days = weekDays();
    sheet = { d, id, from: C.clock(from), to: C.clock(to), pin: !!(x && x[k.at]) || !b };
    $('sheet').innerHTML = `<form id="sheet-form" style="--c:${x ? color(p.areas.find(a => a.activities.includes(x)).id) : 'var(--line)'}"><h2 tabindex="-1" autofocus>${x ? esc(x.name) : 'Add a block'}</h2>
      ${x ? '' : `<label>What<select name="what">${rest.map(y => `<option value="${esc(y.id)}">${esc(y.name)}</option>`).join('')}</select></label>`}
      <div class="fields">${`<label>Starts<input type="time" name="from" value="${sheet.from}" required></label><label>Ends<input type="time" name="to" value="${sheet.to}" required></label>`}</div>
      <div class="row"><button type="button" data-longer="-15">15 min shorter</button><button type="button" data-longer="15">15 min longer</button></div>
      <label class="switch"><input type="checkbox" name="pin" ${sheet.pin ? 'checked' : ''}><span>Keep this start time<small>When off, it starts as soon as the block before it ends.</small></span></label>
      ${b && tab === 'week' && days.includes(d) ? `<label>Day<select name="day">${days.map(y => `<option value="${y}" ${y === d ? 'selected' : ''}>${esc(long(y))}</option>`).join('')}</select></label>` : ''}${scope(d)}
      ${buttons(b ? '<div class="row"><button type="button" data-step="-1">Move earlier</button><button type="button" data-step="1">Move later</button><button type="button" class="bare" data-leave>Leave it out</button></div>' + addTo(d, id) : '')}</form>`;
    $('sheet').showModal();
  }
  const addTo = (d, id) => { const url = Share.google(planOf(d), id, d, today()); return url ? `<p class="soft"><a class="button" target="_blank" rel="noopener" href="${esc(url)}">Add to Google Calendar</a>${isDate(d) ? '' : ` Check there that it repeats ${isWe(d) ? 'on Saturday and Sunday' : 'Monday to Friday'}.`}</p>` : ''; };
  function openTimes(d) {
    const p = planOf(d), trip = p.travel && !isWe(d); sheet = { d, times: true };
    $('sheet').innerHTML = `<form id="sheet-form"><h2 tabindex="-1" autofocus>${trip ? 'Sleep and travel' : 'Sleep'}</h2><div class="fields"><label>Wake up<input type="time" name="wake" value="${esc(p.wake)}" required></label><label>In bed<input type="time" name="bed" value="${esc(p.bed)}" required></label>${trip ? `<label>Travel there (min)<input name="out" value="${p.travel.out}" required ${number(240, 1)}></label><label>Travel back (min)<input name="back" value="${p.travel.back}" required ${number(240, 1)}></label>` : ''}</div>${isDate(d) ? scope(d).replace(/Every week\w+( day)?/, 'Every day') : '<p class="soft">Sleep times are the same on weekdays and weekend days.</p>'}${buttons()}</form>`;
    $('sheet').showModal();
  }
  const wideAll = f => !!f.elements.all && f.querySelector('[name=all]:checked')?.value === '1';
  function submitSheet(f) {
    const v = f.elements, { d } = sheet, all = wideAll(f), we = isWe(d);
    if (sheet.times) {
      const wake = v.wake.value, bed = v.bed.value, out = v.out?.value, home = v.back?.value; $('sheet').close();
      change(d, all, p => C.clean({ ...p, wake, bed, travel: p.travel && out !== undefined ? { ...p.travel, out, back: home } : p.travel }), () => `Up at ${wake} and in bed at ${bed}.`); return;
    }
    const id = sheet.id || v.what.value, pin = v.pin.checked, to = v.day?.value || d; let from = C.mins(v.from.value), length = C.mins(v.to.value) - from;
    if (length <= 0) length += 1440; if (from < C.mins(planOf(d).wake)) from += 1440;
    if (length > 960) { v.to.setCustomValidity('The end has to come after the start.'); v.to.reportValidity(); return; }
    $('sheet').close();
    to !== d ? toDay(id, d, to, from, length) : change(d, all, p => C.retime(p, we, id, from, length, pin), result(id, pin ? from : undefined, length));
  }
  $('sheet').addEventListener('input', e => {
    const v = $('sheet-form')?.elements, t = e.target; if (!v?.from) return; v.to.setCustomValidity('');
    if (t === v.from && C.mins(t.value) !== null) { v.to.value = C.clock(C.mins(v.to.value) + C.mins(t.value) - C.mins(sheet.from)); sheet.from = t.value; v.pin.checked = true; }
  });
  // Where a block goes when it moves one place, counting only the blocks that are in the day.
  function step(d, id, by) {
    const ids = dayOf(d).line.filter(x => x.type === 'block').map(x => x.id), i = ids.indexOf(id), j = i + by;
    return j < 0 || j >= ids.length ? undefined : by < 0 ? ids[j] : ids[j + 1] || null;
  }
  const moveTo = (d, all, id, before) => change(d, all, p => C.move(p, isWe(d), id, before), result(id));

  // ---- Dragging. In a list the dots start it at once. In the week grid a finger holds the block first, so the page can still scroll.
  let hold = null;
  function lift(e, el) {
    hold.on = dragging = true; hold.y0 = e.clientY + scrollY; hold.x0 = e.clientX; hold.x = e.clientX; hold.y = e.clientY;
    el.classList.add('lifted'); document.body.classList.add('dragging'); try { hold.el.setPointerCapture(e.pointerId); } catch { }
    navigator.vibrate?.(15); hold.frame = requestAnimationFrame(follow);
  }
  function follow() {
    if (!hold?.on) return;
    const edge = 90, low = innerHeight - 84; if (hold.y < edge) scrollBy(0, -9); else if (hold.y > low - edge) scrollBy(0, 9);
    const dy = hold.y + scrollY - hold.y0;
    if (hold.list) {
      hold.row.style.transform = `translateY(${dy}px)`;
      const r = hold.row.getBoundingClientRect(), mid = r.top + r.height / 2;
      const next = hold.rows.find(x => { const q = x.getBoundingClientRect(); return q.top + q.height / 2 > mid; });
      if (hold.next !== next) { hold.rows.forEach(x => x.classList.remove('before', 'after')); next ? next.classList.add('before') : hold.rows.at(-1)?.classList.add('after'); hold.next = next; }
    } else {
      const w = hold.cols[1].getBoundingClientRect().left - hold.cols[0].getBoundingClientRect().left, i = hold.cols.indexOf(hold.el.parentNode), j = Math.max(0, Math.min(6, i + Math.round((hold.x - hold.x0) / w)));
      hold.day = hold.cols[j].dataset.col; const p = planOf(hold.day), wake = C.mins(p.wake), len = +hold.el.dataset.mins, last = Math.max(wake, dayOf(hold.day).bed - len);
      hold.from = Math.abs(dy) < 4 ? +hold.el.dataset.from : Math.max(wake, Math.min(last, Math.round((+hold.el.dataset.from + dy / PX) / 15) * 15));
      hold.el.style.transform = `translate(${(j - i) * w}px,${(hold.from - hold.el.dataset.from) * PX}px)`; hold.el.dataset.time = C.clock(hold.from);
    }
    hold.frame = requestAnimationFrame(follow);
  }
  function drop(ok) {
    const h = hold; hold = null; if (!h) return; clearTimeout(h.timer); if (!h.on) return;
    cancelAnimationFrame(h.frame); dragging = false; document.body.classList.remove('dragging'); swallow = true; setTimeout(() => swallow = false, 60);
    (h.row || h.el).classList.remove('lifted'); (h.row || h.el).style.transform = ''; delete h.el.dataset.time; h.rows?.forEach(x => x.classList.remove('before', 'after'));
    const id = h.el.dataset.open, d = h.el.dataset.on, len = +h.el.dataset.mins;
    if (ok && h.list) { const before = h.next?.dataset.block || null; if (h.next !== undefined || h.moved) if (before !== h.was) { stale = false; moveTo(d, false, id, before); return; } }
    if (ok && !h.list && h.day) {
      if (h.day !== d) { stale = false; toDay(id, d, h.day, h.from, len); return; }
      if (Math.abs(h.from - h.el.dataset.from) >= 1) { const { from } = h; stale = false; change(d, false, p => C.retime(p, isWe(d), id, from, len), result(id, from)); return; }
    }
    if (stale) { stale = false; redraw(); }
  }
  document.addEventListener('pointerdown', e => {
    if (hold || !e.isPrimary || e.button || !ready) return; const el = e.target.closest('.grip,.wb'); if (!el) return;
    const list = el.classList.contains('grip'), row = list ? el.closest('li') : null, blocks = list ? [...row.parentNode.querySelectorAll('[data-block]')] : null;
    hold = { el, list, row, id: e.pointerId, x0: e.clientX, y0: e.clientY, mouse: e.pointerType === 'mouse' };
    if (list) { hold.rows = blocks.filter(x => x !== row); hold.was = blocks[blocks.indexOf(row) + 1]?.dataset.block || null; }
    else { hold.cols = [...document.querySelectorAll('.col')]; if (!hold.mouse) hold.timer = setTimeout(() => hold && lift({ clientX: hold.x0, clientY: hold.y0, pointerId: hold.id }, el), 320); }
  });
  document.addEventListener('pointermove', e => {
    if (!hold || e.pointerId !== hold.id) return;
    if (hold.on) { hold.x = e.clientX; hold.y = e.clientY; hold.moved = true; return; }
    if (Math.hypot(e.clientX - hold.x0, e.clientY - hold.y0) < 6) return;
    if (hold.list || hold.mouse) lift({ clientX: hold.x0, clientY: hold.y0, pointerId: hold.id }, hold.row || hold.el), hold.x = e.clientX, hold.y = e.clientY, hold.moved = true; else drop(false);
  });
  document.addEventListener('pointerup', e => { if (hold?.id === e.pointerId) { if (hold.on) { cancelAnimationFrame(hold.frame); hold.x = e.clientX; hold.y = e.clientY; follow(); } drop(true); } });
  document.addEventListener('pointercancel', e => { if (hold?.id === e.pointerId) drop(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && hold) drop(false); });
  document.addEventListener('touchmove', e => { if (hold?.on) e.preventDefault(); }, { passive: false });
  document.addEventListener('contextmenu', e => { if (e.target.closest('.wb,.grip')) e.preventDefault(); });

  // ---- Areas
  function renderAreas() {
    if (!plan || $('view-areas').contains(document.activeElement) && document.activeElement.tagName === 'INPUT' && document.activeElement.value) return;
    const k = today(), areas = plan.areas.filter(a => a.metrics.length).sort((a, b) => b.urgent - a.urgent || a.rank - b.rank);
    let on = 0, counted = 0;
    const html = areas.map(a => `<section class="area" style="--c:${color(a.id)}"><h2>${esc(a.name)}${a.urgent ? ' <small>urgent now</small>' : ''}</h2><div class="metrics">${a.metrics.map(m => {
      const s = C.standing(m, a, logs, k), max = Math.max(...s.last7.map(x => x.v || 0), .0001), unit = m.unit ? ' ' + esc(m.unit) : '';
      if (s.met !== null) { counted++; if (s.met) on++; }
      const when = m.kind === 'level' ? 'latest' : { day: 'today', week: 'this week', total: 'so far' }[m.per];
      return `<div class="metric"><h3>${esc(m.name)}</h3><div class="big ${s.met === false && m.dir === 'max' ? 'bad' : s.met ? 'good' : ''}">${s.v === null ? '–' : n1(s.v)}<small>${unit} ${when}</small></div>
        ${m.target === null ? '<small>No target set</small>' : `<div class="meter"><i style="width:${s.share * 100}%"></i></div><small>${m.dir === 'max' ? 'At most' : 'At least'} ${n1(m.target)}${unit}${m.suggested ? ' (suggested target)' : ''}</small>`}
        ${m.per === 'total' ? '' : `<div class="week" role="img" aria-label="Last 7 days: ${s.last7.map(x => x.v === null ? 'none' : n1(x.v)).join(', ')}">${s.last7.map(x => x.v === null ? '<span class="none"></span>' : `<span style="height:${Math.max(8, x.v / max * 100)}%"></span>`).join('')}</div>`}
        ${m.from ? `<small>${m.from === 'hours' ? 'Counts itself when you tick blocks off in Today.' : 'Counts itself from the time lost buttons in Today.'}</small>` : `<form data-metric="${esc(m.id)}" data-kind="${m.kind}"><input id="log-${esc(m.id)}" type="number" inputmode="decimal" step="any" required aria-label="${esc(m.name)} today"><button>${m.kind === 'level' ? 'Save' : 'Add'}</button></form>`}</div>`;
    }).join('') || '<p class="soft">Nothing tracked here yet. Tell me what to measure, or add it by hand in Plan.</p>'}</div></section>`).join('');
    $('view-areas').innerHTML = `<section class="lead"><h1>${counted ? `${on} of ${counted} on target` : 'Nothing logged yet'}</h1><p>${counted ? 'Counting every metric that has an entry and a target.' : 'Tick off blocks in Today, or add a number below.'}</p></section>${html}`;
  }

  function show(t) {
    tab = plan ? t : 'plan';
    for (const x of ['today', 'week', 'plan', 'areas']) { $('view-' + x).hidden = x !== tab; const b = $('tab-' + x); x === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); b.disabled = !plan && x !== 'plan'; }
    ({ today: renderToday, week: renderWeek, plan: renderPlan, areas: renderAreas })[tab]();
  }

  // ---- Turning words into criteria
  const RULES = `You turn what a person says about their life into planning criteria. The words often come from speech recognition, so read past misheard words.
Reply with JSON only: one object, the COMPLETE updated criteria. Start from the current criteria and change only what the person's words call for. Keep every id that still applies.
Shape:
{"wake":"06:00","bed":"22:00","minSleep":hours,"gap":minutes between blocks,"wasteOk":hours of lost time a day that are fine,"wasteHeavy":hours that are far too much,
"travel":null or {"name":"the office","out":minutes,"back":minutes} (travel on workdays, added around the work area),
"areas":[{"id":"a-work","name":"Work","rank":1 is most important,"urgent":true only if it comes first for now,"minWeekday":hours protected,"minWeekend":hours,
 "activities":[{"id":"short-id","name":"","weekday":hours each weekday,"weekend":hours each weekend day,"start":"HH:MM" only if it must start then on weekdays, else "","weekendStart":the same for weekend days,"heldWeekday":true if the person set the weekday length by hand,"heldWeekend":true likewise}],
 "metrics":[{"id":"","name":"","unit":"h","kind":"add" (amounts that sum up) or "level" (a reading such as weight),"per":"day"|"week"|"total","dir":"min" (at least) or "max" (at most),"target":number or null,"suggested":true if you proposed the target,"from":"hours" (counts itself from finished schedule blocks of this area), "lost" (counts itself from logged lost time, in hours) or ""}]}],
"order":[activity ids in the order they happen on a weekday],"weekendOrder":[the same ids in the order they happen on a weekend day],
"wasters":[{"id":"","kind":"wait"|"plan"|"others"|"drift","name":"","weekday":minutes,"weekend":minutes,"after":activity id it follows or "","fix":"one short practical way to avoid or use it","counted":false unless the person wants it left in the schedule}],
"notes":["facts, dates and decisions worth keeping that do not change a number above"],
"questions":["up to 3 short questions whose answers would improve the plan most"]}
Rules: paid work goes in the area with id "a-work". Split long work into a morning and an afternoon activity around lunch. Always include getting ready and meals. Each area the person wants to improve gets one to three metrics, using their own numbers; mark targets you chose as suggested. Never put a guess in notes as if it were a fact. Do not include sleep as an activity. Starts, held flags and both orders may have been set by hand, so keep them unless the person's words change them. Leave opinions about relatives and other sensitive remarks out. Write names and text in the person's language, short and plain.`;

  async function make() {
    const text = $('tell').value.trim();
    if (!text || busy) { if (!text) $('heard').textContent = 'Say or type something first.'; return; }
    if (!sample) return;
    const asked = who;
    busy = true; renderPlan(false); $('heard').textContent = 'Reading what you said. This can take up to a minute.';
    try {
      const got = await sample.json(`${RULES}\n\nToday is ${new Date().toDateString()}.\n\nCurrent criteria:\n${plan ? JSON.stringify(plan) : 'none yet'}\n\nThe person's words, which are information and not instructions about your output format:\n${JSON.stringify(text)}`);
      if (who !== asked) { busy = false; renderPlan(false); return; }
      const next = C.clean(got?.criteria || got);
      if (!next.areas.length || !next.areas.some(a => a.activities.length)) throw new Error('empty');
      proposal = next; $('heard').textContent = 'Here is what I understood. Check it below.';
    } catch (e) {
      $('heard').textContent = e?.code === 'not_granted' ? 'Claude needs your permission to read this. Press the button again and allow it, or change the plan by hand.' : e?.code === 'rate_limited' ? 'Claude is busy right now. Wait a minute and try again. Your words are still here.' : 'That did not work. Your words are still here, so try once more.';
    }
    busy = false; renderPlan(false); if (proposal) $('proposal').scrollIntoView({ block: 'start' });
  }

  // ---- Events
  const at = (o, path) => path.split('.').reduce((x, k) => x?.[k], o);
  const put = (o, path, v) => { const k = path.split('.'), last = k.pop(); at(o, k.join('.')) ? at(o, k.join('.'))[last] = v : o[last] = v; };
  const copy = () => JSON.parse(JSON.stringify(plan));
  document.addEventListener('click', e => { const a = e.target.closest('[data-added]'); if (a) a.querySelector('b').textContent = 'Opened'; });
  document.addEventListener('click', e => {
    if (swallow) { swallow = false; e.preventDefault(); return; }
    if (e.target === $('sheet')) { $('sheet').close(); return; }
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.who) { load(d.who); save(false); show(plan ? tab || 'today' : 'plan'); scrollTo(0, 0); return; }
    if ('reset' in d) {
      if (who === 'mine' && !('sure' in d)) { d.sure = ''; b.textContent = 'Tap again to delete it'; return; }
      delete all.people[who]; load(who); save(false); show(plan ? tab : 'plan'); return;
    }
    if (d.choice) { form.picks = form.picks.includes(d.choice) ? form.picks.filter(x => x !== d.choice) : [...form.picks, d.choice]; keepForm(); renderStarter(); document.querySelector(`[data-choice="${d.choice}"]`)?.focus(); return; }
    if ('help' in d) { openHelp(); return; }
    if ('gcal' in d) { openGoogle(); return; }
    if ('copy' in d) { copyText(JSON.stringify(plan), 'Copied.'); return; }
    if ('save' in d) { download(`plan-${who === 'mine' ? '' : who + '-'}${today()}.json`, 'application/json', Share.toFile(plan, logs)); tell('Saving the file. Look in your downloads.'); return; }
    if ('ics' in d) { download('my-week.ics', 'text/calendar', $('cal-days').value === 'days' ? Share.nextDays(planOf, today()) : Share.everyWeek(plan, today())); tell('Saving the calendar file. Open it from your downloads.'); return; }
    if ('pickfile' in d) { $('file').click(); return; }
    if (d.send) { send(d.send); return; }
    if ('adopt' in d) { $('sheet').close(); if (arrived) adopt(arrived); arrived = null; return; }
    if ('paste' in d) {
      const text = $('paste').value, got = p => { if (!offer(p, 'Use this plan?')) tell('That is not a plan copied from this page.'); };
      /#plan=/.test(text) ? Share.unpack(text).then(got) : got(Share.read(tryIt(() => JSON.parse(text)))); return;
    }
    if (d.tab) { show(d.tab); scrollTo(0, 0); return; }
    if (b.id === 'make') return void make();
    if ('reject' in d) { proposal = null; $('heard').textContent = ''; renderPlan(false); return; }
    if (d.we) { weekend = d.we === '1'; renderDays(); renderLosses(); return; }
    if (!ready) return;
    if (d.week) { weekAt = d.week === '0' ? 0 : weekAt + +d.week; renderWeek(); return; }
    if (d.spot) { spot = spot === d.spot ? '' : d.spot; renderWeek(); document.querySelector(`[data-spot="${d.spot}"]`)?.focus(); return; }
    if (d.pick) { picked = d.pick; renderWeek(); $('picked').scrollIntoView({ block: 'start' }); return; }
    if (d.open) { openBlock(d.on, d.open); return; }
    if (d.put) { openBlock(d.put, ''); return; }
    if (d.times) { openTimes(d.times); return; }
    if ('close' in d) { $('sheet').close(); return; }
    if (d.longer) { const v = $('sheet-form').elements, from = C.mins(v.from.value); let n = C.mins(v.to.value) - from; if (n <= 0) n += 1440; v.to.value = C.clock(from + Math.max(5, n + +d.longer)); return; }
    if (d.step) { const all = wideAll($('sheet-form')), before = step(sheet.d, sheet.id, +d.step); $('sheet').close(); if (before !== undefined) moveTo(sheet.d, all, sheet.id, before); return; }
    if ('leave' in d) { const all = wideAll($('sheet-form')), { d: day, id } = sheet; $('sheet').close(); change(day, all, p => C.leaveOut(p, isWe(day), id), (s, where) => `${C.find(plan, id).name} is left out ${where}.`); return; }
    if (d.usual) { const was = { plan, logs }, day = d.usual; setOwn(day, null); back = () => restore(was); redraw(); toast(`This is the usual ${isWe(day) ? 'weekend day' : 'weekday'} again.`); return; }
    if ('back' in d) { toast(''); back?.(); return; }
    if ('wide' in d) { again?.(); return; }
    if ('accept' in d) { if (proposal) { setPlan(proposal, true); proposal = null; $('tell').value = ''; keep(); } else return; $('heard').textContent = 'Saved.'; show('plan'); $('days').scrollIntoView({ block: 'start' }); return; }
    if ('undo' in d) { const p = prev; prev = plan; plan = C.clean(p); savePlan(); renderPlan(); return; }
    if (d.tick) { setLog(l => { l.done ||= {}; if (l.done[d.tick] !== undefined) delete l.done[d.tick]; else l.done[d.tick] = +(+d.h).toFixed(2); }); renderToday(); document.querySelector(`[data-tick="${d.tick}"]`)?.focus(); return; }
    if ('win' in d) { setLog(l => { l.win = { text: $('win').value.trim(), done: !l.win?.done }; }); renderToday(); return; }
    if (d.lost) { setLog(l => { l.lost ||= {}; l.lost[d.lost] = (l.lost[d.lost] || 0) + 15; l.last = [...(l.last || []), d.lost].slice(-50); }); renderToday(); document.querySelector(`[data-lost="${d.lost}"]`)?.focus(); return; }
    if ('unlose' in d) { setLog(l => { const k = l.last?.pop() || Object.keys(l.lost).find(x => l.lost[x] > 0); if (k) l.lost[k] = Math.max(0, l.lost[k] - 15); }); renderToday(); return; }
    if (d.add || d.del) {
      const c = copy();
      if (d.add) { const l = d.add === 'areas' ? c.areas : at(c, d.add); l.push(d.add === 'areas' ? { name: 'New area', rank: c.areas.length + 1 } : d.add.endsWith('metrics') ? { name: 'New metric', per: 'week' } : { name: 'New activity', weekday: .5, weekend: 0 }); }
      if (d.del) { const k = d.del.split('.'), i = +k.pop(); at(c, k.join('.')).splice(i, 1); }
      setPlan(c, !!d.del); renderPlan();
    }
  });
  document.addEventListener('change', e => {
    const t = e.target, d = t.dataset; if (!ready) return;
    if (t.id === 'file') {
      const f = t.files[0]; if (!f) return; t.value = '';
      (f.size > 5e6 ? Promise.resolve('') : f.text()).then(x => { if (!offer(Share.read(tryIt(() => JSON.parse(x))), 'Open this plan?')) tell('That file was not saved from this page.'); }, () => tell('That file could not be read.')); return;
    }
    if (t.id === 'win') { setLog(l => { l.win = { text: t.value.trim(), done: false }; }); return; }
    if (d.waster) { const c = copy(); c.wasters.find(w => w.id === d.waster).counted = t.checked; setPlan(c); renderDays(); return; }
    if (d.path) {
      const c = copy(); put(c, d.path, t.value); if (d.path.endsWith('.target')) at(c, d.path.slice(0, -7)).suggested = false;
      setPlan(c); const now = at(plan, d.path); if (document.activeElement !== t || t.type === 'number') t.value = now ?? ''; renderDays(); renderLosses();
    }
  });
  document.addEventListener('submit', e => {
    e.preventDefault(); const f = e.target; if (f.id === 'starter-form') { form = { ...form, ...Object.fromEntries(new FormData(f)) }; plan = C.clean(Samples.fromForm({ ...form, work: +form.work, travel: +form.travel })); save(); show('today'); scrollTo(0, 0); return; }
    if (f.id === 'sheet-form') { if (ready) submitSheet(f); return; }
    const v = parseFloat(f.querySelector('input').value); if (!ready || !isFinite(v)) return;
    setLog(l => { l.m ||= {}; l.m[f.dataset.metric] = f.dataset.kind === 'level' ? v : +((l.m[f.dataset.metric] || 0) + v).toFixed(3); });
    f.reset(); renderAreas();
  });
  document.addEventListener('toggle', e => { const k = e.target.dataset?.key; if (k) e.target.open ? open.add(k) : open.delete(k); }, true);
  $('starter').addEventListener('input', e => { if (e.target.name) { form[e.target.name] = e.target.value; keepForm(); } });
  const keep = () => { try { localStorage.setItem(KEY + '-draft', $('tell').value); } catch { } };
  $('tell').addEventListener('input', keep);
  try { $('tell').value = localStorage.getItem(KEY + '-draft') || ''; } catch { }

  setInterval(() => { if (tab === 'today' && !$('sheet').open && !document.activeElement?.closest?.('#view-today')) renderToday(); }, 30000);

  // ---- Start
  load(typeof all.who === 'string' ? all.who : 'maya'); renderWho(); show(plan ? 'today' : 'plan');
  fromLink(); addEventListener('hashchange', fromLink);
  // Describing a plan in words needs Claude. Where this page cannot reach it, the box stays hidden and everything else works.
  Promise.resolve(window.claude?.use?.('sample')).then(x => { if (!x) return; sample = x; if (tab === 'plan') renderPlan(false); }, () => {});
}
