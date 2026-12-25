// Sample cadastral preview map (plot 1747) & two-layer A0 example vector PDF dataset

export const WELCOME_PLOTS = [
  {
    name: '1743',
    pts: [
      { x: 40, y: 10 },
      { x: 295, y: 10 },
      { x: 270, y: 165 },
      { x: 95, y: 245 },
      { x: 35, y: 165 },
    ],
  },
  {
    name: '1746',
    pts: [
      { x: 35, y: 165 },
      { x: 95, y: 245 },
      { x: 270, y: 165 },
      { x: 315, y: 355 },
      { x: 160, y: 420 },
      { x: 50, y: 310 },
    ],
  },
  {
    name: '1747',
    highlight: true,
    pts: [
      { x: 270, y: 165 },
      { x: 480, y: 118 },
      { x: 530, y: 300 },
      { x: 315, y: 355 },
    ],
  },
  {
    name: '1748',
    pts: [
      { x: 480, y: 118 },
      { x: 755, y: 155 },
      { x: 775, y: 280 },
      { x: 530, y: 300 },
    ],
  },
  {
    name: '1749',
    pts: [
      { x: 50, y: 310 },
      { x: 160, y: 420 },
      { x: 315, y: 355 },
      { x: 370, y: 530 },
      { x: 145, y: 560 },
      { x: 75, y: 460 },
    ],
  },
  {
    name: '1750',
    pts: [
      { x: 315, y: 355 },
      { x: 530, y: 300 },
      { x: 585, y: 465 },
      { x: 370, y: 530 },
    ],
  },
  {
    name: '1751',
    pts: [
      { x: 530, y: 300 },
      { x: 775, y: 280 },
      { x: 790, y: 430 },
      { x: 585, y: 465 },
    ],
  },
];

// Two-layer A0 example sheet (Red cadastral layer + Blue revisional layer)
export function createA0ExampleSheet() {
  const width = 920;
  const height = 1220;

  return {
    id: 'sheet-a0-example',
    name: 'A0 example.pdf',
    kind: 'vector-example',
    width,
    height,
    offsetX: 0,
    offsetY: 0,
    lineColor: '#000000',
    lineWidth: 1.8,
    fadeText: 'off',
    mapOnly: false,
    visible: true,
    layers: [
      {
        id: 'red',
        name: 'Red (red)',
        color: '#dc2626',
        visible: true,
        offsetX: 0,
        offsetY: 0,
        plots: [
          {
            name: '1',
            pts: [
              { x: 96, y: 80 },
              { x: 378, y: 80 },
              { x: 378, y: 245 },
              { x: 96, y: 245 },
            ],
          },
          {
            name: '2',
            pts: [
              { x: 472, y: 80 },
              { x: 754, y: 80 },
              { x: 754, y: 245 },
              { x: 472, y: 245 },
            ],
          },
          {
            name: '3',
            pts: [
              { x: 96, y: 342 },
              { x: 425, y: 342 },
              { x: 425, y: 1098 },
              { x: 96, y: 1098 },
            ],
          },
          {
            name: '4',
            pts: [
              { x: 425, y: 342 },
              { x: 754, y: 342 },
              { x: 754, y: 1098 },
              { x: 425, y: 1098 },
            ],
          },
        ],
      },
      {
        id: 'blue',
        name: 'Blue (blue)',
        color: '#1d4ed8',
        visible: true,
        offsetX: 0,
        offsetY: 0,
        plots: [
          {
            name: '101',
            pts: [
              { x: 112, y: 74 },
              { x: 392, y: 74 },
              { x: 392, y: 242 },
              { x: 112, y: 242 },
            ],
          },
          {
            name: '102',
            pts: [
              { x: 476, y: 74 },
              { x: 632, y: 74 },
              { x: 632, y: 242 },
              { x: 476, y: 242 },
            ],
          },
          {
            name: '103',
            pts: [
              { x: 632, y: 74 },
              { x: 778, y: 74 },
              { x: 778, y: 242 },
              { x: 632, y: 242 },
            ],
          },
          {
            name: '104',
            pts: [
              { x: 158, y: 290 },
              { x: 812, y: 290 },
              { x: 812, y: 1044 },
              { x: 158, y: 1044 },
            ],
          },
        ],
      },
    ],
  };
}

export const LINE_COLOR_SWATCHES = [
  { id: 'blue', label: 'Blue', color: '#2563eb' },
  { id: 'red', label: 'Red', color: '#dc2626' },
  { id: 'green', label: 'Green', color: '#059669' },
  { id: 'purple', label: 'Purple', color: '#7c3aed' },
  { id: 'amber', label: 'Amber', color: '#d97706' },
  { id: 'teal', label: 'Teal', color: '#0d9488' },
  { id: 'black', label: 'Black (as scanned)', color: '#000000' },
];

// Built-in offline Map Library catalog (mirrors Naapi's State -> District -> Anchal -> Mauza hierarchy)
export const SAMPLE_LIBRARY_CATALOG = [
  {
    state: 'Bihar',
    areaType: 'Rural',
    district: 'Araria (अररिया)',
    anchal: 'Araria (अररिया)',
    mauza: 'Dehpur Khardah (देपुर खरदाह)',
    thanaNo: '9',
    sheets: [
      { id: 'lib-bihar-araria-cs1', label: 'CS (old survey) · sheet 1 · 1:3960', scale: 3960, kind: 'cs' },
      { id: 'lib-bihar-araria-rs2', label: 'RS (later survey) · sheet 2 · 1:3960', scale: 3960, kind: 'rs' },
    ],
  },
  {
    state: 'Bihar',
    areaType: 'Rural',
    district: 'Patna (पटना)',
    anchal: 'Danapur (दानापुर)',
    mauza: 'Saguna (सगुना)',
    thanaNo: '24',
    sheets: [
      { id: 'lib-bihar-patna-cs1', label: 'CS · sheet 1 · 1:3960', scale: 3960, kind: 'cs' },
    ],
  },
  {
    state: 'Jharkhand',
    areaType: 'Rural',
    district: 'Ranchi (राँची)',
    anchal: 'Kanke (कांके)',
    mauza: 'Pithoria (पिठोरिया)',
    thanaNo: '41',
    sheets: [
      { id: 'lib-jh-ranchi-cs1', label: 'RS · sheet 1 · 1:3960', scale: 3960, kind: 'rs' },
    ],
  },
  {
    state: 'Rajasthan',
    areaType: 'Rural',
    district: 'Jaipur (जयपुर)',
    anchal: 'Sanganer (सांगानेर)',
    mauza: 'Muhana (मुहाना)',
    thanaNo: '112',
    sheets: [
      { id: 'lib-rj-jaipur-cs1', label: 'Jamabandi Sheet 1 · 1:2000', scale: 2000, kind: 'cs' },
    ],
  },
  {
    state: 'Chhattisgarh',
    areaType: 'Urban',
    district: 'Raipur (रायपुर)',
    anchal: 'Raipur (रायपुर)',
    mauza: 'Telibandha (तेलीबांधा)',
    thanaNo: '58',
    sheets: [
      { id: 'lib-cg-raipur-cs1', label: 'Nazul Sheet 1 · 1:1000', scale: 1000, kind: 'rs' },
    ],
  },
];

export function createLibrarySheet(entry, sheetMeta) {
  const isRS = sheetMeta.kind === 'rs';
  const color = isRS ? '#1d4ed8' : '#263832';
  const plots = [
    { name: '101', pts: [{ x: 110, y: 95 }, { x: 420, y: 95 }, { x: 420, y: 270 }, { x: 110, y: 270 }] },
    { name: '102', pts: [{ x: 420, y: 95 }, { x: 760, y: 95 }, { x: 760, y: 310 }, { x: 420, y: 310 }] },
    { name: '103', pts: [{ x: 110, y: 270 }, { x: 420, y: 270 }, { x: 420, y: 510 }, { x: 110, y: 510 }] },
    { name: '104', pts: [{ x: 420, y: 310 }, { x: 760, y: 310 }, { x: 760, y: 590 }, { x: 420, y: 590 }] },
    { name: '105', pts: [{ x: 110, y: 510 }, { x: 420, y: 510 }, { x: 420, y: 810 }, { x: 110, y: 810 }] },
    { name: '106', pts: [{ x: 420, y: 590 }, { x: 760, y: 590 }, { x: 760, y: 860 }, { x: 420, y: 860 }] },
  ];
  return {
    id: sheetMeta.id,
    name: `${entry.mauza.split(' (')[0]} (${entry.thanaNo}) · ${sheetMeta.label}`,
    kind: 'vector-example',
    metaNote: `${entry.district} › ${entry.anchal} › ${entry.mauza} (thana no. ${entry.thanaNo}) · ${sheetMeta.label}`,
    width: 880,
    height: 980,
    offsetX: 0,
    offsetY: 0,
    lineColor: '#000000',
    lineWidth: 1.8,
    fadeText: 'off',
    mapOnly: false,
    visible: true,
    layers: [
      {
        id: isRS ? 'rs' : 'cs',
        name: isRS ? 'RS Survey' : 'CS Survey',
        color,
        visible: true,
        offsetX: 0,
        offsetY: 0,
        plots,
      },
    ],
  };
}

