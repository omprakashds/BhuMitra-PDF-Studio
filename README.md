**BhuMitra PDF Studio**

Professional cadastral map editing and land measurement workspace

"Launch Web Application" (https://omprakashds.github.io/BhuMitra-PDF-Studio/) · "GitHub Repository" (https://github.com/omprakashds/BhuMitra-PDF-Studio)

BhuMitra PDF Studio is a browser-based application designed for cadastral survey map editing, plot measurement, boundary modification and survey-data reconciliation.

It provides a PDF-centric workspace for working with old and new survey maps, measuring land area (Rakba), editing plot boundaries, performing Batwara and producing print-ready map outputs.

The application supports English and Hindi and is designed for mobile, tablet and desktop workflows.

---

Key Features

Module| Capabilities
PDF Workspace| Open survey PDFs and images, manage sheets and layers
Map Editing| Draw, select, edit and modify plot boundaries
Plot Measurement| Calculate area, perimeter and distances
Map Calibration| Known-area, known-distance and custom-scale workflows
RS–SS Workflow| Compare survey layers, align boundaries and inspect differences
Plot Studio| Manage worked plots and review geometry
Batwara| Divide selected plots and review proposed areas
Excel Mapping| Work with survey registers and plot relationships
Mauja Management| Track worked area, remaining area and progress
Export Studio| Generate vector PDFs, map images and tabular reports
Language| English and Hindi interface

Getting Started

1. Open the "web application" (https://omprakashds.github.io/BhuMitra-PDF-Studio/).
2. Load a survey PDF or supported image.
3. Inspect the available layers and sheets.
4. Verify or calibrate the map scale.
5. Select, trace or edit plot boundaries.
6. Measure Rakba and review the results.
7. Use the appropriate survey workflow, including Batwara or RS–SS comparison.
8. Export the required map or report.

Important: Always verify map calibration and boundaries against the original survey document. Raster-derived measurements are estimates.

### Download a survey PDF

Go to **Worked Plots → Exports & backup → Vector PDF** and select a **Map type**.

| Map type | Included in the PDF |
| --- | --- |
| Khanapuri Map (default) | Worked SS boundaries and numbers in black, including applied Excel changes |
| RS Map | Original RS in red |
| SS Map (Kistwar) | Original SS in blue |
| Kistwar vs Khanapuri | Original SS in blue and worked SS in black, with optional dashed Kistwar boundaries |
| RS vs Khanapuri | Original RS in red and worked SS in black |
| Current Map View | Selected visible layers and sheets, including copied layers |

Use **Map sources** if a survey map cannot be identified automatically. A copied sheet uses its own PDF and placement. To include edits made on the base map, choose the base SS as the worked source.

Use **Preview PDF** to check the outline and paper size. Print at actual size (100%) to keep the chosen export scale. To switch comparison layers individually, open the downloaded file in a viewer with a PDF Layers panel.

Designed for Survey Work

BhuMitra focuses on practical cadastral workflows:

- Working with existing survey map PDFs.
- Maintaining separate reference and working layers.
- Editing plot geometry without casually changing source records.
- Reviewing plot areas and relationships.
- Preparing maps for printing at the intended scale.

Technology

The repository currently contains:

- JavaScript (ES modules)
- HTML5 and CSS
- PDF.js ("pdfjs-dist")
- pdf-lib
- XLSX dependency ("xlsx")
- Vite for the earlier editor
- Rollup for production bundle processing
- Browser Canvas APIs in the earlier editor
- GitHub Actions for deployment

See "Developer Guide" (docs/DEVELOPER_GUIDE.md) for the distinction between the current published bundle and the earlier Vite implementation.

Run Locally

Requirements:

- Node.js 22
- npm
- Python 3

Clone the repository:

git clone https://github.com/omprakashds/BhuMitra-PDF-Studio.git
cd BhuMitra-PDF-Studio
npm ci

Run the published editor locally:

npm run studio

Open:

http://localhost:8080/

Testing and Production Build

Run the complete test suite:

npm test

Build the GitHub Pages deployment:

npm run build

The generated deployment output is written to:

dist/

See the Developer Guide for deployment details and the distinction between the production and legacy editor workflows.

Documentation

- "User Guide" (docs/USER_GUIDE.md)
- "Developer Guide" (docs/DEVELOPER_GUIDE.md)

Important Notice

BhuMitra PDF Studio is an independent software project. It is not a government application and is not affiliated with or authorised by any government department.

It does not certify land ownership, survey boundaries or official land records. Measurements and edited outputs must be checked against authoritative source documents and applicable survey procedures.

Project

Repository: "omprakashds/BhuMitra-PDF-Studio" (https://github.com/omprakashds/BhuMitra-PDF-Studio)

Live application: "GitHub Pages" (https://omprakashds.github.io/BhuMitra-PDF-Studio/)

Project status: Actively evolving.

---

Documentation should describe verified, deployed functionality. Proposed features must not be represented as completed features.