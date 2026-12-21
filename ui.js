
'use strict';

const $ = id => document.getElementById(id);
const standalone = parent === window;
const presets = {
  text: { detail: 85, smooth: 88, colors: '8', remove: true, preserve: true, despeckle: true, resolution: '1200' },
  auto: { detail: 80, smooth: 85, colors: '16', remove: true, preserve: true, despeckle: true },
  logo: { detail: 85, smooth: 75, colors: '8', remove: true, preserve: true, despeckle: true },
  art: { detail: 96, smooth: 72, colors: '48', remove: false, preserve: true, despeckle: false, resolution: '2048' },
  sketch: { detail: 90, smooth: 65, colors: 'mono', remove: true, preserve: true, despeckle: false }
};

let source = null;
let result = null;
let view = 'vector';
let selectionVersion = null;
let inputVersion = 0;
let traceVersion = 0;
let pendingTrace;
let worker;
let tracing = false;
let inserting = false;

function post(message) {
  parent.postMessage({ pluginMessage: message }, '*');
}

function showStatus(text = '', error = false) {
  $('status').textContent = text;
  $('status').hidden = !text;
  $('status').classList.toggle('error', error);
}

function renderPreview() {
  const activeView = result ? view : 'original';
  const comparing = activeView === 'compare';
  const split = Number($('comparison').value);
  $('views').hidden = !source;
  $('empty').hidden = !!source;
  $('comparison').hidden = !comparing;
  $('split').hidden = !comparing;
  $('split').style.left = split + '%';
  $('rasterArt').hidden = !source || activeView === 'vector';
  $('rasterArt').style.clipPath = comparing ? 'inset(0 ' + (100 - split) + '% 0 0)' : '';
  $('vectorArt').hidden = !result || activeView === 'original';
  for (const button of $('views').querySelectorAll('button')) {
    button.disabled = button.dataset.view !== 'original' && !result;
    button.setAttribute('aria-pressed', String(button.dataset.view === activeView));
  }
}

function renderActions() {
  $('primary').textContent = tracing ? 'Tracing…' : inserting ? 'Inserting…'
    : source && !result ? 'Retry trace' : 'Insert vector';
  $('primary').disabled = !source || tracing || inserting;
  $('export').disabled = !result || tracing;
}

function clearResult() {
  if (result?.previewUrl) URL.revokeObjectURL(result.previewUrl);
  if (result) URL.revokeObjectURL(result.url);
  result = null;
  $('vectorImg').removeAttribute('src');
  $('stats').hidden = true;
}

function stopTrace() {
  $('lineEditors').replaceChildren();
  traceVersion++;
  clearTimeout(pendingTrace);
  worker?.terminate();
  worker = null;
  tracing = false;
  $('progress').hidden = true;
}

function clearSource() {
  inputVersion++;
  stopTrace();
  clearResult();
  if (source) URL.revokeObjectURL(source.url);
  source = null;
  $('rasterImg').removeAttribute('src');
  renderPreview();
  renderActions();
}

function refreshSettings() {
  $('textSettings').hidden = !$('text').checked;
  for (const id of ['detail', 'smooth', 'threshold', 'tolerance']) {
    $(id + 'Value').textContent = $(id).value;
  }
  $('toleranceRow').hidden = !$('remove').checked;
  $('thresholdRow').hidden = $('colors').value !== 'mono';
}

function scheduleTrace() {
  refreshSettings();
  if (!source) return;
  stopTrace();
  clearResult();
  tracing = true;
  renderPreview();
  renderActions();
  showStatus();
  pendingTrace = setTimeout(trace, 180);
}

let activePreset = $('preset').value;
let illustrationActive = false;
let previousResolution = $('resolution').value;
$('preset').onchange = () => {
  if (illustrationActive && $('resolution').value === '2048') $('resolution').value = previousResolution;
  activePreset = $('preset').value;
  illustrationActive = activePreset === 'art';
  if (illustrationActive) previousResolution = $('resolution').value;
  $('text').checked = activePreset === 'text';
  for (const [id, value] of Object.entries(presets[$('preset').value])) {
    if (typeof value === 'boolean') $(id).checked = value;
    else $(id).value = value;
  }
  scheduleTrace();
};

for (const id of ['detail', 'smooth', 'colors', 'preserve', 'despeckle', 'remove', 'text']) {
  $(id).addEventListener('input', () => {
    $('preset').value = 'custom';
    scheduleTrace();
  });
}
for (const id of ['resolution', 'threshold', 'tolerance']) $(id).addEventListener('input', scheduleTrace);

$('views').onclick = event => {
  const button = event.target.closest('[data-view]');
  if (!button || button.disabled) return;
  view = button.dataset.view;
  renderPreview();
};
$('comparison').oninput = renderPreview;

async function loadImage(blob, name, metadata = {}) {
  const version = ++inputVersion;
  const url = URL.createObjectURL(blob);
  try {
    if (/\.svgz?$/i.test(name) || blob.type === 'image/svg+xml') {
      throw Error('Choose a raster image such as PNG, JPEG or WebP.');
    }
    if (blob.size > 40 * 1024 * 1024) throw Error('Choose an image under 40 MB.');
    const image = new Image();
    image.src = url;
    await image.decode();
    if (version !== inputVersion) {
      URL.revokeObjectURL(url);
      return;
    }
    const { naturalWidth: width, naturalHeight: height } = image;
    if (!width || !height || width * height > 80_000_000) throw Error('Choose an image under 80 megapixels.');

    source = {
      image, url, name, edits: [], nativeBytes: metadata.nativeBytes,
      sourceId: metadata.sourceId ?? null,
      outW: Math.max(1, Math.round(metadata.width ?? width)),
      outH: Math.max(1, Math.round(metadata.height ?? height))
    };
    $('rasterImg').src = url;
    $('sourceName').textContent = name;
    $('sourceInfo').textContent = source.outW + ' × ' + source.outH + (source.sourceId ? ' · Canvas selection' : ' px');
    view = 'vector';
    $('comparison').value = 50;
    trace();
  } catch (error) {
    URL.revokeObjectURL(url);
    if (version === inputVersion) {
      $('emptyTitle').textContent = 'Image unavailable';
      showStatus(error.message || 'Could not open this image.', true);
    }
  }
}

function openFile(file) {
  if (!file) return;
  selectionVersion = null;
  clearSource();
  $('sourceName').textContent = file.name;
  $('sourceInfo').textContent = '';
  $('emptyTitle').textContent = 'Opening image…';
  showStatus();
  void loadImage(file, file.name);
}

$('upload').onclick = () => $('file').click();
$('file').onchange = event => {
  openFile(event.target.files[0]);
  event.target.value = '';
};
$('stage').ondragover = event => {
  event.preventDefault();
  $('stage').classList.add('dragging');
};
$('stage').ondragleave = () => $('stage').classList.remove('dragging');
$('stage').ondrop = event => {
  event.preventDefault();
  $('stage').classList.remove('dragging');
  openFile(event.dataTransfer.files[0]);
};

const extraFonts = VectorlyEngine.extraFonts;
let fontSamples;
let receiveSamples;
function getFontSamples() {
  if (standalone) return [];
  if (!fontSamples) {
    fontSamples = new Promise(resolve => {
      receiveSamples = resolve;
      post({ type: 'samples' });
      setTimeout(() => resolve([]), 12000);
    });
  }
  return fontSamples;
}

async function decodeSample(sample, characters) {
  const bitmap = await createImageBitmap(new Blob([new Uint8Array(sample.bytes)], { type: 'image/png' }));
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  const alphabet = [];
  const height = canvas.height / characters.length;
  for (let i = 0; i < characters.length; i++) {
    const image = ctx.getImageData(0, Math.round(i * height), canvas.width, Math.floor(height));
    const glyph = VectorlyEngine.template(image, characters[i], sample.family, sample.bold);
    if (glyph) alphabet.push(glyph);
  }
  return alphabet;
}

let previewTimer;
function previewFonts(current, output, lines) {
  clearTimeout(previewTimer);
  if (standalone || !lines.some(line => extraFonts.includes(line.family))) return;
  previewTimer = setTimeout(() => {
    if (result !== current) return;
    current.previewId = ++previewVersion;
    current.output = output;
    post({ type: 'font-preview', id: current.previewId, lines });
  }, 180);
}

let previewVersion = 0;
async function displayFonts(message) {
  const current = result;
  if (!current || current.previewId !== message.id) return;
  const layers = await Promise.all(current.lines.map(async (line, index) => {
    const bytes = message.images[index];
    if (!bytes) return svgLettering(line);
    const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }));
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bitmap, 0, 0);
    bitmap.close();
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const box = VectorlyEngine.bounds(pixels);
    if (!box) return svgLettering(line);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = line.color;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const crop = document.createElement('canvas');
    crop.width = box.width;
    crop.height = box.height;
    crop.getContext('2d').drawImage(canvas, -box.x, -box.y);
    return '<image x="' + line.x + '" y="' + line.y + '" width="' + line.width +
      '" height="' + line.height + '" preserveAspectRatio="none" href="' + crop.toDataURL() + '"/>';
  }));
  if (result !== current) return;
  const svg = current.output.svg.replace('</svg>', () => layers.join('') + '</svg>');
  current.previewUrl = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  $('vectorImg').src = current.previewUrl;
}

function svgLettering(line) {
  const ctx = document.createElement('canvas').getContext('2d');
  const weight = line.bold ? 700 : 400;
  ctx.font = weight + ' 100px "' + line.family + '"';
  const m = ctx.measureText(line.wording);
  const sx = line.width / Math.max(1, m.actualBoundingBoxLeft + m.actualBoundingBoxRight);
  const sy = line.height / Math.max(1, m.actualBoundingBoxAscent + m.actualBoundingBoxDescent);
  const transform = 'translate(' + line.x + ' ' + line.y + ') scale(' + sx + ' ' + sy + ')';
  const text = line.wording.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  return '<text xml:space="preserve" transform="' + transform + '" x="' + m.actualBoundingBoxLeft +
    '" y="' + m.actualBoundingBoxAscent + '" font-family="' + line.family + '" font-weight="' +
    weight + '" font-size="100" fill="' + line.color + '">' + text + '</text>';
}

function updateArtwork(output, lines) {
  clearResult();
  const svg = output.svg.replace('</svg>', () => lines.map(svgLettering).join('') + '</svg>');
  const blob = new Blob([svg], { type: 'image/svg+xml' });
  result = { svg: output.svg, shapes: output.shapes, lines, width: output.width, height: output.height, url: URL.createObjectURL(blob) };
  $('vectorImg').src = result.url;
  previewFonts(result, output, lines);
  $('stats').textContent = output.engine + ' / ' + (output.shapes.length ? output.shapes.length + ' shapes / ' : '') + output.paths + ' paths / ' + lines.length + ' text layers / ' + (blob.size / 1024).toFixed(1) + ' KB';
  $('stats').hidden = false;
  renderPreview();
  renderActions();
}

function editLettering(output) {
  const lines = output.lines.map(line => {
    const previous = source.edits.find(edit =>
      Math.abs(edit.x - line.x / output.width) < .025 && Math.abs(edit.y - line.y / output.height) < .025);
    return { ...line, ...previous?.values };
  });
  $('lineEditors').replaceChildren();
  $('textReport').textContent = lines.length
    ? 'Check the spelling before inserting. Each line is editable.'
    : 'No separate lettering detected. The artwork was traced as paths.';
  lines.forEach((line, index) => {
    const controls = $('lineTemplate').content.cloneNode(true);
    const field = controls.querySelector('input[type=text]');
    const family = controls.querySelector('select');
    const bold = controls.querySelector('input[type=checkbox]');
    field.value = line.wording;
    family.value = line.family;
    bold.checked = line.bold;
    const update = () => {
      const edit = { wording: field.value.trim() || output.lines[index].wording, family: family.value, bold: bold.checked };
      source.edits = lines.map((item, i) => ({
        x: item.x / output.width, y: item.y / output.height,
        values: i === index ? edit : { wording: item.wording, family: item.family, bold: item.bold }
      }));
      Object.assign(line, edit);
      updateArtwork(output, lines);
    };
    field.oninput = family.onchange = bold.onchange = update;
    field.onblur = () => { field.value = line.wording; };
    $('lineEditors').append(controls);
  });
  updateArtwork(output, lines);
}

function traceOptions() {
  return {
    preset: (activePreset === 'text' && !$('text').checked) || (activePreset === 'sketch' && $('colors').value !== 'mono') ? 'custom' : activePreset,
    detail: Number($('detail').value),
    smooth: Number($('smooth').value),
    colors: Number($('colors').value),
    mono: $('colors').value === 'mono',
    remove: $('remove').checked,
    text: $('text').checked,
    preserve: $('preserve').checked,
    despeckle: $('despeckle').checked,
    threshold: Number($('threshold').value),
    backgroundTolerance: Number($('tolerance').value),
    outputWidth: source.outW,
    outputHeight: source.outH
  };
}

async function trace() {
  if (!source) return;
  stopTrace();
  clearResult();
  const version = traceVersion;
  $('textReport').textContent = 'Checking lettering...';
  tracing = true;
  renderPreview();
  renderActions();
  showStatus();
  $('progress').value = 0;
  $('progress').hidden = false;

  function finish(output) {
    if (version !== traceVersion) return;
    stopTrace();
    editLettering(output);
  }

  function fail(message) {
    if (version !== traceVersion) return;
    stopTrace();
    $('textReport').textContent = '';
    showStatus(message, true);
    renderActions();
  }

  try {
    let { image } = source;
    if (activePreset==='art' && source.nativeBytes) {
      const url=URL.createObjectURL(new Blob([source.nativeBytes],{type:'image/png'}));
      try {
        const native=new Image();
        native.src=url;
        await native.decode();
        image=native;
      } catch { /* The original capture is still available. */ }
      finally { URL.revokeObjectURL(url); }
      if (version!==traceVersion) return;
    }
    const limit = Number($('resolution').value);
    const scale = Math.min(image!==source.image ? 2 : 1, limit / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.imageSmoothingQuality = scale>1 ? 'low' : 'high';
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    const options = traceOptions();
    if (options.text) {
      options.samples = await getFontSamples();
      if (version !== traceVersion) return;
    }

    function fallback() {
      worker?.terminate();
      worker = null;
      setTimeout(() => {
        if (version !== traceVersion) return;
        try {
          finish(VectorlyEngine.trace(pixels, options, value => { $('progress').value = value; }));
        } catch (error) {
          fail(error.message);
        }
      }, 0);
    }

    const workerCode = document.getElementById('tracer').textContent + '\n' + workerTrace.toString() + '\nworkerTrace();';
    const workerUrl = URL.createObjectURL(new Blob([workerCode], { type: 'text/javascript' }));
    try {
      worker = new Worker(workerUrl);
      worker.onmessage = ({ data }) => {
        if (version !== traceVersion) return;
        if (data.type === 'progress') $('progress').value = data.value;
        if (data.type === 'needs-canvas') fallback();
        if (data.type === 'done') finish(data.output);
        if (data.type === 'error') fail(data.message);
      };
      worker.onerror = event => {
        event.preventDefault();
        if (version === traceVersion) fallback();
      };
      worker.postMessage({ pixels, options });
    } catch {
      fallback();
    } finally {
      URL.revokeObjectURL(workerUrl);
    }
  } catch (error) {
    fail(error.message);
  }
}

function workerTrace() {
  self.onmessage = ({ data }) => {
    try {
      if (data.options.text && typeof OffscreenCanvas !== 'function') {
        postMessage({ type: 'needs-canvas' });
        return;
      }
      const output = VectorlyEngine.trace(data.pixels, data.options, value => postMessage({ type: 'progress', value }));
      postMessage({ type: 'done', output });
    } catch (error) {
      postMessage({ type: 'error', message: error.message });
    }
  };
}

$('export').onclick = () => {
  if (!result) return;
  const link = document.createElement('a');
  link.href = result.url;
  link.download = source.name.replace(/\.[^.]+$/, '') + '.svg';
  document.body.append(link);
  link.click();
  link.remove();
};

$('primary').onclick = () => {
  if (!result) {
    trace();
    return;
  }
  inserting = true;
  renderActions();
  post({ type: 'insert', shapes: result.shapes, svg: result.svg, lines: result.lines, width: result.width, height: result.height, sourceId: source.sourceId, name: source.name });
};

window.addEventListener('message', event => {
  if (standalone || (event.source !== parent && event.source !== parent.parent && event.source !== top)) return;
  const message = event.data?.pluginMessage;
  if (!message) return;

  if (message.type === 'samples') {
    Promise.allSettled(message.samples.map(sample => decodeSample(sample, message.characters)))
      .then(results => receiveSamples?.(results.filter(r => r.status === 'fulfilled' && r.value.length).map(r => r.value)));
    return;
  }
  if (message.type === 'font-preview') {
    displayFonts(message).catch(() => showStatus('Using the browser font preview.'));
    return;
  }
  if (message.type === 'selection') {
    selectionVersion = message.version;
    if (!message.sourceId && source && !source.sourceId) return;
    clearSource();
    $('sourceName').textContent = message.name ?? 'No image selected';
    $('sourceInfo').textContent = '';
    $('emptyTitle').textContent = message.sourceId ? 'Reading canvas image…' : 'Select an image on the canvas';
    showStatus();
  }
  if (message.type === 'image' && message.version === selectionVersion) {
    void loadImage(new Blob([new Uint8Array(message.bytes)], { type: 'image/png' }), message.name, message);
  }
  if (message.type === 'capture-error' && message.version === selectionVersion) {
    $('emptyTitle').textContent = 'Image unavailable';
    showStatus(message.message, true);
  }
  if (message.type === 'inserted' || message.type === 'error') {
    inserting = false;
    renderActions();
    const inserted = message.fallback ? 'Inserted with Inter for unavailable fonts.' : 'Vector inserted';
    showStatus(message.type === 'inserted' ? inserted : message.message, message.type === 'error');
  }
});

refreshSettings();
if (standalone) {
  $('emptyTitle').textContent = 'Drop an image or choose Upload image';
  $('primary').hidden = true;
} else {
  post({ type: 'ready' });
}
