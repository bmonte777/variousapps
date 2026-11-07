// Keep the screen on while the player is open.
// Android: Capacitor keep-awake plugin. Windows: a small native command (SetThreadExecutionState).
// Browser: the Screen Wake Lock API.

import { isAndroid, isTauri } from './platform';

let lock: WakeLockSentinel | null = null;
let wanted = false;

async function webLock() {
  try {
    if ('wakeLock' in navigator) lock = await navigator.wakeLock.request('screen');
  } catch {
    /* ignore */
  }
}

export async function keepAwake(on: boolean) {
  wanted = on;
  try {
    if (isAndroid) {
      const { KeepAwake } = await import('@capacitor-community/keep-awake');
      if (on) await KeepAwake.keepAwake();
      else await KeepAwake.allowSleep();
      return;
    }
    if (isTauri) {
      const { invoke } = await import('@tauri-apps/api/core');
      await invoke('keep_awake', { on });
    }
    if (on) await webLock();
    else {
      await lock?.release();
      lock = null;
    }
  } catch {
    /* best effort */
  }
}

if (typeof document !== 'undefined')
  document.addEventListener('visibilitychange', () => {
    if (wanted && document.visibilityState === 'visible' && !isAndroid) webLock();
  });
