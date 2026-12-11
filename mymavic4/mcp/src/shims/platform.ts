/** Stand-in for the app's src/lib/platform.ts: Node's fetch instead of Tauri's HTTP plugin. */
export const isTauri = true; // LiDAR and adb go through the Node versions in tauri-core.ts
export const isAndroid = false;
export const platformName = 'Claude';

export interface HttpOptions { method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'; headers?: Record<string, string>; body?: string; timeoutMs?: number; signal?: AbortSignal }
export interface HttpResult { status: number; ok: boolean; text: string; json<T = unknown>(): T }

const UA = 'MyMavic4/1.0 (personal drone mission planner; Claude extension)';

export async function http(url: string, opts: HttpOptions = {}): Promise<HttpResult> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), opts.timeoutMs ?? 45000);
  if (opts.signal) { if (opts.signal.aborted) ctl.abort(); else opts.signal.addEventListener('abort', () => ctl.abort(), { once: true }); }
  try {
    const res = await fetch(url, { method: opts.method ?? 'GET', headers: { 'User-Agent': UA, ...(opts.headers ?? {}) }, body: opts.body, signal: ctl.signal });
    const text = await res.text();
    return { status: res.status, ok: res.ok, text, json: <T,>() => JSON.parse(text) as T };
  } finally {
    clearTimeout(timer);
  }
}

export async function httpBytes(url: string): Promise<Uint8Array> {
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}
