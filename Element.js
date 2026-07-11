/**
 * modules/Element.js
 * ---------------------------------------------------------------------------
 * Object model for every shape that can live on the BPMN canvas.
 *
 * BpmnElement is the base class for all NODES (events, tasks, gateways,
 * data objects, annotations, pools). BpmnConnection (see Connection.js)
 * is the base class for all EDGES (sequence/message flow, association).
 *
 * Each element only stores plain data (position, size, label, style,
 * custom properties). Rendering is done by Canvas.js, which reads this
 * data and produces SVG. Keeping data and rendering separate makes the
 * model trivial to serialize to JSON for save/load and undo/redo.
 * ---------------------------------------------------------------------------
 */

/** Monotonically increasing id generator, namespaced by prefix. */
let __idCounter = 0;
export function nextId(prefix = 'el') {
  __idCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${__idCounter}`;
}

/** Default pixel geometry for every node type in the toolbox. */
export const ELEMENT_DEFAULTS = {
  'start-event':        { w: 40,  h: 40,  category: 'event',    label: 'Start' },
  'end-event':           { w: 40,  h: 40,  category: 'event',    label: 'End' },
  'intermediate-event':  { w: 40,  h: 40,  category: 'event',    label: 'Intermediate' },
  'task':                { w: 120, h: 80,  category: 'activity', label: 'Task' },
  'user-task':           { w: 120, h: 80,  category: 'activity', label: 'User Task' },
  'service-task':        { w: 120, h: 80,  category: 'activity', label: 'Service Task' },
  'exclusive-gateway':   { w: 50,  h: 50,  category: 'gateway',  label: '' },
  'parallel-gateway':    { w: 50,  h: 50,  category: 'gateway',  label: '' },
  'inclusive-gateway':   { w: 50,  h: 50,  category: 'gateway',  label: '' },
  'data-object':         { w: 46,  h: 60,  category: 'data',     label: 'Data Object' },
  'annotation':          { w: 140, h: 60,  category: 'artifact', label: 'Annotation text' },
  'pool':                { w: 640, h: 220, category: 'pool',     label: 'Pool' },
};

/** Human-readable names shown in the toolbox and properties panel. */
export const ELEMENT_LABELS = {
  'start-event': 'Start Event',
  'end-event': 'End Event',
  'intermediate-event': 'Intermediate Event',
  'task': 'Task',
  'user-task': 'User Task',
  'service-task': 'Service Task',
  'exclusive-gateway': 'Exclusive Gateway',
  'parallel-gateway': 'Parallel Gateway',
  'inclusive-gateway': 'Inclusive Gateway',
  'data-object': 'Data Object',
  'annotation': 'Annotation',
  'pool': 'Swimlane / Pool',
};

export class BpmnElement {
  /**
   * @param {string} type - one of ELEMENT_DEFAULTS keys
   * @param {number} x - canvas x (top-left)
   * @param {number} y - canvas y (top-left)
   * @param {object} [opts]
   */
  constructor(type, x, y, opts = {}) {
    const def = ELEMENT_DEFAULTS[type] || { w: 100, h: 60, category: 'activity', label: type };
    this.id = opts.id || nextId('node');
    this.type = type;
    this.category = def.category;
    this.x = x;
    this.y = y;
    this.w = opts.w ?? def.w;
    this.h = opts.h ?? def.h;
    this.label = opts.label ?? def.label;
    this.description = opts.description || '';
    this.customProperties = opts.customProperties || []; // [{key,value}]
    this.style = Object.assign({
      fill: this.category === 'pool' ? '#ffffff' : '#fdfdfb',
      stroke: '#3b3a36',
      strokeWidth: 2,
      fontSize: 12,
      borderStyle: 'solid', // solid | dashed | dotted
      textColor: '#26251f',
    }, opts.style || {});
  }

  get cx() { return this.x + this.w / 2; }
  get cy() { return this.y + this.h / 2; }

  /** Bounding box, used for hit-testing, selection box, alignment guides. */
  bbox() { return { x: this.x, y: this.y, w: this.w, h: this.h }; }

  moveTo(x, y) { this.x = x; this.y = y; }

  resize(w, h) {
    this.w = Math.max(this._minW(), w);
    this.h = Math.max(this._minH(), h);
  }

  _minW() { return this.category === 'event' || this.category === 'gateway' ? 30 : 40; }
  _minH() { return this._minW(); }

  toJSON() {
    return {
      id: this.id, type: this.type, category: this.category,
      x: this.x, y: this.y, w: this.w, h: this.h,
      label: this.label, description: this.description,
      customProperties: this.customProperties, style: this.style,
    };
  }

  static fromJSON(data) {
    const el = new BpmnElement(data.type, data.x, data.y, {
      id: data.id, w: data.w, h: data.h, label: data.label,
      description: data.description, customProperties: data.customProperties,
      style: data.style,
    });
    return el;
  }
}
