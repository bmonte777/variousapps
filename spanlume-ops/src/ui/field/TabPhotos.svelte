<script lang="ts">
  import exifr from 'exifr';
  import { getBlob } from '../../lib/db';
  import { t } from '../../lib/i18n';
  import type { Job, Photo } from '../../lib/models';
  import { fmtTime } from '../../lib/models';
  import { saveFile } from '../../lib/platform';
  import { addPhoto, byJob, data, removePhoto, save } from '../../lib/store.svelte';
  import { toast } from '../../lib/ui.svelte';
  import Icon from '../common/Icon.svelte';

  let { job }: { job: Job } = $props();
  const photos = $derived(byJob(data.photos, job.id).sort((a, b) => b.at - a.at));
  let urls = $state<Record<string, string>>({});
  let input: HTMLInputElement;

  $effect(() => {
    for (const p of photos) {
      if (!urls[p.id])
        getBlob(p.id).then((b) => {
          if (b) urls[p.id] = URL.createObjectURL(b);
        });
    }
  });

  async function shrink(file: File): Promise<Blob> {
    // keep site photos light: longest side 2400 px, JPEG 85 %
    const bmp = await createImageBitmap(file);
    const s = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * s);
    c.height = Math.round(bmp.height * s);
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    return new Promise((res) => c.toBlob((b) => res(b || file), 'image/jpeg', 0.85));
  }

  async function added(e: Event) {
    const files = Array.from((e.target as HTMLInputElement).files || []);
    for (const f of files) {
      let lat: number | undefined;
      let lng: number | undefined;
      try {
        const g = await exifr.gps(f);
        lat = g?.latitude;
        lng = g?.longitude;
      } catch {
        /* no GPS */
      }
      await addPhoto(job.id, await shrink(f), '', lat, lng);
    }
    (e.target as HTMLInputElement).value = '';
    if (files.length) toast(t('{n} photo(s) added.', { n: files.length }));
  }
  async function share(p: Photo) {
    const b = await getBlob(p.id);
    if (b) toast(t('Saved to {where}', { where: await saveFile(`${job.bookingRef || 'job'}_${p.id}.jpg`, b, 'image/jpeg') }));
  }
</script>

<div style="display: flex; flex-direction: column; gap: 16px; max-width: 1100px">
  <div class="sp-row">
    <h2 style="font-size: 21px; flex-grow: 1">{t('Site photos')}</h2>
    <input bind:this={input} type="file" accept="image/*" capture="environment" multiple onchange={added} style="display: none" />
    <button class="sp-btn sp-btn--primary" onclick={() => input.click()}><Icon name="camera" />{t('Take or add photos')}</button>
  </div>
  <p class="sp-small sp-muted" style="margin: 0">{t('TOLA, cordon, obstacles, client sign-off and anything the report or the job file needs.')}</p>
  <div class="grid">
    {#each photos as p (p.id)}
      <figure class="sp-card ph">
        {#if urls[p.id]}<img src={urls[p.id]} alt={p.caption || t('Site photo')} />{:else}<div class="ph-empty"></div>{/if}
        <figcaption>
          <input class="sp-input" placeholder={t('Caption')} bind:value={p.caption} onchange={() => save('photos', p)} />
          <div class="sp-row" style="justify-content: space-between">
            <span class="sp-mono sp-small sp-muted">{fmtTime(p.at)}{p.lat ? ' · GPS' : ''}</span>
            <span>
              <button class="sp-btn sp-btn--ghost sp-btn--sm" aria-label={t('Save')} onclick={() => share(p)}><Icon name="download" size={16} /></button>
              <button class="sp-btn sp-btn--ghost sp-btn--sm" aria-label={t('Delete')} onclick={() => removePhoto(p)}><Icon name="trash" size={16} /></button>
            </span>
          </div>
        </figcaption>
      </figure>
    {:else}
      <div class="sp-empty">{t('No photos yet.')}</div>
    {/each}
  </div>
</div>

<style>
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 14px; }
  .ph { margin: 0; overflow: hidden; display: flex; flex-direction: column; }
  .ph img, .ph-empty { width: 100%; aspect-ratio: 4 / 3; object-fit: cover; background: var(--surface-sunken); display: block; }
  figcaption { padding: 10px; display: flex; flex-direction: column; gap: 6px; }
</style>
