// Web push: notifications that arrive when Morgana is closed. The words are encrypted for that one phone (RFC 8291), so the
// phone maker's push service carries them without being able to read them.
export interface Phone { endpoint: string; p256dh: string; auth: string }
export interface Notice { title: string; text: string; space?: string; open?: string }
export interface Keys { pub: string; priv: JsonWebKey }

const enc = new TextEncoder(), b64u = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b as ArrayBuffer))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), un = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const join = (...a: Uint8Array[]) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
const EC = { name: 'ECDSA', namedCurve: 'P-256' }, DH = { name: 'ECDH', namedCurve: 'P-256' };

export async function newKeys(): Promise<Keys> { const k = await crypto.subtle.generateKey(EC, true, ['sign', 'verify']) as CryptoKeyPair; return { pub: b64u(await crypto.subtle.exportKey('raw', k.publicKey) as ArrayBuffer), priv: await crypto.subtle.exportKey('jwk', k.privateKey) as JsonWebKey }; }

async function derive(salt: Uint8Array, secret: Uint8Array, info: Uint8Array, bytes: number): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']); return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, bytes * 8));
}
export async function seal(to: Phone, words: string): Promise<Uint8Array> {
  const theirs = un(to.p256dh), me = await crypto.subtle.generateKey(DH, true, ['deriveBits']) as CryptoKeyPair, mine = new Uint8Array(await crypto.subtle.exportKey('raw', me.publicKey) as ArrayBuffer), key = await crypto.subtle.importKey('raw', theirs, DH, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: key } as unknown as SubtleCryptoDeriveKeyAlgorithm, me.privateKey, 256)), salt = crypto.getRandomValues(new Uint8Array(16));
  const ikm = await derive(un(to.auth), shared, join(enc.encode('WebPush: info\0'), theirs, mine), 32), cek = await derive(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16), nonce = await derive(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']), join(enc.encode(words), new Uint8Array([2]))));
  return join(salt, new Uint8Array([0, 0, 16, 0, mine.length]), mine, body);
}
/** False if that phone is gone and should be forgotten. */
export async function push(to: Phone, n: Notice, k: Keys): Promise<boolean> {
  const head = b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' }))) + '.' + b64u(enc.encode(JSON.stringify({ aud: new URL(to.endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'https://morgana-os.workers.dev' })));
  const sig = b64u(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, await crypto.subtle.importKey('jwk', k.priv, EC, false, ['sign']), enc.encode(head)));
  const r = await fetch(to.endpoint, { method: 'POST', headers: { authorization: `vapid t=${head}.${sig}, k=${k.pub}`, 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: '86400', urgency: 'high' }, body: await seal(to, JSON.stringify(n)), signal: AbortSignal.timeout(10_000) });
  return r.status !== 404 && r.status !== 410;
}
/** Only the push services phones really use, so nobody can point us somewhere else. */
export const isPushService = (u: string) => { try { const x = new URL(u); return x.protocol === 'https:' && /(^|\.)(fcm\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/.test(x.hostname); } catch { return false; } };
