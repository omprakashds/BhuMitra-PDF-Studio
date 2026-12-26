# BhuMitra PDF Studio

**A browser-based bilingual cadastral survey workspace for PDF and image maps.**

[![Open the live editor](https://img.shields.io/badge/Open-Live_Editor-007a63)](https://omprakashds.github.io/BhuMitra-PDF-Studio/)
[![English | हिन्दी](https://img.shields.io/badge/Language-English%20%7C%20हिन्दी-blue)](https://omprakashds.github.io/BhuMitra-PDF-Studio/)

[**Launch BhuMitra PDF Studio**](https://omprakashds.github.io/BhuMitra-PDF-Studio/)

BhuMitra helps survey and land-record users open local map sheets, trace or edit plot boundaries, measure areas, reconcile RS and SS records, divide plots, and export scale-aware results. It runs directly in the browser and supports English and हिन्दी.

## What you can do

- Open PDF, JPG, and PNG maps; edit PDF layers and custom text
- Calibrate scale by preset, custom ratio, known area, known distance, or Excel-derived measurements
- Draw, trace, select, move, reshape, offset, snap, and merge plot boundaries
- Measure plot area and perimeter with Decimal, Acre, Bigha, Katha, Dhur, and other supported units
- Divide a plot with Batwara or draw-and-split workflows
- Compare and reconcile Red (RS) and Blue (SS) survey layers
- Import Excel/CSV plot records and map them to sheet geometry
- Detect text with OCR, verify labels, and search plots across loaded layers
- Export vector PDFs, PNG maps and area cards, Excel registers, Word reports, and JSON backups
- Work offline after loading the published app; project files and backups stay local

> Measurements and automated matches are assists, not a substitute for field verification or an official land record.

## Quick start

1. Open the [live editor](https://omprakashds.github.io/BhuMitra-PDF-Studio/) or run it locally.
2. Choose **Try a two-layer A0 example** or open your own PDF/image map.
3. Confirm the map scale with a preset, calibration, known area, or Excel scale.
4. Use **Draw**, **Auto-detect**, or **Edit PDF → PDF select** to add plot boundaries.
5. Review the worked plots, apply survey tools, and export the required PDF or spreadsheet.

The app can open PDF layers and additional local image/PDF sheets. Map measurements depend on the selected scale, and vector artwork remains editable in supported exports.

## Main workflows

| Workflow | How it works |
| --- | --- |
| Measure a plot | Select a closed boundary and review its area, perimeter, and unit conversion. |
| Calibrate scale | Use a known distance or area, or match Excel recorded areas to detected plot boundaries. |
| Divide land | Use Batwara or split by a finished boundary line, then review each piece before applying it. |
| Reconcile RS to SS | Compare older red boundaries with blue/current plots, review proposed matches, and apply approved changes. |
| Retain plot neighbours | Keep a retained RS outline and inspect affected neighbours, shared edges, and label changes before confirmation. |
| Export | Choose a print size and scale, then generate a vector PDF or export a spreadsheet, report, PNG, or backup. |

Undo and redo follow the active editing mode: plot changes, PDF/layer changes, and line-point changes are kept separately.

## Privacy and public edition

GitHub Pages serves the public Studio build from [`published-studio/dist`](published-studio/dist/). It uses local map files and local browser storage and does not require an account.

The public edition does not include the bundled cadastral sheets, private survey directory, pre-indexed plot outlines, live GPS, georeferencing, satellite imagery, or the online map library.

## Run locally

Requirements:

- Node.js 22
- npm
- Python 3

```bash
npm ci
npm run studio
```

Open <http://localhost:8080/>.

Serving through HTTP is recommended: opening `index.html` directly may prevent module and worker loading.

## Development

The production Pages build uses the bundled Studio under [`published-studio/dist`](published-studio/dist/).

```bash
npm run build       # Build GitHub Pages output into dist/
npm run test:studio # Run the browser/editor regression suite
npm test            # Run root unit tests and the Studio suite
```

To edit the earlier Vite implementation:

```bash
npm run dev
npm run build:vite
```

Both builds write to `dist/`; run `npm run build` last when preparing the GitHub Pages output.

The [`build-pages.mjs`](build-pages.mjs) script rewrites assets and module paths for `/BhuMitra-PDF-Studio/`. Pushes to `main` run [the Pages workflow](.github/workflows/deploy.yml), test the code, build the site, and deploy it.
