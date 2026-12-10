/*
 * Hush element picker — point at (or tap) something on the page, then Hide it on this site for good.
 * "Bigger" / "Smaller" widen or narrow the choice. Esc or Cancel stops.
 * The app fills in the config at the very bottom: {token, platform: "windows"|"android"}.
 */
(function (P) {
  'use strict';
  if (window.__hushPicker) { window.__hushPicker.stop(); }

  function send(kind, value) {
    var msg = kind + (value ? ':' + value : '');
    if (P.platform === 'windows') {
      try { window.chrome.webview.postMessage('hush-pick:' + P.token + ':' + msg); } catch (e) { }
    } else {
      location.href = 'hush-pick://' + P.token + '?m=' + encodeURIComponent(msg);
    }
  }

  var css = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape : function (s) { return s.replace(/[^\w-]/g, '\\$&'); };
  var stable = function (s) { return /^[A-Za-z][\w-]{1,48}$/.test(s) && !/\d{4,}/.test(s) && !/^(?:css|sc|jsx|emotion)-[a-z0-9]{4,}$/i.test(s); };

  function part(e) {
    var p = e.tagName.toLowerCase();
    var cls = Array.prototype.filter.call(e.classList || [], function (c) {
      return stable(c) && !/^(?:active|hover|focus|open|show|visible|selected|current|is-|has-)/.test(c);
    }).slice(0, 3);
    if (cls.length) p += '.' + cls.map(css).join('.');
    var parent = e.parentElement;
    if (parent && !cls.length) {
      var same = Array.prototype.filter.call(parent.children, function (c) { return c.tagName === e.tagName; });
      if (same.length > 1) p += ':nth-of-type(' + (same.indexOf(e) + 1) + ')';
    }
    return p;
  }

  function selectorFor(el) {
    var parts = [];
    for (var e = el; e && e.nodeType === 1 && e !== document.body && e !== document.documentElement && parts.length < 6; e = e.parentElement) {
      if (e.id && stable(e.id)) {
        var idSel = '#' + css(e.id);
        try { if (document.querySelectorAll(idSel).length === 1) { parts.unshift(idSel); break; } } catch (x) { }
      }
      parts.unshift(part(e));
      var sel = parts.join(' > ');
      try { if (parts.length >= 2 && document.querySelectorAll(sel).length === 1) break; } catch (x) { }
    }
    return parts.join(' > ');
  }

  // ---------------------------------------------------------------- overlay (in its own shadow root, page styles can't touch it)
  var host = document.createElement('div');
  host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647;pointer-events:none';
  var shadow = host.attachShadow({ mode: 'closed' });
  shadow.innerHTML =
    '<style>' +
    '.box{position:fixed;pointer-events:none;background:rgba(30,111,99,.22);outline:2px solid #1e6f63;border-radius:3px;transition:all .06s}' +
    '.bar{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);pointer-events:auto;display:flex;gap:6px;align-items:center;' +
    'background:#17191b;color:#e8e9ea;font:14px/1.3 system-ui,"Segoe UI",sans-serif;padding:8px 10px;border-radius:999px;box-shadow:0 6px 24px rgba(0,0,0,.35);max-width:94vw;flex-wrap:wrap;justify-content:center}' +
    '.bar span{padding:0 8px;opacity:.85}' +
    'button{font:inherit;border:0;border-radius:999px;padding:7px 14px;cursor:pointer;background:#2b2f33;color:#e8e9ea}' +
    'button.p{background:#63c5b2;color:#0f1112;font-weight:600}button:disabled{opacity:.4;cursor:default}' +
    '</style>' +
    '<div class="box" hidden></div>' +
    '<div class="bar"><span class="t">Point at what you want to hide</span>' +
    '<button class="smaller" disabled>Smaller</button><button class="bigger" disabled>Bigger</button>' +
    '<button class="p hide" disabled>Hide</button><button class="cancel">Cancel</button></div>';
  var box = shadow.querySelector('.box');
  var bar = shadow.querySelector('.bar');
  var label = shadow.querySelector('.t');
  var bHide = shadow.querySelector('.hide'), bBig = shadow.querySelector('.bigger'), bSmall = shadow.querySelector('.smaller');
  document.documentElement.appendChild(host);

  var current = null;   // element under the pointer / chosen
  var chosen = false;
  var trail = [];       // for Smaller after Bigger

  function show(el) {
    if (!el) { box.hidden = true; return; }
    var r = el.getBoundingClientRect();
    box.hidden = false;
    box.style.left = r.left + 'px'; box.style.top = r.top + 'px';
    box.style.width = r.width + 'px'; box.style.height = r.height + 'px';
  }
  function pick(el) {
    if (!el || el === host || el === document.documentElement || el === document.body) return;
    current = el;
    show(el);
    if (chosen) {
      var n = 0;
      try { n = document.querySelectorAll(selectorFor(el)).length; } catch (x) { }
      label.textContent = n > 1 ? 'Hide ' + n + ' matching items?' : 'Hide this?';
    }
  }
  function under(x, y) {
    host.style.display = 'none';
    var el = document.elementFromPoint(x, y);
    host.style.display = '';
    return el;
  }
  function choose(el) {
    chosen = true;
    trail = [];
    pick(el);
    bHide.disabled = false; bBig.disabled = false; bSmall.disabled = true;
  }

  function onMove(e) { if (!chosen) pick(under(e.clientX, e.clientY)); }
  function onClick(e) {
    if (e.composedPath && e.composedPath().indexOf(host) >= 0) return;
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    choose(under(e.clientX, e.clientY));
  }
  function swallow(e) {
    if (e.composedPath && e.composedPath().indexOf(host) >= 0) return;
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
  }
  function onKey(e) { if (e.key === 'Escape') { e.preventDefault(); stop(); send('cancel'); } }
  function onScroll() { if (current) show(current); }

  bBig.addEventListener('click', function () {
    if (current && current.parentElement && current.parentElement !== document.body && current.parentElement !== document.documentElement) {
      trail.push(current); pick(current.parentElement); bSmall.disabled = false;
    }
  });
  bSmall.addEventListener('click', function () { if (trail.length) { pick(trail.pop()); bSmall.disabled = trail.length === 0; } });
  bHide.addEventListener('click', function () {
    if (!current) return;
    var sel = selectorFor(current);
    try { document.querySelectorAll(sel).forEach(function (n) { n.style.setProperty('display', 'none', 'important'); }); } catch (x) { }
    stop();
    send('hide', sel);
  });
  shadow.querySelector('.cancel').addEventListener('click', function () { stop(); send('cancel'); });

  var opts = { capture: true, passive: false };
  document.addEventListener('mousemove', onMove, true);
  document.addEventListener('click', onClick, opts);
  ['mousedown', 'mouseup', 'pointerdown', 'pointerup', 'touchend', 'auxclick', 'contextmenu'].forEach(function (t) { document.addEventListener(t, swallow, opts); });
  document.addEventListener('keydown', onKey, true);
  window.addEventListener('scroll', onScroll, true);

  function stop() {
    document.removeEventListener('mousemove', onMove, true);
    document.removeEventListener('click', onClick, opts);
    ['mousedown', 'mouseup', 'pointerdown', 'pointerup', 'touchend', 'auxclick', 'contextmenu'].forEach(function (t) { document.removeEventListener(t, swallow, opts); });
    document.removeEventListener('keydown', onKey, true);
    window.removeEventListener('scroll', onScroll, true);
    host.remove();
    window.__hushPicker = null;
  }
  window.__hushPicker = { stop: stop };
})(__HUSH_PICK__);
