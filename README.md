# BhuMitra PDF Studio

[**Open BhuMitra PDF Studio on GitHub Pages**](https://omprakashds.github.io/BhuMitra-PDF-Studio/) · [Original hosted Studio](https://bhumitra-pdf-studio.cladbarracuda32.chatgpt.site/)

BhuMitra is a browser-based land survey editor with English and हिन्दी controls. Use it to edit layered PDFs, measure plot area (Rakba), divide land with Batwara, compare RS and SS boundaries, and print selected layers to scale.

GitHub Pages runs the **v90 public edition** from [published-studio/dist](published-studio/dist/). The public edition omits the bundled cadastral sheets, survey directory and pre-indexed plot outlines. This build uses local maps only. GPS, georeferencing, satellite imagery and the online map library are excluded. PDF layers and additional image or PDF sheets remain available. It uses a fallback font. You can open your own maps or try the included two-layer A0 example.

## Start with a map

1. In **Setup**, open a PDF or choose **Try a two-layer A0 example**. Use **Layers & sheets → Manage PDF layers** to check visibility and locks.
2. In **Map scale**, verify the scale before measuring. Use **Known area** for a reference plot, **Calibrate** for a known distance, or **Custom** for a scale ratio. Presets are under **Other**. An assumed scale can give inaccurate areas.
3. Use **Draw** or **Auto-detect** to trace a plot. For existing vector lines and labels, choose **Edit PDF → PDF select**. Select a closed boundary and use **Add to Plots** to put it in the register.
4. **Pan** moves the view. Choose **Select** to edit a worked plot or toggle **PDF select** in the PDF toolbar to pick PDF objects. Tap **Lock** on a selected plot to protect its shared edges. Use **Setup → Boundary lock** to limit editing to a plot or the whole Mauja.
5. Open **Worked Plots** to search and review plots. New entries appear first by default. Use **Khesra ↑** or **Khesra ↓** to sort plot numbers across all pages. Subdivisions follow numeric order, e.g. 12/2 before 12/10. **↑ Latest** clears search and restores newest-first order. Expand **Mauja progress** for the total, remaining land and boundary measurement. Tap the plot name to locate it. Use the pencil to edit its details, the padlock to lock or unlock it, or the bin to delete after confirmation. On the normal map, the pencil enables corner editing and the check mark returns to Pan. **Set Mauja Area** accepts decimal or km² and shows worked area, remaining area and completion.
6. Choose **Vector PDF** to export one or more layers. For a dense area, select a print boundary and a scale such as **1:1000** or **1:4000**. Choose A0 if needed and print at actual size. Check a known distance on the print.

Vector artwork stays sharp when enlarged. Scanned pages retain their source resolution. Check detected outlines and OCR labels against the original sheet before relying on measurements.

## Map workspace

The name beside the magnifying glass shows where Find plot and Auto-detect will look. On a layered PDF, choosing an editing layer also sets the search layer. Tap the name to search a different layer, all layers or another sheet without changing the editing layer.

Tap the magnifying glass to search by plot number. Submit to return to the map, or press Escape to close search. The last number stays in the field.

**Setup** keeps your sections open or closed as you choose while editing. Below **Map files**, **Recent projects** shows the three most recently saved projects. Choose **Show more** for older projects and **Show fewer** to return to three. On phones the PDF toolbar is above the bottom navigation. The coloured dot beside **Layer** shows the active editing ink. Tap the dot to change layer or **Layer** for visibility, locking, opacity and print settings. In a narrow workspace, open **More** for RS → SS, Plot Studio and Excel Mapping. Choose the expand icon to hide the panel navigation and tap it again to restore it.

Use **Plot tools** for Draw, Auto-detect and Select plot. Choose **Edit PDF** for Draw line, PDF select and Text. Use Pan to move around within the current toolset. A paused plot can be continued with **Plot tools → Draw**.

Use **View options** for labels, pointer and overview settings. In **Align to red**, tap a blue edge, review its match, then apply or choose **Done** to exit. Turn off **Auto-align** to pick the red reference manually.

## Editing and survey tools

| Task | Where to find it |
| --- | --- |
| Adjust a boundary | In **Edit PDF**, drag a corner to move it or a midpoint to create two straight segments. **Delete point** reconnects the adjacent vertices. |
| Edit linework | Use **Draw line** or open **More** for **Line tools** (including **Modify** for selected lines), **Offset** and the selection filter. Expand **Advanced · CAD** for Ortho, snapping and exact length. |
| Compare surveys | Use **RS → SS** to compare older Red boundaries with current Blue plots. Open **Align to red** to reveal **Auto-align**. |
| Retain or merge plots | In **Plot Studio**, review the selected outlines and proposed numbering before confirming. |
| Divide a plot | Select a plot and open **Batwara** from the map tools. Review the proposed pieces before applying. |
| Undo or redo | The top controls follow the active mode. **Map** affects plot edits, **PDF** affects layer edits and **Line** affects points in the current drawing. |

**Blue-to-red snapping** is on by default. In **PDF select**, select a blue boundary and drag a corner or an edge near a red line. Release to apply the preview. Hold **Alt** to move freely, or uncheck **Align to red → Auto-align** and choose **Done** to disable snapping. Explicit CAD constraints take priority for corners. Worked Plots shows 50 rows per page. Search and totals still use the full register.

## Measure during PDF edits

Select a closed vector boundary to see its area in decimal. Drag a corner to compare the new area with the starting area. If the scale is missing or unconfirmed, use **Set scale**. Pixel measurements are shown until calibration. Excel-derived areas are marked approximate.

To measure a division, use **Draw line** on the boundary layer. Reach or cross both sides of the plot and press **Finish line**. The editor lists the parts and their combined area when they form a complete partition. Select a part to highlight it and use **Add to Plots** to keep an editable copy. A line ending short of a boundary does not create a closed piece. Batwara previews show the area of each proposed piece. Screen labels are not added to the exported PDF.

## Retain an RS plot and close its neighbours

Choose **Edit PDF → Plot Studio → RS**, enter one plot number and choose **Retain unchanged**. In Excel Mapping, use **Retain RS** on the current row. Choose **Keep RS only** if you want to preserve the Red reference without changing Blue.

When copying an RS outline onto Blue, review the highlighted neighbours and expand **Neighbour areas** to compare their areas. Shared edges follow the exact bends of the RS outline. One shared vector edge can belong to two closed plots. Short, unambiguous loose ends can be joined to the outline. Check any proposed label moves or new SS numbers. Original Excel rows are preserved.

Choose **Confirm and apply** to save the reviewed changes together. **Cancel** leaves the map unchanged. PDF Undo restores the earlier linework and labels. If an outline would create a hole, an ambiguous split, a dangling line or a conflict with a retained SS, review the affected lines before proceeding. This check runs on new operations and does not silently rewrite past projects.

## Plot areas in Excel

Open **Setup → Exports & backup → All plot areas**. Each sheet has three columns — **Plot Number**, **Rakba (Decimal)** and **Remarks**. The **All plots** sheet includes estimates and records needing review. Visible vector layers are checked separately. Blank areas require review, including closed outlines without a readable number. These may include roads or other features. For scanned sheets, coverage depends on detected labels. **Added plots** lists worked geometry separately because it can overlap the base sheet. Do not sum across tabs.

## Excel scale and Excel Mapping

**Excel scale** estimates map scale. In **Setup → Map scale → Excel scale**, choose RS or SS, then match the plot number and Rakba columns. The first worksheet should contain recorded areas in acres. For example, an SS statement could use these columns.

| SS Plot Number | Rakba (Acre) |
| --- | ---: |
| 1 | 0.025 |
| 2 | 0.041 |
| 3 | 0.018 |
| 4 | 0.032 |
| 5 | 0.056 |

Use one row per plot. Excel scale matches only numbers detected on the chosen layer, even when rows are out of order. It stops after finding every detected number, so later duplicates are not checked. If a number is missing, the scan continues to the end. The progress indicator shows the current task and the review lists up to 100 rows per page. Changing the layer or columns restarts matching.

Replace the examples with your own records. At least **five distinct, valid matched plot boundaries** must be selected. Review the matches and estimated scale before applying.

**Excel Mapping** reconciles plot records with map geometry. Open it in **Edit PDF**, use the downloadable template, and review the RS number, SS number, target Rakba and proposed boundary for each row. Check suggested matches carefully when the SS number is missing. Apply approved changes in the workspace before exporting.

## Run the published editor locally

From the repository root, use Node.js 22, npm and Python 3.

```sh
npm run studio
```

Open [localhost:8080](http://localhost:8080/). The command serves the bundled editor directly. Opening the HTML file from disk can break module and worker loading.

## Build, test and deploy

- Edit the current app in [published-studio/dist](published-studio/dist/). The top-level `dist/` is generated and gets replaced on each production build.
- Run `npm run build` to prepare GitHub Pages. [build-pages.mjs](build-pages.mjs) rewrites asset, worker and offline paths for `/BhuMitra-PDF-Studio/`. Update the base path if you rename the repository.
- Pushes to `main` trigger the [Pages workflow](.github/workflows/deploy.yml). It installs dependencies, runs both the original tests and Studio tests, builds the site and deploys the generated files.

Run `npm run test:studio` for the Studio suite or choose individual checks from the repository root.

```sh
cd published-studio
node tests/pdf-edit.mjs
node tests/align.mjs
node tests/excel-scale.mjs
node tests/mobile-history.mjs
node tests/cad.mjs
node tests/layers.mjs
```

### Earlier Vite app

The root `index.html`, `src/` and `tests/` belong to the earlier implementation. After `npm ci`, use `npm run dev` to run it, `npm test` for both test suites and `npm run build:vite` for its build. Both builds write to the same top-level `dist/` directory. Run `npm run build` last to restore the Pages output.
