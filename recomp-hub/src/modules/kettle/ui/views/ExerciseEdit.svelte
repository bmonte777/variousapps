<script lang="ts">
  import { tLoad, tx } from '../../lib/show';
  import { L } from '../../../../lib/tr.svelte';
  import { data } from '../../lib/data.svelte';
  import { BUILTIN } from '../../lib/exercises';
  import { EQUIP_KINDS, EQUIP_LABEL, PATTERNS, type CustomExercise, type EquipKind, type Mode, type Pattern, type Role } from '../../lib/models';
  import { ui } from '../../lib/ui.svelte';
  import Figure from '../Figure.svelte';
  import Icon from '../Icon.svelte';
  import PageHead from '../PageHead.svelte';

  let { id }: { id: string } = $props();
  const existing = id !== 'new' ? data.get<CustomExercise>(id) : undefined;

  let name = $state(existing?.name ?? '');
  let equipment = $state<EquipKind>(existing?.equipment ?? 'kettlebell');
  let pattern = $state<Pattern>(existing?.pattern ?? 'hinge');
  let muscles = $state(existing?.muscles.join(', ') ?? '');
  let mode = $state<Mode>(existing?.mode ?? 'reps');
  let lo = $state(existing?.reps?.[0] ?? 8);
  let hi = $state(existing?.reps?.[1] ?? 12);
  let secs = $state(existing?.secs ?? 30);
  let roles = $state<Role[]>(existing?.roles ?? ['main']);
  let intensity = $state<1 | 2 | 3>(existing?.intensity ?? 2);
  let impact = $state(existing?.impact ?? false);
  let unilateral = $state(existing?.unilateral ?? false);
  let cues = $state(existing?.cues.join('\n') ?? '');
  let mistakes = $state(existing?.mistakes.join('\n') ?? '');
  let easier = $state(existing?.easier ?? '');
  let harder = $state(existing?.harder ?? '');
  let figFrom = $state(existing ? '' : 'kb-swing');
  const figEx = $derived(figFrom ? BUILTIN.find((e) => e.id === figFrom) : undefined);
  const previewEx = $derived(figEx ?? (existing ? data.libById.get(existing.id) : undefined));

  async function save() {
    const cueList = cues.split('\n').map((s) => s.trim()).filter(Boolean);
    if (!name.trim()) return ui.say(L('Give the exercise a name'), 'error');
    if (cueList.length < 1) return ui.say(L('Add at least one form cue'), 'error');
    const figure = figEx?.figure ?? existing?.figure ?? BUILTIN[0].figure;
    const item: CustomExercise = {
      id: existing?.id ?? data.newId('cx'),
      kind: 'exercise',
      createdAt: existing?.createdAt ?? 0,
      updatedAt: existing?.updatedAt ?? 0,
      name: name.trim(),
      equipment,
      pattern,
      muscles: muscles.split(',').map((s) => s.trim()).filter(Boolean),
      mode,
      load: equipment === 'kettlebell' || equipment === 'dumbbell' ? 'weight' : equipment === 'band' ? 'band' : equipment === 'rope' ? 'rope' : 'none',
      reps: mode === 'reps' ? [Math.min(lo, hi), Math.max(lo, hi)] : undefined,
      secs: mode === 'time' ? secs : undefined,
      roles: roles.length ? roles : ['main'],
      impact,
      intensity,
      level: 0.4,
      unilateral,
      cues: cueList.slice(0, 4),
      mistakes: mistakes.split('\n').map((s) => s.trim()).filter(Boolean),
      easier: easier.trim() || undefined,
      harder: harder.trim() || undefined,
      figure,
      custom: true,
    };
    await data.save(item);
    ui.say(L('Exercise saved'), 'ok');
    ui.go('exercise', item.id);
  }
  const toggleRole = (r: Role) => (roles = roles.includes(r) ? roles.filter((x) => x !== r) : [...roles, r]);
</script>

<div class="page">
  <PageHead title={existing ? L('Edit exercise') : L('New exercise')} back />
  <div class="grid-wide-2">
    <section class="card">
      <label class="field"><span>{L('Name')}</span><input type="text" bind:value={name} placeholder={L('e.g. Kettlebell pullover')} /></label>
      <div class="grid2">
        <label class="field"><span>{L('Equipment')}</span><select bind:value={equipment}>{#each EQUIP_KINDS as k (k)}<option value={k}>{L(EQUIP_LABEL[k])}</option>{/each}</select></label>
        <label class="field"><span>{L('Movement pattern')}</span><select bind:value={pattern}>{#each PATTERNS as p (p)}<option value={p}>{p}</option>{/each}</select></label>
      </div>
      <label class="field"><span>{L('Muscles (comma separated)')}</span><input type="text" bind:value={muscles} placeholder={L('lats, chest, core')} /></label>
      <div class="seg" role="group" aria-label={L('Measured by')}><button aria-pressed={mode === 'reps'} onclick={() => (mode = 'reps')}>{L('Reps')}</button><button aria-pressed={mode === 'time'} onclick={() => (mode = 'time')}>{L('Time')}</button></div>
      {#if mode === 'reps'}
        <div class="grid2">
          <label class="field"><span>{L('Rep range from')}</span><input type="number" bind:value={lo} /></label>
          <label class="field"><span>{L('to')}</span><input type="number" bind:value={hi} /></label>
        </div>
      {:else}
        <label class="field"><span>{L('Work time (s)')}</span><input type="number" bind:value={secs} /></label>
      {/if}
      <span class="label">{L('Use it in')}</span>
      <div class="chips">
        {#each [['main', 'Main work'], ['warmup', 'Warm-up'], ['cooldown', 'Cool-down']] as [r, l] (r)}<button class="chip" aria-pressed={roles.includes(r as Role)} onclick={() => toggleRole(r as Role)}>{L(l)}</button>{/each}
      </div>
      <span class="label">{L('How hard')}</span>
      <div class="seg" role="group" aria-label={L('Intensity')}>{#each [1, 2, 3] as n (n)}<button aria-pressed={intensity === n} onclick={() => (intensity = n as 1 | 2 | 3)}>{L(['Easy', 'Moderate', 'Hard'][n - 1])}</button>{/each}</div>
      <label class="toggle"><span>{L('Jumping / high impact')}</span><input type="checkbox" bind:checked={impact} /></label>
      <label class="toggle"><span>{L('One side at a time')}</span><input type="checkbox" bind:checked={unilateral} /></label>
    </section>
    <section class="card">
      <label class="field"><span>{L('Form cues (one per line, 3–4)')}</span><textarea bind:value={cues}></textarea></label>
      <label class="field"><span>{L('Common mistakes (one per line)')}</span><textarea bind:value={mistakes}></textarea></label>
      <div class="grid2">
        <label class="field"><span>{L('Easier variation')}</span><input type="text" bind:value={easier} /></label>
        <label class="field"><span>{L('Harder variation')}</span><input type="text" bind:value={harder} /></label>
      </div>
      <label class="field"><span>{L('Illustration — moves like')}</span>
        <select bind:value={figFrom}>
          {#if existing}<option value="">{L('Keep the current drawing')}</option>{/if}
          {#each BUILTIN as e (e.id)}<option value={e.id}>{tx(e.name)}</option>{/each}
        </select>
      </label>
      <div style="max-width:220px;align-self:center;width:100%;--fig-prop:var(--pat-{pattern})"><Figure ex={previewEx} animate={true} /></div>
    </section>
  </div>
  <button class="btn primary big" onclick={save}><Icon name="check" /> {L('Save exercise')}</button>
</div>
