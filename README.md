# From a Model Race to an AI Industrial System

Unified CSC_51052 data-visualization demo based on local Epoch AI CSV snapshots.
The demo is an English page deck. One chart, or one matched set of charts, is
visible at a time. Move right with Next or the right arrow. Each chapter opens
with a title page that states its question, and the deck ends on a closing page.
A chapter can span more than one page. The sequence connects model training compute, measured
capability, geography, estimated infrastructure, hiring signals and math-paper
disclosure traces.

The files in `data/` are local snapshots from [Epoch AI](https://epoch.ai/), redistributed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Each subfolder keeps the source note that came with the download.

## Run

```bash
npm install
npm run prepare:data
npm run dev
```

Open the local Vite URL, usually `http://127.0.0.1:5173/`.

For a production check:

```bash
npm run build
npm run preview -- --port 4173
```

## What Is Implemented

- Dark editorial scientific visual system with left/right page navigation.
- Compact deterministic preprocessing from `data/` to `public/data/demo-data.json`.
- Mainline charts:
  - Tian's original `Running the Frontier` Canvas animation embedded from `public/tian/`,
  - integrated recorded training-compute race track with playback, speed, year slider, full view and the dot-field view,
  - ECI timeline colored by organization, shaped by access, with open and closed frontiers, a local date window and optional intervals,
  - recorded FLOP versus ECI scatter with parameter-size bins, a local date window and matched ECI gaps,
  - geographic atlas using Shan's country aggregates: Equal Earth map, area bubbles or columns, ECI equal-size dots, dataset and metric controls, timeline playback, rankings and a selected-country panel,
  - lab H100e uncertainty intervals,
  - OpenAI / Anthropic hiring composition with count/share toggle,
  - math AI-disclosure trend and field heatmap with all/panel population toggle.
- Chart rationale notes in `docs/charts/`.

## Current Boundaries

This is the first integrated implementation pass. It prioritizes a coherent
mainline demo while restoring the main interactions from the three teammate
projects. The following items are intentionally deferred to later refinement:

- deeper visual restyling of Tian's original iframe while preserving its exact Canvas behavior,
- Shan's deck.gl WebGL 3D columns,
- Chen's independent local date navigators,
- 7-day moving average smoothing controls for hiring,
- optional chip-ownership quarterly view.

Raw CSV files remain unchanged. Missing values are kept missing.
