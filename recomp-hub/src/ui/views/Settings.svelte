<script lang="ts">
  import { APP_NAME, GIST_KINDS, type GistKind } from '../../lib/gistcheck';
  import { fmtDateTime, t } from '../../lib/i18n.svelte';
  import { isTauri, platformName } from '../../lib/platform';
  import { standalone } from '../../lib/standalone.svelte';
  import { recompSync, shiftsSync, syncAll, workoutsSync } from '../../lib/syncrun';
  import { autostartEnabled, setAutostart } from '../../modules/shiftclock/lib/alarms.svelte';
  import { patchSettings, saveSettings, settings, type Lang, type Mode } from '../../lib/settings.svelte';
  import { checkAll, checkGist, checkToken, connect, connectState, findMine, findState, gistState, tokenState } from '../../lib/synccheck.svelte';
  import { GROUPS, THEMES } from '../../lib/themes';
  import { ui } from '../../lib/ui.svelte';
  import Icon from '../Icon.svelte';
  import PageHead from '../PageHead.svelte';
  import SyncPill from '../SyncPill.svelte';
  import MealsSettings from '../../modules/meals/ui/MealsSettings.svelte';
  import { TEST_KINDS, type TestKind } from '../../lib/notices';
  import { fireTest } from '../../lib/testnotify';
  import { L } from '../../lib/tr.svelte';
  import { saveFile } from '../../lib/platform';
  import { GUIDE_FILE, loadGuide } from '../../lib/guide';
  import Guide from '../Guide.svelte';

  let showToken = $state(false);
  const version = __APP_VERSION__;
  const modes: Mode[] = ['auto', 'day', 'night'];
  const langs: [Lang, string][] = [
    ['en', 'English'],
    ['pt', 'Português'],
  ];
  const anyBusy = $derived(connectState.busy || tokenState.busy || findState.busy || GIST_KINDS.some((k) => gistState[k].busy));
  const msgText = (m: { key: string; vars?: Record<string, string | number> }) => t(m.key, m.vars);
  const gistLabel = (k: GistKind) => t(`gist.${k}`);
  let syncing = $state(false);
  async function syncEverything() {
    syncing = true;
    try {
      await syncAll();
    } finally {
      syncing = false;
    }
  }
  const pillOf = (st: { status: string }) => (st.status === 'ok' ? 'ok' : st.status === 'error' ? 'err' : st.status === 'syncing' || st.status === 'idle' ? '' : 'warn');
  let guideOpen = $state(false);
  async function saveGuide() {
    try {
      ui.say(L('Saved: {0}', await saveFile(GUIDE_FILE, await loadGuide(settings.lang, 'auto'), 'text/html')), 'ok');
    } catch (e) {
      if ((e as Error).message !== 'Save cancelled') ui.say((e as Error).message, 'error');
    }
  }
  let testing = $state<TestKind | null>(null);
  const testLabel = (k: TestKind) => (k === 'alarm' ? L('Wake-up alarm') : k === 'reminder' ? L('Shifts reminder') : k === 'workout' ? L('Workout reminder') : L('Tea is ready'));
  async function runTest(k: TestKind) {
    testing = k;
    const ok = await fireTest(k);
    testing = null;
    ui.say(ok ? L('{0}: a sample in 10 seconds', testLabel(k)) : L('Notifications are not allowed for Recomp Hub. Allow them in the system settings and try again.'), ok ? 'info' : 'error');
  }
  let autostart = $state(false);
  $effect(() => {
    if (isTauri) autostartEnabled().then((v) => (autostart = v)).catch(() => {});
  });
  async function toggleAutostart(on: boolean) {
    try {
      await setAutostart(on);
      autostart = on;
    } catch (e) {
      ui.say((e as Error).message, 'error');
    }
  }
</script>

<div class="page">
  <PageHead title={t('settings.title')} back={!ui.wide} />

  <!-- ------------------------------------------------------------ look -->
  <section class="card">
    <h2 class="display">{t('settings.look')}</h2>
    <div class="seg" role="group" aria-label={t('settings.look')}>
      {#each modes as m (m)}<button aria-pressed={settings.mode === m} onclick={() => patchSettings({ mode: m })}>{t('mode.' + m)}</button>{/each}
    </div>
    <span class="tiny muted">{t('settings.modeHint')}</span>

    {#each GROUPS as g (g)}
      <div class="col" style="gap:6px;margin-top:8px">
        <span class="label">{t('settings.group.' + g)}</span>
        {#if g === 'hub'}<span class="tiny muted">{t('settings.group.hubNote')}</span>{/if}
        <div class="theme-group">
          {#each THEMES.filter((x) => x.group === g) as th (th.id)}
            <button class="card flat theme-tile" aria-pressed={settings.theme === th.id} onclick={() => patchSettings({ theme: th.id })}>
              <div class="swatch">
                <div style={`background:${th.day.bg}`}>{#each [th.day.mod.shifts, th.day.mod.workouts, th.day.mod.recomp, th.day.mod.meals] as c, i (i)}<i style={`background:${c}`}></i>{/each}</div>
                <div style={`background:${th.night.bg}`}>{#each [th.night.mod.shifts, th.night.mod.workouts, th.night.mod.recomp, th.night.mod.meals] as c, i (i)}<i style={`background:${c}`}></i>{/each}</div>
              </div>
              <b style={`font-family:${th.fontDisplay};font-weight:${th.displayWeight};font-style:${th.displayStyle};font-size:20px;line-height:1.1`}>{th.name}</b>
              <span class="tiny muted">{th.tagline}</span>
            </button>
          {/each}
        </div>
      </div>
    {/each}
  </section>

  <!-- ------------------------------------------------------------ language -->
  <section class="card">
    <h2 class="display">{t('settings.lang')}</h2>
    <div class="seg" role="group" aria-label={t('settings.lang')}>
      {#each langs as [l, name] (l)}<button aria-pressed={settings.lang === l} onclick={() => patchSettings({ lang: l })} lang={l}>{name}</button>{/each}
    </div>
    <span class="tiny muted">{t('settings.langHint')}</span>
  </section>

  <!-- ------------------------------------------------------------ sync -->
  <section class="card">
    <h2 class="display">{t('settings.sync')}</h2>
    <p class="small muted" style="margin:0">{t('settings.syncIntro')}</p>

    <label class="field"><span>{t('settings.token')}</span>
      <div class="row">
        <input class="mono grow" type={showToken ? 'text' : 'password'} autocomplete="off" spellcheck="false" placeholder="github_pat_… / ghp_…" bind:value={settings.githubToken} onchange={() => { settings.githubToken = settings.githubToken.trim(); saveSettings(); }} />
        <button class="btn" type="button" onclick={() => (showToken = !showToken)}>{showToken ? t('common.hide') : t('common.show')}</button>
      </div>
    </label>
    <span class="tiny muted">{t('settings.tokenHint')}</span>
    <button class="btn primary" onclick={connect} disabled={anyBusy}><Icon name="sync" size={18} /> {connectState.busy ? t('status.checking') : t('settings.connect')}</button>
    <span class="tiny muted">{t('settings.connectHint')}</span>
    {#each connectState.msgs as m, i (i)}<span class="small" style={`color:${m.key.startsWith('err.') || m.key.startsWith('warn.') ? 'var(--danger)' : m.key === 'connect.done' ? 'var(--ok)' : 'inherit'}`}>{msgText(m)}</span>{/each}

    <div class="col" style="gap:6px">
      {#each GIST_KINDS as k (k)}
        <div class="row between"><span>{APP_NAME[k]}</span>{#if settings.gists[k].trim() || gistState[k].result || gistState[k].error}<SyncPill state={gistState[k]} />{:else}<span class="pill">{t('status.notSet')}</span>{/if}</div>
      {/each}
    </div>
    <span class="tiny muted">{t('settings.tokenHow')}</span>

    <div class="card flat alt" style="gap:8px">
      <b style="font-size:17px">{t('sync.title')}</b>
      {#each [[t('sync.shifts'), shiftsSync], [t('sync.workouts'), workoutsSync], [t('sync.recomp'), recompSync]] as [label, st] (label)}
        {@const s2 = st as typeof shiftsSync}
        <div class="col" style="gap:2px">
          <div class="row between wrap"><span>{label}</span><span class={`pill ${pillOf(s2)}`}>{s2.message || t('sync.never')}</span></div>
          <span class="tiny muted">{s2.lastSync ? t('sync.last', { when: fmtDateTime(s2.lastSync) }) : t('sync.never')}</span>
        </div>
      {/each}
      <span class="tiny muted">{t('sync.recompNote')}</span>
      <div class="row wrap">
        <button class="btn primary" onclick={syncEverything} disabled={syncing || !settings.githubToken.trim()}><Icon name="sync" size={18} /> {syncing ? t('status.checking') : t('sync.now')}</button>
      </div>
      <label class="toggle"><span>{t('sync.auto')}</span><input type="checkbox" bind:checked={settings.syncAuto} onchange={saveSettings} /></label>
      <span class="tiny muted">{t('sync.standalone')}</span>
    </div>

    <details>
    <summary class="small" style="cursor:pointer;font-weight:700;padding:6px 0">{t('settings.advanced')}</summary>
    <div class="col" style="gap:10px;margin-top:8px">
    <div class="row wrap">
      <button class="btn" onclick={checkToken} disabled={tokenState.busy}><Icon name="key" size={18} /> {t('settings.checkToken')}</button>
      <button class="btn" onclick={findMine} disabled={findState.busy}><Icon name="search" size={18} /> {t('settings.find')}</button>
      <button class="btn" onclick={checkAll} disabled={anyBusy}><Icon name="sync" size={18} /> {t('settings.checkAll')}</button>
    </div>
    {#if tokenState.busy}<span class="small muted">{t('status.checking')}</span>{/if}
    {#each tokenState.msgs as m, i (i)}<span class="small" style={`color:${m.key.startsWith('ok.') ? 'var(--ok)' : m.key.startsWith('warn.') ? 'var(--warn)' : 'var(--danger)'}`}>{msgText(m)}</span>{/each}
    <span class="tiny muted">{t('settings.findHint')}</span>
    {#if findState.busy}<span class="small muted">{t('status.checking')}</span>{/if}
    {#each findState.msgs as m, i (i)}<span class="small">{msgText(m)}</span>{/each}

    <div class="col" style="gap:12px;margin-top:6px">
      {#each GIST_KINDS as k (k)}
        {@const st = gistState[k]}
        <div class="card flat alt" style="gap:8px">
          <div class="row between wrap">
            <b style="font-size:17px">{gistLabel(k)}</b>
            {#if settings.gists[k].trim() || st.result || st.error}<SyncPill state={st} />{:else}<span class="pill">{t('status.notSet')}</span>{/if}
          </div>
          <label class="field"><span>{t('gist.id')}</span>
            <div class="row">
              <input class="mono grow" type="text" autocomplete="off" spellcheck="false" placeholder={`${APP_NAME[k]} · 0123abcd…`} bind:value={settings.gists[k]} onchange={saveSettings} />
              <button class="btn" onclick={() => checkGist(k)} disabled={st.busy || !settings.gists[k].trim()}>{t('gist.check')}</button>
            </div>
          </label>
          <span class="tiny muted">{t('gist.idHint')}</span>
          {#if st.error}<span class="small" style="color:var(--danger)">{msgText(st.error)}</span>{/if}
          {#if st.result}
            <span class="label">{t('gist.files')}</span>
            <ul class="files">
              {#each st.result.files as f (f.name)}
                <li>
                  <span class={`mark ${f.present ? (f.remark === 'file.badJson' ? 'miss' : 'ok') : f.need === 'required' ? 'miss' : 'none'}`} aria-hidden="true">{f.present ? (f.remark === 'file.badJson' ? '!' : '✓') : f.need === 'required' ? '✕' : '–'}</span>
                  <span class="grow"><code>{f.name}</code> <span class="muted">— {t('file.' + f.name)}{#if f.remark}; <span style={f.remark === 'file.missing' || f.remark === 'file.badJson' ? 'color:var(--danger)' : ''}>{t(f.remark)}</span>{:else}; {t('file.found')}{/if}</span></span>
                </li>
              {/each}
            </ul>
            {#each st.result.notes as n, i (i)}<span class="small">{msgText(n)}</span>{/each}
            {#if st.result.other.length}<span class="tiny muted">{t('gist.otherFiles', { list: st.result.other.join(', ') })}</span>{/if}
            <span class="tiny muted">{t('gist.checkedAt', { when: fmtDateTime(st.result.at) })}</span>
          {/if}
        </div>
      {/each}
    </div>
    </div>
    </details>
  </section>

  <!-- ------------------------------------------------------------ who rings -->
  <!-- ------------------------------------------------------------ meals (Discover's key) -->
  <MealsSettings />

  <section class="card">
    <h2 class="display">{t('alarms.title')}</h2>
    <p class="small muted" style="margin:0">{t('alarms.intro')}</p>
    <div class="row between wrap"><span>{t('alarms.shifts')}</span><span class={`pill ${standalone.shiftclock ? 'warn' : 'ok'}`}>{standalone.shiftclock ? t('alarms.byStandalone', { app: 'ShiftClock' }) : t('alarms.byHub')}</span></div>
    <div class="row between wrap"><span>{t('alarms.workouts')}</span><span class={`pill ${standalone.kettle ? 'warn' : 'ok'}`}>{standalone.kettle ? t('alarms.byStandalone', { app: 'Kettle' }) : t('alarms.byHub')}</span></div>
    <div class="row between wrap"><span>{L('Tea timer')}</span><span class="pill ok">{t('alarms.byHub')}</span></div>
    <span class="tiny muted">{L('Tea timers ring in the app you started them in, so Steep and Recomp Hub never ring for the same brew.')}</span>
    <span class="tiny muted">{t('alarms.settings')}</span>

    <div class="card flat alt" style="gap:8px">
      <b style="font-size:17px">{L('Test')}</b>
      <span class="small">{L('Each button sends a sample in 10 seconds. Close the app or lock the screen to check it still rings.')}</span>
      <div class="tests">
        {#each TEST_KINDS as k (k)}
          <button class="btn small" type="button" disabled={testing === k} onclick={() => runTest(k)}><Icon name={k === 'tea' ? 'tea' : k === 'workout' ? 'workouts' : k === 'alarm' ? 'sun' : 'bell'} size={18} />{testLabel(k)}</button>
        {/each}
      </div>
      {#if standalone.shiftclock || standalone.kettle}<span class="tiny muted">{L('The tests come from Recomp Hub itself; your real alarms and reminders still come from the standalone app while it is installed.')}</span>{/if}
    </div>
    {#if isTauri}
      <label class="toggle"><span>{t('alarms.autostart')}</span><input type="checkbox" checked={autostart} onchange={(e) => toggleAutostart((e.currentTarget as HTMLInputElement).checked)} /></label>
      <span class="tiny muted">{t('alarms.tray')}</span>
    {/if}
  </section>

  <!-- ------------------------------------------------------------ about -->
  <section class="card">
    <h2 class="display">{t('settings.about')}</h2>
    <div class="row" style="gap:12px">
      <img src="./icon.png" width="48" height="48" alt="" style="border-radius:12px" />
      <div class="col" style="gap:2px">
        <b>{t('app.name')}</b>
        <span class="small muted">{t('settings.version', { v: version, platform: platformName })}</span>
      </div>
    </div>
    <span class="small">{t('settings.phase')}</span>
    <div class="row wrap">
      <button class="btn primary small" type="button" onclick={() => (guideOpen = true)}><Icon name="book" size={18} /> {L('User guide')}</button>
      <button class="btn small" type="button" onclick={saveGuide}><Icon name="download" size={18} /> {L('Save the guide as a file')}</button>
      <button class="btn small ghost" type="button" onclick={() => patchSettings({ setupDone: false })}>{L('Show the first-run steps again')}</button>
    </div>
    <span class="tiny muted">{L('The guide is in English and Portuguese, with point-and-click steps for setup, a day shift, a night shift, the Week, Discover, your recipes and the standalone apps.')}</span>
    <label class="field"><span>{t('settings.device')}</span><input type="text" bind:value={settings.deviceName} onchange={saveSettings} /></label>
    <span class="tiny muted">{t('settings.deviceHint')}</span>
  </section>
</div>

{#if guideOpen}<Guide onclose={() => (guideOpen = false)} />{/if}

<style>
  .tests {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
    gap: 8px;
  }
</style>
