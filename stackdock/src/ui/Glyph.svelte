<script lang="ts">
  import { GLYPHS } from '../lib/glyphs.ts';

  let { name, size = 20 }: { name: string; size?: number } = $props();
  const parts = $derived((GLYPHS[name] ?? GLYPHS.folder).split(' M').map((p, i) => (i === 0 ? p : 'M' + p)));
</script>

<svg class="glyph" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
  {#each parts as d}<path {d} />{/each}
</svg>
