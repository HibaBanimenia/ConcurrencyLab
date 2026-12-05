import test from 'node:test';
import assert from 'node:assert/strict';
import { datasets, labs, insert, op, query, read, update } from '../src/data/labs.js';
import { questions } from '../src/data/questions.js';
import { resultText, simulate } from '../src/simulation/engine.js';

function run(dataset, schedule) {
  const result = simulate(dataset, schedule);
  assert.equal(result.error, undefined);
  return result.snapshots.at(-1);
}
const kinds = state => state.events.map(event => event.kind);
const d = labs.dirty.schedule;
const n = labs.nonrepeatable.schedule;
const p = labs.phantom.schedule;
const selectAfter = (...writes) => [...p.slice(0, 3), ...writes, op(2, 'COMMIT'), query(1)];
test('dirty read detected immediately and links to pending source', () => {
  const s = run(datasets.scalar, d.slice(0, 4));
  assert.deepEqual(kinds(s), ['dirty']);
  assert.equal(s.rows[1].value, 100);
  assert.equal(s.events[0].evidence[0].step, 2);
  assert.equal(s.events[0].read.rows[0].value, 200);
});
for (const end of ['ROLLBACK', 'COMMIT']) {
  test('dirty read history survives later ' + end, () => {
    const s = run(datasets.scalar, [...d.slice(0, 4), op(1, end), d[5]]);
    assert.equal(s.rows[1].value, end === 'COMMIT' ? 200 : 100);
    assert.deepEqual(kinds(s), ['dirty']);
    assert.equal(s.reads[0].sources[1].status, 'Uncommitted');
  });
}
test('the same observed scalar is clean if committed first', () => {
  const s = run(datasets.scalar, labs.dirty.clean);
  assert.deepEqual(kinds(s), []);
  assert.equal(s.reads[0].rows[0].value, 200);
});
test('changed committed value flagged only on second point read', () => {
  assert.deepEqual(kinds(run(datasets.products, n.slice(0, 5))), []);
  const s = run(datasets.products, n);
  assert.deepEqual(kinds(s), ['nonrepeatable']);
  assert.deepEqual(s.reads.map(read => read.rows[0].value), [100, 150]);
});
test('both later-commit alternatives preserve observations', () => {
  assert.deepEqual(kinds(run(datasets.products, labs.nonrepeatable.clean)), []);
  assert.deepEqual(kinds(run(datasets.students, labs.phantom.clean)), []);
});
for (const [label, operation, id, direction] of [
  ['insert', insert(2, 4, 'Noah', 96), 4, 'added'],
  ['delete', op(2, 'DELETE', { id: 2 }), 2, 'removed'],
  ['update enters', update(2, 3, 99), 3, 'added'],
  ['update leaves', update(2, 2, 88), 2, 'removed']
]) {
  test('phantom membership from ' + label, () => {
    const s = run(datasets.students, selectAfter(operation));
    assert.deepEqual(kinds(s), ['phantom']);
    assert.equal(s.events[0].evidence[0].id, id);
    assert.equal(s.events[0].evidence[0][direction], true);
  });
}
test('equal result counts still expose changed identities', () => {
  const s = run(datasets.students, selectAfter(op(2, 'DELETE', { id: 2 }), insert(2, 4, 'Noah', 96)));
  assert.deepEqual(s.reads.map(read => read.rows.length), [2, 2]);
  assert.deepEqual(s.events[0].evidence.map(item => item.id), [2, 4]);
});
test('changed predicate does not produce a phantom', () => {
  assert.deepEqual(kinds(run(datasets.students, [...p.slice(0, 5), query(1, 85)])), []);
});
test('own writes do not produce any anomaly', () => {
  assert.deepEqual(kinds(run(datasets.scalar, [op(1, 'BEGIN'), read(1, 1), update(1, 1, 180), read(1, 1)])), []);
  assert.deepEqual(kinds(run(datasets.students, [op(1, 'BEGIN'), query(1), insert(1, 4, 'Noah', 96), query(1)])), []);
});
test('reader instances are distinct', () => {
  const s = run(datasets.products, [...n.slice(0, 2), op(1, 'COMMIT'), ...n.slice(2, 5), op(1, 'BEGIN'), n[5]]);
  assert.notEqual(s.reads[0].instance, s.reads[1].instance);
  assert.deepEqual(kinds(s), []);
});
test('invalid lifecycle, values and conflicts halt before the failing step', () => {
  for (const [steps, step, message] of [
    [[read(1, 1)], 1, /Begin/],
    [[d[0], d[0]], 2, /already active/],
    [[...d.slice(0, 3), update(2, 1, 400)], 4, /pending change/],
    [[d[0], update(1, 1, '')], 2, /numeric/]
  ]) {
    const { error, snapshots } = simulate(datasets.scalar, steps);
    assert.equal(error.step, step);
    assert.match(error.message, message);
    assert.equal(snapshots.length, step);
  }
});
test('snapshots exactly match independent prefix replay', () => {
  const { snapshots } = simulate(datasets.students, p);
  snapshots.forEach((snapshot, index) => assert.deepEqual(snapshot, run(datasets.students, p.slice(0, index))));
});
test('multiple anomalies can coexist in one run', () => {
  const s = run(datasets.scalar, [...d, op(1, 'BEGIN'), read(1, 1), op(2, 'BEGIN'), update(2, 1, 140), op(2, 'COMMIT'), read(1, 1)]);
  assert.deepEqual(kinds(s), ['dirty', 'nonrepeatable']);
});
test('practice schedules run and exact-step keys match engine evidence', () => {
  for (const lab of Object.values(labs)) assert.equal(run(datasets[lab.dataset], lab.practice).events.length, 1);
  for (const [, , dataset, schedule, , options, answer] of questions) {
    const s = run(dataset, schedule);
    if (options === null) assert.equal(s.events[0].step, answer);
  }
});
test('guided predictions correspond to simulator results', () => {
  for (const lab of Object.values(labs)) {
    const s = run(datasets[lab.dataset], lab.schedule.slice(0, lab.critical));
    assert.equal(resultText(s.reads.at(-1)), lab.answer);
  }
});
