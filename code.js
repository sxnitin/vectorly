"use strict";
const maxCaptureDimension = 2048;
const maxSvgLength = 12000000;
figma.showUI(__html__, { width: 320, height: 492, themeColors: true, title: 'Vectorly' });
function selectedImage() {
    const selection = figma.currentPage.selection;
    if (selection.length !== 1)
        return;
    const layer = selection[0];
    if (!('fills' in layer) || layer.fills === figma.mixed)
        return;
    if (layer.fills.some(fill => fill.type === 'IMAGE' && fill.visible !== false && fill.imageHash)) {
        return layer;
    }
}
let ready = false;
let selectionVersion = 0;
let selectedKey;
let insertedId;
async function updateSelection() {
    if (!ready)
        return;
    const page = figma.currentPage;
    if (page.selection.length === 1 && page.selection[0].id === insertedId)
        return;
    const layer = selectedImage();
    const key = page.id + '/' + (layer?.id ?? '');
    if (key === selectedKey)
        return;
    selectedKey = key;
    const version = ++selectionVersion;
    if (!layer) {
        figma.ui.postMessage({ type: 'selection', version });
        return;
    }
    figma.ui.postMessage({ type: 'selection', version, sourceId: layer.id, name: layer.name });
    try {
        const bounds = layer.absoluteBoundingBox;
        if (!bounds || bounds.width <= 0 || bounds.height <= 0) {
            throw new Error('The selected image has no visible bounds.');
        }
        const scale = Math.min(2, maxCaptureDimension / Math.max(bounds.width, bounds.height));
        const bytes = await layer.exportAsync({ format: 'PNG', constraint: { type: 'SCALE', value: scale } });
        if (version !== selectionVersion)
            return;
        // When the layer is already at its native resolution, let the illustration
        // fitter interpolate the displayed 1x raster instead of tracing export halos.
        let nativeBytes;
        if (scale === 2 && 'fills' in layer && layer.fills !== figma.mixed && layer.fills.length === 1) {
            const fill = layer.fills[0];
            if (fill.type === 'IMAGE' && fill.imageHash) {
                const size = await figma.getImageByHash(fill.imageHash)?.getSizeAsync().catch(() => null);
                if (size && size.width === bounds.width && size.height === bounds.height) {
                    nativeBytes = await layer.exportAsync({ format: 'PNG', constraint: { type: 'SCALE', value: 1 } }).catch(() => undefined);
                }
            }
        }
        if (version !== selectionVersion)
            return;
        figma.ui.postMessage({
            type: 'image', version, bytes, nativeBytes, sourceId: layer.id, name: layer.name,
            width: bounds.width, height: bounds.height,
        });
    }
    catch (error) {
        if (version !== selectionVersion)
            return;
        figma.ui.postMessage({
            type: 'capture-error',
            version,
            message: error instanceof Error ? error.message : 'Could not read the selected image.',
        });
    }
}
const sampleCharacters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const extraFonts = ['Roboto', 'Poppins', 'Sora', 'Playfair Display', 'Montserrat'];
// Render with Figma's font library even when the browser cannot see the font.
async function renderFont(font, wording) {
    await figma.loadFontAsync(font);
    const sample = figma.createText();
    try {
        sample.x = -50000;
        sample.y = -50000;
        sample.fontName = font;
        sample.fontSize = wording ? 96 : 48;
        sample.textAutoResize = 'WIDTH_AND_HEIGHT';
        sample.lineHeight = { unit: 'PIXELS', value: wording ? 144 : 80 };
        sample.textAlignHorizontal = 'CENTER';
        sample.characters = wording || sampleCharacters.split('').join('\n');
        if (wording) {
            return await sample.exportAsync({ format: 'PNG' });
        }
        return await sample.exportAsync({ format: 'PNG', useAbsoluteBounds: true });
    }
    finally {
        sample.remove();
    }
}
async function sendFontSamples() {
    const samples = [];
    for (const family of extraFonts) {
        for (const style of ['Regular', 'Bold']) {
            try {
                const bytes = await renderFont({ family, style });
                samples.push({ family, bold: style === 'Bold', bytes });
            }
            catch {
                // Some Figma installations have only a subset of the requested styles.
            }
        }
    }
    figma.ui.postMessage({ type: 'samples', samples, characters: sampleCharacters });
}
async function resolveFont(line) {
    const style = line.bold ? 'Bold' : 'Regular';
    const font = { family: line.family, style };
    try {
        await figma.loadFontAsync(font);
        return font;
    }
    catch {
        const fallback = { family: 'Inter', style };
        await figma.loadFontAsync(fallback);
        return fallback;
    }
}
function addLettering(frame, line, font, sx, sy) {
    const node = figma.createText();
    frame.appendChild(node);
    node.fontName = font;
    node.textAutoResize = 'WIDTH_AND_HEIGHT';
    node.fontSize = Math.max(1, line.height * sy);
    node.characters = line.wording;
    node.name = line.wording;
    const rgb = parseInt(line.color.slice(1), 16);
    node.fills = [{ type: 'SOLID', color: {
                r: (rgb >> 16) / 255, g: ((rgb >> 8) & 255) / 255, b: (rgb & 255) / 255
            } }];
    // Align the actual ink bounds, accounting for font ascenders and side bearings.
    const ink = node.absoluteRenderBounds;
    if (ink && ink.height > 0)
        node.fontSize = Math.max(1, node.fontSize * line.height * sy / ink.height);
    const fitted = node.absoluteRenderBounds;
    const gaps = Array.from(line.wording).length - 1;
    if (fitted && gaps > 0) {
        node.letterSpacing = { unit: 'PIXELS', value: (line.width * sx - fitted.width) / gaps };
    }
    const bounds = node.absoluteRenderBounds;
    node.x = line.x * sx - (bounds ? bounds.x - node.absoluteTransform[0][2] : 0);
    node.y = line.y * sy - (bounds ? bounds.y - node.absoluteTransform[1][2] : 0);
}
// Rebuild only detected primitives. Remaining paths retain their SVG geometry.
function reconstruct(frame, shapes, w, h) {
    const sx = frame.width / w, sy = frame.height / h;
    const residual = [...frame.children];
    for (const s of shapes) {
        const rgb = parseInt(s.color.slice(1), 16);
        const paint = { type: 'SOLID', color: { r: (rgb >> 16) / 255, g: ((rgb >> 8) & 255) / 255, b: (rgb & 255) / 255 } };
        if (s.kind === 'rect' && !s.radius && !s.x && !s.y && s.width === w && s.height === h) {
            frame.fills = [paint];
            continue;
        }
        const x = s.x * sx, y = s.y * sy, width = s.width * sx, height = s.height * sy;
        if (s.kind === 'line') {
            const line = figma.createLine();
            frame.appendChild(line);
            const vertical = s.height > s.width;
            line.resize(vertical ? height : width, 0);
            line.strokes = [paint];
            line.strokeWeight = vertical ? width : height;
            line.strokeCap = 'NONE';
            line.relativeTransform = vertical ? [[0, -1, x + width / 2], [1, 0, y]] : [[1, 0, x], [0, 1, y + height / 2]];
            line.name = 'Line';
            continue;
        }
        const node = s.kind === 'ellipse' ? figma.createEllipse() : figma.createRectangle();
        frame.appendChild(node);
        node.resize(width, height);
        node.x = x;
        node.y = y;
        node.fills = s.stroke ? [] : [paint];
        if (s.stroke) {
            node.strokes = [paint];
            node.strokeAlign = 'INSIDE';
            node.strokeWeight = s.stroke * Math.min(sx, sy);
        }
        if (node.type === 'RECTANGLE') {
            node.cornerRadius = s.radius * Math.min(sx, sy);
            node.name = s.radius ? 'Rounded rectangle' : 'Rectangle';
        }
        else
            node.name = s.stroke ? 'Ring' : Math.abs(width - height) < .5 ? 'Circle' : 'Ellipse';
    }
    // Preserve paint order without inferring parentage from bounding boxes.
    for (const child of residual)
        frame.appendChild(child);
}
async function insert(message) {
    const { svg, sourceId, name, lines = [], width, height } = message;
    if (typeof svg !== 'string' || !svg.startsWith('<svg ') || svg.length > maxSvgLength) {
        throw new Error('The SVG is too large or invalid. Try reducing detail or resolution.');
    }
    const page = figma.currentPage;
    const fonts = await Promise.all(lines.map(resolveFont));
    const source = sourceId ? await figma.getNodeByIdAsync(sourceId) : null;
    if (figma.currentPage.id !== page.id)
        throw new Error('The page changed. Try inserting again.');
    let sourcePage = source;
    while (sourcePage && sourcePage.type !== 'PAGE')
        sourcePage = sourcePage.parent;
    const bounds = sourcePage?.id === page.id && source && 'absoluteBoundingBox' in source
        ? source.absoluteBoundingBox
        : null;
    const shapes = message.shapes || [];
    const vector = shapes.length && !svg.includes('<path ') ? figma.createFrame() :
        figma.createNodeFromSvg(shapes.length ? svg.replace(/<(?:rect|ellipse|line) [^>]*\/>/g, '') : svg);
    try {
        if (shapes.length && !svg.includes('<path ')) {
            const size = svg.match(/width="([\d.]+)" height="([\d.]+)"/);
            vector.resize(size ? Number(size[1]) : width, size ? Number(size[2]) : height);
        }
        vector.fills = [];
        if (shapes.length)
            reconstruct(vector, shapes, width, height);
        if (lines.length) {
            const clip = vector.clipsContent;
            vector.clipsContent = false;
            lines.forEach((line, index) => {
                addLettering(vector, line, fonts[index], vector.width / width, vector.height / height);
            });
            vector.clipsContent = clip;
        }
    }
    catch (error) {
        vector.remove();
        throw error;
    }
    vector.name = (name || 'Image').replace(/\.(png|jpe?g|webp|gif|avif|bmp|ico)$/i, '') + ' · Vector';
    vector.x = bounds ? bounds.x + bounds.width + 40 : figma.viewport.center.x - vector.width / 2;
    vector.y = bounds ? bounds.y : figma.viewport.center.y - vector.height / 2;
    insertedId = vector.id;
    page.selection = [vector];
    figma.viewport.scrollAndZoomIntoView([vector]);
    const fallback = fonts.some((font, index) => font.family !== lines[index].family);
    figma.ui.postMessage({ type: 'inserted', fallback });
}
figma.on('selectionchange', updateSelection);
figma.on('currentpagechange', updateSelection);
figma.ui.onmessage = async (message) => {
    if (message.type === 'samples') {
        await sendFontSamples();
        return;
    }
    if (message.type === 'font-preview') {
        const images = await Promise.all(message.lines.map(async (line) => {
            if (!extraFonts.includes(line.family))
                return null;
            const font = { family: line.family, style: line.bold ? 'Bold' : 'Regular' };
            return renderFont(font, line.wording).catch(() => null);
        }));
        figma.ui.postMessage({ type: 'font-preview', id: message.id, images });
        return;
    }
    if (message.type === 'ready') {
        ready = true;
        selectedKey = undefined;
        await updateSelection();
    }
    if (message.type === 'insert') {
        try {
            await insert(message);
        }
        catch (error) {
            figma.ui.postMessage({
                type: 'error',
                message: error instanceof Error ? error.message : 'Could not insert the vector.',
            });
        }
    }
};
