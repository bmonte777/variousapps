<script lang="ts">
  import { alarmState, autostartEnabled, reschedule, setAutostart, ShiftAlarm, testDesktopAlarm, type AndroidStatus, type SettingsTarget } from '../../lib/alarms.svelte';
  import { checkAccess } from '../../lib/github';
  import { connect, softenDefaults } from '../../lib/connect';
  import { store } from '../../lib/data.svelte';
  import { DEFAULT_PLAN, type AlertKind } from '../../lib/models.ts';
  import { isAndroid, isTauri, platformName } from '../../lib/platform';
  import { ALERT_LABELS, DEFAULT_ALERTS, local, patchLocal, patchPlan, saveLocal, saveSynced, synced, type AlertMode } from '../../lib/settings.svelte';
  import { canSync, ROSTER_FILE, syncNow, syncState } from '../../lib/sync.svelte';
  import { THEMES } from '../../lib/themes';
  import { ui } from '../../lib/ui.svelte';
  import { fmtDate, fmtTime } from '../../lib/time.ts';
  import Icon from '../Icon.svelte';
  import PlanNum from '../PlanNum.svelte';
  import PlanTime from '../PlanTime.svelte';

  let android = $state<AndroidStatus | null>(null);
  let access = $state('');
  let autostart = $state(local.autostart);

  async function refreshAndroid() {
    if (!isAndroid) return;
    try {
      android = await ShiftAlarm.status();
    } catch (e) {
      ui.say((e as Error).message, 'error');
    }
  }
  $effect(() => {
    void refreshAndroid();
    if (isTauri) autostartEnabled().then((v) => (autostart = v)).catch(() => {});
    const onVis = () => document.visibilityState === 'visible' && refreshAndroid();
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  });

  async function open(target: SettingsTarget) {
    try {
      const r = await ShiftAlarm.openSettings({ target });
      if (r.opened === 'app' && target === 'autostart') ui.say('Opened app info — look for Autostart there.', 'info');
    } catch (e) {
      ui.say((e as Error).message, 'error');
    }
  }
  async function askNotif() {
    await ShiftAlarm.requestNotifications();
    await refreshAndroid();
    void reschedule();
  }
  async function test(full: boolean) {
    if (isAndroid) {
      await ShiftAlarm.test({ fullScreen: full, seconds: 10 });
      ui.say(full ? 'Full-screen test alarm in 10 s — lock the phone to see it.' : 'Test notification in 10 s.', 'info');
    } else testDesktopAlarm(full);
  }

  function setAlert(k: AlertKind, mode: AlertMode) {
    synced.alerts[k] = { ...synced.alerts[k], mode };
    saveSynced();
  }
  function setLead(k: AlertKind, lead: number) {
    synced.alerts[k] = { ...synced.alerts[k], lead: Math.max(0, Math.min(120, lead || 0)) };
    saveSynced();
  }
  function resetPlan() {
    if (!confirm('Put every plan number back to its default?')) return;
    const { lat, lon, place } = synced.plan;
    patchPlan({ ...DEFAULT_PLAN, lat, lon, place });
  }
  function resetAlerts() {
    synced.alerts = structuredClone(DEFAULT_ALERTS);
    saveSynced();
  }
  function useLocation() {
    if (!navigator.geolocation) return ui.say('Location is not available here.', 'error');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        patchPlan({ lat: Math.round(pos.coords.latitude * 1e4) / 1e4, lon: Math.round(pos.coords.longitude * 1e4) / 1e4, place: 'My location' });
        ui.say('Location set for sunrise and sunset.', 'ok');
      },
      (err) => ui.say(`Couldn't get your location: ${err.message}`, 'error'),
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 3600000 },
    );
  }
  async function toggleAutostart(on: boolean) {
    try {
      await setAutostart(on);
      autostart = on;
      patchLocal({ autostart: on });
    } catch (e) {
      ui.say((e as Error).message, 'error');
    }
  }
  let connecting = $state(false);
  let connectLines = $state<string[]>([]);
  let connectOk = $state<boolean | null>(null);
  async function doConnect() {
    connecting = true;
    try {
      const r = await connect();
      connectLines = r.lines;
      connectOk = r.ok;
      if (r.ok) {
        store.types = softenDefaults(store.types);
        await syncNow();
        void reschedule();
      }
    } finally {
      connecting = false;
    }
  }
  async function doCheck() {
    access = 'Checking…';
    access = await checkAccess();
  }
  const kinds = Object.keys(ALERT_LABELS) as AlertKind[];
</script>

<div class="page">
  <header>
    <div class="label">Settings</div>
    <h1>Settings</h1>
  </header>

  <!-- ================= Appearance ================= -->
  <section class="card stack">
    <h2>Look</h2>
    <div class="field">
      <span>Display mode</span>
      <div class="seg">
        {#each [['auto', 'Auto (follow system)'], ['day', 'Day'], ['night', 'Night']] as [m, l] (m)}
          <button type="button" class:on={local.mode === m} onclick={() => patchLocal({ mode: m as 'auto' | 'day' | 'night' })}>{l}</button>
        {/each}
      </div>
    </div>
    <div class="themes">
      {#each THEMES as t (t.id)}
        {@const pal = ui.night ? t.night : t.day}
        <button type="button" class="theme" class:on={local.theme === t.id} onclick={() => patchLocal({ theme: t.id })} aria-pressed={local.theme === t.id} style="background:{pal.bg}; color:{pal.text}; border-color:{local.theme === t.id ? pal.accent : pal.line}; font-family:{t.fontUi}; border-radius:{t.radius}px">
          <span class="tn" style="font-family:{t.fontDisplay}; font-style:{t.displayStyle}; font-weight:{t.displayWeight}">{t.name}</span>
          <span class="tt" style="color:{pal.muted}">{t.tagline}</span>
          <span class="sw">
            {#each [pal.sleep, pal.nap, pal.shift, pal.light, pal.walk, pal.meal, pal.accent] as c, i (i)}<i style="background:{c}"></i>{/each}
          </span>
        </button>
      {/each}
    </div>
  </section>

  <!-- ================= Plan ================= -->
  <section class="card stack">
    <div class="row"><h2 class="grow">Plan rules</h2><button class="btn small ghost" type="button" onclick={resetPlan}>Defaults</button></div>
    <p class="muted small">Every number the plan uses. Changes apply straight away and sync to your other devices.</p>

    <h3>Sleep</h3>
    <div class="grid3">
      <PlanNum k="sleepNeedMin" label="Main sleep" scale={60} step={0.25} min={4} max={11} suffix="h" />
      <PlanTime k="offBed" label="Days off: bedtime (anchor)" />
      <PlanTime k="offWake" label="Days off: wake (anchor)" />
      <PlanTime k="sleepInUntil" label="Sleep in until (before first night)" />
      <PlanNum k="dayBlockMin" label="Day sleep between nights" scale={60} step={0.25} min={3} max={10} suffix="h" />
      <PlanNum k="recoverySleepMin" label="Recovery sleep after last night" scale={60} step={0.25} min={1} max={6} suffix="h" />
      <PlanTime k="recoveryBedtime" label="Bedtime on the recovery day" />
      <PlanNum k="commuteMin" label="Commute" min={0} max={180} suffix="min" />
      <PlanNum k="prepMin" label="Get ready before leaving" min={0} max={180} suffix="min" />
      <PlanNum k="windDownMin" label="Wind down after getting home" min={0} max={120} suffix="min" />
      <PlanNum k="quickReturnH" label="Quick return if a gap is under" step={0.5} min={6} max={16} suffix="h" />
    </div>

    <h3>Naps</h3>
    <div class="field">
      <span>Before the first night of a run</span>
      <div class="seg">
        <button type="button" class:on={synced.plan.firstNightNap === 'afternoon'} onclick={() => patchPlan({ firstNightNap: 'afternoon' })}>Afternoon nap (+ top-up)</button>
        <button type="button" class:on={synced.plan.firstNightNap === 'pre-shift'} onclick={() => patchPlan({ firstNightNap: 'pre-shift' })}>Nap right before the shift</button>
      </div>
    </div>
    <div class="grid3">
      <PlanTime k="afternoonNapStart" label="Afternoon nap starts" />
      <PlanNum k="napLongMin" label="Long nap (one cycle)" min={45} max={120} suffix="min" />
      <PlanNum k="napShortMin" label="Short nap" min={10} max={40} suffix="min" />
      <PlanNum k="napBufferMin" label="Awake after a nap before leaving" min={0} max={120} suffix="min" />
      <PlanNum k="longNapIfAwakeH" label="Long nap if awake at least" step={0.5} min={4} max={20} suffix="h" />
      <PlanNum k="shortNapIfAwakeH" label="Short nap if awake at least" step={0.5} min={1} max={12} suffix="h" />
      <PlanNum k="topUpIfAwakeH" label="Top-up nap if the gap after the afternoon nap is" step={0.5} min={3} max={12} suffix="h" />
    </div>

    <h3>Light and caffeine</h3>
    <div class="grid3">
      <PlanNum k="brightLightShare" label="Bright light: first part of a night shift" scale={0.01} step={5} min={10} max={100} suffix="%" />
      <PlanNum k="morningLightMin" label="Morning daylight on day shifts" min={5} max={120} suffix="min" />
      <PlanNum k="caffeineCutoffH" label="Last caffeine before sleep" step={0.5} min={2} max={12} suffix="h" />
    </div>

    <h3>Meals</h3>
    <div class="grid3">
      <PlanNum k="breakfastAfterWakeMin" label="Breakfast after waking" min={0} max={180} suffix="min" />
      <PlanTime k="lunchTime" label="Lunch" />
      <PlanTime k="dinnerTime" label="Dinner" />
      <PlanNum k="mealLeadMin" label="Main meal at least … before a night shift" min={30} max={360} suffix="min" />
      <PlanTime k="snackStart" label="Night snack window from" />
      <PlanTime k="snackEnd" label="Night snack window to" />
      <PlanTime k="noHeavyStart" label="No heavy meals from" />
      <PlanTime k="noHeavyEnd" label="No heavy meals until" />
    </div>

    <h3>Walk</h3>
    <div class="grid3">
      <PlanNum k="walkMin" label="Walk length" min={30} max={180} step={5} suffix="min" />
      <PlanNum k="walkDaysPerWeek" label="Walks per week" min={0} max={7} />
    </div>

    <h3>Location (sunrise and sunset)</h3>
    <div class="grid3">
      <label class="field"><span>Place</span><input type="text" value={synced.plan.place} onchange={(e) => patchPlan({ place: (e.currentTarget as HTMLInputElement).value })} /></label>
      <PlanNum k="lat" label="Latitude" step={0.0001} min={-90} max={90} />
      <PlanNum k="lon" label="Longitude" step={0.0001} min={-180} max={180} />
    </div>
    <div class="row wrap">
      {#if !isAndroid}<button class="btn small" type="button" onclick={useLocation}><Icon name="location" size={18} />Use my location</button>{/if}
      <button class="btn small ghost" type="button" onclick={() => patchPlan({ lat: DEFAULT_PLAN.lat, lon: DEFAULT_PLAN.lon, place: 'Lisbon' })}>Lisbon</button>
    </div>
  </section>

  <!-- ================= Alerts ================= -->
  <section class="card stack">
    <div class="row"><h2 class="grow">Alarms and reminders</h2><button class="btn small ghost" type="button" onclick={resetAlerts}>Defaults</button></div>
    <p class="muted small">For each kind: off, a notification, or a full-screen alarm. {alarmState.scheduled} alerts planned for the next 14 days{alarmState.lastScheduled ? ` (updated ${fmtTime(alarmState.lastScheduled)})` : ''}.{#if isAndroid && !alarmState.exact} Exact alarms are off — times may drift; see below.{/if}</p>
    <div class="alerts">
      {#each kinds as k (k)}
        <div class="al">
          <span class="an">{ALERT_LABELS[k]}</span>
          <div class="seg">
            {#each [['off', 'Off'], ['notify', 'Notify'], ['alarm', 'Alarm']] as [m, l] (m)}
              <button type="button" class:on={synced.alerts[k].mode === m} onclick={() => setAlert(k, m as AlertMode)}>{l}</button>
            {/each}
          </div>
          <label class="lead"><input type="number" min="0" max="120" value={synced.alerts[k].lead} onchange={(e) => setLead(k, Number((e.currentTarget as HTMLInputElement).value))} aria-label="{ALERT_LABELS[k]}: minutes early" /><span class="muted">min early</span></label>
        </div>
      {/each}
    </div>
    <div class="row wrap">
      <button class="btn small" type="button" onclick={() => test(false)}><Icon name="bell" size={18} />Test notification</button>
      <button class="btn small" type="button" onclick={() => test(true)}><Icon name="alarm" size={18} />Test alarm</button>
    </div>
  </section>

  {#if isAndroid}
    <section class="card stack">
      <h2>Android: make alarms reliable</h2>
      {#if android}
        <ul class="status">
          <li class:ok={android.notifications}><Icon name={android.notifications ? 'check' : 'info'} size={18} />Notifications {android.notifications ? 'allowed' : 'blocked'}{#if !android.notifications}<button class="btn small" type="button" onclick={askNotif}>Allow</button>{/if}</li>
          <li class:ok={android.exactAlarms}><Icon name={android.exactAlarms ? 'check' : 'info'} size={18} />Exact alarms {android.exactAlarms ? 'on' : 'off'}{#if !android.exactAlarms}<button class="btn small" type="button" onclick={() => open('exact')}>Turn on</button>{/if}</li>
          <li class:ok={android.fullScreen}><Icon name={android.fullScreen ? 'check' : 'info'} size={18} />Full-screen alarms {android.fullScreen ? 'allowed' : 'not allowed'}{#if !android.fullScreen}<button class="btn small" type="button" onclick={() => open('fullscreen')}>Allow</button>{/if}</li>
          <li class:ok={android.batteryUnrestricted}><Icon name={android.batteryUnrestricted ? 'check' : 'info'} size={18} />Battery: {android.batteryUnrestricted ? 'no restrictions' : 'restricted'}{#if !android.batteryUnrestricted}<button class="btn small" type="button" onclick={() => open('app')}>Fix</button>{/if}</li>
        </ul>
      {/if}
      <h3>Xiaomi / Redmi / POCO (HyperOS, MIUI)</h3>
      <p class="muted small">Xiaomi stops apps in the background unless you allow it. Do these once on the phone and on the Xiaomi Pad:</p>
      <ol class="steps">
        <li><b>Autostart:</b> tap <button class="btn small" type="button" onclick={() => open('autostart')}>Open Autostart</button> and switch <b>ShiftClock</b> on. (If it opens App info instead: tap <b>Autostart</b> there.)</li>
        <li><b>Battery saver:</b> tap <button class="btn small" type="button" onclick={() => open('app')}>Open App info</button> › <b>Battery saver</b> › <b>No restrictions</b>.</li>
        <li><b>Lock screen and pop-ups:</b> in App info › <b>Other permissions</b> (<button class="btn small" type="button" onclick={() => open('other')}>open</button>), allow <b>Show on Lock screen</b> and <b>Display pop-up windows while running in the background</b> — needed for full-screen alarms.</li>
        <li><b>Notifications:</b> App info › <b>Notifications</b> — allow, and for the “Alarms” channel turn on <b>Lock screen</b>, <b>Floating notifications</b> and <b>Sound</b>.</li>
        <li><b>Recent apps:</b> open the recent-apps screen, long-press ShiftClock and tap the <b>lock</b> so cleaning doesn't close it.</li>
        <li>Finally tap <b>Test alarm</b> above, lock the screen, and wait 10 seconds.</li>
      </ol>
      <p class="muted small">Alarms are planned 14 days ahead and re-planned every time you open the app, after a restart, and when the roster or rules change.</p>
    </section>
  {/if}

  {#if isTauri}
    <section class="card stack">
      <h2>Windows</h2>
      <label class="check"><input type="checkbox" checked={autostart} onchange={(e) => toggleAutostart((e.currentTarget as HTMLInputElement).checked)} />Start with Windows (opens quietly in the tray)</label>
      <p class="muted small">Closing the window keeps ShiftClock running in the tray (bottom-right, near the clock) so reminders still pop up. To quit, right-click the tray icon › Quit. Full-screen alarms bring the window to the front with a sound.</p>
    </section>
  {/if}

  <!-- ================= Sync ================= -->
  <section class="card stack">
    <h2>Sync between devices</h2>
    <p class="muted small">Roster, shift types and plan rules sync through a secret GitHub Gist — the same one Recomp Hub uses, so both apps stay in step. Look and the token stay on each device.</p>
    <label class="field"><span>GitHub token (with the “gist” tick)</span><input type="password" autocomplete="off" bind:value={local.githubToken} onchange={saveLocal} placeholder="ghp_…" /></label>
    <div class="row wrap">
      <button class="btn primary" type="button" disabled={connecting} onclick={doConnect}><Icon name="sync" size={18} />{connecting ? 'Connecting…' : 'Connect'}</button>
      <span class="muted small">Paste the token and tap Connect: ShiftClock finds its Gist (the one Recomp Hub created) or creates it, then syncs. Do the same on each device with the same token.</span>
    </div>
    {#each connectLines as l, i (i)}<p class="small" style={connectOk === false && i === connectLines.length - 1 ? 'color:var(--danger)' : ''}>{l}</p>{/each}
    <div class="grid2">
      <label class="field"><span>This device's name</span><input type="text" bind:value={local.deviceName} onchange={saveLocal} placeholder="e.g. Phone, Pad, PC" /></label>
      <label class="check"><input type="checkbox" bind:checked={local.syncAuto} onchange={saveLocal} />Sync automatically</label>
    </div>
    <div class="row wrap">
      <button class="btn" type="button" disabled={!canSync()} onclick={() => syncNow()}><Icon name="sync" size={18} />Sync now</button>
      <span class="muted small">{syncState.message}{syncState.lastSync ? ` · last ${fmtDate(syncState.lastSync)} ${fmtTime(syncState.lastSync)}` : ''}</span>
    </div>
    <details>
      <summary>No token yet?</summary>
      <ol class="steps">
        <li>On github.com: your photo › <b>Settings</b> › <b>Developer settings</b> › <b>Personal access tokens</b> › <b>Tokens (classic)</b> › <b>Generate new token (classic)</b>. Tick <b>gist</b>, set no expiry, generate, and copy it.</li>
        <li>Paste it above and tap <b>Connect</b>. One token is enough for ShiftClock, Kettle, Recomp Hub and every device.</li>
      </ol>
      <p class="muted small">The Gist also gets <b>{ROSTER_FILE}</b> — your roster in a simple format that Kettle reads to plan lighter sessions after night shifts.</p>
    </details>
    <details>
      <summary>Advanced: Gist ID</summary>
      <label class="field"><span>Gist ID (filled in by Connect)</span><input type="text" bind:value={local.gistId} onchange={saveLocal} placeholder="the long code at the end of the Gist link" /></label>
      <div class="row wrap"><button class="btn" type="button" onclick={doCheck}>Check access</button></div>
      {#if access}<p class="small">{access}</p>{/if}
    </details>
  </section>

  <section class="card stack">
    <h2>About</h2>
    <p class="small muted">ShiftClock {typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : ''} · {platformName} · English, 24-hour time, dd/mm/yyyy, weeks start on Monday.</p>
    <p class="small muted">The plan follows common shift-work sleep guidance (anchor sleep, pre-shift naps, timed light, caffeine cut-off, meal timing). Every number is above.</p>
  </section>
</div>

<style>
  .small {
    font-size: 13px;
    margin: 0;
  }
  h3 {
    margin-top: 6px;
  }
  .themes {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
    gap: 8px;
  }
  .theme {
    min-height: 110px;
    border: 2px solid;
    padding: 12px;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
    text-align: left;
  }
  .theme.on {
    border-width: 3px;
  }
  .tn {
    font-size: 19px;
  }
  .tt {
    font-size: 12px;
    line-height: 1.25;
  }
  .sw {
    display: flex;
    gap: 3px;
    margin-top: auto;
  }
  .sw i {
    width: 14px;
    height: 14px;
    border-radius: 3px;
    display: inline-block;
  }
  .alerts {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .al {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto auto;
    align-items: center;
    gap: 8px;
    padding: 4px 0;
    border-bottom: 1px solid var(--line);
  }
  .an {
    font-size: 14px;
  }
  .lead {
    display: flex;
    align-items: center;
    gap: 4px;
    font-size: 12px;
  }
  .lead input {
    width: 64px;
  }
  @media (max-width: 600px) {
    .al {
      grid-template-columns: minmax(0, 1fr) auto;
    }
    .an {
      grid-column: 1 / -1;
    }
  }
  .status {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .status li {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 44px;
    color: var(--danger);
  }
  .status li.ok {
    color: var(--ok);
  }
  .status li .btn {
    margin-left: auto;
  }
  .steps {
    margin: 0;
    padding-left: 20px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    font-size: 14px;
  }
  details summary {
    min-height: 44px;
    display: flex;
    align-items: center;
    cursor: pointer;
    font-weight: 600;
  }
</style>
