/**
 * modules/ContextMenu.js
 * ---------------------------------------------------------------------------
 * A minimal, dependency-free right-click menu. Actions are supplied by the
 * caller as {label, action, disabled?} entries so App.js stays the single
 * source of truth for what each command does.
 * ---------------------------------------------------------------------------
 */
export class ContextMenu {
  constructor() {
    this.el = document.createElement('div');
    this.el.className = 'context-menu';
    this.el.style.display = 'none';
    document.body.appendChild(this.el);
    document.addEventListener('click', () => this.hide());
    document.addEventListener('scroll', () => this.hide(), true);
    window.addEventListener('resize', () => this.hide());
  }

  show(x, y, items) {
    this.el.innerHTML = '';
    for (const item of items) {
      if (item.separator) {
        const hr = document.createElement('div');
        hr.className = 'context-menu-sep';
        this.el.appendChild(hr);
        continue;
      }
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'context-menu-item';
      row.textContent = item.label;
      row.disabled = !!item.disabled;
      row.addEventListener('click', (e) => { e.stopPropagation(); this.hide(); item.action?.(); });
      this.el.appendChild(row);
    }
    this.el.style.display = 'block';
    const menuRect = this.el.getBoundingClientRect();
    const px = Math.min(x, window.innerWidth - menuRect.width - 8);
    const py = Math.min(y, window.innerHeight - menuRect.height - 8);
    this.el.style.left = `${px}px`;
    this.el.style.top = `${py}px`;
  }

  hide() { this.el.style.display = 'none'; }
}
