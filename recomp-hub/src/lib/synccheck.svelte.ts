// Settings › Sync: Connect (find the three Gists, create any that are missing), the Gist checks,
// and the last results (on this device). The only write is creating a missing, empty Gist.

import { analyseGist, APP_NAME, cleanId, findGists, GIST_KINDS, idProblem, newGistFor, statusKey, tokenProblem, type CheckResult, type GistKind, type Msg } from './gistcheck';
import { createGist, getGist, GitHubError, listMyGists, rawFile, whoAmI } from './github';
import { isOnline } from './platform';
import { saveSettings, settings } from './settings.svelte';

const KEY = 'recomphub.synccheck.v1';

export interface GistState {
  busy: boolean;
  result: CheckResult | null;
  error: Msg | null;
}

function load(): Record<GistKind, GistState> {
  const empty = (): GistState => ({ busy: false, result: null, error: null });
  const out = { shiftclock: empty(), kettle: empty(), lucidfield: empty() };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || '{}') as Partial<Record<GistKind, CheckResult>>;
    for (const k of GIST_KINDS) if (saved[k]) out[k].result = saved[k]!;
  } catch {
    /* ignore */
  }
  return out;
}

export const gistState: Record<GistKind, GistState> = $state(load());
export const tokenState = $state<{ busy: boolean; msgs: Msg[]; ok: boolean | null }>({ busy: false, msgs: [], ok: null });
export const findState = $state<{ busy: boolean; msgs: Msg[] }>({ busy: false, msgs: [] });
export const connectState = $state<{ busy: boolean; msgs: Msg[]; ok: boolean | null }>({ busy: false, msgs: [], ok: null });

/**
 * One tap: checks the token, finds the ShiftClock, Kettle and LucidField Gists on the account
 * (by their files; LucidField by its "LucidField sync" description too), creates any app's Gist
 * that does not exist yet, fills in the IDs and checks all three. Existing Gists are only read.
 */
export async function connect() {
  const prob = tokenProblem(settings.githubToken);
  if (prob) {
    connectState.msgs = [{ key: prob }];
    connectState.ok = false;
    return;
  }
  connectState.busy = true;
  connectState.msgs = [];
  connectState.ok = null;
  try {
    const token = settings.githubToken.trim();
    const me = await whoAmI(token);
    const msgs: Msg[] = [{ key: 'ok.signedIn', vars: { login: me.login } }];
    if (me.scopes && token.startsWith('ghp_') && !me.scopes.includes('gist')) {
      connectState.msgs = [...msgs, { key: 'warn.noGistScope' }];
      connectState.ok = false;
      return;
    }
    const found = findGists(await listMyGists(token));
    for (const k of GIST_KINDS) {
      let id = found[k];
      if (!id) {
        const g = newGistFor(k);
        id = (await createGist(g.description, g.files, token)).id;
        msgs.push({ key: 'connect.created', vars: { app: APP_NAME[k] } });
      }
      settings.gists[k] = id;
    }
    saveSettings();
    await Promise.all(GIST_KINDS.map((k) => checkGist(k)));
    msgs.push({ key: 'connect.done' });
    connectState.msgs = msgs;
    connectState.ok = GIST_KINDS.every((k) => gistState[k].result && gistState[k].result!.state !== 'error');
    // first sync right away: it always pulls first, and a device with no data of its own only pulls
    if (connectState.ok) void import('./syncrun').then((m) => m.syncAll());
  } catch (e) {
    connectState.msgs = [errMsg(e)];
    connectState.ok = false;
  } finally {
    connectState.busy = false;
  }
}

function persist() {
  try {
    const out: Partial<Record<GistKind, CheckResult>> = {};
    for (const k of GIST_KINDS) if (gistState[k].result) out[k] = $state.snapshot(gistState[k].result) as CheckResult;
    localStorage.setItem(KEY, JSON.stringify(out));
  } catch {
    /* ignore */
  }
}

function errMsg(e: unknown): Msg {
  if (!isOnline()) return { key: 'err.offline' };
  if (e instanceof GitHubError) return { key: statusKey(e.status), vars: { msg: e.message } };
  return { key: 'err.other', vars: { msg: (e as Error)?.message || String(e) } };
}

export async function checkToken() {
  const prob = tokenProblem(settings.githubToken);
  if (prob) {
    tokenState.msgs = [{ key: prob }];
    tokenState.ok = false;
    return;
  }
  tokenState.busy = true;
  try {
    const me = await whoAmI(settings.githubToken);
    const msgs: Msg[] = [{ key: 'ok.signedIn', vars: { login: me.login } }];
    // classic tokens list their scopes; fine-grained ones don't
    if (me.scopes && settings.githubToken.trim().startsWith('ghp_') && !me.scopes.includes('gist')) msgs.push({ key: 'warn.noGistScope' });
    tokenState.msgs = msgs;
    tokenState.ok = msgs.length === 1;
  } catch (e) {
    tokenState.msgs = [errMsg(e)];
    tokenState.ok = false;
  } finally {
    tokenState.busy = false;
  }
}

export async function checkGist(kind: GistKind) {
  const st = gistState[kind];
  const id = cleanId(settings.gists[kind]);
  if (id !== settings.gists[kind]) {
    settings.gists[kind] = id;
    saveSettings();
  }
  const prob = tokenProblem(settings.githubToken) || idProblem(id);
  if (prob) {
    st.error = { key: prob };
    st.result = null;
    persist();
    return;
  }
  st.busy = true;
  st.error = null;
  try {
    const gist = await getGist(id, settings.githubToken);
    // GitHub cuts big files out of the listing: fetch the ones the check reads, by GET
    const fullText: Record<string, string> = {};
    for (const name of ['lucidfield-sync.json', 'shiftclock-roster.json']) {
      const f = gist.files[name];
      if (f?.truncated) {
        const txt = await rawFile(f, settings.githubToken).catch(() => null);
        if (txt != null) fullText[name] = txt;
      }
    }
    st.result = analyseGist(kind, gist, fullText);
  } catch (e) {
    st.error = errMsg(e);
    st.result = null;
  } finally {
    st.busy = false;
    persist();
  }
}

export async function checkAll() {
  await checkToken();
  await Promise.all(GIST_KINDS.filter((k) => settings.gists[k].trim()).map((k) => checkGist(k)));
}

export async function findMine() {
  const prob = tokenProblem(settings.githubToken);
  if (prob) {
    findState.msgs = [{ key: prob }];
    return;
  }
  findState.busy = true;
  try {
    const found = findGists(await listMyGists(settings.githubToken));
    const msgs: Msg[] = [];
    const n = Object.keys(found).length;
    msgs.push(n ? { key: 'find.found', vars: { n } } : { key: 'find.none' });
    for (const k of GIST_KINDS) {
      const id = found[k];
      if (!id) continue;
      if (!settings.gists[k].trim()) settings.gists[k] = id;
      else if (settings.gists[k].trim() !== id) msgs.push({ key: 'find.differs', vars: { app: APP_NAME[k], id } });
    }
    saveSettings();
    findState.msgs = msgs;
    await Promise.all(GIST_KINDS.filter((k) => settings.gists[k].trim()).map((k) => checkGist(k)));
  } catch (e) {
    findState.msgs = [errMsg(e)];
  } finally {
    findState.busy = false;
  }
}

/** Summary for the Today screen: 'none' until something was checked. */
export function overall(): 'none' | 'ok' | 'warn' | 'error' {
  const rs = GIST_KINDS.map((k) => gistState[k]);
  if (rs.every((r) => !r.result && !r.error)) return 'none';
  if (rs.some((r) => r.error || r.result?.state === 'error')) return 'error';
  if (rs.some((r) => r.result?.state === 'warn') || rs.some((r) => !r.result)) return 'warn';
  return 'ok';
}
