// 12/12 (Juvenal : « à chaque nouveau Mot du jour, une notification aux joueurs qui ont installé le jeu ») — notifications Web Push.
// Sans bibliothèque : chiffrement RFC 8291 (aes128gcm) et signature VAPID RFC 8292 (ES256) avec le module crypto de Node.
// Clés VAPID : variables VAPID_PUBLIC / VAPID_PRIVATE si elles existent, sinon créées une fois et gardées dans Upstash (clé push:vapid).
// Abonnements : hash Upstash push:abos (empreinte de l'adresse → abonnement). Un abonnement refusé par le service (404 / 410) est effacé.
// 27/12 (Juvenal : « réduis les notifications à deux ») : une à 8 h (Mot du jour, accroche par la curiosité) et une à 18 h 30 (le défi qui reste à
//   faire, et le joueur juste devant avec l'écart exact). L'alerte immédiate « on te prend la 1re place » est supprimée : le message du soir la remplace.
//   Tous les chiffres sont vrais ; rien le soir si le joueur a fini ses défis, ou s'il a coupé « Rappel du soir ». Un défi reçu d'un ami prévient toujours.
// Envoi : une seule fois par jour chacun (verrous push:jour:<AAAAMMJJ> et push:soir:<AAAAMMJJ>), ou au réveil du serveur s'il dormait (8 h-13 h ; 18 h 30-21 h).
"use strict";
const crypto = require("crypto"), https = require("https");
const MATIN = [8 * 60, 13 * 60], SOIR = [18 * 60 + 30, 21 * 60];   // minutes, heure de Paris
const b64u = b => Buffer.from(b).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const deb64u = s => Buffer.from(String(s).replace(/-/g, "+").replace(/_/g, "/"), "base64");

const minutesParis = () => { const [h, m] = new Date().toLocaleTimeString("en-GB", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit" }).split(":").map(Number); return (h % 24) * 60 + m; };
const jourUTC1 = (recul = 0) => new Date(Date.now() + 3600e3 - recul * 864e5).toISOString().slice(0, 10);   // même jour que les classements « d:<jour> »
const N = "\u00a0", ptsTxt = n => n.toLocaleString("fr-FR") + " point" + (n > 1 ? "s" : "");

// info = { mot() → { l: 1re lettre, n: nombre de lettres }, hier() → { joue, trouve } du Mot du jour d'hier, joueur(pseudo) → { serie, reste: défis du jour pas encore faits } }
module.exports = function (redis, parisDay, actif, info = {}) {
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
  // ---------- 8 h : l'accroche du Mot du jour. Une façon différente chaque jour : mot à trous (on veut finir ce qui est commencé), question, chiffre d'hier…
  async function matin(k = Math.floor(Date.now() / 864e5)) {
    const m = (info.mot && info.mot()) || { l: "", n: 6 }, trous = m.l + " _".repeat(Math.max(0, m.n - 1)), indice = m.n + " lettres, la première est " + m.l + ".";
    const L = [
      { titre: trous + "  Tu vois déjà un mot" + N + "?", texte: "Le Mot du jour est là : 6 essais pour le finir." },
      { titre: "Il ne te manque que " + (m.n - 1) + " lettres", texte: trous + " : à toi de compléter le Mot du jour." },
      { titre: "Tu le trouves en combien d'essais" + N + "?", texte: "Mot du jour : " + indice },
      { titre: "Un mot en " + m.l + "… mais lequel" + N + "?", texte: trous + "  Le Mot du jour t'attend." },
    ];
    try { const h = info.hier && await info.hier(); if (h && h.joue >= 5 && h.trouve >= 3) L.push({ titre: "Hier, " + h.trouve + " joueurs sur " + h.joue + " l'ont trouvé", texte: "Et toi, aujourd'hui" + N + "? " + indice }); } catch (e) {}
    try { const v = await redis(["ZREVRANGE", "rank:d:" + jourUTC1(1), "0", "0", "WITHSCORES"]), n = Math.round(Number(v && v[1])); if (n > 0) L.push({ titre: v[0] + " a gagné la journée d'hier", texte: ptsTxt(n) + ". Ta réponse commence par un " + m.l + " : le Mot du jour est là." }); } catch (e) {}
    return L[k % L.length];
  }
  // ---------- 18 h 30 : le défi qui reste, et le joueur juste devant (ou juste derrière le premier). null = rien à envoyer
  async function soir(nom) {
    const K = "rank:d:" + jourUTC1(), paire = v => v && v.length > 1 ? { n: v[0], p: Number(v[1]) } : null, un = (cmd, i) => redis([cmd, K, String(i), String(i), "WITHSCORES"]).then(paire), ecart = (a, b) => Math.max(1, Math.ceil(a - b));
    const tete = await un("ZREVRANGE", 0);
    if (!nom) return { titre: "Le Mot du jour part à minuit", texte: tete && tete.p > 0 ? "S'il t'attend encore, c'est le moment : " + tete.n + " mène aujourd'hui avec " + ptsTxt(Math.round(tete.p)) + "." : "S'il t'attend encore, c'est le moment : la 1re place du jour est libre.", url: "/appli#motdujour" };
    const j = info.joueur ? await info.joueur(nom) : null; if (!j || !j.reste.length) return null;
    const defi = j.reste[0], url = defi === "Mot du jour" ? "/appli#motdujour" : "/appli", rg = await redis(["ZREVRANK", K, nom]), sc = Number(await redis(["ZSCORE", K, nom])) || 0, attend = "Ton défi " + defi + " t'attend encore";
    if (rg !== null && rg !== undefined && sc > 0) {
      if (Number(rg) === 0) { const s = await un("ZREVRANGE", 1); return s && s.p > 0 ? { titre: s.n + " est à " + ptsTxt(ecart(sc, s.p)) + " de ta 1re place", texte: attend + " : joue-le avant minuit pour garder la tête.", url } : { titre: "Tu es en tête aujourd'hui", texte: attend + " : creuse l'écart avant minuit.", url }; }
      const d = await un("ZREVRANGE", Number(rg) - 1), e = ecart(d.p, sc);
      return { titre: e <= 40 ? "Plus que " + ptsTxt(e) + " pour rejoindre " + d.n : d.n + " a " + ptsTxt(e) + " d'avance sur toi", texte: attend + " : tu as jusqu'à minuit.", url };
    }
    const der = await un("ZRANGE", 0), pres = der && der.p > 0 && der.n !== nom ? der : null;   // pas encore joué aujourd'hui : le joueur le plus proche est le dernier du classement du jour
    if (j.serie >= 2) return { titre: "Ta série de " + j.serie + " jours s'arrête à minuit", texte: attend + (pres ? ", et " + pres.n + " n'est qu'à " + ptsTxt(ecart(pres.p, 0)) + "." : ". Un seul jeu suffit pour la garder."), url };
    return pres ? { titre: (pres.p <= 40 ? "Plus que " : "") + ptsTxt(ecart(pres.p, 0)) + " pour rejoindre " + pres.n, texte: attend + " : tu as jusqu'à minuit.", url } : { titre: "La 1re place du jour est libre", texte: "Personne n'a encore marqué aujourd'hui. " + attend + ".", url };
  }
  async function tousSoir() {
    let abos = []; try { abos = await redis(["HGETALL", "push:abos"]) || []; } catch (e) { return { envoyes: 0 }; }
    // les abonnements d'avant le 27/12 n'ont pas le pseudo : on le retrouve par push:j:<pseudo>
    const noms = new Map(), msgs = new Map(); try { let c = "0"; do { const r = await redis(["SCAN", c, "MATCH", "push:j:*", "COUNT", "200"]); c = String(r[0]); for (const k of r[1] || []) for (const e of await redis(["HKEYS", k]) || []) noms.set(e, k.slice(7)); } while (c !== "0"); } catch (e) {}
    let n = 0, sans = 0; for (let i = 0; i + 1 < abos.length; i += 2) {
      let s; try { s = JSON.parse(abos[i + 1]); } catch (e) { continue; } if (s.s === 0) { sans++; continue; }
      const nom = s.n || noms.get(abos[i]) || ""; try { if (!msgs.has(nom)) msgs.set(nom, await soir(nom)); } catch (e) { msgs.set(nom, null); }
      const m = msgs.get(nom); if (!m) { sans++; continue; }
      const code = await envoie(s, { ...m, tag: "defi-du-soir", sujet: "defi-du-soir", duree: 18000 }); if (code >= 200 && code < 300) n++; else if (code === 404 || code === 410) redis(["HDEL", "push:abos", abos[i]]).catch(() => {});
    }
    console.log("Notifications du soir : " + n + " envoyée(s), " + sans + " joueur(s) sans rien à rappeler"); return { envoyes: n, sans };
  }
  // chaque minute : est-ce l'heure, et ne l'a-t-on pas déjà fait aujourd'hui ?
  async function tic() {
    if (!actif()) return; const t = minutesParis(), jour = parisDay(), dans = p => t >= p[0] && t < p[1];
    const prend = async k => { try { return await redis(["SET", k + jour, "1", "NX", "EX", "172800"]) === "OK"; } catch (e) { return false; } };
    if (dans(MATIN) && await prend("push:jour:")) await tous({ ...await matin(), url: "/appli#motdujour", tag: "mot-du-jour-" + jour, duree: 32400 });
    if (dans(SOIR) && await prend("push:soir:")) await tousSoir();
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
      let av = {}; try { av = JSON.parse(await redis(["HGET", "push:abos", cle]) || "{}"); } catch (e) {}
      const sub = { endpoint: b.sub.endpoint, keys: { p256dh: b.sub.keys.p256dh, auth: b.sub.keys.auth }, t: Date.now(), ...(nom ? { n: nom } : {}), ...(av.s === 0 ? { s: 0 } : {}) };
      await redis(["HSET", "push:abos", cle, JSON.stringify(sub)]);
      if (nom) { try { await redis(["HSET", "push:j:" + nom, cle, JSON.stringify(sub)]); await redis(["EXPIRE", "push:j:" + nom, "15552000"]); } catch (e) {} }
      // 12/12 : quand le joueur vient de dire oui, il reçoit tout de suite une notification de confirmation (la chaîne entière est ainsi vérifiée)
      if (b.confirme) envoie(sub, { titre: "Notifications activées", texte: "Le Mot du jour à 8 h, un rappel à 18 h 30 s'il te reste un défi, et les défis de tes amis.", url: "/appli#motdujour", tag: "motipop-bienvenue" }).catch(() => {});
      return out(200, { ok: true, neuf: !!neuf });
    }
    // réglage « Rappel du soir », gardé avec l'abonnement de ce téléphone : { op: "soir", endpoint } → l'état ; avec oui → le change
    if (b.op === "soir") { if (typeof b.endpoint !== "string" || !actif()) return out(200, { oui: false }); const cle = empreinte(b.endpoint); let s = null; try { s = JSON.parse(await redis(["HGET", "push:abos", cle])); } catch (e) {} if (!s) return out(200, { oui: false });
      if (typeof b.oui === "boolean") { if (b.oui) delete s.s; else s.s = 0; await redis(["HSET", "push:abos", cle, JSON.stringify(s)]); } return out(200, { oui: s.s !== 0 }); }
    if (b.op === "retire") { if (typeof b.endpoint === "string" && actif()) { await redis(["HDEL", "push:abos", empreinte(b.endpoint)]); if (nom) await redis(["HDEL", "push:j:" + nom, empreinte(b.endpoint)]).catch(() => {}); } return out(200, { ok: true }); }
    return out(400, { error: "op" });
  }
  return { api, tous, envoie, cles, chiffre, joueur, matin, soir, tousSoir };
};
