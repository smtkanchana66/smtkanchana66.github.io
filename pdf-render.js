/* pdf-render.js: shows every <div class="pdf-embed" data-pdf="/pdf/file.pdf"> as readable pages (PDF.js). */
(function () {
  var BASE = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/';
  var lib;

  var css = document.createElement('style');
  css.textContent =
    '.pdf-view{margin:12px 0;border:1px solid #000;background:#fff;font-size:14px}' +
    '.pdf-bar{display:flex;gap:12px;flex-wrap:wrap;padding:4px 8px;border-bottom:1px solid #000}' +
    '.pdf-bar span{margin-right:auto;font-weight:bold;overflow-wrap:anywhere}' +
    '.pdf-pages{max-height:80vh;overflow-y:auto;background:#e8e8e8;padding:8px}' +
    '.pdf-page{margin:0 auto 8px;background:#fff;width:100%}' +
    '.pdf-page canvas{display:block;width:100%!important;height:100%!important;margin:0!important}' +
    '.pdf-msg{padding:12px}';
  document.head.appendChild(css);

  function load() {
    if (!lib) lib = import(BASE + 'legacy/build/pdf.min.mjs').then(function (p) {
      p.GlobalWorkerOptions.workerSrc = BASE + 'legacy/build/pdf.worker.min.mjs';
      return p;
    }).catch(function (e) { lib = null; throw e; });
    return lib;
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  }

  function draw(page, box) {
    if (box.firstChild || !box.clientWidth) return;
    var base = page.getViewport({ scale: 1 });
    var scale = box.clientWidth / base.width * Math.min(window.devicePixelRatio || 1, 2);
    var vp = page.getViewport({ scale: scale });
    var canvas = el('canvas');
    canvas.width = Math.floor(vp.width);
    canvas.height = Math.floor(vp.height);
    box.appendChild(canvas);
    page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise.catch(function (e) { console.error(e); });
  }

  function render(host) {
    if (host.dataset.pdfReady) return;
    // never render inside the editor, or the canvases would be saved into the post
    if (host.parentElement && host.parentElement.closest('[contenteditable="true"]')) return;
    host.dataset.pdfReady = '1';

    // "/pdf/x.pdf" is looked up next to the page, so sites inside a subfolder work too
    var url = host.getAttribute('data-pdf').replace(/^\/(?!\/)/, '');
    var src = host.pdfSrc || url; // the editor preview supplies the uploaded copy
    var name = host.getAttribute('data-name') || url.split('/').pop();

    var bar = el('div', 'pdf-bar');
    var open = el('a', '', 'Open');
    open.href = url; open.target = '_blank'; open.rel = 'noopener';
    var save = el('a', '', 'Download');
    save.href = src; save.download = name;
    bar.append(el('span', '', name), open, save);
    var pages = el('div', 'pdf-pages');
    pages.appendChild(el('div', 'pdf-msg', 'Loading PDF…'));
    host.className = 'pdf-embed pdf-view';
    host.textContent = '';
    host.append(bar, pages);

    load().then(function (pdfjs) {
      return pdfjs.getDocument({
        url: src, isEvalSupported: false,
        cMapUrl: BASE + 'cmaps/', cMapPacked: true,
        standardFontDataUrl: BASE + 'standard_fonts/'
      }).promise;
    }).then(async function (doc) {
      bar.firstChild.textContent = name + ' (' + doc.numPages + (doc.numPages === 1 ? ' page)' : ' pages)');
      var first = await doc.getPage(1);
      var size = first.getViewport({ scale: 1 });
      pages.textContent = '';
      // draw pages near the screen only, so long PDFs do not run phones out of memory
      var seen = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          var box = en.target;
          box.visible = en.isIntersecting;
          if (!en.isIntersecting) { box.textContent = ''; return; }
          doc.getPage(box.num).then(function (page) {
            var v = page.getViewport({ scale: 1 });
            box.style.aspectRatio = v.width + '/' + v.height;
            if (box.visible) draw(page, box);
          });
        });
      }, { rootMargin: '400px' });
      for (var i = 1; i <= doc.numPages; i++) {
        var box = el('div', 'pdf-page');
        box.num = i;
        box.style.aspectRatio = size.width + '/' + size.height;
        pages.appendChild(box);
        seen.observe(box);
      }
    }).catch(function (e) {
      console.error('PDF failed:', url, e);
      pages.textContent = '';
      pages.appendChild(el('div', 'pdf-msg', 'Could not show this PDF. Use Open or Download above.'));
    });
  }

  function scan() { document.querySelectorAll('.pdf-embed[data-pdf]').forEach(render); }
  // posts are usually inserted after page load, so watch for them
  new MutationObserver(scan).observe(document.documentElement, { childList: true, subtree: true });
  scan();
})();
