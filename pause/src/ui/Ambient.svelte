<script lang="ts">
  let { art = 'stillwater', seed = 0 }: { art?: string; seed?: number } = $props();

  const stars = [
    [4, 8, 1], [9, 26, 0.7], [14, 14, 1.2], [18, 43, 0.8], [22, 7, 0.6],
    [27, 33, 1], [30, 67, 0.7], [35, 18, 0.8], [39, 52, 1.1], [43, 9, 0.6],
    [46, 78, 0.8], [51, 27, 0.9], [55, 61, 0.6], [58, 12, 1.1], [62, 40, 0.7],
    [66, 90, 0.8], [69, 21, 0.6], [73, 56, 1], [77, 8, 0.7], [81, 37, 0.8],
    [84, 72, 0.6], [88, 18, 1.1], [91, 47, 0.7], [94, 6, 0.6], [97, 29, 0.9],
    [8, 64, 0.6], [12, 84, 0.8], [24, 90, 0.6], [31, 49, 0.7], [48, 94, 0.6],
    [57, 87, 0.8], [72, 83, 0.6], [86, 93, 0.7], [93, 65, 0.8],
  ];
  const spores = [
    { x: 12, y: 68, s: 4, d: 19, o: 0.4 },
    { x: 18, y: 35, s: 2.5, d: 24, o: 0.3 },
    { x: 26, y: 81, s: 3, d: 21, o: 0.32 },
    { x: 74, y: 24, s: 3.5, d: 17, o: 0.4 },
    { x: 84, y: 63, s: 2.5, d: 22, o: 0.3 },
    { x: 90, y: 82, s: 4, d: 26, o: 0.28 },
    { x: 66, y: 89, s: 2, d: 20, o: 0.35 },
    { x: 41, y: 14, s: 2, d: 25, o: 0.3 },
  ];
</script>

<div class="ambient" data-art={art} style={`--seed:${seed}`} aria-hidden="true">
  {#if art === 'sunroom'}
    <div class="sunroom-light"></div>
    <div class="arch arch-back"></div>
    <div class="arch arch-front"></div>
    <div class="sunroom-sun"></div>
    <div class="sill"></div>
    <svg class="sunroom-plants" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMax slice" fill="none">
      <g stroke="currentColor" stroke-opacity=".17" stroke-width="1.5" stroke-linecap="round">
        <path d="M96 1000c0-160 14-274 50-356 16-37 43-72 77-96" />
        <path d="M152 725c-26-4-48-22-59-48 27-4 51 10 59 48ZM164 681c24-14 50-12 70 4-19 16-46 16-70-4ZM185 776c28-3 52 12 63 37-28 5-53-8-63-37ZM118 822c-27 5-52-7-66-30 26-8 53 2 66 30Z" />
        <path d="M1500 1000c-4-142-23-252-64-331-17-33-39-58-65-78" />
        <path d="M1439 715c23 2 45-10 57-32-24-7-48 3-57 32ZM1414 771c-26-3-48-20-58-44 26-4 50 9 58 44ZM1451 832c26-6 52 5 66 27-25 11-52 2-66-27Z" />
        <path d="M256 1000c-8-82-5-152 10-213 7-27 17-51 31-72" />
        <path d="M277 815c-20-2-37-14-46-32 21-4 40 7 46 32ZM285 784c17-11 36-11 51-1-13 13-34 15-51 1Z" />
      </g>
    </svg>
    <div class="sun-dust d1"></div>
    <div class="sun-dust d2"></div>
    <div class="sun-dust d3"></div>
    <div class="sun-dust d4"></div>
  {:else if art === 'fernway'}
    <svg class="fern-arch" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" fill="none">
      <path d="M205 1000V430C205 170 470 30 800 30s595 140 595 400v570" stroke="currentColor" stroke-opacity=".14" stroke-width="1.2" />
      <path d="M255 1000V442C255 214 488 86 800 86s545 128 545 356v558" stroke="currentColor" stroke-opacity=".09" stroke-width="1" />
      <g stroke="currentColor" stroke-linecap="round" stroke-width="1.5" stroke-opacity=".28">
        <path d="M0 1000C47 894 65 804 68 722c1-59 8-109 29-155" />
        <path d="M70 776c-31-4-55-24-65-53 29-3 55 16 65 53ZM76 716c24-22 54-26 80-13-19 23-51 30-80 13ZM84 651c-24-14-39-37-39-64 25 8 41 31 39 64ZM58 865c-28 3-53-9-67-33 27-8 54 4 67 33Z" />
        <path d="M1600 1000c-37-127-55-225-53-315 1-46 8-88 22-125" />
        <path d="M1547 745c26-16 43-42 45-72-29 4-49 29-45 72ZM1556 804c-23-19-52-22-76-10 18 23 49 27 76 10ZM1564 687c24 13 39 35 40 61-25-8-40-31-40-61Z" />
      </g>
      <g stroke="currentColor" stroke-opacity=".18" stroke-width="1.1">
        <path d="M468 1000c0-98 12-168 38-220M472 857c-24-1-42-15-50-36 22-3 42 9 50 36ZM481 807c20-11 39-9 54 4-16 13-37 12-54-4Z" />
        <path d="M1131 1000c-3-118-18-196-47-249M1115 855c23 0 42-12 51-32-21-5-42 5-51 32ZM1110 804c-18-13-37-14-54-3 13 15 34 17 54 3Z" />
      </g>
    </svg>
    {#each spores as spore}
      <span
        class="spore"
        style={`left:${spore.x}%;top:${spore.y}%;width:${spore.s}px;height:${spore.s}px;opacity:${spore.o};animation-duration:${spore.d}s`}
      ></span>
    {/each}
    <div class="fern-haze"></div>
  {:else if art === 'nocturne'}
    <svg class="star-chart" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" fill="none">
      <g fill="currentColor" stroke="none">
        {#each stars as star, i}
          <circle cx={(star[0] / 100) * 1600} cy={(star[1] / 100) * 1000} r={i % 5 === 0 ? 1.7 : star[2] * 1.15} opacity={star[2] * 0.56} />
        {/each}
      </g>
      <g stroke="currentColor" stroke-opacity=".12" stroke-width=".8">
        <path d="M224 260 336 148l184 62 146-92 160 170M1014 88l124 132 152-56 134 123" />
        <path d="M224 260l132 160 164-120M1014 88l98 218 152-94" />
        <circle cx="1014" cy="88" r="4" stroke-opacity=".25" />
        <circle cx="1188" cy="306" r="3" stroke-opacity=".2" />
      </g>
      <g stroke="currentColor" stroke-opacity=".1">
        <ellipse cx="800" cy="520" rx="640" ry="320" transform="rotate(-16 800 520)" />
        <ellipse cx="800" cy="520" rx="480" ry="250" transform="rotate(24 800 520)" />
        <ellipse cx="800" cy="520" rx="760" ry="170" transform="rotate(-5 800 520)" />
      </g>
      <g stroke="currentColor" stroke-opacity=".16">
        <circle cx="800" cy="520" r="290" />
        <circle cx="800" cy="520" r="216" stroke-dasharray="1 9" />
      </g>
      <circle cx="800" cy="520" r="156" fill="var(--break-glow)" opacity=".12" />
    </svg>
    <div class="nocturne-moon"></div>
    <div class="shooting-star"></div>
  {:else if art === 'sumi'}
    <div class="sumi-wash wash-one"></div>
    <div class="sumi-wash wash-two"></div>
    <svg class="sumi-branch" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMax slice" fill="none">
      <g stroke="currentColor" stroke-linecap="round">
        <path d="M1490 1000c-14-170-55-300-122-390-38-52-83-91-134-118" stroke-width="7" stroke-opacity=".18" />
        <path d="M1490 1000c-14-170-55-300-122-390-38-52-83-91-134-118" stroke-width="1.8" stroke-opacity=".4" />
        <path d="M1368 610c38-47 87-79 147-92M1323 549c-5-59 8-109 40-148M1244 480c-53-6-96-26-127-61M1448 688c58-14 107-2 144 34" stroke-width="1.5" stroke-opacity=".28" />
        <path d="M1500 575c22-35 52-60 91-73M1348 470c-11-43-3-82 25-118M1150 405c-38 2-70-9-96-33" stroke-width="1" stroke-opacity=".22" />
      </g>
      <g fill="currentColor" fill-opacity=".25" stroke="none">
        <ellipse cx="1515" cy="515" rx="12" ry="4.5" transform="rotate(-36 1515 515)" />
        <ellipse cx="1378" cy="386" rx="11" ry="4" transform="rotate(20 1378 386)" />
        <ellipse cx="1054" cy="376" rx="9" ry="3.5" transform="rotate(-12 1054 376)" />
        <ellipse cx="1533" cy="621" rx="13" ry="4.2" transform="rotate(30 1533 621)" />
      </g>
    </svg>
    <div class="sumi-seal">
      <span>PAUSE</span>
    </div>
  {:else}
    <div class="water-sun"></div>
    <div class="water-ring r1"></div>
    <div class="water-ring r2"></div>
    <div class="water-ring r3"></div>
    <svg class="water-waves" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMax slice" fill="none">
      <g stroke="currentColor" stroke-linecap="round">
        <path d="M-40 736c170-27 290 26 445 11 158-16 262-70 421-46 169 25 267 68 421 44 143-23 234-49 393-22" stroke-opacity=".14" />
        <path d="M-30 786c173-20 271 25 436 13 171-12 285-64 440-40 166 25 255 59 412 38 154-21 250-43 382-20" stroke-opacity=".1" />
        <path d="M-60 846c190-19 307 29 476 9 155-19 260-50 405-34 166 19 255 49 412 26 145-21 239-33 397-16" stroke-opacity=".07" />
      </g>
      <path d="M0 696c223-13 343 25 519 7 163-17 258-42 399-31 172 12 298 41 440 23 104-13 179-18 242-13v318H0Z" fill="currentColor" opacity=".035" />
    </svg>
    <div class="mist m1"></div>
    <div class="mist m2"></div>
    <span class="water-mote p1"></span>
    <span class="water-mote p2"></span>
    <span class="water-mote p3"></span>
  {/if}
</div>

<style>
  .ambient {
    position: fixed;
    inset: 0;
    overflow: hidden;
    pointer-events: none;
    color: var(--break-ink);
    background: var(--break-bg);
    z-index: 0;
  }
  .ambient::after {
    content: '';
    position: absolute;
    inset: 0;
    background-image: var(--texture);
    opacity: 0.4;
    mix-blend-mode: multiply;
    pointer-events: none;
  }
  :global(html[data-mode='night']) .ambient::after {
    mix-blend-mode: screen;
    opacity: 0.22;
  }

  /* Stillwater */
  .water-sun {
    position: absolute;
    width: min(34vw, 440px);
    aspect-ratio: 1;
    left: 50%;
    top: 15%;
    transform: translateX(-50%);
    border-radius: 50%;
    background: var(--break-glow);
    opacity: 0.58;
    filter: blur(1px);
    box-shadow:
      0 0 90px 32px var(--break-glow),
      0 0 220px 70px color-mix(in srgb, var(--break-glow) 42%, transparent);
  }
  .water-ring {
    position: absolute;
    left: 50%;
    top: 42%;
    transform: translate(-50%, -50%);
    border: 1px solid color-mix(in srgb, var(--break-ink) 15%, transparent);
    border-radius: 50%;
    aspect-ratio: 1;
  }
  .water-ring.r1 {
    width: min(68vw, 860px);
    opacity: 0.6;
  }
  .water-ring.r2 {
    width: min(92vw, 1200px);
    opacity: 0.3;
  }
  .water-ring.r3 {
    width: min(48vw, 600px);
    opacity: 0.4;
    border-style: dashed;
    animation: breathe-ring 17s ease-in-out infinite;
  }
  .water-waves {
    position: absolute;
    inset: auto 0 0;
    width: 100%;
    height: 48%;
  }
  .mist {
    position: absolute;
    border-radius: 50%;
    filter: blur(44px);
    background: var(--break-glow);
    opacity: 0.2;
  }
  .mist.m1 {
    width: 52vw;
    height: 14vw;
    left: 4%;
    bottom: 26%;
    animation: mist-drift 38s ease-in-out infinite alternate;
  }
  .mist.m2 {
    width: 44vw;
    height: 12vw;
    right: 6%;
    bottom: 34%;
    animation: mist-drift 46s 4s ease-in-out infinite alternate-reverse;
  }
  .water-mote {
    position: absolute;
    border-radius: 50%;
    border: 1px solid color-mix(in srgb, var(--break-ink) 25%, transparent);
  }
  .water-mote.p1 {
    width: 14px;
    height: 14px;
    left: 24%;
    top: 33%;
    opacity: 0.4;
  }
  .water-mote.p2 {
    width: 5px;
    height: 5px;
    left: 70%;
    top: 57%;
    background: var(--break-glow);
    border: 0;
    opacity: 0.65;
  }
  .water-mote.p3 {
    width: 9px;
    height: 9px;
    left: 61%;
    top: 21%;
    opacity: 0.28;
  }

  /* Sunroom */
  .sunroom-light {
    position: absolute;
    inset: 0;
    background:
      linear-gradient(112deg, transparent 42%, color-mix(in srgb, var(--break-glow) 42%, transparent) 42.4%, transparent 63%),
      linear-gradient(112deg, transparent 66%, color-mix(in srgb, var(--break-glow) 26%, transparent) 66.3%, transparent 82%);
    opacity: 0.7;
  }
  .arch {
    position: absolute;
    left: 50%;
    top: 8%;
    transform: translateX(-50%);
    width: min(74vw, 980px);
    height: 88%;
    border: 1px solid color-mix(in srgb, var(--break-ink) 25%, transparent);
    border-bottom: 0;
    border-radius: 999px 999px 0 0;
  }
  .arch-back {
    width: min(88vw, 1160px);
    top: 2%;
    opacity: 0.25;
  }
  .arch-front::before {
    content: '';
    position: absolute;
    left: 50%;
    top: 0;
    bottom: 0;
    border-left: 1px solid color-mix(in srgb, var(--break-ink) 25%, transparent);
  }
  .arch-front::after {
    content: '';
    position: absolute;
    top: 45%;
    left: 0;
    right: 0;
    border-top: 1px solid color-mix(in srgb, var(--break-ink) 18%, transparent);
  }
  .sunroom-sun {
    position: absolute;
    left: 50%;
    top: 23%;
    transform: translate(-50%, -50%);
    width: min(24vw, 310px);
    aspect-ratio: 1;
    border-radius: 50%;
    background: var(--break-glow);
    opacity: 0.72;
    filter: blur(0.5px);
    box-shadow:
      0 0 70px 26px var(--break-glow),
      0 0 210px 55px color-mix(in srgb, var(--break-glow) 38%, transparent);
  }
  .sill {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 12%;
    height: 1px;
    background: color-mix(in srgb, var(--break-ink) 20%, transparent);
  }
  .sunroom-plants {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    color: var(--break-ink);
  }
  .sun-dust {
    position: absolute;
    width: 4px;
    height: 4px;
    border-radius: 50%;
    background: var(--break-glow);
    box-shadow: 0 0 8px 2px var(--break-glow);
    opacity: 0.6;
    animation: dust-float 22s ease-in-out infinite;
  }
  .sun-dust.d1 {
    left: 31%;
    top: 36%;
    animation-delay: -4s;
  }
  .sun-dust.d2 {
    left: 66%;
    top: 27%;
    width: 2px;
    height: 2px;
    animation-delay: -10s;
    animation-duration: 27s;
  }
  .sun-dust.d3 {
    left: 73%;
    top: 58%;
    width: 3px;
    height: 3px;
    animation-delay: -16s;
    animation-duration: 24s;
  }
  .sun-dust.d4 {
    left: 22%;
    top: 61%;
    width: 2px;
    height: 2px;
    animation-delay: -7s;
    animation-duration: 30s;
  }

  /* Fernway */
  .fern-arch {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    color: var(--break-ink);
  }
  .spore {
    position: absolute;
    border-radius: 50%;
    background: var(--break-glow);
    box-shadow: 0 0 10px 3px color-mix(in srgb, var(--break-glow) 55%, transparent);
    animation: spore-drift 22s ease-in-out infinite alternate;
  }
  .fern-haze {
    position: absolute;
    inset: 0;
    background: radial-gradient(55% 50% at 50% 47%, transparent 45%, color-mix(in srgb, var(--break-deep) 40%, transparent) 120%);
  }

  /* Nocturne */
  .star-chart {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    color: var(--break-ink);
  }
  .nocturne-moon {
    position: absolute;
    left: 50%;
    top: 42%;
    width: min(38vw, 520px);
    aspect-ratio: 1;
    transform: translate(-50%, -50%);
    border-radius: 50%;
    background: var(--break-glow);
    opacity: 0.13;
    filter: blur(22px);
  }
  .shooting-star {
    position: absolute;
    left: 78%;
    top: 16%;
    width: 130px;
    height: 1px;
    background: linear-gradient(90deg, transparent, var(--break-glow));
    transform: rotate(-32deg);
    opacity: 0.5;
    animation: shoot 14s 5s ease-in-out infinite;
  }

  /* Sumi */
  .sumi-wash {
    position: absolute;
    border-radius: 50%;
    background: var(--break-glow);
    filter: blur(60px);
  }
  .wash-one {
    width: 50vw;
    height: 36vw;
    left: 20%;
    top: 25%;
    opacity: 0.3;
  }
  .wash-two {
    width: 40vw;
    height: 30vw;
    right: 6%;
    bottom: 4%;
    opacity: 0.18;
    background: var(--break-ink);
  }
  .sumi-branch {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    color: var(--break-ink);
  }
  .sumi-seal {
    position: absolute;
    right: 5.5%;
    bottom: 9%;
    width: 42px;
    height: 42px;
    background: var(--accent);
    color: var(--on-accent);
    display: grid;
    place-items: center;
    font-family: var(--font-num);
    font-size: 7px;
    letter-spacing: 0.16em;
    transform: rotate(-3deg);
    box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--on-accent) 45%, transparent);
    opacity: 0.9;
  }

  @keyframes breathe-ring {
    0%,
    100% {
      transform: translate(-50%, -50%) scale(0.985);
      opacity: 0.25;
    }
    50% {
      transform: translate(-50%, -50%) scale(1.02);
      opacity: 0.45;
    }
  }
  @keyframes mist-drift {
    from {
      transform: translateX(-4%);
    }
    to {
      transform: translateX(8%);
    }
  }
  @keyframes dust-float {
    0%,
    100% {
      transform: translate(0, 0);
      opacity: 0.25;
    }
    50% {
      transform: translate(12px, -22px);
      opacity: 0.65;
    }
  }
  @keyframes spore-drift {
    from {
      transform: translate(0, 0) scale(0.8);
    }
    to {
      transform: translate(28px, -46px) scale(1.15);
    }
  }
  @keyframes shoot {
    0%,
    74%,
    100% {
      transform: translate(0, 0) rotate(-32deg);
      opacity: 0;
    }
    76% {
      opacity: 0.5;
    }
    83% {
      transform: translate(-240px, 150px) rotate(-32deg);
      opacity: 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .water-ring.r3,
    .mist,
    .sun-dust,
    .spore,
    .shooting-star {
      animation: none !important;
    }
  }
</style>
