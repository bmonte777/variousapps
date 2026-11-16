<script lang="ts">
  import { L } from '../../../../lib/tr.svelte';
  import { standalone } from '../../../../lib/standalone.svelte';
  import { ui as hub } from '../../../../lib/ui.svelte';
  import PageHead from '../../../../ui/PageHead.svelte';
  import { alarmState, autostartEnabled, reschedule, setAutostart, ShiftAlarm, testDesktopAlarm, type AndroidStatus, type SettingsTarget } from '../../lib/alarms.svelte';
  import { DEFAULT_PLAN, type AlertKind } from '../../lib/models.ts';
  import { isAndroid, isTauri, platformName } from '../../lib/platform';
  import { ALERT_LABELS, DEFAULT_ALERTS, local, patchLocal, patchPlan, saveSynced, synced, type AlertMode } from '../../lib/settings.svelte';
  import { canSync, ROSTER_FILE, syncNow, syncState } from '../../lib/sync.svelte';
  import { ui } from '../../lib/ui.svelte';
  import { fmtDate, fmtTime } from '../../lib/time.ts';
  import Icon from '../Icon.svelte';
  import PlanNum from '../PlanNum.svelte';
  import PlanTime from '../PlanTime.svelte';

  let android = $state<AndroidStatus | null>(null);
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
      if (r.opened === 'app' && target === 'autostart') ui.say(L('Opened app info — look for Autostart there.'), 'info');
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
      await ShiftAlarm.test({ fullScreen: full, seconds: 10, title: full ? L('Test alarm') : L('Test reminder'), body: L('This is how Recomp Hub alerts look.') });
      ui.say(full ? L('Full-screen test alarm in 10 s — lock the phone to see it.') : L('Test notification in 10 s.'), 'info');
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
    if (!confirm(L('Put every plan number back to its default?'))) return;
    const { lat, lon, place } = synced.plan;
    patchPlan({ ...DEFAULT_PLAN, lat, lon, place });
  }
  function resetAlerts() {
    synced.alerts = structuredClone(DEFAULT_ALERTS);
    saveSynced();
  }
  function useLocation() {
    if (!navigator.geolocation) return ui.say(L('Location is not available here.'), 'error');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        patchPlan({ lat: Math.round(pos.coords.latitude * 1e4) / 1e4, lon: Math.round(pos.coords.longitude * 1e4) / 1e4, place: L('My location') });
        ui.say(L('Location set for sunrise and sunset.'), 'ok');
      },
      (err) => ui.say(L('Couldn’t get your location: {0}', err.message), 'error'),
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
  const kinds = Object.keys(ALERT_LABELS) as AlertKind[];
</script>

<div class="page">
  <PageHead kicker={L('Shifts')} title={L('Settings')} />

  <section class="card stack">
    <p class="muted small">{L('The look, Day / Night, language and sync are in Recomp Hub’s Settings, for every module at once.')}</p>
    <div class="row wrap"><button class="btn small" type="button" onclick={() => hub.go('settings')}><Icon name="brush" size={18} />{L('Open Recomp Hub’s Settings')}</button></div>
  </section>

  <!-- ================= Plan ================= -->
  <section class="card stack">
    <div class="row"><h2 class="grow">{L('Plan rules')}</h2><button class="btn small ghost" type="button" onclick={resetPlan}>{L('Defaults')}</button></div>
    <p class="muted small">{L('Every number the plan uses. Changes apply straight away and sync to your other devices.')}</p>

    <h3>{L('Sleep')}</h3>
    <div class="grid3">
      <PlanNum k="sleepNeedMin" label={L('Main sleep')} scale={60} step={0.25} min={4} max={11} suffix={L('h')} />
      <PlanTime k="offBed" label={L('Days off: bedtime (anchor)')} />
      <PlanTime k="offWake" label={L('Days off: wake (anchor)')} />
      <PlanTime k="sleepInUntil" label={L('Sleep in until (before first night)')} />
      <PlanNum k="dayBlockMin" label={L('Day sleep between nights')} scale={60} step={0.25} min={3} max={10} suffix={L('h')} />
      <PlanNum k="recoverySleepMin" label={L('Recovery sleep after last night')} scale={60} step={0.25} min={1} max={6} suffix={L('h')} />
      <PlanTime k="recoveryBedtime" label={L('Bedtime on the recovery day')} />
      <PlanNum k="commuteMin" label={L('Commute')} min={0} max={180} suffix={L('min')} />
      <PlanNum k="prepMin" label={L('Get ready before leaving')} min={0} max={180} suffix={L('min')} />
      <PlanNum k="windDownMin" label={L('Wind down after getting home')} min={0} max={120} suffix={L('min')} />
      <PlanNum k="quickReturnH" label={L('Quick return if a gap is under')} step={0.5} min={6} max={16} suffix={L('h')} />
    </div>

    <h3>{L('Naps')}</h3>
    <div class="field">
      <span>{L('Before the first night of a run')}</span>
      <div class="seg">
        <button type="button" class:on={synced.plan.firstNightNap === 'afternoon'} onclick={() => patchPlan({ firstNightNap: 'afternoon' })}>{L('Afternoon nap (+ top-up)')}</button>
        <button type="button" class:on={synced.plan.firstNightNap === 'pre-shift'} onclick={() => patchPlan({ firstNightNap: 'pre-shift' })}>{L('Nap right before the shift')}</button>
      </div>
    </div>
    <div class="grid3">
      <PlanTime k="afternoonNapStart" label={L('Afternoon nap starts')} />
      <PlanNum k="napLongMin" label={L('Long nap (one cycle)')} min={45} max={120} suffix={L('min')} />
      <PlanNum k="napShortMin" label={L('Short nap')} min={10} max={40} suffix={L('min')} />
      <PlanNum k="napBufferMin" label={L('Awake after a nap before leaving')} min={0} max={120} suffix={L('min')} />
      <PlanNum k="longNapIfAwakeH" label={L('Long nap if awake at least')} step={0.5} min={4} max={20} suffix={L('h')} />
      <PlanNum k="shortNapIfAwakeH" label={L('Short nap if awake at least')} step={0.5} min={1} max={12} suffix={L('h')} />
      <PlanNum k="topUpIfAwakeH" label={L('Top-up nap if the gap after the afternoon nap is')} step={0.5} min={3} max={12} suffix={L('h')} />
    </div>

    <h3>{L('Light and caffeine')}</h3>
    <div class="grid3">
      <PlanNum k="brightLightShare" label={L('Bright light: first part of a night shift')} scale={0.01} step={5} min={10} max={100} suffix="%" />
      <PlanNum k="morningLightMin" label={L('Morning daylight on day shifts')} min={5} max={120} suffix={L('min')} />
      <PlanNum k="caffeineCutoffH" label={L('Last caffeine before sleep')} step={0.5} min={2} max={12} suffix={L('h')} />
    </div>

    <h3>{L('Meals')}</h3>
    <div class="grid3">
      <PlanNum k="breakfastAfterWakeMin" label={L('Breakfast after waking')} min={0} max={180} suffix={L('min')} />
      <PlanTime k="lunchTime" label={L('Lunch')} />
      <PlanTime k="dinnerTime" label={L('Dinner')} />
      <PlanNum k="mealLeadMin" label={L('Main meal at least … before a night shift')} min={30} max={360} suffix={L('min')} />
      <PlanTime k="snackStart" label={L('Night snack window from')} />
      <PlanTime k="snackEnd" label={L('Night snack window to')} />
      <PlanTime k="noHeavyStart" label={L('No heavy meals from')} />
      <PlanTime k="noHeavyEnd" label={L('No heavy meals until')} />
    </div>

    <h3>{L('Walk')}</h3>
    <div class="grid3">
      <PlanNum k="walkMin" label={L('Walk length')} min={30} max={180} step={5} suffix={L('min')} />
      <PlanNum k="walkDaysPerWeek" label={L('Walks per week')} min={0} max={7} />
    </div>

    <h3>{L('Location (sunrise and sunset)')}</h3>
    <div class="grid3">
      <label class="field"><span>{L('Place')}</span><input type="text" value={synced.plan.place} onchange={(e) => patchPlan({ place: (e.currentTarget as HTMLInputElement).value })} /></label>
      <PlanNum k="lat" label={L('Latitude')} step={0.0001} min={-90} max={90} />
      <PlanNum k="lon" label={L('Longitude')} step={0.0001} min={-180} max={180} />
    </div>
    <div class="row wrap">
      {#if !isAndroid}<button class="btn small" type="button" onclick={useLocation}><Icon name="location" size={18} />{L('Use my location')}</button>{/if}
      <button class="btn small ghost" type="button" onclick={() => patchPlan({ lat: DEFAULT_PLAN.lat, lon: DEFAULT_PLAN.lon, place: L('Lisbon') })}>{L('Lisbon')}</button>
    </div>
  </section>

  <!-- ================= Alerts ================= -->
  <section class="card stack">
    <div class="row"><h2 class="grow">{L('Alarms and reminders')}</h2><button class="btn small ghost" type="button" onclick={resetAlerts}>{L('Defaults')}</button></div>
    {#if standalone.shiftclock}
      <p class="quiet"><Icon name="info" size={18} />{L('The standalone ShiftClock is installed on this {0}, so it rings these alarms here and Recomp Hub stays quiet. Uninstall ShiftClock when you are ready and Recomp Hub starts ringing by itself.', isAndroid ? L('phone or tablet') : L('PC'))}</p>
    {:else}
      <p class="muted small">{L('For each kind: off, a notification, or a full-screen alarm. {0} alerts planned for the next 14 days.', alarmState.scheduled)}{alarmState.lastScheduled ? ' ' + L('(updated {0})', fmtTime(alarmState.lastScheduled)) : ''}{#if isAndroid && !alarmState.exact} {L('Exact alarms are off — times may drift; see below.')}{/if}</p>
    {/if}
    <p class="muted small">{L('These choices sync to your other devices and to the standalone ShiftClock.')}</p>
    <div class="alerts">
      {#each kinds as k (k)}
        <div class="al">
          <span class="an">{L(ALERT_LABELS[k])}</span>
          <div class="seg">
            {#each [['off', 'Off'], ['notify', 'Notify'], ['alarm', 'Alarm']] as [m, l] (m)}
              <button type="button" class:on={synced.alerts[k].mode === m} onclick={() => setAlert(k, m as AlertMode)}>{L(l)}</button>
            {/each}
          </div>
          <label class="lead"><input type="number" min="0" max="120" value={synced.alerts[k].lead} onchange={(e) => setLead(k, Number((e.currentTarget as HTMLInputElement).value))} aria-label={L('{0}: minutes early', L(ALERT_LABELS[k]))} /><span class="muted">{L('min early')}</span></label>
        </div>
      {/each}
    </div>
    {#if !standalone.shiftclock}
      <div class="row wrap">
        <button class="btn small" type="button" onclick={() => test(false)}><Icon name="bell" size={18} />{L('Test notification')}</button>
        <button class="btn small" type="button" onclick={() => test(true)}><Icon name="alarm" size={18} />{L('Test alarm')}</button>
      </div>
    {/if}
  </section>

  {#if isAndroid && !standalone.shiftclock}
    <section class="card stack">
      <h2>{L('Android: make alarms reliable')}</h2>
      {#if android}
        <ul class="status">
          <li class:ok={android.notifications}><Icon name={android.notifications ? 'check' : 'info'} size={18} />{android.notifications ? L('Notifications allowed') : L('Notifications blocked')}{#if !android.notifications}<button class="btn small" type="button" onclick={askNotif}>{L('Allow')}</button>{/if}</li>
          <li class:ok={android.exactAlarms}><Icon name={android.exactAlarms ? 'check' : 'info'} size={18} />{android.exactAlarms ? L('Exact alarms on') : L('Exact alarms off')}{#if !android.exactAlarms}<button class="btn small" type="button" onclick={() => open('exact')}>{L('Turn on')}</button>{/if}</li>
          <li class:ok={android.fullScreen}><Icon name={android.fullScreen ? 'check' : 'info'} size={18} />{android.fullScreen ? L('Full-screen alarms allowed') : L('Full-screen alarms not allowed')}{#if !android.fullScreen}<button class="btn small" type="button" onclick={() => open('fullscreen')}>{L('Allow')}</button>{/if}</li>
          <li class:ok={android.batteryUnrestricted}><Icon name={android.batteryUnrestricted ? 'check' : 'info'} size={18} />{android.batteryUnrestricted ? L('Battery: no restrictions') : L('Battery: restricted')}{#if !android.batteryUnrestricted}<button class="btn small" type="button" onclick={() => open('app')}>{L('Fix')}</button>{/if}</li>
        </ul>
      {/if}
      <h3>{L('Xiaomi / Redmi / POCO (HyperOS, MIUI)')}</h3>
      <p class="muted small">{L('Xiaomi stops apps in the background unless you allow it. Do these once on the phone and on the Xiaomi Pad:')}</p>
      <ol class="steps">
        <li><b>{L('Autostart:')}</b> {L('switch Recomp Hub on (if App info opens instead, tap Autostart there).')} <button class="btn small" type="button" onclick={() => open('autostart')}>{L('Open Autostart')}</button></li>
        <li><b>{L('Battery saver:')}</b> {L('App info › Battery saver › No restrictions.')} <button class="btn small" type="button" onclick={() => open('app')}>{L('Open App info')}</button></li>
        <li><b>{L('Lock screen and pop-ups:')}</b> {L('App info › Other permissions: allow Show on Lock screen and Display pop-up windows while running in the background (needed for full-screen alarms).')} <button class="btn small" type="button" onclick={() => open('other')}>{L('Open')}</button></li>
        <li><b>{L('Notifications:')}</b> {L('App info › Notifications: allow, and for the “Shift alarms” channel turn on Lock screen, Floating notifications and Sound.')}</li>
        <li><b>{L('Recent apps:')}</b> {L('open the recent-apps screen, long-press Recomp Hub and tap the lock so cleaning doesn’t close it.')}</li>
        <li>{L('Finally tap Test alarm above, lock the screen, and wait 10 seconds.')}</li>
      </ol>
      <p class="muted small">{L('Alarms are planned 14 days ahead and re-planned every time you open the app, after a restart, and when the roster or rules change.')}</p>
    </section>
  {/if}

  {#if isTauri}
    <section class="card stack">
      <h2>{L('Windows')}</h2>
      <label class="check"><input type="checkbox" checked={autostart} onchange={(e) => toggleAutostart((e.currentTarget as HTMLInputElement).checked)} />{L('Start with Windows (opens quietly in the tray)')}</label>
      <p class="muted small">{L('Closing the window keeps Recomp Hub running in the tray (bottom-right, near the clock) so reminders still pop up. To quit, right-click the tray icon › Quit. Full-screen alarms bring the window to the front with a sound.')}</p>
    </section>
  {/if}

  <!-- ================= Sync ================= -->
  <section class="card stack">
    <h2>{L('Sync between devices')}</h2>
    <p class="muted small">{L('Roster, shift types, plan rules and alarm choices sync through the ShiftClock Gist — the same files the standalone ShiftClock uses, so both stay in step. The Gist also gets {0}, which the standalone Kettle reads.', ROSTER_FILE)}</p>
    <div class="row wrap">
      <button class="btn primary" type="button" disabled={!canSync()} onclick={() => syncNow()}><Icon name="sync" size={18} />{L('Sync now')}</button>
      <button class="btn" type="button" onclick={() => hub.go('settings')}>{L('Settings › Sync')}</button>
      <span class="muted small">{syncState.message}{syncState.lastSync ? ` · ${L('last {0}', `${fmtDate(syncState.lastSync)} ${fmtTime(syncState.lastSync)}`)}` : ''}</span>
    </div>
  </section>

  <section class="card stack">
    <h2>{L('About')}</h2>
    <p class="small muted">{L('Shifts — ShiftClock inside Recomp Hub · {0} · 24-hour time, dd/mm/yyyy, weeks start on Monday.', platformName)}</p>
    <p class="small muted">{L('The plan follows common shift-work sleep guidance (anchor sleep, pre-shift naps, timed light, caffeine cut-off, meal timing). Every number is above.')}</p>
  </section>
</div>

<style>
  .small {
    font-size: 13px;
    margin: 0;
  }
  .quiet {
    display: flex;
    gap: 8px;
    align-items: flex-start;
    margin: 0;
    padding: 10px 12px;
    border-radius: var(--radius);
    background: color-mix(in srgb, var(--accent-text) 12%, transparent);
    font-size: 14px;
  }
  h3 {
    margin-top: 6px;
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
</style>
