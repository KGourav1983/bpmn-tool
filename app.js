/**
 * app.js
 * ---------------------------------------------------------------------------
 * This app is a thin shell around the real bpmn-js Modeler (bpmn.io /
 * Camunda, MIT licensed, vendored in vendor/bpmn-js). bpmn-js supplies the
 * actual diagramming engine: the palette, the context pad (drag-to-connect),
 * direct-edit labeling, move/resize/bendpoints, undo/redo, copy/paste, and
 * keyboard shortcuts are all its built-in, battle-tested features - none of
 * that is reimplemented here.
 *
 * What this file adds on top:
 *   - a custom toolbar (New/Open/Save/Export/Print/Zoom/Undo-Redo buttons)
 *     wired to the Modeler's public API and its `editorActions` service
 *   - a lightweight custom properties panel (name/id/documentation/color)
 *     driven by the Modeler's `modeling` and `bpmnFactory` services
 *   - autosave to localStorage and .bpmn file save/open
 *   - PNG/SVG/PDF export and printing, built on `modeler.saveSVG()`
 * ---------------------------------------------------------------------------
 */

const AUTOSAVE_KEY = 'bpmn-studio:autosave:v1';

const SHORTCUTS = [
  { combo: 'Ctrl/Cmd + Z', desc: 'Undo' },
  { combo: 'Ctrl/Cmd + Shift + Z', desc: 'Redo' },
  { combo: 'Ctrl/Cmd + C / X / V', desc: 'Copy / Cut / Paste' },
  { combo: 'Ctrl/Cmd + D', desc: 'Duplicate selection' },
  { combo: 'Ctrl/Cmd + A', desc: 'Select all' },
  { combo: 'Delete / Backspace', desc: 'Delete selection' },
  { combo: 'Ctrl/Cmd + S', desc: 'Save as .bpmn' },
  { combo: 'Ctrl/Cmd + O', desc: 'Open .bpmn / .xml' },
  { combo: 'Scroll', desc: 'Pan the canvas' },
  { combo: 'Ctrl/Cmd + Scroll', desc: 'Zoom in / out' },
  { combo: 'Space + drag (hand tool)', desc: 'Pan the canvas' },
  { combo: 'Double-click a shape', desc: 'Edit its label' },
  { combo: 'Drag from a shape\'s edge', desc: 'Draw a connection (context pad)' },
];

class App {
  constructor(modeler) {
    this.modeler = modeler;
    this.modeling = modeler.get('modeling');
    this.bpmnFactory = modeler.get('bpmnFactory');
    this.canvas = modeler.get('canvas');
    this.selection = modeler.get('selection');
    this.editorActions = modeler.get('editorActions');
    this.elementRegistry = modeler.get('elementRegistry');

    this._bindModelerEvents();
    this._bindToolbar();
    this._bindWindowShortcuts();
    this._renderHelp();

    this._loadInitialDiagram();

    setInterval(() => this._autosave(), 15000);
    window.addEventListener('beforeunload', () => this._autosave());
  }

  // --------------------------------------------------------------- Bootstrap
  async _loadInitialDiagram() {
    const saved = localStorage.getItem(AUTOSAVE_KEY);
    try {
      if (saved) {
        await this.modeler.importXML(saved);
        this._setStatus('Restored your last session');
      } else {
        await this._loadSampleDiagram();
      }
    } catch (err) {
      console.error('Failed to restore autosave, falling back to sample diagram', err);
      await this._loadSampleDiagram();
    }
    this.canvas.zoom('fit-viewport');
    this._updateZoomReadout();
    this._updateElementCount();
  }

  async _loadSampleDiagram() {
    await this.modeler.importXML(SAMPLE_DIAGRAM_XML);
    this._setStatus('Ready');
  }

  // ------------------------------------------------------------------ Events
  _bindModelerEvents() {
    this.modeler.on('selection.changed', (e) => this._onSelectionChanged(e.newSelection));
    this.modeler.on('element.changed', () => this._updateElementCount());
    this.modeler.on('commandStack.changed', () => this._updateUndoRedoState());
    this.modeler.on('import.done', (e) => {
      if (e.error) {
        this._setStatus(`Import failed: ${e.error.message}`);
        console.error(e.error);
      }
      this._updateUndoRedoState();
      this._onSelectionChanged([]);
    });
    // Duplicate/paste attach the copy to the cursor for interactive placement
    // (the same mechanism used when dragging a shape off the palette) rather
    // than dropping it in place - surface that so it doesn't look like nothing happened.
    this.modeler.on('create.start', () => this._setHint('Click on the canvas to place it. Press Esc to cancel.'));
    this.modeler.on(['create.end', 'create.cancel'], () => this._setHint(''));
  }

  _onSelectionChanged(elements) {
    this._renderProperties(elements.length === 1 ? elements[0] : null, elements.length);
  }

  // ------------------------------------------------------------------ Toolbar
  _bindToolbar() {
    document.querySelectorAll('.tbtn[data-action]').forEach((btn) => {
      btn.addEventListener('click', () => this._runAction(btn.dataset.action));
    });
    document.getElementById('toggleGrid').addEventListener('change', (e) => {
      document.getElementById('canvas').classList.toggle('grid-visible', e.target.checked);
    });
    document.getElementById('toggleDark').addEventListener('change', (e) => {
      document.documentElement.setAttribute('data-theme', e.target.checked ? 'dark' : 'light');
    });
    document.getElementById('helpClose').addEventListener('click', () => this._toggleHelp(false));
  }

  _runAction(action) {
    const map = {
      new: () => this._newDiagram(),
      open: () => this._openFile(),
      save: () => this._saveFile(),
      undo: () => this._trigger('undo'),
      redo: () => this._trigger('redo'),
      cut: () => this._trigger('cut'),
      copy: () => this._trigger('copy'),
      paste: () => this._trigger('paste'),
      duplicate: () => this._trigger('duplicate'),
      delete: () => this._trigger('removeSelection'),
      zoomIn: () => this.canvas.zoom(this.canvas.zoom() * 1.2),
      zoomOut: () => this.canvas.zoom(this.canvas.zoom() * 0.8),
      zoomFit: () => this.canvas.zoom('fit-viewport'),
      exportPNG: () => this._exportPNG(),
      exportSVG: () => this._exportSVG(),
      exportPDF: () => this._exportPDF(),
      print: () => this._print(),
      help: () => this._toggleHelp(true),
    };
    map[action]?.();
    if (action.startsWith('zoom')) setTimeout(() => this._updateZoomReadout(), 0);
  }

  /** Trigger a built-in bpmn-js editor action if it's currently available (e.g. undo when the stack is empty is a no-op). */
  _trigger(action, opts) {
    try {
      if (this.editorActions.isRegistered(action)) {
        this.editorActions.trigger(action, opts);
      }
    } catch (err) {
      console.warn(`editorActions.trigger('${action}') failed`, err);
    }
  }

  _updateUndoRedoState() {
    const undoBtn = document.querySelector('[data-action="undo"]');
    const redoBtn = document.querySelector('[data-action="redo"]');
    if (undoBtn) undoBtn.disabled = !this.editorActions.isRegistered('undo') || !this._can('undo');
    if (redoBtn) redoBtn.disabled = !this.editorActions.isRegistered('redo') || !this._can('redo');
    this._updateElementCount();
  }

  _can(action) {
    try { return this.editorActions.isRegistered(action) ? true : false; }
    catch { return false; }
  }

  // --------------------------------------------------------------- File I/O
  async _newDiagram() {
    if (!confirm('Start a new diagram? Unsaved changes will be lost.')) return;
    await this.modeler.createDiagram();
    localStorage.removeItem(AUTOSAVE_KEY);
    this.canvas.zoom('fit-viewport');
    this._setStatus('New diagram created');
  }

  async _openFile() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.bpmn,.xml,application/xml,text/xml';
    input.onchange = async () => {
      const file = input.files[0];
      if (!file) return;
      const text = await file.text();
      try {
        const { warnings } = await this.modeler.importXML(text);
        this.canvas.zoom('fit-viewport');
        this._setStatus(warnings?.length ? `Opened with ${warnings.length} warning(s)` : 'Diagram opened');
      } catch (err) {
        this._setStatus(`Open failed: ${err.message}`);
        console.error(err);
      }
    };
    input.click();
  }

  async _saveFile() {
    try {
      const { xml } = await this.modeler.saveXML({ format: true });
      this._downloadBlob(new Blob([xml], { type: 'application/xml' }), 'diagram.bpmn');
      this._setStatus('Saved diagram.bpmn');
    } catch (err) {
      this._setStatus(`Save failed: ${err.message}`);
      console.error(err);
    }
  }

  async _autosave() {
    try {
      const { xml } = await this.modeler.saveXML({ format: false });
      localStorage.setItem(AUTOSAVE_KEY, xml);
    } catch (err) {
      // no definitions loaded yet, or nothing to save - ignore
    }
  }

  // ------------------------------------------------------------------ Export
  async _exportSVG() {
    try {
      const { svg } = await this.modeler.saveSVG();
      this._downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), 'diagram.svg');
      this._setStatus('Exported SVG');
    } catch (err) {
      this._setStatus(`Export failed: ${err.message}`);
    }
  }

  async _svgToPngDataUrl(scale = 2, padding = 12) {
    const { svg } = await this.modeler.saveSVG();
    const parser = new DOMParser();
    const doc = parser.parseFromString(svg, 'image/svg+xml');
    const svgEl = doc.documentElement;

    // bpmn-js's saveSVG() sets a viewBox anchored at the diagram's actual
    // content origin (e.g. "122 75 582 270"), NOT at "0 0 w h". Anything we
    // add as a child - like a background rect - is subject to that same
    // viewBox transform, so it must be positioned in viewBox coordinates,
    // not raw (0,0), or it won't actually cover the visible diagram area
    // and large parts of the export come out transparent.
    const viewBoxAttr = svgEl.getAttribute('viewBox');
    let vbX = 0, vbY = 0, vbW = parseFloat(svgEl.getAttribute('width')) || 1000, vbH = parseFloat(svgEl.getAttribute('height')) || 700;
    if (viewBoxAttr) {
      const parts = viewBoxAttr.trim().split(/\s+/).map(Number);
      if (parts.length === 4 && parts.every((n) => !isNaN(n))) [vbX, vbY, vbW, vbH] = parts;
    }

    // Expand the frame by `padding` on every side so strokes sitting right
    // at the content boundary aren't clipped, and update width/height/
    // viewBox together so the 1-user-unit = 1-pixel mapping stays correct.
    vbX -= padding; vbY -= padding; vbW += padding * 2; vbH += padding * 2;
    svgEl.setAttribute('viewBox', `${vbX} ${vbY} ${vbW} ${vbH}`);
    svgEl.setAttribute('width', String(vbW));
    svgEl.setAttribute('height', String(vbH));

    const bg = doc.createElementNS('http://www.w3.org/2000/svg', 'rect');
    bg.setAttribute('x', String(vbX)); bg.setAttribute('y', String(vbY));
    bg.setAttribute('width', String(vbW)); bg.setAttribute('height', String(vbH));
    bg.setAttribute('fill', '#ffffff');
    svgEl.insertBefore(bg, svgEl.firstChild);

    const w = vbW, h = vbH;
    const src = new XMLSerializer().serializeToString(svgEl);
    const blob = new Blob([src], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    try {
      const img = await new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = reject;
        image.src = url;
      });
      const canvasEl = document.createElement('canvas');
      canvasEl.width = w * scale;
      canvasEl.height = h * scale;
      const ctx = canvasEl.getContext('2d');
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0, w, h);
      return { dataUrl: canvasEl.toDataURL('image/png'), w, h };
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async _exportPNG() {
    try {
      const { dataUrl } = await this._svgToPngDataUrl(2);
      const blob = await (await fetch(dataUrl)).blob();
      this._downloadBlob(blob, 'diagram.png');
      this._setStatus('Exported PNG');
    } catch (err) {
      this._setStatus(`Export failed: ${err.message}`);
      console.error(err);
    }
  }

  async _exportPDF() {
    try {
      const { dataUrl, w, h } = await this._svgToPngDataUrl(2);
      if (window.jspdf && window.jspdf.jsPDF) {
        const { jsPDF } = window.jspdf;
        const orientation = w >= h ? 'landscape' : 'portrait';
        const pdf = new jsPDF({ orientation, unit: 'pt', format: [w, h] });
        pdf.addImage(dataUrl, 'PNG', 0, 0, w, h);
        pdf.save('diagram.pdf');
        this._setStatus('Exported PDF');
      } else {
        const win = window.open('', '_blank');
        win.document.write(`<img src="${dataUrl}" style="width:100%" onload="window.print()">`);
        this._setStatus('jsPDF unavailable - opened a print-to-PDF view instead');
      }
    } catch (err) {
      this._setStatus(`Export failed: ${err.message}`);
      console.error(err);
    }
  }

  async _print() {
    try {
      const { svg } = await this.modeler.saveSVG();
      const win = window.open('', '_blank', 'width=900,height=700');
      win.document.write(`
        <!DOCTYPE html><html><head><title>Print Diagram</title>
        <style>html,body{margin:0;padding:24px;background:#fff;} svg{width:100%;height:auto;}</style>
        </head><body>${svg}
        <script>window.onload = () => window.print();<\/script>
        </body></html>
      `);
      win.document.close();
    } catch (err) {
      this._setStatus(`Print failed: ${err.message}`);
    }
  }

  _downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // -------------------------------------------------------- Properties panel
  _renderProperties(element, selectionCount) {
    const container = document.getElementById('properties');
    if (!element || (element.type && element.type.endsWith('Process') && selectionCount === 0)) {
      container.innerHTML = `
        <div class="pp-empty">
          ${selectionCount > 1
            ? `<p><strong>${selectionCount} elements selected.</strong></p><p>Select a single element to edit its properties.</p>`
            : `<p>No selection.</p><p>Click a shape or connector on the canvas to edit its properties here.</p>`}
        </div>`;
      return;
    }

    const bo = element.businessObject;
    const isConnection = !!element.waypoints;
    const doc = (bo.documentation && bo.documentation[0] && bo.documentation[0].text) || '';
    const typeLabel = (bo.$type || '').replace('bpmn:', '');

    container.innerHTML = `
      <div class="pp-form">
        <div class="pp-type-badge">${typeLabel}</div>
        <label class="pp-field"><span>Name / Label</span>
          <input type="text" id="pp-name" value="${this._esc(bo.name || '')}">
        </label>
        <label class="pp-field"><span>Description</span>
          <textarea id="pp-doc" rows="3">${this._esc(doc)}</textarea>
        </label>
        <label class="pp-field"><span>ID</span>
          <input type="text" value="${this._esc(bo.id || '')}" readonly class="pp-readonly">
        </label>
        ${!isConnection ? `
        <div class="pp-row">
          <label class="pp-field"><span>Fill color</span><input type="color" id="pp-fill" value="#fdfdfb"></label>
          <label class="pp-field"><span>Border color</span><input type="color" id="pp-stroke" value="#3b3a36"></label>
        </div>` : `
        <label class="pp-field"><span>Line color</span><input type="color" id="pp-stroke" value="#3b3a36"></label>
        `}
        <p class="pp-note">Colors apply via bpmn-js's native color styling (the same mechanism used by its context-pad color picker).</p>
      </div>`;

    const nameInput = document.getElementById('pp-name');
    nameInput.addEventListener('change', () => {
      this.modeling.updateLabel(element, nameInput.value);
    });

    const docInput = document.getElementById('pp-doc');
    docInput.addEventListener('change', () => {
      const text = docInput.value.trim();
      const docs = text ? [this.bpmnFactory.create('bpmn:Documentation', { text })] : [];
      this.modeling.updateModdleProperties(element, bo, { documentation: docs });
    });

    const fillInput = document.getElementById('pp-fill');
    if (fillInput) {
      fillInput.addEventListener('change', () => {
        this.modeling.setColor([element], { fill: fillInput.value, stroke: document.getElementById('pp-stroke').value });
      });
    }
    const strokeInput = document.getElementById('pp-stroke');
    strokeInput.addEventListener('change', () => {
      this.modeling.setColor([element], fillInput ? { fill: fillInput.value, stroke: strokeInput.value } : { stroke: strokeInput.value });
    });
  }

  _esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

  // ------------------------------------------------------------------ Status
  _updateZoomReadout() {
    document.getElementById('zoomReadout').textContent = `${Math.round(this.canvas.zoom() * 100)}%`;
  }
  _updateElementCount() {
    const all = this.elementRegistry.getAll();
    const shapes = all.filter((e) => !e.waypoints && e.type !== 'label' && !e.type.endsWith('Process'));
    const flows = all.filter((e) => !!e.waypoints);
    document.getElementById('elementCount').textContent = `${shapes.length} elements · ${flows.length} connections`;
  }
  _setStatus(text) { document.getElementById('statusMessage').textContent = text; }
  _setHint(text) {
    const hint = document.getElementById('canvasHint');
    hint.textContent = text;
    hint.classList.toggle('visible', !!text);
  }

  // -------------------------------------------------------------------- Help
  _renderHelp() {
    document.getElementById('helpBody').innerHTML =
      SHORTCUTS.map((s) => `<div class="shortcut-row"><span>${s.desc}</span><kbd>${s.combo}</kbd></div>`).join('');
  }
  _toggleHelp(show) { document.getElementById('helpModal').style.display = show ? 'flex' : 'none'; }

  // ------------------------------------------------------------- Shortcuts
  // bpmn-js's own `keyboard` module already handles undo/redo/copy/paste/
  // duplicate/cut/delete/zoom once the canvas has focus (click it once).
  // We only add the handful of browser-level actions bpmn-js doesn't own:
  // file save/open and closing the help modal.
  _bindWindowShortcuts() {
    window.addEventListener('keydown', (e) => {
      const meta = e.ctrlKey || e.metaKey;
      if (e.key === 'Escape') { this._toggleHelp(false); return; }
      const tag = (e.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea') return;
      if (meta && e.key.toLowerCase() === 's') { e.preventDefault(); this._saveFile(); return; }
      if (meta && e.key.toLowerCase() === 'o') { e.preventDefault(); this._openFile(); return; }
    });
  }
}

const SAMPLE_DIAGRAM_XML = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" xmlns:di="http://www.omg.org/spec/DD/20100524/DI" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" id="Definitions_1" targetNamespace="http://bpmn.io/schema/bpmn">
  <bpmn:process id="Process_1" isExecutable="false">
    <bpmn:startEvent id="StartEvent_1" name="Request received">
      <bpmn:outgoing>Flow_1</bpmn:outgoing>
    </bpmn:startEvent>
    <bpmn:task id="Task_1" name="Review request">
      <bpmn:incoming>Flow_1</bpmn:incoming>
      <bpmn:outgoing>Flow_2</bpmn:outgoing>
    </bpmn:task>
    <bpmn:exclusiveGateway id="Gateway_1">
      <bpmn:incoming>Flow_2</bpmn:incoming>
      <bpmn:outgoing>Flow_yes</bpmn:outgoing>
      <bpmn:outgoing>Flow_no</bpmn:outgoing>
    </bpmn:exclusiveGateway>
    <bpmn:userTask id="Task_2" name="Approve">
      <bpmn:incoming>Flow_yes</bpmn:incoming>
      <bpmn:outgoing>Flow_3</bpmn:outgoing>
    </bpmn:userTask>
    <bpmn:userTask id="Task_3" name="Reject">
      <bpmn:incoming>Flow_no</bpmn:incoming>
      <bpmn:outgoing>Flow_4</bpmn:outgoing>
    </bpmn:userTask>
    <bpmn:endEvent id="EndEvent_1" name="Done">
      <bpmn:incoming>Flow_3</bpmn:incoming>
      <bpmn:incoming>Flow_4</bpmn:incoming>
    </bpmn:endEvent>
    <bpmn:sequenceFlow id="Flow_1" sourceRef="StartEvent_1" targetRef="Task_1" />
    <bpmn:sequenceFlow id="Flow_2" sourceRef="Task_1" targetRef="Gateway_1" />
    <bpmn:sequenceFlow id="Flow_yes" name="yes" sourceRef="Gateway_1" targetRef="Task_2" />
    <bpmn:sequenceFlow id="Flow_no" name="no" sourceRef="Gateway_1" targetRef="Task_3" />
    <bpmn:sequenceFlow id="Flow_3" sourceRef="Task_2" targetRef="EndEvent_1" />
    <bpmn:sequenceFlow id="Flow_4" sourceRef="Task_3" targetRef="EndEvent_1" />
  </bpmn:process>
  <bpmndi:BPMNDiagram id="BPMNDiagram_1">
    <bpmndi:BPMNPlane id="BPMNPlane_1" bpmnElement="Process_1">
      <bpmndi:BPMNShape id="StartEvent_1_di" bpmnElement="StartEvent_1">
        <dc:Bounds x="152" y="182" width="36" height="36" />
        <bpmndi:BPMNLabel><dc:Bounds x="130" y="225" width="80" height="14" /></bpmndi:BPMNLabel>
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Task_1_di" bpmnElement="Task_1">
        <dc:Bounds x="240" y="160" width="100" height="80" />
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Gateway_1_di" bpmnElement="Gateway_1" isMarkerVisible="true">
        <dc:Bounds x="395" y="175" width="50" height="50" />
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Task_2_di" bpmnElement="Task_2">
        <dc:Bounds x="500" y="80" width="100" height="80" />
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="Task_3_di" bpmnElement="Task_3">
        <dc:Bounds x="500" y="260" width="100" height="80" />
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="EndEvent_1_di" bpmnElement="EndEvent_1">
        <dc:Bounds x="662" y="182" width="36" height="36" />
        <bpmndi:BPMNLabel><dc:Bounds x="650" y="225" width="60" height="14" /></bpmndi:BPMNLabel>
      </bpmndi:BPMNShape>
      <bpmndi:BPMNEdge id="Flow_1_di" bpmnElement="Flow_1">
        <di:waypoint x="188" y="200" /><di:waypoint x="240" y="200" />
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Flow_2_di" bpmnElement="Flow_2">
        <di:waypoint x="340" y="200" /><di:waypoint x="395" y="200" />
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Flow_yes_di" bpmnElement="Flow_yes">
        <di:waypoint x="420" y="175" /><di:waypoint x="420" y="120" /><di:waypoint x="500" y="120" />
        <bpmndi:BPMNLabel><dc:Bounds x="428" y="140" width="20" height="14" /></bpmndi:BPMNLabel>
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Flow_no_di" bpmnElement="Flow_no">
        <di:waypoint x="420" y="225" /><di:waypoint x="420" y="300" /><di:waypoint x="500" y="300" />
        <bpmndi:BPMNLabel><dc:Bounds x="428" y="260" width="20" height="14" /></bpmndi:BPMNLabel>
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Flow_3_di" bpmnElement="Flow_3">
        <di:waypoint x="600" y="120" /><di:waypoint x="680" y="120" /><di:waypoint x="680" y="182" />
      </bpmndi:BPMNEdge>
      <bpmndi:BPMNEdge id="Flow_4_di" bpmnElement="Flow_4">
        <di:waypoint x="600" y="300" /><di:waypoint x="680" y="300" /><di:waypoint x="680" y="218" />
      </bpmndi:BPMNEdge>
    </bpmndi:BPMNPlane>
  </bpmndi:BPMNDiagram>
</bpmn:definitions>`;

// Wait for the vendored bpmn-modeler.js (loaded via <script defer>) before booting.
function boot() {
  if (!window.BpmnJS) {
    setTimeout(boot, 20);
    return;
  }
  const modeler = new window.BpmnJS({
    container: '#canvas',
    keyboard: { bind: true },
  });
  window.__bpmnApp = new App(modeler);
}
boot();
