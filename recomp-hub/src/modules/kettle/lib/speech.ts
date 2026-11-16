// Voice cues. Android: the system text-to-speech engine (Capacitor plugin).
// Windows: Windows' own voices through the Web Speech API in WebView2.
// Recomp Hub: English or Portuguese (Portugal) voices, following the language chosen in Settings.

import { isAndroid } from './platform';
import { isPt } from '../../../lib/tr.svelte';
import { settings } from './settings.svelte';

const langRe = () => (isPt() ? /^pt/i : /^en/i);
const langTag = () => (isPt() ? 'pt-PT' : 'en-GB');

let androidTts: typeof import('@capacitor-community/text-to-speech').TextToSpeech | null = null;
let ctx: AudioContext | null = null;

async function tts() {
  if (!androidTts) androidTts = (await import('@capacitor-community/text-to-speech')).TextToSpeech;
  return androidTts;
}

export interface VoiceInfo {
  name: string;
  lang: string;
}

export async function voices(): Promise<VoiceInfo[]> {
  try {
    if (isAndroid) {
      const v = (await (await tts()).getSupportedVoices()).voices || [];
      return v.filter((x) => langRe().test(x.lang)).map((x) => ({ name: x.name, lang: x.lang }));
    }
    if (typeof speechSynthesis === 'undefined') return [];
    let list = speechSynthesis.getVoices();
    if (!list.length) {
      await new Promise((r) => setTimeout(r, 400));
      list = speechSynthesis.getVoices();
    }
    return list.filter((v) => langRe().test(v.lang)).map((v) => ({ name: v.name, lang: v.lang }));
  } catch {
    return [];
  }
}

/** Speak now, cutting off whatever is being said (counts must not lag behind the clock). */
export async function speak(text: string, opts: { force?: boolean } = {}) {
  if (!settings.voice && !opts.force) return;
  try {
    if (isAndroid) {
      const t = await tts();
      const all = settings.voiceName ? (await t.getSupportedVoices()).voices : [];
      const idx = all.findIndex((v) => v.name === settings.voiceName && langRe().test(v.lang));
      await t.stop().catch(() => {});
      await t.speak({ text, lang: langTag(), rate: settings.voiceRate || 1, pitch: 1, volume: 1, category: 'playback', queueStrategy: 0, ...(idx >= 0 ? { voice: idx } : {}) });
      return;
    }
    if (typeof speechSynthesis === 'undefined') return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const v = speechSynthesis.getVoices();
    const tag = langTag();
    u.voice = v.find((x) => x.name === settings.voiceName && langRe().test(x.lang)) || v.find((x) => x.lang.toLowerCase() === tag.toLowerCase() || x.lang.toLowerCase() === tag.toLowerCase().replace('-', '_')) || v.find((x) => langRe().test(x.lang)) || null;
    u.lang = u.voice?.lang || tag;
    u.rate = settings.voiceRate || 1;
    speechSynthesis.speak(u);
  } catch {
    /* voice is optional */
  }
}

export async function stopSpeaking() {
  try {
    if (isAndroid) await (await tts()).stop();
    else if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
  } catch {
    /* ignore */
  }
}

/** A short beep (start / last seconds). */
export function beep(freq = 880, ms = 120, vol = 0.25) {
  if (!settings.beeps) return;
  try {
    ctx ||= new AudioContext();
    if (ctx.state === 'suspended') ctx.resume();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = freq;
    o.type = 'sine';
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + ms / 1000);
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + ms / 1000 + 0.02);
  } catch {
    /* ignore */
  }
}

/** Unlocks audio on the first tap (browsers and WebViews need a user gesture). */
export function unlockAudio() {
  try {
    ctx ||= new AudioContext();
    if (ctx.state === 'suspended') ctx.resume();
  } catch {
    /* ignore */
  }
}
