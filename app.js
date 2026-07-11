/**
 * app.js
 * ---------------------------------------------------------------------------
 * Application entry point. Instantiates the model + every module, wires
 * their callbacks together, and implements the toolbar / clipboard / theme
 * behavior that doesn't belong inside any single module.
 * ---------------------------------------------------------------------------
 */
import { Diagram } from './modules/Diagram.js';
import { Canvas } from './modules/Canvas.js';
import { Toolbox } from './modules/Toolbox.js';
import { PropertiesPanel } from './modules/PropertiesPanel.js';
import { History } from './modules/History.js';
import { Storage } from './modules/Storage.js';
import { Export } from './modules/Export.js';
import { ContextMenu } from './modules/ContextMenu.js';
import { ContextPad } from './modules/ContextPad.js';
import { bindShortcuts, SHORTCUTS } from './modules/Shortcuts.js';
import { BpmnElement, ELEMENT_LABELS } from './modules/Element.js';
import { BpmnConnection } from './modules/Connection.js';

class App {
  constructor() {
    this.diagram = new Diagram();
    this.history = new History();
    this.clipboard = [];

    this.canvasEl = document.getElementById('canvasContainer');
    this.canvas = new Canvas(this.canvasEl, this.diagram, {
      onChange: () => this._commit(),
      onSelectionChange: (items) => this._onSelectionChange(items),
      onContextMenu: (x, y, items) => this._showContextMenu(x, y, items),
      onRequestEditLabel: (item, commit) => this._editLabel(item, commit),
      onZoomChange: (z) => this._updateZoomReadout(z),
      onNeedsReposition: () => this._updateContextPad(),
    });

    this.toolbox = new Toolbox(document.getElementById('toolbox'), {
      onSelectConnectionTool: (type) => this._activateConnectTool(type),
    });

    this.propertiesPanel = new PropertiesPanel(document.getElementById('properties'), {
      onChange: () => { this.canvas.render(); this._commit(); },
    });

    this.contextMenu = new ContextMenu();
    this.contextPad = new ContextPad({
      onConnectStart: (sourceId, type) => this.canvas.beginConnectDrag(sourceId, type),
      onDuplicate: () => this.duplicate(),
      onDelete: () => this.canvas.deleteSelection(),
    });

    this._loadAutosaveOrSample();
    this.history.clear(this._snapshot());

    this._bindToolbar();
    this._bindShortcuts();
    this._bindLabelEditorGlobalClose();
    window.addEventListener('resize', () => this.canvas.render());

    this._updateStatus();
    setInterval(() => Storage.autosave(this.diagram), 15000);
    window.addEventListener('beforeunload', () => Storage.autosave(this.diagram));
  }

  // --------------------------------------------------------------- Bootstrap
  _loadAutosaveOrSample() {
    const saved = Storage.loadAutosave();
    if (saved && (saved.elements || []).length) {
      this.diagram.loadFromJSON(saved);
    } else {
      this._loadSampleDiagram();
    }
    this.canvas.render();
    this.canvas.fitToScreen();
  }

  _loadSampleDiagram() {
    const start = new BpmnElement('start-event', 80, 160, { label: 'Request received' });
    const task = new BpmnElement('task', 200, 140, { label: 'Review request' });
    const gw = new BpmnElement('exclusive-gateway', 400, 150, {});
    const approve = new BpmnElement('user-task', 520, 60, { label: 'Approve' });
    const reject = new BpmnElement('user-task', 520, 220, { label: 'Reject' });
    const end = new BpmnElement('end-event', 700, 160, { label: 'Done' });
    [start, task, gw, approve, reject, end].forEach((e) => this.diagram.addElement(e));
    this.diagram.addConnection(new BpmnConnection('sequence-flow', start.id, task.id));
    this.diagram.addConnection(new BpmnConnection('sequence-flow', task.id, gw.id));
    this.diagram.addConnection(new BpmnConnection('sequence-flow', gw.id, approve.id, { label: 'yes' }));
    this.diagram.addConnection(new BpmnConnection('sequence-flow', gw.id, reject.id, { label: 'no' }));
    this.diagram.addConnection(new BpmnConnection('sequence-flow', approve.id, end.id));
    this.diagram.addConnection(new BpmnConnection('sequence-flow', reject.id, end.id));
  }

  // ------------------------------------------------------------------ History
  _snapshot() { return this.diagram.toJSON(); }

  _commit() {
    this.history.push(this._snapshot());
    Storage.autosave(this.diagram);
    this._updateStatus();
  }

  _restore(state) {
    if (!state) return;
    this.diagram.loadFromJSON(JSON.parse(JSON.stringify(state)));
    this.canvas.setSelection([]);
    this.canvas.render();
    this._updateStatus();
  }

  undo() { const s = this.history.undo(); if (s) this._restore(s); this._setStatus('Undo'); }
  redo() { const s = this.history.redo(); if (s) this._restore(s); this._setStatus('Redo'); }

  // --------------------------------------------------------------- Selection
  _onSelectionChange(items) {
    this.propertiesPanel.setSelection(items);
    this._updateContextPad();
  }

  _updateContextPad() {
    if (!this.canvas || !this.contextPad) return; // Canvas renders once during its own constructor, before we're fully wired up
    if (this.canvas.isDragging) { this.contextPad.hide(); return; }
    const el = this.canvas.getSingleSelectedElement();
    if (!el) { this.contextPad.hide(); return; }
    const anchor = this.canvas.canvasToScreen(el.x + el.w, el.y);
    this.contextPad.show(el, anchor);
  }

  // ------------------------------------------------------------------ Toolbar
  _bindToolbar() {
    document.querySelectorAll('.tbtn[data-action]').forEach((btn) => {
      btn.addEventListener('click', () => this._runAction(btn.dataset.action));
    });
    document.querySelectorAll('.tbtn[data-tool]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.tbtn[data-tool]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.canvas.setTool(btn.dataset.tool);
        this.toolbox.setActiveConnectionTool(null);
        this._setHint(btn.dataset.tool === 'pan' ? 'Drag to pan the canvas.' : '');
      });
    });
    document.querySelector('[data-tool="select"]').classList.add('active');

    document.getElementById('toggleGrid').addEventListener('change', (e) => {
      this.canvas.showGrid = e.target.checked; this.canvas.render();
    });
    document.getElementById('toggleSnap').addEventListener('change', (e) => {
      this.canvas.snapToGrid = e.target.checked;
    });
    document.getElementById('toggleDark').addEventListener('change', (e) => {
      document.documentElement.setAttribute('data-theme', e.target.checked ? 'dark' : 'light');
    });
    document.getElementById('helpClose').addEventListener('click', () => this._toggleHelp(false));
    this._renderHelp();
  }

  _activateConnectTool(type) {
    document.querySelectorAll('.tbtn[data-tool]').forEach((b) => b.classList.remove('active'));
    this.canvas.setTool(`connect:${type}`);
    this._setHint('Click a source shape, then a target shape to draw the connection. Press Esc to cancel.');
  }

  _runAction(action) {
    const map = {
      new: () => this._newDiagram(),
      open: () => this._openFile(),
      save: () => Storage.downloadJSON(this.diagram, 'diagram.bpmn.json'),
      undo: () => this.undo(),
      redo: () => this.redo(),
      cut: () => this.cut(),
      copy: () => this.copy(),
      paste: () => this.paste(),
      duplicate: () => this.duplicate(),
      delete: () => { this.canvas.deleteSelection(); this._setStatus('Deleted selection'); },
      zoomIn: () => this.canvas.zoomBy(1.2),
      zoomOut: () => this.canvas.zoomBy(0.8),
      zoomFit: () => this.canvas.fitToScreen(),
      exportPNG: () => this._exportPNG(),
      exportSVG: () => this._exportSVG(),
      exportPDF: () => this._exportPDF(),
      print: () => Export.print(this.canvas.svg, this.diagram.contentBounds(20)),
      help: () => this._toggleHelp(true),
    };
    map[action]?.();
  }

  _newDiagram() {
    if (!confirm('Start a new diagram? Unsaved changes will be lost.')) return;
    this.diagram.clear();
    this.canvas.setSelection([]);
    this.canvas.render();
    this.history.clear(this._snapshot());
    Storage.clearAutosave();
    this._setStatus('New diagram created');
  }

  async _openFile() {
    try {
      const data = await Storage.openJSONFile();
      this.diagram.loadFromJSON(data);
      this.canvas.setSelection([]);
      this.canvas.render();
      this.canvas.fitToScreen();
      this.history.clear(this._snapshot());
      this._setStatus('Diagram opened');
    } catch (err) {
      if (err.message !== 'No file selected') this._setStatus(`Open failed: ${err.message}`);
    }
  }

  async _exportPNG() { await Export.exportPNG(this.canvas.svg, this.diagram.contentBounds(20)); this._setStatus('Exported PNG'); }
  _exportSVG() { Export.exportSVG(this.canvas.svg, this.diagram.contentBounds(20)); this._setStatus('Exported SVG'); }
  async _exportPDF() { await Export.exportPDF(this.canvas.svg, this.diagram.contentBounds(20)); this._setStatus('Exported PDF'); }

  // ---------------------------------------------------------------- Clipboard
  copy() {
    const items = this.canvas.getSelectedItems().filter((i) => i instanceof BpmnElement);
    if (!items.length) return;
    this.clipboard = items.map((e) => e.toJSON());
    this._setStatus(`Copied ${items.length} element(s)`);
  }

  cut() {
    this.copy();
    this.canvas.deleteSelection();
    this._setStatus('Cut selection');
  }

  paste() {
    if (!this.clipboard.length) return;
    const idMap = {};
    const newIds = [];
    for (const data of this.clipboard) {
      const el = BpmnElement.fromJSON({ ...data, id: undefined, x: data.x + 30, y: data.y + 30 });
      idMap[data.id] = el.id;
      this.diagram.addElement(el);
      newIds.push(el.id);
    }
    this.canvas.render();
    this.canvas.setSelection(newIds);
    this._commit();
    this._setStatus('Pasted');
  }

  duplicate() {
    const items = this.canvas.getSelectedItems().filter((i) => i instanceof BpmnElement);
    if (!items.length) return;
    const newIds = [];
    for (const el of items) {
      const copy = BpmnElement.fromJSON({ ...el.toJSON(), id: undefined, x: el.x + 24, y: el.y + 24 });
      this.diagram.addElement(copy);
      newIds.push(copy.id);
    }
    this.canvas.render();
    this.canvas.setSelection(newIds);
    this._commit();
    this._setStatus('Duplicated selection');
  }

  // ------------------------------------------------------------- Label editor
  _editLabel(item, commit) {
    const overlay = document.getElementById('labelEditorOverlay');
    const input = document.getElementById('labelEditorInput');
    const isConnection = !!item.sourceId;
    let screenPt;
    if (isConnection) {
      const src = this.diagram.findElement(item.sourceId), tgt = this.diagram.findElement(item.targetId);
      screenPt = this.canvas.canvasToScreen((src.cx + tgt.cx) / 2, (src.cy + tgt.cy) / 2);
    } else {
      screenPt = this.canvas.canvasToScreen(item.x + item.w / 2, item.y + item.h / 2);
    }
    overlay.style.display = 'block';
    overlay.style.left = `${screenPt.x}px`;
    overlay.style.top = `${screenPt.y}px`;
    overlay.style.transform = 'translate(-50%, -50%)';
    input.value = item.label || '';
    input.style.width = `${Math.max(80, item.w ? item.w * this.canvas.zoom : 100)}px`;
    input.focus();
    input.select();

    const finish = (apply) => {
      overlay.style.display = 'none';
      input.removeEventListener('keydown', onKey);
      input.removeEventListener('blur', onBlur);
      if (apply) commit(input.value.trim());
    };
    const onKey = (e) => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); finish(true); }
      if (e.key === 'Escape') finish(false);
    };
    const onBlur = () => finish(true);
    input.addEventListener('keydown', onKey);
    input.addEventListener('blur', onBlur);
  }

  _bindLabelEditorGlobalClose() {
    // no-op placeholder: blur handler above already covers outside clicks
  }

  // --------------------------------------------------------------- Context menu
  _showContextMenu(x, y, items) {
    const hasSelection = items.length > 0;
    const singleNode = items.length === 1 && items[0] instanceof BpmnElement;
    this.contextMenu.show(x, y, [
      { label: 'Edit label', action: () => singleNode && this._editLabel(items[0], (v) => { items[0].label = v; this.canvas.render(); this._commit(); }), disabled: !singleNode },
      { separator: true },
      { label: 'Copy', action: () => this.copy(), disabled: !hasSelection },
      { label: 'Cut', action: () => this.cut(), disabled: !hasSelection },
      { label: 'Paste', action: () => this.paste(), disabled: !this.clipboard.length },
      { label: 'Duplicate', action: () => this.duplicate(), disabled: !hasSelection },
      { separator: true },
      { label: 'Delete', action: () => this.canvas.deleteSelection(), disabled: !hasSelection },
    ]);
  }

  // ------------------------------------------------------------------ Shortcuts
  _bindShortcuts() {
    bindShortcuts({
      undo: () => this.undo(),
      redo: () => this.redo(),
      copy: () => this.copy(),
      cut: () => this.cut(),
      paste: () => this.paste(),
      duplicate: () => this.duplicate(),
      selectAll: () => this.canvas.setSelection(this.diagram.elements.map((e) => e.id)),
      save: () => Storage.downloadJSON(this.diagram, 'diagram.bpmn.json'),
      open: () => this._openFile(),
      delete: () => this.canvas.deleteSelection(),
      zoomIn: () => this.canvas.zoomBy(1.2),
      zoomOut: () => this.canvas.zoomBy(0.8),
      zoomFit: () => this.canvas.fitToScreen(),
      escape: () => {
        this.canvas.setTool('select');
        document.querySelectorAll('.tbtn[data-tool]').forEach((b) => b.classList.remove('active'));
        document.querySelector('[data-tool="select"]').classList.add('active');
        this.toolbox.setActiveConnectionTool(null);
        this.canvas.setSelection([]);
        this._setHint('');
        this._toggleHelp(false);
      },
    });
  }

  // ------------------------------------------------------------------ Help UI
  _renderHelp() {
    const body = document.getElementById('helpBody');
    body.innerHTML = SHORTCUTS.map((s) => `<div class="shortcut-row"><span>${s.desc}</span><kbd>${s.combo}</kbd></div>`).join('');
  }
  _toggleHelp(show) { document.getElementById('helpModal').style.display = show ? 'flex' : 'none'; }

  // ------------------------------------------------------------------- Status
  _updateZoomReadout(z) { document.getElementById('zoomReadout').textContent = `${Math.round(z * 100)}%`; }
  _setHint(text) {
    const hint = document.getElementById('canvasHint');
    hint.textContent = text;
    hint.classList.toggle('visible', !!text);
  }
  _setStatus(text) { document.getElementById('statusMessage').textContent = text; }
  _updateStatus() {
    document.getElementById('elementCount').textContent =
      `${this.diagram.elements.length} elements · ${this.diagram.connections.length} connections`;
  }
}

window.addEventListener('DOMContentLoaded', () => { window.__bpmnApp = new App(); });
