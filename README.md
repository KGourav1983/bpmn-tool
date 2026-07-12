# BPMN Studio (built on bpmn-js)

A BPMN 2.0 diagram editor. The diagramming engine is the real **bpmn-js
v18.16.0** toolkit (bpmn.io / Camunda, MIT licensed) — this app is a thin
shell around it: a custom toolbar, a lightweight properties panel, file
save/open, and export, wired to bpmn-js's public APIs. The palette,
context-pad drag-to-connect, direct-edit labeling, move/resize, undo/redo,
copy/paste, and keyboard shortcuts are all bpmn-js's own battle-tested
features — none of that is reimplemented here.

## Quick start

Everything is static files; open it through a local web server (bpmn-js is
loaded as a module-ish bundle and browsers block some of this over `file://`):

```bash
cd bpmn-editor
python3 -m http.server 8000
# then visit http://localhost:8000
```

## Fully offline

Every dependency is vendored locally under `vendor/` — the bpmn-js engine,
its stylesheets, its icon font, and jsPDF (used for PDF export). Nothing is
fetched from a CDN. Once the files are on disk, `python3 -m http.server`
(or any static server) is all you need — no internet connection required
at any point, including for New/Open/Save/Export/Print.

## Project structure

```
bpmn-editor/
├── index.html                       Page shell + loads the vendored bundles
├── styles.css                       App chrome only (toolbar/sidebar/status bar/dark mode)
├── app.js                           Wires the toolbar/properties panel to bpmn-js's APIs
├── vendor/
│   ├── bpmn-js/
│   │   ├── bpmn-modeler.js           bpmn-js v18.16.0 production UMD bundle (unmodified)
│   │   ├── bpmn-js.css, diagram-js.css   bpmn-js's own stylesheets (unmodified)
│   │   ├── bpmn-font-embedded.css    Icon font for the palette/context-pad (unmodified)
│   │   └── LICENSE                   bpmn-js's MIT license + watermark clause
│   └── jspdf/
│       ├── jspdf.umd.min.js          jsPDF v2.5.1 UMD bundle (unmodified), used for PDF export
│       └── LICENSE
└── README.md
```

`vendor/bpmn-js/*` and `vendor/jspdf/*` are exactly the files published in
each package's npm `dist/` folder — nothing there has been patched or altered.

## What bpmn-js gives you out of the box

- **Palette** (left side of the canvas): every BPMN 2.0 element - events,
  tasks, gateways, data objects, groups, pools/lanes.
- **Context pad**: select a shape, a small pad of icons appears next to it.
  Drag from its connect handle to another shape to draw a sequence flow
  live - the same interaction bpmn-js has shipped for years.
- **Direct editing**: double-click any shape or connector to rename it.
- **Move / resize / bendpoints**, multi-select (shift-click or rubber-band).
- **Undo/redo, copy/cut/paste/duplicate, delete** - native `commandStack`
  and `copyPaste` modules. Note: duplicate and paste attach the copy to
  your cursor for interactive placement (exactly like dragging a palette
  item) rather than dropping it in place instantly - click where you want
  it, or press Escape to cancel. The app shows a hint bubble while this is
  active.
- **Snap-to-grid** while dragging (bpmn-js's `grid-snapping` module). The
  visible grid lines are a CSS background this app adds for visual
  reference; the actual snapping logic is bpmn-js's own.
- **Keyboard shortcuts**: Ctrl/Cmd+Z/Y, C/X/V, D, A, Delete, scroll-to-pan,
  Ctrl+scroll-to-zoom, all bound natively once you've clicked the canvas
  once (click gives it focus, same as any bpmn-js app).

## What this app adds on top

- **Toolbar**: New / Open / Save (.bpmn XML) / Undo / Redo / Cut / Copy /
  Paste / Duplicate / Delete / Zoom / Export PNG / Export SVG / Export PDF
  / Print / dark chrome toggle / grid visibility toggle - buttons wired to
  bpmn-js's `editorActions`, `canvas`, `saveXML`, and `saveSVG` services.
- **Properties panel**: Name, Description (stored as a real
  `bpmn:documentation` element), ID (read-only), fill/border color - via
  `modeling.updateLabel`, `modeling.updateModdleProperties`, and
  `modeling.setColor`, all standard bpmn-js modeling APIs.
- **Persistence**: Save/Open as standards-compliant `.bpmn` (BPMN 2.0 XML) -
  openable in Camunda Modeler or any other BPMN 2.0 tool, not just this
  app. Autosaves the XML to `localStorage` every 15 seconds.
- **Export**: PNG and PDF are rasterized from bpmn-js's own `saveSVG()`
  output; SVG is bpmn-js's output downloaded directly; Print opens a
  print-formatted view of the same SVG.

## A license condition to know about

bpmn-js is MIT licensed with one added condition: the small "bpmn.io"
watermark it draws in the bottom-right of the canvas **must stay visible
and un-obscured**. This app's CSS deliberately never hides or covers
`.bjs-powered-by` - don't remove that in your own modifications without
checking the license in `vendor/bpmn-js/LICENSE` first.

## Keyboard shortcuts

| Shortcut | Action |
|---|---|
| Ctrl/Cmd + Z / Shift+Z | Undo / Redo |
| Ctrl/Cmd + C / X / V | Copy / Cut / Paste |
| Ctrl/Cmd + D | Duplicate selection (click to place) |
| Ctrl/Cmd + A | Select all |
| Delete / Backspace | Delete selection |
| Ctrl/Cmd + S / O | Save / Open .bpmn file |
| Scroll / Ctrl+Scroll | Pan / Zoom |
| Double-click a shape | Edit its label |
| Drag from a shape's context pad | Draw a connection |

## Extending

Since the engine is bpmn-js itself, most extension points are bpmn-js's
own, documented at https://github.com/bpmn-io/bpmn-js - e.g. custom palette
entries, custom properties via a `moddle` extension, or additional modules
passed as `additionalModules` when constructing `BpmnJS`. This app's own
code (`app.js`) only needs changes for chrome-level features (new toolbar
buttons, export formats, panel fields).

## Known limitations

- PDF export uses the vendored jsPDF; if that file is ever missing or fails
  to load for some reason, PDF export automatically falls back to opening a
  print dialog instead.
- The properties panel is intentionally minimal (name/description/id/color).
  For a full-featured BPMN properties editor (execution listeners, forms,
  connectors, etc.) the standard pairing is Camunda's
  `@bpmn-io/properties-panel` + `bpmn-js-properties-panel` packages, which
  aren't included here to keep this a dependency-light, no-build-step app.
- No server-side collaboration - this is a single-user, client-only tool.
