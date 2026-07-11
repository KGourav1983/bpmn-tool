/**
 * modules/History.js
 * ---------------------------------------------------------------------------
 * Simple, robust undo/redo implemented with full-state snapshots rather than
 * inverse-command pairs. The diagrams here are small (dozens of elements),
 * so snapshotting is cheap and it guarantees every mutation - drag, resize,
 * label edit, paste, style change - is automatically undoable without each
 * call site having to hand-write an inverse operation.
 * ---------------------------------------------------------------------------
 */
export class History {
  constructor(limit = 100) {
    this.undoStack = [];
    this.redoStack = [];
    this.limit = limit;
    this._suspended = false;
  }

  /** Push the current state (already-serialized plain object) as a new checkpoint. */
  push(state) {
    if (this._suspended) return;
    this.undoStack.push(state);
    if (this.undoStack.length > this.limit) this.undoStack.shift();
    this.redoStack.length = 0;
  }

  canUndo() { return this.undoStack.length > 1; }
  canRedo() { return this.redoStack.length > 0; }

  /** Move one step back; returns the state to restore, or null. */
  undo() {
    if (!this.canUndo()) return null;
    const current = this.undoStack.pop();
    this.redoStack.push(current);
    return this.undoStack[this.undoStack.length - 1];
  }

  /** Move one step forward; returns the state to restore, or null. */
  redo() {
    if (!this.canRedo()) return null;
    const state = this.redoStack.pop();
    this.undoStack.push(state);
    return state;
  }

  clear(initialState) {
    this.undoStack = [initialState];
    this.redoStack = [];
  }
}
