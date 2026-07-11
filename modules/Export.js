/**
 * modules/Export.js
 * ---------------------------------------------------------------------------
 * Rasterizes / serializes the live SVG canvas for PNG, SVG, PDF export and
 * printing. PDF export uses jsPDF (loaded from CDN in index.html); if it
 * isn't available the app falls back to "print to PDF" via window.print().
 * ---------------------------------------------------------------------------
 */
export class Export {
  /** Clone the canvas SVG, trim to content bounds, inline computed styles are
   *  already inline (we render with attributes, not CSS classes) so this is
   *  a straightforward clone + viewBox fit. */
  static _prepareSvgClone(svgEl, contentBounds, padding = 24) {
    const clone = svgEl.cloneNode(true);
    // Remove interactive-only helper layers (selection handles, grid overlay marker defs are fine)
    clone.querySelectorAll('[data-no-export="true"]').forEach((n) => n.remove());
    const x = contentBounds.x - padding;
    const y = contentBounds.y - padding;
    const w = contentBounds.w + padding * 2;
    const h = contentBounds.h + padding * 2;
    clone.setAttribute('viewBox', `${x} ${y} ${w} ${h}`);
    clone.setAttribute('width', w);
    clone.setAttribute('height', h);
    clone.style.background = '#ffffff';
    // paint an explicit background rect so PNG export isn't transparent-black in some renderers
    const bg = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    bg.setAttribute('x', x); bg.setAttribute('y', y);
    bg.setAttribute('width', w); bg.setAttribute('height', h);
    bg.setAttribute('fill', '#ffffff');
    clone.insertBefore(bg, clone.firstChild);
    return { clone, w, h };
  }

  static _svgToString(svgEl) {
    const serializer = new XMLSerializer();
    let src = serializer.serializeToString(svgEl);
    if (!src.match(/^<svg[^>]+xmlns="http:\/\/www\.w3\.org\/2000\/svg"/)) {
      src = src.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
    }
    return src;
  }

  static exportSVG(svgEl, contentBounds, filename = 'diagram.svg') {
    const { clone } = Export._prepareSvgClone(svgEl, contentBounds);
    const src = Export._svgToString(clone);
    const blob = new Blob([src], { type: 'image/svg+xml' });
    Export._download(blob, filename);
  }

  static async exportPNG(svgEl, contentBounds, filename = 'diagram.png', scale = 2) {
    const dataUrl = await Export._svgToPngDataUrl(svgEl, contentBounds, scale);
    const blob = await (await fetch(dataUrl)).blob();
    Export._download(blob, filename);
  }

  static async _svgToPngDataUrl(svgEl, contentBounds, scale = 2) {
    const { clone, w, h } = Export._prepareSvgClone(svgEl, contentBounds);
    const src = Export._svgToString(clone);
    const svgBlob = new Blob([src], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    try {
      const img = await new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = reject;
        image.src = url;
      });
      const canvas = document.createElement('canvas');
      canvas.width = w * scale;
      canvas.height = h * scale;
      const ctx = canvas.getContext('2d');
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0, w, h);
      return canvas.toDataURL('image/png');
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  static async exportPDF(svgEl, contentBounds, filename = 'diagram.pdf') {
    const scale = 2;
    const dataUrl = await Export._svgToPngDataUrl(svgEl, contentBounds, scale);
    const w = contentBounds.w + 48;
    const h = contentBounds.h + 48;

    if (window.jspdf && window.jspdf.jsPDF) {
      const { jsPDF } = window.jspdf;
      const orientation = w >= h ? 'landscape' : 'portrait';
      const pdf = new jsPDF({ orientation, unit: 'pt', format: [w, h] });
      pdf.addImage(dataUrl, 'PNG', 0, 0, w, h);
      pdf.save(filename);
      return;
    }
    // Fallback: open the PNG in a new tab sized for printing to PDF.
    const win = window.open('', '_blank');
    win.document.write(`<img src="${dataUrl}" style="width:100%" onload="window.print()">`);
  }

  static print(svgEl, contentBounds) {
    const { clone, w, h } = Export._prepareSvgClone(svgEl, contentBounds);
    const src = Export._svgToString(clone);
    const win = window.open('', '_blank', 'width=900,height=700');
    win.document.write(`
      <!DOCTYPE html><html><head><title>Print Diagram</title>
      <style>html,body{margin:0;padding:24px;background:#fff;} svg{width:100%;height:auto;}</style>
      </head><body>${src}
      <script>window.onload = () => { window.print(); };<\/script>
      </body></html>
    `);
    win.document.close();
  }

  static _download(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
