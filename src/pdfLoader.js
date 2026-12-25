// Client-side PDF, image, and blank sheet loader using pdfjs-dist

import * as pdfjsLib from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

export async function loadFileAsSheet(file) {
  if (!file) throw new Error('No file selected.');
  if (file.size > 40 * 1024 * 1024) {
    throw new Error('File exceeds 40 MB limit.');
  }

  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (ext === 'pdf' || file.type === 'application/pdf') {
    return loadPdfAsSheet(file);
  }
  if (['jpg', 'jpeg', 'png', 'webp'].includes(ext) || file.type.startsWith('image/')) {
    return loadImageAsSheet(file);
  }
  throw new Error('Unsupported file type. Please choose a PDF, JPG, or PNG file.');
}

async function loadPdfAsSheet(file) {
  const bytes = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: bytes }).promise;
  const page = await pdf.getPage(1);

  // Render at crisp resolution clamped so giant A0 sheets stay fast in browser memory
  const baseViewport = page.getViewport({ scale: 1 });
  const maxDim = 2200;
  const scale = Math.min(2.2, maxDim / Math.max(baseViewport.width, baseViewport.height));
  const viewport = page.getViewport({ scale });

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({ canvasContext: ctx, viewport }).promise;

  // Attempt lightweight text extraction to detect plot numbers on the PDF sheet
  const detectedLabels = [];
  try {
    const textContent = await page.getTextContent();
    for (const item of textContent.items) {
      const str = (item.str || '').trim();
      if (/^\d{1,5}[A-Za-z]?$/.test(str)) {
        const tx = item.transform[4] * scale;
        const ty = viewport.height - item.transform[5] * scale;
        detectedLabels.push({ label: str, x: tx, y: ty });
      }
    }
  } catch {
    // Text layer is optional on scanned PDFs
  }

  return {
    id: `sheet-${Date.now()}`,
    name: file.name,
    kind: 'canvas',
    canvas,
    dataUrl: canvas.toDataURL('image/png'),
    width: canvas.width,
    height: canvas.height,
    pageCount: pdf.numPages,
    detectedLabels,
    offsetX: 0,
    offsetY: 0,
    lineColor: '#000000',
    lineWidth: 1.6,
    fadeText: 'off',
    mapOnly: false,
    visible: true,
    layers: [],
  };
}

function loadImageAsSheet(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0);
        resolve({
          id: `sheet-${Date.now()}`,
          name: file.name,
          kind: 'image',
          canvas,
          dataUrl: reader.result,
          width: img.naturalWidth,
          height: img.naturalHeight,
          detectedLabels: [],
          offsetX: 0,
          offsetY: 0,
          lineColor: '#000000',
          lineWidth: 1.6,
          fadeText: 'off',
          mapOnly: false,
          visible: true,
          layers: [],
        });
      };
      img.onerror = () => reject(new Error('Could not decode image file.'));
      img.src = reader.result;
    };
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

export function createBlankSheet(width = 960, height = 1280) {
  return {
    id: `sheet-blank-${Date.now()}`,
    name: 'Blank sheet',
    kind: 'blank',
    width,
    height,
    offsetX: 0,
    offsetY: 0,
    lineColor: '#000000',
    lineWidth: 1.6,
    fadeText: 'off',
    mapOnly: false,
    visible: true,
    layers: [],
  };
}
