import { EMPTY_SYSTEM, type ActiveReminder, type SystemSnapshot } from './engine';
import { DEFAULT_SETTINGS, type ReminderId, type ReminderStyle } from './config';

export type ViewName = 'main' | 'break' | 'reminder' | 'quickpause';

export interface RunningApp {
  exe: string;
  title: string;
}

export interface OverlaySnapshot {
  active: ActiveReminder | null;
  monitorIndex: number;
  monitorCount: number;
}

export interface TrayState {
  progress: number;
  tooltip: string;
  paused: boolean;
  active: boolean;
}

export interface TrayAction {
  action: 'pause' | 'resume' | 'break' | 'settings';
  minutes?: number | null;
}

export interface QuickAction {
  action: 'pause' | 'resume' | 'dismiss';
  minutes?: number | null;
}

export interface OverlayAction {
  sessionId: string;
  action: 'snooze' | 'skip' | 'done';
  source: 'break' | 'overlay';
}

let cachedLabel = 'main';

export function isTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export async function initRuntimeLabel(): Promise<string> {
  if (!isTauri()) return 'main';
  try {
    const { getCurrentWindow } = await import('@tauri-apps/api/window');
    cachedLabel = getCurrentWindow().label;
  } catch {
    cachedLabel = 'main';
  }
  return cachedLabel;
}

export function currentLabel(): string {
  return cachedLabel;
}

export function viewFromLabel(label: string): { view: ViewName; monitorIndex: number } {
  if (label.startsWith('break-')) {
    const index = Number.parseInt(label.slice('break-'.length), 10);
    return { view: 'break', monitorIndex: Number.isFinite(index) ? index : 0 };
  }
  if (label === 'reminder') return { view: 'reminder', monitorIndex: 0 };
  if (label === 'quickpause') return { view: 'quickpause', monitorIndex: 0 };
  return { view: 'main', monitorIndex: 0 };
}

function mockView(): { view: ViewName; monitorIndex: number } {
  const params = new URLSearchParams(window.location.search);
  const view = params.get('view');
  if (view === 'break') return { view: 'break', monitorIndex: Number(params.get('monitor') || 0) };
  if (view === 'reminder') return { view: 'reminder', monitorIndex: 0 };
  if (view === 'quickpause') return { view: 'quickpause', monitorIndex: 0 };
  return { view: 'main', monitorIndex: 0 };
}

export function detectView(): { view: ViewName; monitorIndex: number } {
  if (isTauri()) return viewFromLabel(currentLabel());
  return mockView();
}

function mockActive(kind: ReminderId = 'move'): ActiveReminder {
  const now = Date.now();
  const params = new URLSearchParams(window.location.search);
  const requested = params.get('style');
  const style: ReminderStyle =
    requested === 'break' || requested === 'toast' || requested === 'card'
      ? requested
      : kind === 'move'
        ? 'break'
        : 'card';
  const duration = style === 'break' ? 180 : 120;
  const strict = params.get('strict') === '1' && style === 'break' && kind === 'move';
  return {
    sessionId: `mock-${kind}-${now}`,
    kind,
    style,
    title:
      kind === 'eyes'
        ? 'Look far away'
        : kind === 'water'
          ? 'Have a glass of water'
          : kind === 'posture'
            ? 'Soften your posture'
            : 'Stand up and move',
    instruction:
      kind === 'eyes'
        ? 'Find something about 6 m away and let your eyes soften for 20 seconds.'
        : kind === 'water'
          ? 'Small sips are enough. Refill if your glass is empty.'
          : kind === 'posture'
            ? 'Feet flat. Shoulders soft. Screen near eye level. Let your jaw loosen.'
            : 'A short stretch for your neck, shoulders, wrists, back and hips.',
    startedAt: now - 22_000,
    endsAt: now + (duration - 22) * 1000,
    durationSec: duration,
    strictUntil: strict ? now + 30_000 : null,
    waterGlasses: 3,
    waterGoal: 8,
    moveMinutes: 3,
    auto: false,
  };
}

export async function getOverlayState(monitorIndex = 0): Promise<OverlaySnapshot> {
  if (isTauri()) {
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke<OverlaySnapshot>('overlay_state', { monitorIndex });
  }
  const params = new URLSearchParams(window.location.search);
  const type = (params.get('type') as ReminderId) || 'move';
  return {
    active: mockActive(type),
    monitorIndex,
    monitorCount: Number(params.get('monitors') || 1),
  };
}

export async function showBreak(active: ActiveReminder): Promise<void> {
  if (!isTauri()) return;
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('show_break', { active });
}

export async function showReminder(active: ActiveReminder): Promise<void> {
  if (!isTauri()) return;
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('show_reminder', { active });
}

export async function closeOverlays(): Promise<void> {
  if (!isTauri()) return;
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('close_overlays');
}

export async function sendOverlayAction(
  sessionId: string,
  action: 'snooze' | 'skip' | 'done',
  source: 'break' | 'overlay',
): Promise<void> {
  if (!isTauri()) return;
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('overlay_action', { sessionId, action, source });
}

export async function setTrayState(state: TrayState): Promise<void> {
  if (!isTauri()) return;
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('set_tray_state', { ...state }).catch(() => undefined);
}

export async function setAutostart(enabled: boolean): Promise<boolean> {
  if (!isTauri()) return enabled;
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<boolean>('set_autostart', { enabled });
}

export async function getAutostart(): Promise<boolean> {
  if (!isTauri()) return true;
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<boolean>('autostart_enabled');
}

export async function setHotkey(hotkey: string): Promise<boolean> {
  if (!isTauri()) return true;
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<boolean>('set_hotkey', { hotkey });
}

export async function listRunningApps(): Promise<RunningApp[]> {
  if (!isTauri()) {
    return [
      { exe: 'FlightSimulator2024.exe', title: 'Microsoft Flight Simulator 2024' },
      { exe: 'Lightroom.exe', title: 'Adobe Lightroom Classic' },
      { exe: 'AffinityPhoto2.exe', title: 'Affinity Photo 2' },
      { exe: 'NINA.exe', title: 'N.I.N.A. — Nighttime Imaging N Astronomy' },
      { exe: 'Code.exe', title: 'Visual Studio Code' },
    ];
  }
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<RunningApp[]>('running_apps');
}

export async function quickAction(action: 'pause' | 'resume' | 'dismiss', minutes: number | null = null): Promise<void> {
  if (!isTauri()) {
    if (action === 'dismiss') window.close();
    return;
  }
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('quick_action', { action, minutes });
}

export async function onTrayAction(handler: (payload: TrayAction) => void): Promise<() => void> {
  if (!isTauri()) return () => undefined;
  const { listen } = await import('@tauri-apps/api/event');
  const unlisten = await listen<TrayAction>('pause://tray', (event) => handler(event.payload));
  return unlisten;
}

export async function onOverlayAction(handler: (payload: OverlayAction) => void): Promise<() => void> {
  if (!isTauri()) return () => undefined;
  const { listen } = await import('@tauri-apps/api/event');
  const unlisten = await listen<OverlayAction>('pause://overlay-action', (event) => handler(event.payload));
  return unlisten;
}

export async function onSystemTick(handler: (snapshot: SystemSnapshot) => void): Promise<() => void> {
  if (!isTauri()) {
    const timer = setInterval(() => {
      handler({
        ...EMPTY_SYSTEM,
        idleSeconds: 0,
        foregroundExe: 'chrome.exe',
        foregroundTitle: 'Pause preview',
      });
    }, 1000);
    return () => clearInterval(timer);
  }
  const { listen } = await import('@tauri-apps/api/event');
  const { invoke } = await import('@tauri-apps/api/core');
  const unlisten = await listen<SystemSnapshot>('pause://tick', (event) => handler(event.payload));
  invoke<SystemSnapshot>('system_snapshot')
    .then((snapshot) => handler(snapshot))
    .catch(() => undefined);
  return unlisten;
}

export async function onNativeSettings(handler: () => void): Promise<() => void> {
  if (!isTauri()) return () => undefined;
  const { listen } = await import('@tauri-apps/api/event');
  return listen('pause://settings-changed', () => handler());
}

export async function onThemeMediaChange(handler: (dark: boolean) => void): Promise<() => void> {
  try {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const listener = (event: MediaQueryListEvent) => handler(event.matches);
    media.addEventListener('change', listener);
    return () => media.removeEventListener('change', listener);
  } catch {
    return () => undefined;
  }
}

export function mockSettings() {
  return DEFAULT_SETTINGS;
}
