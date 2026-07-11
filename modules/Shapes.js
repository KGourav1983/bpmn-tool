/**
 * modules/Shapes.js
 * ---------------------------------------------------------------------------
 * Pure functions that build the inner SVG markup for each node type.
 * Kept separate from Canvas.js so new BPMN symbols can be added by editing
 * only this file (see README "Extending the app").
 * ---------------------------------------------------------------------------
 */
const SVG_NS = 'http://www.w3.org/2000/svg';
export function svgEl(name, attrs = {}) {
  const el = document.createElementNS(SVG_NS, name);
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null) el.setAttribute(k, v);
  return el;
}

function dashArray(borderStyle) {
  if (borderStyle === 'dashed') return '8,5';
  if (borderStyle === 'dotted') return '2,4';
  return null;
}

/** Build the shape (border) SVG for a node, sized to its w/h, positioned at 0,0 (parent <g> is translated). */
export function buildShape(el) {
  const g = svgEl('g', { class: `shape shape-${el.type}` });
  const s = el.style;
  const dash = dashArray(s.borderStyle);
  const common = { fill: s.fill, stroke: s.stroke, 'stroke-width': s.strokeWidth, 'stroke-dasharray': dash };

  switch (el.type) {
    case 'start-event': {
      g.appendChild(svgEl('circle', { cx: el.w / 2, cy: el.h / 2, r: el.w / 2 - 1, ...common, 'stroke-width': 2 }));
      break;
    }
    case 'end-event': {
      g.appendChild(svgEl('circle', { cx: el.w / 2, cy: el.h / 2, r: el.w / 2 - 1, ...common, 'stroke-width': 4 }));
      break;
    }
    case 'intermediate-event': {
      g.appendChild(svgEl('circle', { cx: el.w / 2, cy: el.h / 2, r: el.w / 2 - 1, ...common }));
      g.appendChild(svgEl('circle', { cx: el.w / 2, cy: el.h / 2, r: el.w / 2 - 6, fill: 'none', stroke: s.stroke, 'stroke-width': 1.5 }));
      break;
    }
    case 'task': case 'user-task': case 'service-task': {
      g.appendChild(svgEl('rect', { x: 1, y: 1, width: el.w - 2, height: el.h - 2, rx: 10, ry: 10, ...common }));
      // small type icon top-left
      if (el.type === 'user-task') {
        const icon = svgEl('g', { transform: 'translate(10,10)', stroke: s.stroke, fill: 'none', 'stroke-width': 1.4 });
        icon.appendChild(svgEl('circle', { cx: 5, cy: 3, r: 3 }));
        icon.appendChild(svgEl('path', { d: 'M0 14 C0 8 10 8 10 14' }));
        g.appendChild(icon);
      } else if (el.type === 'service-task') {
        const icon = svgEl('g', { transform: 'translate(8,8)', stroke: s.stroke, fill: 'none', 'stroke-width': 1.3 });
        icon.appendChild(svgEl('circle', { cx: 6, cy: 6, r: 5 }));
        icon.appendChild(svgEl('circle', { cx: 6, cy: 6, r: 1.6, fill: s.stroke }));
        g.appendChild(icon);
      }
      break;
    }
    case 'exclusive-gateway': {
      const w = el.w, h = el.h;
      g.appendChild(svgEl('polygon', { points: `${w/2},2 ${w-2},${h/2} ${w/2},${h-2} 2,${h/2}`, ...common }));
      g.appendChild(svgEl('path', {
        d: `M ${w*0.36} ${h*0.32} L ${w*0.64} ${h*0.68} M ${w*0.64} ${h*0.32} L ${w*0.36} ${h*0.68}`,
        stroke: s.stroke, 'stroke-width': 2.4, fill: 'none',
      }));
      break;
    }
    case 'parallel-gateway': {
      const w = el.w, h = el.h;
      g.appendChild(svgEl('polygon', { points: `${w/2},2 ${w-2},${h/2} ${w/2},${h-2} 2,${h/2}`, ...common }));
      g.appendChild(svgEl('path', {
        d: `M ${w*0.5} ${h*0.26} L ${w*0.5} ${h*0.74} M ${w*0.26} ${h*0.5} L ${w*0.74} ${h*0.5}`,
        stroke: s.stroke, 'stroke-width': 2.6, fill: 'none',
      }));
      break;
    }
    case 'inclusive-gateway': {
      const w = el.w, h = el.h;
      g.appendChild(svgEl('polygon', { points: `${w/2},2 ${w-2},${h/2} ${w/2},${h-2} 2,${h/2}`, ...common }));
      g.appendChild(svgEl('circle', { cx: w / 2, cy: h / 2, r: w * 0.22, fill: 'none', stroke: s.stroke, 'stroke-width': 2.2 }));
      break;
    }
    case 'data-object': {
      const w = el.w, h = el.h, fold = 12;
      g.appendChild(svgEl('path', {
        d: `M2 2 H${w - fold} L${w - 2} ${fold} V${h - 2} H2 Z`, ...common,
      }));
      g.appendChild(svgEl('path', { d: `M${w - fold} 2 V${fold} H${w - 2} Z`, fill: '#e8e6de', stroke: s.stroke, 'stroke-width': 1 }));
      break;
    }
    case 'annotation': {
      const w = el.w, h = el.h;
      g.appendChild(svgEl('path', { d: `M14 2 H2 V${h - 2} H14`, fill: 'none', stroke: s.stroke, 'stroke-width': 1.6 }));
      break;
    }
    case 'pool': {
      const w = el.w, h = el.h;
      g.appendChild(svgEl('rect', { x: 1, y: 1, width: w - 2, height: h - 2, ...common }));
      g.appendChild(svgEl('rect', { x: 1, y: 1, width: 28, height: h - 2, fill: '#eeece3', stroke: s.stroke, 'stroke-width': s.strokeWidth }));
      break;
    }
    default: {
      g.appendChild(svgEl('rect', { x: 1, y: 1, width: el.w - 2, height: el.h - 2, rx: 6, ...common }));
    }
  }
  return g;
}

/** Where the label should sit relative to the shape's own 0,0 box. */
export function labelAnchor(el) {
  switch (el.type) {
    case 'pool':
      return { x: 28 + (el.w - 28) / 2, y: 16, dominant: 'hanging', rotate: 0 };
    case 'annotation':
      return { x: 20, y: el.h / 2, dominant: 'middle', anchor: 'start' };
    case 'data-object':
      return { x: el.w / 2, y: el.h + 14, dominant: 'hanging' };
    case 'start-event': case 'end-event': case 'intermediate-event':
    case 'exclusive-gateway': case 'parallel-gateway': case 'inclusive-gateway':
      return { x: el.w / 2, y: el.h + 14, dominant: 'hanging' };
    default:
      return { x: el.w / 2, y: el.h / 2, dominant: 'middle' };
  }
}

export function ensureArrowMarkers(svgRoot) {
  if (svgRoot.querySelector('#bpmn-markers')) return;
  const defs = svgRoot.querySelector('defs') || svgRoot.insertBefore(svgEl('defs'), svgRoot.firstChild);
  defs.id = 'bpmn-markers';
  const solid = svgEl('marker', {
    id: 'arrow-solid', viewBox: '0 0 10 10', refX: 9, refY: 5,
    markerWidth: 8, markerHeight: 8, orient: 'auto-start-reverse',
  });
  solid.appendChild(svgEl('path', { d: 'M0,0 L10,5 L0,10 z', fill: '#3b3a36' }));
  const open = svgEl('marker', {
    id: 'arrow-open', viewBox: '0 0 10 10', refX: 9, refY: 5,
    markerWidth: 8, markerHeight: 8, orient: 'auto-start-reverse',
  });
  open.appendChild(svgEl('path', { d: 'M1,1 L9,5 L1,9', fill: 'none', stroke: '#3b3a36', 'stroke-width': 1.5 }));
  defs.appendChild(solid);
  defs.appendChild(open);
}
