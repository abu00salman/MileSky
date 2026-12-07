// Generates a VAPID key pair for Web Push (P-256). Usage: node scripts/gen-vapid.mjs
// Then: wrangler secret put VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY (and VAPID_SUBJECT=mailto:you@domain)
const b64url = (buf) => Buffer.from(buf).toString("base64url");
const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
const pub = await crypto.subtle.exportKey("raw", kp.publicKey);
const jwk = await crypto.subtle.exportKey("jwk", kp.privateKey);
console.log(`VAPID_PUBLIC_KEY=${b64url(pub)}`);
console.log(`VAPID_PRIVATE_KEY=${jwk.d}`);
