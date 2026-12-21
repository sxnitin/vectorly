// Trace a synthetic badge with the actual bundled engine. No image files required.
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { Canvas } = require('@napi-rs/canvas');

const bundle = readFileSync(join(__dirname, 'dist', 'ui.html'), 'utf8');
const tracer = bundle.match(/<script id="tracer">([\s\S]*?)<\/script>/);
if (!tracer) throw new Error('Run npm run bundle to build the Vectorly engine.');

globalThis.OffscreenCanvas = Canvas;
new Function(tracer[1])();

const canvas = new Canvas(320, 180);
const context = canvas.getContext('2d');
context.fillStyle = '#fff';
context.fillRect(0, 0, canvas.width, canvas.height);
context.fillStyle = '#a765ff';
context.fillRect(48, 42, 88, 88);
context.fillStyle = '#222';
context.beginPath();
context.arc(222, 86, 44, 0, Math.PI * 2);
context.fill();

const data = context.getImageData(0, 0, canvas.width, canvas.height);
for (const preset of ['auto', 'logo', 'art', 'sketch']) {
  const result = globalThis.VectorlyEngine.trace(data, { preset, remove: true });
  console.log(JSON.stringify({
    preset,
    engine: result.engine,
    shapes: result.shapes.length,
    paths: result.paths,
    characters: result.svg.length,
  }));
}
