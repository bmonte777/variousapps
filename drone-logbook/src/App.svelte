<script lang="ts">
  import { onMount } from 'svelte';
  import { data } from './lib/data.svelte';
  import { enrichAll, importLogs, refreshPendingCount, retryPending } from './lib/importer.svelte';
  import { collectPaths, filesFromList, isAndroid, isTauri } from './lib/platform';
  import { settings } from './lib/settings.svelte';
  import { startSync } from './lib/sync.svelte';
  import { ui } from './lib/ui.svelte';
  import MapView from './ui/MapView.svelte';
  import Nav from './ui/Nav.svelte';
  import Panel from './ui/Panel.svelte';
  import TopBar from './ui/TopBar.svelte';
  import AircraftDetail from './ui/views/AircraftDetail.svelte';
  import BatteryDetail from './ui/views/BatteryDetail.svelte';
  import Checklist from './ui/views/Checklist.svelte';
  import Fleet from './ui/views/Fleet.svelte';
  import FlightDetail from './ui/views/FlightDetail.svelte';
  import FlightList from './ui/views/FlightList.svelte';
  import Gear from './ui/views/Gear.svelte';
  import Import from './ui/views/Import.svelte';
  import Reminders from './ui/views/Reminders.svelte';
  import Settings from './ui/views/Settings.svelte';
  import Sites from './ui/views/Sites.svelte';
  import Stats from './ui/views/Stats.svelte';

  let dropping = $state(false);

  $effect(() => {
    void settings.theme;
    void settings.mode;
    void ui.systemDark;
    ui.apply();
  });

  // Small hook for automated screenshots and tests (local only).
  (window as unknown as { droneLogbook: unknown }).droneLogbook = {
    data,
    ui,
    importBytes: (list: { name: string; bytes: Uint8Array }[]) =>
      importLogs(
        list.map((f) => ({
          name: f.name,
          size: f.bytes.length,
          lastModified: Date.now(),
          bytes: async () => f.bytes,
          slice: async (a: number, b: number) => f.bytes.slice(a, b),
          blobUrl: async () => '',
        })),
      ),
  };

  onMount(() => {
    (async () => {
      await data.load();
      await refreshPendingCount();
      const online = () => {
        retryPending();
        enrichAll();
      };
      await startSync(online);
      online();
    })();

    let unlisten: (() => void) | null = null;
    if (isAndroid) {
      import('@capacitor/app').then(({ App }) => {
        App.addListener('backButton', () => {
          if (!ui.back()) App.minimizeApp();
        });
      });
    }
    if (isTauri) {
      import('@tauri-apps/api/webview').then(async ({ getCurrentWebview }) => {
        unlisten = await getCurrentWebview().onDragDropEvent(async (ev) => {
          const p = ev.payload;
          if (p.type === 'enter' || p.type === 'over') dropping = true;
          else if (p.type === 'leave') dropping = false;
          else if (p.type === 'drop') {
            dropping = false;
            const files = await collectPaths(p.paths, ['.txt']);
            if (files.length) {
              ui.go('import');
              await importLogs(files);
            } else ui.say('No DJI flight records (.txt) in what you dropped', 'info');
          }
        });
      });
    }
    return () => unlisten?.();
  });

  function onDrop(e: DragEvent) {
    if (isTauri) return;
    e.preventDefault();
    dropping = false;
    const list = e.dataTransfer?.files;
    if (list?.length) {
      ui.go('import');
      importLogs(filesFromList(list));
    }
  }
</script>

<div
  class="app"
  class:wide={ui.wide}
  role="application"
  ondragover={(e) => {
    if (!isTauri) {
      e.preventDefault();
      dropping = true;
    }
  }}
  ondragleave={() => !isTauri && (dropping = false)}
  ondrop={onDrop}
>
  <div class="mapwrap"><MapView /></div>
  <TopBar />
  <Nav />
  <Panel>
    {#key ui.route.view + (ui.route.id || '')}
      {#if ui.route.view === 'flights'}<FlightList />
      {:else if ui.route.view === 'flight' && ui.route.id}<FlightDetail id={ui.route.id} />
      {:else if ui.route.view === 'map'}<Sites />
      {:else if ui.route.view === 'site'}<Sites id={ui.route.id} />
      {:else if ui.route.view === 'fleet'}<Fleet />
      {:else if ui.route.view === 'battery' && ui.route.id}<BatteryDetail id={ui.route.id} />
      {:else if ui.route.view === 'aircraft' && ui.route.id}<AircraftDetail id={ui.route.id} />
      {:else if ui.route.view === 'reminders'}<Reminders />
      {:else if ui.route.view === 'checklist'}<Checklist />
      {:else if ui.route.view === 'gear'}<Gear />
      {:else if ui.route.view === 'stats'}<Stats />
      {:else if ui.route.view === 'import'}<Import />
      {:else if ui.route.view === 'settings'}<Settings />
      {/if}
    {/key}
  </Panel>

  {#if dropping}
    <div class="drop"><div>Drop the FlightRecord folder or log files to import</div></div>
  {/if}
  {#if ui.toast}
    <div class="toast {ui.toast.kind}" role="status">{ui.toast.text}</div>
  {/if}
</div>

<style>
  .app {
    position: fixed;
    inset: 0;
    overflow: hidden;
    background-color: var(--bg);
    background-image: var(--texture);
  }
  .mapwrap {
    position: absolute;
    top: calc(var(--top-h) + var(--safe-top));
    left: 0;
    right: 0;
    bottom: calc(var(--nav-h) + var(--safe-bottom));
  }
  .app.wide .mapwrap {
    left: calc(var(--rail-w) + var(--side-w));
    bottom: 0;
  }
  :global([data-theme='golden']) .app.wide .mapwrap {
    left: calc(var(--rail-w) + var(--side-w) + 16px);
    top: calc(var(--top-h) + var(--safe-top) + 8px);
    right: 8px;
    bottom: 8px;
    border-radius: var(--radius-lg);
    overflow: hidden;
  }
  :global([data-theme='blueprint']) .mapwrap {
    outline: 1px solid var(--line-strong);
  }
  .drop {
    position: absolute;
    inset: 0;
    z-index: 90;
    background: var(--scrim);
    display: grid;
    place-items: center;
    pointer-events: none;
  }
  .drop div {
    padding: 22px 28px;
    border: 3px dashed var(--accent);
    border-radius: var(--radius-lg);
    background: var(--surface);
    font-weight: 700;
    font-size: 18px;
  }
  .toast {
    position: absolute;
    left: 50%;
    transform: translateX(-50%);
    bottom: calc(var(--nav-h) + var(--safe-bottom) + 16px);
    z-index: 95;
    max-width: min(92vw, 520px);
    padding: 12px 16px;
    border-radius: var(--radius);
    background: var(--text);
    color: var(--bg);
    font-weight: 600;
    box-shadow: 0 6px 24px rgba(0, 0, 0, 0.25);
  }
  .app.wide .toast {
    bottom: 24px;
  }
  .toast.error {
    background: var(--danger);
    color: #fff;
  }
  .toast.ok {
    background: var(--ok);
    color: #fff;
  }
</style>
