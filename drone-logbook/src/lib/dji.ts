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
    headers: { 'Content-Type': 'application/json', 'Api-Key': apiKey.trim() },
    body: JSON.stringify(request),
    timeoutMs: 30000,
  });
  if (res.status === 403 || res.status === 401) throw new DjiKeyError('DJI refused the key. Check it in Settings → DJI key (it is the SDK key of your Open API app).');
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

/** Quick check of the key with an empty request — DJI answers 403 for a bad key. */
export async function testKey(apiKey: string): Promise<string> {
  try {
    const res = await http(DJI_KEYCHAINS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Api-Key': apiKey.trim() },
      body: JSON.stringify({ version: 1, department: 3, keychainsArray: [] }),
      timeoutMs: 20000,
    });
    if (res.status === 403 || res.status === 401) return 'DJI refused this key.';
    if (res.ok) return 'DJI accepted the key.';
    return `DJI answered ${res.status} — the key may still be fine; import a flight to be sure.`;
  } catch (e) {
    return `Could not reach DJI: ${(e as Error).message}`;
  }
}
