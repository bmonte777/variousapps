<script lang="ts">
  import { figureSvg } from '../lib/figures';
  import type { Exercise } from '../lib/models';
  let { ex, animate = false, frame = 0, cls = 'figure', fit = false }: { ex: Exercise | undefined; animate?: boolean; frame?: number; cls?: string; fit?: boolean } = $props();
  const html = $derived(ex ? figureSvg(ex.figure, { animate, frame, label: ex.name, fit: fit || cls === 'thumb' }) : '');
</script>

<div class={cls}>{@html html}</div>
