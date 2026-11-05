<script lang="ts">
  import { onMount } from 'svelte';
  import { data, loadTrack } from '../lib/data.svelte';
  import { mapCtl } from '../lib/map';
  import type { Flight, Track } from '../lib/models';
  import { settings } from '../lib/settings.svelte';
  import { siteStats } from '../lib/sites';
  import { ui } from '../lib/ui.svelte';
  import 'maplibre-gl/dist/maplibre-gl.css';

  let el: HTMLDivElement;
  // plain (non-reactive) so the scene effect does not re-trigger itself
  let currentTrack: Track | null = null;
  let currentFlight: string | null = null;
  let trackVersion = $state(0);

  const styleId = $derived(settings.mapStyle === 'theme' ? (ui.night ? ui.theme.mapNight : ui.theme.mapDay) : settings.mapStyle);

  onMount(() => {
    mapCtl.init(el, ui.theme, ui.night, styleId, {
      onFlightClick: (id) => ui.go('flight', id),
      onSiteClick: (id) => ui.go('site', id),
      onMediaClick: (id) => {
        ui.focusMedia = id;
        const m = data.get<import('../lib/models').Media>(id);
        if (m?.trackT != null) ui.replayT = m.trackT;
      },
      onTrackPick: (t, lat, lng) => {
        ui.mapPick = { t, lat, lng };
        ui.replayT = t;
        mapCtl.setPick(lat, lng);
      },
    });
    const ro = new ResizeObserver(() => mapCtl.resize());
    ro.observe(el);
    return () => {
      ro.disconnect();
      mapCtl.destroy();
    };
  });

  // look
  $effect(() => {
    mapCtl.setLook(ui.theme, ui.night, styleId);
  });
  $effect(() => {
    mapCtl.setColorBy(settings.colorBy);
  });

  // scene
  $effect(() => {
    const r = ui.route;
    const flights = data.flights;
    if (r.view === 'flight' && r.id) {
      const f = data.get<Flight>(r.id);
      if (!f) return;
      const media = data.mediaFor(f.id);
      if (currentFlight === f.id && currentTrack) {
        mapCtl.show({ kind: 'flight', flight: f, track: currentTrack, media }, false);
        return;
      }
      currentFlight = f.id;
      currentTrack = null;
      loadTrack(f).then((t) => {
        if (ui.route.id !== f.id || !t) return;
        currentTrack = t;
        trackVersion++;
        mapCtl.show({ kind: 'flight', flight: f, track: t, media: data.mediaFor(f.id) }, true);
        mapCtl.setReplay(ui.replayT);
      });
      return;
    }
    currentFlight = null;
    currentTrack = null;
    if (r.view === 'map' || r.view === 'site') {
      const st = siteStats();
      const sel = r.view === 'site' ? st.find((s) => s.site.id === r.id) : null;
      mapCtl.show({ kind: 'heat', flights, tracks: [], sites: st.map((s) => ({ id: s.site.id, name: s.site.name, lat: s.site.lat, lng: s.site.lng, count: s.flights.length })) }, !sel);
      if (sel) mapCtl.flyTo(sel.site.lat, sel.site.lng, 14);
      return;
    }
    mapCtl.show({ kind: 'overview', flights }, r.view === 'flights');
  });

  $effect(() => {
    const t = ui.replayT;
    void trackVersion;
    if (!currentTrack) return;
    mapCtl.setReplay(t);
    if (ui.playing) mapCtl.follow(t);
  });

  $effect(() => {
    mapCtl.highlightMedia(ui.focusMedia);
  });
</script>

<div class="map" bind:this={el}></div>

<style>
  .map {
    position: absolute;
    inset: 0;
    background: var(--map-bg);
  }
</style>
