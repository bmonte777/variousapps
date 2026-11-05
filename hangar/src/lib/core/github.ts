// A small GitHub REST client that works on any HTTP function: CapacitorHttp on Android,
// the Tauri HTTP plugin on Windows, plain fetch in Node tests.

export interface HttpResult {
  status: number;
  ok: boolean;
  headers: Record<string, string>;
  text: string;
}

export interface HttpOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  headers?: Record<string, string>;
  body?: string;
  timeoutMs?: number;
  noRedirect?: boolean;
}

export type HttpFn = (url: string, opts?: HttpOptions) => Promise<HttpResult>;

export const API = 'https://api.github.com';

export class GitHubError extends Error {
  status: number;
  path: string;
  constructor(status: number, message: string, path = '') {
    super(message);
    this.status = status;
    this.path = path;
  }
}

export interface RateInfo {
  remaining: number | null;
  limit: number | null;
  resetAt: number | null;
  tokenExpires: string | null; // ISO, from github-authentication-token-expiration
  scopes: string | null; // classic tokens only
}

/** "2026-12-01 10:00:00 UTC" / "2026-12-01 10:00:00 +0000" → ISO */
export function parseExpiryHeader(v: string | undefined | null): string | null {
  if (!v) return null;
  const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(?::\d{2})?)\s*(UTC|Z|[+-]\d{2}:?\d{2})?/.exec(v.trim());
  if (!m) return null;
  let tz = m[3] || 'Z';
  if (tz === 'UTC') tz = 'Z';
  else if (/^[+-]\d{4}$/.test(tz)) tz = tz.slice(0, 3) + ':' + tz.slice(3);
  const d = new Date(`${m[1]}T${m[2].length === 5 ? m[2] + ':00' : m[2]}${tz}`);
  return isNaN(d.getTime()) ? null : d.toISOString();
}

export class GitHub {
  rate: RateInfo = { remaining: null, limit: null, resetAt: null, tokenExpires: null, scopes: null };
  calls = 0;

  private http: HttpFn;
  private token: string;
  private agent: string;

  constructor(http: HttpFn, token: string, agent = 'Hangar') {
    this.http = http;
    this.token = token;
    this.agent = agent;
  }

  get hasToken() {
    return !!this.token;
  }

  headers(extra: Record<string, string> = {}): Record<string, string> {
    return {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': this.agent,
      ...(this.token ? { Authorization: `Bearer ${this.token.trim()}` } : {}),
      ...extra,
    };
  }

  private note(h: Record<string, string>) {
    const n = (k: string) => (h[k] != null && h[k] !== '' ? Number(h[k]) : null);
    if (h['x-ratelimit-remaining'] != null) this.rate.remaining = n('x-ratelimit-remaining');
    if (h['x-ratelimit-limit'] != null) this.rate.limit = n('x-ratelimit-limit');
    if (h['x-ratelimit-reset'] != null) this.rate.resetAt = (n('x-ratelimit-reset') || 0) * 1000;
    const exp = parseExpiryHeader(h['github-authentication-token-expiration']);
    if (exp) this.rate.tokenExpires = exp;
    if (h['x-oauth-scopes'] != null) this.rate.scopes = h['x-oauth-scopes'];
  }

  async request(path: string, opts: HttpOptions = {}): Promise<HttpResult> {
    const url = path.startsWith('http') ? path : API + path;
    this.calls++;
    const res = await this.http(url, { ...opts, headers: { ...this.headers(), ...(opts.headers || {}) } });
    this.note(res.headers);
    if (!res.ok && !(opts.noRedirect && res.status >= 300 && res.status < 400)) {
      let msg = `HTTP ${res.status}`;
      try {
        msg = (JSON.parse(res.text) as { message?: string }).message || msg;
      } catch {
        /* not JSON */
      }
      throw new GitHubError(res.status, msg, path);
    }
    return res;
  }

  async json<T>(path: string, opts: HttpOptions = {}): Promise<T> {
    const res = await this.request(path, opts);
    return (res.text ? JSON.parse(res.text) : null) as T;
  }

  /** Follows Link: rel="next" up to `max` pages. Works for plain arrays and {total_count, <key>: [...]}. */
  async all<T>(path: string, key?: string, max = 10): Promise<T[]> {
    const out: T[] = [];
    let next: string | null = path + (path.includes('?') ? '&' : '?') + 'per_page=100';
    for (let i = 0; next && i < max; i++) {
      const res = await this.request(next);
      const j = JSON.parse(res.text);
      const list = (key ? j[key] : j) as T[];
      out.push(...(list || []));
      const link = res.headers['link'] || '';
      const m = /<([^>]+)>;\s*rel="next"/.exec(link);
      next = m ? m[1] : null;
    }
    return out;
  }

  /** Raw file text from a repo (contents API, works for private repos). null when missing. */
  async fileText(repo: string, path: string, ref?: string): Promise<string | null> {
    try {
      const q = ref ? `?ref=${encodeURIComponent(ref)}` : '';
      const res = await this.request(`/repos/${repo}/contents/${path.split('/').map(encodeURIComponent).join('/')}${q}`, {
        headers: { Accept: 'application/vnd.github.raw+json' },
      });
      return res.text;
    } catch (e) {
      if (e instanceof GitHubError && e.status === 404) return null;
      throw e;
    }
  }

  /** A private release asset → short-lived signed link (Accept: octet-stream, redirect not followed). */
  async assetLink(assetApiUrl: string): Promise<string> {
    const res = await this.request(assetApiUrl, { headers: { Accept: 'application/octet-stream' }, noRedirect: true });
    const loc = res.headers['location'];
    if (res.status >= 300 && res.status < 400 && loc) return loc;
    throw new GitHubError(res.status, 'GitHub did not hand out a download link', assetApiUrl);
  }
}
