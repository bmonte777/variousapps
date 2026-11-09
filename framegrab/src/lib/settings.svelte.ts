// User settings, kept in localStorage (all Framegrab windows share it).

import { platform } from './platform';
import type { ThemeId } from './themes';

export type ExportFormat = 'png' | 'jpg' | 'webp' | 'pdf';
export type CaptureModeSetting = 'region' | 'full' | 'all';
export type SoundSetting = 'none' | 'system' | 'both';
export type VideoFormat = 'mp4' | 'gif';

export interface Settings {
  theme: ThemeId;
  mode: 'auto' | 'day' | 'night';
  /** After a capture: open the area picker / editor, or save straight away. */
  afterCapture: 'edit' | 'save';
  /** Windows instant save: also put the picture on the clipboard. */
  copyOnSave: boolean;
  /** Area picker: wait for a Done tap (Android default) or capture as soon as the drag ends. */
  pickerConfirm: boolean;
  showLoupe: boolean;
  showBubble: boolean;
  bubbleSize: number;
  bubbleOpacity: number;
  bubbleDelay: number;
  bubbleClick: CaptureModeSetting;
  trayClick: CaptureModeSetting;
  closeToTray: boolean;
  exportFormat: ExportFormat;
  quality: number;
  scale: number;
  exportDir: string;
  nameTemplate: string;
  /** Home screen: taking screenshots or recording video. */
  homeMode: 'shot' | 'video';
  recFps: 30 | 60;
  /** Largest short side while recording; 0 keeps the screen size. */
  recMaxShort: number;
  recSound: SoundSetting;
  recCountdown: boolean;
  recCursor: boolean;
  recClicks: boolean;
  recHideBubble: boolean;
  videoFormat: VideoFormat;
  videoMaxShort: number;
  gifWidth: number;
  gifFps: number;
  // editor memory
  color: string;
  width: number;
  textSize: number;
  fill: boolean;
}

const KEY = 'framegrab.settings.v1';

export const DEFAULTS: Settings = {
  theme: 'contact',
  mode: 'auto',
  afterCapture: 'edit',
  copyOnSave: true,
  pickerConfirm: platform === 'android',
  showLoupe: true,
  showBubble: true,
  bubbleSize: platform === 'android' ? 52 : 60,
  bubbleOpacity: 0.9,
  bubbleDelay: 0,
  bubbleClick: 'region',
  trayClick: 'region',
  closeToTray: true,
  exportFormat: 'png',
  quality: 0.9,
  scale: 1,
  exportDir: '',
  nameTemplate: 'Framegrab {date} at {time}',
  homeMode: 'shot',
  recFps: 30,
  recMaxShort: 1080,
  recSound: 'none',
  recCountdown: true,
  recCursor: true,
  recClicks: false,
  recHideBubble: false,
  videoFormat: 'mp4',
  videoMaxShort: 0,
  gifWidth: 720,
  gifFps: 15,
  color: '#E5322D',
  width: 0,
  textSize: 0,
  fill: false,
};

function load(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...DEFAULTS, ...JSON.parse(raw) };
  } catch {
    /* storage unavailable */
  }
  return { ...DEFAULTS };
}

export const settings: Settings = $state(load());

export function saveSettings() {
  try {
    localStorage.setItem(KEY, JSON.stringify($state.snapshot(settings)));
  } catch {
    /* ignore */
  }
}

/** Re-read after another window changed it (storage event). */
export function reloadSettings() {
  Object.assign(settings, load());
}

export function fileName(tpl: string, ext: string, when = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  const date = `${when.getFullYear()}-${p(when.getMonth() + 1)}-${p(when.getDate())}`;
  const time = `${p(when.getHours())}.${p(when.getMinutes())}.${p(when.getSeconds())}`;
  const base = (tpl || DEFAULTS.nameTemplate).replace(/\{date\}/g, date).replace(/\{time\}/g, time).replace(/[\\/:*?"<>|]/g, '-').trim();
  return `${base || 'Framegrab'}.${ext}`;
}

/** Capture ids are "YYYYMMDD-HHMMSS-mmm" in local time. */
export function idDate(id: string): Date {
  const m = /^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})/.exec(id);
  if (!m) return new Date();
  return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
}
