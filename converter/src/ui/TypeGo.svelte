<script lang="ts">
  import { onMount } from 'svelte';
  import { parseQuery, formatDecimal, getCategory } from '../engine';
  import { app } from '../lib/app.svelte';

  let q = $state('');
  let message = $state('');
  let isError = $state(false);

  function apply(text: string) {
    q = text;
    if (!text.trim()) { message = ''; isError = false; app.quick = ''; return; }
    const r = parseQuery(text, app.decimal, app.cat);
    if (!r.ok) {
      // stay quiet while the sentence is still being typed
      message = r.error;
      isError = !!r.error && /cannot be converted|Unknown unit/.test(r.error);
      if (!isError) message = '';
      return;
    }
    if (r.compound) {
      const c = r.compound;
      const o = { sig: app.sig, decimal: app.decimal };
      app.quick = c.result && c.to
        ? `${formatDecimal(c.value, o)} ${c.from.text} = ${formatDecimal(c.result, o)} ${c.to.text}`
        : `${formatDecimal(c.value, o)} ${c.from.text} — add "to" and a unit`;
      message = 'unit expression';
      isError = false;
      return;
    }
    app.quick = '';
    const { from, to, value } = r.parsed;
    const cat = getCategory(from.category)!;
    app.view = 'cat';
    app.cat = cat.id;
    app.from = from.uid;
    const keep = to ?? (app.to.startsWith(cat.id + '.') && app.to !== from.uid ? undefined : null);
    if (to) app.to = to.uid;
    else if (keep === null) app.to = `${cat.id}.${cat.defaultTo === from.id ? cat.defaultFrom : cat.defaultTo}`;
    app.text = formatDecimal(value, { sig: 15, decimal: app.decimal }).replace(/[ ,.](?=\d{3}(\D|$))/g, (m) => (app.decimal === 'comma' ? (m === ',' ? m : '') : m === '.' ? m : ''));
    message = `${cat.name}`;
    isError = false;
  }
  onMount(() => {
    const h = (e: Event) => apply(String((e as CustomEvent).detail ?? ''));
    window.addEventListener('converter:quick', h);
    return () => window.removeEventListener('converter:quick', h);
  });
</script>

<div class="tg">
  <label class="sr" for="typego">Type a conversion</label>
  <input
    id="typego" class="mono" type="text" autocomplete="off" autocapitalize="off" spellcheck="false"
    placeholder="26,2 mi to km · 5 ft 3 in to cm"
    value={q} oninput={(e) => apply(e.currentTarget.value)}
  />
  {#if message}<span class="msg" class:err={isError}>{message}</span>{/if}
</div>

<style>
  .tg { position: relative; flex: 1 1 24rem; min-width: 0; }
  input {
    width: 100%; padding: .75rem 7rem .75rem 2.2rem; font-size: .95rem; background: var(--panel);
    border: 1px solid var(--line); border-radius: calc(var(--r) - 2px);
  }
  input::placeholder { color: var(--muted); }
  .tg::before { content: "›"; position: absolute; left: .85rem; top: .72rem; color: var(--accent); font: 500 1.1rem var(--mono); }
  .msg { position: absolute; right: .7rem; top: .85rem; font: 500 .7rem/1 var(--mono); letter-spacing: .06em; text-transform: uppercase; color: var(--muted); max-width: 40%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .msg.err { color: var(--accent); text-transform: none; letter-spacing: 0; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
</style>
