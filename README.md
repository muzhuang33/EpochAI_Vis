# From a Model Race to an AI Industrial System

CSC_51052 submission. This folder is self-contained: the page source, the prepared demo data, and the Epoch AI CSV snapshots used to rebuild that data are all here. No other directory is required.

The demo is an English page deck. One view is on screen at a time. Use Next, Previous, or the arrow keys. Each chapter opens with a question, then the evidence.

## Run

Requirements: Node.js 22.12 or newer.

```bash
npm install
npm run dev
```

Open the local Vite URL, usually `http://127.0.0.1:5173/`.

`public/data/demo-data.json` is already built, so the page loads without regenerating data. To rebuild that file from the CSV snapshots in `data/`:

```bash
npm run prepare:data
```

That step needs Python 3. It only reads `data/` and writes `public/data/`. For a production build:

```bash
npm run build
npm run preview
```

## What the deck shows

- A 1950–2026 training-compute race, embedded from `public/frontier-race/`.
- ECI by release date, with optional uncertainty intervals.
- Recorded training FLOP against ECI, with matched-model comparisons and input distributions.
- A geographic atlas of models, capability scores, and data centers (`public/geography/`).
- Frontier-lab compute as a P5–median–P95 interval, not a single count.
- Hiring advertisements, then mathematics papers that disclose AI use.

## Data

Files in `data/` are local snapshots from [Epoch AI](https://epoch.ai/), redistributed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Each subfolder keeps the source note that came with the download. Missing values stay missing. Chart notes in `docs/charts/` record the main encoding choices.
