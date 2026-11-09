import { fail, safe, sel, type Tool } from './util';

const G = 'Colour and text';
const MORSE: Record<string, string> = { A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..', J: '.---', K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.', S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..', '0': '-----', '1': '.----', '2': '..---', '3': '...--', '4': '....-', '5': '.....', '6': '-....', '7': '--...', '8': '---..', '9': '----.', '.': '.-.-.-', ',': '--..--', '?': '..--..', '/': '-..-.', '-': '-....-', '(': '-.--.', ')': '-.--.-', ':': '---...', '=': '-...-', '@': '.--.-.', '!': '-.-.--' };
const MORSE_INV = Object.fromEntries(Object.entries(MORSE).map(([k, v]) => [v, k]));
const NATO: Record<string, string> = { A: 'Alfa', B: 'Bravo', C: 'Charlie', D: 'Delta', E: 'Echo', F: 'Foxtrot', G: 'Golf', H: 'Hotel', I: 'India', J: 'Juliett', K: 'Kilo', L: 'Lima', M: 'Mike', N: 'November', O: 'Oscar', P: 'Papa', Q: 'Quebec', R: 'Romeo', S: 'Sierra', T: 'Tango', U: 'Uniform', V: 'Victor', W: 'Whiskey', X: 'X-ray', Y: 'Yankee', Z: 'Zulu', '0': 'Zero', '1': 'One', '2': 'Two', '3': 'Three', '4': 'Four', '5': 'Five', '6': 'Six', '7': 'Seven', '8': 'Eight', '9': 'Niner' };

const enc = new TextEncoder();
const dec = new TextDecoder('utf-8', { fatal: true });
const bytesHex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join(' ').toUpperCase();
function b64(b: Uint8Array): string { let s = ''; b.forEach((x) => (s += String.fromCharCode(x))); return btoa(s); }
function unb64(t: string): Uint8Array {
  const s = atob(t.trim().replace(/-/g, '+').replace(/_/g, '/').replace(/\s/g, ''));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}
function unhex(t: string): Uint8Array {
  const h = t.replace(/0x|[\s,:-]/gi, '');
  if (!/^[0-9a-f]*$/i.test(h) || h.length % 2) return fail('Hex bytes need an even number of 0–9 / A–F digits.');
  return Uint8Array.from(h.match(/../g) ?? [], (x) => parseInt(x, 16));
}
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
function unesc(s: string) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (_m, e: string) => {
    if (e[0] === '#') return String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    return ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' } as Record<string, string>)[e.toLowerCase()];
  });
}

export const textTools: Tool[] = [
  {
    id: 'encode', name: 'Text encodings', group: G, blurb: 'Text ↔ Unicode code points, UTF-8 and UTF-16 bytes, binary, Base64, URL and HTML entities.',
    fields: [
      { id: 'mode', label: 'Input is', kind: 'select', default: 'text', options: sel(['text', 'Plain text'], ['hex', 'Hex bytes (UTF-8)'], ['b64', 'Base64'], ['url', 'URL-encoded'], ['html', 'HTML entities'], ['cp', 'Code points (U+0041 …)'], ['bin', 'Binary bytes']) },
      { id: 'text', label: 'Input', kind: 'text', default: 'Olá, mundo ✓' },
    ],
    run: safe((v) => {
      let s: string;
      try {
        switch (v.mode) {
          case 'hex': s = dec.decode(unhex(v.text)); break;
          case 'b64': s = dec.decode(unb64(v.text)); break;
          case 'url': s = decodeURIComponent(v.text.replace(/\+/g, ' ')); break;
          case 'html': s = unesc(v.text); break;
          case 'cp': s = [...v.text.matchAll(/(?:U\+|0x|\\u)?\{?([0-9a-f]{2,6})\}?/gi)].map((m) => String.fromCodePoint(parseInt(m[1], 16))).join(''); break;
          case 'bin': s = dec.decode(Uint8Array.from(v.text.trim().split(/\s+/), (b) => { if (!/^[01]{1,8}$/.test(b)) fail('Binary bytes are groups of 0 and 1, up to 8 digits.'); return parseInt(b, 2); })); break;
          default: s = v.text;
        }
      } catch (e) { if (e instanceof Error && !(e.name === 'TypeError' || e.name === 'URIError' || e.name === 'InvalidCharacterError')) throw e; return fail('That is not valid for this encoding.'); }
      const u8 = enc.encode(s);
      const u16: string[] = []; for (let i = 0; i < s.length; i++) u16.push(s.charCodeAt(i).toString(16).padStart(4, '0').toUpperCase());
      return [
        { label: 'Text', value: s }, { label: 'Characters / bytes', value: `${[...s].length} characters, ${u8.length} bytes in UTF-8` },
        { label: 'Code points', value: [...s].map((c) => 'U+' + c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')).join(' ') },
        { label: 'UTF-8 hex', value: bytesHex(u8) }, { label: 'UTF-16 hex', value: u16.join(' ') },
        { label: 'Binary (UTF-8)', value: [...u8].map((b) => b.toString(2).padStart(8, '0')).join(' ') },
        { label: 'Base64', value: b64(u8) }, { label: 'URL-encoded', value: encodeURIComponent(s) }, { label: 'HTML entities', value: esc(s) + (/[^\x00-\x7f]/.test(s) ? '   /   ' + [...s].map((c) => (c.codePointAt(0)! > 127 ? `&#${c.codePointAt(0)};` : esc(c))).join('') : '') },
      ];
    }),
  },
  {
    id: 'morse', name: 'Morse and NATO', group: G, blurb: 'Text to Morse code and the NATO spelling alphabet; Morse back to text.',
    fields: [{ id: 'text', label: 'Text or Morse', kind: 'text', default: 'SOS 73', hint: 'Morse: dots and dashes, letters separated by spaces, words by /' }],
    run: safe((v) => {
      const t = v.text.trim();
      if (/^[.\-\s/|]+$/.test(t) && /[.-]/.test(t)) {
        const text = t.split(/\s*[/|]\s*|\s{3,}/).map((w) => w.split(/\s+/).map((c) => MORSE_INV[c] ?? '?').join('')).join(' ');
        return [{ label: 'Text', value: text }];
      }
      const up = t.toUpperCase();
      return [
        { label: 'Morse', value: [...up].map((c) => (c === ' ' ? '/' : MORSE[c] ?? '?')).join(' ') },
        { label: 'NATO spelling', value: [...up].filter((c) => c !== ' ').map((c) => NATO[c] ?? c).join(' · ') },
      ];
    }),
  },
];
