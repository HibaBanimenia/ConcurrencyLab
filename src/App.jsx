import React, { useEffect, useLayoutEffect, useState } from 'react';
import { Activity, BookOpen, Check, CircleHelp, ClipboardList, Database, FlaskConical, GitCompareArrows, Home, Layers3, Menu, Moon, ScanLine, SlidersHorizontal, Sun, X } from 'lucide-react';
import { labs } from './data/labs.js';
import { Builder, Comparison, Lab } from './pages/Labs.jsx';
import Exam from './pages/Exam.jsx';
import { Fundamentals, HowTo, Preview, References, StudyGuide } from './pages/Study.jsx';

const groups = [
  ['Overview', [['home', 'Home', Home], ['how', 'How to Use', CircleHelp], ['fundamentals', 'Fundamentals', BookOpen]]],
  ['Guided labs', [['dirty', 'Dirty Read Lab', Activity], ['nonrepeatable', 'Non-repeatable Read Lab', Layers3], ['phantom', 'Phantom Read Lab', ScanLine]]],
  ['Explore', [['comparison', 'Comparison Lab', GitCompareArrows], ['builder', 'Schedule Builder', SlidersHorizontal], ['exam', 'Exam Practice', ClipboardList], ['study', 'Study Guide', BookOpen], ['references', 'References', Database]]]
];
const blank = () => ({ labs: {}, practice: {} });

function useStored(key, fallback) {
  const [value, setValue] = useState(() => {
    try { return JSON.parse(localStorage.getItem('concurrency-lab:' + key)) ?? fallback; } catch { return fallback; }
  });
  useEffect(() => { try { localStorage.setItem('concurrency-lab:' + key, JSON.stringify(value)); } catch { /* Storage is optional. */ } }, [key, value]);
  return [value, setValue];
}

function Landing({ progress }) {
  const visuals = {
    dirty: [Activity, 'X = 200', 'Pending write observed by T2'],
    nonrepeatable: [Layers3, '100 → 150', 'Same record, different value'],
    phantom: [ScanLine, '{1, 2} → {1, 2, 4}', 'Same query, new match']
  };
  return <>
    <section className="hero">
      <div className="hero-copy"><div className="hero-label"><FlaskConical size={16} /> INTERACTIVE DATABASE LAB</div>
        <h1>See What Happens<br /> <em>Between Transactions.</em></h1>
        <p>Explore what happens when two transactions share a database. Step through reads, writes, and commits to see exactly where concurrency anomalies appear.</p>
        <div className="actions"><a className="button primary" href="#fundamentals"><BookOpen size={18} /> Start Learning</a><a className="button" href="#labs" onClick={e => { e.preventDefault(); document.getElementById('labs').scrollIntoView(); }}>Explore the Labs</a></div>
        <a className="hero-link" href="#how"><CircleHelp size={16} /> How to Use</a>
      </div>
      <Preview />
    </section>
    <section id="labs" className="modules"><div className="section-head"><div><h2>Guided laboratories</h2><p>Predict the outcome, run the schedule, and trace the evidence.</p></div><span>{Object.keys(progress.labs).length} / 3 completed</span></div>
      <div className="module-grid">{Object.entries(labs).map(([id, lab]) => {
        const [Icon, value, caption] = visuals[id];
        return <article className={'module panel ' + lab.tone} key={id}>
          <div className="module-visual"><Icon size={22} /><div><code>{value}</code><small>{caption}</small></div></div>
          <h3>{lab.name}</h3><p>{lab.definition}</p>
          <div className="module-foot"><span>{progress.labs[id] ? <><Check size={15} /> Completed</> : 'Ready to explore'}</span><a className="button" href={'#' + id}>Open lab</a></div>
        </article>;
      })}</div>
    </section>
    <section className="quick-links"><a className="panel" href="#builder"><SlidersHorizontal size={22} /><div><strong>Schedule Builder</strong><span>Create your own interleavings.</span></div></a><a className="panel" href="#exam"><ClipboardList size={22} /><div><strong>Exam Practice</strong><span>Apply the concepts to unfamiliar schedules.</span></div></a></section>
  </>;
}

const tour = [
  ['navigation', 'Choose a module', 'Use the sidebar to jump between any lab, the comparison, and the builder.'],
  ['database', 'Inspect the shared database', 'This table displays the records that exist after the current step.'],
  ['transactions', 'Follow Transaction 1 and Transaction 2', 'Each panel shows its status, operations, and observations.'],
  ['visibility', 'Check visibility', 'Committed records and pending changes appear in separate sections.'],
  ['schedule', 'Read the schedule in order', 'Each row is one step. Use the columns to identify the transaction.'],
  ['schedule', 'Recognize reads and writes', 'R(X) reads X. W(X = 200) stages 200. The Notation button switches to SQL.'],
  ['playback', 'Control playback', 'Step forward, rewind, run automatically, or change the speed.'],
  ['explanation', 'Read the explanation', 'This panel explains how the current operation affects the transaction or shared database.'],
  ['inspector', 'Check the anomaly evidence', 'When the detection read runs, use the step links to trace its source.'],
  ['explore-nav', 'Compare and experiment', 'Comparison Lab runs two schedules together. Schedule Builder lets you change operations and make new schedules.']
];

function Tour({ step, setStep, close }) {
  const [target, title, detail] = tour[step];
  useLayoutEffect(() => {
    const element = document.getElementById(target);
    element?.setAttribute('data-tour-highlight', '');
    element?.scrollIntoView({ block: 'center' });
    return () => element?.removeAttribute('data-tour-highlight');
  }, [target]);
  return <section className="tour panel" role="dialog" aria-labelledby="tour-title" onKeyDown={e => { if (e.key === 'Escape') close(); }}>
    <div className="panel-heading"><span className="eyebrow">Interface tour · {step + 1} / {tour.length}</span><button autoFocus aria-label="Close tour" onClick={close}><X size={16} /></button></div>
    <h2 id="tour-title">{title}</h2><p>{detail}</p>
    <div className="actions"><button onClick={close}>Skip tour</button><button disabled={!step} onClick={() => setStep(step - 1)}>Back</button><button className="primary" onClick={() => step === tour.length - 1 ? close() : setStep(step + 1)}>{step === tour.length - 1 ? 'Finish' : 'Next'}</button></div>
  </section>;
}

const getPage = () => {
  const hash = window.location.hash.slice(1);
  return groups.some(([, links]) => links.some(([id]) => id === hash)) ? hash : 'home';
};

export default function App() {
  const [page, setPage] = useState(getPage);
  const [theme, setTheme] = useStored('theme', 'light');
  const [sql, setSql] = useStored('sql', false);
  const [progress, setProgress] = useStored('progress', blank());
  const [seen, setSeen] = useStored('tour', false);
  const [tourStep, setTourStep] = useState(null);
  const [navOpen, setNavOpen] = useState(false);
  useEffect(() => {
    const route = () => { setPage(getPage()); setNavOpen(false); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', route);
    return () => window.removeEventListener('hashchange', route);
  }, []);
  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  useEffect(() => {
    if (tourStep === null) return;
    setNavOpen([0, 9].includes(tourStep));
  }, [tourStep, page]);
  const startTour = () => { window.location.hash = 'dirty'; setTourStep(0); setSeen(true); };
  const endTour = () => { setTourStep(null); setNavOpen(false); };
  const mark = (group, id) => setProgress(old => ({ ...old, [group]: { ...old[group], [id]: true } }));
  const pageName = groups.flatMap(([, links]) => links).find(([id]) => id === page)[1];
  const shared = { sql, setSql, mark, progress };
  return <div className="app">
    <a className="skip-link" href="#main" onClick={e => { e.preventDefault(); document.getElementById('main').focus(); }}>Skip to content</a>
    <aside className={'sidebar ' + (navOpen ? 'open' : '')} id="navigation">
      <a className="brand" href="#home"><span><Database size={23} /></span><div>Concurrency Lab<small>DATABASE SYSTEMS</small></div></a>
      <nav aria-label="Main navigation">{groups.map(([group, links]) => <section key={group} id={group === 'Explore' ? 'explore-nav' : undefined}><h2>{group}</h2>{links.map(([id, label, Icon]) => <a aria-current={page === id ? 'page' : undefined} onClick={() => { setNavOpen(false); if (tourStep !== null) endTour(); }} href={'#' + id} key={id}><Icon size={17} /><span>{label}</span>{progress.labs[id] && <Check size={15} />}</a>)}</section>)}</nav>
      <div className="sidebar-progress"><div><strong>Learning progress</strong><span>{Object.keys(progress.labs).length}/3</span></div><progress value={Object.keys(progress.labs).length} max="3" aria-label="Guided labs completed" /><small>Complete each lab’s practice exercise.</small></div>
    </aside>
    <div className="content">
      <div className="topbar"><div><button className="mobile-menu" aria-expanded={navOpen} aria-controls="navigation" aria-label="Toggle navigation" onClick={() => setNavOpen(!navOpen)}><Menu size={20} /></button><span className="crumb">Workspace</span><span className="crumb-slash">/</span><strong>{pageName}</strong></div>
        <div><button title="Restart interface tour" aria-label="Restart interface tour" onClick={startTour}><CircleHelp size={18} /></button><button title="Switch theme" aria-label={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'} onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>{theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}</button></div>
      </div>
      <main id="main" tabIndex="-1">
        {page === 'home' && <Landing progress={progress} />}
        {page === 'how' && <HowTo startTour={startTour} />}
        {page === 'fundamentals' && <Fundamentals />}
        {labs[page] && <Lab key={page} id={page} {...shared} />}
        {page === 'comparison' && <Comparison sql={sql} />}
        {page === 'builder' && <Builder {...shared} />}
        {page === 'exam' && <Exam {...shared} />}
        {page === 'study' && <StudyGuide />}
        {page === 'references' && <References />}
        <footer><span>Concurrency Lab · Advanced Database Systems</span><button onClick={() => { if (window.confirm('Reset completed labs and practice answers?')) setProgress(blank()); }}>Reset progress</button></footer>
      </main>
    </div>
    {!seen && page === 'home' && <section className="tour panel invite" aria-label="Optional first-visit tour"><div className="panel-heading"><h2>New to the lab?</h2><button aria-label="Dismiss tour invitation" onClick={() => setSeen(true)}><X size={16} /></button></div><p>Take a quick tour of a working experiment.</p><button className="primary" onClick={startTour}>Start tour</button></section>}
    {tourStep !== null && page === 'dirty' && <Tour step={tourStep} setStep={setTourStep} close={endTour} />}
  </div>;
}
