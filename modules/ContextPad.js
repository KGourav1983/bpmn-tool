/**
 * modules/ContextPad.js
 * ---------------------------------------------------------------------------
 * Mirrors bpmn-js's "Context Pad": a small floating cluster of icons that
 * appears next to the currently selected shape. The key interaction is the
 * connect handle - press and drag from it onto another shape to draw a
 * connection immediately, with a live preview line, exactly like
 * diagram-js's context-pad + connect + connection-preview modules.
 *
 * Modifiers held down when starting the drag choose the flow type, mirroring
 * how real BPMN tools let you pick a connection type without leaving the
 * canvas:
 *   plain drag  -> Sequence Flow
 *   Alt + drag  -> Message Flow
 *   Shift + drag -> Association
 * ---------------------------------------------------------------------------
 */
const ICONS = {
  connect: '<path d="M4 16 L16 4" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/><circle cx="4" cy="16" r="2.4" fill="currentColor"/><circle cx="16" cy="4" r="2.4" fill="none" stroke="currentColor" stroke-width="1.6"/>',
  duplicate: '<rect x="3" y="3" width="11" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="7" y="7" width="11" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/>',
  del: '<path d="M4 5h13M8 5V3.5h5V5M6 5l1 12.5h7L15 5" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
};

export class ContextPad {
  constructor({ onConnectStart, onDuplicate, onDelete }) {
    this.onConnectStart = onConnectStart;
    this.onDuplicate = onDuplicate;
    this.onDelete = onDelete;
    this.currentItem = null;

    this.el = document.createElement('div');
    this.el.className = 'context-pad';
    this.el.style.display = 'none';
    document.body.appendChild(this.el);

    this._buildButtons();
  }

  _buildButtons() {
    this.connectBtn = this._makeButton('connect', 'Drag to connect (Alt: message flow, Shift: association)');
    this.duplicateBtn = this._makeButton('duplicate', 'Duplicate (Ctrl/Cmd+D)');
    this.deleteBtn = this._makeButton('del', 'Delete (Del)');
    this.el.appendChild(this.connectBtn);
    this.el.appendChild(this.duplicateBtn);
    this.el.appendChild(this.deleteBtn);

    this.connectBtn.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!this.currentItem) return;
      let type = 'sequence-flow';
      if (e.altKey) type = 'message-flow';
      else if (e.shiftKey) type = 'association';
      this.onConnectStart?.(this.currentItem.id, type, e);
    });
    this.duplicateBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onDuplicate?.();
    });
    this.deleteBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onDelete?.();
    });
  }

  _makeButton(iconKey, title) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `context-pad-btn context-pad-${iconKey}`;
    btn.title = title;
    btn.innerHTML = `<svg viewBox="0 0 20 20">${ICONS[iconKey]}</svg>`;
    return btn;
  }

  /** @param {object} item - the selected BpmnElement @param {{x:number,y:number}} anchorScreenPt - top-right corner in screen coords */
  show(item, anchorScreenPt) {
    this.currentItem = item;
    this.el.style.display = 'flex';
    this.el.style.left = `${anchorScreenPt.x + 8}px`;
    this.el.style.top = `${anchorScreenPt.y - 8}px`;
  }

  hide() {
    this.currentItem = null;
    this.el.style.display = 'none';
  }
}
