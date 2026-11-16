<script lang="ts">
  import { L } from '../../../lib/tr.svelte';
  // dd/mm/yyyy date box (the system date picker may show mm/dd).
  import { fmtDate, parseDateText } from '../lib/time.ts';
  let { value, onchange, label = '' }: { value: string; onchange: (v: string) => void; label?: string } = $props();
  let text = $state('');
  let bad = $state(false);
  $effect(() => {
    text = value ? fmtDate(value) : '';
  });
  function commit() {
    const t = text.trim();
    const withYear = /^\d{1,2}[/.-]\d{1,2}$/.test(t) ? `${t}/${new Date().getFullYear()}` : t;
    const v = parseDateText(withYear, 'dmy');
    if (!v) {
      bad = true;
      setTimeout(() => (bad = false), 1500);
      text = value ? fmtDate(value) : '';
      return;
    }
    text = fmtDate(v);
    if (v !== value) onchange(v);
  }
</script>

<input type="text" inputmode="numeric" class="num" class:bad aria-label={label || undefined} placeholder={L('dd/mm/yyyy')} maxlength="10" bind:value={text} onblur={commit} onkeydown={(e) => e.key === 'Enter' && (e.currentTarget as HTMLInputElement).blur()} />

<style>
  .bad {
    border-color: var(--danger) !important;
  }
</style>
