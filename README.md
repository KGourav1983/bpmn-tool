# BPMN Studio

A modern, fully client-side BPMN 2.0-style diagram editor. No backend, no
build step — open `index.html` in a browser and start diagramming.

## Quick start

Because the app uses native ES modules (`<script type="module">`), open it
through a local web server rather than a `file://` URL (browsers block
module imports over `file://`):

```bash
cd bpmn-editor
python3 -m http.server 8000
# then visit http://localhost:8000
```

Any static server works (`npx serve`, VS Code "Live Server", etc.).

## Features

- **Toolbox**: Start/End/Intermediate Events, Task/User Task/Service Task,
  Exclusive/Parallel/Inclusive Gateways, Data Object, Annotation, Pool /
  Swimlane, plus Sequence Flow, Message Flow and Association connectors.
- **Direct manipulation**: drag shapes from the toolbox onto the canvas,
  move and resize them, multi-select (shift-click or rubber-band marquee),
  copy / cut / paste / duplicate, delete.
- **Connecting shapes (bpmn-js style)**: select a shape and a small
  **context pad** appears at its top-right corner — the same pattern used by
  bpmn-js's `context-pad`/`connect`/`connection-preview` modules. Press and
  drag from the pad's connect handle onto another shape to draw a Sequence
  Flow live, with a preview line following your cursor. Hold **Alt** while
  dragging for a Message Flow, or **Shift** for an Association. The pad also
  has quick Duplicate and Delete buttons. (The palette's connection tools
  still offer an explicit click-source/click-target alternative if you'd
  rather pick the type up front.)
- **Editing**: double-click any shape or connector to rename it inline.
- **History**: unlimited-depth undo / redo (Ctrl/Cmd+Z / Ctrl/Cmd+Shift+Z).
- **Canvas**: zoom in/out/fit-to-screen, pan (drag with the Pan tool or
  scroll), grid with snap-to-grid, live alignment guides while dragging,
  optional dark mode, right-click context menu, full keyboard shortcut set
  (see the in-app Help button).
- **Persistence**: save/open diagrams as JSON, automatic autosave to
  `localStorage` every 15 seconds and on tab close.
- **Export**: PNG, SVG, PDF (via jsPDF, with a print-based fallback if the
  CDN is unreachable), and direct printing.
- **Properties panel**: name, description, ID, arbitrary custom
  key/value properties, fill/border/text color, font size, border style.

## Project structure

```
bpmn-editor/
├── index.html                 Page shell: toolbar, toolbox, canvas, panel
├── styles.css                 All styling (light + dark themes)
├── app.js                     App bootstrap: wires every module together
├── modules/
│   ├── Element.js              Node data model (events, tasks, gateways...)
│   ├── Connection.js           Edge data model (flows/associations)
│   ├── Diagram.js              Collection of elements + connections
│   ├── Shapes.js                SVG rendering for each node type
│   ├── Canvas.js                Interaction: drag, resize, connect, pan/zoom
│   ├── Toolbox.js               Left palette (drag source)
│   ├── PropertiesPanel.js       Right panel (form bound to selection)
│   ├── History.js               Undo / redo (snapshot based)
│   ├── Storage.js               Save/open JSON, localStorage autosave
│   ├── Export.js                PNG / SVG / PDF / print
│   ├── ContextMenu.js           Right-click menu
│   ├── ContextPad.js            Floating connect/duplicate/delete pad (bpmn-js-style)
│   └── Shortcuts.js             Keyboard shortcut table + binder
└── README.md
```

## Architecture notes

- **Data vs. rendering are separate.** `BpmnElement` / `BpmnConnection` /
  `Diagram` are plain, serializable objects with no DOM references. `Canvas`
  reads that model and produces SVG; `Shapes.js` knows how to draw each
  BPMN symbol. This is what makes JSON save/load and undo/redo simple:
  they just snapshot/restore the model.
- **Undo/redo is snapshot-based**, not command-based. `History` stores full
  JSON snapshots of the diagram. This trades a little memory for a lot of
  reliability — every mutation, no matter where it originates (drag, resize,
  properties panel, paste), is automatically undoable without hand-written
  inverse operations.
- **Connections are computed, not stored as fixed lines.** A connection only
  stores `sourceId`/`targetId`; `Canvas._edgeAnchor()` recalculates the
  actual arrow endpoints against the live geometry of both shapes on every
  render, so moving a shape automatically keeps its arrows attached.

## Extending the app

- **Add a new node type**: add an entry to `ELEMENT_DEFAULTS` and
  `ELEMENT_LABELS` in `modules/Element.js`, add its SVG in
  `buildShape()`/`labelAnchor()` in `modules/Shapes.js`, and add a toolbox
  icon/button in `modules/Toolbox.js`.
- **Add a new connector type**: add it to `CONNECTION_STYLES` in
  `modules/Connection.js` and to the `CONNECTION_ITEMS` list in
  `modules/Toolbox.js`.
- **Add a new property field**: extend the form markup in
  `modules/PropertiesPanel.js`; it already writes back to
  `item.style.*` / `item.*` generically via `data-k` paths.
- **Add a keyboard shortcut**: add an entry to `SHORTCUTS` in
  `modules/Shortcuts.js` and a matching handler in `bindShortcuts()`/`App`.

## Keyboard shortcuts

| Shortcut | Action |
|---|---|
| Ctrl/Cmd + Z | Undo |
| Ctrl/Cmd + Shift + Z (or Ctrl+Y) | Redo |
| Ctrl/Cmd + C / X / V | Copy / Cut / Paste |
| Ctrl/Cmd + D | Duplicate selection |
| Ctrl/Cmd + A | Select all |
| Ctrl/Cmd + S | Save as JSON |
| Ctrl/Cmd + O | Open JSON |
| Delete / Backspace | Delete selection |
| Ctrl/Cmd + "+" / "-" / "0" | Zoom in / out / fit to screen |
| Escape | Cancel current tool, close menus, deselect |

## Browser support

Tested on latest Chromium-based browsers. Requires ES module support
(all evergreen browsers). PDF export gracefully degrades to a
print-to-PDF flow if the jsPDF CDN script is blocked or offline.

## Known limitations

- PDF export quality depends on the optional jsPDF CDN dependency; without
  it, PDF export opens a print dialog instead.
- Swimlanes are rendered as a single labeled pool with one header lane
  rather than multiple independently-editable lanes.
- There is no server-side collaboration/multi-user support — this is a
  single-user, client-only tool by design.
