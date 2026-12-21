# Vectorly

**Convert raster images into editable vectors in Figma.**

Select an image on the canvas or upload a file. Compare the trace with the original, then insert editable layers into your design or download an SVG. Image processing runs locally, with no API key required.

![Vectorly cover showing a pixelated mark converted into smooth vector curves](vectorly-cover.webp)

## Try it in Figma

1. Download or clone this repository and open a design file in **Figma Desktop**.
2. Run `npm install` and `npm run bundle` from the project directory.
3. In **Plugins**, open **Development** and choose **Import plugin from manifest**. Select [`manifest.json`](manifest.json).
4. Run **Vectorly Image to SVG** from the **Development** menu.
5. Select a layer with an image fill, or upload an image in the plugin.
6. Use **Original**, **Compare**, and **Vector** to inspect the trace. Choose **Insert vector** or **Download SVG**.

The bundle command builds `dist/ui.html`, a self-contained plugin interface. Open that generated file in a browser to preview tracing and export SVGs.

## Presets

| Preset | Use it for | How it traces |
| --- | --- | --- |
| Auto | A quick first pass | Uses the color distribution and edge density to choose a tracing approach. |
| Logo | Brand marks and icons | Traces separate color masks and preserves cutouts. |
| Logo + Text | Logos with isolated lettering | Traces the symbol separately and matches lettering against local glyphs. Review the spelling, font, and weight before inserting. |
| Illustration | Flat artwork with fills and fine outlines | Fits color regions, curves, and thin strokes separately where possible. |
| B/W | Ink drawings and monochrome marks | Separates the foreground using an adjustable brightness threshold. |

![Vectorly preset controls and examples for different artwork types](vectorly-presets.webp)

## How Vectorly builds editable artwork

A single illustration can contain broad fills, delicate outlines, and small geometric details. During development, I compared Vectorly's output with the source and Figma's built-in vectorization at the same zoom. The comparison exposed color fringes, rough contours, and thin lines breaking up. I changed the Illustration preset to sample colors from solid interiors and fit filled regions and fine strokes separately.

Vectorly also checks for simple geometry such as rectangles, ellipses, rings, and straight lines. When a shape can be reconstructed, it is inserted as a native Figma layer where supported. The remaining artwork is imported as vector paths. Logo + Text can insert reconstructed lettering as native text, with a correction step for recognition errors.

![Editable vector artwork in Figma with visible paths and nodes](vectorly-editable-vectors.webp)

<details>
<summary>More screenshots</summary>

![Raster artwork and the resulting vector paths](vectorly-tracing.webp)

![Vectorly artwork previewed at different sizes with SVG export](vectorly-svg-export.webp)

</details>

## Architecture

| File | Responsibility |
| --- | --- |
| [`manifest.json`](manifest.json) | Figma entry points and network permissions. |
| [`code.ts`](code.ts) | TypeScript integration with Figma. Reads the selected image and inserts vector, shape, and text layers. |
| [`code.js`](code.js) | Compiled Figma plugin entry point. |
| [`ui.html`](ui.html) | HTML and CSS template for the plugin interface. |
| [`ui.js`](ui.js) | Canvas pixel processing, controls, and the SVG preview and export workflow. |
| [`tracer.js`](tracer.js) | Preset routing, local contour fitting, and integration with VTracer. |
| [`bundle.cjs`](bundle.cjs) | Builds the single-file runtime with the embedded VTracer WebAssembly engine. |
| [`test-engines.cjs`](test-engines.cjs) | Exercises tracing and checks the resulting SVGs and Figma layer structure. |

## Build and test

```sh
npm install
npm run bundle
npm run build
npm test
```

Font recognition tests can depend on fonts installed locally. See [third-party notices](THIRD-PARTY-NOTICES.txt) for bundled dependencies and their licenses.

## Sample data

- [example-insert.ts](example-insert.ts) shows a synthetic Figma insertion message with an SVG path, a native shape, and editable text.
- [example-trace.cjs](example-trace.cjs) runs the bundled engine on a synthetic image with four presets. After bundling, run it with `node example-trace.cjs`.
