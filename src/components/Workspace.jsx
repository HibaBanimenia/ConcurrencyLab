import React, { useEffect, useState } from 'react';
import { AlertTriangle, Database, GitCommitHorizontal, Info, Pause, Play, RotateCcw, SkipBack, SkipForward, Terminal } from 'lucide-react';
import { labs, notation } from '../data/labs.js';
import { resultText } from '../simulation/engine.js';

export function usePlayback(length) {
  const [cursor, setCursor] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  useEffect(() => {
    if (!playing || cursor >= length) return;
    const timer = setTimeout(() => setCursor(cursor + 1), 1050 / speed);
    return () => clearTimeout(timer);
  }, [cursor, length, playing, speed]);
  useEffect(() => { if (cursor >= length) setPlaying(false); }, [cursor, length]);
  const seek = position => {
    setPlaying(false);
    setCursor(Math.max(0, Math.min(position, length)));
  };
  return { cursor, playing, speed, setSpeed, seek, toggle: () => {
    if (!length) return;
    if (cursor >= length) setCursor(0);
    setPlaying(!playing);
  } };
}

export function Controls({ playback, length }) {
  const { cursor, seek, playing, toggle, speed, setSpeed } = playback;
  return <section className="controls panel" id="playback" aria-label="Playback controls">
    <div className="control-buttons">
      <button title="Restart" aria-label="Restart" onClick={() => seek(0)}><RotateCcw size={17} /></button>
      <button title="Previous step" aria-label="Previous step" disabled={!cursor} onClick={() => seek(cursor - 1)}><SkipBack size={17} /></button>
      <button className="primary" disabled={!length} onClick={toggle}>{playing ? <Pause size={16} /> : <Play size={16} />}{playing ? 'Pause' : 'Play'}</button>
      <button title="Next step" aria-label="Next step" disabled={cursor >= length} onClick={() => seek(cursor + 1)}><SkipForward size={17} /></button>
    </div>
    <label className="scrubber"><span>Step {cursor} of {length}</span><input aria-label="Timeline step" type="range" min="0" max={length} value={cursor} onChange={e => seek(+e.target.value)} /></label>
    <label className="speed">Speed <select aria-label="Playback speed" value={speed} onChange={e => setSpeed(+e.target.value)}>{[0.5, 1, 1.5, 2].map(x => <option key={x} value={x}>{x}×</option>)}</select></label>
  </section>;
}

export function Schedule({ operations, dataset, cursor = 0, seek, sql, highlight = [], exercise = false }) {
  return <div className="table-scroll"><table className="schedule" aria-label="Transaction schedule">
    <thead><tr><th>Step</th><th className="t1">Transaction 1</th><th className="t2">Transaction 2</th></tr></thead>
    <tbody>{operations.map((operation, index) => {
      const step = index + 1;
      return <tr key={index} className={step === cursor ? 'current' : highlight.includes(step) ? 'evidence-row' : step > cursor && !exercise ? 'future' : ''}>
        <th scope="row">{step}</th>
        {[1, 2].map(actor => <td key={actor}>{operation.actor === actor && (seek ?
          <button className={'operation t' + actor} aria-current={step === cursor ? 'step' : undefined} onClick={() => seek(step)}><code>{notation(operation, dataset, sql)}</code></button> :
          <code className={'t' + actor}>{notation(operation, dataset, sql)}</code>)}</td>)}
      </tr>;
    })}</tbody>
  </table>{!operations.length && <p className="empty">Add operations to see the schedule here.</p>}</div>;
}

export function Flow({ entry }) {
  const type = entry?.operation.type;
  const actor = entry?.operation.actor;
  const read = type === 'READ' || type === 'SELECT';
  const finish = ['COMMIT', 'ROLLBACK'].includes(type) && entry?.changes?.length;
  const transfer = ['READ', 'SELECT', 'UPDATE', 'INSERT', 'DELETE'].includes(type) || finish;
  const edge = actor === 1 ? 40 : 320;
  const path = read ? 'M180 18 H' + edge : finish ? 'M180 8 V29' : 'M' + edge + ' 18 H180';
  return <svg className="flow" viewBox="0 0 360 35" role="img" aria-label={transfer ? type + ' data flow for T' + actor : 'Two transactions connected to a shared database'}>
    <path d="M40 18 H320" stroke="currentColor" opacity=".3" strokeDasharray="4 5" />
    <circle cx="40" cy="18" r="4" className="t1" fill="currentColor" /><circle cx="320" cy="18" r="4" className="t2" fill="currentColor" />
    <rect x="175" y="13" width="10" height="10" rx="2" fill="currentColor" />
    {!!transfer && <g key={entry.step} className={'transfer ' + (type === 'COMMIT' ? 'green' : 't' + actor)}><circle r="5" fill="currentColor"><animateMotion dur=".55s" path={path} fill="freeze" />{type === 'ROLLBACK' && <animate attributeName="opacity" from="1" to="0" dur=".55s" fill="freeze" />}</circle></g>}
  </svg>;
}

function Transaction({ actor, dataset, state, sql }) {
  const transaction = state.tx[actor];
  const entries = state.log.filter(entry => entry.instance === transaction?.instance);
  return <div className={'transaction t' + actor}>
    <div className="transaction-title"><Terminal size={15} /> <strong>Transaction {actor}</strong><span>{transaction?.status ?? 'Ready'}</span></div>
    {entries.length ? <ul>{entries.map(entry => <li key={entry.step}><code>{notation(entry.operation, dataset, sql)}</code>{entry.read && <b> → {resultText(entry.read)}</b>}{entry.step === state.log.length && <small> · Current</small>}</li>)}</ul> : <small>Waiting for BEGIN</small>}
    {!!Object.keys(transaction?.writes ?? {}).length && <small>Own pending rows: {Object.keys(transaction.writes).join(', ')}</small>}
  </div>;
}

export function DatabaseView({ state, dataset, sql }) {
  const pending = Object.entries(state.tx).flatMap(([actor, tx]) => Object.entries(tx.writes).map(([id, change]) => ({ actor, id, ...change })));
  const added = state.events.filter(event => event.kind === 'phantom' && event.step === state.log.length).flatMap(event => event.evidence.filter(item => item.added).map(item => item.id));
  return <section className="panel data-panel" id="database">
    <h2><Database size={19} /> Shared database</h2>
    <div className="transactions" id="transactions">{[1, 2].map(actor => <Transaction key={actor} {...{ actor, state, dataset, sql }} />)}</div>
    <Flow entry={state.log.at(-1)} />
    <div id="visibility" className="visibility">
      <div className="state-title"><span className="dot green" /> Committed records <code>{dataset.table}</code></div>
      <table className="records"><thead><tr><th>ID</th><th>Record</th><th>{dataset.field}</th></tr></thead><tbody>{Object.values(state.rows).map(row => <tr key={row.id} className={added.includes(row.id) ? 'new-row' : ''}><td>#{row.id}</td><td>{row.name}{added.includes(row.id) && ' · New match'}</td><td>{row.value}</td></tr>)}</tbody></table>
      {!Object.keys(state.rows).length && <p className="empty">The committed table is empty.</p>}
      <div className="state-title pending"><span className="dot amber" /> Pending modifications</div>
      {pending.length ? <ul className="pending-list">{pending.map(change => <li key={change.actor + ':' + change.id}>T{change.actor} · {change.type} #{change.id} {change.row && '→ ' + change.row.value} <span>Uncommitted</span></li>)}</ul> : <p className="empty">No pending changes.</p>}
    </div>
    <div className="observations"><h3>Read observations</h3>
      {state.reads.length ? <div className="observations-grid">{state.reads.map(read => <div className={'observation t' + read.actor} key={read.step}><small>T{read.actor} · Step {read.step}</small><code>{notation(state.log[read.step - 1].operation, dataset)}</code><strong>{resultText(read)}</strong><small>{[...new Set(Object.values(read.sources).map(source => source.status))].join(', ') || 'Empty result'}</small></div>)}</div> : <p className="empty">Results appear after a read runs.</p>}
    </div>
  </section>;
}

export function Inspector({ events, seek }) {
  return <section className="panel inspector" id="inspector">
    <h2><AlertTriangle size={18} /> Anomaly inspector</h2>
    {!events.length && <p className="empty">No anomalies detected at this point in the schedule.</p>}
    {events.map(event => <article className="alert" key={event.kind + event.step}>
      <h3>{labs[event.kind].name} · step {event.step}</h3>
      <p>T{event.read.actor} observed <strong>{resultText(event.read)}</strong>{event.last && <> after observing <strong>{resultText(event.last)}</strong> at step {event.last.step}</>}.</p>
      {event.evidence.map(item => <p key={item.id}>Record #{item.id}{item.added ? ' joined the result' : item.removed ? ' left the result' : ''}. T{item.actor} changed it at step {item.step}{item.commit ? ' and committed at step ' + item.commit : ' and was uncommitted at the read'}.</p>)}
      <div className="actions">{[...new Set([event.last?.step, ...event.evidence.flatMap(item => [item.step, item.commit]), event.step].filter(Boolean))].sort((a, b) => a - b).map(step => <button key={step} onClick={() => seek(step)}>Step {step}</button>)}</div>
    </article>)}
  </section>;
}

export default function Workspace({ dataset, operations, simulation, playback, sql, setSql }) {
  const length = simulation.snapshots.length - 1;
  const cursor = Math.min(playback.cursor, length);
  const state = simulation.snapshots[cursor];
  const entry = state.log.at(-1);
  const supportingSteps = state.events.filter(event => event.step === cursor).flatMap(event =>
    [event.last?.step, ...event.evidence.flatMap(item => [item.step, item.commit])]);
  return <div className="workspace">
    <Controls playback={playback} length={length} />
    <div className="workspace-grid">
      <div className="stack">
        <section className="panel" id="schedule"><div className="panel-heading"><h2><GitCommitHorizontal size={20} /> Transaction schedule</h2><button aria-pressed={sql} onClick={() => setSql(!sql)} title="Toggle operation notation">{sql ? 'SQL' : 'Notation'}</button></div>
          <Schedule {...{ operations, dataset, cursor, sql }} seek={playback.seek} highlight={supportingSteps} />
        </section>
        <section className="panel explanation" id="explanation" aria-live="polite"><h2><Info size={18} /> {entry ? 'Step ' + cursor + ' explanation' : 'Before the experiment'}</h2>
          <p>{entry?.message ?? 'The shared database starts with committed records. Select Next step to begin, or Play to run the schedule.'}</p>
          {state.events.filter(event => event.step === cursor).map(event => <p key={event.kind}><strong>{labs[event.kind].name}.</strong> {event.kind === 'dirty' ? 'The reader used a value from another transaction’s pending write.' : event.kind === 'phantom' ? 'The same predicate returned different record identities after another transaction committed.' : 'A second read of the same record saw a different committed value.'}</p>)}
        </section>
      </div>
      <div className="stack"><DatabaseView {...{ state, dataset, sql }} /><Inspector events={state.events} seek={playback.seek} /></div>
    </div>
  </div>;
}
