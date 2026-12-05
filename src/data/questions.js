import { datasets, op, query, read, update, insert, row } from './labs.js';

const balance = { ...datasets.scalar, rows: [row(7, 'Balance', 60)] };
const ticket = { ...datasets.products, rows: [row(42, 'Ticket', 35)] };
const scores = { ...datasets.students, rows: [row(11, 'Maya', 83), row(12, 'Leo', 91), row(13, 'Rina', 76)] };
const dirty = [op(1, 'BEGIN'), update(1, 7, 90), op(2, 'BEGIN'), read(2, 7), op(1, 'ROLLBACK'), op(2, 'COMMIT')];
const price = [op(1, 'BEGIN'), read(1, 42), op(2, 'BEGIN'), update(2, 42, 55), op(2, 'COMMIT'), read(1, 42), op(1, 'COMMIT')];
const select = query(1, 80);
const grades = [op(1, 'BEGIN'), select, op(2, 'BEGIN'), update(2, 13, 88), op(2, 'COMMIT'), select, op(1, 'COMMIT')];
const swapped = [...grades.slice(0, 3), op(2, 'DELETE', { id: 11 }), insert(2, 14, 'Eli', 96), ...grades.slice(4)];
const changed = [...grades.slice(0, 5), query(1, 85), grades[6]];
const later = [...price.slice(0, 3), price[5], ...price.slice(3, 5), price[6]];
const before = [...dirty.slice(0, 3), op(1, 'COMMIT'), dirty[3], dirty[5]];
const names = ['Dirty Read', 'Non-repeatable Read', 'Phantom Read', 'None of these'];
const identify = 'Which anomaly is demonstrated by this schedule?';
const find = 'Select the operation where the anomaly first becomes observable.';

export const questions = [
  ['Dirty Read', 'Easy', balance, dirty, identify, names, 0, 'T2 reads 90 at step 4 while T1 still owns the pending update.'],
  ['Dirty Read', 'Easy', balance, dirty, 'What value does T2 obtain at step 4?', ['60', '90', 'No record'], 1, 'The balance dataset exposes T1’s pending value of 90 to T2 at the read.'],
  ['Dirty Read', 'Intermediate', balance, dirty, find, null, 4, 'The update stages 90. Only the read uses it before commit.'],
  ['Dirty Read', 'Intermediate', balance, [...dirty.slice(0, 4), op(1, 'COMMIT'), dirty[5]], 'What does the later COMMIT change about step 4?', ['It makes the read clean', 'It changes T2’s observation', 'The read stays dirty'], 2, 'Commit changes visibility from that point onward. T2’s earlier observation stays uncommitted in history.'],
  ['Dirty Read', 'Advanced', balance, [...dirty.slice(0, 4), op(1, 'COMMIT'), dirty[5]], 'Reorder the steps so T2 reads 90 after it becomes committed.', 'reorder', 'clean', 'Move T1’s COMMIT before the read, keeping T1’s update before COMMIT and T2’s BEGIN before its read.'],
  ['Non-repeatable Read', 'Easy', ticket, price, identify, names, 1, 'T1 observes 35 and then 55 for ticket #42 while the same transaction is active.'],
  ['Non-repeatable Read', 'Easy', ticket, price, 'What does T1’s second read return?', ['35', '55', 'No record'], 1, 'T2 has committed 55 by the time T1 issues its second read.'],
  ['Non-repeatable Read', 'Intermediate', ticket, price, find, null, 6, 'Step 6 supplies the second observation. Step 5 makes the new price visible.'],
  ['Non-repeatable Read', 'Intermediate', ticket, price, 'Which steps establish the different observations?', ['3 and 4', '4 and 5', '2 and 6'], 2, 'Steps 2 and 6 are both reads by T1 of the same record. The commit between them accounts for the difference.'],
  ['Non-repeatable Read', 'Advanced', ticket, price, 'Reorder the steps so T1 sees the original 35 on both reads and T2 still commits 55.', 'reorder', 'same', 'Run both reads before T2 commits. The price dataset only exposes committed updates from other transactions.'],
  ['Phantom Read', 'Easy', scores, grades, identify, names, 2, 'The identical grade predicate gains #13 after T2 commits the update.'],
  ['Phantom Read', 'Easy', scores, grades, 'Which IDs match grade > 80 on the second query?', ['{#11, #12}', '{#11, #12, #13}', '{#12, #13}'], 1, 'Grades 83, 91, and 88 satisfy the strict threshold.'],
  ['Phantom Read', 'Intermediate', scores, grades, find, null, 6, 'The repeated query at step 6 reveals that #13 has entered the matching set.'],
  ['Phantom Read', 'Advanced', scores, swapped, 'Both observations return two rows. What changed?', ['#11 left and #14 entered', 'Only the values changed', 'Nothing relevant changed'], 0, 'The sets are {#11, #12} and {#12, #14}. Membership changed even though the counts are equal.'],
  ['Mixed comparison', 'Intermediate', scores, changed, identify, names, 3, 'The thresholds differ. A phantom requires the same predicate to be repeated.'],
  ['Mixed comparison', 'Easy', balance, before, identify, names, 3, 'T1 commits 90 before the only read. T2 sees a committed value.'],
  ['Mixed comparison', 'Intermediate', ticket, later, identify, names, 3, 'T1 reads 35 twice before T2 commits. The later commit leaves these historical observations intact.'],
  ['Mixed comparison', 'Advanced', scores, [...grades.slice(0, 3), update(2, 12, 97), ...grades.slice(4)], 'Updating #12 from 91 to 97 changes its value. Why is there no phantom?', ['The update is still pending', 'The same identities still match', 'T1 used a different threshold'], 1, 'Both queries match #11 and #12. An update produces a phantom only if it changes predicate membership.']
];
