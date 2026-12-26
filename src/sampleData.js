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

