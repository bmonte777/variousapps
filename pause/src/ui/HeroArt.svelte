<script lang="ts">
  let { art = 'stillwater' }: { art?: string } = $props();
</script>

<div class="hero-art" data-art={art} aria-hidden="true">
  {#if art === 'sunroom'}
    <svg viewBox="0 0 300 210" fill="none">
      <path d="M46 201V86a104 104 0 0 1 208 0v115" stroke="currentColor" stroke-opacity=".18" />
      <path d="M99 201V91a51 51 0 0 1 102 0v110" stroke="currentColor" stroke-opacity=".16" />
      <circle cx="150" cy="94" r="33" fill="var(--accent)" opacity=".17" />
      <circle cx="150" cy="94" r="33" stroke="currentColor" stroke-opacity=".38" />
      <path d="M0 201h300M33 207h234" stroke="currentColor" stroke-opacity=".2" />
      <path d="M131 167c14-5 27-5 43 0M137 177c12-3 22-3 34 0" stroke="currentColor" stroke-opacity=".2" />
    </svg>
  {:else if art === 'fernway'}
    <svg viewBox="0 0 320 210" fill="none">
      <g stroke="currentColor" stroke-opacity=".3" stroke-linecap="round">
        <path d="M276 199c2-43-5-76-21-101-8-13-20-24-35-34" />
        <path d="M257 139c-19 3-34-3-44-17 17-4 32 1 44 17ZM249 116c-17 6-32 2-44-10 15-7 31-3 44 10ZM237 94c-14 4-27 1-37-9 13-6 26-3 37 9ZM224 75c-11 3-22 0-30-8 11-4 21-2 30 8Z" />
        <path d="M76 189c-2-32 4-57 16-75 6-9 15-16 25-21" />
        <path d="M80 156c15 1 26-3 34-13-13-3-25 0-34 13ZM85 135c13 4 24 1 32-7-12-4-23-2-32 7Z" />
      </g>
      <circle cx="53" cy="68" r="26" stroke="currentColor" stroke-opacity=".13" />
      <circle cx="53" cy="68" r="12" stroke="currentColor" stroke-opacity=".16" />
      <circle cx="63" cy="58" r="2" fill="var(--accent)" opacity=".55" />
    </svg>
  {:else if art === 'nocturne'}
    <svg viewBox="0 0 320 220" fill="none">
      <circle cx="160" cy="111" r="72" stroke="currentColor" stroke-opacity=".16" />
      <ellipse cx="160" cy="111" rx="126" ry="34" transform="rotate(-20 160 111)" stroke="currentColor" stroke-opacity=".2" />
      <ellipse cx="160" cy="111" rx="96" ry="88" transform="rotate(33 160 111)" stroke="currentColor" stroke-opacity=".11" />
      <circle cx="160" cy="74" r="24" fill="var(--surface)" opacity=".36" />
      <path d="M70 58v5M67.5 60.5h5M233 155v4M231 157h4M254 47v3M252.5 48.5h3M63 145v3M61.5 146.5h3" stroke="currentColor" stroke-opacity=".55" />
      <path d="m104 88 1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5 4-1.5 1.5-4Z" fill="var(--accent)" opacity=".5" />
    </svg>
  {:else if art === 'sumi'}
    <svg viewBox="0 0 290 220" fill="none">
      <path
        d="M164 26c57-5 94 48 77 99-14 41-61 69-102 55-44-15-69-66-48-105 16-30 50-46 80-35 33 11 48 45 37 72-11 28-45 42-69 28-20-12-26-40-12-57 10-13 29-18 43-9"
        stroke="currentColor"
        stroke-width="13"
        stroke-linecap="round"
        stroke-opacity=".12"
      />
      <path
        d="M164 26c57-5 94 48 77 99-14 41-61 69-102 55-44-15-69-66-48-105 16-30 50-46 80-35 33 11 48 45 37 72-11 28-45 42-69 28-20-12-26-40-12-57 10-13 29-18 43-9"
        stroke="currentColor"
        stroke-width="2.4"
        stroke-linecap="round"
        stroke-opacity=".47"
      />
      <rect x="232" y="166" width="23" height="23" rx="2" fill="var(--accent)" opacity=".9" />
      <path d="M238 172h11v11h-11z" stroke="var(--on-accent)" stroke-opacity=".5" />
    </svg>
  {:else}
    <svg viewBox="0 0 320 220" fill="none">
      <circle cx="160" cy="94" r="48" fill="var(--surface)" opacity=".65" />
      <circle cx="160" cy="94" r="48" stroke="currentColor" stroke-opacity=".25" />
      <circle cx="160" cy="94" r="82" stroke="currentColor" stroke-opacity=".13" />
      <circle cx="160" cy="94" r="116" stroke="currentColor" stroke-opacity=".08" />
      <path d="M17 173c45-12 77-12 118 0s86 12 168-3" stroke="currentColor" stroke-opacity=".22" />
      <path d="M2 188c58-10 95-10 144 0s104 9 172-4" stroke="currentColor" stroke-opacity=".13" />
      <path d="M48 153c22-5 42-5 62 0M226 132c19-4 35-4 50 0" stroke="currentColor" stroke-opacity=".19" />
    </svg>
  {/if}
</div>

<style>
  .hero-art {
    position: absolute;
    inset: 0;
    pointer-events: none;
    overflow: hidden;
    border-radius: inherit;
  }
  .hero-art svg {
    position: absolute;
    right: -14px;
    bottom: -28px;
    width: 72%;
    max-width: 330px;
    height: auto;
    color: var(--text);
  }
  .hero-art[data-art='nocturne'] svg {
    right: -24px;
    top: -20px;
    bottom: auto;
    width: 66%;
  }
  .hero-art[data-art='sumi'] svg {
    right: -20px;
    top: -24px;
    bottom: auto;
    width: 64%;
  }
  .hero-art[data-art='sunroom'] svg {
    right: -18px;
    bottom: -16px;
    width: 68%;
  }
  .hero-art[data-art='fernway'] svg {
    right: -18px;
    bottom: -28px;
    width: 70%;
    opacity: 0.8;
  }
</style>
