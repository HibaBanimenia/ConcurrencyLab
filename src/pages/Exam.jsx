import React, { useState } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { questions } from '../data/questions.js';
import { notation } from '../data/labs.js';
import { simulate, resultText } from '../simulation/engine.js';
import Workspace, { Schedule, usePlayback } from '../components/Workspace.jsx';
import { FindStep, Heading } from './Labs.jsx';

function Question({ question, index, exam, mark, sql, setSql }) {
  const [topic, difficulty, dataset, original, prompt, options, answer, explanation] = question;
  const [ordered, setOrdered] = useState(original);
  const [submitted, setSubmitted] = useState(null);
  const [choice, setChoice] = useState(null);
  const [replay, setReplay] = useState(false);
  const reorder = options === 'reorder';
  const simulation = simulate(dataset, ordered);
  const playback = usePlayback(simulation.snapshots.length - 1);
  const final = simulation.snapshots.at(-1);
  function move(index, delta) {
    const next = [...ordered];
    [next[index], next[index + delta]] = [next[index + delta], next[index]];
    setOrdered(next); setSubmitted(null); setReplay(false);
  }
  function submit() {
    const reads = final.reads.map(read => resultText(read));
    const correct = reorder ? !simulation.error && !final.events.length &&
      reads.join(',') === (answer === 'clean' ? '90' : '35,35') : choice === answer;
    setSubmitted(correct);
    if (correct) mark('practice', index);
  }
  return <>
    <section className="panel stage">
      <div className="eyebrow">{difficulty}{(!exam || submitted !== null) && ' · ' + topic}</div>
      <h2>{prompt}</h2>
      <p className="muted">Starting values: {dataset.rows.map(row => '#' + row.id + ' ' + row.name + ' = ' + row.value).join(' · ')}. {dataset.dirty ? 'Pending writes are visible on this dataset.' : 'Other transactions’ pending changes are hidden.'}</p>
      {reorder ? <ol className="order-list">{ordered.map((item, i) => <li key={i}><code>T{item.actor} · {notation(item, dataset, sql)}</code><div><button aria-label={'Move step ' + (i + 1) + ' up'} disabled={!i} onClick={() => move(i, -1)}><ArrowUp size={15} /></button><button aria-label={'Move step ' + (i + 1) + ' down'} disabled={i === ordered.length - 1} onClick={() => move(i, 1)}><ArrowDown size={15} /></button></div></li>)}</ol> :
        options ? <Schedule operations={original} dataset={dataset} sql={sql} exercise /> :
        <FindStep operations={original} dataset={dataset} expected={answer} evidence={final.events.flatMap(event => [event.last?.step, ...event.evidence.flatMap(item => [item.step, item.commit])])} exam={exam} onCorrect={() => { setSubmitted(true); mark('practice', index); }} onReplay={step => { setReplay(true); playback.seek(step); }} />}
      {Array.isArray(options) && <div className="actions">{options.map((option, i) => <button aria-pressed={choice === i} key={option} onClick={() => { setChoice(i); setSubmitted(null); setReplay(false); }}>{option}</button>)}</div>}
      {options && <div className="actions"><button className="primary" disabled={!reorder && choice === null} onClick={submit}>Check answer</button></div>}
      {submitted !== null && <div role="status" className={'feedback ' + (submitted ? 'success' : '')}>
        <strong>{submitted ? 'Your answer fits the evidence. ' : 'Review the ordering and try again. '}</strong>{simulation.error ? 'Step ' + simulation.error.step + ': ' + simulation.error.message + ' ' : ''}{explanation}
        <div className="actions"><button onClick={() => { setReplay(!replay); playback.seek(0); }}>{replay ? 'Hide replay' : 'Replay schedule'}</button></div>
      </div>}
    </section>
    {replay && <Workspace {...{ dataset, simulation, playback, sql, setSql }} operations={ordered} />}
  </>;
}

export default function Exam({ progress, mark, sql, setSql }) {
  const [index, setIndex] = useState(0);
  const [exam, setExam] = useState(false);
  return <><Heading eyebrow="Knowledge check" title="Exam Practice">Analyze unfamiliar schedules, predict observations, and repair interleavings.</Heading>
    <div className="panel practice-nav"><label>Question <select aria-label="Question" value={index} onChange={e => setIndex(+e.target.value)}>{questions.map((question, i) => <option value={i} key={i}>{i + 1}. {exam ? question[1] : question[0]}{progress.practice[i] ? ' ✓' : ''}</option>)}</select></label>
      <span>{Object.keys(progress.practice).length} / {questions.length} solved</span><label><input type="checkbox" checked={exam} onChange={e => setExam(e.target.checked)} /> Exam mode</label>
      <button disabled={!index} onClick={() => setIndex(index - 1)}>Previous question</button><button disabled={index === questions.length - 1} onClick={() => setIndex(index + 1)}>Next question</button></div>
    <Question key={index + ':' + exam} {...{ index, exam, mark, sql, setSql }} question={questions[index]} />
  </>;
}
