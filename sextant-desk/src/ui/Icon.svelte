<script lang="ts">
  import { icon } from '../lib/ui.ts';
  let { name, cls = '' }: { name: string; cls?: string } = $props();
</script>

{@html icon(name, cls)}
