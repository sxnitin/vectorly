const fs = require('node:fs');
const path = require('node:path');
const pkg = path.dirname(require.resolve('@visioncortex/vtracer'));
if (require(path.join(pkg, 'package.json')).version !== '1.0.0') throw Error('Unexpected VTracer build');
const binary = fs.readFileSync(path.join(pkg, 'pkg/vtracer_wasm_bg.wasm')).toString('base64');
const glue = fs.readFileSync(path.join(pkg, 'pkg/vtracer_wasm.js'),'utf8').split('const wasmPath =')[0]
  .replace(/^exports\..*$/gm, '');
if (glue.includes('</script')) throw Error('Invalid tracer template');
const bundled = `/* vtracer:start */
// @visioncortex/vtracer 1.0.0, Apache-2.0. Adapted for offline use by bundle.cjs.
function createVTracer() {
${glue}
const bytes = Uint8Array.from(atob('${binary}'), c => c.charCodeAt(0));
const wasm = new WebAssembly.Instance(new WebAssembly.Module(bytes), __wbg_get_imports()).exports;
wasm.__wbindgen_start();
return vectorize_rgba;
}
/* vtracer:end */`;
const template = fs.readFileSync('ui.html', 'utf8');
const tracer = fs.readFileSync('tracer.js', 'utf8');
const ui = fs.readFileSync('ui.js', 'utf8');

if (!tracer.includes('/* VECTORLY_WASM */') ||
    !template.includes('<!-- VECTORLY_TRACER -->') ||
    !template.includes('<!-- VECTORLY_UI -->')) {
  throw Error('Missing plugin bundle placeholder');
}

const html = template
  .replace('<!-- VECTORLY_TRACER -->', () => tracer.replace('/* VECTORLY_WASM */', () => bundled))
  .replace('<!-- VECTORLY_UI -->', () => ui);

fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/ui.html', html);
