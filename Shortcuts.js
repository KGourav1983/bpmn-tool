/**
 * modules/Shortcuts.js
 * ---------------------------------------------------------------------------
 * Central keyboard-shortcut table. Each entry maps a key combo to a handler
 * name that App.js implements. Kept data-driven so the README/help panel can
 * be generated from the same list.
 * ---------------------------------------------------------------------------
 */
export const SHORTCUTS = [
  { combo: 'Ctrl/Cmd + Z', action: 'undo', desc: 'Undo' },
  { combo: 'Ctrl/Cmd + Shift + Z / Ctrl+Y', action: 'redo', desc: 'Redo' },
  { combo: 'Ctrl/Cmd + C', action: 'copy', desc: 'Copy selection' },
  { combo: 'Ctrl/Cmd + X', action: 'cut', desc: 'Cut selection' },
  { combo: 'Ctrl/Cmd + V', action: 'paste', desc: 'Paste' },
  { combo: 'Ctrl/Cmd + D', action: 'duplicate', desc: 'Duplicate selection' },
  { combo: 'Ctrl/Cmd + A', action: 'selectAll', desc: 'Select all' },
  { combo: 'Ctrl/Cmd + S', action: 'save', desc: 'Save project as JSON' },
  { combo: 'Ctrl/Cmd + O', action: 'open', desc: 'Open project JSON' },
  { combo: 'Delete / Backspace', action: 'delete', desc: 'Delete selection' },
  { combo: 'Ctrl/Cmd + +', action: 'zoomIn', desc: 'Zoom in' },
  { combo: 'Ctrl/Cmd + -', action: 'zoomOut', desc: 'Zoom out' },
  { combo: 'Ctrl/Cmd + 0', action: 'zoomFit', desc: 'Fit to screen' },
  { combo: 'Escape', action: 'escape', desc: 'Cancel current tool / deselect' },
];

export function bindShortcuts(handlers) {
  window.addEventListener('keydown', (e) => {
    const meta = e.ctrlKey || e.metaKey;
    const tag = (e.target.tagName || '').toLowerCase();
    const typing = tag === 'input' || tag === 'textarea' || e.target.isContentEditable;

    if (e.key === 'Escape') { handlers.escape?.(); return; }
    if (typing) return; // don't hijack normal text editing

    if (meta && e.key.toLowerCase() === 'z' && e.shiftKey) { e.preventDefault(); handlers.redo?.(); return; }
    if (meta && e.key.toLowerCase() === 'z') { e.preventDefault(); handlers.undo?.(); return; }
    if (meta && e.key.toLowerCase() === 'y') { e.preventDefault(); handlers.redo?.(); return; }
    if (meta && e.key.toLowerCase() === 'c') { e.preventDefault(); handlers.copy?.(); return; }
    if (meta && e.key.toLowerCase() === 'x') { e.preventDefault(); handlers.cut?.(); return; }
    if (meta && e.key.toLowerCase() === 'v') { e.preventDefault(); handlers.paste?.(); return; }
    if (meta && e.key.toLowerCase() === 'd') { e.preventDefault(); handlers.duplicate?.(); return; }
    if (meta && e.key.toLowerCase() === 'a') { e.preventDefault(); handlers.selectAll?.(); return; }
    if (meta && e.key.toLowerCase() === 's') { e.preventDefault(); handlers.save?.(); return; }
    if (meta && e.key.toLowerCase() === 'o') { e.preventDefault(); handlers.open?.(); return; }
    if (meta && (e.key === '=' || e.key === '+')) { e.preventDefault(); handlers.zoomIn?.(); return; }
    if (meta && e.key === '-') { e.preventDefault(); handlers.zoomOut?.(); return; }
    if (meta && e.key === '0') { e.preventDefault(); handlers.zoomFit?.(); return; }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); handlers.delete?.(); return; }
  });
}
