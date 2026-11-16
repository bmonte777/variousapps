<script lang="ts">
  // One meal of the planned week: its time from Shifts, the slot, why it is what it is (takes to
  // work, batch, after your session…), the soup before lunch, the dish with its portion, kcal and
  // protein, the plan's extras and side, a tea for that moment, and the buttons: ate it, lock,
  // reroll, swap. A mystery meal stays hidden until its day or until you uncover it.
  import { settings } from '../../../lib/settings.svelte';
  import { L } from '../../../lib/tr.svelte';
  import { ui as hub } from '../../../lib/ui.svelte';
  import Icon from '../../../ui/Icon.svelte';
  import { fmtTime } from '../../shiftclock/lib/time';
  import { teaById, teaName } from '../../tea/lib/teas';
  import { ui as tt } from '../../tea/lib/ui.svelte';
  import { BLOCKS } from '../lib/blocks';
  import { dishName, dishRecipe, portionText } from '../lib/dish';
  import { themeById, type DayOut, type Flag, type SlotOut } from '../lib/generator';
  import type { Pairing } from '../lib/pairing';
  import { ui } from '../lib/ui.svelte';
  import { week } from '../lib/week.svelte';
  import Thumb from './Thumb.svelte';

  let { slot: s, day, ws, at, tea, compact = false, next = false }: { slot: SlotOut; day: DayOut; ws: string; at: number | null; tea?: Pairing; compact?: boolean; next?: boolean } = $props();
  const lang = $derived(settings.lang);
  const r = $derived(dishRecipe(s.main));
  const hidden = $derived(s.flags.includes('mystery') && !week.isRevealed(ws, s.key, day.date));
  const eaten = $derived(week.eaten(day.date, s.slot));
  const locked = $derived(week.locked(ws, s.key));
  const teaObj = $derived(tea ? teaById(tea.id) : undefined);
  const theme = $derived(themeById(week.plan(ws)?.theme));
  const n0 = (x: number) => Math.round(x).toLocaleString(lang === 'pt' ? 'pt-PT' : 'en-GB');
  const SHOWN: Flag[] = ['mainMeal', 'onShift', 'nightBox', 'early', 'light', 'smallPlate', 'postWorkout', 'batchCook', 'leftover', 'theme', 'fresh', 'fav'];

  function flagText(f: Flag): string {
    switch (f) {
      case 'onShift':
        return L('Takes to work');
      case 'nightBox':
        return L('Night-shift box');
      case 'early':
        return L('Quick or made ahead: before your shift');
      case 'batchCook':
        return s.batch ? L('Cook the batch: {0} portions', s.batch.of) : L('Cook the batch');
      case 'leftover':
        return s.batch ? L('Batch portion {0} of {1}', s.batch.n, s.batch.of) : L('From the batch');
      case 'postWorkout':
        return L('More carbs after your session');
      case 'mainMeal':
        return L('Main meal of the day');
      case 'light':
        return L('Light: the only food on shift');
      case 'smallPlate':
        return L('Small plate before sleep: no starch');
      case 'fav':
        return L('Favourite');
      case 'fresh':
        return L('New dish');
      case 'theme':
        return theme ? `${theme.emoji} ${theme.name[lang]}` : '';
      default:
        return '';
    }
  }
  function open() {
    if (hidden || !s.main) return;
    if (r) {
      if (hub.route.view !== 'meals') hub.go('meals');
      ui.servings = { ...ui.servings, [r.id]: s.main.servings };
      ui.open(r.id);
    }
  }
  function eat() {
    const unlocked = week.eat(day.date, s.slot, s.main && s.main.kind === 'recipe' ? s.main.id : null, !eaten);
    if (unlocked) hub.say(L('New dish unlocked: {0} 🎉', dishName({ kind: 'recipe', id: unlocked }, lang)), 'ok');
    else if (!eaten) {
      const st = week.streak();
      if (st > 1 && ['Breakfast', 'Lunch', 'Dinner'].every((x) => week.eaten(day.date, x as typeof s.slot) || !day.slots.find((y) => y.slot === x)?.main)) hub.say(L('{0} days on plan in a row 🔥', st), 'ok');
    }
  }
  function lock() {
    week.toggleLock(ws, s.key);
    hub.say(week.locked(ws, s.key) ? L('Locked: rerolls keep this meal') : L('Unlocked'));
  }
  function reroll() {
    week.rerollSlot(ws, s.key);
  }
  function swap() {
    if (hub.route.view !== 'meals') hub.go('meals');
    ui.go('swap', s.key);
  }
  function openTea() {
    if (!tea) return;
    hub.go('tea');
    tt.open(tea.id);
  }
</script>

<div class="wslot" class:next class:done={eaten} class:skip={!s.main}>
  <div class="whead">
    <span class="num tm">{at != null ? fmtTime(at) : '—'}</span>
    <span class="slot">{L(s.slot)}</span>
    {#if !compact}
      <span class="wflags">
        {#each SHOWN.filter((f) => s.flags.includes(f) && (!hidden || ['onShift', 'nightBox', 'mainMeal', 'postWorkout'].includes(f))) as f (f)}{#if flagText(f)}<span class="tag soft f-{f}">{flagText(f)}</span>{/if}{/each}
      </span>
    {/if}
  </div>

  {#if !s.main}
    <span class="small muted">{s.flags.includes('optional') ? L('Skip today: the late box is optional') : L('No meal in this slot today')}</span>
  {:else}
    {#if s.soup}
      <button class="wline" type="button" onclick={() => { if (hub.route.view !== 'meals') hub.go('meals'); ui.open(s.soup!.id); }}>
        <span class="dotm"></span>{L('Soup-base first (450 ml)')} <span class="muted small num">· {n0(s.soup.m.kcal)} kcal</span>
      </button>
    {/if}
    <div class="wdish">
      {#if hidden}
        <span class="thumb mystery" aria-hidden="true"><span class="ph">🎲</span></span>
        <span class="txt">
          <span class="nm">{L('Mystery meal')}</span>
          <span class="mt num">{L('{0} kcal', n0(s.main.m.kcal))} · {L('{0} g protein', Math.round(s.main.m.p))}</span>
          <button class="linkbtn" type="button" onclick={() => week.reveal(ws, s.key)}>{L('Uncover it now')}</button>
        </span>
      {:else}
        <button class="wopen" type="button" onclick={open} disabled={!r}>
          {#if r}<Thumb recipe={r} />{:else}<span class="thumb" aria-hidden="true"><span class="ph">v7</span></span>{/if}
          <span class="txt">
            <span class="nm">{dishName(s.main, lang)}{#if s.flags.includes('mystery')}&nbsp;🎲{/if}</span>
            <span class="mt num">{portionText(s.main) ? portionText(s.main) + ' · ' : ''}{L('{0} kcal', n0(s.main.m.kcal))} · {L('{0} g protein', Math.round(s.main.m.p))}</span>
            {#if !r}<span class="tiny muted">{BLOCKS.find((b) => b.id === s.main!.id)?.from[lang]}</span>{/if}
          </span>
        </button>
      {/if}
    </div>
    {#if s.side}<span class="wline"><span class="plus">+</span>{dishName(s.side, lang)}</span>{/if}
    {#each s.extras as x (x.id)}<span class="wline"><span class="plus">+</span>{dishName(x, lang)} <span class="muted small num">· {n0(x.m.kcal)} kcal</span></span>{/each}
    {#if compact}
      <div class="wact">
        <button class="btn small" class:primary={eaten} type="button" aria-pressed={eaten} onclick={eat}><Icon name="check" size={18} /> {eaten ? L('Eaten') : L('Ate it')}</button>
        {#if teaObj}<button class="teachip" type="button" onclick={openTea} title={L('Tea for this meal')}>🍵 {teaName(teaObj, lang)}</button>{/if}
      </div>
    {:else}
      <div class="wfoot">
        <span class="small muted num">{L('Meal: {0} kcal · {1} g protein', n0(s.m.kcal), Math.round(s.m.p))}</span>
        {#if teaObj}<button class="teachip" type="button" onclick={openTea} title={L('Tea for this meal')}>🍵 {teaName(teaObj, lang)}</button>{/if}
      </div>
      <div class="wact">
        <button class="btn small" class:primary={eaten} type="button" aria-pressed={eaten} onclick={eat}><Icon name="check" size={18} /> {eaten ? L('Eaten') : L('Ate it')}</button>
        <button class="iconbtn" type="button" aria-pressed={locked} class:on={locked} aria-label={locked ? L('Unlock this meal') : L('Lock this meal')} title={locked ? L('Unlock this meal') : L('Lock this meal')} onclick={lock}><Icon name={locked ? 'lock' : 'unlock'} size={20} /></button>
        <button class="iconbtn" type="button" aria-label={L('Reroll this meal')} title={L('Reroll this meal')} onclick={reroll} disabled={locked}><Icon name="reroll" size={20} /></button>
        <button class="iconbtn" type="button" aria-label={L('Swap for another dish')} title={L('Swap for another dish')} onclick={swap}><Icon name="swap" size={20} /></button>
      </div>
    {/if}
  {/if}
</div>
