import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, FlaskConical, GitCompareArrows, Plus, Trash2 } from 'lucide-react';
import { datasets, labs, op, notation } from '../data/labs.js';
import { simulate, resultText } from '../simulation/engine.js';
import Workspace, { Controls, Schedule, usePlayback } from '../components/Workspace.jsx';

export function Heading({ eyebrow, title, children }) {
  return <header className="page-heading"><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{children}</p></header>;
}

export function FindStep({ operations, dataset, expected, evidence, onCorrect, onReplay, exam }) {
  const [attempt, setAttempt] = useState(null);
  const correct = attempt === expected;
  const hint = operation => ['READ', 'SELECT'].includes(operation.type) ? 'This read lacks the required evidence. Check the value’s commit status or compare it with an earlier observation.' :
    operation.type + ' sets up the schedule. The anomaly becomes visible when a transaction reads.';
  return <div>
    <Schedule operations={operations} dataset={dataset} cursor={attempt ?? 0} seek={step => { setAttempt(step); if (step === expected) onCorrect?.(); }} exercise highlight={correct ? [expected, ...evidence] : []} />
    {attempt && <div className={'feedback ' + (correct ? 'success' : '')} role="status">{correct ? 'Step ' + expected + ' exposes the anomaly. The highlighted operations establish what the reader saw and where the change came from.' : exam ? 'Step ' + attempt + ' does not expose the anomaly.' : hint(operations[attempt - 1])}
      {correct && onReplay && <div className="actions"><button onClick={() => onReplay(expected)}>Replay evidence</button></div>}
    </div>}
  </div>;
}

export function Compare({ lab, sql = false }) {
  const dataset = datasets[lab.dataset];
  const playback = usePlayback(Math.max(lab.schedule.length, lab.clean.length));
  const runs = [lab.schedule, lab.clean];
  return <div className="stack" id="comparison">
    <Controls playback={playback} length={Math.max(...runs.map(run => run.length))} />
    <div className="compare-grid">{runs.map((operations, index) => {
      const state = simulate(dataset, operations).snapshots[Math.min(playback.cursor, operations.length)];
      return <section className="panel" key={index}>
        <h2>{index ? 'Alternative schedule' : 'Anomalous schedule'}</h2>
        <Schedule {...{ operations, dataset, sql }} cursor={playback.cursor} seek={playback.seek} />
        <p className="comparison-result">{state.reads.length ? state.reads.map(read => 'T' + read.actor + ' saw ' + resultText(read)).join(' · ') : 'No reads yet.'}</p>
        <p>{state.events.length ? 'Detected: ' + labs[state.events[0].kind].name : 'No anomaly detected so far.'}</p>
      </section>;
    })}</div>
    <div className="callout"><GitCompareArrows size={19} /><p>{lab.compare} This ordering demonstrates the conditions for this example.</p></div>
  </div>;
}

export function Lab({ id, sql, setSql, mark }) {
  const lab = labs[id];
  const dataset = datasets[lab.dataset];
  const [tab, setTab] = useState('Learn');
  const [prediction, setPrediction] = useState('');
  const [practice, setPractice] = useState(false);
  const operations = practice ? lab.practice : lab.schedule;
  const simulation = useMemo(() => simulate(dataset, operations), [dataset, operations]);
  const playback = usePlayback(operations.length);
  const practiceEvent = simulate(dataset, lab.practice).snapshots.at(-1).events[0];
  const go = label => {
    setTab(label);
    playback.seek(practice ? 0 : playback.cursor);
    if (practice) setPractice(false);
  };
  return <>
    <Heading eyebrow="Guided laboratory" title={lab.name + ' Lab'}>{lab.definition}</Heading>
    <div className="tabs" aria-label="Learning stages">{['Learn', 'Predict', 'Simulate', 'Explain', 'Compare', 'Practice'].map(label => <button key={label} aria-pressed={tab === label} onClick={() => go(label)}>{label}</button>)}</div>
    {tab === 'Learn' && <div className="callout"><FlaskConical size={21} /><div><strong>What to watch for</strong><p>{lab.why}</p><p>{dataset.dirty ? 'This experiment lets T2 see T1’s pending write.' : 'This experiment lets a new read see changes that have committed since the previous read.'} Real databases determine visibility through their isolation and concurrency rules.</p><button onClick={() => go('Predict')}>Make a prediction</button></div></div>}
    {tab === 'Predict' && <section className="panel stage"><h2>{lab.predict}</h2><div className="actions">{lab.options.map(option => <button aria-pressed={prediction === option} key={option} onClick={() => setPrediction(option)}>{option}</button>)}</div>
      {prediction && <p role="status">{prediction === lab.answer ? 'Your prediction matches the simulator. Advance to the read to inspect its source.' : 'Check the visibility at the read. Look at which changes have committed and which rows qualify.'}</p>}
      <button onClick={() => { setTab('Simulate'); playback.seek(lab.critical - 1); }}>Go to the step before the read</button></section>}
    {tab === 'Explain' && <section className="panel stage"><h2>What proves the anomaly?</h2><p>{lab.why}</p><button onClick={() => playback.seek(lab.critical)}>Inspect step {lab.critical}</button></section>}
    {tab === 'Compare' ? <Compare lab={lab} sql={sql} /> : tab === 'Practice' ?
      <section className="panel"><h2>Find the exact operation</h2><p>Select the operation that first exposes the anomaly in this new schedule.</p>
        <FindStep operations={lab.practice} dataset={dataset} expected={practiceEvent.step} evidence={[practiceEvent.last?.step, ...practiceEvent.evidence.flatMap(item => [item.step, item.commit])]} onCorrect={() => mark('labs', id)} onReplay={step => { setPractice(true); setTab('Simulate'); playback.seek(step); }} />
      </section> : <Workspace {...{ dataset, operations, simulation, playback, sql, setSql }} />}
  </>;
}

export function Comparison({ sql }) {
  const [id, setId] = useState('dirty');
  return <><Heading eyebrow="Comparative analysis" title="Comparison Lab">Advance two schedules together and see which ordering changes the outcome.</Heading>
    <div className="module-grid">{Object.entries(labs).map(([key, lab]) => <button className={'panel comparison-card ' + lab.tone} aria-pressed={key === id} key={key} onClick={() => setId(key)}>
      <strong>{lab.name}</strong><span>{lab.definition}</span><code>{key === 'dirty' ? 'Pending → Read' : key === 'phantom' ? '{#1, #2} → {#1, #2, #4}' : '#101: 100 → 150'}</code>
      <small>{key === 'dirty' ? 'Uncommitted data · No repeat required' : key === 'phantom' ? 'Repeated predicate · Row identities change' : 'Repeated point read · Same row identity'}</small>
    </button>)}</div><Compare key={id} lab={labs[id]} sql={sql} /></>;
}

const kinds = ['BEGIN', 'READ', 'SELECT', 'UPDATE', 'INSERT', 'DELETE', 'COMMIT', 'ROLLBACK'];

export function Builder({ sql, setSql }) {
  const [key, setKey] = useState('scalar');
  const [draft, setDraft] = useState([]);
  const [run, setRun] = useState(null);
  const [drag, setDrag] = useState(null);
  const [goal, setGoal] = useState('dirty');
  const dataset = datasets[key];
  const playback = usePlayback((run?.simulation.snapshots.length ?? 1) - 1);
  function edit(operations) { setDraft(operations); setRun(null); playback.seek(0); }
  function move(from, to) {
    if (from === null || from === to || to < 0 || to >= draft.length) return;
    const next = [...draft];
    next.splice(to, 0, next.splice(from, 1)[0]);
    edit(next);
  }
  const replace = (index, patch) => edit(draft.map((item, pos) => pos === index ? { ...item, ...patch } : item));
  const number = e => e.target.value === '' ? '' : +e.target.value;
  const start = event => {
    event.preventDefault();
    const simulation = simulate(dataset, draft);
    setRun({ simulation, operations: draft });
    playback.seek(0);
  };
  const final = run?.simulation.snapshots.at(-1);
  const solved = run && !run.simulation.error && playback.cursor === draft.length && (goal === 'none' ? !final.events.length : final.events.some(item => item.kind === goal));
  return <><Heading eyebrow="Open experimentation" title="Schedule Builder">Build your own interleaving. Run it when the operations are ready, then inspect each state.</Heading>
    <section className="panel stage"><div className="actions">
      <label>Dataset <select value={key} onChange={e => { setKey(e.target.value); setRun(null); playback.seek(0); }}>{Object.entries(datasets).map(([id, data]) => <option key={id} value={id}>{data.name}</option>)}</select></label>
      <button onClick={() => edit([])}>Blank schedule</button>
      {Object.entries(labs).map(([id, lab]) => <button key={id} onClick={() => { setKey(lab.dataset); edit(lab.schedule); }}>{lab.name} template</button>)}
      <label>Challenge <select value={goal} onChange={e => setGoal(e.target.value)}>{Object.entries(labs).map(([id, lab]) => <option key={id} value={id}>Create a {lab.name}</option>)}<option value="none">Avoid all three anomalies</option></select></label>
    </div><p className="muted">To fix a schedule, load a template, select the challenge to avoid all three, and move the decisive operation.</p>
    <p className="muted">Initial rows: {dataset.rows.map(row => '#' + row.id + ' ' + row.name + ' = ' + row.value).join(' · ')}. {dataset.dirty ? 'Other transactions’ pending changes are visible on this dataset.' : 'Reads use committed rows and the reader’s own pending changes.'}</p>
    <form onSubmit={start}>
      {draft.map((item, index) => <div className="builder-row" key={index} draggable onDragStart={e => { setDrag(index); e.dataTransfer.setData('text/plain', String(index)); }} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); move(drag, index); setDrag(null); }} onDragEnd={() => setDrag(null)}>
        <span>{index + 1}</span>
        <select aria-label={'Transaction for step ' + (index + 1)} value={item.actor} onChange={e => replace(index, { actor: +e.target.value })}><option value="1">T1</option><option value="2">T2</option></select>
        <select aria-label={'Operation for step ' + (index + 1)} value={item.type} onChange={e => replace(index, { type: e.target.value })}>{kinds.map(kind => <option key={kind}>{kind}</option>)}</select>
        {['READ', 'UPDATE', 'INSERT', 'DELETE'].includes(item.type) && <label>ID <input type="number" min="1" required value={(item.type === 'READ' ? item.query?.id : item.id) ?? ''} onChange={e => replace(index, item.type === 'READ' ? { query: { id: number(e) } } : { id: number(e) })} /></label>}
        {['UPDATE', 'INSERT'].includes(item.type) && <label>{dataset.field} <input type="number" step="any" required value={item.value ?? ''} onChange={e => replace(index, { value: number(e) })} /></label>}
        {item.type === 'INSERT' && <label>Name <input required value={item.name ?? ''} onChange={e => replace(index, { name: e.target.value })} /></label>}
        {item.type === 'SELECT' && <><label>{dataset.field} <select aria-label="Predicate operator" value={item.query?.operator ?? ''} required onChange={e => replace(index, { query: { ...item.query, id: undefined, operator: e.target.value } })}><option value="">Choose</option>{['>', '>=', '<'].map(operator => <option key={operator}>{operator}</option>)}</select></label><label>Threshold <input type="number" step="any" required value={item.query?.value ?? ''} onChange={e => replace(index, { query: { ...item.query, id: undefined, value: number(e) } })} /></label></>}
        <div className="reorder"><button type="button" aria-label={'Move step ' + (index + 1) + ' up'} disabled={index === 0} onClick={() => move(index, index - 1)}><ArrowUp size={16} /></button><button type="button" aria-label={'Move step ' + (index + 1) + ' down'} disabled={index === draft.length - 1} onClick={() => move(index, index + 1)}><ArrowDown size={16} /></button><button type="button" aria-label={'Remove step ' + (index + 1)} onClick={() => edit(draft.filter((_, i) => i !== index))}><Trash2 size={16} /></button></div>
      </div>)}
      {!draft.length && <p className="empty">Start with a BEGIN operation or load a template.</p>}
      <div className="actions"><button type="button" onClick={() => edit([...draft, op(1, 'BEGIN')])}><Plus size={16} /> Add operation</button><button className="primary" disabled={!draft.length}>Run schedule</button></div>
    </form></section>
    {run?.simulation.error && <p className="feedback" role="alert">Step {run.simulation.error.step}: {run.simulation.error.message} Playback stops before that operation.</p>}
    {solved && <p className="feedback success" role="status">The executed schedule meets your challenge.</p>}
    {run && <Workspace {...run} {...{ dataset, playback, sql, setSql }} />}
  </>;
}
