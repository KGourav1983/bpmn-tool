/**
 * modules/Diagram.js
 * ---------------------------------------------------------------------------
 * Container for the whole document: nodes + connections + viewport.
 * This is the object that gets snapshotted by History and serialized by
 * Storage. It has no rendering or DOM knowledge - Canvas.js owns that.
 * ---------------------------------------------------------------------------
 */
import { BpmnElement } from './Element.js';
import { BpmnConnection } from './Connection.js';

export class Diagram {
  constructor() {
    this.elements = [];     // BpmnElement[]
    this.connections = [];  // BpmnConnection[]
    this.viewport = { x: 0, y: 0, zoom: 1 };
  }

  addElement(el) { this.elements.push(el); return el; }
  addConnection(c) { this.connections.push(c); return c; }

  findElement(id) { return this.elements.find((e) => e.id === id) || null; }
  findConnection(id) { return this.connections.find((c) => c.id === id) || null; }

  removeElement(id) {
    this.elements = this.elements.filter((e) => e.id !== id);
    // Cascade: drop any connection touching the removed node.
    this.connections = this.connections.filter((c) => c.sourceId !== id && c.targetId !== id);
  }

  removeConnection(id) {
    this.connections = this.connections.filter((c) => c.id !== id);
  }

  /** Bounding box around all content, used for export/fit-to-screen. */
  contentBounds(padding = 0) {
    if (this.elements.length === 0) return { x: 0, y: 0, w: 800, h: 600 };
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const e of this.elements) {
      minX = Math.min(minX, e.x); minY = Math.min(minY, e.y);
      maxX = Math.max(maxX, e.x + e.w); maxY = Math.max(maxY, e.y + e.h);
    }
    return { x: minX - padding, y: minY - padding, w: (maxX - minX) + padding * 2, h: (maxY - minY) + padding * 2 };
  }

  toJSON() {
    return {
      elements: this.elements.map((e) => e.toJSON()),
      connections: this.connections.map((c) => c.toJSON()),
      viewport: this.viewport,
    };
  }

  loadFromJSON(data) {
    this.elements = (data.elements || []).map((e) => BpmnElement.fromJSON(e));
    this.connections = (data.connections || []).map((c) => BpmnConnection.fromJSON(c));
    this.viewport = data.viewport || { x: 0, y: 0, zoom: 1 };
  }

  clear() {
    this.elements = [];
    this.connections = [];
  }
}
