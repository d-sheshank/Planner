// A made-up person's criteria, used by the tests and the sample week. No real details belong in this file.
const example = {
  wake: '06:30', bed: '22:30', minSleep: 7, gap: 5, wasteOk: 2, wasteHeavy: 5, travel: { name: 'the studio', out: 25, back: 35 },
  areas: [
    { id: 'a-care', name: 'Getting ready and meals', rank: 1, minWeekday: 1, minWeekend: 1.5, activities: [{ id: 'dress', name: 'Wash and dress', weekday: .5, weekend: .5 }, { id: 'lunch', name: 'Lunch', weekday: .5, weekend: 1 }], metrics: [] },
    { id: 'a-work', name: 'Work', rank: 2, minWeekday: 7, activities: [{ id: 'w1', name: 'Work, morning', weekday: 3.5, weekend: 0, start: '09:00' }, { id: 'w2', name: 'Work, afternoon', weekday: 3.5, weekend: 0 }], metrics: [{ id: 'work-h', name: 'Hours worked', unit: 'h', per: 'week', target: 35, from: 'hours' }] },
    { id: 'health', name: 'Health', rank: 3, activities: [{ id: 'run', name: 'Run', weekday: .75, weekend: 1.5 }], metrics: [{ id: 'runs', name: 'Runs', unit: 'runs', per: 'week', target: 4, suggested: true }, { id: 'weight', name: 'Weight', unit: 'kg', kind: 'level', target: null }] },
    { id: 'music', name: 'Music', rank: 4, activities: [{ id: 'piano', name: 'Piano practice', weekday: 1, weekend: 2 }], metrics: [{ id: 'lost', name: 'Time lost', unit: 'h', per: 'day', dir: 'max', target: 2, from: 'lost' }] }],
  order: ['run', 'dress', 'w1', 'lunch', 'w2', 'piano'],
  wasters: [{ id: 'scroll', kind: 'drift', name: 'Scrolling in bed', weekday: 40, weekend: 60, after: 'run', fix: 'Charge the phone in the hall.' }], notes: ['Concert on 3 May'], questions: ['When is your next race?']
};
if (typeof module !== 'undefined') module.exports = example;
