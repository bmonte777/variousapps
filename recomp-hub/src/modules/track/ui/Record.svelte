<script lang="ts">
  // Recording: the map with the route as it grows, the numbers, and Start / Pause / Resume / Finish.
  // Before you start it checks what would spoil a recording on a Xiaomi phone: location off,
  // approximate location only, or battery saver limits on Recomp Hub.
  import { onMount } from 'svelte';
  import { isAndroid } from '../../../lib/platform';
  import { L } from '../../../lib/tr.svelte';
  import Icon from '../../../ui/Icon.svelte';
  import { ShiftAlarm } from '../../shiftclock/lib/alarms.svelte';
  import { clock, kmh, lines, pace } from '../lib/geo';
  import { kmText, numText, session } from '../lib/session.svelte';
  import MapView from './MapView.svelte';

  let follow = $state(true);
  let confirmFinish = $state(false);
  let confirmTimer: ReturnType<typeof setTimeout> | null = null;
  let preview: { lat: number; lon: number; acc: number } | null = $state(null);
  let watchId: number | null = null;

  const s = $derived(session.live);
  const isRide = $derived(session.type === 'ride');
  const routeLines = $derived(lines(session.track));
  const here = $derived.by(() => {
    if (session.recording && session.last) return { lat: session.last.lat, lon: session.last.lon, acc: session.last.acc };
    return preview;
  });
  const fresh = $derived(!!session.last && session.now - session.last.t < 15000);
  const a = $derived(session.access);

  onMount(() => {
    (async () => {
      const acc = await session.checkAccess().catch(() => null);
      // show where you are before you start (only once location is allowed, so nothing pops up)
      if (acc?.location && typeof navigator !== 'undefined' && navigator.geolocation) {
        watchId = navigator.geolocation.watchPosition(
          (p) => (preview = { lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy }),
          () => {},
          { enableHighAccuracy: true, maximumAge: 10000, timeout: 30000 },
        );
      }
    })();
    const vis = () => document.visibilityState === 'visible' && void session.checkAccess().catch(() => null);
    document.addEventListener('visibilitychange', vis);
    return () => {
      if (watchId != null) navigator.geolocation.clearWatch(watchId);
      document.removeEventListener('visibilitychange', vis);
      if (confirmTimer) clearTimeout(confirmTimer);
    };
  });

  function finish() {
    if (!confirmFinish) {
      confirmFinish = true;
      confirmTimer = setTimeout(() => (confirmFinish = false), 3500);
      return;
    }
    confirmFinish = false;
    void session.finish();
  }

  const gpsLine = $derived.by(() => {
    if (!session.gps) return L('Location is off');
    if (session.phase === 'paused') return L('Paused — nothing is recorded until you resume');
    if (!session.last) return L('Waiting for GPS…');
    if (!fresh) return L('GPS signal lost — still trying');
    const acc = Math.round(session.last.acc);
    return acc <= 10 ? L('GPS good · ±{0} m', acc) : acc <= 30 ? L('GPS fair · ±{0} m', acc) : L('GPS weak · ±{0} m', acc);
  });
</script>

<MapView lines={routeLines} {here} bind:follow ends={session.recording} height={session.recording ? '34vh' : '40vh'} />

{#if session.recording}
  <section class="card live" class:paused={session.phase === 'paused'}>
    <div class="row between">
      <span class="tag"><Icon name={isRide ? 'bike' : 'walk'} size={16} /> {isRide ? L('Bike ride') : L('Walk')}</span>
      <span class="small gps" class:bad={!session.gps || (session.last && !fresh)}>{gpsLine}</span>
    </div>
    <div class="hero">
      <b class="num big">{kmText(s.distance)}</b><span class="unit">km</span>
    </div>
    <div class="grid3 nums">
      <div><span class="label">{L('Time')}</span><b class="num">{clock(s.active)}</b></div>
      {#if isRide}
        <div><span class="label">{L('Avg speed')}</span><b class="num">{numText(kmh(s.avgSpeed))}</b><span class="tiny muted">km/h</span></div>
      {:else}
        <div><span class="label">{L('Avg pace')}</span><b class="num">{pace(s.avgSpeed)}</b><span class="tiny muted">/km</span></div>
      {/if}
      <div><span class="label">{L('Climb')}</span><b class="num">{s.gain}</b><span class="tiny muted">m</span></div>
    </div>
    <div class="row ctrls">
      {#if session.phase === 'recording'}
        <button class="btn big grow" onclick={() => session.pause()}><Icon name="pause" /> {L('Pause')}</button>
      {:else}
        <button class="btn big primary grow" onclick={() => session.resume()}><Icon name="play" /> {L('Resume')}</button>
      {/if}
      <button class="btn big danger grow" class:armed={confirmFinish} onclick={finish} disabled={session.busy}><Icon name="stop" /> {confirmFinish ? L('Tap again to finish') : L('Finish')}</button>
    </div>
    <p class="tiny muted">{L('You can lock the phone or switch apps: the recording carries on, with its notification.')}</p>
  </section>
{:else}
  <section class="card">
    <span class="label">{L('Start recording')}</span>
    <div class="grid2">
      <button class="btn big primary startbtn" onclick={() => session.start('walk')} disabled={session.busy}><Icon name="walk" size={26} /> {L('Start walk')}</button>
      <button class="btn big second startbtn" onclick={() => session.start('ride')} disabled={session.busy}><Icon name="bike" size={26} /> {L('Start ride')}</button>
    </div>
    <p class="small muted">{L('When you finish, the route, distance, time and climb are saved here, and the walk or ride can go straight into your daily log.')}</p>
  </section>

  {#if isAndroid && a}
    {#if !a.gps || (a.location && !a.precise) || !a.batteryUnrestricted || !a.notifications}
      <section class="card checks">
        <span class="label">{L('Before you go')}</span>
        {#if !a.gps}
          <div class="check"><Icon name="locate" size={20} /><div class="grow"><b>{L('Location is off')}</b><span class="small muted">{L('Turn on location so the GPS can record your route.')}</span></div><button class="btn small" onclick={() => session.openSettings('gps')}>{L('Turn on')}</button></div>
        {/if}
        {#if a.location && !a.precise}
          <div class="check"><Icon name="targets" size={20} /><div class="grow"><b>{L('Only approximate location')}</b><span class="small muted">{L('Allow precise location for Recomp Hub, or the route will be off by hundreds of metres.')}</span></div><button class="btn small" onclick={() => session.openSettings('app')}>{L('Settings')}</button></div>
        {/if}
        {#if !a.batteryUnrestricted}
          <div class="check"><Icon name="flame" size={20} /><div class="grow"><b>{L('Battery saver may stop the recording')}</b><span class="small muted">{L('On Xiaomi phones: Battery saver › No restrictions for Recomp Hub, so a long walk is recorded to the end.')}</span></div><button class="btn small" onclick={() => ShiftAlarm.openSettings({ target: 'battery' }).catch(() => {})}>{L('Battery')}</button></div>
        {/if}
        {#if !a.notifications}
          <div class="check"><Icon name="bell" size={20} /><div class="grow"><b>{L('Notifications are off')}</b><span class="small muted">{L('The recording still works, but you will not see it in the notification shade to pause it.')}</span></div><button class="btn small" onclick={() => ShiftAlarm.openSettings({ target: 'notifications' }).catch(() => {})}>{L('Settings')}</button></div>
        {/if}
      </section>
    {/if}
  {/if}
{/if}
