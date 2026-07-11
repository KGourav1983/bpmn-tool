/**
 * modules/Canvas.js
 * ---------------------------------------------------------------------------
 * Owns the SVG surface and all direct-manipulation interaction: placing
 * shapes, moving/resizing them, drawing connections, selecting, panning and
 * zooming, snap-to-grid and alignment guides, and inline label editing.
 *
 * Canvas is intentionally "dumb" about history/undo - it calls
 * `this.onChange()` after every completed mutation (mouseup, not mousemove)
 * and the App wires that to History.push(). This keeps drag interactions
 * smooth (no snapshot per pixel) while still making every discrete action
 * undoable.
 * ---------------------------------------------------------------------------
 */
import { BpmnElement, ELEMENT_DEFAULTS } from './Element.js';
import { BpmnConnection } from './Connection.js';
import { buildShape, labelAnchor, ensureArrowMarkers, svgEl } from './Shapes.js';

const GRID_SIZE = 20;
const SNAP_THRESHOLD = 6;

export class Canvas {
  /**
   * @param {HTMLElement} container
   * @param {import('./Diagram.js').Diagram} diagram
   * @param {object} callbacks - { onChange, onSelectionChange, onContextMenu, onRequestEditLabel }
   */
  constructor(container, diagram, callbacks = {}) {
    this.container = container;
    this.diagram = diagram;
    this.callbacks = callbacks;

    this.selection = new Set(); // element/connection ids
    this.snapToGrid = true;
    this.showGrid = true;
    this.zoom = 1;
    this.pan = { x: 0, y: 0 };
    this.tool = 'select'; // select | pan | connect:<type>
    this.pendingConnectSource = null;

    this._buildDom();
    this._bindEvents();
    this.render();
  }

  // ---------------------------------------------------------------- DOM setup
  _buildDom() {
    this.svg = svgEl('svg', { class: 'bpmn-svg', width: '100%', height: '100%' });
    ensureArrowMarkers(this.svg);
    this.gridLayer = svgEl('g', { class: 'layer layer-grid', 'data-no-export': 'true' });
    this.connLayer = svgEl('g', { class: 'layer layer-connections' });
    this.nodeLayer = svgEl('g', { class: 'layer layer-nodes' });
    this.overlayLayer = svgEl('g', { class: 'layer layer-overlay', 'data-no-export': 'true' });
    this.viewport = svgEl('g', { class: 'viewport' });
    this.viewport.appendChild(this.gridLayer);
    this.viewport.appendChild(this.connLayer);
    this.viewport.appendChild(this.nodeLayer);
    this.viewport.appendChild(this.overlayLayer);
    this.svg.appendChild(this.viewport);
    this.container.appendChild(this.svg);
  }

  // ------------------------------------------------------------- Event wiring
  _bindEvents() {
    const svg = this.svg;
    svg.addEventListener('mousedown', (e) => this._onMouseDown(e));
    window.addEventListener('mousemove', (e) => this._onMouseMove(e));
    window.addEventListener('mouseup', (e) => this._onMouseUp(e));
    svg.addEventListener('dblclick', (e) => this._onDblClick(e));
    svg.addEventListener('contextmenu', (e) => this._onContextMenu(e));
    svg.addEventListener('wheel', (e) => this._onWheel(e), { passive: false });

    // Drag/drop from the HTML toolbox
    this.container.addEventListener('dragover', (e) => e.preventDefault());
    this.container.addEventListener('drop', (e) => this._onDrop(e));
  }

  // ---------------------------------------------------------- Coordinate math
  screenToCanvas(clientX, clientY) {
    const rect = this.svg.getBoundingClientRect();
    return {
      x: (clientX - rect.left - this.pan.x) / this.zoom,
      y: (clientY - rect.top - this.pan.y) / this.zoom,
    };
  }

  snap(v) { return this.snapToGrid ? Math.round(v / GRID_SIZE) * GRID_SIZE : v; }

  canvasToScreen(x, y) {
    const rect = this.svg.getBoundingClientRect();
    return { x: rect.left + this.pan.x + x * this.zoom, y: rect.top + this.pan.y + y * this.zoom };
  }

  // -------------------------------------------------------------- Public API
  setTool(tool) {
    this.tool = tool;
    this.pendingConnectSource = null;
    this._clearTempConnection();
    this.container.dataset.tool = tool.split(':')[0];
  }

  /**
   * Start a connection drag from an external trigger (the ContextPad's
   * connect handle) rather than from a canvas mousedown. Subsequent
   * window-level mousemove/mouseup (already bound in _bindEvents) drive the
   * rest of the interaction identically to a canvas-originated drag.
   */
  beginConnectDrag(sourceId, type = 'sequence-flow') {
    this.tool = `connect:${type}`;
    this.container.dataset.tool = 'connect';
    this.pendingConnectSource = sourceId;
    this._drag = { mode: 'connect', sourceId, type };
    this.setSelection([sourceId]);
  }

  /** Topmost node whose bounding box contains the given canvas-space point, or null. */
  _nodeAtPoint(pt) {
    for (let i = this.diagram.elements.length - 1; i >= 0; i--) {
      const el = this.diagram.elements[i];
      if (el.category === 'pool') continue; // pools sit behind everything; don't let them steal drops
      if (pt.x >= el.x && pt.x <= el.x + el.w && pt.y >= el.y && pt.y <= el.y + el.h) return el.id;
    }
    // fall back to pools if nothing else matched
    for (let i = this.diagram.elements.length - 1; i >= 0; i--) {
      const el = this.diagram.elements[i];
      if (el.category !== 'pool') continue;
      if (pt.x >= el.x && pt.x <= el.x + el.w && pt.y >= el.y && pt.y <= el.y + el.h) return el.id;
    }
    return null;
  }

  /** The single selected BpmnElement, or null (used by the ContextPad to anchor itself). */
  getSingleSelectedElement() {
    const items = this.getSelectedItems();
    return items.length === 1 && items[0] instanceof BpmnElement ? items[0] : null;
  }

  get isDragging() { return !!this._drag; }

  addElementAt(type, x, y) {
    const def = ELEMENT_DEFAULTS[type];
    const el = new BpmnElement(type, this.snap(x - def.w / 2), this.snap(y - def.h / 2));
    this.diagram.addElement(el);
    this.render();
    this.setSelection([el.id]);
    this._commit();
    return el;
  }

  setSelection(ids) {
    this.selection = new Set(ids);
    this._renderSelection();
    this.callbacks.onSelectionChange?.(this.getSelectedItems());
  }

  getSelectedItems() {
    const items = [];
    for (const id of this.selection) {
      items.push(this.diagram.findElement(id) || this.diagram.findConnection(id));
    }
    return items.filter(Boolean);
  }

  deleteSelection() {
    if (this.selection.size === 0) return false;
    for (const id of this.selection) {
      if (this.diagram.findElement(id)) this.diagram.removeElement(id);
      else this.diagram.removeConnection(id);
    }
    this.setSelection([]);
    this.render();
    this._commit();
    return true;
  }

  zoomBy(factor, centerClient) {
    const rect = this.svg.getBoundingClientRect();
    const cx = centerClient ? centerClient.x - rect.left : rect.width / 2;
    const cy = centerClient ? centerClient.y - rect.top : rect.height / 2;
    const worldX = (cx - this.pan.x) / this.zoom;
    const worldY = (cy - this.pan.y) / this.zoom;
    this.zoom = Math.min(4, Math.max(0.15, this.zoom * factor));
    this.pan.x = cx - worldX * this.zoom;
    this.pan.y = cy - worldY * this.zoom;
    this._applyViewportTransform();
  }

  zoomTo(z) { this.zoom = Math.min(4, Math.max(0.15, z)); this._applyViewportTransform(); }

  fitToScreen() {
    const b = this.diagram.contentBounds(40);
    const rect = this.svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const scale = Math.min(rect.width / b.w, rect.height / b.h, 2);
    this.zoom = Math.max(0.1, scale);
    this.pan.x = -b.x * this.zoom + (rect.width - b.w * this.zoom) / 2;
    this.pan.y = -b.y * this.zoom + (rect.height - b.h * this.zoom) / 2;
    this._applyViewportTransform();
  }

  resetView() { this.zoom = 1; this.pan = { x: 40, y: 40 }; this._applyViewportTransform(); }

  _applyViewportTransform() {
    this.viewport.setAttribute('transform', `translate(${this.pan.x},${this.pan.y}) scale(${this.zoom})`);
    this.callbacks.onZoomChange?.(this.zoom);
    this.callbacks.onNeedsReposition?.();
    this._renderGrid();
  }

  // -------------------------------------------------------------- Rendering
  render() {
    this._renderGrid();
    this._renderConnections();
    this._renderNodes();
    this._renderSelection();
    this._applyViewportTransform();
    this.callbacks.onNeedsReposition?.();
  }

  _renderGrid() {
    this.gridLayer.innerHTML = '';
    if (!this.showGrid) return;
    const rect = this.svg.getBoundingClientRect();
    if (!rect.width) return;
    const w = rect.width / this.zoom, h = rect.height / this.zoom;
    const startX = -this.pan.x / this.zoom, startY = -this.pan.y / this.zoom;
    const x0 = Math.floor(startX / GRID_SIZE) * GRID_SIZE;
    const y0 = Math.floor(startY / GRID_SIZE) * GRID_SIZE;
    const path = [];
    for (let x = x0; x < startX + w; x += GRID_SIZE) path.push(`M${x} ${startY} V ${startY + h}`);
    for (let y = y0; y < startY + h; y += GRID_SIZE) path.push(`M${startX} ${y} H ${startX + w}`);
    this.gridLayer.appendChild(svgEl('path', { d: path.join(' '), stroke: 'var(--grid-line)', 'stroke-width': 1 / this.zoom, fill: 'none' }));
  }

  _renderNodes() {
    this.nodeLayer.innerHTML = '';
    // Pools render behind everything else so other shapes sit on top visually
    const ordered = [...this.diagram.elements].sort((a, b) => (a.category === 'pool' ? -1 : 0) - (b.category === 'pool' ? -1 : 0));
    for (const el of ordered) this.nodeLayer.appendChild(this._buildNodeGroup(el));
  }

  _buildNodeGroup(el) {
    const g = svgEl('g', { class: 'node', 'data-id': el.id, transform: `translate(${el.x},${el.y})` });
    g.appendChild(buildShape(el));
    if (el.label) {
      const anchor = labelAnchor(el);
      const text = svgEl('text', {
        x: anchor.x, y: anchor.y, 'text-anchor': anchor.anchor || 'middle',
        'dominant-baseline': anchor.dominant || 'middle',
        fill: el.style.textColor, 'font-size': el.style.fontSize, class: 'node-label',
      });
      text.textContent = el.label;
      g.appendChild(text);
    }
    g.style.cursor = 'move';
    return g;
  }

  _renderConnections() {
    this.connLayer.innerHTML = '';
    for (const c of this.diagram.connections) {
      const src = this.diagram.findElement(c.sourceId);
      const tgt = this.diagram.findElement(c.targetId);
      if (!src || !tgt) continue;
      this.connLayer.appendChild(this._buildConnectionGroup(c, src, tgt));
    }
  }

  /**
   * Straight-line intersection with the rectangle bounds of `from`, pointed
   * at `toPoint`. `toPoint` is always a plain {x, y} - callers that want to
   * point at another element must pass its center explicitly (e.g.
   * {x: el.cx, y: el.cy}). This keeps the math correct whether the target
   * is a real node or just the live mouse position while drawing a
   * connection.
   */
  _edgeAnchor(from, toPoint) {
    const cx = from.cx, cy = from.cy;
    const dx = toPoint.x - cx, dy = toPoint.y - cy;
    if (dx === 0 && dy === 0) return { x: cx, y: cy };
    const hw = from.w / 2, hh = from.h / 2;
    const scale = 1 / Math.max(Math.abs(dx) / hw, Math.abs(dy) / hh);
    return { x: cx + dx * scale, y: cy + dy * scale };
  }

  _buildConnectionGroup(c, src, tgt) {
    const p1 = this._edgeAnchor(src, { x: tgt.cx, y: tgt.cy });
    const p2 = this._edgeAnchor(tgt, { x: src.cx, y: src.cy });
    const g = svgEl('g', { class: 'connection', 'data-id': c.id });
    const marker = c.style.arrow === 'solid' ? 'url(#arrow-solid)' : c.style.arrow === 'open' ? 'url(#arrow-open)' : null;
    const line = svgEl('line', {
      x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y,
      stroke: c.style.stroke, 'stroke-width': 2, 'stroke-dasharray': c.style.dash,
      'marker-end': marker,
    });
    g.appendChild(line);
    // wide invisible hit-area for easier selection/click
    g.appendChild(svgEl('line', { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, stroke: 'transparent', 'stroke-width': 14, class: 'hit-area' }));
    if (c.label) {
      const mx = (p1.x + p2.x) / 2, my = (p1.y + p2.y) / 2;
      const bg = svgEl('rect', { x: mx - 4, y: my - 8, width: c.label.length * 6.4 + 8, height: 16, fill: 'var(--canvas-bg)' });
      const text = svgEl('text', { x: mx, y: my + 4, 'text-anchor': 'start', 'font-size': 11, fill: 'var(--text)' });
      text.textContent = c.label;
      g.appendChild(bg);
      g.appendChild(text);
    }
    return g;
  }

  _renderSelection() {
    this.overlayLayer.innerHTML = '';
    const items = this.getSelectedItems();
    for (const item of items) {
      if (item instanceof BpmnElement) this._renderNodeSelection(item);
      else if (item instanceof BpmnConnection) this._renderConnectionSelection(item);
    }
    if (items.length === 1 && items[0] instanceof BpmnElement) this._renderResizeHandles(items[0]);
  }

  _renderNodeSelection(el) {
    this.overlayLayer.appendChild(svgEl('rect', {
      x: el.x - 4, y: el.y - 4, width: el.w + 8, height: el.h + 8,
      fill: 'none', stroke: 'var(--accent)', 'stroke-width': 1.5, 'stroke-dasharray': '4,3', rx: 4,
    }));
  }

  _renderConnectionSelection(c) {
    const src = this.diagram.findElement(c.sourceId), tgt = this.diagram.findElement(c.targetId);
    if (!src || !tgt) return;
    const p1 = this._edgeAnchor(src, { x: tgt.cx, y: tgt.cy }), p2 = this._edgeAnchor(tgt, { x: src.cx, y: src.cy });
    this.overlayLayer.appendChild(svgEl('line', { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, stroke: 'var(--accent)', 'stroke-width': 4, opacity: 0.35 }));
  }

  _renderResizeHandles(el) {
    if (el.category === 'event' || el.category === 'gateway') return; // fixed-size symbols
    const handles = [
      ['nw', el.x, el.y], ['n', el.x + el.w / 2, el.y], ['ne', el.x + el.w, el.y],
      ['w', el.x, el.y + el.h / 2], ['e', el.x + el.w, el.y + el.h / 2],
      ['sw', el.x, el.y + el.h], ['s', el.x + el.w / 2, el.y + el.h], ['se', el.x + el.w, el.y + el.h],
    ];
    for (const [dir, x, y] of handles) {
      const r = svgEl('rect', {
        x: x - 5, y: y - 5, width: 10, height: 10, fill: '#ffffff', stroke: 'var(--accent)', 'stroke-width': 1.5,
        class: 'resize-handle', 'data-dir': dir, 'data-id': el.id, cursor: `${dir}-resize`,
      });
      this.overlayLayer.appendChild(r);
    }
  }

  // ------------------------------------------------------------ Interaction
  _onMouseDown(e) {
    if (e.button === 1 || (e.button === 0 && this.tool === 'pan')) {
      this._drag = { mode: 'pan', startX: e.clientX, startY: e.clientY, panStart: { ...this.pan } };
      return;
    }
    const handle = e.target.closest('.resize-handle');
    const nodeG = e.target.closest('.node');
    const connG = e.target.closest('.connection');
    const pt = this.screenToCanvas(e.clientX, e.clientY);

    if (handle) {
      const el = this.diagram.findElement(handle.dataset.id);
      this._drag = { mode: 'resize', dir: handle.dataset.dir, el, start: { x: el.x, y: el.y, w: el.w, h: el.h }, startPt: pt };
      return;
    }

    if (this.tool.startsWith('connect:')) {
      if (nodeG) this._handleConnectClick(nodeG.dataset.id);
      return;
    }

    if (nodeG) {
      const id = nodeG.dataset.id;
      if (e.shiftKey) {
        const s = new Set(this.selection); s.has(id) ? s.delete(id) : s.add(id); this.setSelection([...s]);
      } else if (!this.selection.has(id)) {
        this.setSelection([id]);
      }
      const starts = {};
      for (const sid of this.selection) { const el = this.diagram.findElement(sid); if (el) starts[sid] = { x: el.x, y: el.y }; }
      this._drag = { mode: 'move', startPt: pt, starts };
      return;
    }

    if (connG) {
      this.setSelection([connG.dataset.id]);
      return;
    }

    // Empty canvas: start marquee selection
    if (!e.shiftKey) this.setSelection([]);
    this._drag = { mode: 'marquee', startPt: pt, startClient: { x: e.clientX, y: e.clientY } };
    this._marqueeRect = svgEl('rect', { fill: 'var(--accent)', opacity: 0.12, stroke: 'var(--accent)', 'stroke-width': 1 });
    this.overlayLayer.appendChild(this._marqueeRect);
  }

  _onMouseMove(e) {
    if (!this._drag) {
      this._updateHoverPreview(e);
      return;
    }
    const d = this._drag;
    if (d.mode === 'connect') {
      this._updateHoverPreview(e);
      return;
    }
    if (d.mode === 'pan') {
      this.pan.x = d.panStart.x + (e.clientX - d.startX);
      this.pan.y = d.panStart.y + (e.clientY - d.startY);
      this._applyViewportTransform();
      return;
    }
    const pt = this.screenToCanvas(e.clientX, e.clientY);

    if (d.mode === 'move') {
      const dx = pt.x - d.startPt.x, dy = pt.y - d.startPt.y;
      let guideX = null, guideY = null;
      for (const [id, start] of Object.entries(d.starts)) {
        const el = this.diagram.findElement(id);
        let nx = start.x + dx, ny = start.y + dy;
        const snapped = this._alignmentSnap(el, nx, ny);
        nx = snapped.x; ny = snapped.y;
        if (snapped.guideX !== null) guideX = snapped.guideX;
        if (snapped.guideY !== null) guideY = snapped.guideY;
        el.moveTo(this.snapToGrid && !snapped.usedGuideX ? this.snap(nx) : nx, this.snapToGrid && !snapped.usedGuideY ? this.snap(ny) : ny);
      }
      this._renderNodes(); this._renderConnections(); this._renderSelection();
      this._renderGuides(guideX, guideY);
      return;
    }

    if (d.mode === 'resize') {
      const el = d.el;
      let { x, y, w, h } = d.start;
      const dx = pt.x - d.startPt.x, dy = pt.y - d.startPt.y;
      if (d.dir.includes('e')) w = d.start.w + dx;
      if (d.dir.includes('s')) h = d.start.h + dy;
      if (d.dir.includes('w')) { w = d.start.w - dx; x = d.start.x + dx; }
      if (d.dir.includes('n')) { h = d.start.h - dy; y = d.start.y + dy; }
      el.x = this.snap(x); el.y = this.snap(y);
      el.resize(this.snap(w), this.snap(h));
      this._renderNodes(); this._renderConnections(); this._renderSelection();
      return;
    }

    if (d.mode === 'marquee') {
      const x = Math.min(pt.x, d.startPt.x), y = Math.min(pt.y, d.startPt.y);
      const w = Math.abs(pt.x - d.startPt.x), h = Math.abs(pt.y - d.startPt.y);
      this._marqueeRect.setAttribute('x', x); this._marqueeRect.setAttribute('y', y);
      this._marqueeRect.setAttribute('width', w); this._marqueeRect.setAttribute('height', h);
      const ids = this.diagram.elements
        .filter((el) => el.x >= x && el.y >= y && el.x + el.w <= x + w && el.y + el.h <= y + h)
        .map((el) => el.id);
      this.setSelection(ids);
      return;
    }
  }

  _onMouseUp(e) {
    if (this._drag && this._drag.mode === 'connect') {
      this._finishConnectDrag(e);
    }
    if (this._drag && (this._drag.mode === 'move' || this._drag.mode === 'resize')) this._commit();
    if (this._drag && this._drag.mode === 'marquee') this._marqueeRect?.remove();
    this._renderGuides(null, null);
    this._drag = null;
  }

  _finishConnectDrag(e) {
    const { sourceId, type } = this._drag;
    const pt = this.screenToCanvas(e.clientX, e.clientY);
    const targetId = this._nodeAtPoint(pt);
    if (targetId && targetId !== sourceId) {
      const conn = new BpmnConnection(type, sourceId, targetId);
      this.diagram.addConnection(conn);
      this.setSelection([conn.id]);
      this._commit();
    } else {
      this.setSelection([sourceId]);
    }
    this.setTool('select');
    this.render();
  }

  _alignmentSnap(el, nx, ny) {
    let guideX = null, guideY = null, usedGuideX = false, usedGuideY = false;
    for (const other of this.diagram.elements) {
      if (other.id === el.id) continue;
      if (Math.abs(other.cx - (nx + el.w / 2)) < SNAP_THRESHOLD) { nx = other.cx - el.w / 2; guideX = other.cx; usedGuideX = true; }
      if (Math.abs(other.x - nx) < SNAP_THRESHOLD) { nx = other.x; guideX = other.x; usedGuideX = true; }
      if (Math.abs((other.x + other.w) - (nx + el.w)) < SNAP_THRESHOLD) { nx = other.x + other.w - el.w; guideX = other.x + other.w; usedGuideX = true; }
      if (Math.abs(other.cy - (ny + el.h / 2)) < SNAP_THRESHOLD) { ny = other.cy - el.h / 2; guideY = other.cy; usedGuideY = true; }
      if (Math.abs(other.y - ny) < SNAP_THRESHOLD) { ny = other.y; guideY = other.y; usedGuideY = true; }
      if (Math.abs((other.y + other.h) - (ny + el.h)) < SNAP_THRESHOLD) { ny = other.y + other.h - el.h; guideY = other.y + other.h; usedGuideY = true; }
    }
    return { x: nx, y: ny, guideX, guideY, usedGuideX, usedGuideY };
  }

  _renderGuides(x, y) {
    const existing = this.overlayLayer.querySelectorAll('.align-guide');
    existing.forEach((n) => n.remove());
    const b = this.diagram.contentBounds(400);
    if (x !== null) this.overlayLayer.appendChild(svgEl('line', { x1: x, y1: b.y, x2: x, y2: b.y + b.h, stroke: '#e0533d', 'stroke-width': 1, class: 'align-guide' }));
    if (y !== null) this.overlayLayer.appendChild(svgEl('line', { x1: b.x, y1: y, x2: b.x + b.w, y2: y, stroke: '#e0533d', 'stroke-width': 1, class: 'align-guide' }));
  }

  _updateHoverPreview(e) {
    // subtle hover affordance for connect mode
    if (!this.tool.startsWith('connect:')) return;
    this.svg.querySelectorAll('.node').forEach((n) => n.classList.remove('connect-hover'));
    const nodeG = e.target.closest('.node');
    if (nodeG) nodeG.classList.add('connect-hover');
    if (this.pendingConnectSource) {
      const pt = this.screenToCanvas(e.clientX, e.clientY);
      const src = this.diagram.findElement(this.pendingConnectSource);
      if (!src) return;
      const p1 = this._edgeAnchor(src, pt);
      let line = this.overlayLayer.querySelector('.temp-connection');
      if (!line) { line = svgEl('line', { class: 'temp-connection', stroke: 'var(--accent)', 'stroke-width': 2, 'stroke-dasharray': '5,3' }); this.overlayLayer.appendChild(line); }
      line.setAttribute('x1', p1.x); line.setAttribute('y1', p1.y);
      line.setAttribute('x2', pt.x); line.setAttribute('y2', pt.y);
    }
  }

  _clearTempConnection() { this.overlayLayer.querySelector('.temp-connection')?.remove(); }

  _handleConnectClick(nodeId) {
    const type = this.tool.split(':')[1];
    if (!this.pendingConnectSource) {
      this.pendingConnectSource = nodeId;
      return;
    }
    if (this.pendingConnectSource !== nodeId) {
      const conn = new BpmnConnection(type, this.pendingConnectSource, nodeId);
      this.diagram.addConnection(conn);
      this.setSelection([conn.id]);
      this._commit();
    }
    this.pendingConnectSource = null;
    this._clearTempConnection();
    this.render();
  }

  _onDblClick(e) {
    const nodeG = e.target.closest('.node');
    const connG = e.target.closest('.connection');
    if (nodeG) this._editLabelInline(this.diagram.findElement(nodeG.dataset.id));
    else if (connG) this._editLabelInline(this.diagram.findConnection(connG.dataset.id));
  }

  _editLabelInline(item) {
    if (!item) return;
    this.callbacks.onRequestEditLabel?.(item, (newLabel) => {
      item.label = newLabel;
      this.render();
      this._commit();
    });
  }

  _onContextMenu(e) {
    e.preventDefault();
    const nodeG = e.target.closest('.node');
    const connG = e.target.closest('.connection');
    const id = nodeG?.dataset.id || connG?.dataset.id;
    if (id && !this.selection.has(id)) this.setSelection([id]);
    this.callbacks.onContextMenu?.(e.clientX, e.clientY, this.getSelectedItems());
  }

  _onWheel(e) {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      this.zoomBy(e.deltaY < 0 ? 1.1 : 0.9, { x: e.clientX, y: e.clientY });
    } else {
      this.pan.x -= e.deltaX; this.pan.y -= e.deltaY;
      this._applyViewportTransform();
    }
  }

  _onDrop(e) {
    e.preventDefault();
    const type = e.dataTransfer.getData('text/bpmn-type');
    if (!type) return;
    const pt = this.screenToCanvas(e.clientX, e.clientY);
    this.addElementAt(type, pt.x, pt.y);
  }

  _commit() { this.callbacks.onChange?.(); }
}
