/*
 * Notebook — native shim (from Field Tools; sync.js is unchanged)
 *
 * The three apps were written for a desktop or mobile browser. Inside the
 * Android app a few browser features are missing, so this file quietly
 * reroutes them to the native side (MainActivity -> window.FieldToolsNative):
 *
 *   - File downloads (<a download> with blob: or data: links) are saved to
 *     the phone's Downloads folder.
 *   - window.print() opens Android's print dialog, which also offers
 *     "Save as PDF".
 *   - navigator.clipboard.writeText() goes to the Android clipboard.
 *
 * In the Windows app (Tauri, window.__TAURI__) only downloads need help:
 * they open the Windows "Save as" window through the save_file command in
 * src-tauri/src/main.rs. Print and clipboard already work there.
 *
 * In an ordinary browser neither exists and this file does nothing more, so
 * the pages behave exactly as before.
 *
 * In all three it also loads sync.js (Notebook and Navios sync, see Sync on
 * the home page).
 */
(function () {
  // Notebook / Navios sync between devices (sync.js, next to this file).
  // Loaded here so every tool gets it; it does nothing until Sync is set up.
  if (document.readyState === 'loading' && !window.LucidSync) {
    var me = document.currentScript && document.currentScript.src;
    if (me) document.write('<script src="' + me.replace(/native\.js(\?.*)?$/, 'sync.js') + '" data-shell><\/script>');
  }

  // Pages run inside the tabs page's frames: use the parent's bridges if a
  // frame didn't get its own copy.
  function fromParent(name) {
    if (window[name]) return window[name];
    try { return window.parent && window.parent !== window ? window.parent[name] : null; } catch (e) { return null; }
  }
  var N = fromParent('FieldToolsNative');
  var TAURI = fromParent('__TAURI__');

  function pageToast(msg) {
    var t = document.createElement('div');
    t.setAttribute('role', 'status');
    t.textContent = msg;
    t.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483647;' +
      'background:#0e2238;color:#f4f7f8;font:14px/1.4 system-ui,sans-serif;padding:10px 16px;border-radius:6px;' +
      'box-shadow:0 6px 20px rgba(0,0,0,.25);max-width:80vw';
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 3200);
  }

  if (!N && TAURI && TAURI.core && TAURI.core.invoke) {
    N = {
      saveFile: function (name, type, base64) {
        return TAURI.core.invoke('save_file', { name: name, data: base64 })
          .then(function (saved) { if (saved) pageToast('Saved ' + name); })
          .catch(function (e) { pageToast('Could not save ' + name + ': ' + e); });
      },
      toast: pageToast,
      openUrl: function (url) {
        return TAURI.core.invoke('open_url', { url: url })
          .catch(function (e) { pageToast('Could not open the link: ' + e); });
      }
    };
  }
  // Links the page wants opened in the device's default browser (Notebook).
  if (N && N.openUrl) {
    window.__openExternal = function (url) { N.openUrl(url); };
  }
  if (!N) return;

  /* ---------- Windows: a Home button on every tool ---------- */

  if (false && TAURI) {  // Notebook app: the tabs page replaces the Home button
    var addHome = function () {
      var a = document.createElement('a');
      a.href = '../index.html';
      a.setAttribute('data-shell-ui', '');
      a.setAttribute('aria-label', 'Back to Notebook home');
      a.title = 'Notebook home (Alt + Left arrow)';
      a.textContent = '\u2190 HOME';
      a.style.cssText = 'position:fixed;right:20px;bottom:20px;z-index:2147483646;display:inline-flex;align-items:center;' +
        'min-height:44px;padding:0 16px;background:#ffffff;color:#0a0a0a;border:3px solid #0a0a0a;box-shadow:5px 5px 0 #0a0a0a;' +
        'font:800 14px/1 "JetBrains Mono",ui-monospace,Consolas,monospace;text-decoration:none;letter-spacing:.02em';
      document.body.appendChild(a);
    };
    if (document.body) addHome(); else document.addEventListener('DOMContentLoaded', addHome);
  }

  /* ---------- downloads ---------- */

  // Undo the app-shell edits in any page the user saves as an HTML copy,
  // so the saved file works on its own again (Google Fonts, no shim).
  function cleanSavedHtml(html) {
    return html
      .replace(/<script[^>]*data-shell[^>]*><\/script>\s*/g, '')
      .replace(/<a[^>]*data-shell-ui[^>]*>[\s\S]*?<\/a>\s*/g, '')
      .replace(/<link([^>]*?)href="[^"]*shared\/fonts\.css"([^>]*?)data-shell-orig="([^"]*)"([^>]*)>/g,
        function (m, a, b, orig, c) {
          return '<link rel="stylesheet" href="' + orig.replace(/&quot;/g, '"') + '">';
        });
  }

  function toBase64(buf) {
    var bytes = new Uint8Array(buf), bin = '', CH = 0x8000;
    for (var i = 0; i < bytes.length; i += CH) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
    }
    return btoa(bin);
  }

  function saveBlob(blob, name) {
    var type = blob.type || 'application/octet-stream';
    var isHtml = /html/i.test(type) || /\.html?$/i.test(name);
    var p = isHtml
      ? blob.text().then(function (t) { return new Blob([cleanSavedHtml(t)], { type: type }).arrayBuffer(); })
      : blob.arrayBuffer();
    return p.then(function (buf) {
      return N.saveFile(name || 'download', type, toBase64(buf));
    });
  }

  function handleAnchor(a) {
    var href = a.href || '';
    if (!a.hasAttribute('download') || !/^(blob:|data:)/.test(href)) return false;
    var name = a.getAttribute('download') || 'download';
    fetch(href)
      .then(function (r) { return r.blob(); })
      .then(function (b) { return saveBlob(b, name); })
      .catch(function (e) { N.toast('Could not save the file: ' + e); });
    return true;
  }

  // Scripts that build a link and call a.click()
  var origClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (handleAnchor(this)) return;
    return origClick.apply(this, arguments);
  };

  // Links the user taps directly
  document.addEventListener('click', function (ev) {
    var a = ev.target && ev.target.closest && ev.target.closest('a[download]');
    if (a && handleAnchor(a)) ev.preventDefault();
  }, true);

  /* ---------- print ---------- */

  if (N.print) window.print = function () { N.print(document.title || 'Field Tools'); };

  /* ---------- clipboard ---------- */

  if (N.copyText) try {
    var clip = navigator.clipboard || {};
    clip.writeText = function (text) {
      try { N.copyText(String(text)); return Promise.resolve(); }
      catch (e) { return Promise.reject(e); }
    };
    if (!navigator.clipboard) {
      Object.defineProperty(navigator, 'clipboard', { value: clip, configurable: true });
    }
  } catch (e) { /* leave the browser's own clipboard in place */ }
})();
