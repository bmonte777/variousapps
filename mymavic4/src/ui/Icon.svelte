<script lang="ts" module>
  import pointer from '@tabler/icons/outline/pointer.svg?raw';
  import pencil from '@tabler/icons/outline/pencil.svg?raw';
  import polygon from '@tabler/icons/outline/polygon.svg?raw';
  import route from '@tabler/icons/outline/route.svg?raw';
  import mapPin from '@tabler/icons/outline/map-pin.svg?raw';
  import planeDeparture from '@tabler/icons/outline/plane-departure.svg?raw';
  import target from '@tabler/icons/outline/target.svg?raw';
  import circleDashed from '@tabler/icons/outline/circle-dashed.svg?raw';
  import crosshair from '@tabler/icons/outline/crosshair.svg?raw';
  import stack from '@tabler/icons/outline/stack-2.svg?raw';
  import plus from '@tabler/icons/outline/plus.svg?raw';
  import minus from '@tabler/icons/outline/minus.svg?raw';
  import compass from '@tabler/icons/outline/compass.svg?raw';
  import focus from '@tabler/icons/outline/focus-2.svg?raw';
  import moon from '@tabler/icons/outline/moon.svg?raw';
  import sun from '@tabler/icons/outline/sun.svg?raw';
  import chevronRight from '@tabler/icons/outline/chevron-right.svg?raw';
  import collapse from '@tabler/icons/outline/layout-sidebar-right-collapse.svg?raw';
  import expand from '@tabler/icons/outline/layout-sidebar-right-expand.svg?raw';
  import x from '@tabler/icons/outline/x.svg?raw';
  import check from '@tabler/icons/outline/check.svg?raw';
  import undo from '@tabler/icons/outline/arrow-back-up.svg?raw';
  import eye from '@tabler/icons/outline/eye.svg?raw';
  import eyeOff from '@tabler/icons/outline/eye-off.svg?raw';
  import download from '@tabler/icons/outline/download.svg?raw';
  import arrowUp from '@tabler/icons/outline/arrow-up.svg?raw';
  import chevronLeft from '@tabler/icons/outline/chevron-left.svg?raw';
  import circleCheck from '@tabler/icons/outline/circle-check.svg?raw';
  import circleX from '@tabler/icons/outline/circle-x.svg?raw';
  import circleMinus from '@tabler/icons/outline/circle-minus.svg?raw';
  import deviceDesktop from '@tabler/icons/outline/device-desktop.svg?raw';
  import drone from '@tabler/icons/outline/drone.svg?raw';
  import trash from '@tabler/icons/outline/trash.svg?raw';
  import search from '@tabler/icons/outline/search.svg?raw';
  import alertTriangle from '@tabler/icons/outline/alert-triangle.svg?raw';

  const ICONS = { pointer, pencil, polygon, route, mapPin, planeDeparture, target, circleDashed, crosshair, stack, plus, minus, compass, focus, moon, sun, chevronRight, collapse, expand, x, check, undo, eye, eyeOff, download, arrowUp, chevronLeft, circleCheck, circleX, circleMinus, deviceDesktop, drone, trash, search, alertTriangle };
  export type IconName = keyof typeof ICONS;
  const clean = (s: string) => s.replace(/\swidth="24"/, ' width="1em"').replace(/\sheight="24"/, ' height="1em"').replace(/class="[^"]*"/, 'aria-hidden="true"');
  const CLEAN = Object.fromEntries(Object.entries(ICONS).map(([k, v]) => [k, clean(v)])) as Record<IconName, string>;
</script>

<script lang="ts">
  let { name, size = 18 }: { name: IconName; size?: number } = $props();
</script>

<span class="ico" style:font-size="{size}px">{@html CLEAN[name]}</span>

<style>
  .ico { display: inline-grid; place-items: center; line-height: 0; flex: none; }
  .ico :global(svg) { stroke-width: 1.75; }
</style>
