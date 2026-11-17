<script lang="ts">
  import { dial } from '../lib/ui.ts';
  let { value, max, size = 160, label = '', display = null }: { value: number; max: number; size?: number; label?: string; display?: string | null } = $props();
</script>

{@html dial({ value, max, size, label, display })}
