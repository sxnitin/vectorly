# Vectorly

Vectorly turns raster artwork into editable vector paths in Figma Design. Capture an image layer or drop in an image file, refine the trace, and insert it into your design or download it as an SVG. The plugin processes images locally.

## Run in Figma

1. Open a Figma Design file in the desktop app.
2. Choose **Plugins > Development > Import plugin from manifest** and select this folder's `manifest.json`.
3. Run **Vectorly Image to SVG** from **Plugins > Development**.
4. Select one layer with an image fill. Vectorly traces it automatically. You can also upload or drop in an image.
5. Use **Original**, **Compare**, and **Vector** to inspect the trace. Open **Advanced settings** for detail, smoothness, and palette controls.
6. Click **Insert vector** to add the result beside the canvas image, or in the center of the viewport for an upload. Click **Download SVG** to save a file.

The bundled `code.js` and `ui.html` are ready to import. To preview the tracer and download an SVG outside Figma, open `ui.html` in a browser.

## Choose a preset

- **Logo + Text** matches isolated lettering against local glyph samples before tracing the remaining symbol. Check spelling, font and weight in the editor.
- **Logo** makes separate masks for the dominant colors, preserving transparent cutouts. VTracer fits splines to the masks.
- **Illustration** recovers a palette from flat interiors and fits Bézier curves, round contours and centerline strokes. More varied artwork can use VTracer for broad color regions alongside the stroke fitter.
- **B/W** thresholds brightness and traces binary masks. Use the threshold control for light ink.
- **Auto** samples color distribution and edge density to choose logo, illustration or stacked color tracing. Choose Logo + Text explicitly to recognize text.

Vectorly checks connected regions for rectangles, rounded rectangles, ellipses, rings and straight lines before tracing the remaining artwork. Recognized shapes use native Figma layers and SVG primitives. Set smoothing to zero to bypass shape fitting.

Advanced settings show the active engine. Vectorly uses its local contour fitter when smoothing is off or WebAssembly is unavailable. No API key or network access is required.

## Build and test

Run npm install, npm run bundle, npm run build and npm test from the project directory. The bundle command refreshes the embedded WebAssembly and loader inside ui.html. Keep the third-party notices with the plugin.

The Figma bridge is in code.ts. The UI, worker and preset routing live in ui.html. The engine tests use synthetic images, rasterize the SVG output and check the Figma scene hierarchy with a test double. Font recognition tests depend on the fonts installed locally.
