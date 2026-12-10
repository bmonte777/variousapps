/*
 * Hush page script — runs at document start in every page and frame.
 *  1. Hides leftover ad boxes and cookie notices with EasyList element-hiding rules.
 *     Only rules whose class/id actually occurs on the page are added (like uBlock Origin's generic filtering),
 *     so 29,000 rules cost almost nothing.
 *  2. Clicks "Reject all" / "Only necessary" on cookie banners (known consent tools first, then by wording).
 *  3. Hides the elements you chose to hide on this site.
 * The app fills in the config at the very bottom: {mark, ads, cookies, lowly:[...], keyed:{token: 1|"sel\nsel"}, allow:[hosts], hidden:{host:[sel]}}
 * Everything stays in the page; nothing is sent anywhere.
 */
(function (C) {
  'use strict';
  if (!C || window[C.mark]) return;
  try { Object.defineProperty(window, C.mark, { value: true }); } catch (e) { return; }

  var host = (location.hostname || '').toLowerCase();
  function onList(list) {
    if (!list || !host) return false;
    for (var h = host; h; h = h.indexOf('.') >= 0 ? h.slice(h.indexOf('.') + 1) : '') {
      if (list.indexOf(h) >= 0) return true;
      if (h.indexOf('.') < 0) break;
    }
    return false;
  }
  if (onList(C.allow)) return; // you switched blocking off for this site

  // ------------------------------------------------------------------ element hiding
  // one rule per line, kept as text so the rules survive the page moving or re-adding the style element;
  // a selector the engine doesn't understand only drops its own line
  var style = document.createElement('style');
  style.setAttribute(C.mark, '');
  var added = new Set();
  var buffer = '';
  var committing = false;

  function attach() {
    var r = document.documentElement;
    if (r && !style.isConnected) (document.head || r).appendChild(style);
  }
  function commit() {
    committing = false;
    if (!buffer) return;
    style.appendChild(document.createTextNode(buffer));
    buffer = '';
    attach();
  }
  function addRule(sel) {
    if (added.has(sel)) return;
    if (style.hushExcept && style.hushExcept.has(sel)) return; // EasyList exception for this site (set by the per-site script)
    added.add(sel);
    buffer += sel + '{display:none!important}\n';
    if (!committing) {
      committing = true;
      Promise.resolve().then(commit);
    }
  }

  if (C.ads || C.cookies) (C.lowly || []).forEach(addRule);
  var mine = [];
  for (var hh in (C.hidden || {})) if (onList([hh])) mine = mine.concat(C.hidden[hh]);
  mine.forEach(addRule);
  var root = document.documentElement;
  if (root) attach();

  var keyed = C.keyed || {};
  var hasKeyed = false;
  for (var k in keyed) { hasKeyed = true; break; }

  function tokenRules(token) {
    var v = keyed[token];
    if (v === undefined) return;
    if (v === 1) addRule(token);
    else String(v).split('\n').forEach(addRule);
    delete keyed[token]; // each token only once
  }

  function survey(el) {
    if (el.nodeType !== 1) return;
    if (el.id) tokenRules('#' + el.id);
    var cl = el.classList;
    if (cl) for (var i = 0; i < cl.length; i++) tokenRules('.' + cl[i]);
  }

  var pending = [];
  var scheduled = false;
  function flush() {
    scheduled = false;
    var list = pending;
    pending = [];
    for (var i = 0; i < list.length; i++) {
      var n = list[i];
      if (n.nodeType !== 1) continue;
      survey(n);
      if (n.firstElementChild) {
        var all = n.getElementsByTagName('*');
        for (var j = 0; j < all.length; j++) survey(all[j]);
      }
    }
  }
  function queue(n) {
    pending.push(n);
    if (!scheduled) {
      scheduled = true;
      (window.requestAnimationFrame || setTimeout)(flush, 0);
    }
  }

  function startSurvey() {
    queue(document.documentElement);
    new MutationObserver(function (muts) {
      attach();
      for (var i = 0; i < muts.length; i++) {
        var m = muts[i];
        if (m.type === 'attributes') queue(m.target);
        else for (var j = 0; j < m.addedNodes.length; j++) queue(m.addedNodes[j]);
      }
    }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'id'] });
    document.addEventListener('DOMContentLoaded', function () { attach(); queue(document.documentElement); });
  }
  if (hasKeyed) {
    if (root) startSurvey();
    else document.addEventListener('DOMContentLoaded', startSurvey);
  }

  // ------------------------------------------------------------------ cookie banners: say no
  if (!C.cookies) return;

  var KNOWN = [
    '#onetrust-reject-all-handler', '.ot-pc-refuse-all-handler',
    '#CybotCookiebotDialogBodyButtonDecline', '#CybotCookiebotDialogBodyLevelButtonLevelOptinDeclineAll',
    '#didomi-notice-disagree-button', '.didomi-continue-without-agreeing',
    '.qc-cmp2-summary-buttons button[mode="secondary"]',
    '.fc-cta-do-not-consent', '.sp_choice_type_REJECT_ALL', '.sp_choice_type_13',
    '.cmplz-deny', '.cky-btn-reject', '.iubenda-cs-reject-btn', '.osano-cm-denyAll', '.cm-btn.cn-decline',
    '[data-tid="banner-decline"]', '#axeptio_btn_dismiss', '#cmpwelcomebtnno', '.cc-deny', '#truste-consent-required',
    '#tarteaucitronAllDenied2', 'button[data-cookiefirst-action="reject"]', '#bnp_btn_reject',
    '[data-testid="uc-deny-all-button"]', 'button[data-action-type="deny"]', '#CookieBoxSaveButton[data-necessary]',
    '.js-reject-cookies', '#rejectAll', '#reject-all', '#cookie-reject', '.cookie-reject', '#decline-cookies'
  ];
  var WORDS = new RegExp('^(?:' + [
    '(?:reject|decline|deny|refuse|disagree)(?: all| all cookies| cookies| optional cookies| non-essential(?: cookies)?| additional cookies)?',
    '(?:only|use only|accept only|allow only|continue with only) (?:the )?(?:necessary|essential|required|strictly necessary|functional)(?: cookies)?',
    '(?:necessary|essential|required|strictly necessary) (?:cookies )?only',
    'continue without (?:accepting|agreeing|consent)', 'i do not accept', 'do not consent', 'no, thanks', 'no thanks',
    '(?:rejeitar|recusar)(?: tudo| todos| todos os cookies| cookies| opcionais)?', '(?:apenas|só|aceitar apenas)(?: os)? (?:necessários|essenciais|cookies necessários|cookies essenciais)', 'continuar sem aceitar',
    'rechazar(?: todo| todas| todas las cookies| cookies)?', '(?:solo|sólo|aceptar solo|aceptar sólo)(?: las)? (?:necesarias|esenciales|cookies necesarias)', 'continuar sin aceptar',
    '(?:tout )?refuser(?: tout| les cookies)?', 'continuer sans accepter', 'je refuse',
    '(?:alle )?ablehnen', 'nur (?:notwendige|essenzielle|erforderliche|technisch notwendige)(?: cookies)?', 'alle ablehnen',
    'rifiuta(?: tutto| tutti)?', 'continua senza accettare', '(?:alles )?weigeren', 'odrzuć(?: wszystkie)?', 'avvisa alla', 'afvis alle', 'avvis alle'
  ].join('|') + ')$', 'i');
  var CONTEXT = /cookie|consent|gdpr|rgpd|privacy|privacidade|privacidad|datenschutz|confidentialit|cmp|didomi|onetrust|usercentrics|cookiebot|tracking/i;

  function visible(el) {
    if (!el || !el.getClientRects().length) return false;
    var s = getComputedStyle(el);
    return s.visibility !== 'hidden' && s.display !== 'none' && s.opacity !== '0';
  }
  function inConsent(el) {
    for (var e = el, d = 0; e && d < 12; e = e.parentElement || (e.getRootNode && e.getRootNode().host), d++) {
      var s = (e.id || '') + ' ' + (typeof e.className === 'string' ? e.className : '') + ' ' + (e.getAttribute && (e.getAttribute('aria-label') || '') || '');
      if (CONTEXT.test(s)) return true;
      if (e.getAttribute && (e.getAttribute('role') === 'dialog' || e.getAttribute('aria-modal') === 'true') && CONTEXT.test((e.textContent || '').slice(0, 3000))) return true;
    }
    return false;
  }
  function roots() {
    var list = [document];
    var uc = document.getElementById('usercentrics-root') || document.querySelector('#usercentrics-cmp-ui, aside#usercentrics-cmp-ui');
    if (uc && uc.shadowRoot) list.push(uc.shadowRoot);
    return list;
  }

  var clicked = new WeakSet();
  var tries = 0;
  var done = false;

  function unlockScroll() {
    [document.documentElement, document.body].forEach(function (e) {
      if (e && getComputedStyle(e).overflow === 'hidden') e.style.setProperty('overflow', 'auto', 'important');
    });
  }

  function attempt() {
    if (done) return;
    tries++;
    // look past Hush's own hiding rules, so a banner Hush already hid still gets a "reject" answer
    var sh = style.sheet;
    if (sh) sh.disabled = true;
    try { tryClick(); } finally { if (sh) sh.disabled = false; }
  }

  function tryClick() {
    var rs = roots();
    for (var r = 0; r < rs.length; r++) {
      for (var i = 0; i < KNOWN.length; i++) {
        var el;
        try { el = rs[r].querySelector(KNOWN[i]); } catch (e) { el = null; }
        if (el && visible(el) && !clicked.has(el)) { clicked.add(el); el.click(); done = true; setTimeout(unlockScroll, 600); return; }
      }
    }
    for (var r2 = 0; r2 < rs.length; r2++) {
      var cands = rs[r2].querySelectorAll('button, a[role="button"], [role="button"], input[type="button"], input[type="submit"], a[href="#"], a[href^="javascript"]');
      for (var j = 0; j < cands.length; j++) {
        var b = cands[j];
        var t = (b.innerText || b.textContent || b.value || b.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim();
        if (!t || t.length > 48 || !WORDS.test(t)) continue;
        if (!visible(b) || clicked.has(b) || !inConsent(b)) continue;
        clicked.add(b);
        b.click();
        done = true;
        setTimeout(unlockScroll, 600);
        return;
      }
    }
  }

  var obs = null;
  var timer = null;
  function poke() {
    if (done || tries > 60) { if (obs) obs.disconnect(); return; }
    if (timer) return;
    timer = setTimeout(function () { timer = null; attempt(); }, 250);
  }
  function startCookies() {
    attempt();
    if (done) return;
    obs = new MutationObserver(poke);
    obs.observe(document.documentElement, { childList: true, subtree: true });
    setTimeout(function () { if (obs) obs.disconnect(); }, 20000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startCookies);
  else startCookies();
})(__HUSH_CONFIG__);
