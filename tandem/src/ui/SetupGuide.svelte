<script lang="ts">
  import Icon from './Icon.svelte';
  let { compact = false }: { compact?: boolean } = $props();
</script>

<section class="guide" class:compact>
  {#if !compact}
    <div class="waiting">
      <div class="cable"><Icon name="plug" size={28} /></div>
      <div>
        <h2>Waiting for a device</h2>
        <p>Plug a phone or tablet into this PC with a USB-C data cable. The first time, the device needs USB debugging turned on — it takes a minute and is done once.</p>
      </div>
    </div>
  {/if}

  <h3>One-time setup on the device</h3>
  <ol>
    <li>
      <strong>Turn on Developer options.</strong>
      Open Settings, then About phone (About tablet). Tap <em>OS version</em> seven times — on non-Xiaomi devices it's <em>Build number</em>. Android confirms with "You are now a developer".
    </li>
    <li>
      <strong>Turn on USB debugging.</strong>
      In Settings, open Additional settings, then Developer options, and switch on <em>USB debugging</em>.
      <span class="xiaomi">On Xiaomi, Redmi and POCO also switch on <em>USB debugging (Security settings)</em>. Without it the screen shows on the PC but clicks and typing don't reach the device. It asks you to sign in to your Xiaomi account once.</span>
    </li>
    <li>
      <strong>Plug in and allow.</strong>
      Connect the cable, then tap <em>Allow</em> on the "Allow USB debugging?" prompt. Tick <em>Always allow from this computer</em> so it won't ask again.
    </li>
    <li>
      <strong>Choose Mirror.</strong>
      The device appears above within a second or two. Mirror shows its screen in this window; Files opens its storage.
    </li>
  </ol>
  <p class="tips">
    Nothing appears? Try another cable — some USB-C cables only charge. If the device asks what the USB connection is for, any choice works; Tandem doesn't use "File transfer" mode.
  </p>
</section>

<style>
  .guide {
    margin-top: 8px;
    padding: 28px 30px;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    max-width: 820px;
  }
  .guide.compact {
    margin-top: 20px;
  }
  .waiting {
    display: flex;
    gap: 18px;
    align-items: flex-start;
    padding-bottom: 22px;
    margin-bottom: 22px;
    border-bottom: 1px solid var(--line);
  }
  .cable {
    display: grid;
    place-items: center;
    flex: none;
    width: 56px;
    height: 56px;
    border-radius: 50%;
    color: var(--accent);
    background: color-mix(in srgb, var(--accent) 14%, transparent);
    animation: pulse 2.4s ease-in-out infinite;
  }
  @keyframes pulse {
    50% {
      box-shadow: 0 0 0 10px color-mix(in srgb, var(--accent) 8%, transparent);
    }
  }
  h2 {
    margin: 4px 0 6px;
    font-family: var(--font-display);
    font-size: 20px;
  }
  .waiting p {
    margin: 0;
    color: var(--text-2);
    max-width: 62ch;
  }
  h3 {
    margin: 0 0 14px;
    font-size: 15px;
  }
  ol {
    margin: 0;
    padding: 0;
    list-style: none;
    counter-reset: step;
    display: grid;
    gap: 16px;
  }
  li {
    counter-increment: step;
    position: relative;
    padding-left: 44px;
    max-width: 72ch;
    color: var(--text-2);
  }
  li::before {
    content: counter(step);
    position: absolute;
    left: 0;
    top: -2px;
    width: 28px;
    height: 28px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    font-family: var(--font-mono);
    font-weight: 600;
    font-size: 13px;
    color: var(--accent-ink);
    background: var(--accent);
  }
  li strong {
    display: block;
    color: var(--text);
    margin-bottom: 2px;
  }
  em {
    font-style: normal;
    font-weight: 600;
    color: var(--text);
  }
  .xiaomi {
    display: block;
    margin-top: 6px;
    padding: 8px 12px;
    border-left: 3px solid var(--accent);
    background: color-mix(in srgb, var(--accent) 7%, transparent);
    border-radius: 0 6px 6px 0;
  }
  .tips {
    margin: 22px 0 0;
    font-size: 13px;
    color: var(--text-2);
    max-width: 72ch;
  }
</style>
