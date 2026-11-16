<script lang="ts">
  import { L } from '../../../lib/tr.svelte';
  import { alarmState, startTone, stopTone } from '../lib/alarms.svelte';
  import { fmtTime } from '../lib/time.ts';

  $effect(() => {
    if (alarmState.ringing) startTone();
    return () => stopTone();
  });
  function dismiss() {
    stopTone();
    alarmState.ringing = null;
  }
  function snooze() {
    const a = alarmState.ringing;
    dismiss();
    if (a) setTimeout(() => (alarmState.ringing = { ...a, title: a.title + ' ' + L('(snoozed)') }), 5 * 60_000);
  }
</script>

{#if alarmState.ringing}
  <div class="alarm" role="alertdialog" aria-modal="true" aria-label={alarmState.ringing.title}>
    <div class="t num">{fmtTime(Date.now())}</div>
    <h1>{alarmState.ringing.title}</h1>
    <p>{alarmState.ringing.body}</p>
    <div class="row wrap">
      <button class="btn big" type="button" onclick={snooze}>{L('Snooze 5 min')}</button>
      <button class="btn primary big" type="button" onclick={dismiss}>{L('Dismiss')}</button>
    </div>
  </div>
{/if}

<style>
  .alarm {
    position: fixed;
    inset: 0;
    z-index: 100;
    background: var(--bg);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 16px;
    padding: 24px;
    text-align: center;
  }
  .t {
    font-size: 96px;
    font-family: var(--font-display);
    font-weight: var(--display-weight);
    line-height: 1;
  }
  h1 {
    font-size: 28px;
  }
  p {
    color: var(--muted);
    max-width: 520px;
  }
  .big {
    min-height: 64px;
    min-width: 180px;
    font-size: 18px;
  }
</style>
