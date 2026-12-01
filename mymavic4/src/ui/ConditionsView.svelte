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
    if (f) { session.forecast = f.days; session.hours = f.hours; }
  }
  const hours = $derived(p && session.hours ? session.hours.filter((h) => h.time.startsWith(p.date) && +h.time.slice(11, 13) >= 6 && +h.time.slice(11, 13) <= 21) : []);
  const windClass = (w: number) => (w >= 38 ? 'w4' : w >= 28 ? 'w3' : w >= 18 ? 'w2' : 'w1');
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
      <h3>Hour by hour on {new Date(p.date + 'T12:00').toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })}</h3>
      {#if hours.length}
        <div class="strip">
          <div class="lab">Hour</div>{#each hours as h}<div class="hh">{h.time.slice(11, 13)}</div>{/each}
          <div class="lab">Wind 80 m</div>{#each hours as h}<div class="cell {windClass(h.wind80)}" title="{h.wind80} km/h at 80 m">{Math.round(h.wind80)}</div>{/each}
          <div class="lab">From</div>{#each hours as h}<div class="cell" title="wind from {Math.round(h.dir80 ?? 0)}°"><span class="arrow" style:transform={`rotate(${(h.dir80 ?? 0) + 180}deg)`}>↑</span></div>{/each}
          <div class="lab">Gusts</div>{#each hours as h}<div class="cell {windClass(h.gust)}" title="gusts {h.gust} km/h">{Math.round(h.gust)}</div>{/each}
          <div class="lab">Cloud</div>{#each hours as h}<div class="cell" style:background={`color-mix(in srgb, var(--mute) ${Math.round(h.cloud * 0.7)}%, transparent)`}>{Math.round(h.cloud)}</div>{/each}
          <div class="lab">Rain</div>{#each hours as h}<div class="cell" class:wet={h.rainProb >= 40}>{Math.round(h.rainProb)}%</div>{/each}
          <div class="lab">°C</div>{#each hours as h}<div class="cell">{Math.round(h.temp)}</div>{/each}
        </div>
        <p class="muted small">Wind in km/h: green under 18 · yellow 18–28 · orange 28–38 · red 38+ (the Mavic 4 Pro holds position up to about 43 km/h, but flight time drops fast).</p>
      {:else}
        <p class="muted small">The loaded forecast does not cover this day — pick a day in the next 14.</p>
      {/if}
      <p class="muted small">Forecast: Open-Meteo. Patchy cloud is the worst case for a splat — the light changes between photos.</p>
    {/if}
  {/if}
</div>

<style>
  .page { position: absolute; inset: 0; padding: 18px 22px; overflow-y: auto; }
  h3 { font-size: 15px; margin: 16px 0 6px; }
  .strip { display: grid; grid-template-columns: 90px repeat(16, minmax(34px, 1fr)); gap: 2px; font-size: 12px; overflow-x: auto; }
  .lab { color: var(--mute); padding: 4px 0; }
  .hh { text-align: center; color: var(--mute); padding: 4px 0; }
  .cell { text-align: center; padding: 4px 0; border-radius: 4px; }
  .w1 { background: rgba(64, 192, 87, 0.28); }
  .w2 { background: rgba(250, 176, 5, 0.32); }
  .w3 { background: rgba(253, 126, 20, 0.4); }
  .w4 { background: rgba(250, 82, 82, 0.45); }
  .arrow { display: inline-block; }
  .wet { background: rgba(77, 171, 247, 0.35); }
  table { width: 100%; border-collapse: collapse; font-size: 14px; margin: 10px 0; }
  th, td { text-align: left; padding: 6px 8px; border-bottom: 1px solid var(--line); }
  .n { text-align: right; white-space: nowrap; }
  .kv td:first-child { color: var(--mute); width: 260px; }
</style>
