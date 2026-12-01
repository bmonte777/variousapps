<script lang="ts">
  import { current, touch } from '../lib/state.svelte';
  import { session, busy } from '../lib/session.svelte';
  import { forecast } from '../lib/services';
  import { lightDay, sunBehindCameraBearing } from '../lib/engine';

  const p = $derived(current());
  const day = $derived(p?.origin ? lightDay(new Date(`${p.date}T12:00:00`), p.origin.lat, p.origin.lon) : null);
  const t = (d: Date | undefined) => (d ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—');

  async function load() {
    if (!p?.origin) return;
    const f = await busy('Loading the forecast…', () => forecast(p.origin!));
    if (f) session.forecast = f;
  }
  const label = { best: 'Best', good: 'Good', marginal: 'Marginal', no: 'No' };
</script>

<div class="page">
  <h2>Light and weather</h2>
  {#if !p?.origin}
    <p>Choose a subject first.</p>
  {:else if day}
    <div class="row"><label class="inline">Day <input type="date" bind:value={p.date} onchange={() => touch(p)} /></label></div>
    <table class="kv">
      <tbody>
        <tr><td>Sunrise · solar noon · sunset</td><td>{t(day.sunrise)} · {t(day.noon)} · {t(day.sunset)}</td></tr>
        <tr><td>Sun at noon</td><td>{day.noonElevation.toFixed(1)}° high — a 10 m wall throws a {day.noonShadow10m.toFixed(0)} m shadow</td></tr>
        <tr><td>Splat window (steadiest light)</td><td>{t(day.splatWindow[0])} – {t(day.splatWindow[1])}</td></tr>
        <tr><td>Golden light, afternoon</td><td>{day.goldenPM ? `${t(day.goldenPM[0])} – ${t(day.goldenPM[1])}, sun from ${day.goldenPMAzimuth?.[0].toFixed(0)}°→${day.goldenPMAzimuth?.[1].toFixed(0)}°` : '—'}</td></tr>
        <tr><td>Golden light, morning</td><td>{day.goldenAM ? `${t(day.goldenAM[0])} – ${t(day.goldenAM[1])}` : '—'}</td></tr>
        <tr><td>Reveal shot comes from</td><td>{sunBehindCameraBearing(day) ?? '—'}° (sun behind the camera)</td></tr>
      </tbody>
    </table>
    <div class="row"><button class="primary" onclick={load}>Load 14-day forecast</button></div>
    {#if session.forecast}
      <table>
        <thead><tr><th>Day</th><th class="n">Midday cloud</th><th class="n">Wind / gust</th><th>Splat</th><th class="n">Evening cloud</th><th>Video</th><th></th></tr></thead>
        <tbody>
          {#each session.forecast as d}
            <tr>
              <td>{new Date(d.date + 'T12:00').toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })}</td>
              <td class="n">{d.mid.cloud}%</td><td class="n">{d.mid.wind} / {d.mid.gust} km/h</td>
              <td class={d.splat.verdict === 'no' ? 'bad' : 'good'}>{label[d.splat.verdict]} · {d.splat.reason}</td>
              <td class="n">{d.golden.cloud}%</td>
              <td class={d.video.verdict === 'no' ? 'bad' : 'good'}>{label[d.video.verdict]}</td>
              <td><button onclick={() => { p.date = d.date; touch(p); }}>Use</button></td>
            </tr>
          {/each}
        </tbody>
      </table>
      <p class="muted small">Forecast: Open-Meteo. Patchy cloud is the worst case for a splat — the light changes between photos.</p>
    {/if}
  {/if}
</div>

<style>
  .page { padding: 18px 22px; overflow-y: auto; height: 100%; }
  table { width: 100%; border-collapse: collapse; font-size: 14px; margin: 10px 0; }
  th, td { text-align: left; padding: 6px 8px; border-bottom: 1px solid var(--line); }
  .n { text-align: right; white-space: nowrap; }
  .kv td:first-child { color: var(--mute); width: 260px; }
</style>
