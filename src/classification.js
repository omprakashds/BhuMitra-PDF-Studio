export const LAND_CLASSES = [
  { value: 'unclassified', key: 'classUnclassified' },
  { value: 'government', key: 'classGovernment' },
  { value: 'raiyati', key: 'classRaiyati' },
  { value: 'bandobasti', key: 'classBandobasti' },
];

export const FEATURE_CLASSES = [
  { value: 'unclassified', key: 'classUnclassified' },
  { value: 'canal', key: 'featureCanal' },
  { value: 'road', key: 'featureRoad' },
  { value: 'building', key: 'featureBuilding' },
  { value: 'water', key: 'featureWater' },
  { value: 'other', key: 'featureOther' },
];

export const LAND_CLASS_COLORS = Object.freeze({
  government: '#7c3aed',
  raiyati: '#007a63',
  bandobasti: '#d97706',
});

export const FEATURE_CLASS_COLORS = Object.freeze({
  canal: '#0284c7',
  road: '#475569',
  building: '#a16207',
  water: '#0ea5e9',
  other: '#be185d',
});

export function classColor(kind, value) {
  return kind === 'land' ? LAND_CLASS_COLORS[value] || '' : FEATURE_CLASS_COLORS[value] || '';
}

export function usesClassificationColor(plot, enabled = true) {
  return enabled && plot?.classificationColorOptIn === true && plot?.colorMode === 'classification';
}

export function plotColors(plot, fallback = '#007a63', enabled = true) {
  const custom = plot?.manualColor || plot?.color || fallback;
  if (!usesClassificationColor(plot, enabled)) return { fill: custom, stroke: custom };
  const land = LAND_CLASS_COLORS[plot.landClass] || '';
  const feature = FEATURE_CLASS_COLORS[plot.featureClass] || '';
  const base = land || feature || custom;
  return { fill: base, stroke: feature || land || custom };
}

