// Synthetic insertion fixture for the Figma plugin message.
// This is sample data. It is not loaded by the plugin.
type SampleShape = {
  kind: 'rect' | 'ellipse' | 'line';
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number;
  color: string;
  stroke?: number;
};

type SampleLettering = {
  wording: string;
  family: string;
  bold: boolean;
  color: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

type SampleInsertMessage = {
  type: 'insert';
  svg: string;
  shapes: SampleShape[];
  lines: SampleLettering[];
  width: number;
  height: number;
  sourceId: string | null;
  name: string;
};

export const sampleInsertMessage: SampleInsertMessage = {
  type: 'insert',
  svg: '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">' +
    '<rect x="8" y="8" width="112" height="112" rx="16" fill="#141414"/>' +
    '<path d="M32 34 57 73 97 31" fill="none" stroke="#a765ff" stroke-width="12" stroke-linecap="round"/>' +
    '</svg>',
  shapes: [
    { kind: 'rect', x: 8, y: 8, width: 112, height: 112, radius: 16, color: '#141414' },
  ],
  lines: [
    {
      wording: 'Vectorly',
      family: 'Inter',
      bold: true,
      color: '#ffffff',
      x: 24,
      y: 90,
      width: 80,
      height: 18,
    },
  ],
  width: 128,
  height: 128,
  sourceId: null,
  name: 'Synthetic badge',
};
