/**
 * modules/Storage.js
 * ---------------------------------------------------------------------------
 * Persistence: save/open project JSON files and autosave to localStorage.
 * ---------------------------------------------------------------------------
 */
const AUTOSAVE_KEY = 'bpmn-editor:autosave:v1';

export class Storage {
  /** Serialize the diagram model to a project JSON object. */
  static serialize(diagram) {
    return {
      formatVersion: '1.0',
      savedAt: new Date().toISOString(),
      elements: diagram.elements.map((e) => e.toJSON()),
      connections: diagram.connections.map((c) => c.toJSON()),
      viewport: diagram.viewport || { x: 0, y: 0, zoom: 1 },
    };
  }

  /** Trigger a browser download of the given JSON project. */
  static downloadJSON(diagram, filename = 'diagram.bpmn.json') {
    const json = JSON.stringify(Storage.serialize(diagram), null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    Storage._downloadBlob(blob, filename);
  }

  static _downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /** Open a file picker and resolve with the parsed project JSON. */
  static openJSONFile() {
    return new Promise((resolve, reject) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'application/json,.json';
      input.onchange = () => {
        const file = input.files[0];
        if (!file) return reject(new Error('No file selected'));
        const reader = new FileReader();
        reader.onload = () => {
          try { resolve(JSON.parse(reader.result)); }
          catch (err) { reject(err); }
        };
        reader.onerror = reject;
        reader.readAsText(file);
      };
      input.click();
    });
  }

  static autosave(diagram) {
    try {
      localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(Storage.serialize(diagram)));
    } catch (err) {
      console.warn('Autosave failed:', err);
    }
  }

  static loadAutosave() {
    try {
      const raw = localStorage.getItem(AUTOSAVE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (err) {
      console.warn('Autosave read failed:', err);
      return null;
    }
  }

  static clearAutosave() {
    localStorage.removeItem(AUTOSAVE_KEY);
  }
}
