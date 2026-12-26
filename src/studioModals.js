// Wires all live BhuMitra studio modals: Manage PDF layers, Edit PDF CAD bar, Offset, +Text (Hindi terms),
// Modify geometry, RS→SS reconciliation, Plot Studio, Excel Mapping, Excel scale, Boundary lock,
// Vector PDF print studio, Records/Backup, and Land Measurement Report.

import {
  AREA_UNITS,
  areaToSqFt,
  sqFtToArea,
  formatArea,
  formatAreaNumber,
} from './units.js';
import {
  polygonAreaPx,
  mergePolygonsHull,
  normalizeDigits,
  feetPerPixelFromScale,
} from './geometry.js';
import {
  reconcileLayers,
  offsetPolygonRadial,
  transformPolygon,
  detectMaujaOutlines,
  checkBoundariesReport,
  alignBlueToRedApprox,
  computeEndpointPairTransform,
  applyTransformToPolygons,
  planExcelRakbaAdjustments,
  matchBlankSsRowsByRakba,
} from './reconcile.js';
import {
  parseSpreadsheetFile,
  autoMapColumns,
  downloadExcelTemplate,
  exportReconciliationXlsx,
  estimateScaleFromExcel,
  loadExcelRecords,
  saveExcelRecords,
} from './excelUtils.js';
import {
  exportVectorPdf,
  exportXlsxRegister,
  openPrintableReport,
  exportWordReport,
} from './exports.js';
import { downloadJsonBackup } from './storage.js';

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function initStudioModals(ctx) {
  const {
    $,
    state,
    showToast,
    setStatus,
    pushUndo,
    persistProject,
    renderAll,
    drawCanvas,
    addPlot,
    focusOnPolygon,
    fitWholeMap,
    setTool,
  } = ctx;

  let editPdfMode = 'select';
  let lastReconcileItems = [];
  let maujaCandidates = [];
  let maujaCandIdx = 0;
  let exScaleParsed = null;
  let exScaleComputed = null;
  let emParsed = null;

  const getAllLayers = () => state.sheets.flatMap((s) => s.layers || []);

  const detectSourceRole = (layer) => {
    const n = `${layer?.id || ''} ${layer?.name || ''}`.toLowerCase();
    const c = (layer?.originalColor || layer?.color || '').toLowerCase();
    if (/cs_merge|\brs\b|red/.test(n) || /^#(d|e|f)[0-9a-f]0/.test(c) || c === '#ff0000' || c === '#dc2626') return 'rs';
    if (/assdd|\bss\b|blue/.test(n) || c === '#0070ff' || c === '#1d4ed8' || c === '#2563eb') return 'ss';
    return 'source';
  };

  // ---------- 1. Manage PDF layers modal ----------
  function renderPdfLayersModal() {
    const wrap = $('pdfLayersCards');
    wrap.innerHTML = '';
    const layers = getAllLayers();
    if (!layers.length) {
      wrap.innerHTML = '<p class="muted">No embedded PDF vector layers on this sheet.</p>';
      return;
    }
    layers.forEach((l, idx) => {
      const role = detectSourceRole(l);
      const roleBadge =
        role === 'rs'
          ? '<span class="cat-pill" style="background:#fee2e2;color:#991b1b;">🔒 RS · Immutable</span>'
          : role === 'ss'
            ? '<span class="cat-pill" style="background:#dbeafe;color:#1e40af;">🔒 SS · Immutable</span>'
            : '<span class="cat-pill">🔒 Source · Immutable</span>';
      l.locked = true;
      l.sourceRole = role;
      const card = document.createElement('div');
      card.className = 'layer-style-card';
      card.innerHTML = `
        <div class="layer-style-head">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <span class="layer-dot" style="background:${l.color}"></span>
            <strong>${escapeHtml(l.name)}</strong>
            <span class="muted">(${(l.plots || []).length} plots)</span>
            ${roleBadge}
          </div>
          <div class="btn-row">
            <button type="button" class="btn-accent btn-xs pl-copy-green-btn" data-idx="${idx}">Copy → Green</button>
            <button type="button" class="btn-soft btn-xs pl-reset-btn" data-idx="${idx}">Reset style</button>
          </div>
        </div>
        <div class="layer-style-controls">
          <label class="check-label"><input type="checkbox" class="pl-show" data-idx="${idx}" ${l.visible !== false ? 'checked' : ''} /> Show</label>
          <label class="check-label" title="Source RS/SS geometry is always immutable; edits go to Green working layer"><input type="checkbox" class="pl-lock" data-idx="${idx}" checked disabled /> Immutable lock</label>
          <label class="check-label"><input type="checkbox" class="pl-print" data-idx="${idx}" ${l.print !== false ? 'checked' : ''} /> Print</label>
          <label class="inline-field">Opacity <input type="range" class="pl-opacity" data-idx="${idx}" min="0" max="100" value="${Math.round((l.opacity ?? 1) * 100)}" style="width:64px" /></label>
          <label class="inline-field">Line mm <input type="number" class="text-input pl-mm" data-idx="${idx}" step="0.1" min="0.1" max="5" placeholder="PDF" value="${l.lineMm || ''}" style="width:58px;padding:2px 4px" /></label>
          <label class="inline-field">Ink <input type="color" class="color-dot pl-ink" data-idx="${idx}" value="${l.color || '#000000'}" /></label>
        </div>`;
      wrap.appendChild(card);
    });
    wrap.querySelectorAll('.pl-reset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const l = layers[Number(btn.dataset.idx)];
        l.opacity = 1;
        l.lineMm = null;
        l.color = l.originalColor || l.color;
        l.visible = true;
        l.print = true;
        l.locked = true; // Source layers stay immutable
        renderPdfLayersModal();
      });
    });
    wrap.querySelectorAll('.pl-copy-green-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const l = layers[Number(btn.dataset.idx)];
        $('pdfLayersDialog').close();
        populateLayerSelect($('psLayerSelect'), Number(btn.dataset.idx));
        $('psLayerSelect').value = l.id;
        $('psPreviewBox').hidden = false;
        $('psPreviewBox').textContent = `Source locked (${l.name}). Enter plot numbers to copy onto Green working layer.`;
        renderPsRetained();
        $('plotStudioDialog').showModal();
      });
    });
  }

  $('managePdfLayersBtn').addEventListener('click', () => {
    renderPdfLayersModal();
    $('pdfLayersDialog').showModal();
  });
  $('plShowAllBtn').addEventListener('click', () => {
    getAllLayers().forEach((l) => (l.visible = true));
    renderPdfLayersModal();
  });
  $('plIsolateBtn').addEventListener('click', () => {
    const layers = getAllLayers();
    layers.forEach((l, i) => (l.visible = i === 0));
    renderPdfLayersModal();
  });
  $('plPrintVisibleBtn').addEventListener('click', () => {
    getAllLayers().forEach((l) => (l.print = l.visible !== false));
    renderPdfLayersModal();
  });
  $('plApplyBtn').addEventListener('click', () => {
    const layers = getAllLayers();
    document.querySelectorAll('.pl-show').forEach((el) => { layers[Number(el.dataset.idx)].visible = el.checked; });
    layers.forEach((l) => { l.locked = true; });
    document.querySelectorAll('.pl-print').forEach((el) => { layers[Number(el.dataset.idx)].print = el.checked; });
    document.querySelectorAll('.pl-opacity').forEach((el) => { layers[Number(el.dataset.idx)].opacity = Number(el.value) / 100; });
    document.querySelectorAll('.pl-mm').forEach((el) => { layers[Number(el.dataset.idx)].lineMm = parseFloat(el.value) || null; });
    document.querySelectorAll('.pl-ink').forEach((el) => { layers[Number(el.dataset.idx)].color = el.value; });
    $('pdfLayersDialog').close();
    persistProject();
    renderAll();
    showToast('PDF layer styles updated.');
  });

  // ---------- 2. Edit PDF Inline CAD Bar ----------
  function syncEditPdfBar() {
    const sel = $('epbLayerSelect');
    sel.innerHTML = '';
    getAllLayers().forEach((l) => {
      sel.add(new Option(`${l.name} · ${(l.plots || []).length}`, l.id));
    });
    if ($('epbPickSelect')) $('epbPickSelect').value = state.options.pickFilter || 'both';
    if ($('epbAutoAlignCheck')) $('epbAutoAlignCheck').checked = Boolean(state.options.autoAlign);
    $('epbPlotsCountBtn').textContent = `Plots (${state.plots.length})`;
  }

  $('editPdfToolBtn').addEventListener('click', () => {
    const bar = $('editPdfBar');
    bar.hidden = !bar.hidden;
    $('editPdfToolBtn').classList.toggle('active', !bar.hidden);
    if (!bar.hidden) {
      document.querySelectorAll('.tool-btn[data-tool]').forEach((b) => b.classList.remove('active'));
      syncEditPdfBar();
      setStatus('Edit PDF active: pick objects, place + Text annotations, Offset, Modify, RS → SS, or Excel Mapping.');
    } else {
      state.editPdfTextMode = false;
      setTool('pan');
    }
  });
  $('epbCloseBtn').addEventListener('click', () => {
    $('editPdfBar').hidden = true;
    $('editPdfToolBtn').classList.remove('active');
    $('epbTextBar').hidden = true;
    $('epbOffsetBar').hidden = true;
    $('epbCadOptsBar').hidden = true;
    state.editPdfTextMode = false;
    setTool('pan');
  });
  $('epbVectorPdfBtn').addEventListener('click', () => openVectorPdfDialog());
  $('epbPlotsCountBtn').addEventListener('click', () => {
    $('workbench').classList.remove('hide-plots');
    $('togglePlotsBtn').classList.add('active');
    ctx.setMobileView?.('plots');
    ctx.setResultTab?.('plots');
  });
  $('epbCadOptsToggleBtn').addEventListener('click', () => {
    $('epbCadOptsBar').hidden = !$('epbCadOptsBar').hidden;
  });
  if ($('epbPickSelect')) {
    $('epbPickSelect').addEventListener('change', (e) => {
      const mode = e.target.value || 'both';
      state.options.pickFilter = mode;
      persistProject();
      if (mode === 'pan') {
        setTool('pan');
        setStatus('Pick filter: Pan — drag canvas without selecting objects.');
      } else if (mode === 'text') {
        setTool('autodetect');
        setStatus('Pick filter: Text — click any added text annotation or plot label to edit/remove it.');
      } else if (mode === 'lines') {
        setTool('autodetect');
        setStatus('Pick filter: Lines — click inside a vector plot boundary to select it.');
      } else {
        setTool('autodetect');
        setStatus('Pick filter: Lines & text — click boundaries or labels.');
      }
    });
  }
  if ($('epbAutoAlignCheck')) {
    $('epbAutoAlignCheck').addEventListener('change', (e) => {
      state.options.autoAlign = e.target.checked;
      persistProject();
      setStatus(e.target.checked
        ? 'Auto-align ON — dragging Green corners snaps them onto nearby Red RS boundaries (Red stays locked).'
        : 'Auto-align OFF.');
    });
  }
  $('epbFitSheetBtn').addEventListener('click', fitWholeMap);
  $('epbZoomSelBtn').addEventListener('click', () => {
    const sel = state.plots.find((p) => p.id === state.selectedPlotId);
    if (sel) focusOnPolygon(sel.pts);
    else showToast('Select a plot first.');
  });
  $('epbAddToPlotsBtn').addEventListener('click', () => {
    $('editPdfBar').hidden = true;
    $('editPdfToolBtn').classList.remove('active');
    setTool('autodetect');
    showToast('Click inside any vector plot to add it to Worked Plots.');
  });
  $('epbResetObjBtn').addEventListener('click', () => {
    state.highlightedPlotName = null;
    state.selectedVertexIdx = null;
    drawCanvas();
    showToast('Selection reset.');
  });

  document.querySelectorAll('.epb-btn[data-epb-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      editPdfMode = btn.dataset.epbMode;
      document.querySelectorAll('.epb-btn[data-epb-mode]').forEach((b) => b.classList.toggle('active', b === btn));
      $('epbTextBar').hidden = editPdfMode !== 'addText';
      state.editPdfTextMode = editPdfMode === 'addText';
      if (editPdfMode === 'drawLine') setTool('draw');
      else if (editPdfMode === 'addText') {
        setTool('addText');
        setStatus('Click on the map to place text annotation.');
      } else {
        setTool('pan');
      }
    });
  });

  $('epbHindiTermsSelect').addEventListener('change', (e) => {
    if (e.target.value) $('epbTextInput').value = e.target.value;
  });
  $('epbNumDevaBtn').addEventListener('click', () => {
    const map = { 0: '०', 1: '१', 2: '२', 3: '३', 4: '४', 5: '५', 6: '६', 7: '७', 8: '८', 9: '९' };
    $('epbTextInput').value = $('epbTextInput').value.replace(/\d/g, (d) => map[d]);
  });
  $('epbNumAsciiBtn').addEventListener('click', () => {
    $('epbTextInput').value = normalizeDigits($('epbTextInput').value);
    drawCanvas();
  });
  ['epbTextInput', 'epbTextSizeInput', 'epbTextColorInput', 'epbTextBoldCheck'].forEach((id) => {
    const el = $(id);
    if (el) el.addEventListener(id === 'epbTextBoldCheck' ? 'change' : 'input', () => {
      if (state.tool === 'addText') drawCanvas();
    });
  });
  if ($('epbAutoIncCheck')) {
    $('epbAutoIncCheck').addEventListener('change', (e) => {
      setStatus(e.target.checked
        ? 'Text Auto +1 enabled — each click places and increments the label.'
        : 'Click on the map to place text annotation.');
    });
  }
  $('epbTextDoneBtn').addEventListener('click', () => {
    $('epbTextBar').hidden = true;
    state.editPdfTextMode = false;
    setTool('pan');
  });

  // Offset subbar
  $('epbOffsetBtn').addEventListener('click', () => {
    $('epbOffsetBar').hidden = !$('epbOffsetBar').hidden;
  });
  $('epbOffsetDoneBtn').addEventListener('click', () => { $('epbOffsetBar').hidden = true; });
  $('epbOffsetApplyBtn').addEventListener('click', () => {
    const sel = state.plots.find((p) => p.id === state.selectedPlotId);
    if (!sel) { showToast('Select a plot first.'); return; }
    const dir = Number($('epbOffsetDirSelect').value) || -1;
    const distFt = parseFloat($('epbOffsetDistInput').value) || 10;
    const deltaPx = (distFt / feetPerPixelFromScale(state.scaleDenom)) * dir;
    const pts = offsetPolygonRadial(sel.pts, deltaPx);
    addPlot(pts, `${sel.name}-off`, '#0d9488', sel.layer || '');
  });

  // ---------- 3. Modify PDF Geometry Modal ----------
  $('epbModifyBtn').addEventListener('click', () => {
    if (!state.selectedPlotId) { showToast('Select a plot first.'); return; }
    $('modifyDialog').showModal();
  });
  $('modOpSelect').addEventListener('change', (e) => {
    const op = e.target.value;
    $('modMoveFields').hidden = !['move', 'copy', 'shiftEdge'].includes(op);
    $('modAngleWrap').hidden = op !== 'rotate';
    $('modFactorWrap').hidden = op !== 'scale';
  });
  $('modApplyBtn').addEventListener('click', () => {
    const sel = state.plots.find((p) => p.id === state.selectedPlotId);
    if (!sel) return;
    const op = $('modOpSelect').value;
    const ftPerPx = feetPerPixelFromScale(state.scaleDenom);
    const dx = (parseFloat($('modDxInput').value) || 0) / ftPerPx;
    const dy = (parseFloat($('modDyInput').value) || 0) / ftPerPx;
    const angle = parseFloat($('modAngleInput').value) || 0;
    const factor = parseFloat($('modFactorInput').value) || 1;
    const nextPts = transformPolygon(sel.pts, op, { dx, dy, angle, factor, edgeIdx: 0 });
    if (op === 'copy') {
      addPlot(nextPts, `${sel.name}-copy`, sel.color, sel.layer || '');
    } else {
      pushUndo();
      sel.pts = nextPts;
      persistProject();
      renderAll();
    }
    $('modifyDialog').close();
    showToast(`Applied ${op} to Plot ${sel.name}.`);
  });

  // ---------- 4. RS → SS Reconciliation Modal ----------
  function populateLayerSelect(sel, defaultIdx = 0) {
    sel.innerHTML = '';
    const layers = getAllLayers();
    layers.forEach((l) => sel.add(new Option(`${l.name} (${(l.plots || []).length})`, l.id)));
    if (layers[defaultIdx]) sel.value = layers[defaultIdx].id;
  }

  function renderRsSsResults() {
    const filter = normalizeDigits($('rsSsFilterInput').value || '').trim().toLowerCase();
    const cat = $('rsSsCatSelect').value;
    const list = $('rsSsResultsList');
    const sumRow = $('rsSsSummaryRow');

    const counts = {};
    lastReconcileItems.forEach((it) => { counts[it.category] = (counts[it.category] || 0) + 1; });
    sumRow.innerHTML = Object.entries(counts)
      .map(([k, v]) => `<span class="cat-pill ${k === 'Subdivision' ? 'sub' : k === 'Merger' ? 'merge' : k === 'One to one' || k === 'Unchanged' ? 'ok' : ''}">${k}: ${v}</span>`)
      .join('');

    const shown = lastReconcileItems.filter((it) => {
      if (cat !== 'all' && it.category !== cat) return false;
      if (filter && !`${it.rsName} ${it.ssNames.join(' ')}`.toLowerCase().includes(filter)) return false;
      return true;
    });

    list.innerHTML = '';
    if (!shown.length) {
      list.innerHTML = '<p class="muted">No matching RS→SS items. Click Review sheet to analyze layers.</p>';
      return;
    }
    shown.slice(0, 60).forEach((it) => {
      const row = document.createElement('div');
      row.className = 'rs-ss-row';
      row.style.flexDirection = 'column';
      row.style.alignItems = 'stretch';
      const pillClass = it.category === 'Subdivision' ? 'sub' : it.category === 'Merger' ? 'merge' : 'ok';

      const top = document.createElement('div');
      top.style.display = 'flex';
      top.style.alignItems = 'center';
      top.style.justifyContent = 'space-between';
      top.style.gap = '6px';

      const left = document.createElement('div');
      left.style.display = 'flex';
      left.style.alignItems = 'center';
      left.style.gap = '6px';
      const savedRec = (state.reconciliationNotes && state.reconciliationNotes[it.rsName]) || null;
      if (savedRec) {
        if (savedRec.decision) it.decision = savedRec.decision;
        if (savedRec.note != null) it.note = savedRec.note;
        if (typeof savedRec.include === 'boolean') it.include = savedRec.include;
      }
      const saveRec = () => {
        if (!state.reconciliationNotes) state.reconciliationNotes = {};
        state.reconciliationNotes[it.rsName] = {
          decision: it.decision,
          note: it.note || '',
          include: it.include !== false,
        };
        persistProject();
      };

      const inc = document.createElement('input');
      inc.type = 'checkbox';
      inc.checked = it.include !== false;
      inc.addEventListener('change', () => { it.include = inc.checked; saveRec(); });
      const info = document.createElement('div');
      info.innerHTML = `<strong>RS ${escapeHtml(it.rsName)}</strong> <span class="cat-pill ${pillClass}">${it.category}</span><div class="muted">${it.rsDec.toFixed(2)} dec → SS: ${escapeHtml(it.ssNames.join(', ') || 'none')} (${it.ssDec.toFixed(2)} dec)</div>`;
      left.append(inc, info);

      const showBtn = document.createElement('button');
      showBtn.type = 'button'; showBtn.className = 'btn-soft btn-xs'; showBtn.textContent = 'Show';
      showBtn.addEventListener('click', () => {
        state.highlightedPlotName = it.rsName;
        focusOnPolygon(it.rsPts);
        $('rsSsDialog').close();
      });
      top.append(left, showBtn);

      const bottom = document.createElement('div');
      bottom.style.display = 'flex';
      bottom.style.gap = '6px';
      const decSel = document.createElement('select');
      decSel.className = 'select-xs';
      [
        'Unreviewed',
        'Keep SS',
        'Use red boundary',
        'One to one',
        'Subdivision',
        'Merger',
        'Needs verification',
        'Completed',
      ].forEach((opt) => decSel.add(new Option(opt, opt)));
      decSel.value = it.decision && decSel.querySelector(`option[value="${it.decision}"]`) ? it.decision : 'Unreviewed';
      decSel.addEventListener('change', () => { it.decision = decSel.value; saveRec(); });
      const noteInp = document.createElement('input');
      noteInp.type = 'text';
      noteInp.className = 'text-input flex-1';
      noteInp.style.padding = '3px 6px';
      noteInp.style.fontSize = '11.5px';
      noteInp.placeholder = 'Operator remarks…';
      noteInp.value = it.note || '';
      noteInp.addEventListener('input', () => { it.note = noteInp.value; saveRec(); });
      bottom.append(decSel, noteInp);

      row.append(top, bottom);
      list.appendChild(row);
    });
  }

  // ---------- 4b. Match RS to SS Side-by-Side Preview Modal ----------
  let mrsItems = [];
  let mrsIdx = 0;
  let mrsChangedCount = 0;
  let mrsKeptBlueCount = 0;

  function renderPolyPairSvg(rsPts, ssList) {
    const all = rsPts.concat(ssList.flatMap((s) => s.pts || []));
    if (!all.length) return '';
    const minX = Math.min(...all.map((p) => p.x));
    const maxX = Math.max(...all.map((p) => p.x));
    const minY = Math.min(...all.map((p) => p.y));
    const maxY = Math.max(...all.map((p) => p.y));
    const bw = Math.max(10, maxX - minX);
    const bh = Math.max(10, maxY - minY);
    const pad = Math.max(bw, bh) * 0.14;
    const sw = Math.max(bw, bh) * 0.014;
    const vb = `${minX - pad} ${minY - pad} ${bw + pad * 2} ${bh + pad * 2}`;
    const redStr = rsPts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const blues = ssList
      .map((s) => `<polygon points="${s.pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}" fill="rgba(29,78,216,0.06)" stroke="#1d4ed8" stroke-width="${sw * 0.9}" />`)
      .join('');
    return `<svg viewBox="${vb}" xmlns="http://www.w3.org/2000/svg">${blues}<polygon points="${redStr}" fill="none" stroke="#dc2626" stroke-width="${sw * 1.35}" /></svg>`;
  }

  function renderMrsCurrent() {
    const sel = $('mrsMatchSelect');
    sel.innerHTML = '';
    mrsItems.forEach((it, i) => sel.add(new Option(`${i + 1} / ${mrsItems.length} · RS ${it.rsName}`, String(i))));
    if (!mrsItems.length) {
      $('mrsMatchTitle').textContent = '2 · Enter a red RS plot number above';
      $('mrsNowSvgWrap').innerHTML = '';
      $('mrsDraftSvgWrap').innerHTML = '';
      $('mrsNoticeBox').textContent = 'No matched RS plot selected yet.';
      return;
    }
    mrsIdx = Math.max(0, Math.min(mrsItems.length - 1, mrsIdx));
    sel.value = String(mrsIdx);
    const it = mrsItems[mrsIdx];
    $('mrsMatchTitle').textContent = `2 · RS ${it.rsName} → SS ${it.ssNames.join(', ') || 'none'}`;
    const origSS = it.ssMatches || [];
    const draftRes = alignBlueToRedApprox([{ pts: it.rsPts }], origSS, 36);
    $('mrsNowSvgWrap').innerHTML = renderPolyPairSvg(it.rsPts, origSS);
    $('mrsDraftSvgWrap').innerHTML = renderPolyPairSvg(it.rsPts, draftRes.plots);
    $('mrsNoticeBox').textContent =
      draftRes.snappedVertices > 0
        ? `Ready: ${draftRes.snappedVertices}/${draftRes.totalVertices} blue corner(s) aligned to closest red RS boundary.`
        : origSS.length
          ? 'Automatic corner snap beyond tolerance. Try Align to red or Keep blue.'
          : 'No overlapping SS outline found inside this RS plot.';
    $('mrsFooterStats').textContent = `3 · ${mrsChangedCount} changed · ${mrsKeptBlueCount} blue`;
  }

  function runMrsLookup(queryText) {
    const layers = getAllLayers();
    const rsL = layers.find((l) => l.id === $('mrsRsLayerSelect').value) || layers[0];
    const ssL = layers.find((l) => l.id === $('mrsSsLayerSelect').value) || layers[1];
    if (!rsL || !ssL) { showToast('Load a multi-layer PDF first.'); return; }
    const all = reconcileLayers(rsL.plots, ssL.plots, state.scaleDenom, state.units, 300);
    lastReconcileItems = all;
    const wanted = normalizeDigits(queryText || '').split(/[,\s]+/).map((s) => s.trim().toLowerCase()).filter(Boolean);
    mrsItems = wanted.length
      ? all.filter((it) => wanted.includes(normalizeDigits(it.rsName).toLowerCase()))
      : all.filter((it) => it.ssNames.length > 0);
    mrsIdx = 0;
    renderMrsCurrent();
  }

  $('epbRsSsBtn').addEventListener('click', () => {
    populateLayerSelect($('mrsRsLayerSelect'), 0);
    populateLayerSelect($('mrsSsLayerSelect'), Math.min(1, getAllLayers().length - 1));
    populateLayerSelect($('rsLayerSelect'), 0);
    populateLayerSelect($('ssLayerSelect'), Math.min(1, getAllLayers().length - 1));
    runMrsLookup('');
    $('matchRsSsDialog').showModal();
  });
  $('mrsFindBtn').addEventListener('click', () => runMrsLookup($('mrsPlotInput').value));
  $('mrsTryMatchBtn').addEventListener('click', () => { $('mrsPlotInput').value = ''; runMrsLookup(''); });
  $('mrsAdvancedBtn').addEventListener('click', () => {
    $('matchRsSsDialog').close();
    renderRsSsResults();
    $('rsSsDialog').showModal();
  });
  $('mrsPrevBtn').addEventListener('click', () => { mrsIdx = Math.max(0, mrsIdx - 1); renderMrsCurrent(); });
  $('mrsNextBtn').addEventListener('click', () => { mrsIdx = Math.min(mrsItems.length - 1, mrsIdx + 1); renderMrsCurrent(); });
  $('mrsMatchSelect').addEventListener('change', (e) => { mrsIdx = Number(e.target.value) || 0; renderMrsCurrent(); });
  $('mrsLangBtn').addEventListener('click', () => {
    const next = state.lang === 'en' ? 'hi' : 'en';
    document.querySelector(`[data-lang-btn="${next}"]`)?.click();
    $('mrsLangBtn').textContent = next === 'en' ? 'हिन्दी' : 'English';
  });
  $('mrsUseRedBtn').addEventListener('click', () => {
    const it = mrsItems[mrsIdx];
    if (!it) return;
    if (it.ssMatches?.length) {
      // Developer Handover invariant: Red RS & Blue SS source layers are IMMUTABLE.
      // Snapped results are added as linked Green working copies in Worked Plots.
      const snapped = alignBlueToRedApprox([{ pts: it.rsPts }], it.ssMatches, 40);
      snapped.plots.forEach((sp) => {
        addPlot(sp.pts, `${sp.name} (Green)`, '#007a63', `RS ${it.rsName} → Green`);
      });
      it.decision = 'Use red boundary';
      mrsChangedCount++;
      drawCanvas();
      persistProject();
      showToast(`Created ${snapped.plots.length} linked Green copy(s) aligned to RS ${it.rsName} (source layers preserved).`);
    }
    if (mrsIdx < mrsItems.length - 1) mrsIdx++;
    renderMrsCurrent();
  });
  $('mrsKeepBlueBtn').addEventListener('click', () => {
    const it = mrsItems[mrsIdx];
    if (it) { it.decision = 'Keep SS'; mrsKeptBlueCount++; }
    if (mrsIdx < mrsItems.length - 1) mrsIdx++;
    renderMrsCurrent();
  });
  $('mrsSkipBtn').addEventListener('click', () => {
    if (mrsIdx < mrsItems.length - 1) mrsIdx++;
    renderMrsCurrent();
  });
  $('mrsExcelBtn').addEventListener('click', () => exportReconciliationXlsx(lastReconcileItems));
  $('mrsDownloadPdfBtn').addEventListener('click', () => exportVectorPdf(state, { content: 'all_plots' }));

  $('rsSsReviewBtn').addEventListener('click', () => {
    const layers = getAllLayers();
    const rsL = layers.find((l) => l.id === $('rsLayerSelect').value);
    const ssL = layers.find((l) => l.id === $('ssLayerSelect').value);
    if (!rsL || !ssL) { showToast('Load a multi-layer PDF first.'); return; }
    lastReconcileItems = reconcileLayers(rsL.plots, ssL.plots, state.scaleDenom, state.units, 250);
    renderRsSsResults();
    showToast(`Reviewed ${lastReconcileItems.length} RS plots.`);
  });
  $('rsSsFilterInput').addEventListener('input', renderRsSsResults);
  $('rsSsCatSelect').addEventListener('change', renderRsSsResults);
  $('rsSsExportXlsxBtn').addEventListener('click', () => exportReconciliationXlsx(lastReconcileItems));
  $('rsSsExportPdfBtn').addEventListener('click', () => exportVectorPdf(state, { content: 'all_plots' }));

  // ---------- 5. Plot Studio Modal ----------
  function renderPsRetained() {
    const wrap = $('psRetainedWrap');
    wrap.innerHTML = '';
    if (!state.plots.length) {
      wrap.innerHTML = '<span class="muted" style="font-size:11.5px;">No retained plots yet.</span>';
      return;
    }
    state.plots.forEach((p) => {
      const viewBtn = document.createElement('button');
      viewBtn.type = 'button';
      viewBtn.className = 'btn-soft btn-xs';
      viewBtn.textContent = `${p.name} · View`;
      viewBtn.addEventListener('click', () => {
        focusOnPolygon(p.pts);
        $('plotStudioDialog').close();
      });
      const relBtn = document.createElement('button');
      relBtn.type = 'button';
      relBtn.className = 'btn-soft btn-xs';
      relBtn.textContent = `Release ${p.name}`;
      relBtn.addEventListener('click', () => {
        pushUndo();
        state.plots = state.plots.filter((x) => x.id !== p.id);
        persistProject();
        renderAll();
        renderPsRetained();
      });
      wrap.append(viewBtn, relBtn);
    });
  }
  const updatePsPreview = () => {
    const layer = getAllLayers().find((l) => l.id === $('psLayerSelect').value);
    const box = $('psPreviewBox');
    if (!layer) { box.hidden = true; return; }
    const role = detectSourceRole(layer);
    const roleTag = role === 'ss' ? 'Blue (SS)' : role === 'rs' ? 'Red (RS)' : layer.name;
    const names = normalizeDigits($('psPlotsInput').value || '').split(/[,\s]+/).map((s) => s.trim().toLowerCase()).filter(Boolean);
    if (!names.length) {
      box.hidden = false;
      box.textContent = `${roleTag} source stays locked. Enter plot numbers (e.g. 101, 102) to preview transfer to Green.`;
      return;
    }
    const matched = (layer.plots || []).filter((p) => {
      const pn = normalizeDigits(p.name).trim().toLowerCase();
      return names.some((n) => pn === n || pn.replace(/^0+(?=\d)/, '') === n.replace(/^0+(?=\d)/, ''));
    });
    box.hidden = false;
    if (!matched.length) {
      box.textContent = `No matching plot numbers on ${roleTag} (${layer.name}).`;
    } else if (psAction === 'merge') {
      box.textContent = `Merge preview: ${matched.length} plot(s) [${matched.map((m) => m.name).join(', ')}] from ${roleTag} → 1 Green working plot.`;
    } else {
      box.textContent = `Transfer preview: ${matched.length} plot(s) [${matched.map((m) => m.name).join(', ')}] from ${roleTag} → Green working layer (source untouched).`;
    }
  };

  $('epbPlotStudioBtn').addEventListener('click', () => {
    populateLayerSelect($('psLayerSelect'), 0);
    updatePsPreview();
    renderPsRetained();
    $('plotStudioDialog').showModal();
  });
  let psAction = 'retain';
  $('psLayerSelect').addEventListener('change', updatePsPreview);
  $('psPlotsInput').addEventListener('input', updatePsPreview);
  $('psBlueToGreenBtn').addEventListener('click', () => {
    const layers = getAllLayers();
    const ssLayer = layers.find((l) => detectSourceRole(l) === 'ss') || layers[1] || layers[0];
    if (ssLayer) $('psLayerSelect').value = ssLayer.id;
    psAction = 'retain';
    updatePsPreview();
  });
  $('psRedToGreenBtn').addEventListener('click', () => {
    const layers = getAllLayers();
    const rsLayer = layers.find((l) => detectSourceRole(l) === 'rs') || layers[0];
    if (rsLayer) $('psLayerSelect').value = rsLayer.id;
    psAction = 'retain';
    updatePsPreview();
  });
  $('psRetainBtn').addEventListener('click', () => { psAction = 'retain'; updatePsPreview(); });
  $('psMergeBtn').addEventListener('click', () => { psAction = 'merge'; updatePsPreview(); });
  $('psApplyBtn').addEventListener('click', () => {
    const layer = getAllLayers().find((l) => l.id === $('psLayerSelect').value);
    if (!layer) return;
    const role = detectSourceRole(layer);
    const names = normalizeDigits($('psPlotsInput').value || '').split(/[,\s]+/).map((s) => s.trim().toLowerCase()).filter(Boolean);
    const matched = (layer.plots || []).filter((p) => {
      const pn = normalizeDigits(p.name).trim().toLowerCase();
      return names.some((n) => pn === n || pn.replace(/^0+(?=\d)/, '') === n.replace(/^0+(?=\d)/, ''));
    });
    if (!matched.length) { showToast('No matching plot numbers on selected source layer.'); return; }
    const greenGroup = role === 'ss' ? 'Green (from Blue SS)' : role === 'rs' ? 'Green (from Red RS)' : 'Green (Working)';
    if (psAction === 'merge' && matched.length >= 2) {
      addPlot(mergePolygonsHull(matched.map((p) => p.pts)), `Merged-${matched.map((p) => p.name).join('+')}`, '#007a63', greenGroup);
    } else {
      let added = 0;
      let skipped = 0;
      matched.forEach((p) => {
        const dup = state.plots.some((w) => w.name === p.name && (w.layer || '').includes(role === 'ss' ? 'SS' : 'RS'));
        if (dup) { skipped++; return; }
        addPlot(p.pts, p.name, '#007a63', greenGroup);
        added++;
      });
      if (skipped && !added) showToast(`All ${skipped} selected plot(s) are already on the Green working layer.`);
      else if (added) showToast(`Copied ${added} plot(s) to Green working layer (source locked).`);
    }
    $('plotStudioDialog').close();
  });

  // ---------- 6. Excel Mapping Modal (Rakba-driven geometry adjustment + Worksheet selector + Blank-SS matching) ----------
  let lastEmActions = [];
  let lastBlankMatches = [];
  let emSourceFile = null;
  let exScaleSourceFile = null;

  function renderEmTable() {
    const wrap = $('emTableWrap');
    const sumRow = $('emSummaryRow');
    if (!emParsed) {
      sumRow.innerHTML = '';
      wrap.innerHTML = '<p class="muted">Upload an Excel or CSV file to match map Rakba against recorded Excel Rakba.</p>';
      $('emApplyAdjBtn').disabled = true;
      return;
    }
    const { rs: pairRs, ss: pairSs } = getRsSsPair();
    const rsL = getAllLayers().find((l) => l.id === $('emRsLayerSelect').value) || pairRs || getAllLayers()[0];
    const rsC = $('emRsPlotCol').value;
    const rsR = $('emRsRakbaCol').value;
    const ssC = $('emSsPlotCol').value;
    const ssR = $('emSsRakbaCol').value;
    const unit = $('emUnitSelect').value || 'decimal';
    const tol = parseFloat($('emTolInput').value) || 0.99;

    if (rsL && rsC && rsR) {
      lastEmActions = planExcelRakbaAdjustments(rsL.plots, emParsed.rows, rsC, rsR, unit, state.scaleDenom, state.units, tol);
      lastBlankMatches = ssR && pairSs?.plots?.length
        ? matchBlankSsRowsByRakba(emParsed.rows, { rsPlotCol: rsC, ssPlotCol: ssC, ssRakbaCol: ssR }, pairSs.plots, unit, state.scaleDenom, state.units)
        : [];

      const counts = {};
      let warnCount = 0;
      lastEmActions.forEach((a) => {
        counts[a.action] = (counts[a.action] || 0) + 1;
        if (a.exceedsGuardrail) warnCount++;
      });
      const pills = Object.entries(counts)
        .map(([k, v]) => `<span class="cat-pill ${k === 'Matched' ? 'ok' : k === 'Create split plot' ? 'sub' : 'merge'}">${k}: ${v}</span>`);
      if (lastBlankMatches.length) pills.push(`<span class="cat-pill ok">Blank-SS Rakba matches: ${lastBlankMatches.length}</span>`);
      if (warnCount > 0) pills.push(`<span class="cat-pill" style="background:#fee2e2;color:#991b1b;">⚠ Guardrail (&gt;0.99 dec / &gt;5%): ${warnCount}</span>`);
      sumRow.innerHTML = pills.join('');

      const actionable = lastEmActions.filter((a) => a.adjustedPts).length;
      $('emApplyAdjBtn').disabled = actionable === 0;
      if (lastEmActions.length || lastBlankMatches.length) {
        const rsRows = lastEmActions
          .slice(0, 50)
          .map((a, idx) => {
            const warn = a.exceedsGuardrail
              ? ' <span class="cat-pill" style="background:#fee2e2;color:#991b1b;font-size:10px;">⚠ Guardrail</span>'
              : '';
            const chk = a.adjustedPts
              ? `<input type="checkbox" class="em-approve-chk" data-idx="${idx}" checked title="Approve proposal" />`
              : '';
            return `<tr><td>${chk}</td><td><strong>${escapeHtml(a.name)}</strong></td><td>${a.mapDec.toFixed(2)}</td><td>${a.excelDec.toFixed(2)}</td><td><span class="cat-pill ${a.action === 'Matched' ? 'ok' : a.action === 'Create split plot' ? 'sub' : 'merge'}">${a.action}</span>${warn}<div class="muted" style="font-size:10.5px;">${escapeHtml(a.detail)}</div></td></tr>`;
          })
          .join('');
        const blankRows = lastBlankMatches
          .slice(0, 25)
          .map((m) => `<tr><td>✓</td><td><strong>RS ${escapeHtml(m.rsName)} → SS ${escapeHtml(m.matchedSs)}</strong></td><td>${m.mapDec.toFixed(2)}</td><td>${m.targetDec.toFixed(2)}</td><td><span class="cat-pill ok">Rakba match</span>${m.exceedsGuardrail ? ' <span class="cat-pill" style="background:#fee2e2;color:#991b1b;font-size:10px;">⚠ Guardrail</span>' : ''}<div class="muted" style="font-size:10.5px;">Blank SS matched by closest Rakba (${m.deltaDec >= 0 ? '+' : ''}${m.deltaDec.toFixed(2)} dec)</div></td></tr>`)
          .join('');
        wrap.innerHTML = `<table class="conv-table"><thead><tr><th>OK</th><th>Plot</th><th>Map</th><th>Excel</th><th>Proposal</th></tr></thead><tbody>${rsRows}${blankRows}</tbody></table>`;
        return;
      }
    }
    sumRow.innerHTML = '';
    $('emApplyAdjBtn').disabled = true;
    wrap.innerHTML = `<table class="conv-table"><thead><tr><th>RS Plot</th><th>RS Rakba</th></tr></thead><tbody>${emParsed.rows
      .slice(0, 40)
      .map((r) => `<tr><td>${escapeHtml(r[rsC] ?? '')}</td><td>${escapeHtml(r[rsR] ?? '')}</td></tr>`)
      .join('')}</tbody></table>`;
  }

  function applyEmParsed() {
    const shSel = $('emSheetSelect');
    shSel.innerHTML = '';
    (emParsed.sheetNames || [emParsed.sheetName]).forEach((n) => shSel.add(new Option(n, n)));
    shSel.value = emParsed.sheetName;
    const map = autoMapColumns(emParsed.headers);
    ['emRsPlotCol', 'emRsRakbaCol', 'emSsPlotCol', 'emSsRakbaCol'].forEach((id) => {
      const s = $(id); s.innerHTML = '<option value="">—</option>';
      emParsed.headers.forEach((h) => s.add(new Option(h, h)));
    });
    $('emRsPlotCol').value = map.rsPlot;
    $('emRsRakbaCol').value = map.rsRakba;
    $('emSsPlotCol').value = map.ssPlot;
    $('emSsRakbaCol').value = map.ssRakba;
    if (map.rsUnit) $('emUnitSelect').value = map.rsUnit;
    $('emColSelects').hidden = false;
    renderEmTable();
  }

  $('epbExcelMapBtn').addEventListener('click', () => {
    populateLayerSelect($('emRsLayerSelect'), 0);
    const us = $('emUnitSelect');
    if (!us.options.length) AREA_UNITS.forEach((u) => us.add(new Option(u.label, u.id)));
    renderEmTable();
    $('excelMappingDialog').showModal();
  });
  $('emTplXlsxBtn').addEventListener('click', () => downloadExcelTemplate('xlsx', 'mapping'));
  $('emTplCsvBtn').addEventListener('click', () => downloadExcelTemplate('csv', 'mapping'));
  $('emFileInput').addEventListener('change', async (e) => {
    const file = e.target.files[0]; if (!file) return;
    try {
      emSourceFile = file;
      emParsed = await parseSpreadsheetFile(file);
      applyEmParsed();
      showToast(`Loaded ${emParsed.rows.length} rows from "${emParsed.sheetName}".`);
    } catch (err) {
      showToast(err.message);
    }
    e.target.value = '';
  });
  $('emSheetSelect').addEventListener('change', async (e) => {
    if (!emSourceFile) return;
    try {
      emParsed = await parseSpreadsheetFile(emSourceFile, e.target.value);
      applyEmParsed();
    } catch (err) { showToast(err.message); }
  });
  ['emRsLayerSelect', 'emUnitSelect', 'emRsPlotCol', 'emRsRakbaCol', 'emSsPlotCol', 'emSsRakbaCol'].forEach((id) => {
    $(id).addEventListener('change', renderEmTable);
  });
  $('emRecalcBtn').addEventListener('click', renderEmTable);
  $('emApplyAdjBtn').addEventListener('click', () => {
    const approvedIdx = new Set(
      [...document.querySelectorAll('.em-approve-chk:checked')].map((el) => Number(el.dataset.idx)),
    );
    const toApply = lastEmActions.filter((a, i) => a.adjustedPts && (approvedIdx.size === 0 ? false : approvedIdx.has(i)));
    if (!toApply.length) { showToast('Select at least one approved proposal to apply.'); return; }
    let added = 0;
    toApply.slice(0, 20).forEach((a) => {
      addPlot(a.adjustedPts, a.name, '#007a63', 'Excel Adjusted (Green)');
      added++;
      if (a.extraPts) {
        addPlot(a.extraPts, a.neighbor ? `${a.name}→${a.neighbor}` : `${a.name}-Extra`, '#d95b37', 'Excel Split (Green)');
        added++;
      }
    });
    $('excelMappingDialog').close();
    showToast(`Applied ${toApply.length} approved proposal(s) (${added} Green working plots added; sources unchanged).`);
  });

  // ---------- 7. Excel Scale Modal ----------
  function recalcExcelScale() {
    if (!exScaleParsed) return;
    const layer = getAllLayers().find((l) => l.id === $('exScaleLayerSelect').value);
    const unit = $('exScaleUnitSelect').value || 'decimal';
    const res = estimateScaleFromExcel(exScaleParsed.rows, $('exScalePlotCol').value, $('exScaleRakbaCol').value, unit, layer?.plots || [], state.units);
    exScaleComputed = res;
    const box = $('exScaleResultBox');
    if (res.medianDenom) {
      box.hidden = false;
      box.innerHTML = `<strong>Estimated scale: 1:${res.medianDenom}</strong><br>Matched ${res.samples.length} plot(s) from "${escapeHtml(exScaleParsed.sheetName)}".`;
      $('exScaleApplyBtn').disabled = false;
    } else {
      box.hidden = false;
      box.innerHTML = 'No matching plot numbers found between Excel and the selected layer.';
      $('exScaleApplyBtn').disabled = true;
    }
  }
  function applyExScaleParsed() {
    const shSel = $('exScaleSheetSelect');
    shSel.innerHTML = '';
    (exScaleParsed.sheetNames || [exScaleParsed.sheetName]).forEach((n) => shSel.add(new Option(n, n)));
    shSel.value = exScaleParsed.sheetName;
    const map = autoMapColumns(exScaleParsed.headers);
    ['exScalePlotCol', 'exScaleRakbaCol'].forEach((id) => {
      const s = $(id); s.innerHTML = '';
      exScaleParsed.headers.forEach((h) => s.add(new Option(h, h)));
    });
    if (map.rsPlot) $('exScalePlotCol').value = map.rsPlot;
    if (map.rsRakba) $('exScaleRakbaCol').value = map.rsRakba;
    if (map.rsUnit) $('exScaleUnitSelect').value = map.rsUnit;
    $('exScaleMapCols').hidden = false;
    recalcExcelScale();
  }
  $('excelScaleBtn').addEventListener('click', () => {
    populateLayerSelect($('exScaleLayerSelect'), 0);
    const us = $('exScaleUnitSelect');
    if (!us.options.length) AREA_UNITS.forEach((u) => us.add(new Option(u.label, u.id)));
    us.value = 'decimal';
    $('excelScaleDialog').showModal();
  });
  $('exScaleTemplateBtn').addEventListener('click', () => downloadExcelTemplate('xlsx', 'mapping'));
  $('exScaleFileInput').addEventListener('change', async (e) => {
    const file = e.target.files[0]; if (!file) return;
    try {
      exScaleSourceFile = file;
      exScaleParsed = await parseSpreadsheetFile(file);
      applyExScaleParsed();
    } catch (err) {
      showToast(err.message);
    }
    e.target.value = '';
  });
  $('exScaleSheetSelect').addEventListener('change', async (e) => {
    if (!exScaleSourceFile) return;
    try {
      exScaleParsed = await parseSpreadsheetFile(exScaleSourceFile, e.target.value);
      applyExScaleParsed();
    } catch (err) { showToast(err.message); }
  });
  $('exScalePlotCol').addEventListener('change', recalcExcelScale);
  $('exScaleRakbaCol').addEventListener('change', recalcExcelScale);
  $('exScaleUnitSelect').addEventListener('change', recalcExcelScale);
  $('exScaleLayerSelect').addEventListener('change', recalcExcelScale);
  $('exScaleApplyBtn').addEventListener('click', () => {
    if (!exScaleComputed?.medianDenom) return;
    pushUndo();
    state.scaleDenom = exScaleComputed.medianDenom;
    state.scaleConfirmed = true;
    persistProject();
    renderAll();
    $('excelScaleDialog').close();
    showToast(`Applied Excel scale: 1:${state.scaleDenom}`);
  });

  // ---------- 8. Boundary Lock Modal ----------
  function refreshBoundaryLockUI() {
    $('blMaujaStatus').textContent = state.boundaryLocked ? 'Whole mauja · Locked' : 'Whole mauja · Unlocked';
    $('blUnlockMaujaBtn').hidden = !state.boundaryLocked;
  }
  $('boundaryLockBtn').addEventListener('click', (e) => {
    e.stopImmediatePropagation();
    refreshBoundaryLockUI();
    $('boundaryLockDialog').showModal();
  }, true);
  $('blUnlockMaujaBtn').addEventListener('click', () => {
    state.boundaryLocked = false;
    state.maujaBoundary = null;
    refreshBoundaryLockUI();
    renderAll();
  });
  $('blDetectBtn').addEventListener('click', () => {
    maujaCandidates = detectMaujaOutlines(getAllLayers(), state.plots, $('blSourceSelect').value);
    maujaCandIdx = 0;
    if (!maujaCandidates.length) { showToast('No visible layer outlines found.'); return; }
    state.maujaBoundary = maujaCandidates[0].pts;
    $('blPreviewNav').hidden = false;
    $('blOutlineLabel').textContent = `${maujaCandidates[0].label} (1/${maujaCandidates.length})`;
    drawCanvas();
  });
  $('blPrevBtn').addEventListener('click', () => {
    if (!maujaCandidates.length) return;
    maujaCandIdx = (maujaCandIdx - 1 + maujaCandidates.length) % maujaCandidates.length;
    state.maujaBoundary = maujaCandidates[maujaCandIdx].pts;
    $('blOutlineLabel').textContent = `${maujaCandidates[maujaCandIdx].label} (${maujaCandIdx + 1}/${maujaCandidates.length})`;
    drawCanvas();
  });
  $('blNextBtn').addEventListener('click', () => {
    if (!maujaCandidates.length) return;
    maujaCandIdx = (maujaCandIdx + 1) % maujaCandidates.length;
    state.maujaBoundary = maujaCandidates[maujaCandIdx].pts;
    $('blOutlineLabel').textContent = `${maujaCandidates[maujaCandIdx].label} (${maujaCandIdx + 1}/${maujaCandidates.length})`;
    drawCanvas();
  });
  $('blLockMaujaBtn').addEventListener('click', () => {
    if (!state.maujaBoundary) return;
    state.boundaryLocked = true;
    const ftPerPx = feetPerPixelFromScale(state.scaleDenom);
    state.maujaTargetSqFt = polygonAreaPx(state.maujaBoundary) * ftPerPx * ftPerPx;
    refreshBoundaryLockUI();
    persistProject();
    renderAll();
    showToast('Whole mauja boundary locked.');
  });
  $('blTraceBtn').addEventListener('click', () => {
    $('boundaryLockDialog').close();
    setTool('draw');
    state.maujaBoundaryMode = true;
    setStatus('Trace the Mauja boundary. Double-click or press Enter to lock.');
  });
  $('blLockSelPlotBtn').addEventListener('click', () => {
    const sel = state.plots.find((p) => p.id === state.selectedPlotId);
    if (!sel) { showToast('Select a plot first.'); return; }
    sel.locked = true;
    persistProject();
    renderAll();
    showToast(`Plot ${sel.name} locked.`);
  });
  $('blCheckBoundariesBtn').addEventListener('click', () => {
    const rep = checkBoundariesReport(state.plots, state.maujaBoundary, state.scaleDenom);
    const lines = [`Overlaps found: ${rep.overlaps.length}`];
    if (rep.overlaps.length) {
      state.overlapPoly = rep.overlaps[0].poly;
      state.overlapLabel = `Overlap: ${formatArea(rep.overlaps[0].sqft, state.units.areaUnit, state.units, state.lang)}`;
    }
    if (rep.uncoveredSqFt != null) {
      lines.push(`Uncovered inside Mauja: ${formatArea(rep.uncoveredSqFt, 'decimal', state.units, state.lang)}`);
    }
    $('blCheckResult').textContent = lines.join(' · ');
    drawCanvas();
  });

  // ---------- 9. Vector PDF Print & Export Studio Modal ----------
  function openVectorPdfDialog() {
    const wrap = $('vpLayersWrap');
    wrap.innerHTML = '';
    getAllLayers().forEach((l) => {
      const lbl = document.createElement('label');
      lbl.className = 'check-label';
      lbl.innerHTML = `<input type="checkbox" class="vp-layer-cb" value="${l.id}" ${l.print !== false ? 'checked' : ''} /> ${escapeHtml(l.name)}`;
      wrap.appendChild(lbl);
    });
    $('vectorPdfDialog').showModal();
  }
  $('vpContentSelect').addEventListener('change', (e) => {
    $('vpLayersWrap').hidden = e.target.value !== 'layers';
  });
  $('vectorPdfBtn').addEventListener('click', (e) => {
    e.stopImmediatePropagation();
    openVectorPdfDialog();
  }, true);
  const runVpExport = async (previewOnly) => {
    const selectedLayerIds = [...document.querySelectorAll('.vp-layer-cb:checked')].map((el) => el.value);
    try {
      await exportVectorPdf(state, {
        content: $('vpContentSelect').value,
        selectedLayerIds,
        paper: $('vpPaperSelect').value,
        orientation: $('vpOrientSelect').value,
        marginMm: Number($('vpMarginInput').value) || 0,
        blackOnly: $('vpBlackOnlyCheck').checked,
        useOriginalStyles: $('vpOrigStylesCheck').checked,
        includeMeasurements: $('vpIncludeMeasCheck').checked,
        previewOnly,
      });
      if (!previewOnly) showToast('Vector PDF downloaded.');
    } catch (err) {
      showToast('PDF export error: ' + err.message);
    }
  };
  $('vpPreviewBtn').addEventListener('click', () => runVpExport(true));
  $('vpDownloadBtn').addEventListener('click', () => runVpExport(false));

  // ---------- 10. Records · Backup Modal ----------
  function renderRecordsTable() {
    const q = normalizeDigits($('recSearchInput').value || '').trim().toLowerCase();
    const rows = loadExcelRecords();
    const wrap = $('recTableWrap');
    if (!rows.length) {
      wrap.innerHTML = '<p class="muted">No imported Excel records yet. Use <strong>Import Excel records</strong> to store Khesra/Khata/Rakba locally.</p>';
      return;
    }
    const headers = Object.keys(rows[0]).slice(0, 6);
    const filtered = rows.filter((r) => !q || Object.values(r).some((v) => String(v).toLowerCase().includes(q)));
    wrap.innerHTML = `<table class="conv-table"><thead><tr>${headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}</tr></thead><tbody>${filtered
      .slice(0, 40)
      .map((r) => `<tr>${headers.map((h) => `<td>${escapeHtml(r[h])}</td>`).join('')}</tr>`)
      .join('')}</tbody></table>`;
  }
  $('expBackupBtn').addEventListener('click', (e) => {
    e.stopImmediatePropagation();
    renderRecordsTable();
    $('recordsBackupDialog').showModal();
  }, true);
  $('recBackupProjectBtn').addEventListener('click', () => downloadJsonBackup(state));
  $('recRestoreProjectBtn').addEventListener('click', () => $('restoreFileInput').click());
  $('recExportXlsxBtn').addEventListener('click', () => exportXlsxRegister(state));
  $('recTemplateBtn').addEventListener('click', () => downloadExcelTemplate('xlsx', 'records'));
  $('recSearchInput').addEventListener('input', renderRecordsTable);
  $('recImportFileInput').addEventListener('change', async (e) => {
    const file = e.target.files[0]; if (!file) return;
    try {
      const parsed = await parseSpreadsheetFile(file);
      saveExcelRecords(parsed.rows);
      renderRecordsTable();
      showToast(`Imported ${parsed.rows.length} record rows.`);
    } catch (err) {
      showToast(err.message);
    }
    e.target.value = '';
  });

  // ---------- 11. Land Measurement Report Modal & Word export ----------
  const getReportOpts = () => ({
    officeName: $('lrOfficeInput').value,
    officeColor: $('lrOfficeColor').value,
    mauza: $('lrMauzaInput').value,
    thanaNo: $('lrThanaInput').value,
    anchal: $('lrAnchalInput').value,
    district: $('lrDistrictInput').value,
    khataNo: $('lrKhataInput').value,
    signatureName: $('lrSigNameInput').value,
    chauhaddi: { n: $('lrChauN').value, s: $('lrChauS').value, e: $('lrChauE').value, w: $('lrChauW').value },
    notes: $('lrNotesInput').value,
    includeCalcPages: $('lrCalcPagesCheck').checked,
    includeFooter: $('lrFooterCheck').checked,
  });
  function openLandReportModal() {
    const m = state.sheets[0]?.sheetMeta || {};
    if (!$('lrMauzaInput').value && m.mauza) $('lrMauzaInput').value = m.mauza;
    if (!$('lrThanaInput').value && m.thanaNo) $('lrThanaInput').value = m.thanaNo;
    if (!$('lrAnchalInput').value && m.anchal) $('lrAnchalInput').value = m.anchal;
    if (!$('lrDistrictInput').value && m.district) $('lrDistrictInput').value = m.district;
    $('landReportDialog').showModal();
  }
  $('expLandReportBtn').addEventListener('click', (e) => {
    e.stopImmediatePropagation();
    openLandReportModal();
  }, true);
  $('expWordReportBtn').addEventListener('click', () => exportWordReport(state, getReportOpts()));
  $('lrWordBtn').addEventListener('click', () => exportWordReport(state, getReportOpts()));
  $('lrPrintBtn').addEventListener('click', () => openPrintableReport(state, $('lrOfficeInput').value || 'Land Measurement Report', getReportOpts()));

  // ---------- 12. Align Blue to Red (Endpoint-pair precision + Quick proximity snap) ----------
  const getRsSsPair = () => {
    const layers = getAllLayers();
    if (layers.length < 2) return {};
    const rs = layers.find((l) => detectSourceRole(l) === 'rs') || layers[0];
    const ss = layers.find((l) => l !== rs && detectSourceRole(l) === 'ss') || layers.find((l) => l !== rs) || layers[1];
    return { rs, ss };
  };

  function updateAlignDialogUi() {
    const a = state.alignAnchors || {};
    const fmt = (p) => (p ? `(${Math.round(p.x)},${Math.round(p.y)})` : '—');
    $('arCoordsInfo').textContent = `B1: ${fmt(a.b1)} · B2: ${fmt(a.b2)} · R1: ${fmt(a.r1)} · R2: ${fmt(a.r2)}`;
    const ready = Boolean(a.b1 && a.b2 && a.r1 && a.r2);
    $('arPreviewBtn').disabled = !ready;
    $('arApplyBtn').disabled = !ready;
    const sumBox = $('arSummaryBox');
    if (ready) {
      const tr = computeEndpointPairTransform(a.b1, a.b2, a.r1, a.r2, {
        allowScale: $('arAllowScaleCheck').checked,
      });
      if (tr) {
        sumBox.hidden = false;
        sumBox.textContent = `Shift: dx=${tr.dx.toFixed(1)}px, dy=${tr.dy.toFixed(1)}px · Rotation: ${tr.angleDeg.toFixed(2)}° · Scale: ${tr.scale.toFixed(3)}×`;
        return tr;
      }
    }
    sumBox.hidden = true;
    return null;
  }

  $('epbAlignToRedBtn').addEventListener('click', () => {
    const { rs, ss } = getRsSsPair();
    if (!rs?.plots?.length || !ss?.plots?.length) {
      showToast('Need at least 2 layers (RS & SS) with polygons to align.');
      return;
    }
    const sheetW = state.sheets[0]?.width || 920;
    $('arSnapTolInput').value = String(Math.round(Math.max(24, Math.min(48, sheetW * 0.032))));
    updateAlignDialogUi();
    $('alignRedDialog').showModal();
  });

  [['arPickB1Btn', 'b1', 'Click Blue anchor corner B1 on the map.'],
    ['arPickB2Btn', 'b2', 'Click Blue anchor corner B2 on the map.'],
    ['arPickR1Btn', 'r1', 'Click matching Red anchor corner R1 on the map.'],
    ['arPickR2Btn', 'r2', 'Click matching Red anchor corner R2 on the map.'],
  ].forEach(([btnId, key, msg]) => {
    $(btnId).addEventListener('click', () => {
      state.alignPickKey = key;
      $('alignRedDialog').close();
      setStatus(msg);
      showToast(msg);
    });
  });

  window.addEventListener('bhumitra:align-picked', () => {
    updateAlignDialogUi();
    $('alignRedDialog').showModal();
  });

  $('arAllowScaleCheck').addEventListener('change', updateAlignDialogUi);

  $('arPreviewBtn').addEventListener('click', () => {
    const { ss } = getRsSsPair();
    const tr = updateAlignDialogUi();
    if (!ss || !tr) return;
    state.alignPreview = applyTransformToPolygons(ss.plots.slice(0, 60), tr);
    drawCanvas();
    $('alignRedDialog').close();
    showToast(`Previewing ${state.alignPreview.length} aligned Blue plots in dashed green. Open Align to red → Apply to Green.`);
  });

  $('arClearBtn').addEventListener('click', () => {
    state.alignAnchors = { b1: null, b2: null, r1: null, r2: null };
    state.alignPreview = null;
    state.alignPickKey = null;
    updateAlignDialogUi();
    drawCanvas();
  });

  $('arApplyBtn').addEventListener('click', () => {
    const { ss } = getRsSsPair();
    const tr = updateAlignDialogUi();
    if (!ss || !tr) return;
    const aligned = applyTransformToPolygons(ss.plots.slice(0, 25), tr);
    aligned.forEach((sp) => {
      addPlot(sp.pts, `${sp.name} (Green)`, '#007a63', 'Aligned SS → Green');
    });
    state.alignPreview = null;
    $('alignRedDialog').close();
    drawCanvas();
    persistProject();
    showToast(`Applied endpoint-pair alignment (${aligned.length} plot(s) added to Green; Red & Blue untouched).`);
  });

  $('arQuickSnapBtn').addEventListener('click', () => {
    const { rs, ss } = getRsSsPair();
    if (!rs?.plots?.length || !ss?.plots?.length) return;
    const tolPx = Math.max(6, Math.min(120, parseFloat($('arSnapTolInput').value) || 32));
    const res = alignBlueToRedApprox(rs.plots, ss.plots.slice(0, 50), tolPx);
    if (res.snappedVertices > 0) {
      res.plots.slice(0, 12).forEach((sp) => {
        addPlot(sp.pts, `${sp.name} (Green)`, '#007a63', 'Aligned SS → Green');
      });
    }
    $('alignRedDialog').close();
    drawCanvas();
    persistProject();
    showToast(`Snapped ${res.snappedVertices}/${res.totalVertices} corners to closest red lines (source layers untouched).`);
  });

  $('epbLineToolsSelect').addEventListener('change', (e) => {
    const act = e.target.value;
    if (!act) return;
    const sel = state.plots.find((p) => p.id === state.selectedPlotId);
    if (!sel && act !== 'repair') { showToast('Select a plot first.'); e.target.value = ''; return; }
    if (act === 'delete' && sel) {
      pushUndo();
      state.plots = state.plots.filter((p) => p.id !== sel.id);
      state.selectedPlotId = null;
      persistProject();
      renderAll();
      showToast('Deleted selected polygon.');
    } else if (act === 'repair') {
      let fixed = 0;
      state.plots.forEach((p) => {
        if (p.pts.length >= 3) {
          p.pts = p.pts.map((pt) => ({ x: Math.round(pt.x * 10) / 10, y: Math.round(pt.y * 10) / 10 }));
          fixed++;
        }
      });
      drawCanvas();
      showToast(`Repaired coordinates on ${fixed} plot(s).`);
    } else {
      showToast(`Line tool "${act}" active — drag vertices in Pan mode to adjust.`);
    }
    e.target.value = '';
  });

  // ---------- 13. Dedicated Plot only (blank paper) Modal ----------
  function renderPlotOnlyPreview() {
    const wrap = $('poPreviewWrap');
    const scope = $('poScopeSelect').value;
    const plots = scope === 'selected' && state.selectedPlotId
      ? state.plots.filter((p) => p.id === state.selectedPlotId || state.checkedPlotIds.includes(p.id))
      : state.plots;
    if (!plots.length) {
      wrap.innerHTML = '<p class="muted" style="margin:60px 0;">No worked plots yet. Trace or add a plot first.</p>';
      return;
    }
    const allPts = plots.flatMap((p) => p.pts);
    const minX = Math.min(...allPts.map((p) => p.x));
    const maxX = Math.max(...allPts.map((p) => p.x));
    const minY = Math.min(...allPts.map((p) => p.y));
    const maxY = Math.max(...allPts.map((p) => p.y));
    const bw = Math.max(20, maxX - minX);
    const bh = Math.max(20, maxY - minY);
    const pad = Math.max(bw, bh) * 0.14;
    const vb = `${minX - pad} ${minY - pad} ${bw + pad * 2} ${bh + pad * 2}`;
    const showSides = $('poSideLengthsCheck').checked;
    const showCorners = $('poCornerNamesCheck').checked;
    const ftPerPx = feetPerPixelFromScale(state.scaleDenom);

    const polysSvg = plots.map((p) => {
      const ptsStr = p.pts.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' ');
      const cx = p.pts.reduce((s, pt) => s + pt.x, 0) / p.pts.length;
      const cy = p.pts.reduce((s, pt) => s + pt.y, 0) / p.pts.length;
      const sqft = polygonAreaPx(p.pts) * ftPerPx * ftPerPx;
      const fs = Math.max(bw, bh) * 0.038;
      let extra = '';
      if (showCorners) {
        p.pts.forEach((pt, i) => {
          extra += `<circle cx="${pt.x}" cy="${pt.y}" r="${fs * 0.18}" fill="#d95b37" /><text x="${pt.x + fs * 0.25}" y="${pt.y - fs * 0.2}" font-size="${fs * 0.6}" fill="#27265c">P${i + 1}</text>`;
        });
      }
      if (showSides) {
        p.pts.forEach((pt, i) => {
          const nxt = p.pts[(i + 1) % p.pts.length];
          const mx = (pt.x + nxt.x) / 2, my = (pt.y + nxt.y) / 2;
          const lf = Math.hypot(nxt.x - pt.x, nxt.y - pt.y) * ftPerPx;
          extra += `<text x="${mx}" y="${my}" font-size="${fs * 0.55}" text-anchor="middle" fill="#334155">${lf.toFixed(1)} ft</text>`;
        });
      }
      return `<polygon points="${ptsStr}" fill="rgba(0,122,99,0.1)" stroke="${p.color || '#007a63'}" stroke-width="${fs * 0.08}" />
        <text x="${cx}" y="${cy}" font-size="${fs * 0.85}" font-weight="700" text-anchor="middle" fill="#212445">${escapeHtml(p.name)}</text>
        <text x="${cx}" y="${cy + fs}" font-size="${fs * 0.65}" text-anchor="middle" fill="#007a63">${formatArea(sqft, state.units.areaUnit, state.units, state.lang)}</text>${extra}`;
    }).join('');

    wrap.innerHTML = `<svg viewBox="${vb}" style="width:100%;max-height:300px;background:#fff;" xmlns="http://www.w3.org/2000/svg">${polysSvg}</svg>`;
  }

  function openPlotOnlyModal() {
    renderPlotOnlyPreview();
    $('plotOnlyDialog').showModal();
  }
  $('expPlotOnlyBtn').addEventListener('click', (e) => { e.stopImmediatePropagation(); openPlotOnlyModal(); }, true);
  $('menuPlotOnlyBtn').addEventListener('click', (e) => { e.stopImmediatePropagation(); openPlotOnlyModal(); }, true);
  $('menuReportBtn').addEventListener('click', (e) => { e.stopImmediatePropagation(); openLandReportModal(); }, true);
  ['poScopeSelect', 'poPaperSelect', 'poOrientSelect', 'poScaleSelect', 'poSideLengthsCheck', 'poCornerNamesCheck', 'poSplitCheck'].forEach((id) => {
    $(id).addEventListener('change', renderPlotOnlyPreview);
  });
  $('poPrintBtn').addEventListener('click', () => {
    const scope = $('poScopeSelect').value;
    const plots = scope === 'selected' && state.selectedPlotId
      ? state.plots.filter((p) => p.id === state.selectedPlotId || state.checkedPlotIds.includes(p.id))
      : state.plots;
    openPrintableReport({ ...state, plots }, 'Plot Only Sheet');
  });
  $('poPdfBtn').addEventListener('click', () => exportVectorPdf(state, { content: 'plots_only', paper: $('poPaperSelect').value, orientation: $('poOrientSelect').value, includeMeasurements: $('poSideLengthsCheck').checked }));
  $('poImageBtn').addEventListener('click', () => {
    const svg = $('poPreviewWrap').querySelector('svg');
    if (!svg) return;
    const data = new Blob([svg.outerHTML], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(data);
    const a = document.createElement('a'); a.href = url; a.download = 'bhumitra-plot-only.svg'; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  return { syncEditPdfBar };
}
