<script lang="ts">
  let {
    kind,
    active = false,
    size = 132,
  }: { kind: 'neck' | 'shoulders' | 'wrists' | 'back' | 'hips'; active?: boolean; size?: number } = $props();
</script>

<svg
  class="stretch-art"
  class:active
  width={size}
  height={Math.round(size * 0.82)}
  viewBox="0 0 128 105"
  fill="none"
  stroke="currentColor"
  stroke-width="1.7"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
>
  {#if kind === 'neck'}
    <circle cx="54" cy="28" r="12.5" />
    <path d="M47 20c3-4 10-5 14-2" stroke-opacity=".45" />
    <path d="M58 40c0 8-2 14-7 19M82 74c-6-8-16-11-25-9" opacity=".4" />
    <path d="M32 82c7-10 18-13 28-10l9 3c10 3 18 2 25-4" />
    <path d="M43 74c8 7 19 9 30 5" opacity=".35" />
    <path class="accent" d="M72 25c10 3 16 12 16 23 0 4-1 8-3 11" />
    <path class="accent" d="m83 55 2 5.5 5.5-2" />
    <path class="accent" d="M38 20c-5 7-7 16-5 25" opacity=".55" />
    <circle cx="95" cy="29" r="1.6" fill="var(--accent)" stroke="none" opacity=".7" />
  {:else if kind === 'shoulders'}
    <circle cx="64" cy="23" r="11.5" />
    <path d="M64 35c0 7-1 11-3 16" />
    <path d="M61 44c-8 4-13 11-16 21M67 44c8 4 13 11 16 21" opacity=".55" />
    <path d="M45 65c-10 0-19 5-24 15l-3 6M83 65c10 0 19 5 24 15l3 6" />
    <path d="M53 60c-2 11-1 19 2 27M75 60c2 11 1 19-2 27" opacity=".35" />
    <path class="accent" d="M30 54c7-20 21-30 37-30 15 0 28 9 35 27" />
    <path class="accent" d="m100 46 2.5 5.5-6 1" />
    <path class="accent" d="m32 57-3-6 6-1.5" opacity=".6" />
    <path d="M55 84c4-3 14-3 19 0" opacity=".3" />
  {:else if kind === 'wrists'}
    <!-- Open hand and wrist, with a small circling stretch arrow. -->
    <path d="M47 104c2-9 4-16 5-23M63 104c-1-9-1-16 0-23" opacity=".72" />
    <path
      d="M48 82c-4-7-4-13-1-18 2-4 6-3 8 0l4 7 1-17c0-4 5-5 7-1l2 16 3-13c1-4 6-3 7 1l0 14 4-8c2-4 7-2 6 3l-3 15c-1 4-3 8-6 11-4 5-10 7-16 6-6-1-11-5-14-10Z"
    />
    <path d="M52 62c4 2 7 5 9 9M58 50c1 6 2 10 4 13M66 48c0 6 0 10 1 14" opacity=".35" />
    <path d="M48 83c7 3 14 3 21 0" opacity=".45" />
    <path class="accent" d="M30 72c3-13 14-22 28-22 9 0 17 4 23 11" />
    <path class="accent" d="m80 56 3 6-7 1" />
    <path class="accent" d="M85 84c-4 4-9 6-14 6" opacity=".55" />
    <path class="accent" d="m69 94-4-3 4-3" opacity=".55" />
    <circle cx="94" cy="38" r="1.6" fill="var(--accent)" stroke="none" opacity=".55" />
  {:else if kind === 'back'}
    <circle cx="46" cy="20" r="11" />
    <path d="M46 31c2 10 6 15 12 21 7 7 10 15 8 26" />
    <path d="M58 52c-8 2-14 7-17 15M66 62c-1 8 1 13 6 18" opacity=".45" />
    <path d="M42 78c8-4 21-4 29 2" />
    <path d="M41 84c2 7 5 11 10 15M71 81c0 8-2 13-6 18M52 84l3 15M69 85l-4 14" />
    <path class="accent" d="M76 55c8 7 12 15 11 26-1 8-5 14-11 18" />
    <path class="accent" d="m79 96-4 1.5 2-4" />
    <path class="accent" d="M52 40c5 3 9 7 12 12" opacity=".55" />
    <path d="M38 56c-7 3-12 8-14 15" opacity=".3" />
  {:else}
    <circle cx="62" cy="18" r="10" />
    <path d="M62 28c0 7 0 12 1 18M45 45c9-4 25-4 34 0" opacity=".6" />
    <path d="M51 45c-4 12-5 23-3 35M73 45c4 12 5 23 3 35" />
    <path d="M48 80c7-3 22-3 29 0" />
    <path d="M49 80c-2 8-3 14-1 20M76 80c2 8 3 14 1 20M57 80l1 20M68 80l-1 20" />
    <path d="M49 48c-9 4-16 9-20 16M74 50c8 2 14 7 18 13" opacity=".45" />
    <path class="accent" d="M34 73c4 4 10 5 15 3" />
    <path class="accent" d="M84 52c7 4 12 10 13 17 1 7-2 13-7 17" />
    <path class="accent" d="m86 84 4 2 1-4.5" />
    <path d="M20 100h88" opacity=".13" />
    <circle cx="96" cy="31" r="1.6" fill="var(--accent)" stroke="none" opacity=".6" />
  {/if}
</svg>

<style>
  .stretch-art {
    color: var(--text);
    opacity: 0.74;
    transition:
      opacity 400ms ease,
      transform 400ms ease;
  }
  .stretch-art .accent {
    stroke: var(--accent);
  }
  .stretch-art.active {
    opacity: 1;
    transform: translateY(-2px);
  }
  .stretch-art.active .accent {
    stroke-width: 2.2;
  }
</style>
