<script lang="ts">
  import { t } from '../lib/i18n.svelte';
  import type { GistState } from '../lib/synccheck.svelte';
  let { state }: { state: GistState } = $props();
  const cls = $derived(state.busy ? '' : state.error ? 'err' : state.result?.state === 'ok' ? 'ok' : state.result?.state === 'warn' ? 'warn' : state.result ? 'err' : '');
  const text = $derived(
    state.busy ? t('status.checking') : state.error ? t('status.error') : state.result ? t(`status.${state.result.state === 'ok' ? 'ok' : state.result.state === 'warn' ? 'warn' : 'error'}`) : t('status.never'),
  );
</script>

<span class={`pill ${cls}`} role="status"><span aria-hidden="true">{cls === 'ok' ? '●' : cls === 'warn' ? '◐' : cls === 'err' ? '✕' : '○'}</span>{text}</span>
