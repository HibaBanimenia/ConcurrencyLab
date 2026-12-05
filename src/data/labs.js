export const op = (actor, type, details = {}) => ({ actor, type, ...details });
export const read = (actor, id) => op(actor, 'READ', { query: { id } });
export const query = (actor, value = 90, operator = '>') => op(actor, 'SELECT', { query: { value, operator } });
export const update = (actor, id, value) => op(actor, 'UPDATE', { id, value });
export const insert = (actor, id, name, value) => op(actor, 'INSERT', { id, name, value });
export const row = (id, name, value) => ({ id, name, value });

export const datasets = {
  scalar: { name: 'Shared variable', table: 'variables', field: 'value', dirty: true, rows: [row(1, 'X', 100)] },
  products: { name: 'Product prices', table: 'products', field: 'price', rows: [row(101, 'Product 101', 100)] },
  students: { name: 'Student grades', table: 'students', field: 'grade', rows: [row(1, 'Ava', 95), row(2, 'James', 92), row(3, 'Olivia', 85)] }
};

const dirty = [op(1, 'BEGIN'), update(1, 1, 200), op(2, 'BEGIN'), read(2, 1), op(1, 'ROLLBACK'), op(2, 'COMMIT')];
const product = [op(1, 'BEGIN'), read(1, 101), op(2, 'BEGIN'), update(2, 101, 150), op(2, 'COMMIT'), read(1, 101), op(1, 'COMMIT')];
const student = [op(1, 'BEGIN'), query(1), op(2, 'BEGIN'), insert(2, 4, 'Noah', 96), op(2, 'COMMIT'), query(1), op(1, 'COMMIT')];
const later = steps => [...steps.slice(0, 3), steps[5], steps[3], steps[4], steps[6]];

export const labs = {
  dirty: {
    name: 'Dirty Read', dataset: 'scalar', tone: 'amber', schedule: dirty,
    clean: [...dirty.slice(0, 3), op(1, 'COMMIT'), dirty[3], dirty[5]],
    definition: 'A transaction reads a change that another transaction has not committed.',
    why: 'The reader can carry away a value that disappears on rollback. A later commit also leaves the earlier read dirty.',
    compare: 'Both readers observe 200. In the alternative, T1 commits before T2 reads, so 200 is committed at the moment of observation.',
    predict: 'What will T2 read while T1’s write is still pending?', options: ['100', '200', 'No record'], answer: '200', critical: 4,
    practice: [op(2, 'BEGIN'), update(2, 1, 250), op(1, 'BEGIN'), read(1, 1), op(2, 'COMMIT'), op(1, 'COMMIT')]
  },
  nonrepeatable: {
    name: 'Non-repeatable Read', dataset: 'products', tone: 'blue', schedule: product, clean: later(product),
    definition: 'The same transaction reads the same existing record twice and sees a different committed value.',
    why: 'Another transaction commits an update between the reads. The first observation remains 100 even though the database now stores 150.',
    compare: 'T1 reads twice before T2 changes and commits the price. Both observations remain 100.',
    predict: 'What price will T1 observe on its second read?', options: ['100', '150', 'No record'], answer: '150', critical: 6,
    practice: [...product.slice(0, 3), update(2, 101, 175), ...product.slice(4)]
  },
  phantom: {
    name: 'Phantom Read', dataset: 'students', tone: 'purple', schedule: student, clean: later(student),
    definition: 'A repeated predicate query in the same transaction returns a different set of row identities after another transaction commits.',
    why: 'An insert, delete, or update can change which rows qualify. Even two sets with equal counts can contain different identities.',
    compare: 'T1 repeats the predicate before the matching row is inserted and committed. Both result sets contain IDs #1 and #2.',
    predict: 'Which IDs will match grade > 90 on the second query?', options: ['{#1, #2}', '{#1, #2, #4}', '{#1, #2, #3, #4}'], answer: '{#1, #2, #4}', critical: 6,
    practice: [...student.slice(0, 3), update(2, 3, 99), ...student.slice(4)]
  }
};

export function notation(operation, dataset, sql = false) {
  const { type, id, value, name, query } = operation;
  const label = key => dataset.table === 'variables' && key === 1 ? 'X' : '#' + key;
  switch (type) {
    case 'READ': return sql ? 'SELECT ' + dataset.field + ' FROM ' + dataset.table + ' WHERE id = ' + query?.id : 'R(' + label(query?.id) + ')';
    case 'SELECT': return (sql ? 'SELECT * FROM ' + dataset.table + ' WHERE ' : 'SELECT WHERE ') + dataset.field + ' ' + query?.operator + ' ' + query?.value;
    case 'UPDATE': return sql ? 'UPDATE ' + dataset.table + ' SET ' + dataset.field + ' = ' + value + ' WHERE id = ' + id : 'W(' + label(id) + ' = ' + value + ')';
    case 'INSERT': return sql ? "INSERT INTO " + dataset.table + " (id, name, " + dataset.field + ") VALUES (" + id + ", '" + String(name).replaceAll("'", "''") + "', " + value + ")" : 'INSERT(' + label(id) + ', ' + name + ', ' + value + ')';
    case 'DELETE': return sql ? 'DELETE FROM ' + dataset.table + ' WHERE id = ' + id : 'DELETE(' + label(id) + ')';
    default: return type;
  }
}
