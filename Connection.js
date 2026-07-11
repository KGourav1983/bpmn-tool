/**
 * modules/Connection.js
 * ---------------------------------------------------------------------------
 * Model for edges between two nodes: Sequence Flow, Message Flow, Association.
 * Connections store only source/target ids + waypoints; Canvas.js computes
 * the actual anchor points against the live element geometry each render.
 * ---------------------------------------------------------------------------
 */
import { nextId } from './Element.js';

export const CONNECTION_STYLES = {
  'sequence-flow': { stroke: '#3b3a36', dash: null,      arrow: 'solid', label: 'Sequence Flow' },
  'message-flow':  { stroke: '#3b3a36', dash: '6,4',      arrow: 'open',  label: 'Message Flow' },
  'association':   { stroke: '#3b3a36', dash: '2,3',      arrow: 'none',  label: 'Association' },
};

export class BpmnConnection {
  constructor(type, sourceId, targetId, opts = {}) {
    this.id = opts.id || nextId('flow');
    this.type = type; // sequence-flow | message-flow | association
    this.sourceId = sourceId;
    this.targetId = targetId;
    this.label = opts.label || '';
    this.description = opts.description || '';
    this.customProperties = opts.customProperties || [];
    this.waypoints = opts.waypoints || null; // optional manual bend points
    this.style = Object.assign({}, CONNECTION_STYLES[type], opts.style || {});
  }

  toJSON() {
    return {
      id: this.id, type: this.type, sourceId: this.sourceId, targetId: this.targetId,
      label: this.label, description: this.description,
      customProperties: this.customProperties, waypoints: this.waypoints, style: this.style,
    };
  }

  static fromJSON(data) {
    return new BpmnConnection(data.type, data.sourceId, data.targetId, {
      id: data.id, label: data.label, description: data.description,
      customProperties: data.customProperties, waypoints: data.waypoints, style: data.style,
    });
  }
}
