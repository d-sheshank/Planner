// Three invented people for visitors to explore, a week of made-up entries for each, and the plan behind "Make my own".
const Samples = (() => {
  const act = (id, name, weekday, weekend, more) => ({ id, name, weekday, weekend, ...more });
  const care = (cook = 'Dinner') => ({ id: 'a-care', name: 'Meals and getting ready', rank: 1, minWeekday: 1.5, minWeekend: 1.5, activities: [act('ready', 'Breakfast and get ready', .75, 1), act('lunch', 'Lunch', .5, .75), act('dinner', cook, .75, 1)], metrics: [] });
  const hours = (id, name, target) => ({ id, name, unit: 'h', per: 'week', target, from: 'hours' });
  const lost = target => ({ id: 'lost', name: 'Time lost', unit: 'h', per: 'day', dir: 'max', target, from: 'lost' });
  const people = [
    { id: 'maya', name: 'Maya', about: 'Product designer learning Spanish', plan: {
      wake: '06:45', bed: '22:45', minSleep: 7, gap: 5, wasteOk: 1.5, wasteHeavy: 4, travel: { name: 'the studio', out: 25, back: 30 },
      areas: [care(),
        { id: 'a-work', name: 'Work', rank: 2, minWeekday: 7, activities: [act('w1', 'Design work', 3.5, 0, { start: '09:00' }), act('w2', 'Meetings and reviews', 4, 0)], metrics: [hours('work-h', 'Hours worked', 37)] },
        { id: 'health', name: 'Health', rank: 3, activities: [act('run', 'Run', .5, 1.25)], metrics: [{ id: 'km', name: 'Distance run', unit: 'km', per: 'week', target: 20 }, { id: 'rest-hr', name: 'Resting heart rate', unit: 'bpm', kind: 'level', dir: 'max', target: 60 }] },
        { id: 'spanish', name: 'Spanish', rank: 4, activities: [act('study', 'Spanish lesson', .75, 1)], metrics: [{ id: 'words', name: 'New words', unit: 'words', per: 'week', target: 50 }, lost(1.5)] },
        { id: 'people', name: 'Friends and home', rank: 5, activities: [act('friends', 'Friends', 1, 4), act('home', 'Tidy the flat', .25, 1.5)], metrics: [hours('people-h', 'Time with friends and at home', 14)] }],
      order: ['run', 'ready', 'w1', 'lunch', 'w2', 'dinner', 'study', 'friends', 'home'], weekendOrder: ['ready', 'run', 'home', 'lunch', 'friends', 'dinner', 'study'],
      wasters: [{ id: 'scroll', kind: 'drift', name: 'Scrolling after dinner', weekday: 45, weekend: 60, after: 'dinner', fix: 'Leave the phone in the hall.' }, { id: 'late', kind: 'wait', name: 'Meetings that start late', weekday: 20, weekend: 0, after: 'w2', fix: 'Keep a ten-minute task ready.' }] },
      log: i => ({ done: { run: [.5, 0, .5, .75, .5, 1.25, 1][i], w1: 3.5, w2: 4, friends: [.5, 1, 1, 0, 1.5, 4, 3][i] }, lost: { drift: [45, 30, 60, 30, 75, 60, 30][i], wait: [15, 30, 0, 15, 0, 0, 0][i] }, m: { km: [4, 0, 5, 0, 4, 8, 0][i], 'rest-hr': [62, 61, 61, 60, 60, 59, 59][i], words: [10, 8, 12, 0, 9, 15, 6][i] } }) },
    { id: 'leo', name: 'Leo', about: 'Student with a part-time café job', plan: {
      wake: '08:00', bed: '00:00', minSleep: 7.5, gap: 10, wasteOk: 2, wasteHeavy: 5, travel: { name: 'campus', out: 15, back: 15 },
      areas: [care(),
        { id: 'a-work', name: 'Classes and study', rank: 2, minWeekday: 5, activities: [act('w1', 'Lectures', 3, 0, { start: '10:00' }), act('w2', 'Library study', 2.5, 0)], metrics: [hours('study-h', 'Study hours', 26), { id: 'pages', name: 'Thesis pages', unit: 'pages', per: 'total', target: 40 }] },
        { id: 'job', name: 'Café job', rank: 3, activities: [act('shift', 'Café shift', 0, 5, { weekendStart: '10:00' })], metrics: [{ id: 'saved', name: 'Saved for the summer', unit: '€', per: 'week', target: 60 }] },
        { id: 'band', name: 'Band', rank: 4, activities: [act('guitar', 'Guitar practice', 1, 1), act('song', 'Write songs', .5, 1)], metrics: [hours('band-h', 'Hours played', 9), lost(2)] },
        { id: 'fit', name: 'Climbing', rank: 5, activities: [act('climb', 'Climbing', 1.25, 1.5)], metrics: [{ id: 'routes', name: 'Routes finished', unit: 'routes', per: 'week', target: 12 }] }],
      order: ['ready', 'w1', 'lunch', 'w2', 'climb', 'dinner', 'guitar', 'song'], weekendOrder: ['ready', 'shift', 'lunch', 'climb', 'dinner', 'guitar', 'song'],
      wasters: [{ id: 'games', kind: 'drift', name: 'One more game', weekday: 60, weekend: 90, after: 'dinner', fix: 'Play after practice, not before it.' }, { id: 'notes', kind: 'plan', name: 'Reorganising notes', weekday: 30, weekend: 0, after: 'w2', fix: 'Write one page first.' }] },
      log: i => ({ done: { w1: 3, w2: [2.5, 2, 1, 2.5, 2, 0, 0][i], guitar: [1, 1, 0, 1, 1.5, 2, 1][i] }, lost: { drift: [60, 90, 120, 45, 60, 90, 60][i], plan: [30, 0, 45, 15, 30, 0, 0][i] }, m: { pages: [1, 2, 0, 3, 1, 0, 2][i], saved: [0, 0, 0, 0, 0, 35, 30][i], routes: [3, 0, 4, 0, 2, 5, 0][i] } }) },
    { id: 'nora', name: 'Nora', about: 'Bakery owner who starts before dawn', plan: {
      wake: '04:30', bed: '21:00', minSleep: 7, gap: 5, wasteOk: 1, wasteHeavy: 3, travel: { name: 'the bakery', out: 10, back: 10 },
      areas: [care('Cook and eat dinner'),
        { id: 'a-work', name: 'Bakery', rank: 2, minWeekday: 7, activities: [act('w1', 'Bake', 4, 0, { start: '05:30' }), act('w2', 'Shop and orders', 3.5, 0)], metrics: [{ id: 'waste', name: 'Unsold loaves', unit: 'loaves', per: 'week', dir: 'max', target: 30 }, { id: 'orders', name: 'New catering orders', unit: 'orders', per: 'week', target: 3 }] },
        { id: 'family', name: 'Family', rank: 3, minWeekday: 1.5, activities: [act('sam', 'Time with Sam', 2, 4)], metrics: [hours('family-h', 'Hours together', 16)] },
        { id: 'calm', name: 'Rest and garden', rank: 4, activities: [act('nap', 'Nap', .5, .5), act('garden', 'Garden', .75, 2)], metrics: [lost(1)] },
        { id: 'book', name: 'Recipe book', rank: 5, activities: [act('write', 'Write recipes', .75, 1.5)], metrics: [{ id: 'recipes', name: 'Recipes written', unit: 'recipes', per: 'total', target: 60 }] }],
      order: ['ready', 'w1', 'w2', 'lunch', 'nap', 'garden', 'write', 'sam', 'dinner'], weekendOrder: ['ready', 'garden', 'write', 'lunch', 'nap', 'sam', 'dinner'],
      wasters: [{ id: 'supplier', kind: 'wait', name: 'Waiting for deliveries', weekday: 30, weekend: 0, after: 'w1', fix: 'Agree on a delivery window.' }, { id: 'favours', kind: 'others', name: 'Last-minute favours', weekday: 25, weekend: 30, after: 'w2', fix: 'Take requests until noon only.' }] },
      log: i => ({ done: { w1: 4, w2: 3.5, sam: [2, 1.5, 2, 2, 1, 4, 5][i] }, lost: { wait: [30, 15, 30, 0, 30, 0, 0][i], others: [15, 30, 0, 30, 15, 30, 0][i] }, m: { waste: [6, 4, 7, 3, 5, 0, 0][i], orders: [1, 0, 0, 1, 1, 0, 0][i], recipes: [1, 0, 2, 0, 1, 2, 1][i] } }) }
  ];
  // Entries for the two weeks before today, by weekday, so the numbers are never empty. Today starts blank.
  function logs(person, today, C) {
    const out = {};
    for (let n = 1; n <= 14; n++) {
      const k = C.shift(today, -n), [y, m, d] = k.split('-').map(Number), i = (new Date(y, m - 1, d).getDay() + 6) % 7, l = person.log(i), day = new Set(C.schedule(C.clean(person.plan), i > 4).line.map(x => x.id));
      for (const x in l.done) if (!l.done[x] || !day.has(x)) delete l.done[x];
      out[k] = { date: k, ...l };
    }
    return out;
  }
  // What the short form can add. Hours are for a weekday and a weekend day.
  const choices = [
    { id: 'exercise', name: 'Exercise', weekday: .75, weekend: 1, early: true, metric: 'Hours of exercise' },
    { id: 'family', name: 'Family', weekday: 1.5, weekend: 4, metric: 'Hours with family' },
    { id: 'friends', name: 'Friends', weekday: .5, weekend: 3, metric: 'Hours with friends' },
    { id: 'learning', name: 'Learning', weekday: .75, weekend: 1, metric: 'Hours of learning' },
    { id: 'project', name: 'My own project', weekday: 1, weekend: 2, metric: 'Hours on my project' },
    { id: 'home', name: 'Home and errands', weekday: .5, weekend: 2, metric: 'Hours on home and errands' },
    { id: 'rest', name: 'Rest and hobbies', weekday: 1, weekend: 2, metric: 'Hours of rest and hobbies' }];
  // picks: ids from `choices`, most important first.
  function fromForm({ wake, bed, start, work, travel, picks }) {
    const mine = picks.map(id => choices.find(x => x.id === id)).filter(Boolean), half = Math.round(work * 2) / 4, early = mine.filter(x => x.early).map(x => x.id), late = mine.filter(x => !x.early).map(x => x.id);
    return {
      wake, bed, minSleep: 7, gap: 5, wasteOk: 2, wasteHeavy: 5, travel: work > 0 && travel > 0 ? { name: 'work', out: travel, back: travel } : null,
      areas: [care(), ...(work > 0 ? [{ id: 'a-work', name: 'Work or study', rank: 2, minWeekday: work, activities: [act('w1', 'Work, first part', half, 0, { start }), act('w2', 'Work, second part', work - half, 0)], metrics: [hours('work-h', 'Hours worked', work * 5)] }] : []),
        ...mine.map((x, i) => ({ id: x.id, name: x.name, rank: i + 3, activities: [act('do-' + x.id, x.name, x.weekday, x.weekend)], metrics: [{ ...hours(x.id + '-h', x.metric, x.weekday * 5 + x.weekend * 2), suggested: true }] })),
        { id: 'time', name: 'Lost time', rank: 20, activities: [], metrics: [{ ...lost(2), suggested: true }] }],
      order: [...early.map(x => 'do-' + x), 'ready', 'w1', 'lunch', 'w2', 'dinner', ...late.map(x => 'do-' + x)],
      weekendOrder: ['ready', ...early.map(x => 'do-' + x), ...late.slice(0, 2).map(x => 'do-' + x), 'lunch', ...late.slice(2).map(x => 'do-' + x), 'dinner']
    };
  }
  return { people, logs, choices, fromForm };
})();
if (typeof module !== 'undefined') module.exports = Samples;
