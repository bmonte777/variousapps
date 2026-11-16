<script lang="ts">
  // Steep's settings: cup size, what happens when the timer ends, photo credits. Steep's five
  // themes and Day/Night are the hub's Look (Settings › Look › From Steep).
  import { L } from '../../../../lib/tr.svelte';
  import { ui as hub } from '../../../../lib/ui.svelte';
  import Icon from '../../../../ui/Icon.svelte';
  import { askPermission, chime, unlockAudio } from '../../lib/native';
  import { tea } from '../../lib/store.svelte';
  import { CUPS, TEAS } from '../../lib/teas';
  import { ui } from '../../lib/ui.svelte';
  import PageHead from '../PageHead.svelte';

  const photos = TEAS.filter((t) => t.photo).length;

  function setSound(on: boolean) {
    tea.patch({ sound: on });
    if (on) {
      unlockAudio();
      chime();
    }
  }
  function setNotify(on: boolean) {
    tea.patch({ notify: on });
    if (on) void askPermission(true);
  }
</script>

<div class="page">
  <PageHead title={L('Tea settings')} />

  <section class="card">
    <h3 class="label">{L('Cup size')}</h3>
    <div class="seg wrap cups" role="group" aria-label={L('Cup size')}>
      {#each CUPS as c (c)}<button type="button" aria-pressed={tea.s.cup === c} onclick={() => tea.patch({ cup: c })}>{c} ml</button>{/each}
    </div>
    <p class="tiny muted" style="margin:0">{L('Leaf amounts scale to your cup. Matcha always uses a 70 ml bowl.')}</p>
  </section>

  <section class="card">
    <h3 class="label">{L('When the timer ends')}</h3>
    <label class="toggle"><span>{L('Play a chime')}</span><input type="checkbox" checked={tea.s.sound} onchange={(e) => setSound((e.currentTarget as HTMLInputElement).checked)} /></label>
    <label class="toggle"><span>{L('Show a notification')}</span><input type="checkbox" checked={tea.s.notify} onchange={(e) => setNotify((e.currentTarget as HTMLInputElement).checked)} /></label>
    <label class="toggle"><span>{L('Keep the screen on while brewing')}</span><input type="checkbox" checked={tea.s.awake} onchange={(e) => tea.patch({ awake: (e.currentTarget as HTMLInputElement).checked })} /></label>
  </section>

  <section class="card">
    <h3 class="label">{L('Photos')}</h3>
    <button class="li" onclick={() => ui.go('credits')}><span class="grow">{L('Photo credits')}</span><span class="muted small">{L('{0} photos', photos)}</span><Icon name="next" size={18} /></button>
  </section>

  <section class="card">
    <h3 class="label">{L('Look and Day/Night')}</h3>
    <span class="small">{L("Steep's five themes are in Settings › Look, under “From Steep”.")}</span>
    <button class="btn small" onclick={() => hub.go('settings')}><Icon name="settings" size={18} /> {L('Open Look settings')}</button>
    <span class="tiny muted">{L('Your teas stay on this device (no sync), under the same data as Steep.')}</span>
  </section>
</div>
