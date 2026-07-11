/**
 * modules/PropertiesPanel.js
 * ---------------------------------------------------------------------------
 * Right sidebar. Reflects the current selection (single node/connection) and
 * writes changes straight back onto the model, then asks the app to re-render
 * and commit a history checkpoint via the onChange callback.
 * ---------------------------------------------------------------------------
 */
import { ELEMENT_LABELS } from './Element.js';
import { CONNECTION_STYLES } from './Connection.js';

export class PropertiesPanel {
  constructor(container, { onChange }) {
    this.container = container;
    this.onChange = onChange;
    this.item = null;
    this._renderEmpty();
  }

  setSelection(items) {
    this.item = items.length === 1 ? items[0] : null;
    this._multiCount = items.length;
    this.item ? this._renderForm() : this._renderEmpty();
  }

  _renderEmpty() {
    this.container.innerHTML = `
      <div class="pp-empty">
        ${this._multiCount > 1
          ? `<p><strong>${this._multiCount} elements selected.</strong></p><p>Select a single element to edit its properties.</p>`
          : `<p>No selection.</p><p>Click a shape or connector on the canvas to edit its properties here.</p>`}
      </div>`;
  }

  _field(label, inputHtml) {
    return `<label class="pp-field"><span>${label}</span>${inputHtml}</label>`;
  }

  _renderForm() {
    const item = this.item;
    const isConnection = !!item.sourceId;
    const typeLabel = isConnection ? CONNECTION_STYLES[item.type]?.label : ELEMENT_LABELS[item.type];

    this.container.innerHTML = `
      <div class="pp-form">
        <div class="pp-type-badge">${typeLabel || item.type}</div>
        ${this._field('Name / Label', `<input type="text" data-k="label" value="${this._esc(item.label || '')}">`)}
        ${this._field('Description', `<textarea data-k="description" rows="3">${this._esc(item.description || '')}</textarea>`)}
        ${this._field('ID', `<input type="text" value="${this._esc(item.id)}" readonly class="pp-readonly">`)}
        ${!isConnection ? `
        <div class="pp-row">
          ${this._field('Fill color', `<input type="color" data-k="style.fill" value="${this._toHex(item.style.fill)}">`)}
          ${this._field('Text color', `<input type="color" data-k="style.textColor" value="${this._toHex(item.style.textColor)}">`)}
        </div>` : ''}
        <div class="pp-row">
          ${this._field('Border color', `<input type="color" data-k="style.stroke" value="${this._toHex(item.style.stroke)}">`)}
          ${this._field('Font size', `<input type="number" min="8" max="36" data-k="style.fontSize" value="${item.style.fontSize || 12}">`)}
        </div>
        ${this._field('Border style', `
          <select data-k="style.borderStyle">
            <option value="solid" ${item.style.borderStyle === 'solid' ? 'selected' : ''}>Solid</option>
            <option value="dashed" ${item.style.borderStyle === 'dashed' ? 'selected' : ''}>Dashed</option>
            <option value="dotted" ${item.style.borderStyle === 'dotted' ? 'selected' : ''}>Dotted</option>
          </select>`)}

        <div class="pp-custom-props">
          <div class="pp-custom-head"><span>Custom properties</span><button type="button" class="pp-add-prop">+ Add</button></div>
          <div class="pp-custom-list"></div>
        </div>
      </div>`;

    this.container.querySelectorAll('[data-k]').forEach((el) => {
      el.addEventListener('input', () => this._applyField(el.dataset.k, el.value));
      el.addEventListener('change', () => this._applyField(el.dataset.k, el.value));
    });
    this.container.querySelector('.pp-add-prop').addEventListener('click', () => {
      item.customProperties.push({ key: '', value: '' });
      this._renderCustomProps();
      this._touch();
    });
    this._renderCustomProps();
  }

  _renderCustomProps() {
    const list = this.container.querySelector('.pp-custom-list');
    if (!list) return;
    const item = this.item;
    list.innerHTML = '';
    item.customProperties.forEach((prop, idx) => {
      const row = document.createElement('div');
      row.className = 'pp-custom-row';
      row.innerHTML = `
        <input type="text" placeholder="key" value="${this._esc(prop.key)}" data-idx="${idx}" data-f="key">
        <input type="text" placeholder="value" value="${this._esc(prop.value)}" data-idx="${idx}" data-f="value">
        <button type="button" class="pp-remove-prop" data-idx="${idx}" title="Remove">×</button>`;
      list.appendChild(row);
    });
    list.querySelectorAll('input').forEach((inp) => {
      inp.addEventListener('input', () => {
        item.customProperties[+inp.dataset.idx][inp.dataset.f] = inp.value;
        this._touch();
      });
    });
    list.querySelectorAll('.pp-remove-prop').forEach((btn) => {
      btn.addEventListener('click', () => {
        item.customProperties.splice(+btn.dataset.idx, 1);
        this._renderCustomProps();
        this._touch();
      });
    });
  }

  _applyField(path, value) {
    const parts = path.split('.');
    let target = this.item;
    while (parts.length > 1) target = target[parts.shift()];
    target[parts[0]] = value;
    this._touch(path === 'label');
  }

  _touch(needsRerenderLabel) {
    this.onChange?.(needsRerenderLabel);
  }

  _esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  _toHex(c) {
    if (!c) return '#000000';
    if (c.startsWith('#')) return c.length === 7 ? c : '#000000';
    return '#000000';
  }
}
