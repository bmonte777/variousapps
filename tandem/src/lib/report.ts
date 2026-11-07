// The window's half of the connection report: WebView2 version, video decoding support and
// graphics card, plus the state of open tabs.
import { api, writeClipboard } from './api';
import { app, deviceName } from './state.svelte';

async function decoderSupport(codec: string, width: number, height: number, accel: HardwareAcceleration) {
  if (typeof VideoDecoder === 'undefined') return 'no VideoDecoder';
  try {
    const r = await VideoDecoder.isConfigSupported({ codec, codedWidth: width, codedHeight: height, hardwareAcceleration: accel, optimizeForLatency: true });
    return r.supported ? 'yes' : 'no';
  } catch (e) {
    return `error: ${e}`;
  }
}

function gpu(): string {
  try {
    const gl = document.createElement('canvas').getContext('webgl');
    if (!gl) return 'WebGL unavailable';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return ext ? `${gl.getParameter(ext.UNMASKED_VENDOR_WEBGL)} · ${gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)}` : String(gl.getParameter(gl.RENDERER));
  } catch (e) {
    return `unknown (${e})`;
  }
}

export async function windowInfo(): Promise<string> {
  const lines = [`User agent: ${navigator.userAgent}`, `Graphics: ${gpu()}`, `Screen: ${screen.width}×${screen.height} @${devicePixelRatio}x`];
  for (const [codec, w, h] of [
    ['avc1.640028', 1920, 1080],
    ['avc1.640033', 3200, 2136],
    ['avc1.42E01F', 1280, 720],
  ] as const) {
    lines.push(`H.264 ${codec} ${w}×${h}: hardware ${await decoderSupport(codec, w, h, 'prefer-hardware')}, software ${await decoderSupport(codec, w, h, 'prefer-software')}`);
  }
  lines.push(`Audio decoder: ${typeof AudioDecoder === 'undefined' ? 'no' : 'yes'}`);
  for (const t of app.tabs) {
    const s = t.session;
    lines.push(`Tab ${deviceName(t.serial)} (${t.serial}): view ${t.view}, mirroring ${s ? `${s.state} — ${s.message || 'ok'}, ${s.frame.width}×${s.frame.height}, ${s.fps} fps` : 'off'}`);
  }
  return lines.join('\n');
}

/** Build the report, copy it to the clipboard and return it. */
export async function copyReport(): Promise<string> {
  const text = await api.connectionReport(await windowInfo());
  await writeClipboard(text);
  return text;
}
