export interface CityPalette {
  bgTop: string;
  bgBottom: string;
  fog: string;
  groundPlate: string;
  gridLine: string;
  plateBorder: string;
  districtSlab: string;
  districtEdge: string;
  walkway: string;
  claim: {
    supported: { body: string; emissive: string };
    disputed: { body: string; emissive: string };
    untested: { body: string; emissive: string };
    stale: { body: string; emissive: string };
  };
  paper: { body: string; rim: string };
  scar: { body: string; crack: string };
  success: { body: string; cap: string };
  experiment: { body: string; emissive: string };
  selection: string;
  hover: string;
  emissiveIntensity: number;
  hemiSky: string;
  hemiGround: string;
  dirWarm: string;
  dirCool: string;
}

export const CITY_THEMES: Record<'dark' | 'light', CityPalette> = {
  dark: {
    bgTop: '#0b1020',
    bgBottom: '#1a1f3d',
    fog: '#0f1430',
    groundPlate: '#141a35',
    gridLine: '#2c3566',
    plateBorder: '#6366f1',
    districtSlab: '#1b2244',
    districtEdge: '#3b4682',
    walkway: '#2c3566',
    claim: {
      supported: { body: '#34d399', emissive: '#10b981' },
      disputed: { body: '#fb7185', emissive: '#e11d48' },
      untested: { body: '#94a3b8', emissive: '#475569' },
      stale: { body: '#fbbf24', emissive: '#d97706' },
    },
    paper: { body: '#a5b4fc', rim: '#c7d2fe' },
    scar: { body: '#7c3aed', crack: '#e879f9' },
    success: { body: '#6ee7b7', cap: '#ffffff' },
    experiment: { body: '#38bdf8', emissive: '#0ea5e9' },
    selection: '#fde68a',
    hover: '#ffffff',
    emissiveIntensity: 0.25,
    hemiSky: '#c7d2fe',
    hemiGround: '#1e1b4b',
    dirWarm: '#ffe8c7',
    dirCool: '#93c5fd',
  },
  light: {
    bgTop: '#eef2ff',
    bgBottom: '#f8fafc',
    fog: '#e2e8f0',
    groundPlate: '#f1f5f9',
    gridLine: '#cbd5e1',
    plateBorder: '#6366f1',
    districtSlab: '#e2e8f0',
    districtEdge: '#94a3b8',
    walkway: '#cbd5e1',
    claim: {
      supported: { body: '#059669', emissive: '#059669' },
      disputed: { body: '#e11d48', emissive: '#e11d48' },
      untested: { body: '#64748b', emissive: '#64748b' },
      stale: { body: '#d97706', emissive: '#d97706' },
    },
    paper: { body: '#6366f1', rim: '#818cf8' },
    scar: { body: '#6d28d9', crack: '#c026d3' },
    success: { body: '#10b981', cap: '#ffffff' },
    experiment: { body: '#0284c7', emissive: '#0284c7' },
    selection: '#f59e0b',
    hover: '#ffffff',
    emissiveIntensity: 0.1,
    hemiSky: '#ffffff',
    hemiGround: '#cbd5e1',
    dirWarm: '#fff7ed',
    dirCool: '#bfdbfe',
  },
};
