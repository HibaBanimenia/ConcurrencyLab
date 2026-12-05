# Concurrency Lab

An interactive visual laboratory for Dirty Read, Non-repeatable Read, and Phantom Read. Use the guided experiments in any order, compare schedules side by side, or build a schedule from structured operations.

## Run locally

Use Node.js 22 LTS or newer and npm. In PowerShell:

```powershell
cd D:\ConcurrencyLab
npm.cmd ci
npm.cmd run dev
```

In other shells use `npm` in place of `npm.cmd`. Open the address printed by Vite.

```powershell
npm.cmd test
npm.cmd run build
npm.cmd run preview
```

The production output is in `dist/`. Vite serves the development and preview site at `/ConcurrencyLab/`. Navigation uses URL fragments, so links such as `/ConcurrencyLab/#phantom` load the same HTML on refresh. The installed app runs in the browser with no external services. The installation step downloads dependencies.

## GitHub Pages

In the GitHub repository, set **Settings → Pages → Build and deployment → Source** to **GitHub Actions**. The deployment workflow tests and builds the app on each push to `main`, then publishes only `dist/`. The expected site is [Concurrency Lab](https://hibabanimenia.github.io/ConcurrencyLab/).

## Project layout

- `src/simulation/engine.js` validates operations, records evidence, and produces deterministic snapshots.
- `src/data/` contains datasets, guided schedules, notation, and exam questions.
- `src/components/Workspace.jsx` contains reusable playback, schedule, transaction panels, and evidence inspection.
- `src/pages/` contains the guided labs, builder, comparison, exam, fundamentals, and study materials.
- `tests/` contains core simulation assertions using Node’s test runner.
- `submission/` holds local assignment materials and is excluded from Git.

React renders the interface, Vite serves and builds it, and Lucide React supplies icons. The diagrams use SVG, themes and layouts use CSS, and localStorage keeps progress and display preferences.

## Simulation rules

The scalar dataset allows readers to observe another transaction’s pending changes. Product and student datasets expose committed records plus the reader’s own pending operations. A transaction must begin before operating and cannot stage a write on a row with another pending writer. The engine rejects that write and stops before applying it. An active transaction may remain open at the end of a schedule prefix.

The engine records point observations by record ID and predicate observations by matching IDs. Its Non-repeatable Read detector focuses on changed values of an existing record, as specified in the assignment. Row removal is demonstrated through predicate membership. Dirty Read detection records returned uncommitted values. A pending deletion that merely makes a row absent does not produce a Dirty Read event. The model does not emulate locking, MVCC, arbitrary SQL, or production conflict handling.

Anomaly-free comparison schedules illustrate the decisive timing in a specific example. For real engines, behavior depends on concurrency control and isolation settings.
