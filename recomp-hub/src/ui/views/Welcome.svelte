<script lang="ts">
  // First run (Phase 7): Language → Connect (one GitHub token, one tap) → the optional free
  // Spoonacular key for Discover → Today. Every step can be skipped and done later in Settings;
  // installs from before Phase 7 never see it (settings.setupDone).
  import { t } from '../../lib/i18n.svelte';
  import { openExternal } from '../../lib/platform';
  import { patchSettings, saveSettings, settings, type Lang } from '../../lib/settings.svelte';
  import { connect, connectState } from '../../lib/synccheck.svelte';
  import { L } from '../../lib/tr.svelte';
  import { ui } from '../../lib/ui.svelte';
  import { discover } from '../../modules/meals/lib/discover.svelte';
  import { SPOON_CONSOLE } from '../../modules/meals/lib/spoon';
  import Icon from '../Icon.svelte';
  import ModeToggle from '../ModeToggle.svelte';

  let step = $state(0);
  let showToken = $state(false);
  let key = $state(discover.key);
  const langs: [Lang, string][] = [
    ['en', 'English'],
    ['pt', 'Português'],
  ];
  const steps = $derived([L('Language'), L('Connect'), L('Discover key'), t('nav.today')]);

  function finish() {
    patchSettings({ setupDone: true });
    ui.go('today');
  }
  function saveKey() {
    if (key.trim()) discover.setKey(key);
    step = 3;
  }
  const msgText = (m: { key: string; vars?: Record<string, string | number> }) => t(m.key, m.vars);
</script>

<div class="page welcome">
  <header class="col" style="gap:8px">
    <div class="topbar">
      <img src="./icon.png" width="44" height="44" alt="" style="border-radius:12px" />
      <div class="grow col" style="gap:2px">
        <span class="label">{L('Welcome to')}</span>
        <h1 class="display">{t('app.name')}</h1>
      </div>
      <ModeToggle />
    </div>
    <ol class="dots" aria-label={L('Setup steps')}>
      {#each steps as s, i (i)}<li class:on={i === step} class:done={i < step}><span>{i + 1}</span>{s}</li>{/each}
    </ol>
  </header>

  {#if step === 0}
    <section class="card">
      <h2 class="display">{L('Pick your language')}</h2>
      <div class="langs">
        {#each langs as [l, name] (l)}<button class="card flat lang" aria-pressed={settings.lang === l} lang={l} onclick={() => patchSettings({ lang: l })}><b>{name}</b><span class="small muted">{l === 'en' ? 'Every screen, recipe and tea in English' : 'Todos os ecrãs, receitas e chás em português'}</span></button>{/each}
      </div>
      <span class="tiny muted">{L('You can change it any time in Settings › Language.')}</span>
      <div class="row end"><button class="btn primary" onclick={() => (step = 1)}>{L('Next')} <Icon name="next" size={18} /></button></div>
    </section>
  {:else if step === 1}
    <section class="card">
      <h2 class="display">{L('Connect your apps')}</h2>
      <p class="small" style="margin:0">{L('Paste your GitHub token and tap Connect. Recomp Hub finds the ShiftClock, Kettle and LucidField Gists your apps already use (and makes any that are missing), then brings your roster, workouts and Recomp log in.')}</p>
      <label class="field"><span>{t('settings.token')}</span>
        <div class="row">
          <input class="mono grow" type={showToken ? 'text' : 'password'} autocomplete="off" spellcheck="false" placeholder="github_pat_… / ghp_…" bind:value={settings.githubToken} onchange={() => { settings.githubToken = settings.githubToken.trim(); saveSettings(); }} />
          <button class="btn" type="button" onclick={() => (showToken = !showToken)}>{showToken ? t('common.hide') : t('common.show')}</button>
        </div>
      </label>
      <span class="tiny muted">{t('settings.tokenHow')}</span>
      <button class="btn primary" onclick={connect} disabled={connectState.busy || !settings.githubToken.trim()}><Icon name="sync" size={18} /> {connectState.busy ? t('status.checking') : t('settings.connect')}</button>
      {#each connectState.msgs as m, i (i)}<span class="small" style={`color:${m.key.startsWith('err.') || m.key.startsWith('warn.') ? 'var(--danger)' : m.key === 'connect.done' ? 'var(--ok)' : 'inherit'}`}>{msgText(m)}</span>{/each}
      <div class="row between wrap">
        <button class="btn ghost" onclick={() => (step = 0)}><Icon name="back" size={18} /> {t('common.back')}</button>
        <button class="btn" class:primary={connectState.ok === true} onclick={() => (step = 2)}>{connectState.ok ? L('Next') : L('Skip for now')} <Icon name="next" size={18} /></button>
      </div>
    </section>
  {:else if step === 2}
    <section class="card meals" style="--mod:var(--m-meals)">
      <h2 class="display">{L('Discover key (optional)')}</h2>
      <p class="small" style="margin:0">{L('Meals › Discover finds new recipes on Spoonacular and checks them against your food rules. It needs a free key: sign up at spoonacular.com, pick the Free plan and copy the key from your Profile.')}
        <button class="linkbtn" type="button" onclick={() => openExternal(SPOON_CONSOLE)}>spoonacular.com</button></p>
      <input type="password" autocomplete="off" spellcheck="false" placeholder={L('Spoonacular key')} bind:value={key} />
      <span class="tiny muted">{L('Everything else works without it. The key stays on this device.')}</span>
      <div class="row between wrap">
        <button class="btn ghost" onclick={() => (step = 1)}><Icon name="back" size={18} /> {t('common.back')}</button>
        <button class="btn primary" onclick={saveKey}>{key.trim() ? L('Save key') : L('Skip for now')} <Icon name="next" size={18} /></button>
      </div>
    </section>
  {:else}
    <section class="card">
      <h2 class="display">{L('All set')}</h2>
      <ul class="small ready">
        <li>{L('Today shows what to do now: sleep, caffeine, your shift, the next meal and workout.')}</li>
        <li>{L('Add or import your roster in Shifts so everything follows it.')}</li>
        <li>{L('Meals › Week plans seven days of meals for your targets; tick ✓ Ate it as you go.')}</li>
        <li>{L('The user guide is in Settings › About.')}</li>
      </ul>
      <div class="row end"><button class="btn primary" onclick={finish}>{L('Open Today')} <Icon name="next" size={18} /></button></div>
    </section>
  {/if}
</div>

<style>
  .welcome {
    max-width: 640px;
  }
  .dots {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 6px 14px;
    font-size: 13px;
  }
  .dots li {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--sky-muted, var(--muted));
  }
  .dots li span {
    width: 22px;
    height: 22px;
    border-radius: 50%;
    display: inline-grid;
    place-items: center;
    border: 1.5px solid currentColor;
    font-weight: 700;
    font-size: 12px;
  }
  .dots li.on {
    color: var(--sky-ink, var(--text));
    font-weight: 700;
  }
  .dots li.done span,
  .dots li.on span {
    background: var(--accent);
    color: var(--on-accent);
    border-color: var(--accent);
  }
  .langs {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
    gap: 10px;
  }
  .lang {
    text-align: left;
    display: flex;
    flex-direction: column;
    gap: 4px;
    cursor: pointer;
    min-height: 72px;
  }
  .lang[aria-pressed='true'] {
    border-color: var(--accent);
    box-shadow: 0 0 0 2px var(--accent);
  }
  .lang b {
    font-size: 19px;
  }
  .end {
    justify-content: flex-end;
  }
  .ready {
    margin: 0;
    padding-left: 18px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
</style>
