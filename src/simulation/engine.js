// Each returned snapshot is independent of the previous one.
function overlay(rows, writes) {
  const visible = { ...rows };
  for (const [id, change] of Object.entries(writes)) {
    if (change.row) visible[id] = change.row;
    else delete visible[id];
  }
  return visible;
}

export const matches = (row, query) => Boolean(row) && (
  query.id !== undefined ? row.id === query.id :
  query.operator === '>=' ? row.value >= query.value :
  query.operator === '<' ? row.value < query.value : row.value > query.value
);

const select = (rows, query) => Object.values(rows).filter(row => matches(row, query));
const validId = id => Number.isSafeInteger(id) && id > 0;
const validValue = value => typeof value === 'number' && Number.isFinite(value);
const queryKey = query => query.id !== undefined ? 'id:' + query.id : (query.operator ?? '>') + query.value;

export function execute(previous, operation, dataset) {
  const state = structuredClone(previous);
  const { actor, type, id, value, name, query } = operation;
  if (![1, 2].includes(actor)) throw Error('Choose Transaction 1 or Transaction 2.');
  const otherActor = actor === 1 ? 2 : 1;
  const other = state.tx[otherActor];
  const tx = state.tx[actor];
  const step = state.log.length + 1;
  const entry = { operation, step };
  if (type === 'BEGIN') {
    if (tx?.status === 'Active') throw Error('This transaction is already active. Commit or roll it back first.');
    state.tx[actor] = { instance: step, status: 'Active', writes: {} };
    entry.message = 'T' + actor + ' started a new transaction.';
  } else {
    if (tx?.status !== 'Active') throw Error('Begin T' + actor + ' before using ' + type + '.');
    if (type === 'COMMIT' || type === 'ROLLBACK') {
      entry.changes = Object.keys(tx.writes).map(Number);
      if (type === 'COMMIT') {
        state.rows = overlay(state.rows, tx.writes);
        for (const [key, change] of Object.entries(tx.writes)) {
          state.versions[key] = { ...change, commit: step };
        }
      }
      tx.status = type === 'COMMIT' ? 'Committed' : 'Rolled back';
      entry.message = type === 'COMMIT' ? 'Pending changes become committed and visible to other transactions.' :
        'Pending changes are discarded. Earlier observations stay in history.';
      if (!Object.keys(tx.writes).length) entry.message = 'T' + actor + ' finished with no pending changes.';
      tx.writes = {};
    } else if (type === 'READ' || type === 'SELECT') {
      if (type === 'READ' ? !validId(query?.id) :
        !validValue(query?.value) || !['>', '>=', '<'].includes(query?.operator)) {
        throw Error('Enter a valid record ID or numeric predicate.');
      }
      // The scalar dataset permits pending changes. Other datasets expose committed rows and own writes.
      const pending = dataset.dirty && other?.status === 'Active' ? other.writes : {};
      const committed = select(state.rows, query);
      const rows = select(overlay(overlay(state.rows, pending), tx.writes), query);
      const sources = Object.fromEntries(rows.map(row => [row.id,
        tx.writes[row.id] ? { ...tx.writes[row.id], status: 'Own pending write' } :
        pending[row.id] ? { ...pending[row.id], status: 'Uncommitted' } :
        { ...state.versions[row.id], status: 'Committed' }
      ]));
      const read = { step, actor, instance: tx.instance, query, rows, committed, sources, own: tx.writes };
      const last = state.reads.findLast(reading => reading.instance === tx.instance && queryKey(reading.query) === queryKey(query));
      const dirty = rows.filter(row => sources[row.id].status === 'Uncommitted');
      if (dirty.length) {
        state.events.push({ kind: 'dirty', step, read, evidence: dirty.map(row => ({ id: row.id, ...sources[row.id] })) });
      }
      if (last) {
        const ids = new Set([...last.rows, ...rows].map(row => row.id));
        const evidence = [];
        for (const id of ids) {
          const version = state.versions[id];
          if (!version || version.commit <= last.step || version.actor === actor || tx.writes[id] || last.own[id]) continue;
          const before = last.rows.find(row => row.id === id);
          const after = rows.find(row => row.id === id);
          const oldCommitted = last.committed.find(row => row.id === id);
          const newCommitted = committed.find(row => row.id === id);
          const changed = type === 'READ'
            ? before && after && before.value !== after.value && before.value === oldCommitted?.value && after.value === newCommitted?.value &&
              last.sources[id]?.status === 'Committed' && sources[id]?.status === 'Committed'
            : Boolean(before) !== Boolean(after) && Boolean(before) === Boolean(oldCommitted) && Boolean(after) === Boolean(newCommitted);
          if (changed) evidence.push({ id, ...version, status: 'Committed', added: !before, removed: !after });
        }
        if (evidence.length) state.events.push({ kind: type === 'READ' ? 'nonrepeatable' : 'phantom', step, last, read, evidence });
      }
      state.reads.push(read);
      entry.read = read;
      entry.message = rows.length ? 'T' + actor + ' observed ' + resultText(read, type === 'SELECT') + '.' :
        'T' + actor + ' found no matching records.';
    } else {
      if (!['UPDATE', 'INSERT', 'DELETE'].includes(type)) throw Error('Choose a supported operation.');
      if (!validId(id)) throw Error('Record IDs must be positive whole numbers.');
      if (other?.status === 'Active' && other.writes[id]) throw Error('Another transaction has a pending change to this record. Finish it first.');
      const existing = overlay(state.rows, tx.writes)[id];
      if (type === 'INSERT' ? existing : !existing) throw Error(type === 'INSERT' ? 'This record ID already exists.' : 'This record does not exist.');
      if (type !== 'DELETE' && (!validValue(value) || (dataset.field === 'grade' && (value < 0 || value > 100)))) {
        throw Error(dataset.field === 'grade' ? 'Enter a grade from 0 to 100.' : 'Enter a numeric value.');
      }
      if (type === 'INSERT' && (typeof name !== 'string' || !name.trim())) throw Error('Enter a name for the new record.');
      const row = type === 'DELETE' ? null : { id, name: existing?.name ?? name.trim(), value };
      tx.writes[id] = { row, actor, instance: tx.instance, step, type };
      const action = type === 'UPDATE' ? 'an update to ' : type === 'INSERT' ? 'an insert for ' : 'a deletion of ';
      entry.message = 'T' + actor + ' staged ' + action + (existing?.name || name) + '. The committed table stays unchanged until COMMIT.';
    }
  }
  entry.instance = state.tx[actor].instance;
  state.log.push(entry);
  return state;
}

export function simulate(dataset, operations) {
  const snapshots = [{ rows: Object.fromEntries(dataset.rows.map(row => [row.id, row])), tx: {}, reads: [], versions: {}, events: [], log: [] }];
  for (const operation of operations) {
    try {
      snapshots.push(execute(snapshots.at(-1), operation, dataset));
    } catch (error) {
      return { snapshots, error: { step: snapshots.length, message: error.message } };
    }
  }
  return { snapshots };
}

export function resultText(read, identities = read.query.id === undefined) {
  if (!read.rows.length) return identities ? '∅' : 'No record';
  return identities ? '{' + read.rows.map(row => '#' + row.id).join(', ') + '}' : String(read.rows[0].value);
}
