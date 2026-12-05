import React, { useState } from 'react';
import { BookOpen, Database, GitCompareArrows, GitCommitHorizontal, Play, Printer, Terminal } from 'lucide-react';
import { datasets, labs, notation } from '../data/labs.js';
import { simulate } from '../simulation/engine.js';
import { Flow } from '../components/Workspace.jsx';
import { Heading } from './Labs.jsx';

const demo = simulate(datasets.scalar, labs.dirty.schedule).snapshots;

export function Preview() {
  const [step, setStep] = useState(0);
  const state = demo[step];
  const value = state.tx[1]?.writes[1]?.row.value;
  return <div className="preview">
    <div className="preview-head"><span><Terminal size={16} /> Schedule preview</span><span>STEP {step} / 6</span></div>
    <div className="preview-inner">
      <div className="preview-tx"><span className="blue"><b>T1</b> Writer</span><span className="purple"><b>T2</b> Reader</span></div>
      <Flow entry={state.log.at(-1)} />
      <div className="preview-db"><Database size={23} /><div><strong>Shared database</strong><span>Committed · X = {state.rows[1].value}</span></div>{value && <small>Pending · X = {value}</small>}</div>
      <p aria-live="polite">{state.log.at(-1)?.message ?? 'Step through a pending write, a read, and a rollback.'}</p>
      <button onClick={() => setStep((step + 1) % demo.length)}><Play size={15} />{step === demo.length - 1 ? 'Restart preview' : 'Preview next step'}</button>
    </div>
  </div>;
}

export function HowTo({ startTour }) {
  const instructions = [
    [Database, 'Read the shared state', 'Green labels mark committed records. Amber labels mark pending changes that a transaction still owns.'],
    [GitCommitHorizontal, 'Follow the schedule', 'Read the schedule from top to bottom. Each column tells you which transaction issues the operation.'],
    [Play, 'Control time', 'Step forward, play, or drag the timeline. Rewind to see exactly what was visible at an earlier read.'],
    [GitCompareArrows, 'Trace the evidence', 'Open an inspector step to connect the read with its source. Compare alternative orderings or build your own.']
  ];
  return <><Heading eyebrow="Getting started" title="How to Use">Run a short experiment and learn to read the laboratory workspace.</Heading>
    <div className="compare-grid"><section className="panel"><h2>Explore the interface</h2><p>The guided tour points out the controls inside a working lab.</p><button className="primary" onClick={startTour}>Start interface tour</button><div className="instruction-list">{instructions.map(([Icon, title, detail]) => <article key={title}><Icon size={20} /><div><h3>{title}</h3><p>{detail}</p></div></article>)}</div></section><Preview /></div>
  </>;
}

export function Fundamentals() {
  const [state, setState] = useState({ committed: 100, pending: null, status: 'Ready' });
  const active = state.status === 'Active';
  return <><Heading eyebrow="Optional preparation" title="Fundamentals">Start with a single transaction and observe what happens to a pending write.</Heading>
    <div className="compare-grid"><section className="panel"><h2>Transactions and schedules</h2>
      <p>A transaction groups operations into one unit. BEGIN starts it. READ observes a value, and WRITE stages a change.</p>
      <p>COMMIT makes pending changes part of the shared database. ROLLBACK discards them.</p>
      <p>Concurrency means transactions overlap in time. A schedule records their operations in order, with one column per transaction.</p>
      <p>Read <code>R(X)</code> as “read X” and <code>W(X = 200)</code> as “write 200 to X”.</p>
    </section><section className="panel stage"><h2><Database size={19} /> Shared variable X</h2><p>Transaction 1 · {state.status}</p>
      <p aria-live="polite"><strong>Committed: {state.committed}</strong> · Pending: {state.pending ?? 'None'}{state.observed !== undefined && ' · Last read: ' + state.observed}</p>
      <div className="actions"><button disabled={active} onClick={() => setState({ ...state, status: 'Active' })}>BEGIN</button><button disabled={!active} onClick={() => setState({ ...state, pending: 200 })}>WRITE 200</button><button disabled={!active} onClick={() => setState({ ...state, observed: state.pending ?? state.committed })}>READ X</button><button disabled={!active} onClick={() => setState({ ...state, committed: state.pending ?? state.committed, pending: null, status: 'Committed' })}>COMMIT</button><button disabled={!active} onClick={() => setState({ ...state, pending: null, status: 'Rolled back' })}>ROLLBACK</button><button onClick={() => setState({ committed: 100, pending: null, status: 'Ready' })}>Reset demo</button></div>
    </section></div></>;
}

export function StudyGuide() {
  return <><Heading eyebrow="Revision" title="Study Guide">Use the observation and its source to classify each anomaly.</Heading>
    <button className="no-print" onClick={() => window.print()}><Printer size={17} /> Print study guide</button>
    <section className="panel stage"><h2>Decision tree</h2>
      <ol><li>Did the reader observe another transaction’s pending value? Record a Dirty Read.</li><li>Does the same transaction repeat a point read? Check for a different committed value on the same existing record.</li><li>Does it repeat an unchanged predicate? Compare the identities of matching rows and look for a commit by another transaction.</li></ol>
      <p>Apply each check independently. A schedule can contain more than one anomaly.</p>
    </section>
    {Object.entries(labs).map(([id, lab]) => <section className="panel study" key={id}><h2>{lab.name}</h2><p>{lab.definition} {lab.why}</p><p><strong>Detection point</strong> · Step {lab.critical} in this example.</p>
      <ol>{lab.schedule.map((operation, i) => <li key={i}><code>T{operation.actor} · {notation(operation, datasets[lab.dataset])}</code></li>)}</ol>
      <p><strong>SQL equivalent</strong></p><code>{notation(lab.schedule[lab.critical - 1], datasets[lab.dataset], true)}</code>
    </section>)}
    <section className="panel"><h2>Check yourself</h2>
      <details><summary>If the writer commits after a dirty read, does the read become clean?</summary><p>The read stays dirty because its source was pending at that instant.</p></details>
      <details><summary>If a repeated query returns two rows both times, can there be a phantom?</summary><p>Yes. Compare the IDs. One row may have entered while another left.</p></details>
      <details><summary>If a transaction reads its own update, which anomaly does that prove?</summary><p>None of the three. These examples require a change from another transaction.</p></details>
    </section></>;
}

export function References() {
  return <><Heading eyebrow="Academic sources" title="References">The simulator isolates the evidence needed to recognize these three anomalies.</Heading>
    <div className="panel study"><h2><BookOpen size={19} /> Database documentation</h2>
      <p><a href="https://www.postgresql.org/docs/18/transaction-iso.html">PostgreSQL 18 · 13.2 Transaction Isolation</a></p>
      <p>Defines the phenomena and describes statement snapshots in Read Committed. PostgreSQL treats Read Uncommitted as Read Committed.</p>
      <p><a href="https://dev.mysql.com/doc/refman/8.4/en/innodb-transaction-isolation-levels.html">MySQL 8.4 · 17.7.2.1 Transaction Isolation Levels</a></p>
      <p>Documents InnoDB’s permissive reads and how visibility depends on configuration.</p>
    </div><section className="panel"><h2>Simulation model</h2>
      <p>The shared-variable dataset exposes pending changes. Product and student examples expose committed data plus the reader’s own changes. A second pending write to the same row is rejected with an explanation.</p>
      <p>Real databases apply concurrency control and isolation rules. These demonstrations model data visibility and operation order. They omit locking, blocking, MVCC, and database-specific conflict behavior.</p>
    </section></>;
}
