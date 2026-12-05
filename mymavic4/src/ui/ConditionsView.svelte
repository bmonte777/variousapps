<script lang="ts">
  import { current, touch } from '../lib/state.svelte';
  import { session, busy } from '../lib/session.svelte';
  import { forecast } from '../lib/services';
  import { lightDay, sunBehindCameraBearing } from '../lib/engine';
  import Icon from './Icon.svelte';

  const p = $derived(current());
  const day = $derived(p?.origin ? lightDay(new Date(`${p.date}T12:00:00`), p.origin.lat, p.origin.lon) : null);
  const t = (d: Date | undefined) => (d ? d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) : '—');

  async function load() {
    if (!p?.origin) return;
    const f = await busy('Loading the forecast…', () => forecast(p.origin!));
    if (f) { session.forecast = f.days; session.hours = f.hours; }
  }
  const hours = $derived(p && session.hours ? session.hours.filter((h) => h.time.startsWith(p.date) && +h.time.slice(11, 13) >= 6 && +h.time.slice(11, 13) <= 21) : []);
  const windClass = (w: number) => (w >= 38 ? 'w4' : w >= 28 ? 'w3' : w >= 18 ? 'w2' : 'w1');
  const label = { best: 'Best', good: 'Good', marginal: 'Marginal', no: 'No' };
  const tone = (v: string) => (v === 'no' ? 'bad' : v === 'marginal' ? 'cau' : 'good');
</script>

<div class="page">
  <div class="pagehead">
    <h2>Light and weather</h2>
    {#if p?.origin && day}<label class="inline daypick">Day <input type="date" bind:value={p.date} onchange={() => touch(p)} /></label>{/if}
  </div>
  {#if !p?.origin}
    <div class="panel empty"><p>Choose a subject first.</p></div>
  {:else if day}
    <div class="tablewrap"><table class="kv">
      <tbody>
        <tr><td>Sunrise · solar noon · sunset</td><td>{t(day.sunrise)} · {t(day.noon)} · {t(day.sunset)}</td></tr>
        <tr><td>Sun at noon</td><td>{day.noonElevation.toFixed(1)}° high — a 10 m wall throws a {day.noonShadow10m.toFixed(0)} m shadow</td></tr>
        <tr><td>Splat window (steadiest light)</td><td>{t(day.splatWindow[0])} – {t(day.splatWindow[1])}</td></tr>
        <tr><td>Golden light, afternoon</td><td>{day.goldenPM ? `${t(day.goldenPM[0])} – ${t(day.goldenPM[1])}, sun from ${day.goldenPMAzimuth?.[0].toFixed(0)}°→${day.goldenPMAzimuth?.[1].toFixed(0)}°` : '—'}</td></tr>
        <tr><td>Golden light, morning</td><td>{day.goldenAM ? `${t(day.goldenAM[0])} – ${t(day.goldenAM[1])}` : '—'}</td></tr>
        <tr><td>Reveal shot comes from</td><td>{sunBehindCameraBearing(day) ?? '—'}° (sun behind the camera)</td></tr>
      </tbody>
    </table></div>
    <div class="row"><button class="primary" onclick={load}>Load 14-day forecast</button></div>
    {#if session.forecast}
      <div class="tablewrap"><table>
        <thead><tr><th>Day</th><th class="n">Midday cloud</th><th class="n">Wind / gust</th><th>Splat</th><th class="n">Evening cloud</th><th>Video</th><th></th></tr></thead>
        <tbody>
          {#each session.forecast as d}
            <tr>
              <td>{new Date(d.date + 'T12:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}</td>
              <td class="n">{d.mid.cloud}%</td><td class="n">{d.mid.wind} / {d.mid.gust} km/h</td>
              <td><span class="v {tone(d.splat.verdict)}">{label[d.splat.verdict]}</span> <span class="muted">{d.splat.reason}</span></td>
              <td class="n">{d.golden.cloud}%</td>
              <td><span class="v {tone(d.video.verdict)}">{label[d.video.verdict]}</span></td>
              <td class="n"><button class="small" class:on={p.date === d.date} aria-pressed={p.date === d.date} onclick={() => { p.date = d.date; touch(p); }}>Use</button></td>
            </tr>
          {/each}
        </tbody>
      </table></div>
      <h3>Hour by hour on {new Date(p.date + 'T12:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</h3>
      {#if hours.length}
        <div class="panel stripwrap"><div class="strip">
          <div class="lab">Hour</div>{#each hours as h}<div class="hh">{h.time.slice(11, 13)}</div>{/each}
          <div class="lab">Wind 80 m</div>{#each hours as h}<div class="cell {windClass(h.wind80)}" title="{h.wind80} km/h at 80 m">{Math.round(h.wind80)}</div>{/each}
          <div class="lab">From</div>{#each hours as h}<div class="cell" title="wind from {Math.round(h.dir80 ?? 0)}°"><span class="arrow" style:transform={`rotate(${(h.dir80 ?? 0) + 180}deg)`}><Icon name="arrowUp" size={14} /></span></div>{/each}
          <div class="lab">Gusts</div>{#each hours as h}<div class="cell {windClass(h.gust)}" title="gusts {h.gust} km/h">{Math.round(h.gust)}</div>{/each}
          <div class="lab">Cloud</div>{#each hours as h}<div class="cell" style:background={`color-mix(in srgb, var(--mute) ${Math.round(h.cloud * 0.7)}%, transparent)`}>{Math.round(h.cloud)}</div>{/each}
          <div class="lab">Rain</div>{#each hours as h}<div class="cell" class:wet={h.rainProb >= 40}>{Math.round(h.rainProb)}%</div>{/each}
          <div class="lab">°C</div>{#each hours as h}<div class="cell">{Math.round(h.temp)}</div>{/each}
        </div></div>
        <p class="muted small">Wind in km/h: green under 18 · yellow 18–28 · orange 28–38 · red 38+ (the Mavic 4 Pro holds position up to about 43 km/h, but flight time drops fast).</p>
      {:else}
        <p class="muted small">The loaded forecast does not cover this day — pick a day in the next 14.</p>
      {/if}
      <p class="muted small">Forecast: Open-Meteo. Patchy cloud is the worst case for a splat — the light changes between photos.</p>
    {/if}
  {/if}
</div>

<style>
  .daypick input { width: auto; }
  .empty { max-width: 560px; margin-top: 12px; }
  .empty p { margin: 0; }
  h3 { font-size: 15px; margin: 22px 0 8px; }
  .kv td:first-child { color: var(--mute); width: 280px; }
  .kv tbody tr:hover td { background: transparent; }
  .v { display: inline-block; font-weight: 620; padding: 1px 7px; border-radius: var(--r-sm); font-size: var(--fs-xs); }
  .v.good { color: var(--good); background: var(--good-soft); }
  .v.cau { color: var(--cau); background: var(--cau-soft); }
  .v.bad { color: var(--bad); background: var(--bad-soft); }
  .stripwrap { padding: 12px; overflow-x: auto; }
  .strip { display: grid; grid-template-columns: 92px repeat(16, minmax(36px, 1fr)); gap: 2px; font-size: var(--fs-xs); min-width: 720px; }
  .lab { color: var(--mute); padding: 5px 0; font-weight: 560; }
  .hh { text-align: center; color: var(--mute); padding: 5px 0; font-weight: 560; }
  .cell { text-align: center; padding: 5px 0; border-radius: 2px; color: var(--ink); }
  /* Wind bands: solid fills with dark figures, so green / yellow / orange / red read the same in Day and Night. */
  .w1, .w2, .w3, .w4, .wet { color: oklch(0.2 0.02 60); font-weight: 560; }
  .w1 { background: oklch(0.82 0.11 150); }
  .w2 { background: oklch(0.88 0.13 96); }
  .w3 { background: oklch(0.79 0.14 60); }
  .w4 { background: oklch(0.72 0.15 25); }
  :global([data-theme='night']) .w1 { background: oklch(0.74 0.12 150); }
  :global([data-theme='night']) .w2 { background: oklch(0.82 0.13 96); }
  :global([data-theme='night']) .w3 { background: oklch(0.73 0.14 60); }
  :global([data-theme='night']) .w4 { background: oklch(0.68 0.15 25); }
  .arrow { display: inline-grid; color: var(--ink-2); }
  .wet { background: oklch(0.8 0.07 240); }
  .stripwrap + p, .stripwrap ~ p { margin-top: 10px; }
</style>
