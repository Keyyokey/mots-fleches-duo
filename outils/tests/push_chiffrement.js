// 12/12 : notifications « nouveau Mot du jour » — vérifie le chiffrement RFC 8291 et la signature VAPID de push.js
// en jouant le rôle d'un service de notifications (serveur https local) et d'un téléphone (clés ECDH du test).
// Usage : node outils/tests/push_chiffrement.js   (crée un certificat de test dans /tmp ; aucun accès réseau extérieur)
process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0"; process.env.PUSH_LOCAL = "1";
const crypto = require("crypto"), https = require("https"), fs = require("fs"), { execSync } = require("child_process");
let n = 0, ko = 0; const ok = (c, m) => { n++; if (!c) ko++; console.log((c ? "✅ " : "❌ ") + m); };
const b64u = b => Buffer.from(b).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""), deb = s => Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64");
(async () => {
  const dir = "/tmp/push-test"; fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(dir + "/c.pem")) execSync(`openssl req -x509 -newkey rsa:2048 -nodes -keyout ${dir}/k.pem -out ${dir}/c.pem -days 2 -subj /CN=localhost 2>/dev/null`);
  const KV = new Map(), redis = async c => { const [op, k, ...r] = c; if (op === "GET") return KV.get(k) ?? null; if (op === "SET") { if (r.includes("NX") && KV.has(k)) return null; KV.set(k, r[0]); return "OK"; }
    if (op === "HSET") { const h = KV.get(k) || new Map(); h.set(r[0], r[1]); KV.set(k, h); return 1; } if (op === "HDEL") { const h = KV.get(k); if (h) h.delete(r[0]); return 1; }
    if (op === "HGETALL") { const h = KV.get(k); return h ? [...h].flat() : []; } if (op === "HEXISTS") { const h = KV.get(k); return h && h.has(r[0]) ? 1 : 0; } return null; };
  const PUSH = require("../../push.js")(redis, () => "20261213", () => true);
  // le « téléphone »
  const ua = crypto.createECDH("prime256v1"); ua.generateKeys(); const auth = crypto.randomBytes(16);
  let recu = null;
  const srv = https.createServer({ key: fs.readFileSync(dir + "/k.pem"), cert: fs.readFileSync(dir + "/c.pem") }, (req, res) => { const ch = []; req.on("data", d => ch.push(d)); req.on("end", () => { recu = { h: req.headers, b: Buffer.concat(ch), path: req.url }; res.writeHead(201); res.end(); }); });
  await new Promise(r => srv.listen(0, r)); const port = srv.address().port;
  const sub = { endpoint: "https://localhost:" + port + "/push/abc", keys: { p256dh: b64u(ua.getPublicKey()), auth: b64u(auth) } };
  // abonnement par l'API
  let rep = null; const out = (c, o) => { rep = { c, o }; };
  await PUSH.api({ op: "cle" }, out); ok(rep.c === 200 && deb(rep.o.cle).length === 65, "clé publique VAPID (65 octets)"); const cle = rep.o.cle;
  await PUSH.api({ op: "abo", sub }, out); ok(rep.c === 200, "abonnement enregistré");
  await PUSH.api({ op: "abo", sub: { endpoint: "http://x/", keys: {} } }, out); ok(rep.c === 400, "abonnement invalide refusé");
  await PUSH.api({ op: "abo", sub: Object.assign({}, sub, { endpoint: "https://exemple.com/push" }) }, out); ok(rep.c === 400, "adresse qui n'est pas un service de notifications refusée");
  const r = await PUSH.tous({ titre: "Le nouveau Mot du jour est là !", texte: "Test", url: "/appli#motdujour" });
  ok(r.envoyes === 1 && recu, "le message part vers le service de notifications");
  ok(recu.h["content-encoding"] === "aes128gcm" && recu.h.ttl, "en-têtes Content-Encoding aes128gcm et TTL");
  // signature VAPID
  const m = /^vapid t=([^,]+), k=(.+)$/.exec(recu.h.authorization || ""); ok(m && m[2] === cle, "en-tête Authorization vapid avec la clé publique");
  const [h64, c64, s64] = m[1].split("."), claims = JSON.parse(deb(c64));
  const pubKey = crypto.createPublicKey({ key: { kty: "EC", crv: "P-256", x: b64u(deb(cle).subarray(1, 33)), y: b64u(deb(cle).subarray(33)) }, format: "jwk" });
  ok(crypto.verify("sha256", Buffer.from(h64 + "." + c64), { key: pubKey, dsaEncoding: "ieee-p1363" }, deb(s64)), "signature ES256 valide");
  ok(claims.aud === "https://localhost:" + port && claims.exp > Date.now() / 1000, "aud = origine du service, exp dans le futur");
  // déchiffrement côté téléphone (RFC 8291)
  const b = recu.b, sel = b.subarray(0, 16), idlen = b[20], asPub = b.subarray(21, 21 + idlen), ct = b.subarray(21 + idlen);
  const secret = ua.computeSecret(asPub), ikm = Buffer.from(crypto.hkdfSync("sha256", secret, auth, Buffer.concat([Buffer.from("WebPush: info\0"), ua.getPublicKey(), asPub]), 32));
  const cek = Buffer.from(crypto.hkdfSync("sha256", ikm, sel, Buffer.from("Content-Encoding: aes128gcm\0"), 16)), nonce = Buffer.from(crypto.hkdfSync("sha256", ikm, sel, Buffer.from("Content-Encoding: nonce\0"), 12));
  const d = crypto.createDecipheriv("aes-128-gcm", cek, nonce); d.setAuthTag(ct.subarray(ct.length - 16)); let clair = Buffer.concat([d.update(ct.subarray(0, ct.length - 16)), d.final()]);
  ok(clair[clair.length - 1] === 2, "délimiteur de fin d'enregistrement"); const msg = JSON.parse(clair.subarray(0, clair.length - 1));
  ok(msg.titre === "Le nouveau Mot du jour est là !" && msg.url === "/appli#motdujour", "le téléphone déchiffre le message : « " + msg.titre + " »");
  // abonnement expiré : effacé
  srv.removeAllListeners("request"); srv.on("request", (q, s) => { q.resume(); s.writeHead(410); s.end(); });
  await PUSH.tous({ titre: "x" }); ok((await redis(["HGETALL", "push:abos"])).length === 0, "un abonnement expiré (410) est effacé");
  srv.close(); console.log(n + " vérifications, " + ko + " en échec"); process.exit(ko ? 1 : 0);
})().catch(e => { console.log("❌ " + e.stack); process.exit(1); });
