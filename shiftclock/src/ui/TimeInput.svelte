<script lang="ts">
  // 24-hour time box (HH:MM). The phone's own time picker can show AM/PM, so this one is typed.
  let { value, onchange, allow24 = false, label = '', placeholder = 'HH:MM' }: { value: string; onchange: (v: string) => void; allow24?: boolean; label?: string; placeholder?: string } = $props();
  let text = $state('');
  let bad = $state(false);
  $effect(() => {
    text = value || '';
  });
  function norm(s: string): string | null {
    const t = s.trim().replace(/[h.,]/i, ':');
    if (!t) return '';
    let m = /^(\d{1,2}):(\d{1,2})$/.exec(t);
    if (!m) m = /^(\d{1,2})(\d{2})$/.exec(t);
    if (!m) m = /^(\d{1,2})()$/.exec(t);
    if (!m) return null;
    const h = +m[1];
    const mi = +(m[2] || 0);
    if (mi > 59 || h > 24 || (h === 24 && (mi || !allow24))) return null;
    return `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`;
  }
  function commit() {
    const v = norm(text);
    if (v == null) {
      bad = true;
      setTimeout(() => (bad = false), 1500);
      text = value || '';
      return;
    }
    text = v;
    if (v !== value) onchange(v);
  }
</script>

<input type="text" inputmode="numeric" class="num" class:bad aria-label={label || undefined} {placeholder} maxlength="5" bind:value={text} onblur={commit} onkeydown={(e) => e.key === 'Enter' && (e.currentTarget as HTMLInputElement).blur()} />

<style>
  input {
    max-width: 120px;
  }
  .bad {
    border-color: var(--danger) !important;
  }
</style>
