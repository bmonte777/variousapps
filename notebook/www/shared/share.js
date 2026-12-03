/*
 * Notebook: "Share as PDF" for one note or one ship.
 *
 *   NBShare.note({section, board, title, details, done, created})
 *   NBShare.ship({port, ship, arr, dep, status, notes})
 *
 * Makes an A4 PDF (jsPDF, bundled in shared/vendor so it works offline) in
 * the current theme's accent colour, then hands it to:
 *   - Android: the share sheet (MainActivity.sharePdf)
 *   - Windows: the Windows Share window (Tauri share_file), or Save as if
 *     that window can't open
 *   - a browser: the browser's share menu, or a download
 */
(function () {
  'use strict';
  var W = window;
  var ME = (document.currentScript && document.currentScript.src) || '';
  var JSPDF_URL = ME.replace(/share\.js(\?.*)?$/, 'vendor/jspdf.umd.min.js');

  function fromParent(name) {
    if (W[name]) return W[name];
    try { return W.parent && W.parent !== W ? W.parent[name] : null; } catch (e) { return null; }
  }

  /* ---------- small helpers ---------- */

  function toast(msg) {
    var t = document.createElement('div');
    t.setAttribute('role', 'status');
    t.textContent = msg;
    t.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483647;' +
      'background:var(--ink,#1c1b19);color:var(--bg,#f2f0eb);font:14px/1.4 system-ui,sans-serif;padding:10px 16px;' +
      'border-radius:6px;box-shadow:0 6px 20px rgba(0,0,0,.25);max-width:80vw';
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 2600);
  }

  var jspdfPromise = null;
  function loadJsPDF() {
    if (W.jspdf && W.jspdf.jsPDF) return Promise.resolve(W.jspdf.jsPDF);
    if (jspdfPromise) return jspdfPromise;
    jspdfPromise = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = JSPDF_URL;
      s.onload = function () { W.jspdf && W.jspdf.jsPDF ? resolve(W.jspdf.jsPDF) : reject(new Error('PDF maker missing')); };
      s.onerror = function () { jspdfPromise = null; reject(new Error('could not load the PDF maker')); };
      document.head.appendChild(s);
    });
    return jspdfPromise;
  }

  function theme() {
    var T = W.NB_THEMES || {}, id = document.documentElement.getAttribute('data-skin');
    return T[id] || T.graphite || { acc: '#e8590c', ink: '#1c1b19', mut: '#5f5c55', ln: '#d6d2c8', name: '' };
  }
  function rgb(h) {
    h = String(h || '#000000').replace('#', '');
    return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)];
  }
  // The built-in PDF fonts cover Western European text (Portuguese, Spanish,
  // French...). Swap a few common symbols and drop the rest (emoji etc.).
  var EXTRA = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';
  var SWAP = { '→': '->', '←': '<-', '≤': '<=', '≥': '>=', '≈': '~', '−': '-', ' ': ' ', '\t': '    ' };
  function clean(s) {
    return Array.from(String(s == null ? '' : s).replace(/\r/g, '')).map(function (c) {
      if (SWAP[c]) return SWAP[c];
      var n = c.codePointAt(0);
      if (c === '\n' || (n >= 32 && n < 127) || (n >= 160 && n < 256) || EXTRA.indexOf(c) >= 0) return c;
      return '';
    }).join('');
  }
  function fileSafe(s) {
    return clean(s).replace(/[\\/:*?"<>|#%&{}$!'@+`=\u2018\u2019\u201c\u201d\u201e]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 70) || 'Untitled';
  }
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function fmtDate(d) { return DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear(); }
  function fmtStamp(d) { return fmtDate(d) + ', ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  // "2026-12-09T07:00" (datetime-local) -> "Wed 9 Dec 2026, 07:00"
  function parseLocal(v) {
    var m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(v || '');
    return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : null;
  }
  function fmtLocal(v) { var d = parseLocal(v); return d ? fmtStamp(d) : '-'; }
  function stay(a, b) {
    var x = parseLocal(a), y = parseLocal(b);
    if (!x || !y) return '-';
    var mins = Math.round((y - x) / 60000);
    if (mins < 0) return 'Check the dates: departure is before arrival';
    var d = Math.floor(mins / 1440), h = Math.floor((mins % 1440) / 60), m = mins % 60;
    return [d ? d + (d === 1 ? ' day' : ' days') : '', h ? h + ' h' : '', m ? m + ' min' : ''].filter(Boolean).join(' ') || '0 min';
  }

  /* ---------- the PDF ---------- */

  var PAGE_W = 210, PAGE_H = 297, M = 20, CW = PAGE_W - 2 * M, FOOT = 18;

  function makeDoc(JsPDF, opt) {
    var t = theme(), acc = rgb(t.acc), ink = rgb(t.ink), mut = rgb(t.mut), ln = rgb(t.ln);
    var doc = new JsPDF({ unit: 'mm', format: 'a4', compress: true });
    doc.setProperties({ title: clean(opt.title), subject: clean(opt.app), creator: 'Notebook' });
    var y;

    function header(first) {
      doc.setFillColor(acc[0], acc[1], acc[2]);
      doc.rect(0, 0, PAGE_W, 5, 'F');
      doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.setTextColor(acc[0], acc[1], acc[2]);
      doc.setCharSpace(0.6);
      doc.text(clean(opt.app).toUpperCase(), M, 17);
      doc.setCharSpace(0);
      if (!first) {
        doc.setFont('helvetica', 'normal'); doc.setTextColor(mut[0], mut[1], mut[2]);
        doc.text(clean(opt.title).slice(0, 60), PAGE_W - M, 17, { align: 'right' });
      }
      y = first ? 30 : 28;
    }
    function newPage() { doc.addPage(); header(false); }
    function need(h) { if (y + h > PAGE_H - FOOT - 6) newPage(); }

    header(true);

    // kicker (section / board, or the port)
    if (opt.kicker) {
      doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(mut[0], mut[1], mut[2]);
      doc.text(clean(opt.kicker), M, y); y += 9;
    }
    // title
    doc.setFont('helvetica', 'bold'); doc.setFontSize(24); doc.setTextColor(ink[0], ink[1], ink[2]);
    doc.splitTextToSize(clean(opt.title) || 'Untitled', CW).forEach(function (line) { need(11); doc.text(line, M, y + 1); y += 10.5; });
    y += 1;
    // status chip
    if (opt.status) {
      var label = clean(opt.status).toUpperCase();
      doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.setCharSpace(0.5);
      var w = doc.getTextWidth(label) + label.length * 0.5 + 8;
      doc.setDrawColor(acc[0], acc[1], acc[2]); doc.setLineWidth(0.4);
      doc.roundedRect(M, y - 1, w, 7, 1.5, 1.5, 'S');
      doc.setTextColor(acc[0], acc[1], acc[2]);
      doc.text(label, M + 4, y + 3.8);
      doc.setCharSpace(0);
      y += 14;
    } else { y += 4; }

    // field rows: LABEL on the left, value on the right
    (opt.fields || []).forEach(function (f) {
      var lines;
      doc.setFont('helvetica', 'normal'); doc.setFontSize(11.5);
      lines = doc.splitTextToSize(clean(f[1]) || '-', CW - 42);
      need(lines.length * 5.6 + 7);
      doc.setDrawColor(ln[0], ln[1], ln[2]); doc.setLineWidth(0.25);
      doc.line(M, y - 4.5, M + CW, y - 4.5);
      doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setCharSpace(0.5);
      doc.setTextColor(mut[0], mut[1], mut[2]);
      doc.text(clean(f[0]).toUpperCase(), M, y);
      doc.setCharSpace(0);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(11.5); doc.setTextColor(ink[0], ink[1], ink[2]);
      lines.forEach(function (l, i) { doc.text(l, M + 42, y + i * 5.6); });
      y += lines.length * 5.6 + 5;
    });
    if (opt.fields && opt.fields.length) {
      doc.setDrawColor(ln[0], ln[1], ln[2]); doc.line(M, y - 4.5, M + CW, y - 4.5);
      y += 6;
    }

    // free text (note details)
    if (opt.body) {
      need(12);
      doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setCharSpace(0.5); doc.setTextColor(mut[0], mut[1], mut[2]);
      doc.text(clean(opt.bodyLabel || 'Details').toUpperCase(), M, y); doc.setCharSpace(0);
      y += 7;
      doc.setFont('helvetica', 'normal'); doc.setFontSize(11.5); doc.setTextColor(ink[0], ink[1], ink[2]);
      clean(opt.body).split('\n').forEach(function (para) {
        if (!para.trim()) { y += 3; return; }
        doc.splitTextToSize(para, CW).forEach(function (line) {
          need(6);
          var url = /^\s*(https?:\/\/\S+)\s*$/.exec(line);
          if (url) {
            doc.setTextColor(acc[0], acc[1], acc[2]);
            doc.textWithLink(line, M, y, { url: url[1] });
            doc.setTextColor(ink[0], ink[1], ink[2]);
          } else doc.text(line, M, y);
          y += 6;
        });
        y += 1.5;
      });
    }

    // footer on every page
    var n = doc.getNumberOfPages(), stamp = 'Shared from ' + clean(opt.app) + ' · ' + fmtStamp(new Date());
    for (var p = 1; p <= n; p++) {
      doc.setPage(p);
      doc.setDrawColor(ln[0], ln[1], ln[2]); doc.setLineWidth(0.25);
      doc.line(M, PAGE_H - FOOT, PAGE_W - M, PAGE_H - FOOT);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(mut[0], mut[1], mut[2]);
      doc.text(stamp, M, PAGE_H - FOOT + 6);
      doc.text('Page ' + p + ' of ' + n, PAGE_W - M, PAGE_H - FOOT + 6, { align: 'right' });
    }
    return doc;
  }

  /* ---------- hand it over ---------- */

  function download(blob, name) {
    var u = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = u; a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(u); a.remove(); }, 800);
  }

  function deliver(doc, name, title) {
    var N = fromParent('FieldToolsNative'), T = fromParent('__TAURI__');
    var b64 = function () { return doc.output('datauristring').split(',')[1]; };
    if (N && typeof N.sharePdf === 'function') {      // Android
      N.sharePdf(name, b64(), title);
      return Promise.resolve();
    }
    if (T && T.core && T.core.invoke) {                // Windows
      var data = b64();
      return T.core.invoke('share_file', { name: name, data: data, title: title }).catch(function () {
        toast('Windows Share is not available here, choose where to save the PDF');
        return T.core.invoke('save_file', { name: name, data: data });
      });
    }
    var blob = doc.output('blob'), file = null;        // a browser
    try { file = new File([blob], name, { type: 'application/pdf' }); } catch (e) {}
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      return navigator.share({ files: [file], title: title }).catch(function (e) {
        if (!e || e.name !== 'AbortError') download(blob, name);
      });
    }
    download(blob, name);
    return Promise.resolve();
  }

  var busy = false;
  function run(opt, name) {
    if (busy) return Promise.resolve();
    busy = true;
    return loadJsPDF()
      .then(function (JsPDF) { return deliver(makeDoc(JsPDF, opt), name, clean(opt.title) || 'Notebook'); })
      .catch(function (e) { toast('Could not make the PDF: ' + (e && e.message || e)); })
      .then(function () { busy = false; });
  }

  W.NBShare = {
    note: function (n) {
      var fields = [];
      if (n.created) fields.push(['Added', fmtDate(new Date(n.created))]);
      return run({
        app: 'Notebook',
        kicker: [n.section, n.board].filter(Boolean).join('  /  '),
        title: n.title,
        status: n.done ? 'Done' : 'Open',
        fields: fields,
        body: n.details,
        bodyLabel: 'Details'
      }, 'Note - ' + fileSafe(n.title) + '.pdf');
    },
    ship: function (s) {
      var arr = parseLocal(s.arr);
      return run({
        app: 'Navios para Fotografar',
        kicker: s.port,
        title: s.ship || 'Unnamed ship',
        status: s.status,
        fields: [
          ['Arrival', fmtLocal(s.arr)],
          ['Departure', fmtLocal(s.dep)],
          ['Time in port', stay(s.arr, s.dep)],
          ['Notes', s.notes || '-']
        ]
      }, 'Ship - ' + fileSafe(s.ship || 'Unnamed ship') +
        (arr ? ' - ' + arr.getFullYear() + '-' + pad(arr.getMonth() + 1) + '-' + pad(arr.getDate()) : '') + '.pdf');
    },
    _clean: clean
  };
})();
