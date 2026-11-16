<script lang="ts">
  import { L } from '../../../../lib/tr.svelte';
  import { standalone } from '../../../../lib/standalone.svelte';
  import { ui as hub } from '../../../../lib/ui.svelte';
  import { onMount } from 'svelte';
  import { data } from '../../lib/data.svelte';
  import { fmtDateTime } from '../../lib/dates';
  import { ensurePermission, notifyNow } from '../../lib/notify';
  import { platformName, saveFile } from '../../lib/platform';
  import { saveSettings, settings } from '../../lib/settings.svelte';
  import { shift } from '../../lib/shiftclock.svelte';
  import { speak, voices, type VoiceInfo } from '../../lib/speech';
  import { sessionsCsv } from '../../lib/stats';
  import { syncNow, syncState } from '../../lib/sync.svelte';
  import { ui } from '../../lib/ui.svelte';
  import Icon from '../Icon.svelte';
  import PageHead from '../PageHead.svelte';

  let vlist = $state<VoiceInfo[]>([]);
  onMount(async () => (vlist = await voices()));

  async function testReminder() {
    if (!(await ensurePermission())) return ui.say(L('Notifications are blocked — allow them for Recomp Hub in the system settings'), 'error');
    const ok = await notifyNow(L('Workout reminder'), L('This is how a session reminder looks.'));
    ui.say(ok ? L('Reminder sent') : L('Could not show a notification'), ok ? 'ok' : 'error');
  }
  async function exportCsv() {
    try {
      ui.say(L('Saved to {0}', await saveFile('kettle-sessions.csv', sessionsCsv(data.sessions, data.equipment, data.libById), 'text/csv')), 'ok');
    } catch (e) {
      ui.say((e as Error).message, 'error');
    }
  }
</script>

<div class="page">
  <PageHead title={L('Settings')} back={!ui.wide} />

  <section class="card">
    <p class="small muted" style="margin:0">{L('The look, Day / Night, language and sync are in Recomp Hub’s Settings, for every module at once.')}</p>
    <div class="row wrap"><button class="btn small" onclick={() => hub.go('settings')}><Icon name="settings" /> {L('Open Recomp Hub’s Settings')}</button></div>
  </section>

  <div class="grid-wide-2">
    <section class="card">
      <h2 class="display">{L('Voice & sound')}</h2>
      <label class="toggle"><span>{L('Spoken cues (“Next: kettlebell swings, 40 seconds… 3, 2, 1, go”)')}</span><input type="checkbox" bind:checked={settings.voice} onchange={saveSettings} /></label>
      <label class="field"><span>{L('Voice')}</span>
        <select bind:value={settings.voiceName} onchange={saveSettings}>
          <option value="">{L('System default')}</option>
          {#each vlist as v (v.name)}<option value={v.name}>{v.name} ({v.lang})</option>{/each}
        </select>
      </label>
      <label class="field"><span>{L('Speed · {0}×', settings.voiceRate.toFixed(1))}</span><input type="range" min="0.7" max="1.4" step="0.1" bind:value={settings.voiceRate} onchange={saveSettings} /></label>
      <label class="toggle"><span>{L('Beeps on the last 3 seconds')}</span><input type="checkbox" bind:checked={settings.beeps} onchange={saveSettings} /></label>
      <button class="btn" onclick={() => speak(L('Next: kettlebell swings, 40 seconds. 3, 2, 1, go.'), { force: true })}><Icon name="volume" /> {L('Test the voice')}</button>
      <span class="tiny muted">{platformName === 'Android' ? L('Uses Android text-to-speech. More voices: Android Settings › System › Languages › Text-to-speech output.') : platformName === 'Windows' ? L('Uses Windows voices. More voices: Windows Settings › Time & language › Speech.') : L('Uses the browser voices.')} {L('The voice speaks the language chosen in Settings. The screen stays on while a workout is running.')}</span>
    </section>

    <section class="card">
      <h2 class="display">{L('Reminders')}</h2>
      {#if standalone.kettle}<p class="small" style="margin:0"><b>{L('The standalone Kettle is installed on this device, so it sends the reminders here and Recomp Hub stays quiet. Uninstall Kettle when you are ready and Recomp Hub takes over by itself.')}</b></p>{/if}
      <label class="toggle"><span>{L('Remind me before planned sessions and walks')}</span><input type="checkbox" bind:checked={settings.remind} onchange={saveSettings} /></label>
      <label class="field"><span>{L('How long before')}</span>
        <select bind:value={settings.remindLead} onchange={saveSettings}>{#each [0, 10, 15, 30, 45, 60, 90] as m (m)}<option value={m}>{m ? L('{0} minutes', m) : L('At the start time')}</option>{/each}</select>
      </label>
      <button class="btn" onclick={testReminder}><Icon name="bell" /> {L('Send a test reminder')}</button>
      <span class="tiny muted">{platformName === 'Android' ? L('Android shows them even when Recomp Hub is closed. If they come late, open Android Settings › Apps › Recomp Hub › Battery and choose “No restrictions”, and allow “Alarms & reminders”.') : L('On Windows, reminders appear while Recomp Hub is open or in the tray.')}</span>
    </section>

    <section class="card">
      <h2 class="display">{L('My week')}</h2>
      <div class="grid2">
        <label class="field"><span>{L('Sessions a week')}</span><input type="number" min="1" max="7" bind:value={settings.sessionsPerWeek} onchange={saveSettings} /></label>
        <label class="field"><span>{L('Walks a week')}</span><input type="number" min="0" max="7" bind:value={settings.walksPerWeek} onchange={saveSettings} /></label>
        <label class="field"><span>{L('Walk, shortest (min)')}</span><input type="number" bind:value={settings.walkMin} onchange={saveSettings} /></label>
        <label class="field"><span>{L('Walk, longest (min)')}</span><input type="number" bind:value={settings.walkMax} onchange={saveSettings} /></label>
        <label class="field"><span>{L('Preferred session time')}</span><input type="time" bind:value={settings.sessionTime} onchange={saveSettings} /></label>
        <label class="field"><span>{L('Preferred walk time')}</span><input type="time" bind:value={settings.walkTime} onchange={saveSettings} /></label>
        <label class="field"><span>{L('Usual session length (min)')}</span><input type="number" min="15" max="60" step="5" bind:value={settings.defaultMinutes} onchange={saveSettings} /></label>
      </div>
    </section>

    <section class="card">
      <h2 class="display">{L('Shifts')}</h2>
      <p class="small" style="margin:0">{L('Workouts reads your roster straight from Shifts to suggest lighter sessions after night shifts and on switch-over days, and to plan the week around your shifts and walks.')}</p>
      <span class="small muted">{shift.message}</span>
      <div class="row wrap"><button class="btn" onclick={() => hub.go('shifts')}><Icon name="shift" /> {L('Open Shifts')}</button></div>
    </section>

    <section class="card">
      <h2 class="display">{L('Sync')}</h2>
      <p class="small" style="margin:0">{L('Equipment, your exercises, templates, programmes, history, body log and plans sync through the Kettle Gist — the same files the standalone Kettle uses, so both stay in step.')}</p>
      <div class="row wrap">
        <button class="btn primary" onclick={syncNow}><Icon name="sync" /> {L('Sync now')}</button>
        <button class="btn" onclick={() => hub.go('settings')}>{L('Settings › Sync')}</button>
      </div>
      <span class="small" style={`color:${syncState.status === 'error' ? 'var(--danger)' : 'var(--muted)'}`}>{syncState.message || L('Not synced yet')}{syncState.lastSync ? ` · ${L('last {0}', fmtDateTime(syncState.lastSync))}` : ''}</span>
    </section>

    <section class="card">
      <h2 class="display">{L('Data')}</h2>
      <button class="btn" onclick={exportCsv}><Icon name="download" /> {L('Export all sessions (CSV)')}</button>
      <button class="btn" onclick={() => ui.go('equipment')}><Icon name="equipment" /> {L('Edit equipment')}</button>
      <span class="tiny muted">{L('Workouts — Kettle inside Recomp Hub · {0}', platformName)}</span>
    </section>
  </div>
</div>
