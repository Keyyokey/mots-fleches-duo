// 12/12 (Juvenal : « à chaque nouveau Mot du jour, une notification aux joueurs qui ont installé le jeu ») — notifications Web Push.
// Sans bibliothèque : chiffrement RFC 8291 (aes128gcm) et signature VAPID RFC 8292 (ES256) avec le module crypto de Node.
// Clés VAPID : variables VAPID_PUBLIC / VAPID_PRIVATE si elles existent, sinon créées une fois et gardées dans Upstash (clé push:vapid).
// Abonnements : hash Upstash push:abos (empreinte de l'adresse → abonnement). Un abonnement refusé par le service (404 / 410) est effacé.
// 24/12 (Juvenal : « une notification à chaque nouveau champion du jour ») : le joueur qui perd la 1re place du classement du jour est prévenu,
//   s'il l'a accepté (réglage « Champion du jour » du Profil, gardé avec son pseudo) ; 3 par jour au plus, entre 9 h et 21 h. À 9 h, la notification
//   du Mot du jour donne aussi le nom du champion d'hier.
// Envoi : chaque jour à HEURE (heure de Paris), une seule fois (verrou push:jour:<AAAAMMJJ>), ou au réveil du serveur s'il dormait à cette heure-là.
"use strict";
const crypto = require("crypto"), https = require("https");
const HEURE = 9;   // le Mot du jour change à minuit ; on prévient à 9 h pour ne réveiller personne
const b64u = b => Buffer.from(b).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const deb64u = s => Buffer.from(String(s).replace(/-/g, "+").replace(/_/g, "/"), "base64");

const heureParis = () => Number(new Date().toLocaleString("en-GB", { timeZone: "Europe/Paris", hour: "2-digit", hour12: false }));
const DETRONE_MAX = 3, jourUTC1 = (recul = 0) => new Date(Date.now() + 3600e3 - recul * 864e5).toISOString().slice(0, 10);   // même jour que les classements « d:<jour> »

// choix = { lire(pseudo) → ce joueur veut-il être prévenu pour le champion du jour ?, ecrire(pseudo, oui) }
module.exports = function (redis, parisDay, actif, choix = { lire: async () => false, ecrire: async () => {} }) {
  let VAP = null;   // { pub (65 octets en base64url), key (KeyObject privée) }
  async function cles() {
    if (VAP) return VAP;
    let jwk = null;
    if (process.env.VAPID_PUBLIC && process.env.VAPID_PRIVATE) {
      const p = deb64u(process.env.VAPID_PUBLIC); jwk = { kty: "EC", crv: "P-256", x: b64u(p.subarray(1, 33)), y: b64u(p.subarray(33, 65)), d: process.env.VAPID_PRIVATE };
    } else if (actif()) {
      try { const v = await redis(["GET", "push:vapid"]); if (v) jwk = JSON.parse(v); } catch (e) {}
      if (!jwk) {
        jwk = crypto.generateKeyPairSync("ec", { namedCurve: "prime256v1" }).privateKey.export({ format: "jwk" });
        // NX : si deux serveurs créent leur clé en même temps, on garde la première
        try { await redis(["SET", "push:vapid", JSON.stringify(jwk), "NX"]); jwk = JSON.parse(await redis(["GET", "push:vapid"])); } catch (e) {}
      }
    } else return null;
    VAP = { pub: b64u(Buffer.concat([Buffer.from([4]), deb64u(jwk.x), deb64u(jwk.y)])), key: crypto.createPrivateKey({ key: jwk, format: "jwk" }) };
    return VAP;
  }
  // corps chiffré d'un message (RFC 8291)
  function chiffre(sub, texte) {
    const uaPub = deb64u(sub.keys.p256dh), auth = deb64u(sub.keys.auth), ecdh = crypto.createECDH("prime256v1"); ecdh.generateKeys();
    const asPub = ecdh.getPublicKey(), secret = ecdh.computeSecret(uaPub), sel = crypto.randomBytes(16);
    const ikm = Buffer.from(crypto.hkdfSync("sha256", secret, auth, Buffer.concat([Buffer.from("WebPush: info\0"), uaPub, asPub]), 32));
    const cek = Buffer.from(crypto.hkdfSync("sha256", ikm, sel, Buffer.from("Content-Encoding: aes128gcm\0"), 16));
    const nonce = Buffer.from(crypto.hkdfSync("sha256", ikm, sel, Buffer.from("Content-Encoding: nonce\0"), 12));
    const c = crypto.createCipheriv("aes-128-gcm", cek, nonce), donnees = Buffer.concat([c.update(Buffer.concat([Buffer.from(texte), Buffer.from([2])])), c.final(), c.getAuthTag()]);
    const tete = Buffer.alloc(21); sel.copy(tete, 0); tete.writeUInt32BE(4096, 16); tete[20] = asPub.length;
    return Buffer.concat([tete, asPub, donnees]);
  }
  function jeton(endpoint, v) {
    const u = new URL(endpoint), t = b64u(JSON.stringify({ typ: "JWT", alg: "ES256" })) + "." + b64u(JSON.stringify({ aud: u.origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: "https://motipop.fr" }));
    return t + "." + b64u(crypto.sign("sha256", Buffer.from(t), { key: v.key, dsaEncoding: "ieee-p1363" }));
  }
  async function envoie(sub, msg) {
    const v = await cles(); if (!v) return 0; const corps = chiffre(sub, JSON.stringify(msg)), u = new URL(sub.endpoint);
    return new Promise(ok => {
      const r = https.request({ method: "POST", hostname: u.hostname, path: u.pathname + u.search, port: u.port || 443, timeout: 15e3,
        headers: { TTL: String(msg.duree || 43200), Urgency: "normal", Topic: msg.sujet || "mot-du-jour", "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", "Content-Length": corps.length, Authorization: "vapid t=" + jeton(sub.endpoint, v) + ", k=" + v.pub } },
        res => { res.resume(); ok(res.statusCode); });
      r.on("error", () => ok(0)); r.on("timeout", () => { r.destroy(); ok(0); }); r.end(corps);
    });
  }
  const empreinte = e => crypto.createHash("sha1").update(String(e)).digest("hex").slice(0, 20);
  // seulement les vrais services de notifications (Chrome / Android, Firefox, Edge, Safari) : le serveur ne poste jamais ailleurs
  const SERVICES = /(^|\.)(fcm\.googleapis\.com|android\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com|push\.apple\.com)$/i;
  const hoteOk = e => { try { const u = new URL(e); return u.protocol === "https:" && (SERVICES.test(u.hostname) || (process.env.PUSH_LOCAL === "1" && u.hostname === "localhost")); } catch (x) { return false; } };
  const valide = s => s && typeof s.endpoint === "string" && hoteOk(s.endpoint) && s.endpoint.length < 1000 && s.keys && typeof s.keys.p256dh === "string" && typeof s.keys.auth === "string" && deb64u(s.keys.p256dh).length === 65 && deb64u(s.keys.auth).length === 16;

  async function tous(msg) {
    if (!actif()) return { envoyes: 0 }; let abos = []; try { abos = await redis(["HGETALL", "push:abos"]) || []; } catch (e) { return { envoyes: 0 }; }
    let n = 0, effaces = 0;
    for (let i = 0; i + 1 < abos.length; i += 2) {
      let s; try { s = JSON.parse(abos[i + 1]); } catch (e) { continue; }
      const code = await envoie(s, msg);
      if (code >= 200 && code < 300) n++; else if (code === 404 || code === 410) { effaces++; redis(["HDEL", "push:abos", abos[i]]).catch(() => {}); }
    }
    console.log("Notifications du Mot du jour : " + n + " envoyée(s), " + effaces + " abonnement(s) expiré(s) effacé(s)");
    return { envoyes: n, effaces };
  }
  // « Champion d'hier » : le premier du classement d'hier, tous jeux confondus
  async function texteMatin() {
    try { const v = await redis(["ZREVRANGE", "rank:d:" + jourUTC1(1), "0", "0", "WITHSCORES"]), n = Math.round(Number(v && v[1])); if (n > 0) return "Champion d'hier : " + v[0] + ", " + n.toLocaleString("fr-FR") + " point" + (n > 1 ? "s" : "") + ". Et si c'était toi aujourd'hui ?"; } catch (e) {}
    return "Sois parmi les premiers à le trouver aujourd'hui.";
  }
  // appelé après chaque gain de points : « nom » vient-il de prendre la 1re place du jour ? Si oui, on prévient celui qui l'avait
  async function tete(jour, nom) {
    if (!actif() || jour !== jourUTC1()) return 0;
    const v = await redis(["ZREVRANGE", "rank:d:" + jour, "0", "1", "WITHSCORES"]); if (!v || v[0] !== nom) return 0;
    const ecart = v.length > 3 ? Number(v[1]) - Number(v[3]) : 1; if (ecart <= 0) return 0;   // à égalité : personne n'est détrôné
    const K = "push:tete:" + jour, avant = await redis(["GETSET", K, nom]); if (avant === nom) return 0;   // lu et changé d'un seul coup : deux parties finies ensemble n'envoient qu'un message
    redis(["EXPIRE", K, "172800"]).catch(() => {}); if (!avant) return 0;
    const h = heureParis(); if ((h < HEURE || h >= 21) && process.env.PUSH_LOCAL !== "1") return 0;
    if (!(await choix.lire(avant))) return 0;
    const kn = "push:tn:" + jour + ":" + avant, n = Number(await redis(["INCR", kn])); redis(["EXPIRE", kn, "172800"]).catch(() => {}); if (n > DETRONE_MAX) return 0;
    const s = Number(await redis(["ZSCORE", "rank:d:" + jour, avant])) || 0, manque = Math.max(1, Math.ceil(Number(v[1]) - s));
    return joueur(avant, { titre: nom + " te prend la 1re place du jour", texte: "Il te manque " + manque + " point" + (manque > 1 ? "s" : "") + " pour la reprendre. À toi de jouer !", url: "/appli", tag: "champion-du-jour", sujet: "champion-du-jour", duree: 10800 });
  }
  // chaque minute : est-il l'heure de prévenir, et ne l'a-t-on pas déjà fait aujourd'hui ?
  async function tic() {
    if (!actif()) return; if (heureParis() < HEURE) return; const jour = parisDay();
    try { const pris = await redis(["SET", "push:jour:" + jour, "1", "NX", "EX", "172800"]); if (pris !== "OK") return; } catch (e) { return; }
    await tous({ titre: "Le nouveau Mot du jour est là" + " !", texte: await texteMatin(), url: "/appli#motdujour", tag: "mot-du-jour-" + jour });
  }
  setTimeout(tic, 60e3); setInterval(tic, 60e3).unref();

  // API /api/p/push : { op: "cle" } → clé publique ; { op: "abo", sub } → abonne ; { op: "retire", endpoint } → désabonne
  // 15/12 (Juvenal) : l'abonnement est aussi relié au pseudo, pour prévenir un joueur précis (défi reçu quand l'appli est fermée)
  async function joueur(nom, msg) {
    if (!actif() || !nom) return 0; let abos = []; try { abos = await redis(["HGETALL", "push:j:" + nom]) || []; } catch (e) { return 0; }
    let n = 0; for (let i = 0; i + 1 < abos.length; i += 2) { let s; try { s = JSON.parse(abos[i + 1]); } catch (e) { continue; }
      const code = await envoie(s, msg); if (code >= 200 && code < 300) n++; else if (code === 404 || code === 410) redis(["HDEL", "push:j:" + nom, abos[i]]).catch(() => {}); }
    return n;
  }
  async function api(b, out, nom) {
    if (b.op === "cle") { const v = await cles(); return v ? out(200, { cle: v.pub }) : out(503, { error: "indispo", msg: "Notifications indisponibles pour le moment." }); }
    if (b.op === "abo") {
      if (!valide(b.sub)) return out(400, { error: "saisie", msg: "Abonnement invalide." }); if (!actif()) return out(503, { error: "indispo", msg: "Notifications indisponibles pour le moment." });
      const cle = empreinte(b.sub.endpoint), neuf = !(await redis(["HEXISTS", "push:abos", cle]).catch(() => 0));
      const sub = { endpoint: b.sub.endpoint, keys: { p256dh: b.sub.keys.p256dh, auth: b.sub.keys.auth }, t: Date.now() };
      await redis(["HSET", "push:abos", cle, JSON.stringify(sub)]);
      if (nom) { try { await redis(["HSET", "push:j:" + nom, cle, JSON.stringify(sub)]); await redis(["EXPIRE", "push:j:" + nom, "15552000"]); } catch (e) {} }
      // 12/12 : quand le joueur vient de dire oui, il reçoit tout de suite une notification de confirmation (la chaîne entière est ainsi vérifiée)
      if (b.confirme) envoie(sub, { titre: "Notifications activées", texte: "Tu seras prévenu chaque matin du nouveau Mot du jour, et quand on te défie.", url: "/appli#motdujour", tag: "motipop-bienvenue" }).catch(() => {});
      return out(200, { ok: true, neuf: !!neuf });
    }
    // réglage « Champion du jour » : { op: "champ" } → l'état ; { op: "champ", oui } → le change
    if (b.op === "champ") { if (!nom) return out(200, { oui: false, invite: 1 }); if (typeof b.oui === "boolean") await choix.ecrire(nom, b.oui); return out(200, { oui: !!(await choix.lire(nom)) }); }
    if (b.op === "retire") { if (typeof b.endpoint === "string" && actif()) { await redis(["HDEL", "push:abos", empreinte(b.endpoint)]); if (nom) await redis(["HDEL", "push:j:" + nom, empreinte(b.endpoint)]).catch(() => {}); } return out(200, { ok: true }); }
    return out(400, { error: "op" });
  }
  return { api, tous, envoie, cles, chiffre, joueur, tete, texteMatin };
};
