import { describe, expect, it } from "vitest";
import { encryptPayload, vapidAuthorization } from "@/lib/notify/webpush";
import { b64url, fromB64url } from "@/lib/auth/crypto";

async function hkdf(salt: Uint8Array<ArrayBuffer>, ikm: Uint8Array<ArrayBuffer>, info: Uint8Array<ArrayBuffer>, len: number) {
  const k = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, k, len * 8));
}

describe("web push (RFC 8291)", () => {
  it("encrypts a payload the user agent can decrypt", async () => {
    // User agent (browser) side keys.
    const ua = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair;
    const uaPub = new Uint8Array((await crypto.subtle.exportKey("raw", ua.publicKey)) as ArrayBuffer);
    const auth = crypto.getRandomValues(new Uint8Array(16));
    const body = await encryptPayload({ p256dh: b64url(uaPub), auth: b64url(auth) }, new TextEncoder().encode('{"title":"hi"}'));

    // Decrypt as the browser would.
    const salt = body.slice(0, 16);
    const rs = new DataView(body.buffer).getUint32(16);
    const idlen = body[20]!;
    const asPub = body.slice(21, 21 + idlen);
    const ct = body.slice(21 + idlen);
    expect(rs).toBe(4096);
    expect(idlen).toBe(65);
    const asKey = await crypto.subtle.importKey("raw", asPub, { name: "ECDH", namedCurve: "P-256" }, false, []);
    const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: asKey }, ua.privateKey, 256));
    const enc = new TextEncoder();
    const info = new Uint8Array([...enc.encode("WebPush: info\0"), ...uaPub, ...asPub]);
    const ikm = await hkdf(auth, ecdh, info, 32);
    const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
    const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
    const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["decrypt"]);
    const pt = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: nonce }, key, ct));
    expect(pt.at(-1)).toBe(2);
    expect(new TextDecoder().decode(pt.slice(0, -1))).toBe('{"title":"hi"}');
  });

  it("signs a verifiable VAPID JWT", async () => {
    const kp = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
    const jwk = await crypto.subtle.exportKey("jwk", kp.privateKey);
    const pub = new Uint8Array((await crypto.subtle.exportKey("raw", kp.publicKey)) as ArrayBuffer);
    const header = await vapidAuthorization("https://push.example.com/abc", { publicKey: b64url(pub), privateKey: jwk.d!, subject: "mailto:a@b.c" }, 1000);
    const m = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(header)!;
    const claims = JSON.parse(new TextDecoder().decode(fromB64url(m[2]!)));
    expect(claims).toMatchObject({ aud: "https://push.example.com", exp: 1000 + 43200, sub: "mailto:a@b.c" });
    const ok = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, kp.publicKey, fromB64url(m[3]!), new TextEncoder().encode(`${m[1]}.${m[2]}`));
    expect(ok).toBe(true);
  });
});
