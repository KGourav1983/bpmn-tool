/**
 * modules/Toolbox.js
 * ---------------------------------------------------------------------------
 * Renders the left-hand palette of nodes and connection tools. Nodes support
 * native HTML5 drag-and-drop onto the canvas; connection tools are click-to-
 * arm (click the tool, then click a source node, then a target node) since
 * you cannot drag-and-drop a temporary line via HTML5 DnD.
 * ---------------------------------------------------------------------------
 */
import { ELEMENT_LABELS } from './Element.js';
import { CONNECTION_STYLES } from './Connection.js';

const GROUPS = [
  { title: 'Events', items: ['start-event', 'intermediate-event', 'end-event'] },
  { title: 'Activities', items: ['task', 'user-task', 'service-task'] },
  { title: 'Gateways', items: ['exclusive-gateway', 'parallel-gateway', 'inclusive-gateway'] },
  { title: 'Data & Artifacts', items: ['data-object', 'annotation'] },
  { title: 'Containers', items: ['pool'] },
];

const CONNECTION_ITEMS = ['sequence-flow', 'message-flow', 'association'];

const ICONS = {
  'start-event': '<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.6"/>',
  'end-event': '<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2.6"/>',
  'intermediate-event': '<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="12" cy="12" r="5.2" fill="none" stroke="currentColor" stroke-width="1.2"/>',
  'task': '<rect x="3" y="5" width="18" height="14" rx="3" fill="none" stroke="currentColor" stroke-width="1.6"/>',
  'user-task': '<rect x="3" y="5" width="18" height="14" rx="3" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="9" cy="11" r="1.8" stroke="currentColor" fill="none"/><path d="M6 16c0-2.5 6-2.5 6 0" stroke="currentColor" fill="none" stroke-width="1.2"/>',
  'service-task': '<rect x="3" y="5" width="18" height="14" rx="3" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="12" r="3" stroke="currentColor" fill="none"/>',
  'exclusive-gateway': '<polygon points="12,3 21,12 12,21 3,12" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M9 9l6 6M15 9l-6 6" stroke="currentColor" stroke-width="1.6"/>',
  'parallel-gateway': '<polygon points="12,3 21,12 12,21 3,12" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M12 8v8M8 12h8" stroke="currentColor" stroke-width="1.6"/>',
  'inclusive-gateway': '<polygon points="12,3 21,12 12,21 3,12" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="1.6"/>',
  'data-object': '<path d="M6 3h9l3 3v15H6z" fill="none" stroke="currentColor" stroke-width="1.6"/>',
  'annotation': '<path d="M15 4H8v16h7" fill="none" stroke="currentColor" stroke-width="1.6"/>',
  'pool': '<rect x="3" y="4" width="18" height="16" fill="none" stroke="currentColor" stroke-width="1.6"/><line x1="7" y1="4" x2="7" y2="20" stroke="currentColor" stroke-width="1.6"/>',
  'sequence-flow': '<line x1="3" y1="12" x2="18" y2="12" stroke="currentColor" stroke-width="1.8"/><polygon points="18,8 24,12 18,16" fill="currentColor"/>',
  'message-flow': '<line x1="3" y1="12" x2="18" y2="12" stroke="currentColor" stroke-width="1.8" stroke-dasharray="4,3"/><polygon points="18,8 24,12 18,16" fill="none" stroke="currentColor" stroke-width="1.6"/>',
  'association': '<line x1="3" y1="12" x2="21" y2="12" stroke="currentColor" stroke-width="1.8" stroke-dasharray="2,3"/>',
};

export class Toolbox {
  constructor(container, { onSelectConnectionTool }) {
    this.container = container;
    this.onSelectConnectionTool = onSelectConnectionTool;
    this._render();
  }

  _render() {
    this.container.innerHTML = '';
    for (const group of GROUPS) {
      const section = document.createElement('div');
      section.className = 'tb-group';
      const h = document.createElement('h3');
      h.textContent = group.title;
      section.appendChild(h);
      const grid = document.createElement('div');
      grid.className = 'tb-grid';
      for (const type of group.items) grid.appendChild(this._buildNodeItem(type));
      section.appendChild(grid);
      this.container.appendChild(section);
    }

    const flowSection = document.createElement('div');
    flowSection.className = 'tb-group';
    const h = document.createElement('h3');
    h.textContent = 'Connections';
    flowSection.appendChild(h);
    const list = document.createElement('div');
    list.className = 'tb-list';
    for (const type of CONNECTION_ITEMS) list.appendChild(this._buildConnectionItem(type));
    flowSection.appendChild(list);
    this.container.appendChild(flowSection);
  }

  _buildNodeItem(type) {
    const btn = document.createElement('button');
    btn.className = 'tb-item';
    btn.type = 'button';
    btn.draggable = true;
    btn.title = ELEMENT_LABELS[type];
    btn.innerHTML = `<svg viewBox="0 0 24 24" class="tb-icon">${ICONS[type] || ''}</svg><span>${ELEMENT_LABELS[type]}</span>`;
    btn.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData('text/bpmn-type', type);
      e.dataTransfer.effectAllowed = 'copy';
    });
    return btn;
  }

  _buildConnectionItem(type) {
    const btn = document.createElement('button');
    btn.className = 'tb-item tb-item-flow';
    btn.type = 'button';
    btn.title = CONNECTION_STYLES[type].label;
    btn.dataset.type = type;
    btn.innerHTML = `<svg viewBox="0 0 24 24" class="tb-icon">${ICONS[type] || ''}</svg><span>${CONNECTION_STYLES[type].label}</span>`;
    btn.addEventListener('click', () => {
      this.container.querySelectorAll('.tb-item-flow').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      this.onSelectConnectionTool(type);
    });
    return btn;
  }

  setActiveConnectionTool(type) {
    this.container.querySelectorAll('.tb-item-flow').forEach((b) => b.classList.toggle('active', b.dataset.type === type));
  }
}
