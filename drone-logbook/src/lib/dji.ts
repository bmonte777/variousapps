import { http } from './platform';

// Flow from the dji-log-parser README (v0.5.7):
//   1. new DJILog(bytes) — version and details are readable without decryption.
//   2. version >= 13: build the keychains request (parser.keychainsRequest()) and POST it to
//      DJI's Open API with the "Api-Key" header (the SDK key of your DJI developer app).
//   3. parser.frames(keychains) decrypts the records. Keychains are stored with the log,
//      so the flight can be decoded again later with no internet.
// The DJI endpoint does not send CORS headers, so the request goes through native HTTP.

export const DJI_KEYCHAINS_URL = 'https://dev.dji.com/openapi/v1/flight-records/keychains';

export class DjiKeyError extends Error {}

export async function fetchKeychains(request: unknown, apiKey: string): Promise<unknown> {
  if (!apiKey.trim()) throw new DjiKeyError('Add your DJI developer key in Settings → DJI key.');
  const res = await http(DJI_KEYCHAINS_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Api-Key': apiKey.replace(/\s+/g, '') },
    body: JSON.stringify(request),
    timeoutMs: 30000,
  });
  if (res.status === 403 || res.status === 401) throw new DjiKeyError('DJI refused the key. Check it in Settings → DJI key (the App Key of your activated Open API app).');
  if (!res.ok) throw new Error(`DJI keychain service answered ${res.status}`);
  let j: { data?: unknown; result?: { code: number; msg: string } };
  try {
    j = res.json();
  } catch {
    throw new Error('DJI keychain service sent an unreadable answer');
  }
  if (j.result && j.result.code !== 0) {
    const msg = j.result.msg || `code ${j.result.code}`;
    if (/key|auth|permission/i.test(msg)) throw new DjiKeyError(`DJI: ${msg}`);
    throw new Error(`DJI: ${msg}`);
  }
  if (!j.data) throw new Error('DJI returned no keychains for this log');
  return j.data;
}

/** Check the key against DJI. A key DJI does not know gets 403 "invalid open_api app_key". */
export async function testKey(apiKey: string): Promise<string> {
  const key = apiKey.replace(/\s+/g, '');
  try {
    const res = await http(DJI_KEYCHAINS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Api-Key': key },
      body: JSON.stringify({ version: 1, department: 3, keychainsArray: [] }),
      timeoutMs: 20000,
    });
    let msg = '';
    try {
      msg = res.json<{ result?: { msg?: string } }>().result?.msg || '';
    } catch {
      /* not JSON */
    }
    if ((res.status === 403 || res.status === 401) && !msg) {
      return `DJI blocked the request before checking the key (HTTP ${res.status}, empty answer). Update Drone Logbook to the latest build.`;
    }
    if (res.status === 403 || res.status === 401 || /app_key/i.test(msg)) {
      return `DJI refused this key${msg ? ` (DJI says: "${msg}")` : ''}. It must be the App Key of an activated app of type "Open API".`;
    }
    if (res.ok) return 'DJI accepted the key.';
    return `DJI answered ${res.status}${msg ? ` ("${msg}")` : ''} — the key is probably fine; import a flight to be sure.`;
  } catch (e) {
    return `Could not reach DJI: ${(e as Error).message}`;
  }
}
