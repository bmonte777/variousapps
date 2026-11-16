<script lang="ts">
  import { onMount } from 'svelte';
  import { data } from '../../lib/data.svelte';
  import { fmtDateTime } from '../../lib/dates';
  import { checkAccess } from '../../lib/github';
  import { connect } from '../../lib/connect';
  import { ensurePermission, notifyNow } from '../../lib/notify';
  import { platformName, saveFile } from '../../lib/platform';
  import { patchSettings, saveSettings, settings } from '../../lib/settings.svelte';
  import { refreshRoster, shift } from '../../lib/shiftclock.svelte';
  import { speak, voices, type VoiceInfo } from '../../lib/speech';
  import { sessionsCsv } from '../../lib/stats';
  import { syncNow, syncState } from '../../lib/sync.svelte';
  import { THEMES } from '../../lib/themes';
  import { ui } from '../../lib/ui.svelte';
  import Icon from '../Icon.svelte';
  import PageHead from '../PageHead.svelte';

  let vlist = $state<VoiceInfo[]>([]);
  let access = $state('');
  onMount(async () => (vlist = await voices()));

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
        await syncNow();
        void refreshRoster();
      }
    } finally {
      connecting = false;
    }
  }
  async function testReminder() {
    if (!(await ensurePermission())) return ui.say('Notifications are blocked — allow them for Kettle in the system settings', 'error');
    const ok = await notifyNow('Kettle reminder', 'This is how a session reminder looks.');
    ui.say(ok ? 'Reminder sent' : 'Could not show a notification', ok ? 'ok' : 'error');
  }
  async function exportCsv() {
    try {
      ui.say(`Saved to ${await saveFile('kettle-sessions.csv', sessionsCsv(data.sessions, data.equipment, data.libById), 'text/csv')}`, 'ok');
    } catch (e) {
      ui.say((e as Error).message, 'error');
    }
  }
</script>

<div class="page">
  <PageHead title="Settings" back={!ui.wide} />

  <section class="card">
    <h2 class="display">Look</h2>
    <div class="seg" role="group" aria-label="Day or night">
      {#each [['auto', 'Auto'], ['day', 'Day'], ['night', 'Night']] as [m, l] (m)}<button aria-pressed={settings.mode === m} onclick={() => patchSettings({ mode: m as typeof settings.mode })}>{l}</button>{/each}
    </div>
    <span class="tiny muted">Auto follows the system's light or dark setting.</span>
    <div class="grid-wide-2" style="gap:10px">
      {#each THEMES as t (t.id)}
        <button class="card flat" style={`text-align:left;cursor:pointer;color:inherit;${settings.theme === t.id ? 'outline:3px solid var(--accent-text);outline-offset:2px' : ''}`} onclick={() => patchSettings({ theme: t.id })} aria-pressed={settings.theme === t.id}>
          <div class="row" style="gap:0;border-radius:var(--radius);overflow:hidden;height:64px">
            <div style={`flex:1;height:100%;background:${t.day.pBg};color:${t.day.pText};display:flex;align-items:center;justify-content:center;font-family:${t.fontNum};font-weight:${t.numWeight};font-stretch:${t.numStretch};font-size:40px`}>0:32</div>
            <div style={`flex:1;height:100%;background:${t.night.pBg};color:${t.night.pText};display:flex;align-items:center;justify-content:center;font-family:${t.fontNum};font-weight:${t.numWeight};font-stretch:${t.numStretch};font-size:40px`}>0:32</div>
          </div>
          <div class="row" style="gap:6px">
            {#each [t.day.accent, t.day.accent2, t.night.accent, t.night.accent2] as c, i (i)}<span class="dot" style={`background:${c};width:16px;height:16px;border:1px solid var(--line-strong)`}></span>{/each}
            <b style={`font-family:${t.fontDisplay};font-size:22px;margin-left:6px`}>{t.name}</b>
          </div>
          <span class="small muted">{t.tagline}</span>
        </button>
      {/each}
    </div>
  </section>

  <div class="grid-wide-2">
    <section class="card">
      <h2 class="display">Voice & sound</h2>
      <label class="toggle"><span>Spoken cues (“Next: kettlebell swings, 40 seconds… 3, 2, 1, go”)</span><input type="checkbox" bind:checked={settings.voice} onchange={saveSettings} /></label>
      <label class="field"><span>Voice</span>
        <select bind:value={settings.voiceName} onchange={saveSettings}>
          <option value="">System default (English)</option>
          {#each vlist as v (v.name)}<option value={v.name}>{v.name} ({v.lang})</option>{/each}
        </select>
      </label>
      <label class="field"><span>Speed · {settings.voiceRate.toFixed(1)}×</span><input type="range" min="0.7" max="1.4" step="0.1" bind:value={settings.voiceRate} onchange={saveSettings} /></label>
      <label class="toggle"><span>Beeps on the last 3 seconds</span><input type="checkbox" bind:checked={settings.beeps} onchange={saveSettings} /></label>
      <button class="btn" onclick={() => speak('Next: kettlebell swings, 40 seconds. 3, 2, 1, go.', { force: true })}><Icon name="volume" /> Test the voice</button>
      <span class="tiny muted">{platformName === 'Android' ? 'Uses Android text-to-speech. More voices: Android Settings › System › Languages › Text-to-speech output.' : platformName === 'Windows' ? 'Uses Windows voices. More voices: Windows Settings › Time & language › Speech.' : 'Uses the browser voices.'} The screen stays on while a workout is running.</span>
    </section>

    <section class="card">
      <h2 class="display">Reminders</h2>
      <label class="toggle"><span>Remind me before planned sessions and walks</span><input type="checkbox" bind:checked={settings.remind} onchange={saveSettings} /></label>
      <label class="field"><span>How long before</span>
        <select bind:value={settings.remindLead} onchange={saveSettings}>{#each [0, 10, 15, 30, 45, 60, 90] as m (m)}<option value={m}>{m ? m + ' minutes' : 'At the start time'}</option>{/each}</select>
      </label>
      <button class="btn" onclick={testReminder}><Icon name="bell" /> Send a test reminder</button>
      <span class="tiny muted">{platformName === 'Android' ? 'Android shows them even when Kettle is closed. If they come late, open Android Settings › Apps › Kettle › Battery and choose “No restrictions”, and allow “Alarms & reminders”.' : 'On Windows, reminders appear while Kettle is open (minimised is fine).'}</span>
    </section>

    <section class="card">
      <h2 class="display">My week</h2>
      <div class="grid2">
        <label class="field"><span>Sessions a week</span><input type="number" min="1" max="7" bind:value={settings.sessionsPerWeek} onchange={saveSettings} /></label>
        <label class="field"><span>Walks a week</span><input type="number" min="0" max="7" bind:value={settings.walksPerWeek} onchange={saveSettings} /></label>
        <label class="field"><span>Walk, shortest (min)</span><input type="number" bind:value={settings.walkMin} onchange={saveSettings} /></label>
        <label class="field"><span>Walk, longest (min)</span><input type="number" bind:value={settings.walkMax} onchange={saveSettings} /></label>
        <label class="field"><span>Preferred session time</span><input type="time" bind:value={settings.sessionTime} onchange={saveSettings} /></label>
        <label class="field"><span>Preferred walk time</span><input type="time" bind:value={settings.walkTime} onchange={saveSettings} /></label>
        <label class="field"><span>Usual session length (min)</span><input type="number" min="15" max="60" step="5" bind:value={settings.defaultMinutes} onchange={saveSettings} /></label>
      </div>
    </section>

    <section class="card">
      <h2 class="display">ShiftClock</h2>
      <p class="small" style="margin:0">Kettle reads <b>shiftclock-roster.json</b> from ShiftClock's secret Gist to suggest lighter sessions after night shifts and on switch-over days, and to plan the week around your shifts and walks.</p>
      <label class="field"><span>ShiftClock Gist ID</span><input type="text" bind:value={settings.shiftclockGistId} onchange={saveSettings} placeholder="the long code at the end of the Gist link" autocomplete="off" /></label>
      <div class="row wrap">
        <button class="btn" onclick={refreshRoster}><Icon name="sync" /> Read the roster now</button>
        <span class="small" style={`color:${shift.status === 'error' ? 'var(--danger)' : 'var(--muted)'}`}>{shift.status === 'loading' ? 'Reading…' : shift.message}{shift.fetchedAt ? ` · ${fmtDateTime(shift.fetchedAt)}` : ''}</span>
      </div>
      <span class="tiny muted">Find it in ShiftClock › Settings › Sync, or open gist.github.com and copy the code from the address of the ShiftClock gist.</span>
    </section>

    <section class="card">
      <h2 class="display">Sync</h2>
      <p class="small" style="margin:0">Equipment, your exercises, templates, programmes, history, body log and plans sync between your phone, tablet and PC through one secret Gist — the same one Recomp Hub uses, so both apps stay in step.</p>
      <label class="field"><span>GitHub token</span><input type="password" bind:value={settings.githubToken} onchange={saveSettings} placeholder="ghp_…" autocomplete="off" /></label>
      <button class="btn primary" onclick={doConnect} disabled={connecting}><Icon name="sync" /> {connecting ? 'Connecting…' : 'Connect'}</button>
      <span class="tiny muted">Paste the token and tap Connect: Kettle finds its Gist (the one Recomp Hub created) or creates it, then syncs. Do the same on each device with the same token.</span>
      {#each connectLines as l, i (i)}<span class="small" style={connectOk === false && i === connectLines.length - 1 ? 'color:var(--danger)' : ''}>{l}</span>{/each}
      <label class="field"><span>This device's name</span><input type="text" bind:value={settings.deviceName} onchange={saveSettings} placeholder="Pad 7, POCO, PC" /></label>
      <label class="toggle"><span>Sync automatically</span><input type="checkbox" bind:checked={settings.syncAuto} onchange={saveSettings} /></label>
      <div class="row wrap">
        <button class="btn" onclick={syncNow}><Icon name="sync" /> Sync now</button>
      </div>
      <span class="small" style={`color:${syncState.status === 'error' ? 'var(--danger)' : 'var(--muted)'}`}>{syncState.message || 'Not synced yet'}{syncState.lastSync ? ` · last ${fmtDateTime(syncState.lastSync)}` : ''}</span>
      <details>
        <summary class="small" style="cursor:pointer;min-height:44px;display:flex;align-items:center">No token yet?</summary>
        <ol class="small" style="padding-left:20px;display:flex;flex-direction:column;gap:6px">
          <li>GitHub › your picture › Settings › Developer settings › Personal access tokens › Tokens (classic) › Generate new token, tick <b>gist</b>, generate and copy it.</li>
          <li>Paste it above and tap <b>Connect</b>. One token is enough for Kettle, ShiftClock, Recomp Hub and every device.</li>
        </ol>
      </details>
      <details>
        <summary class="small" style="cursor:pointer;min-height:44px;display:flex;align-items:center">Advanced: Gist ID</summary>
        <label class="field"><span>Kettle Gist ID (filled in by Connect)</span><input type="text" bind:value={settings.gistId} onchange={saveSettings} placeholder="long code from the Gist link" autocomplete="off" /></label>
        <button class="btn" onclick={async () => (access = await checkAccess())}>Check access</button>
        {#if access}<span class="small">{access}</span>{/if}
      </details>
    </section>

    <section class="card">
      <h2 class="display">Data</h2>
      <button class="btn" onclick={exportCsv}><Icon name="download" /> Export all sessions (CSV)</button>
      <button class="btn" onclick={() => ui.go('equipment')}><Icon name="equipment" /> Edit equipment</button>
      <span class="tiny muted">Kettle {__APP_VERSION__} · {platformName}</span>
    </section>
  </div>
</div>
