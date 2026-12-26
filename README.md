# BhuMitra PDF Studio

Bilingual (**English / हिन्दी**) cadastral survey map editor for viewing, measuring, subdividing (*Batwara*), and exporting PDF land survey maps directly in the browser at original scale.

**Live site:** https://bhumitra-pdf-studio.cladbarracuda32.chatgpt.site/

## Published Studio v63

The [published website snapshot](published-studio/) contains the static app, PDF editor modules, assets and tests from version 63. GitHub Pages serves this version. The earlier Vite app remains available with `npm run dev` and `npm run build:vite`.

Run `npm run studio` with Python 3 installed, then open http://localhost:8080/. Serve this snapshot at the origin root because its asset URLs use absolute paths. Use `npm run build` to create the production Pages site in `dist/`.

This public edition omits cadastral images, matching traces, the sheet directory and tests requiring these records. Open your own PDF or use the synthetic A0 example.

## Features

- **Survey Map & Layer Editor**
  - Built-in **two-layer A0 example** (`Red (red)` & `Blue (blue)` layers with numbered plots `1–4` and `101–104`)
  - Open local **PDF, JPG, PNG, or WebP** sheets (up to 40 MB) using client-side `pdfjs-dist`, or start on a **Blank page**
  - Multi-sheet support, layer visibility toggles, line color swatches, thickness slider, text fade, and `Map only` toggle
  - Smooth pan, zoom (`25%–400%`), rotation, fit whole map, **Overview minimap**, and **Magnifier loupe**
- **Interactive Plot Tools**
  - **Pan & Select** (`V`): select plots, drag vertices, nudge corners with Arrow keys (`Shift` for 10 px)
  - **Move sheet**: align overlapping map sheets
  - **Draw** (`D`): trace plots with optional snapping, double-click or `Enter` to close, right-click to undo
  - **Auto-detect** (`A`): click inside vector plot boundaries to add them to **Worked Plots**
  - **Measure** (`R`): multi-point distance measurement with segment totals
  - **Edit PDF**: inspect vector plots across layers, rename labels, and add to Worked Plots
  - **Batwara** (`C`): split a selected plot using a 2-point cut line or exact percentage ratio
- **Mauja Progress & Scale Calibration**
  - Default `1:3960` survey scale with warning banner, presets (`1:3960`, `1:1980`, `1:990`, `1:1000`–`1:5000`), and pixel-to-distance calibration
  - **Mauja Area Progress** card with target area, **Boundary lock**, and **Measure Mauja boundary**
  - Georeference (GPS) control points manager
- **Indian Land Units & Area Calculator**
  - 9 length units (`metre`, `feet`, `inch`, `gaj`, `kadi`, `link`, `zarib / chain`, `lattha`, `kilometre`)
  - 10 area units (`decimal`, `katha`, `dhur`, `bigha`, `acre`, `hectare`, `sq m`, `sq ft`, `sq gaj`, `sq kadi`)
  - Regional **laggi / katha / bigha** presets (Bihar, Jharkhand, West Bengal, Assam, Custom)
  - **No map needed** shape calculator (9 geometric shapes including 4-side + diagonal and amin average) and live unit converter with compound `bigha · katha · dhur`
- **Bilingual UI (`English` / `हिन्दी`)**
  - Instant header language switcher translating navigation, panels, tools, units, and dialogs
- **Client-Side Exports & Backup**
  - **Vector PDF** export via `pdf-lib` with vector layers, traced plots, labels, and a plot area register page
  - **Area card PNG** and **Map view PNG** downloads
  - **Excel-compatible CSV** plot register (UTF-8 BOM)
  - Printable **Calculation / Land measurement report**
  - **JSON Backup / Restore** and `localStorage` **Recent projects**

## Keyboard Shortcuts

| Key | Action |
| --- | --- |
| `V` | Pan / select |
| `D` | Draw corners |
| `A` | Auto-detect plot |
| `R` | Measure distance |
| `C` | Batwara (cut selected plot) |
| `F` / `0` | Fit whole map |
| `L` | Toggle labels |
| `Ctrl+Z` / `Ctrl+Y` | Undo / Redo |
| `Enter` | Finish polygon |
| `Esc` | Back to Pan / cancel drawing |
| `Delete` | Remove last draw corner or selected vertex |
| `Arrow keys` | Nudge selected corner (`Shift`: 10 px) |
| `Space + drag` | Pan in any tool |
| `+` / `-` | Zoom in / out |

## Local Development

```bash
npm install
npm run dev
```

To run the unit tests (`geometry.js` and `units.js`):

```bash
npm test
```

To build the production bundle:

```bash
npm run build
npm run preview
```

**GitHub Pages URL:** https://omprakashds.github.io/BhuMitra-PDF-Studio/

## Project Structure

```text
index.html          # Semantic 3-column workbench and dialogs
src/
  styles.css        # Vanilla CSS design system and responsive layout
  main.js           # App state, undo/redo, canvas engine, tool wiring
  i18n.js           # English / हिन्दी translations
  units.js          # Land units, laggi presets, converters, shape calculators
  geometry.js       # Polygon area, centroid, Batwara clipping, snapping
  sampleData.js     # Preview plot 1747 and two-layer A0 example dataset
  pdfLoader.js      # Client-side PDF (pdfjs-dist) and image loaders
  exports.js        # Vector PDF (pdf-lib), PNG, CSV/Excel, print reports
  storage.js        # LocalStorage recent projects and JSON backup/restore
```
