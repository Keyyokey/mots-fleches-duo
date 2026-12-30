// Motipop (ex-Mots Fléchés Duo) — serveur du site (Node.js + WebSocket)
// Chaque « salon » (code de 5 caractères dans le lien) partage ses parties en direct.
// Lancer : npm install  puis  npm start   →  http://localhost:3000
"use strict";
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const zlib = require("zlib");
const { WebSocketServer } = require("ws");
const makeCatalog = require("./catalog");

const PORT = process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "data");
const SAVE_FILE = path.join(DATA_DIR, "salons.json");
const HOME = path.join(__dirname, "public", "accueil.html");
// adresse du joueur : en ligne, l'en-tête posé par le relais de Render (Cloudflare) fait foi ; X-Forwarded-For seulement à défaut (le navigateur peut l'inventer)
// 06/12 (contrôle de solidité) : chez Render, chaque requête passe par Cloudflare, qui écrit lui-même cf-connecting-ip (la valeur
// envoyée par un visiteur est remplacée) : c'est la seule adresse crue en ligne. true-client-ip et la 1re entrée de x-forwarded-for
// peuvent être inventées par n'importe qui : elles ne servent plus en ligne (sinon on contournait toutes les limites par adresse).
// En local (tests), les en-têtes restent acceptés pour simuler plusieurs joueurs.
const EN_LIGNE = !!process.env.RENDER;
function clientIp(req) { const h = req.headers;
  if (EN_LIGNE) { const cf = h["cf-connecting-ip"]; if (cf) return String(cf).trim().slice(0, 64); const x = String(h["x-forwarded-for"] || "").split(",").map(t => t.trim()).filter(Boolean); return (x[x.length - 1] || req.socket.remoteAddress || "").slice(0, 64); }
  const cf = h["cf-connecting-ip"] || h["true-client-ip"]; if (cf) return String(cf).trim().slice(0, 64); return String(h["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim().slice(0, 64); }
function ipSource(req) { const h = req.headers; return { cf: !!h["cf-connecting-ip"], tci: !!h["true-client-ip"], xri: !!h["x-real-ip"], xff: String(h["x-forwarded-for"] || "").split(",").filter(Boolean).length }; }
const MAX_DOC = 300 * 1024;          // taille max d'une partie
const MAX_DOCS = 40;                 // parties max par salon
const CODE_RE = /^[A-Z0-9]{5}$/;
// Bouton « Soutenir le site » : renseigne SUPPORT_URL (lien Ko-fi, PayPal, Stripe, Lydia…) dans l'hébergeur.
const SUPPORT_URL = /^https:\/\/[^\s"'<>]+$/.test(process.env.SUPPORT_URL || "") ? process.env.SUPPORT_URL : "";
const SUPPORT = JSON.stringify({ url: SUPPORT_URL, label: process.env.SUPPORT_LABEL || "☕ Soutenir le site", cost: process.env.MONTHLY_COST || "7 €" }).replace(/</g, "\\u003c");

// ---------- stockage durable optionnel (Upstash Redis, offre gratuite) ----------
// Renseigne UPSTASH_REDIS_REST_URL et UPSTASH_REDIS_REST_TOKEN chez l'hébergeur : les salons survivent alors
// aux mises en veille et aux redéploiements. Sans ces variables, on garde le fichier local + la sauvegarde navigateur.
// valeurs collées depuis Upstash : on retire guillemets et espaces éventuels autour
const envClean = v => String(v || "").trim().replace(/^["']+|["']+$/g, "").trim();
// 20/11 : si tout le bloc copié depuis Upstash est collé dans une variable (UPSTASH_…_URL="…" UPSTASH_…_TOKEN="…"),
// on retrouve quand même la bonne valeur au lieu d'envoyer un en-tête invalide
const envPick = (v, k) => { const s = String(v || ""), m = s.match(new RegExp(k + '\\s*=\\s*["\']?([^"\'\\s]+)')); return m ? m[1] : envClean(s); };
const RURL = envPick(process.env.UPSTASH_REDIS_REST_URL, "UPSTASH_REDIS_REST_URL").replace(/\/$/, "");
const RTOK = envPick(process.env.UPSTASH_REDIS_REST_TOKEN, "UPSTASH_REDIS_REST_TOKEN");
const REDIS = !!(RURL && RTOK);
// diagnostic : dernière erreur du stockage (statut et message d'Upstash, jamais la commande ni ses valeurs)
const redisDiag = { ok: 0, err: 0, last: null };
// vérification du stockage toutes les 5 minutes (et au démarrage)
const storage = { ok: null, since: null, msg: "" };
async function checkStorage() {
  if (!REDIS) return;
  try { await redis(["PING"]); if (storage.ok === false) console.log("Stockage de nouveau accessible"); storage.ok = true; storage.since = null; storage.msg = ""; }
  catch (e) { if (storage.ok !== false) { storage.since = new Date().toISOString(); console.error("STOCKAGE KO :", redisDiag.last && redisDiag.last.msg); } storage.ok = false; storage.msg = (redisDiag.last && redisDiag.last.msg || e.message).slice(0, 140); }
}
setTimeout(checkStorage, 2000); setInterval(checkStorage, 5 * 60e3);
// lectures : un 2e essai après un incident passager (coupure réseau, erreur 5xx ou 429) ; écritures : jamais rejouées (pas de double écriture)
const R_READ = new Set(["GET", "MGET", "EXISTS", "SCAN", "ZREVRANGE", "ZREVRANK", "ZSCORE", "PING"]);
async function redis(cmd, again) {
  let r; const read = R_READ.has(String(cmd[0]).toUpperCase());
  try { r = await fetch(RURL, { method: "POST", headers: { Authorization: "Bearer " + RTOK, "content-type": "application/json" }, body: JSON.stringify(cmd), signal: AbortSignal.timeout(8000) }); }
  catch (e) { redisDiag.err++; redisDiag.last = { t: new Date().toISOString(), op: cmd[0], msg: "réseau : " + e.message }; if (read && !again) { await new Promise(z => setTimeout(z, 200)); return redis(cmd, true); } throw e; }
  if (read && !again && (r.status >= 500 || r.status === 429)) { redisDiag.err++; redisDiag.last = { t: new Date().toISOString(), op: cmd[0], msg: "HTTP " + r.status + " (2e essai)" }; await new Promise(z => setTimeout(z, 200)); return redis(cmd, true); }
  if (!r.ok) { const txt = (await r.text().catch(() => "")).replace(/[A-Za-z0-9_-]{30,}/g, "…").slice(0, 160); redisDiag.err++; redisDiag.last = { t: new Date().toISOString(), op: cmd[0], msg: "HTTP " + r.status + " " + txt }; throw new Error("redis " + r.status); }
  const j = await r.json(); if (j && j.error) { redisDiag.err++; redisDiag.last = { t: new Date().toISOString(), op: cmd[0], msg: String(j.error).slice(0, 160) }; throw new Error("redis " + j.error); }
  redisDiag.ok++; return j.result;
}
const loading = new Map();           // code -> Promise (chargement depuis Redis en cours)
async function loadSalon(code) {
  if (!REDIS || salons.has(code)) return;
  if (!loading.has(code)) loading.set(code, (async () => {
    try { const v = await redis(["GET", "salon:" + code]); if (v && !salons.has(code)) { const o = JSON.parse(v); salons.set(code, { docs: o.docs || {}, touched: o.touched || Date.now(), sockets: new Set() }); } }
    catch (e) { console.error("Lecture Redis impossible :", e.message); }
    finally { loading.delete(code); }
  })());
  return loading.get(code);
}
const dirty = new Set();

// ---------- salons ----------
const salons = new Map();            // code -> { docs:{id:data}, touched, sockets:Set }
function salon(code) {
  let s = salons.get(code);
  if (!s) { s = { docs: {}, touched: Date.now(), sockets: new Set() }; salons.set(code, s); }
  return s;
}
try {
  const saved = JSON.parse(fs.readFileSync(SAVE_FILE, "utf8"));
  for (const [code, v] of Object.entries(saved)) salons.set(code, { docs: v.docs || {}, touched: v.touched || Date.now(), sockets: new Set() });
  console.log(salons.size + " salon(s) rechargé(s)");
} catch { /* premier démarrage */ }
let saveTimer = null;
function scheduleSave(code) {
  if (code && code[0] === "~") return;
  if (code) dirty.add(code);
  if (saveTimer) return;
  saveTimer = setTimeout(ecritSalons, 1500);
}
function ecritSalons() {
    saveTimer = null;
    const out = {};
    for (const [code, s] of salons) if (code[0] !== "~" && Object.keys(s.docs).length) out[code] = { docs: s.docs, touched: s.touched };
    try { fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(SAVE_FILE + ".tmp", JSON.stringify(out)); fs.renameSync(SAVE_FILE + ".tmp", SAVE_FILE); }
    catch (e) { console.error("Sauvegarde impossible :", e.message); }
    if (REDIS) for (const code of [...dirty]) { dirty.delete(code); const sl = salons.get(code); if (!sl) continue;
      const cmd = Object.keys(sl.docs).length ? ["SET", "salon:" + code, JSON.stringify({ docs: sl.docs, touched: sl.touched }), "EX", "2592000"] : ["DEL", "salon:" + code];
      redis(cmd).catch(e => { console.error("Écriture Redis impossible :", e.message); dirty.add(code); }); }
}

function send(ws, o) {
  if (o && (o.t === "error" || (o.t === "ack" && o.ok === false) || o.t === "lobfail") && typeof wsDiag !== "undefined") { wsDiag.rej.unshift({ t: new Date().toISOString().slice(11, 19), quoi: o.t + ":" + (o.code || o.need || o.msg || "").slice(0, 40), salon: ws.room ? (ws.room.length === 5 ? "table/salon" : "solo") : "-" }); wsDiag.rej.length = Math.min(wsDiag.rej.length, 30); }
  if (ws.readyState === 1) ws.send(JSON.stringify(o)); }
function snapshot(s) { return Object.entries(s.docs).map(([id, data]) => ({ id, data })); }
function peers(s) { return [...s.sockets].map(w => ({ id: w.pid, presence: w.presence || {} })); }
function broadcastPeers(s) { const list = peers(s); for (const w of s.sockets) send(w, { t: "peers", peers: list }); }

// ---------- tirage des contenus et lancement des parties multijoueurs ----------
// Règle : une nouvelle partie multijoueur exclut tout contenu déjà commencé (1er coup joué) ou terminé par l'un de ses participants,
// en solo comme en multijoueur. Vérification à la proposition (draw) puis juste avant le lancement (launch), sur le serveur.
const CAT = makeCatalog(__dirname);
const MSG_NONE = "Aucune nouvelle partie disponible pour ces paramètres.", MSG_ERR = "Impossible de vérifier les parties disponibles. Réessaie.";
async function histsOf(names) {               // lève une erreur si un historique ne peut pas être lu
  const out = [];
  if (process.env.FL_TEST_FAIL && names.some(n => n.startsWith(process.env.FL_TEST_FAIL))) throw new Error("test : stockage indisponible");
  for (const n of names) { const p = await getPlayerStrict(n); if (!p) throw new Error("compte introuvable"); out.push(p.hist || {}); }
  return out;
}
const roomLock = new Map();
function locked1(room, fn) { const prev = roomLock.get(room) || Promise.resolve(); const next = prev.then(fn, fn), fin = next.catch(() => {}); roomLock.set(room, fin); fin.then(() => { if (roomLock.get(room) === fin) roomLock.delete(room); }); return next; }
async function handleDraw(ws, s, m) {
  const game = String(m.game || ""); const reply = o => send(ws, { t: "drawn", req: m.req, ...o });
  if (!CAT.GAMES.includes(game)) return reply({ ok: false, msg: MSG_ERR });
  const lvl = CAT.level(game, m.level); if (!lvl) return reply({ ok: false, msg: MSG_NONE });
  const acc = accs.get(ws.room);
  const names = [ws.user]; const opp = normPseudo(m.opp); if (PSEUDO_RE.test(opp) && opp !== ws.user && acc && acc.members[opp]) names.push(opp);
  let hists; try { hists = await histsOf(names); } catch (e) { return reply({ ok: false, msg: MSG_ERR }); }
  const lk = CAT.lkey(game, lvl, m.fmt);
  const adm = CAT.admissible(game, lk, hists);
  const n = Number(m.n) || 0;
  if (n) { const ref = CAT.byNumber(game, lk, n); return ref && adm.includes(ref) ? reply({ ok: true, ref, manual: true }) : reply({ ok: false, msg: MSG_NONE }); }
  if (!adm.length) return reply({ ok: false, msg: MSG_NONE });
  return reply({ ok: true, ref: CAT.pick(adm) });
}
async function handleLaunch(ws, s, m) {
  const id = String(m.id || ""); const game = { fl: "fleches", rond: "rond", meles: "meles", mg: "magnetico", sd: "sudoku" }[id];
  if (!game) return;
  if (game === "magnetico") return locked1(ws.room, async () => {
    // Magnético : pas de catalogue à vérifier, seulement les joueurs (2 à 4 vrais comptes présents dans le salon)
    const d = s.docs[id]; if (!d || !d.wait || d.done || d.solo || (m.gid && d.gid !== m.gid)) return;
    const names = (d.players || []).map(p => String(p.name || "").toUpperCase());
    if (names.length < 2 || names.length > 4 || names.some(n => !PSEUDO_RE.test(n))) return;
    const here = new Set([...s.sockets].map(w => w.user)); if (!names.every(n => here.has(n))) return;
    d.wait = false; d.go = Date.now() + 5600; d.started = d.go; d.msg = "Le jeu est lancé !";
    publish(ws.room, s, id, d);
  });
  return locked1(ws.room, async () => {
    const d = s.docs[id]; if (!d || !d.wait || d.done || d.solo) return;           // déjà lancée, terminée ou solo : rien à faire
    if (m.gid && d.gid !== m.gid) return;
    const names = d.players.map(p => String(p.name || "").toUpperCase());
    // tous les participants doivent être de vrais comptes, présents dans le salon
    if (names.length < 2 || names.length > 4 || names.some(n => !PSEUDO_RE.test(n))) return;
    const here = new Set([...s.sockets].map(w => w.user));
    if (!names.every(n => here.has(n))) return;
    const lvl = CAT.level(game, d.level);
    let hists; try { hists = await histsOf(names); } catch (e) { d.blocked = MSG_ERR; d.blockedAt = Date.now(); return publish(ws.room, s, id, d); }
    { const cur = CAT.refOf(game, d); const adm = CAT.admissible(game, CAT.lkey(game, lvl, CAT.fmtOf(game, cur)), hists);
    if (!adm.includes(cur)) {
      if (d.manual || !adm.length) { d.blocked = MSG_NONE; d.blockedAt = Date.now(); return publish(ws.room, s, id, d); }
      CAT.applyTo(game, d, CAT.pick(adm));                                          // le contenu proposé est devenu exclu : nouveau tirage
    } }
    delete d.blocked; d.wait = false; d.go = Date.now() + 5600; d.started = d.go; if (game !== "meles") d.turnStart = d.go;
    d.msg = game === "meles" ? "Le jeu est lancé ! Le premier qui trouve un mot le prend." : "Le jeu est lancé ! " + d.players[d.turn || 0].name + " commence.";
    publish(ws.room, s, id, d);
  });
}
function publish(room, s, id, d) { d._v = (d._v || 0) + 1; s.docs[id] = d; s.touched = Date.now(); scheduleSave(room); const msg = { t: "snap", docs: snapshot(s) }; for (const w of s.sockets) send(w, msg); }
// historique du joueur : contenu commencé (1er coup joué) ou terminé, relié au compte
function markHist(p, game, ref, ev) {
  const c = CAT.cid(game, ref); if (!c) return false;
  p.hist = p.hist || {}; const h = p.hist[game] = p.hist[game] || {}; const e = h[c] = h[c] || {};
  if (!e.s) e.s = Date.now(); if (ev === "d" && !e.d) e.d = Date.now(); return true;
}

// seul le serveur lance une partie multijoueur (après vérification des historiques) ; le contenu d'une partie lancée ne change plus
function launchOk(id, prev, next) {
  if (id === "mg") {                                                                  // Magnético : mêmes règles, le contenu = la liste des mots
    if (!next || next.solo || !Array.isArray(next.players)) return true;
    if (!prev || prev.gid !== next.gid) return !!next.wait || !!next.done;
    if (prev.wait && !next.wait && !next.done) return false;
    if (!prev.wait && next.wait) return false;
    if (!prev.wait && JSON.stringify(prev.words) !== JSON.stringify(next.words)) return false;
    return true;
  }
  const game = { fl: "fleches", rond: "rond", meles: "meles", cg: "culture", sd: "sudoku" }[id]; if (!game || !next || next.solo || !Array.isArray(next.players)) return true;
  const same = prev && prev.gid === next.gid;
  if (!same) return !!next.wait || !!next.done;                                     // une nouvelle partie commence toujours en attente
  if (prev.wait && !next.wait && !next.done) return false;                          // lancement réservé au serveur
  if (!prev.wait && next.wait) return false;                                        // copie périmée d'avant le lancement
  if (!prev.wait && CAT.refOf(game, prev) !== CAT.refOf(game, next)) return false;  // contenu figé une fois lancée
  if (prev.blocked && !next.blocked) return false;
  return true;
}
// une partie ne peut faire apparaître que le joueur connecté ; une nouvelle partie peut inviter un membre du salon ou « Invité »
function seatsOk(prev, next, user, acc) {
  const ps = Array.isArray(next.players) ? next.players : null; if (!ps) return true;
  if (!next.solo && ps.length > 4) return false;                                     // 4 joueurs au plus
  const fresh = !prev || prev.gid !== next.gid;
  const old = new Set(fresh ? [] : (Array.isArray(prev.players) ? prev.players : []).map(x => x && x.name));
  for (const pl of ps) {
    const n = String(pl && pl.name || "");
    if (old.has(n)) continue;
    if (!fresh && !prev.wait) return false;                                          // personne n'entre dans une partie déjà lancée
    if (n === user || /^invit/i.test(n)) continue;
    if (fresh && acc && acc.members[n.toUpperCase()]) continue;
    return false;
  }
  return true;
}
async function handle(ws, m) {
  if (!m || typeof m !== "object" || Array.isArray(m) || typeof m.t !== "string") return;   // message malformé : ignoré
  if (m.t !== "join" && /^lob/.test(m.t)) return void (await LOBBY.handle(ws, m));
  if (m.t === "ptsub") return void (await RT.wsSub(ws, m));   // 29/11 : parties à plusieurs de l'appli, poussées en direct
  // 19/12 (Juvenal : « fluidifier le multijoueur ») : les coups d'une partie (mot, réponse, lettres tapées) passent aussi par la connexion
  // temps réel déjà ouverte, sans nouvelle requête web à chaque coup ; même traitement que /api/p/pt, réponse « ptr » avec le même numéro
  if (m.t === "ptop") { const id = Number(m.id) || 0, b = m.b && typeof m.b === "object" && !Array.isArray(m.b) ? m.b : {};
    return void (await RT.partieApi(b, (s, v) => send(ws, { t: "ptr", id, s, v }))); }
  if (m.t === "join") {
    if (ws.room) { const old = salons.get(ws.room); if (old) { old.sockets.delete(ws); broadcastPeers(old); if (ws.solo) salons.delete(ws.room); } ws.room = null; }
    // partie solo (poker contre le robot…) : table privée à cette connexion, jamais partagée ni sauvegardée
    if (m.solo) { ws.solo = true; ws.room = "~" + ws.pid; const s = salon(ws.room); s.sockets.add(ws); send(ws, { t: "snap", docs: [] }); return; }
    ws.solo = false;
    const code = String(m.room || "").toUpperCase();
    if (!CODE_RE.test(code)) return send(ws, { t: "error", code: "invalid_argument", msg: "Code de salon invalide." });
    // le pseudo vient du compte (jeton vérifié ici), jamais du navigateur
    const nm = normPseudo(m.name);
    let p = null, acc = null;
    try { p = PSEUDO_RE.test(nm) ? await getPlayer(nm) : null; if (tokOk(p, m.token)) { await migratePlayer(nm, p); acc = await getAcc(code); } }
    catch (e) { return send(ws, { t: "error", code: "unavailable", msg: "Serveur occupé, réessaie dans un instant." }); }
    if (!tokOk(p, m.token)) return send(ws, { t: "error", code: "auth", msg: "Connecte-toi pour ouvrir ce salon." });
    if (acc && acc.temp && LOBBY.admit(acc, nm, String(m.k || ""))) saveAcc(acc);   // table hors salon ouverte par son lien
    if (!acc || !acc.members[nm]) return send(ws, { t: "error", code: "forbidden", msg: "Impossible de rejoindre ce salon. Vérifie le nom et le code, ou contacte le responsable." });
    acc.members[nm].o = Date.now(); saveAcc(acc);
    await loadSalon(code);
    const s = salon(code); ws.room = code; ws.user = nm; ws.joinAt = Date.now(); s.sockets.add(ws); s.touched = Date.now();
    send(ws, { t: "room", id: code, name: acc.name, role: acc.owner === nm ? "owner" : "member", me: nm, ...(acc.temp ? { temp: 1, k: acc.k } : acc.owner === nm ? { acode: acc.code } : {}) });
    send(ws, { t: "snap", docs: snapshot(s) });
    return broadcastPeers(s);
  }
  const s = ws.room && salons.get(ws.room); if (!s) return;
  // table solo (poker contre le robot) : rien d'autre n'y est stocké — sinon une connexion sans compte pourrait remplir la mémoire du serveur
  if (ws.solo && m.t !== "presence") return send(ws, { t: "ack", req: m.req, ok: false, code: "permission_denied" });
  // chaque action multijoueur revérifie l'accès (un accès retiré coupe immédiatement)
  if (!ws.solo) { const a = accs.get(ws.room); if (!a || !ws.user || !a.members[ws.user]) { s.sockets.delete(ws); ws.room = null; broadcastPeers(s); return send(ws, { t: "error", code: "forbidden", msg: "Tu n'as plus accès à ce salon." }); } }
  if (m.t === "draw") return handleDraw(ws, s, m);
  if (m.t === "launch") return handleLaunch(ws, s, m);
  if (m.t === "set") {
    const id = String(m.id || "");
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(id) || typeof m.data !== "object" || !m.data) return send(ws, { t: "ack", req: m.req, ok: false, code: "invalid_argument" });
    const json = JSON.stringify(m.data);
    if (json.length > MAX_DOC) return send(ws, { t: "ack", req: m.req, ok: false, code: "invalid_argument" });
    if (!s.docs[id] && Object.keys(s.docs).length >= MAX_DOCS) return send(ws, { t: "ack", req: m.req, ok: false, code: "quota_exceeded" });
    if (id === "meta") return send(ws, { t: "ack", req: m.req, ok: false, code: "permission_denied" });
    const doc = JSON.parse(json);
    if (!ws.solo && !seatsOk(s.docs[id], doc, ws.user, accs.get(ws.room))) return send(ws, { t: "ack", req: m.req, ok: false, code: "permission_denied" });
    if (!ws.solo && !launchOk(id, s.docs[id], doc)) return send(ws, { t: "ack", req: m.req, ok: false, code: "permission_denied" });
    doc._v = ((s.docs[id] && s.docs[id]._v) || 0) + 1;
    s.docs[id] = doc; s.touched = Date.now(); scheduleSave(ws.room);
    send(ws, { t: "ack", req: m.req, ok: true });
    const msg = { t: "snap", docs: snapshot(s) };
    for (const w of s.sockets) send(w, msg);
    return;
  }
  if (m.t === "restore") {
    // un navigateur renvoie ses copies locales (après une mise en veille du serveur) : on garde la version la plus récente
    let changed = false;
    for (const d of Array.isArray(m.docs) ? m.docs.slice(0, MAX_DOCS) : []) {
      const id = String(d && d.id || "");
      if (!/^[A-Za-z0-9_-]{1,40}$/.test(id) || id === "meta" || !d.data || typeof d.data !== "object") continue;
      if (!ws.solo && (!seatsOk(s.docs[id], d.data, ws.user, accs.get(ws.room)) || !launchOk(id, s.docs[id], d.data))) continue;
      const json = JSON.stringify(d.data); if (json.length > MAX_DOC) continue;
      const cur = s.docs[id]; const v = Number(d.data._v) || 0;
      if (cur ? (Number(cur._v) || 0) < v : Object.keys(s.docs).length < MAX_DOCS) { s.docs[id] = JSON.parse(json); changed = true; }
    }
    if (changed) { s.touched = Date.now(); scheduleSave(ws.room); const msg = { t: "snap", docs: snapshot(s) }; for (const w of s.sockets) send(w, msg); }
    return;
  }
  if (m.t === "patch") {
    // écriture atomique d'un champ : sert aux courses (mots mêlés), le premier qui trouve un mot le garde
    const id = String(m.id || ""), field = String(m.field || ""), key = String(m.key || "");
    const d = s.docs[id];
    if (!d || !/^[a-zA-Z]{1,20}$/.test(field) || !/^[A-Za-z0-9_-]{1,40}$/.test(key)) return send(ws, { t: "ack", req: m.req, ok: false, code: "invalid_argument" });
    if (id === "meta") return send(ws, { t: "ack", req: m.req, ok: false, code: "permission_denied" });
    if (m.gid && d.gid !== m.gid) return send(ws, { t: "ack", req: m.req, ok: false, code: "stale" });
    d[field] = d[field] && typeof d[field] === "object" ? d[field] : {};
    if (m.ifAbsent && d[field][key] !== undefined) return send(ws, { t: "ack", req: m.req, ok: false, code: "taken" });
    const val = JSON.parse(JSON.stringify(m.value === undefined ? null : m.value));
    if (JSON.stringify(val).length > 2000) return send(ws, { t: "ack", req: m.req, ok: false, code: "invalid_argument" });
    if (key === "__proto__" || key === "constructor" || key === "prototype") return send(ws, { t: "ack", req: m.req, ok: false, code: "invalid_argument" });
    const backup = JSON.stringify(d);
    d[field][key] = val;
    if (m.extra && typeof m.extra === "object") for (const [k, v] of Object.entries(m.extra)) if (/^[a-zA-Z]{1,20}$/.test(k) && !["players", "gid", "_v", "wait", "go", "grid", "pid", "mid", "level", "blocked", "manual", "words", "grid", "qs", "ans", "adv"].includes(k)) d[k] = v;
    if (m.score && Number.isInteger(m.score.i) && d.players && d.players[m.score.i]) d.players[m.score.i].score = (d.players[m.score.i].score || 0) + (Number(m.score.add) || 0);
    if (JSON.stringify(d).length > MAX_DOC) { s.docs[id] = JSON.parse(backup); return send(ws, { t: "ack", req: m.req, ok: false, code: "quota_exceeded" }); }   // une partie ne grossit pas sans fin
    d._v = (d._v || 0) + 1; s.touched = Date.now(); scheduleSave(ws.room);
    send(ws, { t: "ack", req: m.req, ok: true });
    const msg = { t: "snap", docs: snapshot(s) }; for (const w of s.sockets) send(w, msg);
    return;
  }
  if (m.t === "tally") {
    // tableau des scores du salon : chaque partie terminée n'est comptée qu'une fois
    const gid = String(m.gid || ""), game = String(m.game || "");
    if (!/^[a-z0-9]{4,12}$/.test(gid) || !Array.isArray(m.results) || m.results.length < 2 || m.results.length > 4) return;
    const st = s.docs.stats && typeof s.docs.stats === "object" ? s.docs.stats : { players: {}, seen: [], players_: 0 };
    st.players = st.players || {}; st.seen = Array.isArray(st.seen) ? st.seen : [];
    if (st.seen.includes(gid)) return;
    st.seen = st.seen.slice(-300).concat(gid);
    const best = Math.max(...m.results.map(r => Number(r.score) || 0));
    for (const r of m.results) {
      const name = String(r.name || "").trim().slice(0, 14); if (!name) continue;
      const key = name.toLowerCase();
      const p = st.players[key] || { name, wins: 0, games: 0, points: 0, best: 0, byGame: {} };
      p.name = name; p.games++; p.points += Number(r.score) || 0; p.best = Math.max(p.best, Number(r.score) || 0);
      const win = (Number(r.score) || 0) === best; if (win) p.wins++;
      p.byGame = p.byGame || {}; const bg = p.byGame[game] || { w: 0, g: 0 }; bg.g++; if (win) bg.w++; p.byGame[game] = bg;
      p.last = Date.now(); st.players[key] = p;
    }
    st.updated = Date.now(); st._v = (st._v || 0) + 1; s.docs.stats = st; s.touched = Date.now(); scheduleSave(ws.room);
    const msg = { t: "snap", docs: snapshot(s) }; for (const w of s.sockets) send(w, msg);
    return;
  }
  if (m.t === "presence") {
    const p = m.presence && typeof m.presence === "object" ? m.presence : {};
    if (JSON.stringify(p).length > 4000) return;
    if (!ws.solo) p.name = ws.user;            // le nom affiché aux autres est celui du compte
    ws.presence = p; return broadcastPeers(s);
  }
}

// ---------- pseudos (registre unique, code secret à 4 chiffres) ----------
// Un pseudo = 2 à 7 caractères A-Z 0-9 @ # _. Le code secret n'est jamais stocké en clair (scrypt + sel).
// Chaque appareil reçoit un jeton : le code n'est redemandé que sur un nouvel appareil.
// 26/11 : comptes invités « INVITE1450 » (créés tout seuls pour jouer à plusieurs sans s'inscrire ; jamais réattribués)
const GUEST_RE = /^INVITE\d{4,5}$/;
const isGuest = n => GUEST_RE.test(String(n || ""));
const INV_S = 180 * 86400;   // un invité est oublié 6 mois après sa dernière partie
const PSEUDO_RE = /^(?:[A-Z0-9@#_]{2,7}|INVITE\d{4,5})$/;
const PLAYERS_FILE = path.join(DATA_DIR, "players.json");
const players = new Map();           // pseudo -> { h, salt, toks:[sha256], salons:{CODE:ts}, c }
let playersLoaded = false;
try { const o = JSON.parse(fs.readFileSync(PLAYERS_FILE, "utf8")); for (const k in o) players.set(k, o[k]); } catch {}
const sha = t => crypto.createHash("sha256").update(t).digest("hex");
// 19/12 (Juvenal : « fluidifier le multijoueur ») : calcul du code secret hors du fil principal (scryptSync figeait toutes les parties ~50 ms, bien plus sur Render)
const hashPin = (pin, salt) => new Promise((ok, ko) => crypto.scrypt(String(pin), salt, 32, (e, k) => e ? ko(e) : ok(k.toString("hex"))));
async function getPlayer(name) {
  if (players.has(name)) return players.get(name);
  if (REDIS) { try { const v = await redis(["GET", "pl:" + name]); if (v) { const p = JSON.parse(v); players.set(name, p); if (migratePts(p)) savePlayer(name); return p; } } catch (e) { console.error("Lecture Redis (pseudo) :", e.message); } }
  return null;
}
// lecture stricte : une panne de stockage est une erreur, pas un historique vide
async function getPlayerStrict(name) {
  if (players.has(name)) return players.get(name);
  if (!REDIS) return null;
  const v = await redis(["GET", "pl:" + name]); if (!v) return null;
  const p = JSON.parse(v); if (!players.has(name)) { players.set(name, p); if (migratePts(p)) savePlayer(name); } return players.get(name);
}
let plTimer = null;
function savePlayer(name) {
  const p = players.get(name);
  if (REDIS && p) redis(["SET", "pl:" + name, JSON.stringify(p), ...(p.guest ? ["EX", String(INV_S)] : [])]).catch(e => console.error("Écriture Redis (pseudo) :", e.message));
  clearTimeout(plTimer); plTimer = setTimeout(() => { try { fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(PLAYERS_FILE, JSON.stringify(Object.fromEntries(players))); } catch {} }, 1500);
}
const fails = new Map();             // pseudo ou ip -> { n, until }
// blocage progressif : max erreurs → blocage ms, puis 2×, 4×… (24 h au plus) tant que les erreurs continuent
function locked(k) { const f = fails.get(k); return f && f.until > Date.now() ? Math.ceil((f.until - Date.now()) / 60e3) : 0; }
// 05/12 (contrôle de nuit 🟠2) : le compteur ne vaut que sur une fenêtre de temps (ms) et le niveau de blocage retombe après 24 h calmes
function fail(k, max, ms) {
  const now = Date.now(), f = fails.get(k) || { n: 0, until: 0, lvl: 0, t: now };
  if (now - (f.t || 0) > ms) f.n = 0;
  if (f.lvl && f.until && now - f.until > 24 * 3600e3) f.lvl = 0;
  f.t = now; f.n++; if (f.n >= max) { f.until = now + Math.min(ms * 2 ** f.lvl, 24 * 3600e3); f.lvl++; f.n = 0; } fails.set(k, f);
}
setInterval(() => { const now = Date.now(); for (const [k, f] of fails) if (f.until < now && now - (f.t || 0) > 24 * 3600e3) fails.delete(k); }, 3600e3).unref();
const normPseudo = v => String(v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toUpperCase();
const tokOk = (p, t) => !!(p && t && (p.toks || []).includes(sha(String(t))));
const DUMMY_SALT = crypto.randomBytes(12).toString("hex");
const creating = new Map();          // pseudos en cours de création (deux demandes simultanées) → fin de la création en cours
function newToken(p) { const t = crypto.randomBytes(24).toString("base64url"); p.toks = [sha(t)].concat(p.toks || []).slice(0, 12); return t; }
// ---------- accès aux salons (compte ↔ salon) ----------
// Un salon a trois choses distinctes : son identifiant interne (5 caractères, dans l'adresse),
// son nom affiché et son code d'accès (6 caractères, connu du seul responsable). Rejoindre = nom + code vérifiés ici.
// Redis : sa:ID = { id, name, code, owner, members:{PSEUDO:{t,o}}, c }   sc:CODE = ID
const ACC_FILE = path.join(DATA_DIR, "access.json");
const accs = new Map();              // id -> fiche du salon
const codeIdx = new Map();           // code d'accès -> id
try { const o = JSON.parse(fs.readFileSync(ACC_FILE, "utf8")); for (const id in o) { accs.set(id, o[id]); if (o[id].code) codeIdx.set(o[id].code, id); } } catch {}
const ACODE_CH = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";   // sans I, O, 0, 1 (faciles à confondre)
const ACODE_RE = /^[A-HJ-NP-Z2-9]{6}$/;
const rndStr = (n, ch) => { const a = crypto.randomBytes(n); return [...a].map(x => ch[x % ch.length]).join(""); };
const normName = v => String(v || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
const cleanName = v => String(v || "").replace(/[\u0000-\u001f<>]/g, "").replace(/\s+/g, " ").trim();
async function getAcc(id) {               // lève une erreur si Redis ne répond pas (≠ salon inexistant)
  if (accs.has(id)) return accs.get(id);
  if (!REDIS) return null;
  const v = await redis(["GET", "sa:" + id]);
  if (!v) return null;
  const m = JSON.parse(v); if (!accs.has(id)) { accs.set(id, m); if (m.code) codeIdx.set(m.code, id); }
  return accs.get(id);
}
let accTimer = null;
function saveAcc(m) {
  accs.set(m.id, m);
  if (REDIS) redis(["SET", "sa:" + m.id, JSON.stringify(m)].concat(m.temp ? ["EX", "172800"] : [])).catch(e => console.error("Écriture Redis (salon) :", e.message));
  clearTimeout(accTimer); accTimer = setTimeout(() => { try { fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(ACC_FILE, JSON.stringify(Object.fromEntries(accs))); } catch {} }, 1500);
}
async function idByCode(code) {
  if (codeIdx.has(code)) return codeIdx.get(code);
  if (!REDIS) return null;
  return await redis(["GET", "sc:" + code]);
}
async function reserveCode(id) {          // code d'accès unique (réservation atomique)
  for (let i = 0; i < 20; i++) {
    const c = rndStr(6, ACODE_CH);
    if (codeIdx.has(c)) continue;
    if (REDIS && (await redis(["SET", "sc:" + c, id, "NX"])) !== "OK") continue;
    codeIdx.set(c, id); return c;
  }
  throw new Error("code");
}
const accCreating = new Map();            // id -> Promise (création en cours)
async function createAcc(id, name, owner) {
  if (accCreating.has(id)) return accCreating.get(id);
  const pr = (async () => {
    const ex = await getAcc(id); if (ex) return { m: ex, created: false };
    const m = { id, name: cleanName(name).slice(0, 40) || "Salon " + id, code: null, owner: owner || null, members: {}, c: Date.now() };
    if (REDIS && (await redis(["SET", "sa:" + id, JSON.stringify(m), "NX"])) !== "OK") return { m: await getAcc(id), created: false };
    m.code = await reserveCode(id); saveAcc(m); return { m, created: true };
  })();
  accCreating.set(id, pr);
  try { return await pr; } finally { accCreating.delete(id); }
}
function addMember(m, name, p) {          // sans doublon : une seule entrée par pseudo
  const now = Date.now(); const had = !!m.members[name];
  if (!had) m.members[name] = { t: now, o: now };
  p.acc = p.acc || {}; p.acc[m.id] = p.acc[m.id] || now;
  return had;
}
// Reprise des anciens salons : les salons déjà liés au compte deviennent des accès (une seule fois par compte).
async function migratePlayer(name, p) {
  if (p.migS) return;
  await backupReady;
  for (const [id, t] of Object.entries(p.salons || {})) {
    if (!CODE_RE.test(id)) continue;
    let m = await getAcc(id);
    if (!m) {
      await loadSalon(id); const s = salons.get(id);
      if (!s || !Object.keys(s.docs).length) continue;            // salon vide ou expiré : rien à reprendre
      const nm = s.docs.meta && typeof s.docs.meta.name === "string" ? s.docs.meta.name : "";
      m = (await createAcc(id, nm, null)).m;
    }
    if (!m.members[name]) { m.members[name] = { t: Date.now(), o: Number(t) || Date.now() }; saveAcc(m); }
    p.acc = p.acc || {}; p.acc[id] = Number(t) || Date.now();
  }
  p.migS = 1; savePlayer(name);
}
// 23/11 : remis — supprimé par erreur par l'audit de 3 h (il sert à « Mes salons » : joueurs connectés, parties ouvertes)
function liveInfo(id) {
  const s = salons.get(id); let live = 0, open = 0;
  if (s) { live = s.sockets.size; for (const k in s.docs) { const d = s.docs[k]; if (d && d.players && !d.solo && !d.done) open++; } }
  return { live, open };
}
// liste complète des salons accessibles, du plus récemment ouvert au plus ancien
async function salonList(name, p) {
  await migratePlayer(name, p);
  const ids = Object.keys(p.acc || {});
  const ms = await Promise.all(ids.map(id => getAcc(id)));
  const list = []; let changed = false;
  ms.forEach((m, i) => {
    if (!m || !m.members[name]) { delete p.acc[ids[i]]; changed = true; return; }   // accès retiré
    const own = m.owner === name;
    list.push({ code: m.id, name: m.name, o: m.members[name].o || 0, role: own ? "owner" : "member", ...(own ? { acode: m.code, members: Object.keys(m.members), pend: Object.keys(m.pend || {}) } : {}), ...liveInfo(m.id) });
  });
  if (changed) savePlayer(name);
  return list.sort((a, b) => b.o - a.o);
}
// fermer les connexions d'un joueur qui n'a plus accès
function evict(id, who) {
  const s = salons.get(id); if (!s) return;
  for (const w of [...s.sockets]) if (w.user === who) { send(w, { t: "error", code: "forbidden", msg: "Tu n'as plus accès à ce salon." }); s.sockets.delete(w); w.room = null; }
  broadcastPeers(s);
}
async function salonApi(route, name, p, b, ip, out, bad) {
  const ROUTES = ["salons", "sjoin", "screate", "skick", "scode", "sleave", "sdelete", "sdecide"];
  if (!ROUTES.includes(route)) return undefined;
  try {
    if (route === "salons") return out(200, { salons: await salonList(name, p) });
    if (route === "screate") {
      const nm = cleanName(b.sname);
      if (!nm || nm.length > 40) return bad("sname", "Nom du salon : 1 à 40 caractères.");
      let id = null;
      for (let i = 0; i < 20 && !id; i++) {
        const c = rndStr(5, ACODE_CH);
        if (salons.has(c) || accs.has(c)) continue;
        if (REDIS && await redis(["EXISTS", "salon:" + c])) continue;
        const r = await createAcc(c, nm, name); if (r.created) id = c;
      }
      if (!id) return out(503, { error: "indispo", msg: "Serveur occupé, réessaie dans un instant." });
      const m = accs.get(id); addMember(m, name, p); saveAcc(m); savePlayer(name);
      return out(200, { msg: "Salon créé.", salon: { code: id, name: m.name, role: "owner", acode: m.code }, salons: await salonList(name, p) });
    }
    if (route === "sjoin") {
      const nm = cleanName(b.sname); const code = String(b.scode || "").toUpperCase().replace(/[\s-]/g, "");
      if (!nm || nm.length > 40) return bad("sname", "Nom du salon : 1 à 40 caractères.");
      if (!ACODE_RE.test(code)) return bad("scode", "Code d'accès : 6 caractères (lettres et chiffres).");
      const lk = locked("sj:" + name) || locked("sjip:" + ip);
      if (lk) return out(429, { error: "trop", msg: "Trop d'essais. Réessaie dans " + lk + " min." });
      const id = await idByCode(code); const m = id ? await getAcc(id) : null;
      if (!m || m.code !== code || normName(m.name) !== normName(nm)) {
        fail("sj:" + name, 5, 15 * 60e3); fail("sjip:" + ip, 30, 15 * 60e3);
        return out(403, { error: "refus", msg: "Impossible de rejoindre ce salon. Vérifie le nom et le code, ou contacte le responsable." });
      }
      fails.delete("sj:" + name);
      if (m.members[name]) { addMember(m, name, p); savePlayer(name); return out(200, { already: true, msg: "Tu as déjà accès à ce salon.", salon: { code: m.id, name: m.name }, salons: await salonList(name, p) }); }
      // 14/12 (Juvenal) : entrée directe avec le lien d'invitation (ou le nom + le code) ; si le lien a trop circulé, le responsable change le code
      if (Object.keys(m.members).length >= 100) return out(429, { error: "trop", msg: "Ce salon est complet (100 joueurs)." });
      if (m.pend && m.pend[name]) { delete m.pend[name]; await LOBBY.boxDel(m.owner, x => x.kind === "dem" && x.salon === m.id && x.from === name); }
      addMember(m, name, p); saveAcc(m); savePlayer(name);
      return out(200, { joined: true, msg: "Bienvenue dans le salon « " + m.name + " » !", salon: { code: m.id, name: m.name }, salons: await salonList(name, p) });
    }
    // un membre quitte un salon : il n'en est plus membre (pour revenir : nom + code d'accès, ou lien du responsable)
    if (route === "sleave") {
      const lid = String(b.salon || "").toUpperCase(); const lm = CODE_RE.test(lid) ? await getAcc(lid) : null;
      if (!lm || !lm.members[name]) { if (p.acc && p.acc[lid]) { delete p.acc[lid]; savePlayer(name); } return out(200, { msg: "Tu n'es plus membre de ce salon.", salons: await salonList(name, p) }); }
      if (lm.owner === name) return bad("salon", "Tu es le responsable de ce salon : tu ne peux pas le quitter.");
      delete lm.members[name]; saveAcc(lm); if (p.acc) delete p.acc[lid]; savePlayer(name); evict(lid, name);
      return out(200, { msg: "Tu as quitté le salon « " + lm.name + " ».", salons: await salonList(name, p) });
    }
    // actions du responsable
    const id = String(b.salon || "").toUpperCase();
    const m = CODE_RE.test(id) ? await getAcc(id) : null;
    if (!m || m.owner !== name) return out(403, { error: "droits", msg: "Seul le responsable du salon peut faire cela." });
    // 26/11 : le responsable accepte ou refuse une demande d'entrée ; le demandeur reçoit la réponse dans sa boîte
    if (route === "sdecide") {
      const who = normPseudo(b.member); const ok = !!b.ok;
      await LOBBY.boxDel(name, x => x.kind === "dem" && x.salon === id && x.from === who);
      if (!m.pend || !m.pend[who]) return out(200, { msg: m.members[who] ? who + " est déjà membre." : "Cette demande a déjà été traitée.", members: Object.keys(m.members), pend: Object.keys(m.pend || {}) });
      delete m.pend[who];
      if (ok) { const q = await getPlayer(who); if (q) { addMember(m, who, q); savePlayer(who); } }
      saveAcc(m);
      await LOBBY.boxAdd(who, { kind: "rep", salon: id, sname: m.name, ok });
      return out(200, { msg: ok ? who + " fait maintenant partie du salon." : "Demande de " + who + " refusée.", members: Object.keys(m.members), pend: Object.keys(m.pend) });
    }
    if (route === "skick") {
      const who = normPseudo(b.member);
      if (who === name) return bad("member", "Le responsable ne peut pas se retirer lui-même.");
      if (!m.members[who]) return out(200, { msg: "Ce joueur n'a pas accès à ce salon.", members: Object.keys(m.members) });
      delete m.members[who]; saveAcc(m);
      const q = await getPlayer(who); if (q && q.acc) { delete q.acc[id]; savePlayer(who); }
      evict(id, who);
      return out(200, { msg: "Accès retiré.", members: Object.keys(m.members) });
    }
    // le responsable supprime son salon : plus personne n'y a accès, le code d'accès ne marche plus (19/11/2026)
    if (route === "sdelete") {
      for (const w of Object.keys(m.members)) {
        if (w === name) { if (p.acc) delete p.acc[id]; continue; }
        const q = await getPlayer(w); if (q && q.acc && q.acc[id]) { delete q.acc[id]; savePlayer(w); }
        evict(id, w);
      }
      evict(id, name);
      const old = m.code; m.members = {}; m.code = null; m.deleted = Date.now(); saveAcc(m); savePlayer(name);
      if (old) { codeIdx.delete(old); if (REDIS) redis(["DEL", "sc:" + old]).catch(() => {}); }
      const live = salons.get(id); if (live && !live.sockets.size) salons.delete(id);
      return out(200, { msg: "Salon « " + m.name + " » supprimé.", salons: await salonList(name, p) });
    }
    if (route === "scode") {
      const old = m.code; m.code = await reserveCode(id); saveAcc(m);
      codeIdx.delete(old); if (REDIS) redis(["DEL", "sc:" + old]).catch(() => {});
      return out(200, { msg: "Nouveau code créé. L'ancien ne fonctionne plus.", acode: m.code });
    }
  } catch (e) {
    console.error("Salons :", e.message);   // jamais de code d'accès dans les journaux
    return out(503, { error: "indispo", msg: route === "salons" ? "Impossible de charger tes salons. Réessaie." : "Serveur occupé, réessaie dans un instant." });
  }
}
// 27/11 : suppression définitive d'un compte et des données liées (salons, classements, skin, Mot du jour, énigme, boîte de messages)
async function deleteAccount(name, p) {
  for (const id of Object.keys(p.acc || {})) {
    try {
      const m = await getAcc(id); if (!m) continue;
      if (m.owner === name) {        // salon dont il est responsable : supprimé pour tous (comme « Supprimer ce salon »)
        for (const w of Object.keys(m.members)) { if (w === name) continue; const q = await getPlayer(w); if (q && q.acc && q.acc[id]) { delete q.acc[id]; savePlayer(w); } evict(id, w); }
        evict(id, name); const old = m.code; m.members = {}; m.pend = {}; m.code = null; m.deleted = Date.now(); saveAcc(m);
        if (old) { codeIdx.delete(old); if (REDIS) redis(["DEL", "sc:" + old]).catch(() => {}); }
      } else if (m.members[name] || (m.pend && m.pend[name])) { delete m.members[name]; if (m.pend) delete m.pend[name]; saveAcc(m); evict(id, name); }
    } catch (e) { console.error("Suppression (salon) :", e.message); }
  }
  const days = []; for (let t = Date.UTC(2026, 10, 20); ; t += 864e5) { const d = new Date(t).toISOString().slice(0, 10).replace(/-/g, ""); if (d > parisDay()) break; days.push(d); }
  MJ.forget(name, days); for (const d of days) { const m = EN_MEM.get(d); if (m) m.delete(name); }
  rankMem.delete(name); skinMem.delete(name);
  if (REDIS) {
    await redis(["DEL", "pl:" + name]);
    await Promise.all([redis(["ZREM", "rank", name]), redis(["ZREM", "mj:pts", name]), redis(["HDEL", "skins", name]), redis(["DEL", "bx:" + name])].map(x => x.catch(() => {})));
    for (const d of days) { redis(["HDEL", "mj:" + d, name]).catch(() => {}); redis(["HDEL", "en:" + d, name]).catch(() => {}); }
  }
  players.delete(name); fails.delete("pl:" + name); savePlayer(name);   // sans Redis : réécrit le fichier des comptes sans lui
}
// Sauvegarde avant la reprise des comptes : copie unique de tous les comptes (pl:*) dans bak:pl:AAAAMMJJ.
async function backupPlayers() {
  const tag = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  if (!REDIS) { try { if (fs.existsSync(PLAYERS_FILE) && !fs.existsSync(PLAYERS_FILE + ".bak-acces")) fs.copyFileSync(PLAYERS_FILE, PLAYERS_FILE + ".bak-acces"); } catch {} return; }
  try {
    if (await redis(["EXISTS", "bak:pl:done"])) return;
    const all = {}; let cur = "0";
    do { const r = await redis(["SCAN", cur, "MATCH", "pl:*", "COUNT", "200"]); cur = String(r[0]); const keys = r[1] || [];
      if (keys.length) { const vals = await redis(["MGET", ...keys]); keys.forEach((k, i) => { if (vals[i]) all[k] = vals[i]; }); } } while (cur !== "0");
    await redis(["SET", "bak:pl:" + tag, JSON.stringify(all)]);
    await redis(["SET", "bak:pl:done", tag]);
    console.log("Sauvegarde des comptes faite : bak:pl:" + tag + " (" + Object.keys(all).length + " comptes)");
  } catch (e) { console.error("Sauvegarde des comptes impossible :", e.message); }
}
const backupReady = backupPlayers();

// ---------- sauvegardes automatiques (9/11/2026) ----------
// Une copie par jour de toutes les données durables (comptes, points, classements, skins, salons enregistrés…), gardée 7 jours
// dans Redis sous bak:auto:AAAAMMJJ (découpée en morceaux de 400 Ko). Les parties en cours (salon:*) et les sauvegardes elles-mêmes
// ne sont pas copiées. ADMIN_KEY (variable Render) permet de lister, télécharger et restaurer : /admin/sauvegardes?key=…
const BAK_KEEP_S = 8 * 86400, BAK_CHUNK = 400000;
const bakSkip = k => /^(bak:|salon:)/.test(k);
const parisDay = (d = new Date()) => d.toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" }).replace(/-/g, "");
const PUSH = require("./push")(redis, parisDay, () => REDIS, {
  mot: () => { const w = MJ.wordOf(parisDay()); return { l: w[0], n: w.length }; },
  hier: async () => { const l = (await MJ.dayList(parisDay(new Date(Date.now() - 864e5)))).list || []; return { joue: l.length, trouve: l.filter(x => x.ok).length }; },
  joueur: async n => { const p = await getPlayer(n); if (!p) return null; const st = (await MJ.load(parisDay())).get(n), reste = []; if (!(st && (st.ok || (st.t || []).length >= 6))) reste.push("Mot du jour"); for (const [k, D] of [["Libère Pop", LP], ["La Ronde", LR], ["Bille Pop", BP]]) if (!D.fait(p)) reste.push(k); return { serie: serieOf(p), reste }; } });   // 12/12 : notification « nouveau Mot du jour » (push.js)
async function bakSnapshot() {
  const keys = []; let cur = "0";
  do { const r = await redis(["SCAN", cur, "COUNT", "500"]); cur = String(r[0]); (r[1] || []).forEach(k => { if (!bakSkip(k)) keys.push(k); }); } while (cur !== "0");
  const data = {};
  for (const k of keys) {
    const type = await redis(["TYPE", k]); let v;
    if (type === "string") v = await redis(["GET", k]);
    else if (type === "hash") v = await redis(["HGETALL", k]);
    else if (type === "zset") v = await redis(["ZRANGE", k, "0", "-1", "WITHSCORES"]);
    else if (type === "set") v = await redis(["SMEMBERS", k]);
    else if (type === "list") v = await redis(["LRANGE", k, "0", "-1"]);
    else continue;
    const ttl = await redis(["PTTL", k]);
    data[k] = { type, v, ttl: ttl > 0 ? ttl : 0 };
  }
  return data;
}
async function writeBackup(tag) {
  const data = await bakSnapshot(), txt = JSON.stringify({ v: 1, at: new Date().toISOString(), keys: data });
  const n = Math.ceil(txt.length / BAK_CHUNK) || 1;
  for (let i = 0; i < n; i++) await redis(["SET", "bak:auto:" + tag + ":" + i, txt.slice(i * BAK_CHUNK, (i + 1) * BAK_CHUNK), "EX", String(BAK_KEEP_S)]);
  await redis(["SET", "bak:auto:" + tag, JSON.stringify({ parts: n, keys: Object.keys(data).length, bytes: txt.length, at: new Date().toISOString() }), "EX", String(BAK_KEEP_S)]);
  return { tag, keys: Object.keys(data).length, bytes: txt.length };
}
async function readBackup(tag) {
  const meta = JSON.parse(await redis(["GET", "bak:auto:" + tag]) || "null"); if (!meta) return null;
  let txt = ""; for (let i = 0; i < meta.parts; i++) { const part = await redis(["GET", "bak:auto:" + tag + ":" + i]); if (part == null) throw new Error("morceau manquant"); txt += part; }
  return JSON.parse(txt);
}
async function listBackups() {
  const out = []; let cur = "0";
  do { const r = await redis(["SCAN", cur, "MATCH", "bak:auto:*", "COUNT", "500"]); cur = String(r[0]); (r[1] || []).forEach(k => { const t = k.slice(9); if (!/:\d+$/.test(t)) out.push(t); }); } while (cur !== "0");   // les morceaux (…:0, …:1) ne sont pas listés
  const res = []; for (const t of out.sort().reverse()) { try { res.push(Object.assign({ tag: t }, JSON.parse(await redis(["GET", "bak:auto:" + t])))); } catch (e) {} }
  return res;
}
async function restoreBackup(tag) {
  const b = await readBackup(tag); if (!b) throw new Error("sauvegarde introuvable");
  const safety = await writeBackup("avant-" + new Date().toISOString().slice(0, 16).replace(/[-:T]/g, ""));   // état actuel gardé avant d'écraser
  let n = 0;
  for (const [k, o] of Object.entries(b.keys)) {
    if (bakSkip(k)) continue;
    await redis(["DEL", k]);
    if (o.type === "string") await redis(["SET", k, o.v]);
    else if (o.type === "hash") { const a = Array.isArray(o.v) ? o.v : Object.entries(o.v).flat(); if (a.length) await redis(["HSET", k, ...a.map(String)]); }
    else if (o.type === "zset") { const a = []; for (let i = 0; i < o.v.length; i += 2) a.push(String(o.v[i + 1]), String(o.v[i])); if (a.length) await redis(["ZADD", k, ...a]); }
    else if (o.type === "set") { if (o.v.length) await redis(["SADD", k, ...o.v.map(String)]); }
    else if (o.type === "list") { if (o.v.length) await redis(["RPUSH", k, ...o.v.map(String)]); }
    if (o.ttl) await redis(["PEXPIRE", k, String(o.ttl)]);
    n++;
  }
  // le serveur relit ensuite la base : on vide ce qu'il gardait en mémoire (comptes, fiches de salon, skins)
  players.clear(); accs.clear(); codeIdx.clear(); skinMem.clear(); rankMem.clear();
  return { restored: n, safety: safety.tag };
}
let bakBusy = false;
async function dailyBackup() {
  if (!REDIS || bakBusy) return; bakBusy = true;
  try { const tag = parisDay(); if (!(await redis(["EXISTS", "bak:auto:" + tag]))) { const r = await writeBackup(tag); console.log("Sauvegarde du jour faite : " + r.keys + " clés, " + Math.round(r.bytes / 1024) + " Ko"); } }
  catch (e) { console.error("Sauvegarde du jour impossible :", e.message); }
  finally { bakBusy = false; }
}
setTimeout(dailyBackup, 90e3); setInterval(dailyBackup, 3 * 3600e3);
const ADMIN_KEY = envClean(process.env.ADMIN_KEY);
const PANNES = [];   // 15/12 : journal des pannes sans Redis (essais en local)
const adminOk = k => { if (!ADMIN_KEY || ADMIN_KEY.length < 16) return false; const a = Buffer.from(String(k || "")), b = Buffer.from(ADMIN_KEY); return a.length === b.length && crypto.timingSafeEqual(a, b); };
// ---------- points des joueurs (classement général, progression) ----------
const SKINS = require("./public/d/skins.js");   // catalogue des skins (partagé avec les pages)
const skinMem = new Map();           // pseudo -> habillage porté (pour le classement)
const moisParis = () => Number(new Date().toLocaleString("en-GB", { timeZone: "Europe/Paris", month: "numeric" }));
async function skinsOf(names) {
  const out = {}; names.forEach(n => { if (skinMem.has(n)) out[n] = skinMem.get(n); });
  const miss = names.filter(n => !(n in out));
  if (REDIS && miss.length) { try { const r = await redis(["HMGET", "skins", ...miss]); miss.forEach((n, i) => { if (r[i]) { out[n] = r[i]; skinMem.set(n, r[i]); } }); } catch (e) { console.error("Skins Redis :", e.message); } }
  return out;
}
const rankMem = new Map();           // pseudo -> total (secours sans Redis)
const DAYKEY = () => new Date(Date.now() + 3600e3).toISOString().slice(0, 10);
const SOLO_MULT = { facile: 1, normal: 1.5, moyen: 1.5, difficile: 2 };
const DEGRESSIF = n => n <= 3 ? 1 : n <= 6 ? 0.75 : n <= 10 ? 0.5 : 0.25;
// solde du jour (total en fin de journée) : sert au graphique « Total », qui montre aussi les baisses (conversion en jetons)
function balSnap(p) { p.pts.b = p.pts.b || {}; p.pts.b[DAYKEY()] = p.pts.tot; const k = Object.keys(p.pts.b).sort(); if (k.length > 60) k.slice(0, k.length - 60).forEach(x => delete p.pts.b[x]); }
const ptsOut = p => { const q = p.pts || { tot: 0, g: {}, d: {} }; return { ...q, ever: !!(q.ever || q.tot > 0 || Object.values(q.g || {}).some(v => v > 0)) }; };
// ---------- contrôle des points envoyés par le navigateur ----------
// solo : la partie doit avoir été vue par le serveur (ticket posé à sa 1re sauvegarde) depuis au moins 20 s ; 40 tickets par heure au plus
const SOLO_MIN_MS = Number(process.env.SOLO_MIN_MS) || 20e3, TICKETS_H = 40;
function soloTicket(p, game, gid) {
  gid = String(gid || ""); if (!/^[A-Za-z0-9_-]{3,40}$/.test(gid)) return;
  p.tk = p.tk && typeof p.tk === "object" ? p.tk : {}; const k = game + ":" + gid; if (p.tk[k]) return;
  const now = Date.now(); for (const [x, t] of Object.entries(p.tk)) if (now - t > 24 * 3600e3) delete p.tk[x];
  if (Object.values(p.tk).filter(t => now - t < 3600e3).length >= TICKETS_H) return;
  p.tk[k] = now;
}
// multijoueur : le score retenu est celui de la partie gardée par le serveur, pas celui annoncé par le navigateur
const DOCID = { fleches: "fl", rond: "rond", meles: "meles", culture: "cg", magnetico: "mg", sudoku: "sd" };
function multiScore(game, gid, name) {
  const id = DOCID[game]; if (!id) return null;
  for (const s of salons.values()) {
    const d = s.docs && s.docs[id]; if (!d || d.solo || String(d.gid) !== gid || !Array.isArray(d.players)) continue;
    const me = d.players.find(x => x && String(x.name).toUpperCase() === name.toUpperCase());
    if (!me) return { pts: 0 };
    return { pts: d.done ? Math.max(0, Number(me.score) || 0) : 0, done: !!d.done };
  }
  return null;
}
// ---------- score Motipop (25/11) : un total qui ne dépasse jamais 2 500 ----------
// Chaque partie rapporte ses points « bruts » (barème des jeux, inchangé), puis le total avance d'autant moins qu'il est proche
// de 2 500 : facteur (1 − total / 2 500)^1,6. Repères : 1 000 points bruts → ~750 ; 10 000 → ~2 175 ; 100 000 → ~2 488 (jamais 2 500).
// Cumulé, cela revient à score = 2 500 × (1 − (1 + 0,6 × bruts / 2 500)^(−1/0,6)) : un ancien total se convertit avec la même formule.
const SCORE_MAX = 2500, SCORE_K = 0.6;
const scoreOf = raw => SCORE_MAX * (1 - Math.pow(1 + SCORE_K * Math.max(0, raw) / SCORE_MAX, -1 / SCORE_K));
const rawOf = sc => SCORE_MAX / SCORE_K * (Math.pow(1 - Math.min(SCORE_MAX - 1e-6, Math.max(0, sc)) / SCORE_MAX, -SCORE_K) - 1);
const r2 = x => Math.round(x * 100) / 100;
function scoreAdd(tot, pts) { return Math.min(2499.9, r2(scoreOf(rawOf(tot) + pts))); }
// conversion des anciens totaux (une fois par joueur) : total, soldes du graphique, et répartition par jeu au prorata
function migratePts(p) {
  if (!p || !p.pts || p.pts.v === 2) return false;
  const q = p.pts, old = Number(q.tot) || 0, nw = Math.min(2499.9, r2(scoreOf(old))), k = old > 0 ? nw / old : 1;
  q.tot = nw; for (const g in q.g || {}) q.g[g] = r2(q.g[g] * k);
  for (const d in q.d || {}) for (const g in q.d[d]) q.d[d][g] = r2(q.d[d][g] * k);
  for (const d in q.b || {}) q.b[d] = r2(scoreOf(q.b[d]));
  q.v = 2; q.brut = Math.round(old); return true;
}
// ===== 29/11 : historique des parties du joueur (onglet Profil) : 30 dernières parties, la plus récente d'abord.
// { t, g: jeu, pts: points gagnés, sc: score, vs: [adversaires], res: "g" gagné / "p" perdu / "e" égalité }
// Sans précision (jx absent), les points d'un même jeu seul à moins de 20 min d'écart s'ajoutent à la même ligne (Mot libre, Mot du jour…).
function journal(p, e) {
  if (!p || !e || !e.g) return; p.jx = Array.isArray(p.jx) ? p.jx : [];
  const o = { t: Date.now(), g: String(e.g), pts: Math.round((Number(e.pts) || 0) * 10) / 10 };
  if (e.sc !== undefined) o.sc = Math.round(Number(e.sc) || 0); if (Array.isArray(e.vs) && e.vs.length) o.vs = e.vs.slice(0, 6).map(String); if (e.res) o.res = e.res;
  p.jx.unshift(o); if (p.jx.length > 30) p.jx.length = 30;
  // bilan durable : parties par jeu (et victoires / défaites / égalités à plusieurs), adversaires rencontrés
  p.bil = p.bil && typeof p.bil === "object" ? p.bil : {}; const b = p.bil[o.g] = p.bil[o.g] || [0, 0, 0, 0]; b[0]++; if (o.res) b[{ g: 1, p: 2, e: 3 }[o.res]]++;
  if (o.vs) { p.adv = p.adv && typeof p.adv === "object" ? p.adv : {}; for (const n of o.vs) { const a = p.adv[n] = p.adv[n] || [0, 0, 0]; a[0]++; if (o.res === "g") a[1]++; if (o.res === "p") a[2]++; }
    const k = Object.keys(p.adv); if (k.length > 40) k.sort((x, y) => p.adv[x][0] - p.adv[y][0]).slice(0, k.length - 40).forEach(n => delete p.adv[n]); }
}
// fiche d'un joueur (onglet Profil, et en touchant un joueur du classement) : rang, total, série, points par jeu, bilan, adversaires, dernières parties
async function ficheJoueur(qui) {
  if (!PSEUDO_RE.test(qui) || isGuest(qui)) return [404, { error: "joueur", msg: "Joueur introuvable." }];
  const p = await getPlayer(qui); if (!p || !(p.pts || p.h || p.jx)) return [404, { error: "joueur", msg: "Joueur introuvable." }];
  const r = await topRank(qui), g = (p.pts && p.pts.g) || {}, bil = p.bil || {}, adv = p.adv || {};
  const jeux = Object.keys(JEUX_NOM).filter(k => (g[k] || 0) > 0 || bil[k]).map(k => ({ g: k, nom: JEUX_NOM[k], pts: Math.round(g[k] || 0), n: bil[k] ? bil[k][0] : 0, v: bil[k] ? bil[k][1] : 0, d: bil[k] ? bil[k][2] : 0, e: bil[k] ? bil[k][3] : 0 })).sort((a, b) => b.pts - a.pts);
  const advs = Object.entries(adv).map(([n, a]) => ({ name: n, n: a[0], v: a[1], d: a[2] })).sort((a, b) => b.n - a.n).slice(0, 6);
  const sk = await skinsOf([qui].concat(advs.map(a => a.name))); advs.forEach(a => { if (sk[a.name]) a.skin = sk[a.name]; });
  const jx = (p.jx || []).map(e => ({ ...e, nom: JEUX_NOM[e.g] || e.g }));
  // 27/12 : points des 7 derniers jours, jeu par jeu (graphique du profil)
  const sem = Array.from({ length: 7 }, (_, i) => { const j = new Date(new Date(DAYKEY() + "T12:00:00Z").getTime() - (6 - i) * 864e5).toISOString().slice(0, 10), x = jourPts(p, j) || {};
    const l = Object.entries(x).map(([k, v]) => [k, Math.round(Number(v) || 0)]).filter(e => e[1] > 0 && JEUX_NOM[e[0]]).sort((a, b) => b[1] - a[1]); return { j, p: l.reduce((t, e) => t + e[1], 0), g: l }; });
  const tot = jeux.reduce((s, j) => ({ n: s.n + j.n, v: s.v + j.v, d: s.d + j.d }), { n: 0, v: 0, d: 0 });
  return [200, { name: qui, skin: sk[qui] || "", rang: r.me ? r.me.rank : null, niveau: rangJoueur((p.pts && p.pts.tot) || 0), med: medailles(p), pts: Math.round((p.pts && p.pts.tot) || 0), serie: serieOf(p), fav: favOf(p), favNom: JEUX_NOM[favOf(p)] || "", jeux, adv: advs, jx, sem, parties: tot.n, victoires: tot.v, defaites: tot.d, actif: !!(p.seen && Date.now() - p.seen < 3600e3), cour: courOut(p, false) }];
}
function journalSolo(p, game, pts) {
  p.jx = Array.isArray(p.jx) ? p.jx : []; const d = p.jx[0];
  if (d && d.g === game && !d.vs && d.sc === undefined && Date.now() - d.t < 20 * 60e3) { d.pts = Math.round((d.pts + pts) * 10) / 10; d.t = Date.now(); return; }
  journal(p, { g: game, pts });
}
// 26/12 (Juvenal) : toutes les parties de Mot libre sont dans l'historique, même après le plafond de points du jour et même perdues.
// Les mots joués à moins de 20 min d'écart font une seule ligne : début (t0), fin (t), nombre de mots (k) et de mots trouvés (f).
function journalMl(p, id, pts, trouve) {
  p.mlj = Array.isArray(p.mlj) ? p.mlj : []; if (p.mlj.includes(id)) return; p.mlj = [id, ...p.mlj].slice(0, 12);
  p.jx = Array.isArray(p.jx) ? p.jx : []; const d = p.jx[0], n = trouve ? 1 : 0;
  if (d && d.g === "motlibre" && !d.vs && d.sc === undefined && Date.now() - d.t < 20 * 60e3) { d.t0 = d.t0 || d.t; d.t = Date.now(); if (d.k) { d.k++; d.f += n; } d.pts = Math.round((d.pts + pts) * 10) / 10; return; }
  journal(p, { g: "motlibre", pts }); Object.assign(p.jx[0], { k: 1, f: n });
}
// 30/11 : comptes de test, jamais au classement (Juvenal : « TESTTEL ne doit pas être dans le classement »)
const HORS_CLASSEMENT = new Set(["TESTTEL"]);
async function horsClassement() {
  const day = DAYKEY(), wk = weekOf(day), cles = ["d:" + day, "w:" + wk, "m:" + day.slice(0, 7), ...ROIS.map(g => "w:" + wk + ":g:" + g)];
  for (const name of HORS_CLASSEMENT) {
    try {
      const p = await getPlayer(name); if (p) { p.pts = { tot: 0, g: {}, d: {}, v: 2 }; if (p.mj) p.mj.pts = 0; savePlayer(name); }
      rankMem.delete(name); for (const m of PER.values()) m.delete(name);
      if (REDIS) await Promise.all([redis(["ZREM", "rank", name]), redis(["ZREM", "mj:pts", name]), ...cles.map(k => redis(["ZREM", "rank:" + k, name]))].map(x => x.catch(() => {})));
    } catch (e) { console.error("Hors classement :", e.message); }
  }
}
setTimeout(() => { horsClassement(); }, 8000);
const PER_MAX = 1e6;
// points bruts d'un joueur sur des jours donnés (classements du jour et de la semaine) ; avant le 06/12, seuls les points du général existaient
const perBrut = (p, days) => { let t = 0; const R = (p && p.pts && p.pts.r) || {}; for (const k of days) for (const g in R[k] || {}) t += Number(R[k][g]) || 0; return t; };
const jourPts = (p, day) => { const q = (p && p.pts) || {}; return (q.r && q.r[day]) || (q.d && q.d[day]) || null; };
async function addPoints(name, p, game, raw, jx) {
  if (HORS_CLASSEMENT.has(name)) { if (jx !== false) journal(p, { ...(jx || {}), g: game }); return 0; }
  p.pts = p.pts || { tot: 0, g: {}, d: {}, v: 2 }; LEC.clear();   // les classements gardés 15 s sont recalculés après une partie
  if (migratePts(p)) rankMem.set(name, p.pts.tot);
  const before = p.pts.tot, pts = r2(scoreAdd(before, raw) - before);   // ce que la partie ajoute vraiment au total
  p.pts.brut = Math.round((p.pts.brut || 0) + raw);
  p.pts.tot = r2(before + pts); p.pts.g[game] = r2((p.pts.g[game] || 0) + pts);
  if (pts > 0) p.pts.ever = 1;                       // a déjà accumulé des points (reste vrai même si le total revient à zéro)
  const day = DAYKEY(); const d = p.pts.d[day] || {}; d[game] = r2((d[game] || 0) + pts); p.pts.d[day] = d;
  balSnap(p);
  if (jx && typeof jx === "object") journal(p, { ...jx, g: game, pts: (jx.pts || 0) + pts }); else if (jx !== false && pts > 0 && game !== "poker") journalSolo(p, game, pts);
  const days = Object.keys(p.pts.d).sort(); if (days.length > 60) days.slice(0, days.length - 60).forEach(k => delete p.pts.d[k]);
  // 06/12 (Juvenal) : les classements du jour et de la semaine comptent les points du jeu tels quels (points bruts),
  // sans la courbe du classement général : ces classements repartent de zéro chaque jour / chaque lundi, donc pas besoin
  // de freiner le total. Seule limite : 1 000 000 de points au plus par joueur et par période. Le général garde sa courbe (2 500 au plus).
  const brut = Math.max(0, Number(raw) || 0), wk = weekOf(day); let addD = 0, addW = 0, addM = 0;
  if (brut > 0) { p.pts.r = p.pts.r || {}; const rd = p.pts.r[day] = p.pts.r[day] || {};
    const totJ = perBrut(p, [day]), totS = perBrut(p, weekDays(wk)), totM = perBrut(p, monthDays(day.slice(0, 7)));
    addD = r2(Math.min(brut, Math.max(0, PER_MAX - totJ))); addW = r2(Math.min(brut, Math.max(0, PER_MAX - totS))); addM = r2(Math.min(brut, Math.max(0, PER_MAX - totM)));
    rd[game] = r2((rd[game] || 0) + brut);
    const rk = Object.keys(p.pts.r).sort(); if (rk.length > 60) rk.slice(0, rk.length - 60).forEach(k => delete p.pts.r[k]); }
  if (!isGuest(name)) {                             // un invité n'entre pas au classement (ses points le suivront dans son compte)
    p.seen = Date.now(); if (addD > 0) perInc("d:" + day, name, addD).catch(() => {}); if (addW > 0) { perInc("w:" + wk, name, addW); perInc("w:" + wk + ":g:" + game, name, addW); } if (addM > 0) perInc("m:" + day.slice(0, 7), name, addM);
    rankMem.set(name, p.pts.tot);
    if (REDIS) redis(["ZADD", "rank", String(p.pts.tot), name]).catch(e => console.error("Classement Redis :", e.message));
  }
  return pts;
}
// ===== 06/12 : COURONNES (Juvenal) — Roi ou Reine du jour, de la semaine et du mois =====
// À la fin de chaque jour (minuit, heure de Paris), de chaque semaine (dimanche soir) et de chaque mois, le 1er du classement
// de la période reçoit une couronne sur son profil (pastille rouge jusqu'à ce qu'il l'ouvre). Les derniers couronnés sont
// affichés à tous (classement, accueil, fiche du joueur). Une période n'est couronnée qu'une seule fois (même si le serveur redémarre).
const COUR_MEM = new Set(); let courLast = {};
const courTitre = (p, k) => (p && p.titre === "reine" ? "Reine" : "Roi") + (k === "d" ? " du jour" : k === "w" ? " de la semaine" : " du mois");
function courOut(p, moi) { const c = (p && p.cour) || {}; const o = { d: c.d || 0, w: c.w || 0, m: c.m || 0, h: (c.h || []).slice(0, 20), titre: (p && p.titre) || "roi" }; if (moi) o.neuf = c.neuf || 0; return o; }
async function courDerniers() {
  if (REDIS) { try { const v = await redis(["HGETALL", "cour:last"]); if (Array.isArray(v)) { const o = {}; for (let i = 0; i < v.length; i += 2) { try { o[v[i]] = JSON.parse(v[i + 1]); } catch {} } courLast = o; } } catch {} }
  const sk = await skinsOf(Object.values(courLast).map(x => x.name)); const o = {};
  for (const k of ["d", "w", "m"]) if (courLast[k]) { const p = await getPlayer(courLast[k].name); o[k] = { ...courLast[k], titre: courTitre(p, k), skin: sk[courLast[k].name] || "" }; }
  return o;
}
async function couronner() {
  const today = DAYKEY(), hier = new Date(new Date(today + "T12:00:00Z").getTime() - 864e5).toISOString().slice(0, 10);
  const semPassee = new Date(new Date(weekOf(today) + "T12:00:00Z").getTime() - 7 * 864e5).toISOString().slice(0, 10);
  const moisPasse = new Date(new Date(today.slice(0, 7) + "-01T12:00:00Z").getTime() - 864e5).toISOString().slice(0, 7);
  for (const [k, key, per] of [["d", "d:" + hier, hier], ["w", "w:" + semPassee, semPassee], ["m", "m:" + moisPasse, moisPasse]]) {
    try {
      if (COUR_MEM.has(key)) continue;
      if (REDIS) { const ok = await redis(["SET", "cour:fait:" + key, "1", "NX", "EX", String(120 * 86400)]); if (ok !== "OK") { COUR_MEM.add(key); continue; } }
      COUR_MEM.add(key);
      await perEnsure(key); const t = await perTop(key, 1, null), top = t.top[0];
      if (!top || HORS_CLASSEMENT.has(top.name)) continue;
      const p = await getPlayer(top.name); if (!p) continue;
      const c = p.cour = p.cour || { d: 0, w: 0, m: 0, h: [], neuf: 0 };
      if ((c.h || []).some(e => e.k === k && e.per === per)) continue;   // déjà couronné pour cette période
      c[k] = (c[k] || 0) + 1; c.neuf = (c.neuf || 0) + 1; c.h = Array.isArray(c.h) ? c.h : [];
      c.h.unshift({ k, per, pts: top.pts, t: Date.now(), n: t.total }); if (c.h.length > 60) c.h.length = 60;
      savePlayer(top.name);
      const rec = { name: top.name, per, pts: top.pts, t: Date.now(), n: t.total }; courLast[k] = rec;
      if (REDIS) await redis(["HSET", "cour:last", k, JSON.stringify(rec)]); LEC.clear();
      console.log("Couronne " + key + " : " + top.name + " (" + top.pts + " pts)");
    } catch (e) { console.error("Couronnes :", e.message); }
  }
}
setTimeout(() => { couronner(); setInterval(couronner, 5 * 60e3); }, 20e3);
// ===== 29/11 : statistiques du classement (Juvenal : « le classement général doit avoir un gros impact ») =====
// classements de la semaine (lundi → dimanche, heure de Paris), du jour et de chaque jeu dans la semaine ; tendance depuis le matin ;
// série de jours joués ; jeu préféré ; joueur actif dans l'heure. Les points jour par jour (p.pts.d, 60 jours) restent la référence :
// si un classement de période manque (redémarrage, première visite), il est reconstruit à partir d'eux.
const JEUX_NOM = { rebus: "Rébus Pop", cascade: "Cascade", liberepop: "Libère Pop", laronde: "La Ronde", billepop: "Bille Pop", bombe: "Bombe à mots", serpent: "Serpent des mots", tranche: "Tranche-mots", vraifaux: "Vrai ou faux", motdujour: "Mot du jour", motlibre: "Mot libre", magnetico: "Magnético", fleches: "Mots fléchés", meles: "Mots mêlés", rond: "Tourniquet", culture: "Culture G", sudoku: "Sudoku", poker: "Wordflush", enigme: "Énigme", mot: "Mot du jour" };
const ROIS = ["motdujour", "motlibre", "magnetico", "fleches", "meles", "tranche", "vraifaux"];
const weekOf = day => { const d = new Date(day + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7); return d.toISOString().slice(0, 10); };
// 06/12 : jours d'un mois « AAAA-MM » (classement du mois)
const monthDays = mo => { const out = [], d = new Date(mo + "-01T12:00:00Z"); while (d.toISOString().slice(0, 7) === mo) { out.push(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() + 1); } return out; };
const weekDays = wk => Array.from({ length: 7 }, (_, i) => { const d = new Date(wk + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + i); return d.toISOString().slice(0, 10); });
const PER = new Map();   // sans Redis (et copie locale) : "w:2026-11-23" → Map(nom → points)
function perInc(key, name, pts) {
  const m = PER.get(key) || new Map(); m.set(name, r2((m.get(name) || 0) + pts)); PER.set(key, m);
  if (PER.size > 120) PER.delete(PER.keys().next().value);
  return !REDIS ? Promise.resolve() : redis(["ZINCRBY", "rank:" + key, String(pts), name]).then(() => redis(["EXPIRE", "rank:" + key, String((key.startsWith("m:") ? 70 : 22) * 86400)])).catch(() => {});
}
async function rankNames(n) { if (REDIS) { try { const v = await redis(["ZREVRANGE", "rank", "0", String(n - 1)]); if (Array.isArray(v)) return v; } catch {} } return [...rankMem].sort((a, b) => b[1] - a[1]).slice(0, n).map(x => x[0]); }
const perOk = new Set(); let perDebut = "";
// reconstruit « w:<lundi> » (+ ses classements par jeu) ou « d:<jour> » à partir des points jour par jour des 500 premiers joueurs
async function perEnsure(key) {
  if (perOk.has(key)) return; perOk.add(key);
  if (REDIS) { try {
    if (await redis(["EXISTS", "rank:" + key + ":ok"])) return;
    // ces classements sont tenus à jour partie par partie depuis leur mise en service : seule une période déjà commencée à ce moment-là est à reconstruire
    if (!perDebut) { await redis(["SET", "rank:per:debut", DAYKEY(), "NX"]); perDebut = String(await redis(["GET", "rank:per:debut"]) || DAYKEY()); }
    if (!key.startsWith("m:") && key.slice(2, 12) > perDebut) { await redis(["SET", "rank:" + key + ":ok", "1", "EX", String(22 * 86400)]); return; }
  } catch { return; } }
  const days = key.startsWith("w:") ? weekDays(key.slice(2)) : key.startsWith("m:") ? monthDays(key.slice(2)) : [key.slice(2)], tot = new Map(), byG = {};
  for (const name of await rankNames(500)) {
    const p = await getPlayer(name); if (!p || !p.pts || !(p.pts.d || p.pts.r)) continue;
    for (const day of days) { const d = jourPts(p, day); if (!d) continue; for (const g in d) { const v = Number(d[g]) || 0; if (!v) continue; tot.set(name, r2((tot.get(name) || 0) + v)); if (key.startsWith("w:")) { (byG[g] = byG[g] || new Map()).set(name, r2((byG[g].get(name) || 0) + v)); } } }
  }
  const put = async (k, m) => { PER.set(k, m); if (REDIS && m.size) { const args = ["ZADD", "rank:" + k]; for (const [n, v] of m) args.push(String(v), n); await redis(args); await redis(["EXPIRE", "rank:" + k, String((k.startsWith("m:") ? 70 : 22) * 86400)]); } };
  try { await put(key, tot); for (const g in byG) await put(key + ":g:" + g, byG[g]); if (REDIS) await redis(["SET", "rank:" + key + ":ok", "1", "EX", String(22 * 86400)]); } catch (e) { console.error("Classement de période :", e.message); }
}
async function perTop(key, n, me) {
  if (REDIS) { try { const v = await redis(["ZREVRANGE", "rank:" + key, "0", String(n - 1), "WITHSCORES"]); const top = []; for (let i = 0; i < v.length; i += 2) if (Number(v[i + 1]) > 0) top.push({ name: v[i], pts: Math.round(Number(v[i + 1])) });
    let mine = null; if (me) { const [rk, sc] = await Promise.all([redis(["ZREVRANK", "rank:" + key, me]), redis(["ZSCORE", "rank:" + key, me])]); if (rk !== null && rk !== undefined && Number(sc) > 0) mine = { name: me, rank: Number(rk) + 1, pts: Math.round(Number(sc)) }; }
    const total = Number(await redis(["ZCOUNT", "rank:" + key, "0.0001", "+inf"])) || 0; return { top, me: mine, total }; } catch {} }
  const all = [...(PER.get(key) || new Map())].filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]); const i = me ? all.findIndex(x => x[0] === me) : -1;
  return { top: all.slice(0, n).map(([name, pts]) => ({ name, pts: Math.round(pts) })), me: i >= 0 ? { name: me, rank: i + 1, pts: Math.round(all[i][1]) } : null, total: all.length };
}
// photo du classement général prise à la première visite du jour : sert à la tendance (▲ places gagnées depuis le matin)
const snapMem = new Map();
async function rankSnap(day) {
  if (snapMem.has(day)) return snapMem.get(day);
  let m = null; if (REDIS) { try { const v = await redis(["GET", "rank:snap:" + day]); if (v) m = JSON.parse(v); } catch {} }
  if (!m) { m = {}; (await rankNames(300)).forEach((n, i) => { m[n] = i + 1; }); if (REDIS) redis(["SET", "rank:snap:" + day, JSON.stringify(m), "EX", String(3 * 86400), "NX"]).catch(() => {}); }
  snapMem.set(day, m); if (snapMem.size > 4) snapMem.delete(snapMem.keys().next().value); return m;
}
function serieOf(p) {   // jours joués d'affilée (aujourd'hui compris, ou jusqu'à hier si pas encore joué aujourd'hui)
  const played = k => { const x = jourPts(p, k); return x && Object.values(x).some(v => Number(v) > 0); };
  let t = new Date(DAYKEY() + "T12:00:00Z"); if (!played(t.toISOString().slice(0, 10))) t.setUTCDate(t.getUTCDate() - 1);
  let n = 0; while (played(t.toISOString().slice(0, 10)) && n < 365) { n++; t.setUTCDate(t.getUTCDate() - 1); } return n;
}
const favOf = p => { const g = (p && p.pts && p.pts.g) || {}; let b = null; for (const k in g) if (JEUX_NOM[k] && (!b || g[k] > g[b])) b = k; return b; };
async function statsInfo(me, periode) {
  const day = DAYKEY(), wk = weekOf(day), keyW = "w:" + wk, keyD = "d:" + day, keyM = "m:" + day.slice(0, 7);
  await perEnsure(keyW); await perEnsure(keyD); if (periode === "m") await perEnsure(keyM);
  const [snap, gen] = await Promise.all([rankSnap(day), topRank(me)]);
  let liste; if (periode === "w") liste = await perTop(keyW, 10, me); else if (periode === "d") liste = await perTop(keyD, 10, me); else if (periode === "m") liste = await perTop(keyM, 10, me); else liste = { top: gen.top, me: gen.me, total: 0 };
  const lignes = liste.top.slice(); let moi = liste.me, devant = null;
  if (moi && moi.rank > lignes.length) { const all = periode === "g" ? null : await perTop(periode === "w" ? keyW : periode === "m" ? keyM : keyD, moi.rank - 1, null); if (all && all.top[moi.rank - 2]) devant = all.top[moi.rank - 2]; }
  else if (moi && moi.rank > 1) devant = lignes[moi.rank - 2] || null;
  if (periode === "g") { const c = await champInfo(me); devant = c.devant; liste.total = c.joueurs; }
  const noms = [...new Set(lignes.map(l => l.name).concat(moi ? [moi.name] : []).concat(devant ? [devant.name] : []))];
  const semaine = await perTop(keyW, 1, null);
  const enrich = async (l, rang) => { const p = await getPlayer(l.name); const o = { ...l }; o.fav = favOf(p); o.serie = serieOf(p); { const md = medailles(p); o.med = [md.or, md.argent, md.bronze]; } o.actif = !!(p && p.seen && Date.now() - p.seen < 3600e3);
    if (periode === "g") { const r0 = snap[l.name]; o.tend = r0 && rang ? r0 - rang : null; }
    try { o.sem = REDIS ? Math.round(Number(await redis(["ZSCORE", "rank:" + keyW, l.name])) || 0) : Math.round((PER.get(keyW) || new Map()).get(l.name) || 0); } catch { o.sem = 0; }
    return o; };
  const sk = await skinsOf(noms);
  const L = await Promise.all(lignes.map((l, i) => enrich(l, i + 1))); L.forEach(x => { if (sk[x.name]) x.skin = sk[x.name]; });
  if (moi) { moi = await enrich(moi, moi.rank); if (sk[moi.name]) moi.skin = sk[moi.name]; const p = await getPlayer(moi.name); moi.meilleur = favOf(p);
    const bs = {}; for (const k of weekDays(wk)) { const x = jourPts(p, k) || {}; for (const g in x) bs[g] = (bs[g] || 0) + (Number(x[g]) || 0); }
    let bm = null; for (const g in bs) if (JEUX_NOM[g] && bs[g] > 0 && (!bm || bs[g] > bs[bm])) bm = g; if (bm) { moi.meilleurSem = bm; moi.meilleurSemPts = Math.round(bs[bm]); }
    moi.jour = Math.round(Object.values(jourPts(p, day) || {}).reduce((a, v) => a + (Number(v) || 0), 0)); moi.tot = Math.round((p && p.pts && p.pts.tot) || 0); }
  if (devant && sk[devant.name]) devant.skin = sk[devant.name];
  const rois = [];
  for (const g of ROIS) { const t = await perTop(keyW + ":g:" + g, 1, null); if (t.top[0]) rois.push({ jeu: g, nom: JEUX_NOM[g], name: t.top[0].name, pts: t.top[0].pts }); }
  const sr = await skinsOf(rois.map(r => r.name).concat(semaine.top[0] ? [semaine.top[0].name] : [])); rois.forEach(r => { if (sr[r.name]) r.skin = sr[r.name]; });
  const cs = semaine.top[0] ? { ...semaine.top[0], skin: sr[semaine.top[0].name] || "" } : null;
  const couronnes = await courDerniers();
  return { periode, semaine: wk, couronnes, lignes: L, me: moi, devant, ecart: devant && moi ? Math.max(1, devant.pts - moi.pts + 1) : null, joueurs: liste.total, rois, champSemaine: cs, jeux: JEUX_NOM };
}
async function topRank(me) {
  let top = [], mine = null;
  if (REDIS) {
    try {
      const r = await redis(["ZREVRANGE", "rank", "0", "9", "WITHSCORES"]);
      for (let i = 0; i < r.length; i += 2) top.push({ name: r[i], pts: Math.round(Number(r[i + 1])) });
      if (me) { const [rk, sc] = await Promise.all([redis(["ZREVRANK", "rank", me]), redis(["ZSCORE", "rank", me])]); if (rk !== null && rk !== undefined) mine = { name: me, rank: Number(rk) + 1, pts: Math.round(Number(sc)) }; }
      const sk = await skinsOf(top.map(x => x.name).concat(mine ? [mine.name] : [])); top.forEach(x => { if (sk[x.name]) x.skin = sk[x.name]; }); if (mine && sk[mine.name]) mine.skin = sk[mine.name];
      return { top, me: mine };
    } catch (e) { console.error("Classement Redis :", e.message); }
  }
  const all = [...rankMem].sort((a, b) => b[1] - a[1]);
  top = all.slice(0, 10).map(([name, pts]) => ({ name, pts: Math.round(pts) }));
  const i = all.findIndex(x => x[0] === me); if (i >= 0) mine = { name: me, rank: i + 1, pts: Math.round(all[i][1]) };
  return { top, me: mine };
}
for (const [k, p] of players) if (p.pts) { migratePts(p); if (!isGuest(k)) rankMem.set(k, p.pts.tot); }
// classement Redis : conversion unique de tous les totaux à la nouvelle échelle (même formule que migratePts)
async function migrateRank() {
  if (!REDIS) return;
  try {
    if (await redis(["GET", "rank:v2"])) return;
    const r = await redis(["ZRANGE", "rank", "0", "-1", "WITHSCORES"]) || [];
    for (let i = 0; i < r.length; i += 2) { const pl = players.get(r[i]); const v = pl && pl.pts && pl.pts.v === 2 ? pl.pts.tot : r2(scoreOf(Number(r[i + 1]) || 0)); await redis(["ZADD", "rank", String(v), r[i]]); }
    await redis(["SET", "rank:v2", "1"]); console.log("Classement converti au score Motipop (" + r.length / 2 + " joueurs)");
  } catch (e) { console.error("Conversion du classement :", e.message); }
}
setTimeout(migrateRank, 3000);

// ---------- jetons du Poker Lettres (monnaie virtuelle) ----------
function isoWeek(d = new Date()) { const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day); const y = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)); return t.getUTCFullYear() + "-" + Math.ceil(((t - y) / 864e5 + 1) / 7); }
const ALLOW = bet => bet >= 50 ? 70 : bet >= 20 ? 50 : bet >= 1 ? 35 : 20;
function ensureWallet(p) {
  const wk = isoWeek();
  if (typeof p.coins !== "number") { p.coins = 70; p.wk = wk; p.wkBet = 0; return p; }
  if (p.wk !== wk) { const add = ALLOW(p.wkBet || 0); p.coins = p.coins >= 300 ? p.coins : Math.min(300, p.coins + add); /* la dotation s'arrête à 300 mais ne retire jamais rien */ p.lastAllow = add; p.wk = wk; p.wkBet = 0; }
  return p;
}
// 07/12 (Juvenal) : Wordflush supprimé (le moteur poker.js est retiré). Les jetons et la cagnotte des salons restent.

// ---------- 20/11 : MOT DU JOUR (défi du jour, solo) ----------
// Un mot de 6 ou 7 lettres par jour (heure de Paris), le même pour tous. 6 essais, 1re lettre donnée. Le mot ne quitte jamais
// le serveur avant la fin : chaque essai est vérifié ici (mot du dictionnaire) et reçoit ses couleurs. Joueurs avec pseudo :
// classés (du jour : essais puis temps ; depuis le début : mots trouvés). Invités : jouent aussi, comptés dans « trouvé par ».
const MJ = (() => {
  const strip = w => String(w || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z]/g, "");
  let words = [], defs = {}, dict = new Set(), allDefs = {};
  // un « beau » mot du jour : pas de pluriel, ni de verbe conjugué (finales typiques), ni de définition qui commence par un article
  const mjNice = (w, d) => !/(S|X|Z|AIT|AI|ERA|IONS|IEZ|ONS|EZ|ERAI|[^I]A)$/.test(w) && !(/ENT$/.test(w) && !/(MENT|CENT|GENT|DENT|PENT)$/.test(w)) && !/^(A |Au |Aux |De |Du |Des |Il |Elle |Ils |On |Tu |Je |Nous |Vous )/.test(d || "");
  try {
    const f = fs.readdirSync(path.join(__dirname, "public", "d")).find(n => /^magnetico-[0-9a-f]{10}\.js$/.test(n));
    const sb = { window: {} }; require("vm").runInNewContext(fs.readFileSync(path.join(__dirname, "public", "d", f), "utf8"), sb);
    for (const lv in sb.window.MG_MOTS) for (const e of sb.window.MG_MOTS[lv]) { const [s, d, r] = e.split("|"); const w = strip(s); dict.add(w); if (!allDefs[w]) allDefs[w] = d; if (lv === "facile" && r === "1" && w.length >= 6 && w.length <= 7 && mjNice(w, d)) { words.push(w); defs[w] = d; } }
  } catch (e) { console.error("Mot du jour : liste de mots illisible :", e.message); }
  try { fs.readFileSync(path.join(__dirname, "poker_mots.txt"), "utf8").split(/\s+/).forEach(w => { if (w) dict.add(strip(w)); }); } catch {}
  // ordre fixe mélangé une fois (graine), un mot par jour à partir du 20/11/2026 ; un mot ne revient pas avant d'avoir épuisé la liste
  words = [...new Set(words)].sort(); let seed = 20261120; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let i = words.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [words[i], words[j]] = [words[j], words[i]]; }
  // 23/11/2026 : participes, adjectifs et verbes conjugués remplacés par des noms, à la même place (les autres jours ne bougent pas ; les 4 premiers jours déjà joués sont gardés)
  const MJ_FIX = { ELEVEE: "BOUQUET", FERMEE: "CHATEAU", GLISSE: "DIAMANT", PASSEE: "FLACON", PLACEE: "BAGAGE", PRIVEE: "GARDIEN", PUISSE: "SEMELLE", RESTEE: "VACARME", SACREE: "CRISTAL", SITUEE: "PLANCHE" };
  for (let i = 4; i < words.length; i++) { const nw = MJ_FIX[words[i]]; if (nw && allDefs[nw] && !words.includes(nw)) { words[i] = nw; defs[nw] = allDefs[nw]; } }
  const D0 = Date.UTC(2026, 10, 20);
  const dayNo = day => Math.round((Date.UTC(+day.slice(0, 4), +day.slice(4, 6) - 1, +day.slice(6, 8)) - D0) / 864e5);
  const oldWord = day => words.length ? words[((dayNo(day) % words.length) + words.length) % words.length] : "MOTIPOP";
  // 26/11 : à partir du 1er janvier 2027, le Défi du jour prend ses mots dans le tirage annuel de 370 mots (motlibre.js)
  let hook = null;
  const wordOf = day => (hook && hook.dailyWord(day)) || oldWord(day);
  const defOf = w => defs[w] || (hook && hook.dailyDef(w)) || allDefs[w] || "";
  function colors(g, w) {            // 2 = bien placée, 1 = présente ailleurs, 0 = absente (lettres en double comptées comme il faut)
    const r = Array(w.length).fill(0), left = {};
    for (let i = 0; i < w.length; i++) if (g[i] === w[i]) r[i] = 2; else left[w[i]] = (left[w[i]] || 0) + 1;
    for (let i = 0; i < w.length; i++) if (r[i] !== 2 && left[g[i]]) { r[i] = 1; left[g[i]]--; }
    return r;
  }
  const mem = new Map();             // jour -> Map(id -> état) ; recopié dans Redis (hash mj:AAAAMMJJ, 40 jours)
  async function load(day) {
    if (!mem.has(day)) { const m = new Map(); mem.set(day, m); if (REDIS) { try { const a = await redis(["HGETALL", "mj:" + day]); if (Array.isArray(a)) for (let i = 0; i < a.length; i += 2) { try { m.set(a[i], JSON.parse(a[i + 1])); } catch {} } } catch (e) { console.error("Mot du jour (lecture) :", e.message); } } for (const k of mem.keys()) if (k < parisDay(new Date(Date.now() - 3 * 864e5))) mem.delete(k); }
    return mem.get(day);
  }
  function persist(day, id, st) { totCache = null; if (REDIS) redis(["HSET", "mj:" + day, id, JSON.stringify(st)]).then(() => redis(["EXPIRE", "mj:" + day, String(40 * 86400)])).catch(e => console.error("Mot du jour (écriture) :", e.message)); }
  function view(day, st, w) {
    const v = { day, len: w.length, first: w[0], tries: (st && st.t || []).map(g => ({ g, c: colors(g, w) })), done: !!(st && (st.ok || (st.t || []).length >= 6)), ok: !!(st && st.ok) };
    if (v.done) { v.word = w; v.def = defOf(w); if (st.ok) v.ms = st.ms; }
    return v;
  }
  // points du jour : +2 par lettre trouvée à sa place, +1 par lettre trouvée mais mal placée (jamais vue à sa place), +12 pour le mot.
  // La 1re lettre est donnée : elle ne rapporte rien. Calculé sur l'ensemble des essais (une lettre ne compte qu'une fois).
  function score(st, w) {
    const t = (st && st.t) || [], g = new Set(), y = new Set();
    t.forEach(x => colors(x, w).forEach((c, i) => { if (i && c === 2) g.add(i); }));
    t.forEach(x => colors(x, w).forEach((c, i) => { if (c !== 1) return; for (let k = 1; k < w.length; k++) if (!g.has(k) && !y.has(k) && w[k] === x[i]) { y.add(k); break; } }));
    let firstG = null; for (let k = 0; k < t.length; k++) if (colors(t[k], w).some((c, i) => i && c === 2)) { firstG = st.ts ? st.ts[k] : null; break; }
    return { pts: g.size * 2 + y.size + (st && st.ok ? 12 : 0), g: g.size, y: y.size, firstG };
  }
  const MAXPTS = w => (w.length - 1) * 2 + 12;
  const sortDay = (a, b) => b.pts - a.pts || b.ok - a.ok || a.n - b.n || (a.ms ?? 9e9) - (b.ms ?? 9e9);
  async function dayList(day, moi) {
    const m = await load(day), w = wordOf(day); let found = 0, played = 0, nG = 0; const list = [];
    for (const [id, st] of m) {
      const t = st.t || []; if (!t.length) continue; played++; if (st.ok) found++;
      // 25/11 : les invités apparaissent aussi au classement du jour (« Invité 1 »…), mais ne gagnent pas les 5 jetons
      const guest = id.startsWith("g:") || isGuest(id);   // 29/12 : les fiches INVITE#### s'affichent comme les autres invités
      const sc = score(st, w), last = st.ts && st.ts.length ? st.ts[st.ts.length - 1] : undefined;
      list.push({ name: id, moi: moi && id === moi ? 1 : undefined, guest: guest ? 1 : undefined, pts: sc.pts, ok: st.ok ? 1 : 0, n: t.length, ms: st.ok ? st.ms : last, g: sc.g, y: sc.y, done: st.ok || t.length >= 6 ? 1 : 0 });
    }
    list.sort(sortDay); list.forEach(x => { if (x.guest) x.name = "Invité " + (++nG); });   // numérotés dans l'ordre du classement, sans rien révéler de l'invité
    return { found, played, list, w };
  }
  // 27/11 (Juvenal) : classement général = TOUS ceux qui ont joué au moins une fois, recalculé depuis les parties de chaque jour
  // (mj:AAAAMMJJ, gardées 40 jours ; le site a ouvert le 20/11). Comptes : par pseudo (un invité INVITE#### fusionné compte pour son
  // compte) ; joueurs sans compte : « Invité » + code court stable de l'appareil.
  // jours passés (plus modifiés) : lus une fois dans Redis et gardés pour le classement général
  const past = new Map();
  async function loadPast(day) {
    if (past.has(day)) return past.get(day);
    const m = new Map();
    if (REDIS) { try { const a = await redis(["HGETALL", "mj:" + day]); if (Array.isArray(a)) for (let i = 0; i < a.length; i += 2) { try { m.set(a[i], JSON.parse(a[i + 1])); } catch {} } } catch (e) { return m; } }
    past.set(day, m); if (past.size > 40) past.delete([...past.keys()].sort()[0]); return m;
  }
  let totCache = null;
  const gTag = id => "Invité " + crypto.createHash("sha1").update(id).digest("hex").slice(0, 3).toUpperCase();
  async function totalList() {
    if (totCache && Date.now() - totCache.at < 30e3) return totCache.v;
    const agg = new Map(), today = parisDay(), alias = new Map();
    for (let t = Date.UTC(2026, 10, 20); ; t += 864e5) {
      const day = new Date(t).toISOString().slice(0, 10).replace(/-/g, ""); if (day > today) break;
      const m = day >= parisDay(new Date(Date.now() - 2 * 864e5)) ? await load(day) : await loadPast(day), w = wordOf(day);
      for (const [id, st] of (m || new Map())) {
        const tr = st.t || []; if (!tr.length) continue;
        let key = id, guest = id.startsWith("g:");
        if (!guest && /^INVITE\d+$/.test(id)) { if (!alias.has(id)) { let q = null; try { q = await getPlayer(id); } catch {} alias.set(id, q && q.merged ? q.merged : id); } key = alias.get(id); }
        const sc = score(st, w); let a = agg.get(key);
        if (!a) agg.set(key, a = { name: guest ? gTag(id) : key, guest: guest ? 1 : undefined, pts: 0, days: 0, found: 0, nF: 0, msF: 0, last: day });
        a.pts += sc.pts; a.days++; if (st.ok) { a.found++; a.nF += tr.length; a.msF += st.ms || 0; } if (day > a.last) a.last = day;
      }
    }
    const all = [...agg.values()].sort((x, y) => y.pts - x.pts || y.found - x.found || (x.found ? x.nF / x.found : 9) - (y.found ? y.nF / y.found : 9))
      .map((a, i) => ({ rank: i + 1, name: a.name, guest: a.guest, pts: a.pts, found: a.found, days: a.days, avgN: a.found ? +(a.nF / a.found).toFixed(1) : null, avgMs: a.found ? Math.round(a.msF / a.found) : null }));
    totCache = { at: Date.now(), v: all }; return all;
  }
  async function board(day, me) {
    const d = await dayList(day, me); const all = await totalList(); const total = all.slice(0, 50); const mn = me && me.startsWith("g:") ? gTag(me) : me, mine = mn ? all.find(x => x.name === mn) : null;
    let prize = null; const yd = parisDay(new Date(Date.now() - 864e5));
    try { const r = REDIS ? await redis(["GET", "mj:prize:" + yd]) : MJ_PRIZE.get(yd); if (r) prize = Object.assign({ day: yd }, typeof r === "string" ? JSON.parse(r) : r); } catch {}
    const today = d.list.filter(x => !HORS_CLASSEMENT.has(x.name)).slice(0, 500), noms = today.filter(x => !x.guest).map(x => x.name), sk = noms.length ? await skinsOf(noms) : {}; today.forEach(x => { if (!x.guest && sk[x.name]) x.skin = sk[x.name]; });
    return { found: d.found, played: d.played, len: d.w.length, max: MAXPTS(d.w), today, total,   // 29/12 (Juvenal) : tout le classement du jour
       players: all.length, meTotal: mine && mine.rank > 50 ? mine : undefined, prize };
  }
  // 26/11 : série du direct (Twitch) : 10 mots par jour, pris HORS de la liste des mots du jour (le direct ne dévoile jamais un futur mot du jour)
  const daily = new Set(words); let livePool = Object.keys(allDefs).filter(w => w.length >= 6 && w.length <= 7 && !daily.has(w) && mjNice(w, allDefs[w])).sort();
  { let sd = 20261126; const r2 = () => (sd = (sd * 1103515245 + 12345) % 2147483648) / 2147483648; for (let i = livePool.length - 1; i > 0; i--) { const j = Math.floor(r2() * (i + 1)); [livePool[i], livePool[j]] = [livePool[j], livePool[i]]; } }
  const liveWord = (day, n) => { const res = hook ? hook.reserved(day) : new Set(); const lp = livePool.filter(w => !res.has(w)); return lp.length ? lp[((dayNo(day) * 10 + n) % lp.length + lp.length) % lp.length] : "MOTIPOP"; };
  return { strip, wordOf, colors, load, persist, view, board, score, dayList, MAXPTS, dict, liveWord, liveDef: w => allDefs[w] || "", livePool: () => livePool.length, defOf, size: () => words.length, setHook: h => { hook = h; }, has: g => dict.has(g) || !!(hook && hook.valid.has(g)), oldUntil: last => { const out = []; for (let t = Date.UTC(2026, 10, 20); ; t += 864e5) { const d = new Date(t).toISOString().slice(0, 10).replace(/-/g, ""); if (d > last) break; out.push(oldWord(d)); } return out; }, resetTot: () => { totCache = null; }, forget: (id, days) => { for (const d of days) { const a = mem.get(d), b2 = past.get(d); if (a) a.delete(id); if (b2) b2.delete(id); } totCache = null; }, rename: (id, nv, days) => { for (const d of days) for (const m of [mem.get(d), past.get(d)]) if (m && m.has(id)) { m.set(nv, m.get(id)); m.delete(id); } totCache = null; } };
})();
// 26/11 : Mot du jour – Journalier / Libre (motlibre.js) + tirage annuel du Défi du jour (370 mots de 6 lettres par an dès 2027)
const ML = require("./motlibre")({ redis, REDIS, KEY: process.env.ML_KEY || RTOK || process.env.ADMIN_KEY || "" });
ML.setOld(MJ.oldUntil("20261231")); MJ.setHook(ML);
const mlGiven = new Map();                // partie → déjà payée (secours sans Redis)
// ========== 29/11 : appli Play Store (modèle Reddit) ==========
// Mot libre « Jusqu'où iras-tu ? » : 6 marches de 4 à 9 lettres, 6 essais par mot, la 1re lettre donnée, un mot raté arrête le parcours.
// En solo, la partie voyage dans un jeton chiffré (comme le Mot libre du site). En course à deux, la partie vit sur le serveur :
// les deux joueurs ont les mêmes mots ; le premier qui finit les 6 marches gagne ; si personne ne finit, le plus avancé gagne
// (puis le moins d'essais, puis le plus rapide). Points : longueur + 2 par essai non utilisé (plafond du jour du Mot libre), +10 au vainqueur.
const MLP_L = [4, 5, 6, 7, 8, 9], COURSES = new Map();
const mlpPts = (L, n) => L + 2 * (ML.TRIES - n);
const mlpNew = () => MLP_L.map(L => ML.pick(L, parisDay()));
// 27/12 (Juvenal : « rester à 6 lettres max » sur le live) : séries de 4, 5 et 6 lettres, sans redonner un des 120 derniers mots ; un mot raté n'arrête pas la série
const MLP_VUS = [], mlpLive = () => [4, 5, 6, 4, 5, 6].map(L => { let w = ""; for (let k = 0; k < 40; k++) { w = ML.pick(L, parisDay()); if (!MLP_VUS.includes(w)) break; } MLP_VUS.push(w); if (MLP_VUS.length > 120) MLP_VUS.shift(); return w; });
const mlpRate = (s, w) => { s.m.push({ L: w.length, ok: false, essais: s.t.length, mot: w }); s.e++; s.t = []; s.a = []; if (s.e >= s.w.length) s.fin = 1; };
async function mlWho(b) { const name = normPseudo(b.name); if (PSEUDO_RE.test(name) && b.token) { try { const p = await getPlayer(name); if (tokOk(p, b.token)) return { who: name, pl: p }; } catch {} } return { who: null, pl: null }; }
async function mlAward(who, pl, id, pts, jx) {
  if (!pl || !pts) return 0;
  if (REDIS) { try { if (await redis(["SET", "ml:paid:" + id, "1", "NX", "EX", "172800"]) !== "OK") return 0; } catch (e) { return 0; } } else { if (mlGiven.has(id)) return 0; mlGiven.set(id, 1); if (mlGiven.size > 5000) mlGiven.delete(mlGiven.keys().next().value); }
  const day = DAYKEY(); pl.mlday = pl.mlday && pl.mlday.d === day ? pl.mlday : { d: day, p: 0, n: 0 };
  const add = Math.max(0, Math.min(pts, ML.DAY_CAP - pl.mlday.p)); pl.mlday.p += add; pl.mlday.n++;
  pl.ml = pl.ml || { found: 0, words: 0 }; pl.ml.found++;
  let real = 0; if (add) real = await addPoints(who, pl, "motlibre", add, jx || false); if (jx === undefined) journalMl(pl, id, real, true); statAdd("motlibre:trouve"); savePlayer(who); return Math.round(real * 10) / 10;
}
// un essai sur une marche : renvoie { refus } ou met à jour l'état (s : { w, e, t, pts, m, fin, out })
function mlpEssai(s, g0) {
  const w = s.w[s.e], L = w.length, g = ML.strip(g0);
  if (g.length !== L) return { refus: "Le mot fait " + L + " lettres." };
  if (g[0] !== w[0]) return { refus: "Le mot commence par " + w[0] + "." };
  if (s.t.includes(g)) return { refus: "Mot déjà essayé." };
  if (!ML.valid.has(g)) return { refus: "« " + g + " » n'est pas dans le dictionnaire." };
  s.t.push(g); s.n = (s.n || 0) + 1;
  if (g === w) { const pts = Math.max(1, Math.round(mlpPts(L, s.t.length) / (1 + (s.a || []).length))); s.a = []; s.m.push({ L, ok: true, essais: s.t.length, mot: w }); s.last = { g, c: ML.colors(g, w) }; s.e++; s.t = []; if (s.e >= s.w.length) s.fin = 1; return { trouve: w, gain: pts, L }; }
  if (s.v && s.t.length >= ML.TRIES) { s.last = { g, c: ML.colors(g, w) }; mlpRate(s, w); return { rate: w, L }; }
  if (s.t.length >= ML.TRIES) { s.m.push({ L, ok: false, essais: ML.TRIES, mot: w }); s.last = { g, c: ML.colors(g, w) }; s.out = 1; return { rate: w, L }; }
  return {};
}
function mlpView(s) {
  const fini = !!(s.fin || s.out), w = s.w[Math.min(s.e, s.w.length - 1)];
  return { ...(s.v ? { live: 1, aides: Object.fromEntries((s.a || []).map(i => [i, w[i]])) } : {}), longueurs: s.w.map(x => x.length), etape: s.e, L: w.length, premiere: w[0], essais: fini ? [] : s.t.map(g => ({ g, c: ML.colors(g, w) })), pts: s.pts || 0, fini, gagne: !!s.fin, marches: s.m };
}
function courseView(c, me) {
  const now = Date.now(), P = c.order.map(n => { const s = c.p[n]; return { nom: n, etape: s.e, essais: s.t.length, out: !!s.out, fin: !!s.fin, pts: s.pts || 0, robot: !!s.robot }; });
  const fin = !!c.win || c.order.every(n => c.p[n].fin || c.p[n].out);
  return { code: c.code, pub: !!c.pub, joueurs: P, depart: c.go ? Math.max(0, c.go - now) : null, attente: !c.go, gagnant: c.win || null, fini: fin,
    moi: me && c.p[me] ? mlpView(c.p[me]) : null, ...(fin ? { mots: c.w } : {}) };
}
function courseJudge(c) {
  if (c.win) return; const fin = c.order.find(n => c.p[n].fin); if (fin) { c.win = fin; return; }
  const live = c.order.filter(n => !c.p[n].out), gone = c.order.filter(n => c.p[n].out);
  // un seul joueur encore en course : il gagne si l'autre a abandonné, ou dès qu'il a dépassé la marche où l'autre s'est arrêté
  if (live.length === 1 && gone.length) { const L = live[0], top = Math.max(...gone.map(n => c.p[n].e)); if (gone.every(n => c.p[n].quit) || c.p[L].e > top) c.win = L; return; }
  if (live.length) return;
  const best = c.order.slice().sort((a, b) => ((c.p[a].quit ? 1 : 0) - (c.p[b].quit ? 1 : 0)) || (c.p[b].e - c.p[a].e) || ((c.p[a].n || 0) - (c.p[b].n || 0)) || ((c.p[a].at || 0) - (c.p[b].at || 0)));
  c.win = best[0];
}
function courseCode() { const A = "ABCDEFGHJKLMNPQRSTUVWXYZ"; for (;;) { let k = ""; for (let i = 0; i < 4; i++) k += A[crypto.randomInt(A.length)]; if (!COURSES.has(k)) return k; } }
function courseSweep() { const now = Date.now(); for (const [k, c] of COURSES) if (now - c.at > 2 * 3600e3) COURSES.delete(k); }
// prime du vainqueur (+10 au classement général), donnée une seule fois par course
async function courseBonus(c) { if (!c.win || c.paid) return 0; c.paid = 1; statAdd("appli:course:gagnee"); let g = 0;
  for (const n of c.order) { try { const p = await getPlayer(n); if (!p) continue; const jx = { vs: c.order.filter(x => x !== n), res: n === c.win ? "g" : "p", sc: (c.p[n] && c.p[n].e) || 0, pts: (c.p[n] && c.p[n].pts) || 0 };
    // 29/11 : la prime de victoire (+10) demande au moins une marche réussie (sinon, deux comptes pourraient la « fabriquer » par abandon immédiat)
    if (n === c.win && ((c.p[n] && c.p[n].e) || 0) >= 1) g = await addPoints(n, p, "motlibre", 10, jx); else journal(p, { ...jx, g: "motlibre" }); savePlayer(n); } catch {} }
  return g; }
// 28/12 : en live, les mots de 7 à 9 lettres vident le chat (33 commentaires par minute à 4 lettres, 13 à 7 et plus). Si un des deux joueurs diffuse, la course reste à 6 lettres au plus.
// Le 1er mot ne change pas (l'adversaire l'a peut-être déjà à l'écran), et plus rien ne bouge dès qu'un essai est joué.
function courseLive(c, b) { if (!b.live || c.live || c.win || c.order.some(n => c.p[n].e || c.p[n].t.length)) return; c.live = 1; c.w = [c.w[0], ...mlpLive().slice(1)]; for (const n of c.order) c.p[n].w = c.w; }
const mlpPlayer = w => ({ w, e: 0, t: [], m: [], pts: 0, n: 0 });
async function mlpApi(b, out, ip) {
  const { who, pl } = await mlWho(b);
  // ---- solo
  if (b.op === "new") {
    const k = "mlp:" + ip, f = fails.get(k); if (f && f.until > Date.now()) return out(429, { error: "trop", msg: "Trop de parcours d'affilée : souffle un instant." }); fail(k, 120, 3600e3);
    const s = { ...mlpPlayer(b.live ? mlpLive() : mlpNew()), id: crypto.randomBytes(8).toString("hex"), u: who || "", ...(b.live ? { v: 1, a: [] } : {}) }; statAdd("appli:motlibre");
    return out(200, { tok: ML.seal(s), ...mlpView(s) });
  }
  if (b.op === "vue") {   // 05/12 : reprise après une actualisation — l'appli renvoie son jeton, on redonne l'état sans essai
    const s = ML.open(b.tok); if (!s || !Array.isArray(s.w)) return out(400, { error: "jeton", msg: "Parcours introuvable : relance une partie." });
    if (s.u && !suite(s.u, who || "")) return out(403, { error: "joueur", msg: "Ce parcours appartient à un autre joueur." });
    return out(200, { tok: b.tok, ...mlpView(s) });
  }
  if (b.op === "aide" || b.op === "passe") {   // mode live seulement : une lettre offerte (jamais la dernière qui manque), ou mot suivant
    const s = ML.open(b.tok); if (!s || !Array.isArray(s.w) || !s.v) return out(400, { error: "jeton", msg: "Parcours introuvable : relance une partie." });
    if (s.u && !suite(s.u, who || "")) return out(403, { error: "joueur", msg: "Ce parcours appartient à un autre joueur." });
    if (s.fin || s.out) return out(200, { tok: b.tok, ...mlpView(s) });
    const w = s.w[s.e]; if (b.op === "passe") { mlpRate(s, w); return out(200, { tok: ML.seal(s), rate: w, ...mlpView(s) }); }
    const vu = new Set([0, ...(s.a || [])]); s.t.forEach(g => [...g].forEach((l, i) => { if (l === w[i]) vu.add(i); }));
    const r = [...w].map((_, i) => i).filter(i => !vu.has(i)); if (r.length > 1) s.a = (s.a || []).concat(r[crypto.randomInt(r.length)]);
    return out(200, { tok: ML.seal(s), donnee: r.length > 1, ...mlpView(s) });
  }
  if (b.op === "essai") {
    const s = ML.open(b.tok); if (!s || !Array.isArray(s.w)) return out(400, { error: "jeton", msg: "Parcours introuvable : relance une partie." });
    if (s.u && !suite(s.u, who || "")) return out(403, { error: "joueur", msg: "Ce parcours appartient à un autre joueur." });
    if (s.fin || s.out) return out(200, { tok: b.tok, ...mlpView(s) });
    const r = mlpEssai(s, b.g); if (r.refus) return out(200, { refus: r.refus });
    let gained = 0; if (r.trouve) { s.pts = (s.pts || 0) + r.gain; if (who) gained = await mlAward(who, pl, s.id + ":" + (s.e - 1), r.gain); }
    if (pl && s.out) { journalMl(pl, s.id + ":perdu", 0, false); savePlayer(who); }
    // 03/12 : r.L (longueur du mot qui vient d'être trouvé) écrasait la longueur de la marche suivante → grille à 4 cases pour un mot de 5 lettres
    return out(200, { tok: ML.seal(s), ...r, ...mlpView(s), last: r.trouve || r.rate ? s.last : undefined, gained });
  }
  // ---- course à deux (compte obligatoire : les deux joueurs sont nommés au classement)
  if (!/^c/.test(String(b.op || ""))) return out(400, { error: "op" });
  if (!who || isGuest(who)) return out(401, { error: "compte", msg: "Choisis d'abord ton pseudo pour faire une course." });
  courseSweep();
  if (b.op === "cnew" || b.op === "cquick") {
    if (b.op === "cquick") { const now = Date.now(); for (const c of COURSES.values()) if (c.pub && !c.go && c.order.length === 1 && c.order[0] !== who && now - c.at < 180e3) { c.p[who] = mlpPlayer(c.w); c.order.push(who); c.go = now + 3500; courseLive(c, b); statAdd("appli:course"); return out(200, courseView(c, who)); } }
    const c = { code: courseCode(), w: mlpNew(), p: { [who]: mlpPlayer(null) }, order: [who], go: null, at: Date.now(), pub: b.op === "cquick", win: null, id: crypto.randomBytes(6).toString("hex") };
    c.p[who].w = c.w; COURSES.set(c.code, c); courseLive(c, b); return out(200, courseView(c, who));
  }
  const c = COURSES.get(String(b.code || "").toUpperCase()); if (!c) return out(404, { error: "course", msg: "Course introuvable ou terminée." });
  if (b.op === "cjoin") {
    if (!c.p[who]) { if (c.go || c.order.length >= 2) return out(409, { error: "pleine", msg: "Cette course a déjà ses deux joueurs." }); c.p[who] = mlpPlayer(c.w); c.order.push(who); c.go = Date.now() + 3500; statAdd("appli:course"); }
    courseLive(c, b); return out(200, courseView(c, who));
  }
  if (!c.p[who]) return out(403, { error: "joueur", msg: "Tu ne fais pas partie de cette course." });
  if (b.op === "cget") { courseLive(c, b); return out(200, courseView(c, who)); }
  if (b.op === "cquit") { const s = c.p[who]; if (!c.go) { COURSES.delete(c.code); return out(200, { ok: 1 }); } if (!s.fin && !s.out) { s.out = 1; s.quit = 1; s.at = Date.now(); } courseJudge(c); await courseBonus(c); return out(200, courseView(c, who)); }
  if (b.op === "cessai") {
    if (!c.go || Date.now() < c.go) return out(200, { refus: "La course n'a pas encore commencé." });
    const s = c.p[who]; if (s.fin || s.out || c.win) return out(200, courseView(c, who));
    const r = mlpEssai(s, b.g); if (r.refus) return out(200, { refus: r.refus });
    s.at = Date.now(); let gained = 0;
    if (r.trouve) { s.pts = (s.pts || 0) + r.gain; gained = await mlAward(who, pl, c.id + ":" + who + ":" + (s.e - 1), r.gain, false); }
    courseJudge(c); const bonus = await courseBonus(c); if (c.win === who) gained += bonus;
    return out(200, { ...r, ...courseView(c, who), last: s.last, gained: Math.round(gained * 10) / 10 });
  }
  return out(400, { error: "op" });
}
// champion du moment (1er du classement général) et ta place : qui est juste devant toi, combien il te manque
async function champInfo(me) {
  const r = await topRank(me); const champ = r.top[0] || null; let devant = null, total = 0;
  try {
    if (REDIS) { total = Number(await redis(["ZCARD", "rank"])) || 0; if (r.me && r.me.rank > 1) { const v = await redis(["ZREVRANGE", "rank", String(r.me.rank - 2), String(r.me.rank - 2), "WITHSCORES"]); if (v && v.length) devant = { name: v[0], pts: Math.round(Number(v[1])) }; } }
    else { const all = [...rankMem].sort((a, b) => b[1] - a[1]); total = all.length; if (r.me && r.me.rank > 1) { const x = all[r.me.rank - 2]; devant = { name: x[0], pts: Math.round(x[1]) }; } }
  } catch {}
  return { champion: champ, top: r.top, me: r.me, devant, ecart: devant && r.me ? Math.max(1, devant.pts - r.me.pts + 1) : null, joueurs: total };
}
// ===== 29/11 : jeux d'action de l'appli (Tranche-mots, Vrai ou faux express) =====
// « start » ouvre une partie (jeton gardé en mémoire, 30 min) ; « fin » donne les points une seule fois par partie.
// Contrôles : partie d'au moins 8 s, score plafonné selon la durée réelle, 150 pts par jour et par jeu au plus.
// 05/12 : points selon la difficulté (Facile ×1, Normal ×1,5, Difficile ×2) ; médailles par jeu et par niveau (bronze = Facile,
// argent = Normal, or = Difficile) après 5 parties réussies à ce niveau ; « réussie » = score d'au moins « reussi » (Magnético : 5 mots…).
const ACT_JEUX = { tranche: { parSec: 1.6, reussi: 20 }, vraifaux: { parSec: 2.2, reussi: 15 }, magnetico: { parSec: 0.5, reussi: 15 }, meles: { parSec: 0.3, reussi: 1 }, fleches: { parSec: 0.2, reussi: 1 }, bombe: { parSec: 1.4, reussi: 40 } }, ACT_CAP = 150, ACTS = new Map();
// 05/12 : Bombe à mots — syllabes tirées du dictionnaire de Mot libre (assez de mots pour chacune), vérification des mots, exemple après explosion
// 26/12 : tout part des mots courants de Mot libre (n : courants, d : moins courants ; ni pluriels, ni verbes conjugués, ni gros mots).
// Avant, l'ordinateur et les exemples piochaient au début du dictionnaire, par ordre alphabétique : AEROGEL, DHIMMIS, et même des
// verbes conjugués que le jeu refuse aux joueurs (APPETERAI). Les syllabes étaient comptées sur tous les mots : NTS ou EES n'ont presque aucun mot courant.
let BM_SYL = null, BM_COUR = null;
// jamais dits par l'ordinateur ni donnés en exemple (parties montrées en live, enfants) ; un joueur peut toujours les écrire
const BM_GENE = /^(BAIS(E|ER|EUR)$|SEXE|SEXU|SEXY|SEXIS|SEXOL|LESBI|CACA$|PIPI$|SEINS?$|URINE|NUDIS|CANCER|PENDAIS|EROT|PORNO|ORGAS|PENIS$|VAGIN|ANUS$|ANALE?$|FESS|SODOM|MASTURB|EJACUL|SPERM|PROSTI|PROXEN|COPUL|FORNIC|PUBI|TESTIC|CLITO|PHALL|SUICID|ASSASS|MEURTR|TUEUR|TUERIE|VIOL(E|ER|EUR|EUSE|ENT|ENCE|ENTER|EMMENT|ATION)?$|RACI(SME|STE)|NAZ|HOMOPH|PEDO|DROGU|OVERD|TERROR|ATTENTAT|ESCLAV|TORTUR|EGORG|MASSACR|DECAPIT|GENOCID|EXCREM|IDIOT|IMBECI|CRETIN|ABRUTI|DEBIL|GARCE|CATIN|SALOP|PUTA|FUSILL|OTAGE|BORDEL|URINO?IR|CROTTE|VOMI)/;
function bmCourants() {   // [{ m, n: courant }], un seul mot par famille
  if (BM_COUR) return BM_COUR; const l = new Map(), pool = ML.courants() || {};
  for (const g of ["n", "d"]) for (const k in pool) for (const m of pool[k][g] || []) if (m.length >= 4 && !bmConj(m) && ML.valid.has(m) && !BM_GENE.test(m) && !l.has(bmFam(m))) l.set(bmFam(m), { m, n: g === "n" });
  return BM_COUR = [...l.values()];
}
function bmSyllabes() {
  if (BM_SYL) return BM_SYL; const c = new Map();
  for (const { m, n } of bmCourants()) { const vu = new Set(); const bord = new Set(); for (const k of [2, 3, 4]) for (let i = 0; i + k <= m.length; i++) { const x = m.slice(i, i + k); vu.add(x); if (k === 4 && (i === 0 || i + 4 === m.length)) bord.add(x); }
    for (const s of vu) { const o = c.get(s) || [0, 0, 0]; o[0]++; if (n) o[1]++; if (bord.has(s)) o[2]++; c.set(s, o); } }   // o[2] : mots où la découpe de 4 lettres est au début ou à la fin
  const r = { facile: [], normal: [], difficile: [] };
  // [mots courants ou moins courants, dont vraiment courants] qui contiennent la syllabe
  // 26/12 (Juvenal : « augmente le nombre de découpes pour Bombe à mots ») : seuils assouplis (toujours assez de familles de mots courants
  // pour jouer : 80 en Facile, 45 en Normal, 12 en Difficile), nouvelles découpes avec au moins une voyelle, et découpes de 4 lettres
  // qui ressemblent à une syllabe (début : voyelle ou une seule consonne ; fin : consonne ou E). Avant : 136 / 219 / 551.
  const voy = x => /[AEIOUY]/.test(x), syl4 = x => /^[AEIOUY]?[^AEIOUY]?[AEIOUY]/.test(x) && /^([AEIOUY]|[^AEIOUY][AEIOUY])/.test(x) && /([^AEIOUY]|E)$/.test(x);
  // 4 lettres : seulement les vrais débuts ou fins de mots (TION, MENT, ABLE, CONT…), au moins 60 % des fois en début ou en fin de mot
  for (const [s, [t, n, b]] of c) {
    const v = voy(s), q = s.length === 4 && syl4(s) && b >= 0.6 * t;
    if (s.length === 2 && (n >= 160 || (n >= 80 && /^[^AEIOUY][AEIOUY]$/.test(s)))) r.facile.push(s);
    else if ((s.length === 3 && (n >= 70 || (n >= 45 && v))) || (q && n >= 100)) r.normal.push(s);
    else if ((s.length === 3 && ((t >= 40 && n >= 20) || (t >= 25 && n >= 12 && v))) || (q && n >= 40)) r.difficile.push(s); }
  BM_SYL = r; return r;
}
// mots courants qui contiennent la syllabe (gardés en cache), sans les familles déjà jouées
function bmChoix(syl, deja, max, tous) {
  const y = ML.strip(syl).slice(0, 4); if (y.length < 2) return []; const d = new Set((deja || []).map(x => bmFam(ML.strip(x))));
  return bmCache("cour:" + y, () => bmCourants().filter(x => x.m.includes(y))).filter(x => (tous || x.n) && x.m.length <= max && !d.has(bmFam(x.m))).map(x => x.m);
}
const bmHasard = (l, n) => { const c = l.slice(), o = []; while (c.length && o.length < n) o.push(c.splice(crypto.randomInt(c.length), 1)[0]); return o; };
const BM_FIN = /(ASSIONS|ASSIEZ|ERIONS|ERIEZ|ASSENT|ERAIENT|ÂMES|ÂTES|ISSIONS|ISSIEZ)$/;
// 05/12 : outils de Bombe à mots, partagés entre le duel contre l'ordinateur (route bombe) et le duel entre joueurs (appli_rt.js)
function bmSyl(niv, deja) {   // 12/12 : tirée parmi les syllabes pas encore vues (les 120 dernières de ce joueur), sinon parmi toutes
  const S = bmSyllabes(), l = ["facile", "normal", "difficile"].includes(niv) && S[niv].length ? S[niv] : S.normal, d = new Set(Array.isArray(deja) ? deja.slice(-120).map(String) : []);
  const neuves = l.filter(s => !d.has(s)), p = neuves.length ? neuves : l; return p[crypto.randomInt(p.length)];
}
// 05/12 : pas de verbe conjugué (seul l'infinitif compte) et un seul mot par famille (pluriel, féminin) — table tirée de Lexique 383
// (www.lexique.org, CC BY-SA 4.0) par outils/bombe/lemmes.py : c = forme conjuguée → « INFINITIF|genre », f = forme → mot de base
let BM_LEM = null;
const bmLem = () => BM_LEM || (BM_LEM = (() => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, "bombe_lemmes.json"), "utf8")); } catch (e) { console.error("Bombe à mots : table des familles illisible :", e.message); return { c: {}, f: {} }; } })());
const bmFam = m => bmLem().f[m] || m, bmConj = m => !!bmLem().c[m];
function bmMot(mot, syl, deja) {
  const m = ML.strip(mot), y = ML.strip(syl).slice(0, 4);   // 19/12 (pistes de ChatGPT, choisies par Juvenal) : raisons de refus courtes, lisibles d'un coup d'œil sous la pression du chrono
  if (m.length < 3 || m.length > 25) return { ok: false, raison: "3 lettres au moins" }; if (!y || !m.includes(y)) return { ok: false, raison: "Il manque " + y };
  if (!ML.valid.has(m)) return { ok: false, raison: "Pas dans le dictionnaire" };
  const c = bmLem().c[m]; if (c) { const [inf] = c.split("|"); return { ok: false, raison: "Verbe conjugué : essaie l'infinitif " + inf }; }
  if (Array.isArray(deja)) { const f = bmFam(m), d = deja.map(x => ML.strip(x)).find(x => x === m || bmFam(x) === f); if (d) return { ok: false, raison: d === m ? "Déjà joué" : "Même famille que " + d }; }
  return { ok: true, m };
}
function bmEx(syl, deja) { return bmHasard(bmChoix(syl, deja, 9), 3).sort((a, b) => a.length - b.length).join(", "); }   // 26/12 : trois mots courants, au lieu d'un seul souvent inconnu
// 06/12 : candidats déjà calculés par syllabe (« mot de l'ordinateur », « exemple ») — Map bornée, la plus ancienne entrée sort en premier
const BM_CACHE = new Map();
function bmCache(k, calc) { if (BM_CACHE.has(k)) return BM_CACHE.get(k); const v = calc(); if (BM_CACHE.size >= 500) BM_CACHE.delete(BM_CACHE.keys().next().value); BM_CACHE.set(k, v); return v; }
const BM_GL = { s: 0, n: 0 };
function bombeApi(b, out, ip) {
  const kb = "bombe:" + ip; if (locked(kb)) return out(429, { error: "trop", msg: "Doucement : réessaie dans un instant." }); fail(kb, 300, 60e3);   // garde-fou contre les robots (06/12 : 300/min ; une vraie partie en fait moins de 60)
  const op = b.op;
  if (op === "syl") return out(200, { syl: bmSyl(b.niv, b.deja) });
  // 06/12 (contrôle de solidité) : 40 calculs « mot de l'ordinateur » / « exemple » par seconde au plus pour tout le site
  if (op === "bot" || op === "ex") { const s = Math.floor(Date.now() / 1000); if (BM_GL.s !== s) { BM_GL.s = s; BM_GL.n = 0; } if (++BM_GL.n > 40) return out(429, { error: "trop", msg: "Doucement : réessaie dans un instant." }); }
  const syl = ML.strip(b.syl).slice(0, 4);
  if (op === "mot") { const r = bmMot(b.mot, syl, Array.isArray(b.deja) ? b.deja.slice(0, 300) : null); return out(200, r.ok ? { ok: true } : r); }
  if (op === "bot") {   // 05/12 : mot de l'ordinateur (jamais un mot déjà joué) ; sa force dépend du niveau
    const deja = (Array.isArray(b.deja) ? b.deja : []).slice(0, 300), max = b.niv === "difficile" ? 12 : b.niv === "facile" ? 7 : 9; let l = bmChoix(syl, deja, max, b.niv === "difficile"); if (!l.length) l = bmChoix(syl, deja, 12, true);
    return out(200, { mot: l.length ? l[crypto.randomInt(l.length)] : "" });
  }
  if (op === "ex") return out(200, { ex: bmEx(syl, Array.isArray(b.deja) ? b.deja.slice(0, 300) : []) });
  return out(400, { error: "op" });
}
const NIV_MULT = { facile: 1, normal: 1.5, difficile: 2 }, MED_NIV = { facile: "bronze", normal: "argent", difficile: "or" }, MED_OBJ = 5;
const RANGS = [["Apprenti", 0], ["Joueur", 100], ["Expert", 500], ["Maître", 2000], ["Légende", 5000]];
function rangJoueur(pts) { let i = 0; while (i + 1 < RANGS.length && pts >= RANGS[i + 1][1]) i++; return { nom: RANGS[i][0], min: RANGS[i][1], suivant: RANGS[i + 1] ? RANGS[i + 1][0] : null, seuil: RANGS[i + 1] ? RANGS[i + 1][1] : null }; }
function medailles(p) { const m = (p && p.med) || {}, out = { or: 0, argent: 0, bronze: 0, jeux: {} };
  for (const j in m) { out.jeux[j] = {}; for (const n in MED_NIV) { const c = Number(m[j][n]) || 0; out.jeux[j][n] = Math.min(c, MED_OBJ); if (c >= MED_OBJ) out[MED_NIV[n]]++; } } return out; }
// 13/12 (piste de ChatGPT, choisie par Juvenal) : défi Magnético du jour — les mêmes 10 mots pour tous (tirés côté appli avec la date
// comme graine), une seule partie classée par jour et par joueur, classement du jour. Redis : mgdj:<jour> (classement, ZSET) et
// mgdj:<jour>:d (détail par joueur, HASH), effacés après 3 jours ; sans Redis, en mémoire.
const MGDJ_MEM = new Map(), MGDJ_PARTIES = new Map();
async function mgdjLit(jour, name) {
  if (!REDIS) { const m = MGDJ_MEM.get(jour) || new Map(), l = [...m.entries()].map(([n, d]) => ({ name: n, ...d })).sort((a, b) => b.s - a.s || a.t - b.t);
    const k = name ? l.findIndex(x => x.name === name) : -1; return { nb: l.length, top: l.slice(0, 10), moi: k >= 0 ? { ...l[k], rang: k + 1 } : null }; }
  const [nb, brut] = await Promise.all([redis(["ZCARD", "mgdj:" + jour]), redis(["ZREVRANGE", "mgdj:" + jour, "0", "9", "WITHSCORES"])]);
  const noms = []; for (let i = 0; i < (brut || []).length; i += 2) noms.push(brut[i]);
  const det = noms.length ? await redis(["HMGET", "mgdj:" + jour + ":d"].concat(noms)) : [];
  const top = noms.map((n, i) => { let d = {}; try { d = JSON.parse(det[i] || "{}"); } catch {} return { name: n, s: d.s || 0, m: d.m || 0, g: d.g || "" }; });
  let moi = null; if (name) { const v = await redis(["HGET", "mgdj:" + jour + ":d", name]); if (v) { let d = {}; try { d = JSON.parse(v); } catch {} const r = await redis(["ZREVRANK", "mgdj:" + jour, name]); moi = { name, s: d.s || 0, m: d.m || 0, g: d.g || "", rang: (Number(r) || 0) + 1 }; } }
  return { nb: Number(nb) || 0, top, moi };
}
async function mgdjApi(b, out) {
  const jour = DAYKEY(), name = normPseudo(b.name); let p = null;
  if (PSEUDO_RE.test(name) && b.token) { try { const q = await getPlayer(name); if (tokOk(q, b.token)) p = q; } catch {} }
  const moiN = p && !isGuest(name) ? name : null;
  if (b.op === "etat") { const r = await mgdjLit(jour, moiN); return out(200, { jour, ...r, joue: !!r.moi }); }
  if (!moiN) return out(200, { invite: 1 });
  if (b.op === "start") {
    const r = await mgdjLit(jour, moiN); if (r.moi) return out(200, { jour, deja: 1, ...r });
    const dgid = crypto.randomBytes(9).toString("base64url"); MGDJ_PARTIES.set(dgid, { name: moiN, jour, t0: Date.now() });
    if (MGDJ_PARTIES.size > 3000) for (const [k, v] of MGDJ_PARTIES) if (Date.now() - v.t0 > 3600e3) MGDJ_PARTIES.delete(k);
    statAdd("mgdj:ouvert"); return out(200, { jour, dgid });
  }
  if (b.op === "fin") {
    const g = MGDJ_PARTIES.get(String(b.dgid || "")); if (!g || g.name !== moiN || g.jour !== jour) return out(200, { refus: "partie inconnue", jour, ...(await mgdjLit(jour, moiN)) });
    MGDJ_PARTIES.delete(String(b.dgid)); const dur = (Date.now() - g.t0) / 1000;
    const s = Math.max(0, Math.min(Math.round(Number(b.score) || 0), 3000, Math.round(dur * 45))), m = Math.max(0, Math.min(10, Math.round(Number(b.mots) || 0)));
    const gr = String(b.grille || "").replace(/[^ovp]/g, "").slice(0, 10), d = JSON.stringify({ s, m, g: gr, t: Date.now() });
    if (!REDIS) { const mm = MGDJ_MEM.get(jour) || new Map(); if (!mm.has(moiN)) mm.set(moiN, { s, m, g: gr, t: Date.now() }); MGDJ_MEM.set(jour, mm); if (MGDJ_MEM.size > 3) for (const k of [...MGDJ_MEM.keys()].sort().slice(0, MGDJ_MEM.size - 3)) MGDJ_MEM.delete(k); }
    else { const ok = await redis(["HSETNX", "mgdj:" + jour + ":d", moiN, d]);
      if (Number(ok) === 1) { await redis(["ZADD", "mgdj:" + jour, String(s + 0.5 * (1 - Math.min(1, dur / 3600))), moiN]); redis(["EXPIRE", "mgdj:" + jour, "259200"]).catch(() => {}); redis(["EXPIRE", "mgdj:" + jour + ":d", "259200"]).catch(() => {}); } }
    statAdd("mgdj:fini"); return out(200, { jour, ...(await mgdjLit(jour, moiN)) });
  }
  return out(400, { error: "op" });
}
async function actApi(b, out) {
  const jeu = String(b.jeu || ""), cfg = ACT_JEUX[jeu]; if (!cfg) return out(400, { error: "jeu" });
  const name = normPseudo(b.name); let p = null;
  if (PSEUDO_RE.test(name) && b.token) { try { const q = await getPlayer(name); if (tokOk(q, b.token)) p = q; } catch {} }
  const inv = !p || isGuest(name) ? { invite: 1 } : {};   // sans pseudo : la partie est gardée sur la fiche de l'invité, hors classement
  if (b.op === "start") {
    const gid = crypto.randomBytes(9).toString("base64url"), niv = NIV_MULT[b.niv] ? b.niv : "normal"; ACTS.set(gid, { name: p ? name : null, jeu, niv, t0: Date.now() });
    if (ACTS.size > 5000) for (const [k, v] of ACTS) if (Date.now() - v.t0 > 1800e3) ACTS.delete(k);
    statAdd(jeu + ":ouverte-solo"); return out(200, { gid });
  }
  if (b.op === "fin") {
    if (!p) return out(200, { gain: 0, ...inv });
    const s = ACTS.get(String(b.gid || "")); if (!s || !suite(s.name, name) || s.jeu !== jeu) return out(200, { gain: 0, refus: "partie inconnue" });
    ACTS.delete(String(b.gid)); const dur = (Date.now() - s.t0) / 1000;
    let sc = Math.max(0, Math.min(Math.round(Number(b.score) || 0), Math.round(dur * cfg.parSec) + 5));
    if (dur < 8) sc = 0;
    const day = DAYKEY(); p.act = p.act && typeof p.act === "object" ? p.act : {}; const j = p.act[jeu] && p.act[jeu].d === day ? p.act[jeu] : { d: day, p: 0, n: 0 };
    const niv = s.niv || "normal", mult = NIV_MULT[niv] || 1;
    const add = Math.max(0, Math.min(Math.round(sc * mult), ACT_CAP - j.p)); j.p += add; j.n++; j.best = Math.max(j.best || 0, sc); p.act[jeu] = j;
    let med = null;
    if (sc >= cfg.reussi) { p.med = p.med && typeof p.med === "object" ? p.med : {}; const mj = p.med[jeu] = p.med[jeu] || {}; mj[niv] = (Number(mj[niv]) || 0) + 1;
      med = { type: MED_NIV[niv], n: Math.min(mj[niv], MED_OBJ), obj: MED_OBJ, nouvelle: mj[niv] === MED_OBJ }; }
    else { const c = Number(((p.med || {})[jeu] || {})[niv]) || 0; med = { type: MED_NIV[niv], n: Math.min(c, MED_OBJ), obj: MED_OBJ, nouvelle: false, rate: true }; }
    let gain = 0; if (add) gain = await addPoints(name, p, jeu, add, { sc }); else journal(p, { g: jeu, pts: 0, sc }); statAdd(jeu + ":finie"); if (med && med.nouvelle) statAdd("medaille:" + med.type); savePlayer(name);
    return out(200, { gain: Math.round(gain * 10) / 10, plafond: j.p >= ACT_CAP, jour: j.p, cap: ACT_CAP, niv, mult, med, ...inv });
  }
  return out(400, { error: "op" });
}
// ===== 22/12 : Cascade — progression gardée avec le pseudo (p.cas), points au classement, suivi niveau par niveau =====
// p.cas = { e: étoiles des 100 niveaux (« 3210… »), m: { niveau: date du mot trouvé }, r: { niveau: record }, inf: record de la marée,
// dep: pièces dépensées, ach / use: bonus achetés / utilisés }. Tout ne fait que monter : deux appareils se réunissent en gardant le plus grand.
// Points : ★ 10, ★★ 15, ★★★ 20 (Difficile ×1,5, Super difficile ×2) quand le joueur améliore ses étoiles, 5 s'il refait un niveau sans les améliorer,
// +5 pour un nouveau mot caché ; marée infinie : 1 pour 500 points, 20 au plus. 150 points par jour au plus, comme les autres jeux.
const CAS_N = 100, CAS_DIFF = "FFNFNNFNNDFNNDFNNNNDFNNDFNNDNSFNNDFNNDNSFNNDFNNDNSFNNDFNNDNSFNNDFNNDNSNNDNFNDNDSNNDNFNDNDSNDNDFNDNDS";   // même profil que PROFIL dans cascade.html
const CAS_MULT = { D: 1.5, S: 2 }, CAS_BONUS = ["melange", "marteau", "dico"];
const casInt = (v, max) => { const n = Math.floor(Number(v)); return n > 0 ? Math.min(n, max) : 0; };
function casLit(o) {   // état propre, quelle que soit la provenance
  o = o && typeof o === "object" ? o : {}; const m = {}, r = {}, ach = {}, use = {}, src = k => o[k] && typeof o[k] === "object" ? o[k] : {}, e = String(o.e || "").replace(/[^0-3]/g, "0").slice(0, CAS_N).padEnd(CAS_N, "0");
  for (let n = 1; n <= CAS_N; n++) { const d = src("m")[n], x = casInt(src("r")[n], 9999999); if (typeof d === "string" && /^\d{2}\/\d{2}\/\d{4}$/.test(d)) m[n] = d; if (x) r[n] = x; }
  for (const k of CAS_BONUS) { ach[k] = casInt(src("ach")[k], 9999); use[k] = casInt(src("use")[k], 9999); }
  return { e, m, r, inf: casInt(o.inf, 99999999), dep: casInt(o.dep, 99999), ach, use };
}
function casReunit(a, b) {
  const x = casLit(a), y = casLit(b), g = (u, v) => { for (const k in v) u[k] = Math.max(u[k] || 0, v[k]); return u; };
  return { e: [...x.e].map((c, i) => c > y.e[i] ? c : y.e[i]).join(""), m: { ...y.m, ...x.m }, r: g(x.r, y.r), inf: Math.max(x.inf, y.inf), dep: Math.max(x.dep, y.dep), ach: g(x.ach, y.ach), use: g(x.use, y.use) };
}
async function casApi(b, out, ip) {
  const kc = "cas:" + ip; if (locked(kc)) return out(429, { error: "trop", msg: "Réessaie dans un instant." }); fail(kc, 120, 60e3);
  const name = normPseudo(b.name); let p = null;
  if (PSEUDO_RE.test(name) && b.token) { try { const q = await getPlayer(name); if (tokOk(q, b.token)) p = q; } catch {} }
  if (b.op === "sync") {
    if (!p || isGuest(name)) return out(200, { invite: 1 });
    const cas = casReunit(p.cas, b); if (JSON.stringify(cas) !== JSON.stringify(p.cas)) { p.cas = cas; savePlayer(name); }
    return out(200, { cas });
  }
  const n = Math.floor(Number(b.n)); if (!(n >= 0 && n <= CAS_N)) return out(400, { error: "niveau" });
  if (b.op === "start") {   // les parties sans pseudo sont ouvertes aussi : elles servent seulement au suivi
    const gid = crypto.randomBytes(9).toString("base64url"); ACTS.set(gid, { name: p ? name : null, jeu: "cascade", n, t0: Date.now() });
    if (ACTS.size > 5000) for (const [k, v] of ACTS) if (Date.now() - v.t0 > 1800e3) ACTS.delete(k);
    statAdd("cascade:ouverte-solo"); statAdd("cas:" + n + ":joue"); return out(200, { gid });
  }
  if (b.op === "fin") {
    const g = ACTS.get(String(b.gid || "")); if (!g || g.jeu !== "cascade" || g.n !== n || !suite(g.name, p ? name : null)) return out(200, { gain: 0, refus: "partie inconnue" });
    ACTS.delete(String(b.gid)); const long = Date.now() - g.t0 >= 8000, et = n ? casInt(b.et, 3) : 0, score = casInt(b.score, 9999999);
    statAdd("cascade:finie"); if (n) statAdd("cas:" + n + (et ? ":reussi" : ":rate"));
    if (!p) return out(200, { gain: 0, invite: 1 });
    const cas = casLit(p.cas); let pts = 0;
    if (!long) pts = 0;
    else if (!n) { pts = Math.min(20, Math.floor(score / 500)); cas.inf = Math.max(cas.inf, score); }
    else if (n === 1 || +cas.e[n - 2] > 0) {
      const avant = +cas.e[n - 1];
      if (et > avant) { pts = Math.round((5 + 5 * et) * (CAS_MULT[CAS_DIFF[n - 1]] || 1)); cas.e = cas.e.slice(0, n - 1) + et + cas.e.slice(n); } else if (et) pts = 5;
      if (b.mot && !cas.m[n]) { pts += 5; cas.m[n] = DAYKEY().split("-").reverse().join("/"); }
      if (score > (cas.r[n] || 0)) cas.r[n] = score;
    }
    p.cas = cas; const day = DAYKEY(); p.act = p.act && typeof p.act === "object" ? p.act : {}; const j = p.act.cascade && p.act.cascade.d === day ? p.act.cascade : { d: day, p: 0, n: 0 };
    const add = Math.max(0, Math.min(pts, ACT_CAP - j.p)); j.p += add; j.n++; p.act.cascade = j;
    let gain = 0; if (add) gain = await addPoints(name, p, "cascade", add, { sc: score }); else journal(p, { g: "cascade", pts: 0, sc: score }); savePlayer(name);
    return out(200, { gain: Math.round(gain * 10) / 10, plafond: j.p >= ACT_CAP, jour: j.p, cap: ACT_CAP, ...(isGuest(name) ? { invite: 1 } : {}) });
  }
  return out(400, { error: "op" });
}
const DEFI_DEPS = { redis, REDIS, SECRET: process.env.ML_KEY || RTOK || process.env.ADMIN_KEY || "", parisDay, normPseudo, PSEUDO_RE, getPlayer, tokOk, isGuest, savePlayer, addPoints, journal, statAdd, locked, fail, CAP: ACT_CAP };
const LP = require("./liberepop")(DEFI_DEPS), LR = require("./laronde")(DEFI_DEPS), BP = require("./billepop")(DEFI_DEPS), RB = require("./rebuspop")(DEFI_DEPS);   // 24/12 : Libère Pop et La Ronde, 2e et 3e défis du jour ; 26/12 : Bille Pop, le 4e
async function mlApi(b, out, ip) {
  let who = null, pl = null; const name = normPseudo(b.name);
  if (PSEUDO_RE.test(name) && b.token) { try { const p = await getPlayer(name); if (tokOk(p, b.token)) { who = name; pl = p; } } catch {} }
  if (b.op === "new") { const k = "ml:" + ip, f = fails.get(k); if (f && f.until > Date.now()) return out(429, { error: "trop", msg: "Trop de mots d'affilée : souffle un instant." }); fail(k, 400, 3600e3); }
  // points : une seule fois par mot, plafond de 150 par jour pour ce mode (barème dégressif des autres jeux non appliqué : le plafond le remplace)
  const award = async (id, pts) => {
    if (!pl || !pts) return 0;
    if (REDIS) { try { if (await redis(["SET", "ml:paid:" + id, "1", "NX", "EX", "172800"]) !== "OK") return 0; } catch (e) { return 0; } } else { if (mlGiven.has(id)) return 0; mlGiven.set(id, 1); if (mlGiven.size > 5000) mlGiven.delete(mlGiven.keys().next().value); }
    const day = DAYKEY(); pl.mlday = pl.mlday && pl.mlday.d === day ? pl.mlday : { d: day, p: 0, n: 0 };
    const add = Math.max(0, Math.min(pts, ML.DAY_CAP - pl.mlday.p)); pl.mlday.p += add; pl.mlday.n++;
    pl.ml = pl.ml || { found: 0, words: 0 }; pl.ml.found++;
    let real = 0; if (add) real = await addPoints(who, pl, "motlibre", add, false); statAdd("motlibre:trouve"); savePlayer(who); return Math.round(real * 10) / 10;
  };
  const av = pl && (b.op === "essai" || b.op === "fin") ? ML.peek(b.tok) : null;
  const [code, o] = await ML.api(b, who, parisDay(), award);
  if (av && !av.done && code === 200 && o.done) { journalMl(pl, av.id, Number(o.gained) || 0, o.ok); savePlayer(who); }
  if (b.op === "new" && code === 200) statAdd("motlibre:" + (b.mode === "prog" ? "progressif" : "libre"));
  if (pl && o && o.done !== undefined && b.op !== "new") o.today = pl.mlday && pl.mlday.d === DAYKEY() ? pl.mlday.p : 0;
  return out(code, o);
}
const MJ_TOTAL = new Map(), MJ_PRIZE = new Map();   // sans Redis (tests locaux) : points cumulés par pseudo, gagnants du jour
// fin de journée d'un joueur : ses moyennes (mots trouvés, essais, temps pour trouver, temps pour la 1re lettre bien placée)
// 23/11 : « Série du jour » — jours d'affilée où le Mot du jour a été terminé ; tous les 7 jours, 10 jetons offerts (une fois par jour)
const mjPrev = day => { const d = new Date(Date.UTC(+day.slice(0, 4), +day.slice(4, 6) - 1, +day.slice(6, 8)) - 864e5); return d.toISOString().slice(0, 10).replace(/-/g, ""); };
function mjSerie(p, day) { const z = p.ser = p.ser || { last: "", n: 0 }; if (z.last === day) return; z.n = z.last === mjPrev(day) ? z.n + 1 : 1; z.last = day; if (z.n % 7 === 0) { ensureWallet(p); p.coins = Math.round(p.coins + 10); z.gift = day; } }
function mjClose(p, st, sc, day) {
  if (day) mjSerie(p, day);
  const a = p.mj = p.mj || { days: 0, found: 0, pts: 0, nF: 0, msF: 0, gN: 0, gMs: 0 };
  if (st.ok) { a.found++; a.nF += st.t.length; a.msF += st.ms || 0; }
  if (sc.firstG != null) { a.gN++; a.gMs += sc.firstG; }
}
// audit 21/11 : un même appareil ne peut pas créer des dizaines d'invités pour essayer tous les mots (ni remplir la mémoire)
const mjGuestIp = new Map();   // "jour|ip" -> nombre d'invités différents
function mjGuestOk(day, ip, id) { const k = day + "|" + ip; let e = mjGuestIp.get(k); if (!e) { if (mjGuestIp.size > 50000) mjGuestIp.clear(); e = new Set(); mjGuestIp.set(k, e); } if (e.has(id)) return true; if (e.size >= 12) return false; e.add(id); return true; }
// ---------- Énigme du jour (22/11) : une énigme par jour, réponse gardée jusqu'au lendemain, solution révélée à minuit ----------
// enigmes.json est à la racine (jamais servi au navigateur) : q = énigme, s = solution affichée, r = réponses acceptées (sans accents)
let ENIG = []; try { ENIG = JSON.parse(fs.readFileSync(path.join(__dirname, "enigmes.json"), "utf8")).filter(e => e && e.q && e.s && Array.isArray(e.r) && e.r.length); } catch (e) { console.error("Énigmes illisibles :", e.message); }
const EN_START = Date.UTC(2026, 10, 22);
const enNum = day => Math.round((Date.UTC(+day.slice(0, 4), +day.slice(4, 6) - 1, +day.slice(6, 8)) - EN_START) / 864e5) + 1;
const enOf = day => { const n = enNum(day); return ENIG.length ? { n, ...ENIG[((n - 1) % ENIG.length + ENIG.length) % ENIG.length] } : null; };
const enNorm = v => String(v || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/œ/g, "oe").replace(/æ/g, "ae").replace(/[^a-z0-9]+/g, " ")
  .replace(/\b(le|la|les|l|un|une|des|du|de|d|c est|cest|ton|ta|tes|mon|ma|mes)\b/g, " ").replace(/\s+/g, " ").trim().split(" ").map(w => w.length > 3 ? w.replace(/[sx]$/, "") : w).join(" ");
function enLev(a, b) { if (Math.abs(a.length - b.length) > 1) return 9; const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; }
const enOk = (ans, e) => { const a = enNorm(ans); if (!a) return false; return e.r.some(r => { const x = enNorm(r); return a === x || (x.length >= 5 && enLev(a, x) <= 1); }); };
const EN_MEM = new Map();                                      // sans Redis (tests) : jour → Map(id → réponse)
async function enGet(day, id) { if (REDIS) { try { return JSON.parse(await redis(["HGET", "en:" + day, id]) || "null"); } catch { return null; } } const m = EN_MEM.get(day); return m ? m.get(id) || null : null; }
async function enPut(day, id, v, onlyNew) { if (REDIS) { const k = "en:" + day; const r = await redis([onlyNew ? "HSETNX" : "HSET", k, id, JSON.stringify(v)]); redis(["EXPIRE", k, String(40 * 86400)]).catch(() => {}); return onlyNew ? +r === 1 : true; }
  let m = EN_MEM.get(day); if (!m) { m = new Map(); EN_MEM.set(day, m); } if (onlyNew && m.has(id)) return false; m.set(id, v); return true; }
async function enCount(day) { if (REDIS) { try { const [t, o] = await Promise.all([redis(["HLEN", "en:" + day]), redis(["GET", "en:" + day + ":ok"])]); return { total: +t || 0, ok: +o || 0 }; } catch { return { total: 0, ok: 0 }; } }
  const m = EN_MEM.get(day); return { total: m ? m.size : 0, ok: m ? [...m.values()].filter(v => v.ok).length : 0 }; }
async function enApi(b, out, ip) {
  const day = parisDay(), e = enOf(day); if (!e) return out(503, { error: "pas d'énigme" });
  const yday = parisDay(new Date(Date.now() - 86400e3)), ye = enOf(yday);
  let id = null, name = normPseudo(b.name), pl = null;
  if (PSEUDO_RE.test(name) && b.token) { try { const p = await getPlayer(name); if (tokOk(p, b.token)) { id = name; pl = p; } } catch {} }
  const gid = /^[a-z0-9]{12,24}$/.test(String(b.guest || "")) ? "g:" + b.guest : ""; if (!id && gid) id = gid;
  let mine = id ? await enGet(day, id) : null;
  if (pl && gid) for (const d of [day, yday]) { if (await enGet(d, id)) continue; const v = await enGet(d, gid); if (!v) continue; if (await enPut(d, id, v, true) && d === day) mine = v; if (REDIS) redis(["HDEL", "en:" + d, gid]).catch(() => {}); else EN_MEM.get(d).delete(gid); }   // répondu avant d'avoir un pseudo
  if (b.op === "answer" && id && !mine) {
    const a = String(b.a || "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 40);
    if (!a) return out(400, { error: "vide", msg: "Écris ta réponse." });
    if ((id.startsWith("g:") || isGuest(id)) && ip && !mjGuestOk("en" + day, ip, id)) return out(429, { error: "trop", msg: "Trop de réponses invitées depuis cet appareil aujourd'hui : crée ton pseudo." });
    const v = { a, ok: enOk(a, e) };
    if (await enPut(day, id, v, true)) { mine = v; statAdd("enigme:reponse"); if (REDIS && v.ok) { redis(["INCR", "en:" + day + ":ok"]).catch(() => {}); redis(["EXPIRE", "en:" + day + ":ok", String(40 * 86400)]).catch(() => {}); } }
    else mine = await enGet(day, id);
  }
  // hier : solution, nombre de bonnes réponses, et la réponse du joueur (+5 points une seule fois pour un pseudo qui avait trouvé)
  let y = null;
  if (ye && ye.n >= 1) { const ym = id ? await enGet(yday, id) : null; const c = await enCount(yday); let gain = 0;
    if (ym && ym.ok && pl && !ym.c) { ym.c = 1; await enPut(yday, id, ym, false); addPoints(id, pl, "enigme", 5); savePlayer(id); gain = 5; }
    y = { n: ye.n, q: ye.q, s: ye.s, total: c.total, ok: c.ok, mine: ym ? { a: ym.a, ok: !!ym.ok } : null, gain }; }
  const c = await enCount(day);
  return out(200, { n: e.n, q: e.q, mine: mine ? { a: mine.a } : null, total: c.total, hier: y, ranked: !!pl && !isGuest(id) });
}
async function mjApi(b, out, ip) {
  if (b.op === "share") { statAdd("motdujour:partage"); return out(200, { ok: true }); }
  // série du direct : rien n'est gardé (l'animateur joue pour le tchat), le mot reste sur le serveur jusqu'à la révélation
  if (b.op === "live" || b.op === "livec" || b.op === "liver") {
    const n = Math.max(1, Math.min(10, Number(b.n) || 1)), lw = MJ.liveWord(parisDay(), n);
    if (b.op === "live") return out(200, { n, len: lw.length, first: lw[0] });
    if (b.op === "liver") return out(200, { n, word: lw, def: MJ.liveDef(lw) });
    const g = MJ.strip(b.g);
    if (g.length !== lw.length) return out(200, { refus: "Le mot fait " + lw.length + " lettres." });
    if (g[0] !== lw[0]) return out(200, { refus: "Le mot commence par " + lw[0] + "." });
    if (!MJ.has(g)) return out(200, { refus: "« " + g + " » n'est pas dans le dictionnaire." });
    return out(200, { g, c: MJ.colors(g, lw), ok: g === lw });
  }
  const day = parisDay(), w = MJ.wordOf(day);
  // qui joue : un pseudo connecté (classé) ou un invité (identifiant tiré au hasard par son navigateur)
  let id = null, name = normPseudo(b.name), pl = null;
  if (PSEUDO_RE.test(name) && b.token) { try { const p = await getPlayer(name); if (tokOk(p, b.token)) { id = name; pl = p; } } catch {} }
  const gid = /^[a-z0-9]{12,24}$/.test(String(b.guest || "")) ? "g:" + b.guest : ""; if (!id && gid) id = gid;
  const m = await MJ.load(day); let st = id ? m.get(id) : null;
  if (pl && !(st && (st.t || []).length) && gid && m.has(gid)) st = await adopteMj(day, w, m, gid, id, pl);   // commencé sans fiche ni pseudo : la grille suit le joueur
  if (id && (id.startsWith("g:") || isGuest(id)) && !st && (b.op === "start" || b.op === "essai") && ip && !mjGuestOk(day, ip, id)) return out(429, { error: "trop", msg: "Trop de parties invitées depuis cet appareil aujourd'hui : crée ton pseudo pour jouer." });
  // le chrono démarre à la 1re lettre tapée (pas à l'ouverture de la page)
  if (b.op === "start") { if (!id) return out(400, { error: "joueur" }); if (!st) { const s = { t: [], ts: [], at: Date.now() }; m.set(id, s); MJ.persist(day, id, s); statAdd("motdujour:ouverte-solo"); } return out(200, { ok: 1 }); }
  if (b.op === "essai") {
    if (!id) return out(400, { error: "joueur" });
    const g = MJ.strip(b.g);
    const s = st || { t: [], ts: [], at: Date.now() };
    if (s.ok || s.t.length >= 6) return out(200, MJ.view(day, s, w));
    if (g.length !== w.length) return out(200, { refus: "Le mot fait " + w.length + " lettres." });
    if (g[0] !== w[0]) return out(200, { refus: "Le mot commence par " + w[0] + "." });
    if (!MJ.has(g)) return out(200, { refus: "« " + g + " » n'est pas dans le dictionnaire." });
    if (s.t.includes(g)) return out(200, { refus: "Mot déjà essayé." });
    const before = s.t.length ? MJ.score(s, w).pts : 0;
    s.t.push(g); s.ts = s.ts || []; s.ts.push(Date.now() - (s.at || Date.now())); if (g === w) { s.ok = 1; s.ms = s.ts[s.ts.length - 1]; }
    const sc = MJ.score(s, w); s.p = sc.pts;
    m.set(id, s); MJ.persist(day, id, s); statAdd(s.ok ? "motdujour:trouve" : s.t.length >= 6 ? "motdujour:rate" : "motdujour:essai");
    if (pl) {
      const delta = sc.pts - before;
      if (s.t.length === 1) { pl.mj = pl.mj || { days: 0, found: 0, pts: 0, nF: 0, msF: 0, gN: 0, gMs: 0 }; pl.mj.days++; }
      await mjPoints(id, pl, delta);
      if (s.ok || s.t.length >= 6) mjClose(pl, s, sc, day);
      savePlayer(id);
    }
    return out(200, { ...MJ.view(day, s, w), pts: sc.pts, gained: sc.pts - before, board: await MJ.board(day, id), mine: pl && !isGuest(id) ? mjMine(pl) : undefined });
  }
  // op « etat » : ma grille du jour + les chiffres du jour + les classements
  return out(200, { ...MJ.view(day, st, w), pts: st && st.t && st.t.length ? MJ.score(st, w).pts : 0, board: await MJ.board(day, id), ranked: !!pl && !isGuest(id), mine: pl && !isGuest(id) ? mjMine(pl) : undefined });
}
const mjMine = p => { const a = p.mj || {}; return { days: a.days || 0, found: a.found || 0, pts: a.pts || 0, avgN: a.found ? +(a.nF / a.found).toFixed(1) : null, avgMs: a.found ? Math.round(a.msF / a.found) : null, avgG: a.gN ? Math.round(a.gMs / a.gN) : null, wins: p.mjWins || 0, ser: (() => { const z = p.ser || {}, d = parisDay(); return { n: z.last === d || z.last === mjPrev(d) ? z.n || 0 : 0, today: z.last === d, gift: z.gift === d }; })() }; };
// minuit (Paris) : le 1er du classement du jour qui se termine gagne 5 jetons (une seule fois, même si le serveur redémarre)
async function mjPrize() {
  const yd = parisDay(new Date(Date.now() - 864e5));
  try {
    if (REDIS ? await redis(["EXISTS", "mj:prize:" + yd]) : MJ_PRIZE.has(yd)) return;
    const d = await MJ.dayList(yd); const top = d.list.find(x => !x.guest); if (!top || top.pts <= 0) return;
    const rec = JSON.stringify({ name: top.name, pts: top.pts, coins: 5 });
    if (REDIS) { const ok = await redis(["SET", "mj:prize:" + yd, rec, "NX", "EX", String(90 * 86400)]); if (!ok) return; } else MJ_PRIZE.set(yd, rec);
    const p = await getPlayer(top.name); if (!p) return;
    ensureWallet(p); p.coins = Math.round(p.coins + 5); p.mjWins = (p.mjWins || 0) + 1; savePlayer(top.name);
    console.log("Mot du jour " + yd + " : 5 jetons pour " + top.name + " (" + top.pts + " points)");
  } catch (e) { console.error("Mot du jour (prix de minuit) :", e.message); }
}
setTimeout(mjPrize, 20e3); setInterval(mjPrize, 5 * 60e3);
// reprise des parties jouées avant le barème à points (20-21/11) : points cumulés et moyennes, une seule fois
async function mjBackfill() {
  if (!REDIS) return;
  try {
    if (!(await redis(["SET", "mj:v2", "1", "NX"]))) return;
    for (const day of ["20261120", "20261121"]) {
      const m = await MJ.load(day), w = MJ.wordOf(day);
      for (const [id, st] of m) {
        if (id.startsWith("g:") || !(st.t || []).length) continue;
        const p = await getPlayer(id); if (!p) continue; const sc = MJ.score(st, w);
        p.mj = p.mj || { days: 0, found: 0, pts: 0, nF: 0, msF: 0, gN: 0, gMs: 0 }; p.mj.days++; p.mj.pts += sc.pts; st.p = sc.pts; MJ.persist(day, id, st);
        if (st.ok || st.t.length >= 6) mjClose(p, st, sc);
        if (sc.pts > 0) { addPoints(id, p, "motdujour", sc.pts); await redis(["ZINCRBY", "mj:pts", String(sc.pts), id]); }
        savePlayer(id);
      }
    }
    MJ.resetTot(); console.log("Mot du jour : points des 20 et 21/11 repris");
  } catch (e) { console.error("Mot du jour (reprise) :", e.message); }
}
setTimeout(mjBackfill, 15e3);
// ---------- comptes invités (26/11) ----------
// Un visiteur sans compte reçoit « INVITE » + 4 chiffres (5 quand il n'en reste plus) pour jouer à plusieurs tout de suite.
// À l'inscription (ou à la connexion) sur le même appareil, tout ce que l'invité a fait passe dans le compte, puis la fiche
// de l'invité est archivée : { guest, merged } ; elle reste réservée, donc ce numéro n'est jamais redonné à un autre visiteur.
async function creeInvite(ip) {
  const k = "gip:" + ip; if (locked(k)) return null; fail(k, 40, 3600e3);
  for (let i = 0; i < 60; i++) {
    const n = "INVITE" + (i < 40 ? 1000 + crypto.randomInt(9000) : 10000 + crypto.randomInt(90000));
    if (players.has(n)) continue;
    const np = { guest: 1, toks: [], salons: {}, acc: {}, migS: 1, c: Date.now() }; const token = newToken(np);
    if (REDIS && (await redis(["SET", "pl:" + n, JSON.stringify(np), "NX", "EX", String(INV_S)])) !== "OK") continue;
    if (players.has(n)) continue;
    players.set(n, np); savePlayer(n); return { name: n, token };
  }
  return null;
}
async function guestApi(ip, out) {
  const lk = locked("gip:" + ip); if (lk) return out(429, { error: "trop", msg: "Trop d'essais. Réessaie dans " + lk + " min." });
  try { const g = await creeInvite(ip); if (g) return out(200, { ...g, guest: 1 }); } catch (e) { console.error("Compte invité :", e.message); }
  return out(503, { error: "indispo", msg: "Impossible de te donner un nom d'invité pour le moment. Réessaie." });
}
// 29/12 (Juvenal : « différencier les invités dès le départ ») : à sa première vraie partie, un visiteur sans pseudo reçoit une fiche
// INVITE####, reconnue par un cookie du site (mp_inv, 6 mois, illisible par les pages). Ses points, son historique, ses médailles et ses
// défis y sont gardés, hors classement, puis passent dans le compte à l'inscription ou à la connexion (mergeGuest).
// Un joueur connecté envoie son pseudo et son jeton : le cookie n'est alors pas regardé.
const INV_JEU = { mj: ["essai"], en: ["answer"], mlp: ["essai"], act: ["fin"], cascade: ["fin"], rebus: ["fin"], liberepop: ["fin"], laronde: ["fin"], billepop: ["fin"] };
const invCookie = (req, res, v) => res.setHeader("Set-Cookie", [].concat(res.getHeader("Set-Cookie") || [], "mp_inv=" + v + "; Max-Age=" + (v ? INV_S : 0) + "; Path=/; HttpOnly; SameSite=Lax" + (req.headers["x-forwarded-proto"] === "https" ? "; Secure" : "")));
async function invDe(req) {
  let v = ""; try { v = cookieOf(req, "mp_inv"); } catch (e) {} const m = /^(INVITE\d{4,5})\.([\w-]{20,60})$/.exec(v); if (!m) return null;
  const p = await getPlayerStrict(m[1]); return p && p.guest && !p.merged && tokOk(p, m[2]) ? { name: m[1], token: m[2], p } : null;
}
async function poseInvite(req, res, b, route, ip) {
  if (!INV_JEU[route] || b.token) return;
  try {
    let g = await invDe(req);   // aucun cookie reçu = navigateur qui les bloque : on joue comme avant, sinon chaque essai ouvrirait une nouvelle fiche
    if (!g && INV_JEU[route].includes(b.op) && req.headers.cookie && !BOT_RE.test(req.headers["user-agent"] || "")) g = await creeInvite(ip);
    if (!g) return; if (INV_JEU[route].includes(b.op)) invCookie(req, res, g.name + "." + g.token);   // 6 mois de plus à chaque partie
    b.name = g.name; b.token = g.token;
  } catch (e) { console.error("Invité :", e.message); }   // stockage en panne : la partie se joue quand même, sans être gardée
}
// une partie commencée en invité (ou sans rien) se termine normalement si le joueur vient de créer son pseudo
const suite = (avant, name) => avant === name || (!avant && !!name) || (isGuest(avant) && (players.get(avant) || {}).merged === name);
// Mot du jour commencé avec l'ancien numéro d'appareil (g:…) : il devient celui du joueur, avec ses points
async function adopteMj(day, w, m, gid, id, pl) {
  const st = m.get(gid); if (!st) return null; MJ.rename(gid, id, [day]); if (!m.has(id)) { m.set(id, st); m.delete(gid); } MJ.persist(day, id, st); if (REDIS) redis(["HDEL", "mj:" + day, gid]).catch(() => {});
  if (st.t.length) { const sc = MJ.score(st, w); pl.mj = pl.mj || { days: 0, found: 0, pts: 0, nF: 0, msF: 0, gN: 0, gMs: 0 }; pl.mj.days++; await mjPoints(id, pl, sc.pts); if (st.ok || st.t.length >= 6) mjClose(pl, st, sc, day); savePlayer(id); }
  return st;
}
const mjCumul = (id, v) => { if (REDIS) redis(["ZINCRBY", "mj:pts", String(v), id]).catch(() => {}); else MJ_TOTAL.set(id, (MJ_TOTAL.get(id) || 0) + v); };
async function mjPoints(id, pl, v) { if (!(v > 0)) return; await addPoints(id, pl, "motdujour", v); pl.mj.pts = (pl.mj.pts || 0) + v; if (!isGuest(id)) mjCumul(id, v); MJ.resetTot(); }
// reprise d'un compte invité : fresh = compte qui vient d'être créé (on reprend tout), sinon on ajoute ce qui peut s'ajouter
async function mergeGuest(name, p, gName, gTok, fresh) {
  gName = normPseudo(gName); if (!isGuest(gName) || isGuest(name) || !gTok) return null;
  let g; try { g = await getPlayerStrict(gName); } catch (e) { return null; }
  if (!g || !g.guest || g.merged || !tokOk(g, gTok)) return null;
  g.merged = name;   // tout de suite : deux demandes en même temps ne le reprennent pas deux fois
  const KEEP = new Set(["h", "salt", "toks", "c", "guest", "merged", "migS", "salons", "acc", "skin", "dcl"]), copie = v => JSON.parse(JSON.stringify(v));
  const objet = (o, k) => o[k] = o[k] && typeof o[k] === "object" ? o[k] : {}, somme = (t, x) => { for (const [k, v] of Object.entries(x || {})) if (Array.isArray(v)) { const u = t[k] = t[k] || v.map(() => 0); v.forEach((n, i) => { u[i] = r2((u[i] || 0) + (Number(n) || 0)); }); } else if (v && typeof v === "object") somme(objet(t, k), v); else if (typeof v === "number") t[k] = r2((Number(t[k]) || 0) + v); };
  // Mot du jour et énigme : la grille de l'invité devient celle du compte ; si le compte avait déjà joué ce jour-là, la sienne reste et celle de l'invité disparaît
  const doubles = []; try { doubles.push(...await suitInvite(gName, name)); } catch (e) { console.error("Reprise d'un invité (Mot du jour) :", e.message); }
  const jours = Object.keys({ ...((g.pts || {}).d || {}), ...((g.pts || {}).r || {}) }), bruts = {};   // points du jeu repris, jour par jour
  for (const d of jours) for (const [k, v] of Object.entries(jourPts(g, d) || {})) {
    const deja = Number((jourPts(p, d) || {})[k]) || 0, x = fresh ? v : k === "motdujour" ? (doubles.some(z => z.day === d.replace(/-/g, "")) ? 0 : v) : Math.max(0, Math.min(v, ACT_CAP - deja));   // jamais plus que le maximum du jour, invité et compte réunis
    if (x > 0) (bruts[d] = bruts[d] || {})[k] = r2(x);
  }
  if (fresh) { for (const [k, v] of Object.entries(g)) if (!KEEP.has(k)) p[k] = copie(v); }
  else {
    const tot = Object.values(bruts).reduce((t, o) => t + Object.values(o).reduce((a, v) => a + v, 0), 0);
    if (tot > 0) { p.pts = p.pts || { tot: 0, g: {}, d: {}, v: 2 }; migratePts(p); const avant = p.pts.tot, plus = r2(scoreAdd(avant, tot) - avant);   // même courbe que pour une partie
      p.pts.tot = r2(avant + plus); p.pts.brut = Math.round((p.pts.brut || 0) + tot); p.pts.ever = 1; objet(p.pts, "g"); objet(p.pts, "d"); objet(p.pts, "r");
      for (const [d, o] of Object.entries(bruts)) for (const [k, v] of Object.entries(o)) { const t = plus * v / tot; p.pts.g[k] = r2((p.pts.g[k] || 0) + t); const j = objet(p.pts.d, d); j[k] = r2((j[k] || 0) + t); const b = objet(p.pts.r, d); b[k] = r2((b[k] || 0) + v); }
      balSnap(p); }
    for (const [game, h] of Object.entries(g.hist || {})) { p.hist = p.hist || {}; const t = p.hist[game] = p.hist[game] || {};
      for (const [c, e] of Object.entries(h)) { const x = t[c] = t[c] || {}; if (e.s && (!x.s || e.s < x.s)) x.s = e.s; if (e.d && (!x.d || e.d < x.d)) x.d = e.d; } }
    for (const [game, d] of Object.entries(g.solo || {})) { p.solo = p.solo || {}; if (!p.solo[game]) p.solo[game] = d; }
    if (typeof g.coins === "number" && g.coins > 70) { ensureWallet(p); p.coins += g.coins - 70; }   // seulement ce que l'invité a gagné en plus des 70 de départ
    // dernières parties, bilan par jeu, adversaires, médailles, Mot libre, compteurs du jour
    if (Array.isArray(g.jx)) p.jx = g.jx.concat(Array.isArray(p.jx) ? p.jx : []).sort((x, y) => y.t - x.t).slice(0, 30);
    for (const k of ["bil", "adv", "med", "ml"]) if (g[k]) somme(objet(p, k), g[k]);
    if (Array.isArray(g.mlj)) p.mlj = g.mlj.concat(p.mlj || []).slice(0, 12);
    const jour = (a, b) => !a || (b && b.d > a.d) ? copie(b) : !b || b.d < a.d ? a : { ...a, p: Math.min(ACT_CAP, a.p + b.p), n: a.n + b.n, ...(a.best || b.best ? { best: Math.max(a.best || 0, b.best || 0) } : {}) };
    for (const [k, v] of Object.entries(g.act || {})) { objet(p, "act"); p.act[k] = jour(p.act[k], v); } if (g.mlday) p.mlday = jour(p.mlday, g.mlday);
    if (g.mj) { p.mj = p.mj || { days: 0, found: 0, pts: 0, nF: 0, msF: 0, gN: 0, gMs: 0 }; somme(p.mj, g.mj);
      for (const { day, st } of doubles) { const w = MJ.wordOf(day), sc = MJ.score(st, w), o = { mj: null }; mjClose(o, st, sc); somme(p.mj, { days: -1, pts: -sc.pts, ...(st.ok || st.t.length >= 6 ? Object.fromEntries(Object.entries(o.mj).filter(e => e[1]).map(([k, v]) => [k, -v])) : {}) }); } }
    if (g.ser && g.ser.last) p.ser = uneSerie(p.ser, g.ser);
    if (g.cas) p.cas = casReunit(p.cas, g.cas); RB.reprend(p, g);
    for (const D of [LP, LR, BP]) D.reprend(p, g);
  }
  // 03/12 : les points de l'invité comptent aussi dans les classements du jour, de la semaine, du mois et par jeu (avant : seulement le général)
  if (!HORS_CLASSEMENT.has(name)) { const lim = new Date(Date.now() + 3600e3 - 21 * 864e5).toISOString().slice(0, 10), mois = DAYKEY().slice(0, 7); let mj = 0;
    for (const [day, o] of Object.entries(bruts)) { const wk = weekOf(day);
      for (const [game, v] of Object.entries(o)) { if (game === "motdujour") mj += v; if (day >= lim) { perInc("w:" + wk, name, v); perInc("d:" + day, name, v); perInc("w:" + wk + ":g:" + game, name, v); } if (day.startsWith(mois)) perInc("m:" + mois, name, v); } }
    if (mj > 0) mjCumul(name, mj); p.seen = Date.now(); }
  for (const D of [LP, LR, BP]) { try { await D.classeInvite(g, name); } catch (e) {} }   // défi du jour réussi en invité : il entre au classement du jour
  LEC.clear();
  // salons et tables : la place de l'invité passe au compte
  for (const id of Object.keys(g.acc || {})) { try { const a = await getAcc(id); if (!a || !a.members[gName]) continue;
    if (!a.members[name]) a.members[name] = a.members[gName]; delete a.members[gName]; if (a.owner === gName) a.owner = name;
    if (!a.temp) { p.acc = p.acc || {}; p.acc[id] = p.acc[id] || Date.now(); } saveAcc(a); } catch (e) {} }
  if (p.pts && p.pts.tot >= 0) { rankMem.set(name, p.pts.tot); if (REDIS) redis(["ZADD", "rank", String(p.pts.tot), name]).catch(() => {}); }
  players.set(gName, { guest: 1, merged: name, c: g.c, m: Date.now() }); savePlayer(gName);   // archivé, jamais redonné
  statAdd("compte:invite-repris"); return { nom: gName, ...bilanInvite(g) };
}
const bilanInvite = g => ({ parties: Object.values(g.bil || {}).reduce((t, x) => t + (Number(x[0]) || 0), 0), pts: Math.round((g.pts && g.pts.tot) || 0) });
// Mot du jour et énigme des 40 derniers jours : passe les grilles de l'invité au compte ; renvoie les jours joués deux fois
async function suitInvite(old, nv) {
  const doubles = [], days = []; for (let i = 0; i < 40; i++) days.push(parisDay(new Date(Date.now() - i * 864e5)));
  const g = players.get(old) || {}, joues = new Set(Object.keys((g.pts && g.pts.r) || {}).map(d => d.replace(/-/g, "")));
  for (const day of days.filter((d, i) => i < 2 || joues.has(d))) {
    const m = await MJ.load(day), st = m.get(old); if (!st) continue;
    const a = m.get(nv); if (a && (a.t || []).length) { m.delete(old); if ((st.t || []).length) doubles.push({ day, st }); } else { MJ.rename(old, nv, [day]); if (!m.has(nv)) { m.set(nv, st); m.delete(old); } MJ.persist(day, nv, st); }
    if (REDIS) redis(["HDEL", "mj:" + day, old]).catch(() => {});
  }
  for (const day of days.slice(0, 2)) { const v = await enGet(day, old); if (!v) continue; if (!(await enGet(day, nv))) await enPut(day, nv, v, true);
    if (REDIS) redis(["HDEL", "en:" + day, old]).catch(() => {}); else if (EN_MEM.get(day)) EN_MEM.get(day).delete(old); }
  MJ.resetTot(); return doubles;
}
// deux séries de jours d'affilée (compte et invité) : réunies si elles se touchent ou se recouvrent, sinon la plus récente
function uneSerie(a, b) {
  if (!a || !a.last) return { ...b }; const J = d => Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8)) / 864e5; if (J(b.last) > J(a.last)) [a, b] = [b, a];
  const fa = J(a.last), da = fa - a.n + 1, fb = J(b.last), db = fb - b.n + 1; return { ...b, ...a, n: fb >= da - 1 ? fa - Math.min(da, db) + 1 : a.n, ...(a.gift || b.gift ? { gift: [a.gift || "", b.gift || ""].sort()[1] } : {}) };
}
// 03/12 : changement de pseudo (onglet Profil) — une fois tous les 30 jours, pseudo libre (les pseudos sont en majuscules : la casse ne compte pas).
// Le compte est recopié sous le nouveau nom (réservation atomique NX), puis tout ce qui est rangé par pseudo suit : salons, classements
// (général, Mot du jour, jour, semaine, par jeu), skin, coffre, Mot du jour et énigmes des jours passés. L'ancien pseudo reste réservé (pas réutilisable).
const RENOM_MS = 30 * 864e5;
const renomDispo = p => (p && p.ren ? p.ren + RENOM_MS : 0);
const dateFrP = t => new Date(t).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "long", year: "numeric" });
async function renomme(name, p, b, out, bad) {
  const nv = normPseudo(b.nouveau);
  if (p.guest || isGuest(name)) return bad("nouveau", "Crée d'abord ton pseudo pour pouvoir le changer.");
  if (nv === name) return bad("nouveau", "C'est déjà ton pseudo.");
  if (/^INVIT/.test(nv) || !PSEUDO_RE.test(nv)) return bad("nouveau", "Pseudo : 2 à 7 caractères, lettres A-Z, chiffres et @ # _ (sans espace).");
  const next = renomDispo(p);
  if (Date.now() < next) return out(429, { error: "delai", next, msg: "Tu pourras changer de pseudo à partir du " + dateFrP(next) + "." });
  const pris = () => out(409, { error: "pris", field: "nouveau", msg: "Le pseudo « " + nv + " » est déjà pris. Choisis-en un autre." });
  if (creating.has(nv) || players.has(nv)) return pris();
  try { if (await getPlayerStrict(nv)) return pris(); } catch (e) { return out(503, { error: "indispo", msg: "Le changement n'a pas pu se faire. Réessaie plus tard." }); }
  let done; creating.set(nv, new Promise(z => done = z));
  try {
    const np = JSON.parse(JSON.stringify(p)); np.ren = Date.now(); np.prev = name; const token = newToken(np);
    if (REDIS) { let r; try { r = await redis(["SET", "pl:" + nv, JSON.stringify(np), "NX"]); } catch (e) { return out(503, { error: "indispo", msg: "Le changement n'a pas pu se faire. Réessaie plus tard." }); } if (r !== "OK") return pris(); }
    if (players.has(nv)) return pris();
    players.set(nv, np); savePlayer(nv);
    players.set(name, { renamed: nv, c: p.c, m: Date.now() }); savePlayer(name);   // ancien pseudo : réservé, plus de code secret, les jetons ne marchent plus
    try { await suitPseudo(name, nv, np); } catch (e) { console.error("Changement de pseudo (suite) :", e.message); }
    statAdd("compte:renomme");
    return out(200, { name: nv, token, renom: renomDispo(np), msg: "Ton pseudo est maintenant " + nv + "." });
  } finally { creating.delete(nv); done(); }
}
async function suitPseudo(old, nv, np) {
  for (const id of Object.keys(np.acc || {})) { try { const a = await getAcc(id); if (!a) continue; let ch = false;
    if (a.members[old]) { if (!a.members[nv]) a.members[nv] = a.members[old]; delete a.members[old]; ch = true; }
    if (a.pend && a.pend[old]) { a.pend[nv] = a.pend[old]; delete a.pend[old]; ch = true; }
    if (a.owner === old) { a.owner = nv; ch = true; }
    if (ch) { saveAcc(a); evict(id, old); } } catch (e) {} }
  if (rankMem.has(old)) { rankMem.set(nv, rankMem.get(old)); rankMem.delete(old); }
  if (skinMem.has(old)) { skinMem.set(nv, skinMem.get(old)); skinMem.delete(old); }
  for (const m of PER.values()) if (m.has(old)) { m.set(nv, m.get(old)); m.delete(old); }
  const days = []; for (let t = Date.UTC(2026, 10, 20); ; t += 864e5) { const d = new Date(t).toISOString().slice(0, 10).replace(/-/g, ""); if (d > parisDay()) break; days.push(d); }
  MJ.rename(old, nv, days); for (const d of days) { const m = EN_MEM.get(d); if (m && m.has(old)) { m.set(nv, m.get(old)); m.delete(old); } }
  if (!REDIS) return;
  const R = (...a) => redis(a).catch(() => null);
  const zmove = async k => { const sc = await R("ZSCORE", k, old); if (sc !== null && sc !== undefined) { await R("ZADD", k, String(sc), nv); await R("ZREM", k, old); } };
  const hmove = async k => { const v = await R("HGET", k, old); if (v !== null && v !== undefined) { await R("HSET", k, nv, v); await R("HDEL", k, old); } };
  await zmove("rank"); await zmove("mj:pts"); await hmove("skins"); await R("RENAME", "bx:" + old, "bx:" + nv);
  const per = new Set(); for (let i = 0; i < 22; i++) { const day = new Date(Date.now() + 3600e3 - i * 864e5).toISOString().slice(0, 10); per.add("d:" + day); per.add("m:" + day.slice(0, 7)); const wk = weekOf(day); per.add("w:" + wk); ROIS.forEach(g => per.add("w:" + wk + ":g:" + g)); }
  await Promise.all([...per].map(k => zmove("rank:" + k)));
  await Promise.all(days.flatMap(d => [hmove("mj:" + d), hmove("en:" + d)]));
}
const LEC = new Map(), LEC_MS = 15e3, LEC_S = { s: 0, n: 0 };
async function api(req, res, route) {
  const out = (code, o) => { res.writeHead(code, { "content-type": "application/json", "cache-control": "no-store" }); res.end(JSON.stringify(o)); };
  if (req.method !== "POST") return out(405, { error: "méthode" });
  const MAXB = route === "solo" ? 96 * 1024 : 4096;
  let body = ""; for await (const ch of req) { body += ch; if (body.length > MAXB) return out(413, { error: "trop long" }); }
  let b; try { b = JSON.parse(body || "{}"); } catch { return out(400, { error: "json" }); }
  if (!b || typeof b !== "object" || Array.isArray(b)) return out(400, { error: "json" });   // 05/12 : null, nombre, texte → 400
  const ip = clientIp(req);
  await poseInvite(req, res, b, route, ip);
  if (route === "create" || route === "login") { try { const g = await invDe(req); if (g) { b.guest = g.name; b.gtoken = g.token; } } catch (e) {} }
  if (route === "invite") { const kq = "inv:" + ip; if (locked(kq)) return out(200, {}); fail(kq, 60, 60e3); let g = null; try { g = await invDe(req); } catch (e) {} return out(200, g ? bilanInvite(g.p) : {}); }   // ce que l'invité garderait en créant son pseudo
  const name = normPseudo(b.name);
  // 06/12 (contrôle de solidité) : les lectures de classement coûtent des commandes Redis (quota gratuit Upstash : 500 000 / mois).
  // Frein par adresse (150 lectures / min) et réponses gardées 15 s ; au-delà de 25 calculs / s pour tout le site, on sert la
  // version commune (sans la carte du joueur) plutôt que de recalculer.
  if (["rank", "stats", "champ", "fiche"].includes(route)) {
    const kl = "lec:" + ip; if (locked(kl)) return out(429, { error: "trop", msg: "Trop de demandes : réessaie dans un instant." }); fail(kl, 90, 60e3);
    // la carte du joueur (sa place, son écart) n'est calculée que pour un joueur connecté (jeton valide) ; sinon, version commune
    let moi = null; if (route !== "fiche" && PSEUDO_RE.test(name) && b.token) { try { if (tokOk(await getPlayer(name), b.token)) moi = name; } catch {} }
    const qui = route === "fiche" ? normPseudo(b.qui || b.name) : moi, per = ["g", "w", "d", "m"].includes(b.periode) ? b.periode : "g";
    const cle = route + ":" + (route === "stats" ? per : "") + ":" + (qui || ""), c = LEC.get(cle);
    if (c && Date.now() - c.t < LEC_MS) return out(c.code, c.o);
    const s = Math.floor(Date.now() / 1000); if (LEC_S.s !== s) { LEC_S.s = s; LEC_S.n = 0; }
    if (++LEC_S.n > 25 && route !== "fiche") { const g = LEC.get(route + ":" + (route === "stats" ? per : "") + ":"); if (g) return out(g.code, g.o); }
    let code = 200, o;
    if (route === "rank") o = await topRank(qui); else if (route === "stats") o = await statsInfo(qui, per);
    else if (route === "champ") o = { ...(await champInfo(qui)), couronnes: await courDerniers() }; else [code, o] = await ficheJoueur(qui);
    LEC.set(cle, { t: Date.now(), code, o }); if (LEC.size > 3000) for (const [k, v] of LEC) { if (Date.now() - v.t > LEC_MS) LEC.delete(k); if (LEC.size < 2000) break; }
    return out(code, o);
  }
  if (route === "mj") return mjApi(b, out, clientIp(req));
  if (route === "ml") return mlApi(b, out, clientIp(req));
  if (route === "mlp") return mlpApi(b, out, clientIp(req));
  if (route === "act") return actApi(b, out);
  if (route === "cascade") return casApi(b, out, ip);
  if (route === "rebus") return RB(b, out, ip);
  if (route === "liberepop") return LP(b, out, ip);
  if (route === "laronde") return LR(b, out, ip);
  if (route === "billepop") return BP(b, out, ip);
  if (route === "mgdj") { const kq = "mgdj:" + ip; if (locked(kq)) return out(429, { error: "trop", msg: "Réessaie dans un instant." }); fail(kq, 60, 60e3); return mgdjApi(b, out); }
  if (route === "bombe") return bombeApi(b, out, ip);
  if (route === "push") { const kp = "push:" + ip; if (locked(kp)) return out(429, { error: "trop", msg: "Réessaie dans un instant." }); fail(kp, 20, 60e3);
    let nom = null; try { const n = normPseudo(b.name); if (PSEUDO_RE.test(n) && b.token && !isGuest(n)) { const p = await getPlayer(n); if (tokOk(p, b.token)) nom = n; } } catch (e) {}
    return PUSH.api(b, out, nom); }
  if (route === "panne") {   // 15/12 (Juvenal) : journal des pannes vues par les joueurs (erreurs de l'appli, coupures en partie)
    const kp = "panne:" + ip; if (locked(kp)) return out(200, { ok: true }); fail(kp, 12, 10 * 60e3);
    const type = String(b.type || "").replace(/[^a-z]/g, "").slice(0, 12) || "autre"; statAdd("panne:" + type);
    const ligne = JSON.stringify({ t: new Date().toISOString().slice(11, 19), type, msg: String(b.msg || "").slice(0, 300), page: String(b.page || "").slice(0, 60), ua: String(b.ua || "").slice(0, 120), qui: PSEUDO_RE.test(String(b.name || "")) ? String(b.name) : "" });
    if (REDIS) { const k = "pannes:" + parisDay(); try { await redis(["LPUSH", k, ligne]); await redis(["LTRIM", k, "0", "299"]); await redis(["EXPIRE", k, "691200"]); } catch (e) {} } else { PANNES.unshift(ligne); PANNES.length = Math.min(PANNES.length, 300); }
    return out(200, { ok: true });
  }
  if (route === "sal") return RT.salApi(b, out);
  if (route === "pt") return RT.partieApi(b, out);
  if (route === "en") return enApi(b, out, clientIp(req));
  const bad = (field, detail) => out(400, { error: "saisie", field, msg: "Vérifie les informations saisies.", detail });
  if (route === "guest") return guestApi(ip, out);
  if (route === "create" && /^INVIT/.test(name)) return bad("name", "Ce pseudo est réservé aux invités. Choisis-en un autre.");
  if (!PSEUDO_RE.test(name)) return bad("name", "Pseudo : 2 à 7 caractères, lettres A-Z, chiffres et @ # _ (sans espace).");
  // lecture stricte : si le stockage ne répond pas, on le dit (on ne répond pas « identifiants incorrects »)
  const DOWN = "Le site ne peut pas accéder aux comptes pour le moment. Réessaie plus tard.";
  let p; try { p = await getPlayerStrict(name); } catch (e) { console.error("Lecture du compte :", e.message); return out(503, { error: "indispo", msg: DOWN }); }
  const authed = () => tokOk(p, b.token);
  const pinOk = /^\d{4}$/.test(String(b.pin || ""));
  const PIN_DETAIL = "Code secret : exactement 4 chiffres.";
  const tooMany = mn => out(429, { error: "trop", msg: "Trop d'essais. Réessaie dans " + mn + " min." });
  if (route === "create") {
    const lk = locked("ip:" + ip); if (lk) return tooMany(lk);
    if (!pinOk) return bad("pin", PIN_DETAIL);
    const taken = () => out(409, { error: "pris", field: "name", msg: "Ce pseudonyme n'est pas disponible. Choisis-en un autre ou connecte-toi à ton compte." });
    if (p || players.has(name)) return taken();
    // une création du même pseudo est en cours : on attend son issue ; si elle a échoué (stockage), cette demande-ci peut réussir
    if (creating.has(name)) { await creating.get(name); if (players.has(name) || creating.has(name)) return taken(); }
    let done; creating.set(name, new Promise(z => done = z));
    try {
      fail("ip:" + ip, 20, 10 * 60e3);
      const salt = crypto.randomBytes(12).toString("hex");
      const np = { h: await hashPin(b.pin, salt), salt, toks: [], salons: {}, acc: {}, migS: 1, c: Date.now() };
      const token = newToken(np);
      // réservation atomique : si deux créations arrivent en même temps, une seule obtient le pseudo
      if (REDIS) { const r = await redis(["SET", "pl:" + name, JSON.stringify(np), "NX"]); if (r !== "OK") return taken(); }
      if (players.has(name)) return taken();
      players.set(name, np);
      const mg = await mergeGuest(name, np, b.guest, b.gtoken, true);   // le compte invité de cet appareil est repris dans le nouveau compte
      savePlayer(name); statAdd("compte:cree"); if (mg) invCookie(req, res, "");
      return out(200, { name, token, salons: [], merged: mg ? mg.nom : undefined, repris: mg ? { parties: mg.parties, pts: mg.pts } : undefined });
    } catch (e) { console.error("Création de compte :", e.message); return out(503, { error: "indispo", msg: "Le compte n'a pas pu être enregistré (stockage indisponible). Rien n'a été créé : réessaie plus tard." }); }
    finally { creating.delete(name); done(); }
  }
  if (route === "login") {
    if (!pinOk) return bad("pin", PIN_DETAIL);
    const lk = locked("pl:" + name) || locked("ip:" + ip); if (lk) return tooMany(lk);
    // même calcul et même message que le pseudo existe ou non : on ne révèle pas lequel est faux
    const h = await hashPin(b.pin, p && !p.guest && p.salt ? p.salt : DUMMY_SALT);   // un compte invité n'a pas de code secret
    const ok = !!p && !p.guest && !!p.h && h.length === p.h.length && crypto.timingSafeEqual(Buffer.from(h), Buffer.from(p.h));
    if (!ok) { fail("pl:" + name, 5, 15 * 60e3); fail("ip:" + ip, 30, 15 * 60e3); return out(401, { error: "ident", msg: "Identifiants incorrects." }); }
    fails.delete("pl:" + name); const token = newToken(p);
    const mg = await mergeGuest(name, p, b.guest, b.gtoken, false); savePlayer(name); if (mg) invCookie(req, res, "");
    let list = null; try { list = await salonList(name, p); } catch {}
    return out(200, { name, token, salons: list, merged: mg ? mg.nom : undefined, repris: mg ? { parties: mg.parties, pts: mg.pts } : undefined });
  }
  // 27/11 : suppression du compte (exigence Google Play) — demandée dans l'appli (Ma page) ou sur /supprimer-compte, confirmée par le code secret
  if (route === "delme") {
    if (!pinOk) return bad("pin", PIN_DETAIL);
    const lk = locked("pl:" + name) || locked("ip:" + ip); if (lk) return tooMany(lk);
    const h = await hashPin(b.pin, p && !p.guest && p.salt ? p.salt : DUMMY_SALT);
    const ok = !!p && !p.guest && !!p.h && h.length === p.h.length && crypto.timingSafeEqual(Buffer.from(h), Buffer.from(p.h));
    if (!ok) { fail("pl:" + name, 5, 15 * 60e3); fail("ip:" + ip, 30, 15 * 60e3); return out(401, { error: "ident", msg: "Identifiants incorrects." }); }
    try { await RT.oublieAmis(name, p); await deleteAccount(name, p); } catch (e) { console.error("Suppression de compte :", e.message); return out(503, { error: "indispo", msg: "La suppression n'a pas pu se faire. Réessaie plus tard." }); }
    statAdd("compte:supprime");
    return out(200, { ok: true, msg: "Ton compte " + name + " et ses données ont été supprimés." });
  }
  if (!authed()) return out(401, { error: "jeton", msg: "Reconnecte-toi avec ton code secret." });
  if (["salons", "sjoin", "screate", "skick", "scode", "sleave", "sdelete", "sdecide"].includes(route)) return void await salonApi(route, name, p, b, ip, out, bad);
  if (route === "rename") return renomme(name, p, b, out, bad);
  if (route === "me") { let list = null; try { list = await salonList(name, p); } catch {} return out(200, { name, salons: list, renom: renomDispo(p), med: medailles(p).jeux, pts: ptsOut(p), solo: Object.keys(p.solo || {}), coins: ensureWallet(p).coins, skin: p.skin || "", cour: courOut(p, true) }); }
  // 06/12 : couronnes — « vu » efface la pastille rouge du profil ; « titre » : se faire appeler Roi ou Reine
  if (route === "cour") {
    const c = p.cour = p.cour || { d: 0, w: 0, m: 0, h: [], neuf: 0 };
    if (b.op === "titre") { p.titre = b.titre === "reine" ? "reine" : "roi"; savePlayer(name); LEC.clear(); return out(200, { cour: courOut(p, true) }); }
    if (c.neuf) { c.neuf = 0; savePlayer(name); } return out(200, { cour: courOut(p, true) });
  }
  // skin du profil : le serveur vérifie que l'habillage existe et qu'il est débloqué (points au total, ou mois de décembre pour l'Hiver)
  if (route === "skin") {
    const id = String(b.skin || "");
    if (id && !SKINS.BY[id]) return out(400, { error: "Habillage inconnu." });
    if (id && id !== p.skin && !SKINS.unlocked(id, (p.pts && p.pts.tot) || 0, moisParis())) return out(403, { error: "Habillage pas encore débloqué : " + SKINS.condition(id) + "." });
    if (id) p.skin = id; else delete p.skin;
    savePlayer(name); skinMem.set(name, id);
    if (REDIS) (id ? redis(["HSET", "skins", name, id]) : redis(["HDEL", "skins", name])).catch(e => console.error("Skins Redis :", e.message));
    return out(200, { ok: true, skin: id });
  }
  if (route === "wallet" || route === "conv") {
    ensureWallet(p); p.cv = (p.cv || []).filter(x => Date.now() - x.t < 2 * 3600e3);
    const used = p.cv.reduce((a, x) => a + x.n, 0);
    if (route === "conv") {
      const n = Math.floor((Number(b.pts) || 0) / 4) * 4; const tot = (p.pts && p.pts.tot) || 0;
      if (n <= 0) return out(400, { error: "pts", msg: "Choisis un nombre de points." });
      if (n > 500 - used) return out(400, { error: "limite", msg: "Limite de 500 points toutes les 2 heures." });
      if (n > tot) return out(400, { error: "pts", msg: "Tu n'as pas assez de points." });
      p.pts.tot -= n; p.coins += n / 4; p.cv.push({ t: Date.now(), n }); balSnap(p);
      rankMem.set(name, p.pts.tot); if (REDIS) redis(["ZADD", "rank", String(p.pts.tot), name]).catch(() => {});
      savePlayer(name);
    }
    const left = 500 - p.cv.reduce((a, x) => a + x.n, 0);
    const next = p.cv.length ? Math.max(0, 2 * 3600e3 - (Date.now() - p.cv[0].t)) : 0;
    return out(200, { coins: p.coins, pts: (p.pts && p.pts.tot) || 0, left, next, allow: ALLOW(p.wkBet || 0), wkBet: p.wkBet || 0 });
  }
  if (route === "score") {
    // points d'une partie terminée, envoyés par le joueur lui-même (une seule fois par partie)
    const game = String(b.game || ""), gid = String(b.gid || "");
    if (!/^(fleches|rond|meles|poker|mot|culture|magnetico|sudoku)$/.test(game) || !/^[A-Za-z0-9_-]{3,40}$/.test(gid)) return out(400, { error: "partie" });
    p.gids = Array.isArray(p.gids) ? p.gids : [];
    if (p.gids.includes(game + gid)) return out(200, { ok: true, dup: true, pts: p.pts });
    statAdd(game + ":finie");
    let pts = Math.max(0, Math.min(800, Math.round(Number(b.pts) || 0)));
    if (game === "poker" || game === "mot") return out(200, { ok: true, add: 0, refus: "points non attribués par cette voie", pts: p.pts });   // aucun de ces jeux n'envoie de points ici
    // 07/12 (audit) : seules les anciennes pages de jeu (fermées le 29/11) envoyaient leurs points ici ; l'appli passe par act/pt/mlp/bombe.
    // Sans ce refus, deux appels suffisaient pour s'ajouter 1 600 points bruts (classement du jour, couronnes), même en Culture générale
    // qu'on ne peut plus jouer. Si une ancienne page rouvre, retirer son jeu de cette liste.
    if (/^(fleches|rond|meles|culture|magnetico|sudoku)$/.test(game)) return out(200, { ok: true, add: 0, refus: "ancienne page fermée", pts: p.pts });
    if (b.solo) {
      const k = game + ":" + gid, t = p.tk && p.tk[k];
      if (!t || Date.now() - t < SOLO_MIN_MS) return out(200, { ok: true, add: 0, refus: "partie non vérifiée", pts: p.pts });
      delete p.tk[k];
    } else if (!b.solo && DOCID[game]) {
      let ms = multiScore(game, gid, name);
      for (let i = 0; i < 8 && ms && !ms.done; i++) { await new Promise(r => setTimeout(r, 500)); ms = multiScore(game, gid, name); }   // la fin de partie peut arriver juste après
      if (!ms || !ms.done) return out(200, { ok: true, add: 0, refus: "partie introuvable", pts: p.pts });
      pts = Math.min(pts, Math.round(ms.pts));
    }
    if (p.gids.includes(game + gid)) return out(200, { ok: true, dup: true, pts: p.pts });   // deux envois simultanés : un seul compte
    // grille (ou série de questions) rejouée en solo : 10 points la 2e fois, 3 points les fois suivantes
    let rep = 0;
    if (b.solo && typeof b.ref === "string" && b.ref && b.ref.length <= 400) {
      p.reps = p.reps && typeof p.reps === "object" ? p.reps : {};
      const key = game + ":" + b.ref; let n = p.reps[key] || 0;
      if (!n) { const c = CAT.GAMES.includes(game) && CAT.cid(game, b.ref); const e = c && p.hist && p.hist[game] && p.hist[game][c]; if (e && e.d && Number(b.started) && e.d < Number(b.started)) n = 1; }
      rep = n; p.reps[key] = n + 1;
      const ks = Object.keys(p.reps); if (ks.length > 600) ks.slice(0, ks.length - 600).forEach(k => delete p.reps[k]);
    }
    if (rep === 1) pts = 10; else if (rep >= 2) pts = 3;
    else if (b.solo) pts = Math.round(pts * (SOLO_MULT[b.level] || 1));
    // barème dégressif : dans une même journée et pour un même jeu, les parties rapportent de moins en moins
    // (1re à 3e : 100 %, 4e à 6e : 75 %, 7e à 10e : 50 %, ensuite 25 %) ; le compteur repart à zéro chaque jour
    const day = DAYKEY(); if (!p.dg || p.dg.d !== day) p.dg = { d: day, n: {} };
    const nth = (p.dg.n[game] || 0) + 1; p.dg.n[game] = nth;
    const f = DEGRESSIF(nth); if (rep === 0) pts = Math.round(pts * f);
    p.gids = p.gids.slice(-300).concat(game + gid);
    const brut = pts; if (pts) pts = await addPoints(name, p, game, pts);
    savePlayer(name); return out(200, { ok: true, add: Math.round(pts * 10) / 10, brut, rep, nth, f: rep ? 1 : f, pts: p.pts });
  }
  if (route === "pin") { if (p.guest) return out(403, { error: "invite", msg: "Crée ton compte pour choisir un code secret." }); if (!pinOk) return bad("pin", PIN_DETAIL); p.salt = crypto.randomBytes(12).toString("hex"); p.h = await hashPin(b.pin, p.salt); savePlayer(name); return out(200, { ok: true }); }
  if (route === "hist") {
    const game = String(b.game || ""); if (!CAT.GAMES.includes(game)) return bad("game", "Jeu inconnu.");
    const refs = Array.isArray(b.items) ? b.items.slice(0, 50) : [{ ref: b.ref, ev: b.ev }];
    let n = 0; for (const it of refs) if (it && markHist(p, game, String(it.ref || ""), it.ev === "d" ? "d" : "s")) n++;
    if (n) savePlayer(name); return out(200, { ok: true, n });
  }
  // partie solo en cours, gardée sur le compte : on la poursuit depuis un autre appareil
  if (route === "solo") {
    const game = String(b.game || "");
    if (game === "magnetico") { const d = b.doc; if (b.op === "put" && d && typeof d === "object" && d.solo) soloTicket(p, game, d.gid); savePlayer(name); return out(200, { ok: true, doc: null, played: [] }); }
    if (!CAT.GAMES.includes(game)) return bad("game", "Jeu inconnu.");
    p.solo = p.solo || {};
    if (b.op === "put") { const d = b.doc; if (d && typeof d === "object" && d.solo && !d.done) { p.solo[game] = { t: Date.now(), doc: d }; soloTicket(p, game, d.gid); } else delete p.solo[game]; savePlayer(name); return out(200, { ok: true }); }
    const h = (p.hist && p.hist[game]) || {};
    return out(200, { ok: true, doc: p.solo[game] ? p.solo[game].doc : null, t: p.solo[game] ? p.solo[game].t : 0, played: Object.keys(h) });
  }
  if (route === "logout") { p.toks = (p.toks || []).filter(t => t !== sha(String(b.token))); savePlayer(name); return out(200, { ok: true }); }
  return out(404, { error: "route" });
}

// ---------- serveur web ----------
const pages = {};                      // fichier -> { raw, gz, br, etag, mtime }
function pack(raw) {
  // 19/12 : brotli niveau 5 au lieu de 11 (fichier de sons : 3 ms au lieu de 245 ms, 1,7 % plus gros) ; le niveau 11 figeait le serveur
  // à chaque premier chargement d'un fichier après une mise en ligne, donc toutes les parties en cours
  return { raw, gz: zlib.gzipSync(raw, { level: 6 }), br: zlib.brotliCompressSync(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: raw.length } }), etag: '"' + crypto.createHash("sha1").update(raw).digest("base64url").slice(0, 16) + '"' };
}
// ---------- référencement : adresse canonique, aperçu de partage, robots.txt, sitemap.xml ----------
const SITE = (process.env.SITE_URL || "https://mots-fleches-duo.onrender.com").replace(/\/$/, "");
// arrivée depuis l'ancienne adresse : on range la session et les réglages emportés (sans écraser ce qui existe déjà ici),
// seulement si l'on vient bien de l'ancienne adresse (le referrer), puis on efface le fragment de l'adresse
const TRANSFER_JS = '<script>(function(){var h=location.hash,m="#motipop-transfert=";if(h.indexOf(m)!==0)return;try{if(/^https:\\/\\/[a-z0-9-]+\\.onrender\\.com\\//.test(document.referrer)){var d=JSON.parse(decodeURIComponent(h.slice(m.length)));for(var k in d)if(/^fl-/.test(k)&&typeof d[k]==="string"&&localStorage.getItem(k)===null)localStorage.setItem(k,d[k])}}catch(e){}history.replaceState(null,"",location.pathname+location.search)})()</script>';
const OLDHOST_REDIRECT = !/\.onrender\.com/i.test(SITE);   // actif seulement quand SITE_URL est un vrai domaine
const SEOP = require("./seo_pages");
const CANON = { "legal.html": "/mentions-legales", "accueil.html": "/" };   // 12/12 : les pages de l'ancien site sont supprimées
function seoTags(file, txt) {
  const c = CANON[path.basename(file)]; if (c === undefined) return "";
  const t = (txt.match(/<title>([^<]*)<\/title>/) || [])[1] || "Motipop";
  const d = (txt.match(/<meta name="description" content="([^"]*)"/) || [])[1] || "";
  const u = SITE + c;
  return '\n<link rel="canonical" href="' + u + '"><meta property="og:type" content="website"><meta property="og:site_name" content="Motipop"><meta property="og:image" content="' + SITE + '/motipop-512.png"><meta property="og:locale" content="fr_FR"><meta property="og:url" content="' + u + '"><meta property="og:title" content="' + t + '"><meta property="og:description" content="' + d + '"><meta name="twitter:card" content="summary">' + (c === "/" ? '<script type="application/ld+json">' + JSON.stringify([
    { "@context": "https://schema.org", "@type": "WebSite", name: "Motipop", alternateName: ["Motipop jeux de mots", "motipop.fr"], url: SITE + "/", inLanguage: "fr-FR" },
    { "@context": "https://schema.org", "@type": "Organization", name: "Motipop", url: SITE + "/", logo: SITE + "/motipop-512.png" }]).replace(/</g, "\\u003c") + '</script>' : "");
}
// informations légales : réglées chez Render (CONTACT_EMAIL, et EDITEUR_NOM / EDITEUR_ADRESSE pour un éditeur professionnel)
const escH = v => String(v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const CEMAIL = envClean(process.env.CONTACT_EMAIL);
const CONTACT_HTML = /^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/i.test(CEMAIL) ? '<a href="mailto:' + escH(CEMAIL) + '">' + escH(CEMAIL) + "</a>" : '<span class="note">adresse de contact bientôt disponible</span>';
const EDITEUR_HTML = envClean(process.env.EDITEUR_NOM)
  ? "<b>" + escH(envClean(process.env.EDITEUR_NOM)) + "</b>" + (envClean(process.env.EDITEUR_ADRESSE) ? " — " + escH(envClean(process.env.EDITEUR_ADRESSE)) : "")
  : "Motipop est édité à titre non professionnel par un particulier. Conformément à l'article 1-1 de la loi n° 2004-575 du 21 juin 2004 pour la confiance dans l'économie numérique, ses coordonnées ont été communiquées à l'hébergeur.";
const LANDING = ["mots-fleches-gratuits", "mots-fleches-faciles", "mots-meles-gratuits", "jeu-mot-du-jour", "jeux-pour-seniors", "jeux-de-mots-gratuits", "jeu-cascade", "jeu-magnetico"];   // 06/12 : pages d'arrivée Google (public/l/, faites par outils/site/pages_google.py)
const GSC_META = '<meta name="google-site-verification" content="smwbjv3HUQ2589GDbAMchJd5eITDRQtdXE458f5e4PU">';   // 06/12 : Search Console (préfixe https://motipop.fr/) — à garder
const SITEMAP_PATHS = ["/appli", "/rebus-pop"].concat(LANDING.map(x => "/" + x), ["/mentions-legales"]);
// pages de l'ancien site → appli. Renvoie l'adresse où aller, ou null si la page reste servie. (enAppli ne sert plus : gardé pour l'appel)
function versAppli(url, enAppli) {
  const p = url.pathname.replace(/\/+$/, "") || "/", m = p.match(/^\/([A-Za-z0-9]{5})(\/.*)?$/), salon = m && !/^(appli|poker|meles|legal|admin|serie)$/i.test(m[1]) ? m[1] : "";
  const reste = salon ? (m[2] || "/") : p, q = salon ? "?salon=" + salon : "";
  if (reste === "/") return "/appli" + q;
  if (/^\/(?:motlibre|mot-libre)$/.test(reste)) return "/appli" + q + "#motlibre";
  if (/^\/(?:regles)$/.test(reste)) return "/appli#regles";
  if (/^\/(?:motdujour|mot-du-jour|defi)$/.test(reste)) return "/appli" + q + "#motdujour";   // 29/11 : tous les jeux sont recréés dans l'appli
  if (!salon && !url.search && reste === "/fleches") return "/mots-fleches-gratuits";   // 06/12 : l'ancienne page Google mène à la nouvelle page d'arrivée
  if (!salon && !url.search && reste === "/meles") return "/mots-meles-gratuits";
  if (/^\/(?:magnetico|fleches|meles)$/.test(reste)) return "/appli" + q + (salon ? "" : "#jeu/" + { "/magnetico": "mg", "/fleches": "fl", "/meles": "mm" }[reste]);
  if (/^\/solution(?:\/[\d-]+)?$/.test(reste)) return salon ? "/appli" + q : null;   // 06/12 : pages « Solution du mot du jour » rouvertes pour Google
  if (/^\/(?:culture|poker|wordflush|sudoku|rond|mot|maquette|direct|direct\/serie|duel\/[a-z2-9]{7})$/.test(reste)) return "/appli" + q;
  return null;
}

// 23/11/2026 : « Solution du mot du jour » — une page par jour PASSÉ (jamais le mot du jour ni un mot à venir), du 20/11/2026 à hier
function solDays() { const out = [], today = parisDay(); for (let t = Date.UTC(2026, 10, 20); ; t += 864e5) { const d = new Date(t).toISOString().slice(0, 10); if (d.replace(/-/g, "") >= today) break; out.push(d); } return out.reverse(); }
const solEsc = v => String(v).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const solDate = d => new Date(d + "T12:00:00Z").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
async function solHtml(d) {
  const day = d.replace(/-/g, ""), w = MJ.wordOf(day), def = MJ.defOf(w), n = Math.round((Date.parse(d + "T00:00:00Z") - Date.UTC(2026, 10, 20)) / 864e5) + 1;
  let st = { found: 0, played: 0 }; try { st = await MJ.dayList(day); } catch {}
  const en = enNum(day) >= 1 ? enOf(day) : null, all = solDays(), others = all.filter(x => x !== d).slice(0, 14), date = solDate(d);
  const title = "Solution du mot du jour du " + date.replace(/^\w+ /, "") + " — Motipop", desc = "Le mot du jour n° " + n + " de Motipop (" + date + ") était " + w + " : " + (def || "6 ou 7 lettres") + ". Retrouve aussi la réponse de l'énigme du jour.";
  let t = fs.readFileSync(path.join(__dirname, "public", "legal.html"), "utf8");
  t = t.replace(/<title>[^<]*<\/title>/, "<title>" + solEsc(title) + "</title>").replace(/<meta name="description" content="[^"]*">/, '<meta name="description" content="' + solEsc(desc) + '">');
  const can = SITE + "/solution/" + d;
  t = t.replace("</head>", '<link rel="canonical" href="' + can + '"><meta property="og:title" content="' + solEsc(title) + '"><meta property="og:description" content="' + solEsc(desc) + '"><meta property="og:url" content="' + can + '"><meta property="og:image" content="' + SITE + '/motipop-512.png"><meta property="og:type" content="article">' +
    '<style>.sw{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0 14px}.sw span{width:52px;height:56px;display:grid;place-items:center;border-radius:12px;font:900 30px Nunito,Inter,sans-serif;color:#fff;background:linear-gradient(160deg,#22c55e,#15803d);box-shadow:0 6px 16px rgba(0,0,0,.25)}.cta{display:inline-block;margin:6px 0 4px;padding:12px 22px;border-radius:999px;font:800 1.05rem Nunito,Inter,sans-serif;color:#fff!important;text-decoration:none;background:linear-gradient(135deg,#14b8a6,#7c5cff)}.arch{display:flex;flex-wrap:wrap;gap:8px}.arch a{color:var(--ink);text-decoration:none;font-weight:700;font-size:.9rem;padding:7px 12px;border-radius:999px;background:var(--glass);border:1px solid var(--stroke)}@media(max-width:420px){.sw span{width:42px;height:46px;font-size:24px}}</style>' +
    '<script type="application/ld+json">' + JSON.stringify({ "@context": "https://schema.org", "@type": "Article", headline: title.replace(" — Motipop", ""), datePublished: d, inLanguage: "fr-FR", author: { "@type": "Organization", name: "Motipop" }, publisher: { "@type": "Organization", name: "Motipop", url: SITE + "/" }, mainEntityOfPage: can }).replace(/</g, "\\u003c") + "</script></head>");
  const body = '<h1>Solution du <em>mot du jour</em></h1><p class="lead">Mot du jour n° ' + n + " · " + solEsc(date) + '</p>' +
    '<section class="card"><h2>La réponse était</h2><div class="sw" aria-label="' + solEsc(w) + '">' + [...w].map(c => "<span>" + solEsc(c) + "</span>").join("") + "</div>" +
    (def ? "<p><b>Définition :</b> " + solEsc(def) + "</p>" : "") +
    (st.played ? "<p>" + st.found + " joueur" + (st.found > 1 ? "s" : "") + " sur " + st.played + " l'" + (st.found > 1 ? "ont" : "a") + " trouvé ce jour-là.</p>" : "") +
    '<a class="cta" href="/motdujour">Jouer au mot du jour d\'aujourd\'hui</a><p class="note">Un nouveau mot chaque jour à minuit, le même pour tout le monde : 6 essais, la première lettre est donnée.</p></section>' +
    (en ? '<section class="card"><h2>L\'énigme du jour n° ' + en.n + "</h2><p>" + solEsc(en.q) + "</p><p><b>Réponse :</b> " + solEsc(en.s) + '</p><p class="note">Une nouvelle énigme chaque matin sur <a href="/">l\'accueil de Motipop</a>.</p></section>' : "") +
    (others.length ? '<section class="card"><h2>Les solutions précédentes</h2><div class="arch">' + others.map(x => '<a href="/solution/' + x + '">' + solEsc(solDate(x).replace(/ \d{4}$/, "")) + "</a>").join("") + "</div></section>" : "") +
    '<section class="card"><h2>Comment jouer au mot du jour ?</h2><p>Tape un mot de la bonne longueur et valide. Une case verte : la lettre est à la bonne place. Une case cerclée de jaune : la lettre est dans le mot, mais ailleurs. Une case grise : elle n\'y est pas. Tu as 6 essais. Le jeu est gratuit, sans téléchargement, et tu peux comparer ton résultat avec tes amis.</p><p><a href="/regles#motdujour">Toutes les règles</a> · <a href="/jeux-de-mots-gratuits">Les 9 jeux de Motipop</a></p></section>';
  const a = t.indexOf('<div class="wrap">') + '<div class="wrap">'.length, b = t.indexOf("<footer>");
  t = t.slice(0, a) + body + t.slice(b);
  t = t.replace(/<script>\(function\(\)\{var m=\{"\/mentions-legales"[\s\S]*?<\/script>/, "");
  return t.replace("<head>", "<head>\n<script>window.SUPPORT=" + SUPPORT + ";</script>" + TRANSFER_JS + SW_REG + SUIVI_JS);
}
function page(file, inject) {
  const st = fs.statSync(file);
  const c = pages[file];
  if (c && c.mtime === st.mtimeMs) return c;
  if (/\.(woff2|webp|png|jpg)$/.test(file)) { const raw = fs.readFileSync(file); return (pages[file] = { raw, gz: raw, br: raw, bin: true, etag: '"' + crypto.createHash("sha1").update(raw).digest("base64url").slice(0, 16) + '"', mtime: st.mtimeMs }); }   // police : binaire, déjà compressée
  let txt = fs.readFileSync(file, "utf8");
  if (inject) { txt = SEOP.apply(path.basename(file), txt, SITE); if (path.basename(file) === "accueil.html" && !/<h1/.test(txt)) txt = txt.replace(/<body([^>]*)>/, '<body$1><h1 style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap">Motipop, jeux de mots gratuits en ligne : mot du jour, mots fléchés, mots mêlés</h1>'); }
  if (txt.includes("{{CONTACT}}") || txt.includes("{{EDITEUR}}")) txt = txt.split("{{CONTACT}}").join(CONTACT_HTML).split("{{EDITEUR}}").join(EDITEUR_HTML);
  if (inject) txt = txt.replace("<head>", "<head>\n" + GSC_META + "<script>window.SUPPORT=" + SUPPORT + ";</script>" + (txt.includes('rel="manifest"') ? "" : '<link rel="manifest" href="/manifest.webmanifest">') + TRANSFER_JS + SW_REG + SUIVI_JS + (txt.includes('rel="canonical"') ? "" : seoTags(file, txt)));
  return (pages[file] = { ...pack(Buffer.from(txt)), mtime: st.mtimeMs });
}
function sendBody(req, res, p, type, cache) {
  const ae = req.headers["accept-encoding"] || "";
  const h = { "content-type": type, "cache-control": cache, vary: "Accept-Encoding", etag: p.etag };
  if (req.headers["if-none-match"] === p.etag) { res.writeHead(304, h); return res.end(); }
  if (p.bin) { res.writeHead(200, { ...h, "content-length": p.raw.length }); return res.end(req.method === "HEAD" ? undefined : p.raw); }
  if (/\bbr\b/.test(ae)) { res.writeHead(200, { ...h, "content-encoding": "br" }); return res.end(p.br); }
  if (/\bgzip\b/.test(ae)) { res.writeHead(200, { ...h, "content-encoding": "gzip" }); return res.end(p.gz); }
  res.writeHead(200, h); res.end(p.raw);
}
// ---------- 20/11 : compteurs anonymes et journal d'erreurs (sans cookie, sans adresse IP enregistrée) ----------
// Par jour (heure de Paris) : visites de l'accueil, parties ouvertes et finies par jeu, erreurs des pages. Gardé en mémoire,
// recopié dans Redis toutes les 10 min (clé stat:AAAAMMJJ, 60 jours) : ~150 commandes par jour. Lecture : /admin/stats?key=…
const STAT = { day: null, c: {}, errs: [], dirty: false };
function statDay() { const d = parisDay(); if (STAT.day !== d) { if (STAT.day && STAT.dirty) statFlush(); STAT.day = d; STAT.c = {}; STAT.errs = []; STAT.dirty = false; } return d; }
// 25/11 : les visites et parties faites depuis un appareil du propriétaire (cookie mp_moi, posé en ouvrant les stats) sont
// rangées à part (« moi:… ») et n'entrent dans aucun chiffre des joueurs
const { AsyncLocalStorage } = require("async_hooks"); const REQ = new AsyncLocalStorage();
function statAdd(k, n = 1) { statDay(); const st = REQ.getStore(); if (st && st.moi && !/^(v:moi|moi:)/.test(k)) k = "moi:" + k; STAT.c[k] = (STAT.c[k] || 0) + n; STAT.dirty = true; }
// provenance d'une visite : lien de suivi ou lien court, navigateur intégré d'une appli (Facebook, Instagram, TikTok), puis page d'origine
const BOT_RE = /bot\b|bot\/|spider|crawl|slurp|preview|facebookexternalhit|facebot|meta-externalagent|whatsapp|telegram|discord|slack|linkedin|embedly|skype|headless|lighthouse|pagespeed|python|curl|wget|axios|node-fetch|go-http|java\/|okhttp|uptime|monitor|scrapy|httpclient|libwww|render\//i;
const CANAL = { t: "tiktok", f: "facebook", i: "instagram", w: "whatsapp", y: "youtube", q: "affiche" };
function visitSource(req, url) {
  const ua = req.headers["user-agent"] || "", ref = url.searchParams.get("ref") || "";
  if (/^[tfiwyq]-[a-z]{2}/.test(ref)) return CANAL[ref[0]];
  if (/^(tiktok|facebook|instagram|youtube|whatsapp|affiche)$/.test(ref)) return ref;
  if (ref) return "lien";
  if (/FBAN|FBAV|FB_IAB|FBIOS|FB4A|\[FB/.test(ua)) return "facebook";
  if (/Instagram/.test(ua)) return "instagram";
  if (/musical_ly|Bytedance|TikTok|trill_/i.test(ua)) return "tiktok";
  let h = ""; try { h = new URL(req.headers.referer || "").hostname.toLowerCase(); } catch {}
  if (!h) return "direct";
  if (/(^|\.)motipop\.fr$|^localhost$|onrender\.com$/.test(h)) return "interne";
  if (/facebook|(^|\.)fb\.(com|me)$|messenger/.test(h)) return "facebook";
  if (/tiktok/.test(h)) return "tiktok";
  if (/instagram/.test(h)) return "instagram";
  if (/youtube|youtu\.be/.test(h)) return "youtube";
  if (/whatsapp|(^|\.)wa\.me$/.test(h)) return "whatsapp";
  if (/google|bing|duckduckgo|qwant|ecosia|yahoo|brave|startpage|lilo/.test(h)) return "recherche";
  return "autre";
}
const cookieOf = (req, n) => { const m = (req.headers.cookie || "").match(new RegExp("(?:^|;\\s*)" + n + "=([^;]*)")); return m ? decodeURIComponent(m[1]) : ""; };
function statFlush() { if (!REDIS || !STAT.day || !STAT.dirty) return; STAT.dirty = false; redis(["SET", "stat:" + STAT.day, JSON.stringify({ c: STAT.c, errs: STAT.errs }), "EX", String(60 * 86400)]).catch(e => { STAT.dirty = true; console.error("Compteurs non sauvegardés :", e.message); }); }
setInterval(statFlush, 10 * 60e3).unref();
// 05/12 (contrôle de nuit 🟠3) : arrêt propre quand Render le demande — on écrit tout, on ferme les WebSockets avec le code 1012
// (« redémarrage » : l'appli se reconnecte aussitôt à la nouvelle instance) et on quitte en 3 s au plus.
process.on("SIGTERM", () => {
  try { statFlush(); } catch {}
  try { clearTimeout(saveTimer); ecritSalons(); } catch {}
  try { for (const c of wss.clients) try { c.close(1012, "redemarrage"); } catch {} } catch {}
  try { server.close(() => process.exit(0)); } catch {}
  setTimeout(() => process.exit(0), 3000).unref();
});
if (REDIS) { const d = parisDay(); redis(["GET", "stat:" + d]).then(v => { try { const o = JSON.parse(v || "null"); if (!o) return; statDay(); for (const k in o.c || {}) STAT.c[k] = (STAT.c[k] || 0) + o.c[k]; STAT.errs = (o.errs || []).concat(STAT.errs).slice(-60); } catch {} }).catch(() => {}); }
const errRate = new Map();   // limite : 20 erreurs par adresse et par heure (l'adresse reste en mémoire, seulement pour cette limite)
const JRN_HASH = "d7feea7014d936e81949add5f9e27efc5003d17d86d9240ff9788d7a227613bf", JRN = [], jrnRate = new Map();
function jrnAdd(b, ip) {
  const now = Date.now(), r = jrnRate.get(ip) || { n: 0, t: now }; if (now - r.t > 60e3) { r.n = 0; r.t = now; } const ev = Array.isArray(b.ev) ? b.ev.slice(0, 120) : []; r.n += ev.length; jrnRate.set(ip, r); if (r.n > 600) return;
  if (jrnRate.size > 5000) jrnRate.clear();
  const cut = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u001f]/g, " ").slice(0, n);
  const rows = ev.map(e => ({ t: Number(e.t) || now, u: cut(b.u, 12), s: cut(b.s, 10), p: cut(b.p, 40), k: cut(e.k, 10), d: cut(e.d, 240) }));
  if (!rows.length) return;
  JRN.push(...rows); if (JRN.length > 3000) JRN.splice(0, JRN.length - 3000);
  if (REDIS) { const k = "journal:" + parisDay(); redis(["LPUSH", k, ...rows.map(x => JSON.stringify(x))]).then(() => redis(["LTRIM", k, "0", "4999"])).then(() => redis(["EXPIRE", k, String(3 * 86400)])).catch(() => {}); }
}
function statErr(b, ip) {
  const now = Date.now(), r = errRate.get(ip) || { n: 0, t: now }; if (now - r.t > 3600e3) { r.n = 0; r.t = now; } r.n++; errRate.set(ip, r); if (r.n > 20) return;
  if (errRate.size > 5000) errRate.clear();
  const cut = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u001f]/g, " ").slice(0, n);
  const e = { t: new Date().toISOString().slice(11, 19), m: cut(b.m, 300), p: cut(b.p, 80), w: cut(b.w, 120), ua: /iPhone|iPad/.test(b.ua || "") ? "iOS" : /Android/.test(b.ua || "") ? "Android" : /Mobile/.test(b.ua || "") ? "mobile" : "ordinateur" };
  statDay(); STAT.errs.push(e); if (STAT.errs.length > 60) STAT.errs.shift(); statAdd("erreurs"); console.error("Erreur joueur :", e.p, e.m, e.w, e.ua);
}
function sendPage(req, res, file) {
  let p; try { p = page(file, true); } catch { res.writeHead(500); return res.end("Page manquante"); }
  try { if (req.method === "GET") { const ua = req.headers["user-agent"] || "";
    if (BOT_RE.test(ua) || !ua) statAdd("v:robot" + (/facebookexternalhit|facebot|meta-externalagent/i.test(ua) ? ":facebook" : ""));
    else if (cookieOf(req, "mp_moi") === "1") statAdd("v:moi");
    else { const url = new URL(req.url, "http://x"); let src = visitSource(req, url); statAdd("pv:" + src);
      const day = parisDay(), ck = []; if (cookieOf(req, "mp_j") !== day) { if (src === "interne") src = "direct";
        statAdd("u:" + src); statAdd("u:tous"); statAdd("ud:" + (/Mobi|Android|iPhone|iPad/.test(ua) ? "tel" : "pc"));
        if (!cookieOf(req, "mp_n")) { statAdd("n:" + src); statAdd("n:tous"); }
        const sec = req.headers["x-forwarded-proto"] === "https" ? "; Secure" : "";
        ck.push("mp_j=" + day + "; Max-Age=172800; Path=/; SameSite=Lax" + sec, "mp_n=1; Max-Age=31536000; Path=/; SameSite=Lax" + sec, "mp_src=" + src + "; Path=/; SameSite=Lax" + sec);
        res.setHeader("Set-Cookie", [].concat(res.getHeader("Set-Cookie") || [], ck)); } } }
    if (req.method === "GET" && !BOT_RE.test(req.headers["user-agent"] || "") && cookieOf(req, "mp_moi") !== "1") { const f = path.basename(file), g = { "fl.html": "fleches", "sd.html": "sudoku", "ml.html": "motlibre", "rd.html": "rond", "mm.html": "meles", "mg.html": "magnetico", "md.html": "motdujour", "cg.html": "culture", "poker.html": "poker" }[f]; const q = String(req.url || ""); const rf = (q.match(/[?&]ref=([a-z0-9-]{2,20})(?:&|$)/) || [])[1]; if (rf) statAdd("ref:" + rf); if (f === "accueil.html") statAdd("accueil"); else if (g) statAdd(g + ":" + (/[?&]go=multi/.test(q) ? "ouverte-multi" : /[?&]go=/.test(q) ? "ouverte-solo" : "ouverte")); } } catch {}
  sendBody(req, res, p, "text/html; charset=utf-8", "no-cache");
}
// données lourdes (grilles…) : nom de fichier versionné → mises en cache un an par le navigateur
const STATIC = { js: "text/javascript; charset=utf-8", json: "application/json", svg: "image/svg+xml", css: "text/css; charset=utf-8", woff2: "font/woff2", webp: "image/webp", png: "image/png", jpg: "image/jpeg" };
const skinCache = new Map();
const VU_IP = new Map();   // limite : 6 vrais visiteurs par adresse et par jour (mémoire seulement)
const SUIVI_VUS = new Map();   // visiteur déjà compté pour cette étape aujourd'hui (mémoire seulement, vidée chaque jour)
function suivi(r, e, v) {
  if (!/^[a-z0-9-]{2,20}$/.test(r) || !/^(arrive|joue|fini|revient|pop|popjoue|sans|sansjoue)$/.test(e) || !/^[a-z0-9]{8,24}$/.test(v)) return;
  const d = parisDay(); if (SUIVI_VUS.day !== d) { SUIVI_VUS.clear(); SUIVI_VUS.day = d; }
  const k = v + "|" + r + "|" + e; if (SUIVI_VUS.has(k) || SUIVI_VUS.size > 50000) return; SUIVI_VUS.set(k, 1);
  statAdd("suivi:" + r + ":" + e);
}
// le visiteur garde 14 jours le lien par lequel il est arrivé ; on note s'il joue, finit une partie, revient un autre jour
const SUIVI_JS = '<script>(function(){try{if(/(?:^|; )mp_moi=1/.test(document.cookie))return;var K="fl-src",q=location.search.match(/[?&]ref=([a-z0-9-]{2,20})/),now=new Date(),day=now.getFullYear()*1e4+(now.getMonth()+1)*100+now.getDate(),o=null;try{o=JSON.parse(localStorage.getItem(K)||"null")}catch(e){}'+
 'try{var lv=localStorage.getItem("fl-vu"),vs=(document.cookie.match(/(?:^|; )mp_src=([a-z]+)/)||[])[1]||"direct";if(lv!==String(day)&&!/bot|spider|crawl|headless/i.test(navigator.userAgent)){localStorage.setItem("fl-vu",String(day));navigator.sendBeacon("/api/vu",JSON.stringify({s:vs==="interne"?"direct":vs,n:lv?0:1}))}}catch(e){}'+
 'var send=function(e){if(!o)return;o.s=o.s||{};var k=e+day;if(o.s[k])return;o.s[k]=1;try{localStorage.setItem(K,JSON.stringify(o))}catch(x){}try{navigator.sendBeacon("/api/suivi",JSON.stringify({r:o.r,e:e,v:o.v}))}catch(x){}};'+
 'if(q&&!/bot|spider|crawl/i.test(navigator.userAgent)){if(!o||o.r!==q[1]){o={r:q[1],d:day,v:Math.random().toString(36).slice(2,12)+Date.now().toString(36).slice(-4)}}send("arrive")}'+
 'else if(!o){var sm=document.cookie.match(/(?:^|; )mp_src=([a-z]+)/);if(sm&&sm[1]!=="interne"&&!/bot|spider|crawl/i.test(navigator.userAgent)){o={r:"x-"+sm[1],d:day,v:Math.random().toString(36).slice(2,12)+Date.now().toString(36).slice(-4)};send("arrive")}}document.cookie="mp_src=; Max-Age=0; Path=/";'+
 'if(o&&Date.now()-(o.t||(o.t=Date.now()))>14*864e5){localStorage.removeItem(K);o=null}'+
 'if(o&&o.d!==day)send("revient");if(!o)return;window.__suivi=send;'+
 'if(location.pathname!=="/"){var j=function(){send("joue");removeEventListener("pointerdown",j,true);removeEventListener("keydown",j,true)};addEventListener("pointerdown",j,true);addEventListener("keydown",j,true)}'+
 'var F=window.fetch;window.fetch=function(u,i){var p=F.apply(this,arguments);try{var s=String(u);if(/\\/api\\/p\\/score/.test(s))p.then(function(r){if(r.ok)send("fini")});else if(/\\/api\\/p\\/mj/.test(s))p.then(function(r){return r.clone().json()}).then(function(v){if(v&&v.done)send("fini")}).catch(function(){});else if(/\\/api\\/p\\/en/.test(s)&&i&&/answer/.test(String(i.body||"")))p.then(function(r){if(r.ok)send("fini")})}catch(e){}return p}}catch(e){}})();</script>';
const SW_REG = '<script>if("serviceWorker"in navigator&&(location.protocol==="https:"||location.hostname==="localhost"))addEventListener("load",function(){navigator.serviceWorker.register("/sw.js").catch(function(){})})</script>';
const SW_JS = `// Motipop · service worker : n'enregistre que la page « hors connexion » (le jeu se charge toujours en ligne)
const V = "motipop-hl-3", OFF = "/hors-ligne";
self.addEventListener("install", e => { e.waitUntil(caches.open(V).then(c => c.add(new Request(OFF, { cache: "reload" }))).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => { if (e.request.mode !== "navigate") return; e.respondWith(fetch(e.request).catch(() => caches.match(OFF))); });
// 12/12 : notification « nouveau Mot du jour » ; un toucher ouvre (ou ramène) l'appli sur le Mot du jour
self.addEventListener("push", e => { let m = {}; try { m = e.data ? e.data.json() : {}; } catch (x) {}
  e.waitUntil(self.registration.showNotification(m.titre || "Motipop", { body: m.texte || "", icon: "/motipop-app-192.png", badge: "/motipop-192.png", tag: m.tag || "motipop", data: { url: m.url || "/appli" } })); });
self.addEventListener("notificationclick", e => { e.notification.close(); const url = (e.notification.data && e.notification.data.url) || "/appli";
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(l => { for (const c of l) if (c.url.indexOf("/appli") >= 0 && "focus" in c) { c.navigate(url).catch(() => {}); return c.focus(); } return self.clients.openWindow(url); })); });
`;
// page introuvable : Pop perdu avec sa carte
const NOTFOUND_HTML = `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#24113d"><meta name="robots" content="noindex"><title>Page introuvable — Motipop</title><link rel="icon" href="/favicon.svg">
<style>html,body{margin:0;min-height:100%}body{min-height:100vh;display:grid;place-items:center;color:#eef2f7;font-family:system-ui,sans-serif;text-align:center;background:radial-gradient(circle at 85% 0%,rgba(255,210,63,.22),transparent 42%),linear-gradient(170deg,#3b1d5c,#24113d 70%)}
.b{display:flex;flex-direction:column;align-items:center;gap:12px;padding:24px 24px 28px;margin:16px;max-width:360px;border-radius:24px;background:#45265f;box-shadow:0 10px 40px rgba(16,4,30,.45)}
img{width:180px;height:auto;filter:drop-shadow(0 10px 20px rgba(0,0,0,.35));animation:f 3.2s ease-in-out infinite}@keyframes f{50%{transform:translateY(-6px) rotate(-2deg)}}
h1{margin:0;font:900 1.35rem Nunito,system-ui,sans-serif}p{margin:0;color:#e2d3f2;line-height:1.45}
a{margin-top:6px;text-decoration:none;border-radius:999px;padding:13px 24px;font-weight:800;color:#2a0f1a;background:#ffd23f;box-shadow:0 4px 0 #c79a00}
@media (prefers-reduced-motion:reduce){img{animation:none}}</style></head><body><main class="b"><img src="/d/pop-perdu-b4dd8a59b8.webp" width="180" height="180" alt="Pop regarde sa carte, un peu perdu"><h1>Page introuvable</h1><p>Pop a beau chercher sur sa carte : ce lien ne mène nulle part, ou ce salon n'existe plus.</p><a href="/">Retour à l'accueil</a></main></body></html>`;
const OFFLINE_HTML = `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#24113d"><title>Motipop — pas de connexion</title>
<style>html,body{margin:0;height:100%}body{display:grid;place-items:center;color:#eef2f7;font-family:system-ui,sans-serif;text-align:center;background:radial-gradient(circle at 85% 0%,rgba(255,210,63,.22),transparent 42%),linear-gradient(170deg,#3b1d5c,#24113d 70%)}
.b{display:flex;flex-direction:column;align-items:center;gap:14px;padding:28px 24px;margin:16px;max-width:340px;border-radius:24px;background:#45265f;box-shadow:0 10px 40px rgba(16,4,30,.45)}
svg{width:120px;height:120px;animation:f 3s ease-in-out infinite}@keyframes f{50%{transform:translateY(-8px) rotate(3deg)}}
h1{margin:0;font:900 1.3rem Nunito,system-ui,sans-serif}p{margin:0;color:#e2d3f2;line-height:1.45}
button{margin-top:6px;border:0;border-radius:999px;padding:13px 24px;font:800 1rem system-ui,sans-serif;color:#2a0f1a;background:#ffd23f;box-shadow:0 4px 0 #c79a00}
@media (prefers-reduced-motion:reduce){svg{animation:none}}</style></head><body><div class="b">${fs.readFileSync(path.join(__dirname, "public", "d", "favicon.svg"), "utf8")}<h1>Pas de connexion</h1><p>Motipop a besoin d'internet pour jouer avec tout le monde. Dès que ton téléphone retrouve le réseau, on repart.</p><button onclick="location.reload()">Réessayer</button></div>
<script>addEventListener("online",()=>location.reload())</script></body></html>`;
const FAVICON = fs.readFileSync(path.join(__dirname, "public", "d", "favicon.svg"));
function sendSkin(req, res, name, ext) {
  let buf = skinCache.get(name);
  if (!buf) { try { buf = fs.readFileSync(path.join(__dirname, "public", "d", "skins", name)); } catch { res.writeHead(404, { "cache-control": "public, max-age=300" }); return res.end(); } skinCache.set(name, buf); }
  res.writeHead(200, { "content-type": ext === "jpg" ? "image/jpeg" : "image/" + ext, "content-length": buf.length, "cache-control": "public, max-age=86400" });
  res.end(req.method === "HEAD" ? undefined : buf);
}
const DERNIER = new Map();   // préfixe.ext → fichier haché actuel
function dernierFichier(pre, ext) {
  const k = pre + "." + ext; if (DERNIER.has(k)) return DERNIER.get(k);
  let f = null; try { const re = new RegExp("^" + pre.replace(/[^a-z0-9-]/g, "") + "-[0-9a-f]{10}\\." + ext + "$"); f = fs.readdirSync(path.join(__dirname, "public", "d")).find(n => re.test(n)) || null; } catch (e) {}
  DERNIER.set(k, f); return f;
}
function sendStatic(req, res, name) {
  // musique d'ambiance (mp3) : servie par morceaux (en-tête Range), indispensable pour Safari sur iPhone
  { const mm = name.match(/^((?:musique-[a-z]{3,20}|bille-sons)-[0-9a-f]{10})\.mp3$/); if (mm) return sendAudio(req, res, name); }
  const m = name.match(/^([a-z0-9-]{3,60})\.(js|json|svg|css|woff2|webp|png|jpg)$/); if (!m) { res.writeHead(404); return res.end(); }
  let p; try { p = page(path.join(__dirname, "public", "d", name), false); } catch {
    // 14/12 (Juvenal, iPhone) : une page ouverte avant une mise en ligne redemande l'ancien fichier (supprimé) → on sert la version actuelle du même fichier
    const v = name.match(/^(.+)-[0-9a-f]{10}\.(js|css|webp|png|jpg|svg|json)$/), cur = v && dernierFichier(v[1], v[2]);
    if (!cur) { res.writeHead(404); return res.end(); }
    try { p = page(path.join(__dirname, "public", "d", cur), false); } catch { res.writeHead(404); return res.end(); }
    return sendBody(req, res, p, STATIC[m[2]], "no-cache");
  }
  sendBody(req, res, p, STATIC[m[2]], /-[0-9a-f]{10}\./.test(name) ? "public, max-age=31536000, immutable" : "public, max-age=3600");
}
const audioCache = new Map();
function sendAudio(req, res, name) {
  let buf = audioCache.get(name);
  if (!buf) { try { buf = fs.readFileSync(path.join(__dirname, "public", "d", name)); } catch { res.writeHead(404); return res.end(); } audioCache.set(name, buf); }
  const H = { "content-type": "audio/mpeg", "accept-ranges": "bytes", "cache-control": "public, max-age=31536000, immutable" };
  const r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || "");
  if (r && (r[1] || r[2])) {
    let a = r[1] ? +r[1] : buf.length - +r[2], b = r[1] && r[2] ? Math.min(+r[2], buf.length - 1) : buf.length - 1;
    if (a < 0) a = 0;
    if (a > b || a >= buf.length) { res.writeHead(416, { "content-range": "bytes */" + buf.length }); return res.end(); }
    res.writeHead(206, { ...H, "content-range": "bytes " + a + "-" + b + "/" + buf.length, "content-length": b - a + 1 });
    return res.end(req.method === "HEAD" ? undefined : buf.subarray(a, b + 1));
  }
  res.writeHead(200, { ...H, "content-length": buf.length });
  res.end(req.method === "HEAD" ? undefined : buf);
}
// page lisible des statistiques (22/11) : mêmes chiffres que ?format=json, rendus côté serveur (aucun appel depuis la page)
const GAME_NAMES = { rebus: "Rébus Pop", cascade: "Cascade", liberepop: "Libère Pop", laronde: "La Ronde", billepop: "Bille Pop", bombe: "Bombe à mots", tranche: "Tranche-mots", vraifaux: "Vrai ou faux", fleches: "Mots fléchés", rond: "Tourniquet", meles: "Mots mêlés", culture: "Culture générale", poker: "Wordflush", magnetico: "Magnético", motdujour: "Mot du jour", motlibre: "Mot libre", sudoku: "Sudoku" };
function adminStatsHtml(days, key, moi) {
  const sum = (c, re) => Object.keys(c || {}).filter(k => re.test(k)).reduce((a, k) => a + (+c[k] || 0), 0);
  const fmtDay = d => { const m = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."]; return Number(d.slice(6, 8)) + " " + m[Number(d.slice(4, 6)) - 1]; };
  const rows = days.map(d => { const c = d.compteurs || {}; return { jour: d.jour, humains: +c["h:tous"] || 0, visites: +c["u:tous"] || +c.accueil || 0, lancees: sum(c, /:ouverte/), finies: sum(c, /:finie$/), mjOk: +c["motdujour:trouve"] || 0, mjKo: +c["motdujour:rate"] || 0, erreurs: Array.isArray(d.erreurs) ? d.erreurs.length : (+d.erreurs || 0), c }; });
  const t = rows[0] || { visites: 0, lancees: 0, finies: 0, mjOk: 0, mjKo: 0, erreurs: 0, c: {}, jour: parisDay() };
  const card = (n, l, col) => `<div class="card"><b style="color:${col}">${n}</b><span>${l}</span></div>`;
  const byDay = Object.fromEntries(rows.map(r => [r.jour, r])), chrono = Array.from({ length: 14 }, (_, i) => { const d = parisDay(new Date(Date.now() - (13 - i) * 86400e3)); return byDay[d] || { jour: d, visites: 0, lancees: 0 }; }), max = Math.max(1, ...chrono.map(r => Math.max(r.visites, r.lancees)));
  const W = 640, H = 220, bw = W / Math.max(1, chrono.length);
  const bars = chrono.map((r, i) => { const x = i * bw, hv = Math.round(r.visites / max * (H - 40)), hl = Math.round(r.lancees / max * (H - 40));
    return `<rect x="${x + bw * .14}" y="${H - 24 - hv}" width="${bw * .34}" height="${hv}" rx="3" fill="#7b9bff"><title>${fmtDay(r.jour)} : ${r.visites} visiteurs</title></rect><rect x="${x + bw * .52}" y="${H - 24 - hl}" width="${bw * .34}" height="${hl}" rx="3" fill="#ff8a6b"><title>${fmtDay(r.jour)} : ${r.lancees} parties</title></rect><text x="${x + bw / 2}" y="${H - 6}" text-anchor="middle">${escH(fmtDay(r.jour).split(" ")[0])}</text>`; }).join("");
  const games = Object.keys(GAME_NAMES).map(g => { const c = t.c; const op = +c[g + ":ouverte"] || 0, so = +c[g + ":ouverte-solo"] || 0, mu = +c[g + ":ouverte-multi"] || 0, fi = +c[g + ":finie"] || 0; return op + so + mu + fi ? `<tr><td>${GAME_NAMES[g]}</td><td>${op}</td><td>${so}</td><td>${mu}</td><td>${fi}</td></tr>` : ""; }).join("") || `<tr><td colspan="5" class="mut">Aucune partie aujourd'hui</td></tr>`;
  const pc = (a, b) => b ? ` <span class="mut">(${Math.round(100 * a / b)} %)</span>` : "";
  // 22/12 : Cascade, niveau par niveau — où les joueurs réussissent, ratent ou abandonnent (14 jours)
  const cz = {}; rows.forEach(r => Object.keys(r.c).forEach(x => { const m = x.match(/^cas:(\d+):(joue|reussi|rate)$/); if (m) (cz[m[1]] = cz[m[1]] || { joue: 0, reussi: 0, rate: 0 })[m[2]] += +r.c[x] || 0; }));
  // 30/12 : Rébus Pop, niveau par niveau — quelle énigme bloque, laquelle est devinée avant (14 jours)
  const rz = {}; rows.forEach(r => Object.keys(r.c).forEach(x => { const m = x.match(/^reb:(\w+):(joue|reussi|or)$/); if (m) (rz[m[1]] = rz[m[1]] || { joue: 0, reussi: 0, or: 0 })[m[2]] += +r.c[x] || 0; }));
  const rebRows = require("./rebuspop").IDS.filter(k => rz[k]).map(k => { const o = rz[k], q = Math.max(0, o.joue - o.reussi); return `<tr><td>${require("./rebuspop").IDS.indexOf(k) + 1}. ${escH(k)}</td><td>${o.joue}</td><td>${o.reussi}${pc(o.reussi, o.joue)}</td><td>${q}${pc(q, o.joue)}</td><td>${o.or}</td></tr>`; }).join("") || `<tr><td colspan="5" class="mut">Pas encore de partie</td></tr>`;
  const ins = {}; rows.forEach(r => Object.keys(r.c).forEach(x => { const m = x.match(/^inst:(\w+):(\w+)$/); if (m) ins[m[2] + m[1]] = (ins[m[2] + m[1]] || 0) + (+r.c[x] || 0); }));
  const instRows = [["android", "Android"], ["iphone", "iPhone"], ["ordi", "Ordinateur"]].map(([o, n]) => `<tr><td>${n}</td>${["vue", "interne", "clic", "ok", "lance"].map(e => `<td>${ins[o + e] || 0}</td>`).join("")}</tr>`).join("");
  const casRows = Object.keys(cz).filter(n => +n).sort((a, b) => a - b).map(n => { const o = cz[n], q = Math.max(0, o.joue - o.reussi - o.rate); return `<tr><td>Niveau ${n}</td><td>${o.joue}</td><td>${o.reussi}${pc(o.reussi, o.joue)}</td><td>${o.rate}</td><td>${q}${pc(q, o.joue)}</td></tr>`; }).join("") || `<tr><td colspan="5" class="mut">Pas encore de partie</td></tr>`;
  const errs = (rows.length && Array.isArray(days[0].erreurs) ? days[0].erreurs : []).slice(-30).reverse().map(e => `<li><b>${escH(e.t || "")}</b> · ${escH(e.p || "")} · ${escH(e.ua || "")}<br><span>${escH(e.m || "")}</span></li>`).join("") || `<li class="mut">Aucune erreur aujourd'hui</li>`;
  const hist = rows.map(r => `<tr><td>${fmtDay(r.jour)}</td><td>${r.humains || "—"}</td><td>${r.visites}</td><td>${r.lancees}</td><td>${r.finies}</td><td>${r.mjOk}</td><td>${r.erreurs}</td></tr>`).join("");
  const RN = { tiktok: "TikTok", facebook: "Facebook", instagram: "Instagram", youtube: "YouTube", whatsapp: "WhatsApp", affiche: "Affiche / QR code" }, rt = {}, rs = {};
  rows.forEach((r, i) => Object.keys(r.c || {}).forEach(x => { if (!x.startsWith("ref:")) return; const n = x.slice(4); rs[n] = (rs[n] || 0) + (+r.c[x] || 0); if (i === 0) rt[n] = +r.c[x] || 0; }));
  const refs = Object.keys(rs).sort((a, b) => rs[b] - rs[a]).map(n => `<tr><td>${escH(RN[n] || n)}</td><td>${rt[n] || 0}</td><td>${rs[n]}</td></tr>`).join("") || `<tr><td colspan="3" class="mut">Pas encore de visite par un lien court (motipop.fr/tt, /fb…)</td></tr>`;
  // parcours par lien de suivi (14 jours) : arrivés → ont joué → ont fini → sont revenus
  const CAN = { t: "TikTok", f: "Facebook", i: "Instagram", w: "WhatsApp", y: "YouTube", q: "Affiche" }, JEU = { md: "Mot du jour", fl: "Fléchés", mm: "Mêlés", rd: "Tourniquet", cg: "Culture G", mg: "Magnético", wf: "Wordflush", rb: "Rébus Pop", ac: "Accueil" };
  const sv = {}; rows.forEach(r => Object.keys(r.c || {}).forEach(x => { const m = x.match(/^suivi:([a-z0-9-]+):(arrive|joue|fini|revient)$/); if (!m) return; (sv[m[1]] = sv[m[1]] || { arrive: 0, joue: 0, fini: 0, revient: 0 })[m[2]] += +r.c[x] || 0; }));
  const XN = { "x-facebook": "Facebook (sans lien de suivi)", "x-tiktok": "TikTok (sans lien de suivi)", "x-instagram": "Instagram (sans lien de suivi)", "x-whatsapp": "WhatsApp (sans lien)", "x-youtube": "YouTube (sans lien)", "x-recherche": "Recherche Google…", "x-direct": "Direct", "x-autre": "Autre site", "x-lien": "Autre lien", "x-affiche": "Affiche" };
  const svName = r => { const m = r.match(/^([tfiwyq])-([a-z]{2})(?:-(\d))?$/); return m ? `${CAN[m[1]]} · ${JEU[m[2]] || m[2]}${m[3] ? " · n° " + m[3] : ""}` : (XN[r] || RN[r] || r); };
  // Pop qui guide (Mot du jour) : moitié des visiteurs des liens le voient, l'autre moitié non → qui joue le plus ?
  const pg = { pop: 0, popjoue: 0, sans: 0, sansjoue: 0 }; rows.forEach(r => Object.keys(r.c || {}).forEach(x => { const m = x.match(/^suivi:[a-z0-9-]+:(pop|popjoue|sans|sansjoue)$/); if (m) pg[m[1]] += +r.c[x] || 0; }));
  const pgRows = pg.pop + pg.sans ? `<tr><td>Avec Pop</td><td>${pg.pop}</td><td>${pg.popjoue}${pc(pg.popjoue, pg.pop)}</td></tr><tr><td>Sans Pop</td><td>${pg.sans}</td><td>${pg.sansjoue}${pc(pg.sansjoue, pg.sans)}</td></tr>` : `<tr><td colspan="3" class="mut">Pas encore de visiteur du Mot du jour arrivé par un lien</td></tr>`;
  const suiviRows = Object.keys(sv).sort((a, b) => sv[b].arrive - sv[a].arrive).map(r => { const o = sv[r]; return `<tr><td>${escH(svName(r))}<br><span class="mut">${escH(r)}</span></td><td>${o.arrive}</td><td>${o.joue}${pc(o.joue, o.arrive)}</td><td>${o.fini}${pc(o.fini, o.arrive)}</td><td>${o.revient}${pc(o.revient, o.arrive)}</td></tr>`; }).join("") || `<tr><td colspan="5" class="mut">Personne n'est encore arrivé par un lien de suivi (ex. motipop.fr/tmd1)</td></tr>`;
  // 25/11 : vrais visiteurs (une personne = une fois par jour), par provenance, sans robots ni propriétaire
  const SRC = [["facebook", "Facebook"], ["tiktok", "TikTok"], ["instagram", "Instagram"], ["whatsapp", "WhatsApp"], ["youtube", "YouTube"], ["recherche", "Recherche (Google…)"], ["affiche", "Affiche / QR code"], ["lien", "Autre lien Motipop"], ["direct", "Direct (adresse tapée, favori, appli)"], ["autre", "Autre site"]];
  const per = n => rows.filter(r => r.jour >= parisDay(new Date(Date.now() - (n - 1) * 86400e3)));
  const tot = (rs, kk) => rs.reduce((a, r) => a + (+r.c[kk] || 0), 0);
  const joueDe = (rs, src) => rs.reduce((a, r) => a + Object.keys(r.c || {}).filter(x => { const m = x.match(/^suivi:([a-z0-9-]+):joue$/); if (!m) return false; const id = m[1]; return id === "x-" + src || (CANAL[id[0]] === src && /^[tfiwyq]-/.test(id)) || id === src; }).reduce((b, x) => b + (+r.c[x] || 0), 0), 0);
  const r1 = per(1), r7 = per(7), r14 = rows;
  const srcRows = SRC.map(([id, nom]) => { const u1 = tot(r1, "u:" + id), u7 = tot(r7, "u:" + id), u14 = tot(r14, "u:" + id), n14 = tot(r14, "n:" + id), h14 = tot(r14, "h:" + id), j14 = joueDe(r14, id); if (!u14 && !j14 && !h14) return "";
    return `<tr><td>${nom}</td><td>${u1}</td><td>${u7}</td><td>${u14}</td><td>${h14 || "—"}</td><td>${n14}</td><td>${j14}${pc(j14, u14)}</td></tr>`; }).join("") || `<tr><td colspan="7" class="mut">Les vrais visiteurs sont comptés depuis le 25 novembre : les chiffres arrivent avec les prochaines visites.</td></tr>`;
  // 30/12 (Juvenal : « mets un peu de loi Pareto, pour voir nos axes d'améliorations ») : le peu de jeux et de provenances qui font 80 %, et l'étape où on perd le plus de monde
  const pareto = (l, mot) => { l = l.filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]); const s = l.reduce((a, x) => a + x[1], 0); if (s < 20) return { h: `<p class="mut" style="margin:0">Pas encore assez de chiffres (${s} sur 20).</p>`, v: [] }; let c = 0; const v = [];
    const h = l.map(([n, k]) => { const vital = c < .8 * s; c += k; if (vital) v.push(n); return `<div class="pa${vital ? " v" : ""}"><span>${escH(n)}</span><b>${k}</b><em>${Math.round(100 * c / s)} %</em><i style="--w:${Math.max(1, 100 * k / l[0][1])}%"></i></div>`; }).join("");
    return { h: `<p class="pt"><b>${v.length} ${mot} sur ${l.length}</b> ${v.length > 1 ? "font" : "fait"} 80 % du total.</p>` + h, v }; };
  const pJeux = pareto(Object.keys(GAME_NAMES).map(g => [GAME_NAMES[g], tot(rows, g + ":ouverte-solo") + tot(rows, g + ":ouverte-multi") + (g === "motlibre" ? tot(rows, "appli:motlibre") + tot(rows, "appli:course") : 0)]), "jeux"), pSrc = pareto(SRC.map(([id, n]) => [n, tot(rows, "h:" + id)]), "provenances");
  const ET = ["arrive", "joue", "fini", "revient"].map(e => Object.values(sv).reduce((a, o) => a + o[e], 0)), EN = ["Arrivent", "Touchent un jeu", "Finissent une partie", "Reviennent un autre jour"], cree = tot(rows, "compte:cree");
  // la plus grosse perte : entre deux étapes qui se suivent (revenir se compte sur ceux qui ont joué)
  const PER = ET[0] >= 20 ? [["Beaucoup regardent sans jouer.", "L'accueil doit donner envie de toucher un jeu tout de suite.", ET[0] - ET[1]], ["Beaucoup commencent sans finir.", "Rends les premières parties plus courtes et plus faciles.", ET[1] - ET[2]], ["Beaucoup jouent sans revenir.", "Donne une raison de revenir demain : défi du jour, série, notification.", ET[1] - ET[3]]].sort((a, b) => b[2] - a[2])[0] : null;
  const pEnt = ET[0] >= 20 ? ET.map((n, i) => `<div class="pa v"><span>${EN[i]}</span><b>${n}</b><em>${Math.round(100 * n / ET[0])} %</em><i style="--w:${Math.max(1, Math.min(100, 100 * n / ET[0]))}%"></i></div>`).join("") + `<p class="ax"><b>À travailler d'abord : ${escH(PER[0].charAt(0).toLowerCase() + PER[0].slice(1))}</b>${escH(PER[1])}</p>` : `<p class="mut" style="margin:0">Pas encore assez de visiteurs suivis (${ET[0]} sur 20).</p>`;
  const vH = +t.c["h:tous"] || 0, vHn = +t.c["hn:tous"] || 0, vU = +t.c["u:tous"] || 0, vN = +t.c["n:tous"] || 0, vTel = +t.c["ud:tel"] || 0, vBot = sum(t.c, /^v:robot/), vBotFb = +t.c["v:robot:facebook"] || 0, vMoi = +t.c["v:moi"] || 0, mPar = sum(t.c, /^moi:.*:(ouverte|finie)/);
  const k = encodeURIComponent(key || "");
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Statistiques — Motipop</title><style>
body{margin:0;background:#12152e;color:#fff;font:17px/1.4 system-ui,-apple-system,Segoe UI,sans-serif}main{max-width:760px;margin:0 auto;padding:18px 16px 40px}
h1{font-size:1.6rem;margin:0 0 4px}h2{font-size:1.2rem;margin:26px 0 10px}h3{font-size:1rem;margin:16px 0 8px;color:#d6dcef}.mut{color:#c9d1e6}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-top:14px}.card{background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.16);border-radius:18px;padding:14px;display:flex;flex-direction:column}.card b{font-size:2rem;line-height:1.1}.card span{color:#d6dcef;font-size:.95rem}
.box{background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.14);border-radius:18px;padding:12px;overflow-x:auto}svg{width:100%;height:auto;display:block}svg text{fill:#c9d1e6;font-size:11px}
.leg{display:flex;gap:16px;margin:8px 4px 0;font-size:.95rem;color:#d6dcef}.leg i{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:6px;vertical-align:-1px}
table{width:100%;border-collapse:collapse;font-size:.98rem}th,td{text-align:left;padding:8px 6px;border-bottom:1px solid rgba(255,255,255,.1)}th{color:#c9d1e6;font-weight:600}td:not(:first-child),th:not(:first-child){text-align:right}
.pt{margin:2px 4px 12px;font-size:1.1rem}.pa{display:grid;grid-template-columns:minmax(0,1fr) auto 3.4em;gap:4px 10px;align-items:baseline;padding:7px 4px;color:#c9d1e6}.pa b{font-variant-numeric:tabular-nums}.pa em{font-style:normal;text-align:right}.pa i{grid-column:1/-1;height:9px;border-radius:5px;background:rgba(255,255,255,.08)}.pa i::before{content:"";display:block;height:100%;width:var(--w);border-radius:5px;background:#7c86ad}.pa.v{color:#fff}.pa.v i::before{background:#ffd23f}.ax{margin:14px 4px 4px;padding:12px 14px;border-radius:14px;background:rgba(255,210,63,.14);border-left:6px solid #ffd23f}.ax b{display:block;margin-bottom:2px}table.tc{font-size:.9rem}table.tc th,table.tc td{padding:7px 4px}table.tc td:first-child{max-width:9em}ul{list-style:none;margin:0;padding:0}li{padding:9px 4px;border-bottom:1px solid rgba(255,255,255,.1)}li span{color:#ffc2b5;font-size:.95rem;word-break:break-word}a{color:#9fb5ff}</style></head><body><main>
<h1>Statistiques Motipop</h1><div class="mut">Aujourd'hui, ${fmtDay(t.jour)} · <a href="?key=${k}">actualiser</a> · <a href="/admin/champion?key=${k}">champion d'hier</a> · <a href="/admin/sauvegardes?key=${k}">sauvegardes</a></div>
<p class="mut" style="margin:8px 0 0">${moi ? "Cet appareil est reconnu comme <b>le tien</b> : tes visites et tes parties ne comptent pas dans les chiffres. <a href=\"?key=" + k + "&amp;moi=0\">Ce n'est pas mon appareil</a>" : "Cet appareil compte comme un visiteur. <a href=\"?key=" + k + "\">C'est mon appareil</a>"}</p>
<div class="cards">${card(vH, "vrais visiteurs aujourd'hui (navigateur qui affiche la page)", "#7be0c8")}${card(vHn, "dont nouveaux", "#9fe6ff")}${card(vU, "visites brutes (robots discrets compris)", "#c9d1e6")}${card(vU ? Math.round(100 * vTel / vU) + " %" : "—", "sur téléphone", "#c7a2ff")}${card(vBot, "robots écartés" + (vBotFb ? " (dont " + vBotFb + " aperçu" + (vBotFb > 1 ? "s" : "") + " de lien Facebook)" : ""), "#c9d1e6")}${card(vMoi, "tes pages vues (écartées)" + (mPar ? " · " + mPar + " partie" + (mPar > 1 ? "s" : "") : ""), "#c9d1e6")}</div>
<h2>Loi de Pareto (14 jours)</h2><p class="mut" style="margin:-4px 0 10px">En jaune, ce qui fait 80 % du résultat. Le pourcentage est le cumul.</p><h3>Les jeux, en parties lancées</h3><div class="box">${pJeux.h}</div><h3>D'où viennent les visiteurs</h3><div class="box">${pSrc.h}</div><h3>Où on perd les gens</h3><div class="box">${pEnt}${cree ? `<p class="mut" style="margin:10px 4px 0">${cree} compte${cree > 1 ? "s" : ""} créé${cree > 1 ? "s" : ""} (compté depuis le 30/12).</p>` : ""}</div>
<h2>D'où viennent les vrais visiteurs</h2><p class="mut" style="margin:-4px 0 10px">Une personne compte une fois par jour, quel que soit le nombre de pages vues. Robots, aperçus de lien (Facebook, WhatsApp…) et tes propres visites sont exclus. « Vrais 14 j » : navigateurs qui affichent vraiment la page (compté depuis le 6/12) ; les colonnes Auj., 7 j, 14 j et Nouv. comptent aussi des robots qui se font passer pour des navigateurs. « A joué » : a touché un jeu (sur 14 jours). Facebook, Instagram et TikTok sont reconnus même quand le lien s'ouvre dans leur appli.</p>
<div class="box"><table class="tc"><tr><th>Provenance</th><th>Auj.</th><th>7 j</th><th>14 j</th><th>Vrais 14 j</th><th>Nouv.</th><th>A joué</th></tr>${srcRows}</table></div>
<div class="cards">${card(t.visites, "visites de l'accueil", "#9fb5ff")}${card(t.lancees, "parties lancées", "#ffa58a")}${card(t.finies, "parties finies", "#7be0c8")}${card(+t.c["motdujour:partage"] || 0, "résultats partagés", "#c7a2ff")}${card(+t.c["enigme:reponse"] || 0, "réponses à l'énigme", "#f2deb0")}${card(t.mjOk, "Mot du jour trouvé" + (t.mjKo ? " · " + t.mjKo + " raté" + (t.mjKo > 1 ? "s" : "") : ""), "#ffd27a")}${card(t.erreurs, "erreurs chez les joueurs", t.erreurs ? "#ff8a8a" : "#c9d1e6")}</div>
<h2>Les 14 derniers jours</h2><div class="box"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Visites et parties lancées par jour">${bars}</svg><div class="leg"><span><i style="background:#7b9bff"></i>vrais visiteurs (avant le 25/11 : visites de l'accueil)</span><span><i style="background:#ff8a6b"></i>parties lancées</span></div></div>
<h2>Ce que font les visiteurs, lien par lien (14 jours)</h2><p class="mut" style="margin:-4px 0 10px">Chaque personne est comptée une fois par jour et par étape. « A joué » : a touché le jeu. « A fini » : Mot du jour terminé, énigme répondue ou partie enregistrée. « Revenu » : est revenu un autre jour (14 jours au plus).</p><div class="box"><table><tr><th>Lien</th><th>Arrivés</th><th>A joué</th><th>A fini</th><th>Revenu</th></tr>${suiviRows}</table></div><h2>Pop qui guide · Mot du jour (14 jours)</h2><p class="mut" style="margin:-4px 0 10px">Visiteurs arrivés par un lien, au premier passage : la moitié voit Pop (« touche ici… »), l'autre non. On garde Pop s'il fait jouer plus de monde.</p><div class="box"><table><tr><th>Groupe</th><th>Visiteurs</th><th>Ont écrit un mot</th></tr>${pgRows}</table></div>
<h2>Liens courts utilisés (14 jours)</h2><div class="box"><table><tr><th>Lien</th><th>Aujourd'hui</th><th>14 jours</th></tr>${refs}</table></div>
<h2>Parties par jeu aujourd'hui</h2><p class="mut" style="margin:-4px 0 10px">« Page ouverte » : la page du jeu affichée par un lien direct (ex. Mot du jour depuis Facebook). Pour le Mot du jour, « Solo » = joueurs qui ont tapé au moins une lettre (avec ou sans pseudo). Le total « parties lancées » additionne les 3 colonnes.</p><div class="box"><table><tr><th>Jeu</th><th>Page ouverte</th><th>Solo</th><th>À plusieurs</th><th>Finies</th></tr>${games}</table></div>
<h2>Rébus Pop, niveau par niveau (14 jours)</h2><div class="box"><table><tr><th>Niveau</th><th>Joué</th><th>Réussi</th><th>Quitté</th><th>En or</th></tr>${rebRows}</table></div>
<h2>Cascade, niveau par niveau (14 jours)</h2><div class="box"><table><tr><th>Niveau</th><th>Joué</th><th>Réussi</th><th>Raté</th><th>Quitté</th></tr>${casRows}</table></div>
<h2>Installer le jeu sur le téléphone (14 jours)</h2><p class="mut" style="margin:-4px 0 10px">Page motipop.fr/app. « Dans une appli » : ouverte depuis TikTok, Instagram… où l'installation est impossible. « 1re ouverture » : Motipop lancé depuis l'écran d'accueil, le chiffre le plus sûr.</p><div class="box"><table><tr><th>Téléphone</th><th>Page vue</th><th>Dans une appli</th><th>Bouton touché</th><th>Installé (Android)</th><th>1re ouverture</th></tr>${instRows}</table></div>
<h2>Erreurs du jour</h2><div class="box"><ul>${errs}</ul></div>
<h2>Jour par jour</h2><div class="box"><table><tr><th>Jour</th><th>Vrais visiteurs</th><th>Visites brutes</th><th>Lancées</th><th>Finies</th><th>Mot trouvé</th><th>Erreurs</th></tr>${hist}</table></div>
<p class="mut">Chiffres anonymes. Données brutes : <a href="?key=${k}&amp;format=json">format JSON</a>.</p></main></body></html>`;
}
function championHtml(day, top, played, w, key, back) {
  const k = encodeURIComponent(key || ""), esc = v => String(v).replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
  const mois = ["janvier","février","mars","avril","mai","juin","juillet","août","septembre","octobre","novembre","décembre"];
  const ds = +day.slice(6, 8) + " " + mois[+day.slice(4, 6) - 1], num = Math.round((Date.UTC(+day.slice(0, 4), +day.slice(4, 6) - 1, +day.slice(6, 8)) - Date.UTC(2026, 10, 20)) / 864e5) + 1;
  const pop = (fs.readdirSync(path.join(__dirname, "public", "d")).find(n => /^pop-victoire-.*\.webp$/.test(n)) || "");
  const data = JSON.stringify({ ds, num, played, top: top.map(x => ({ name: x.name, pts: x.pts, n: x.n, ok: x.ok, ms: x.ms })), pop: pop ? "/d/" + pop : "" }).replace(/</g, "\\u003c");
  return `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><meta name=robots content=noindex><title>Champion du Mot du jour</title>
<style>body{margin:0;background:#0d1020;color:#fff;font:16px Nunito,system-ui,sans-serif;text-align:center;padding:16px}canvas{width:min(100%,540px);border-radius:14px;box-shadow:0 10px 30px #0008}
a,button{display:inline-block;margin:10px 6px;padding:12px 20px;border-radius:30px;border:0;background:#ff7a6b;color:#1a0f12;font:800 17px Nunito,sans-serif;text-decoration:none;cursor:pointer}.l{background:#2a2f4a;color:#fff}p{color:#c9c3ec}</style>
<p>Mot du jour n° ${num} · ${esc(ds)} · ${played} joueur${played > 1 ? "s" : ""}${w ? " · mot : " + esc(w) : ""}</p>
${top.length ? '<canvas id=c width=1080 height=1350></canvas><br><button id=dl>Télécharger l’image</button>' : "<p>Personne n'a marqué de points ce jour-là.</p>"}
<br><a class=l href="?key=${k}&jours=${back + 1}">◀ Jour d'avant</a>${back > 1 ? `<a class=l href="?key=${k}&jours=${back - 1}">Jour d'après ▶</a>` : ""}<a class=l href="/admin/stats?key=${k}">Statistiques</a>
<script>const D=${data};const c=document.getElementById('c');
async function go(){if(!c)return;try{await document.fonts.load('900 80px Nunito')}catch(e){}
const x=c.getContext('2d'),W=1080,H=1350;let g=x.createLinearGradient(0,0,W,H);g.addColorStop(0,'#0f1d33');g.addColorStop(1,'#1b1440');x.fillStyle=g;x.fillRect(0,0,W,H);
const blob=(cx,cy,r,col)=>{const q=x.createRadialGradient(cx,cy,0,cx,cy,r);q.addColorStop(0,col);q.addColorStop(1,'transparent');x.fillStyle=q;x.fillRect(0,0,W,H)};blob(150,80,650,'#0f4a4f');blob(980,1300,700,'#3a2378');
const T=(t,X,Y,f,col,al)=>{x.font=f;x.fillStyle=col;x.textAlign=al||'center';x.fillText(t,X,Y)};
T('🏆 CHAMPION DU MOT DU JOUR',W/2,120,'900 46px Nunito','#7ff0de');T('n° '+D.num+' · '+D.ds,W/2,180,'700 38px Nunito','#c9c3ec');
if(D.pop){const im=new Image();im.src=D.pop;await im.decode().catch(()=>{});try{x.drawImage(im,W/2-230,215,460,460)}catch(e){}}
const a=D.top[0];let fs=110;x.font='900 '+fs+'px Nunito';while(x.measureText(a.name).width>940&&fs>50){fs-=6;x.font='900 '+fs+'px Nunito'}
T(a.name,W/2,790,'900 '+fs+'px Nunito','#ffffff');
const det=a.ok?('trouvé en '+a.n+' essai'+(a.n>1?'s':'')+(a.ms?' · '+Math.round(a.ms/1000)+' s':'')):'meilleur score';T(a.pts+' points · '+det,W/2,860,'800 42px Nunito','#ffc857');
let y=960;D.top.slice(1).forEach((p,i)=>{x.fillStyle='rgba(255,255,255,.07)';x.beginPath();x.roundRect(180,y-56,720,84,22);x.fill();T((i?'🥉 ':'🥈 ')+p.name,215,y,'800 38px Nunito','#e8e4ff','left');T(p.pts+' pts',865,y,'800 38px Nunito','#c9c3ec','right');y+=104});
T('Le mot d\\'aujourd\\'hui t\\'attend 👉',W/2,1215,'800 40px Nunito','#e8e4ff');x.fillStyle='#ff7a6b';x.beginPath();x.roundRect(W/2-200,1245,400,76,38);x.fill();T('motipop.fr',W/2,1298,'900 44px Nunito','#1a0f12');
document.getElementById('dl').onclick=()=>c.toBlob(b=>{const u=URL.createObjectURL(b),l=document.createElement('a');l.href=u;l.download='champion-motdujour-'+D.num+'.png';l.click()},'image/png')}
const f=new FontFace('Nunito','url(${"/d/" + (fs.readdirSync(path.join(__dirname, "public", "d")).find(n => /^f-nunito-.*\.woff2$/.test(n)) || "")})',{weight:'200 1000'});f.load().then(z=>{document.fonts.add(z);go()},go);</script>`;
}
// espace d'administration des sauvegardes (seulement si ADMIN_KEY est réglée chez Render ; la clé n'est jamais écrite dans les journaux)
async function adminRoute(req, res, url) {
    const key = url.searchParams.get("key") || req.headers["x-admin-key"];
    if (!adminOk(key)) { res.writeHead(404, { "content-type": "text/plain; charset=utf-8" }); return res.end("Introuvable"); }
    const J = (c, o) => { res.writeHead(c, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }); res.end(JSON.stringify(o, null, 1)); };
    if (url.pathname === "/admin/pannes") {   // 15/12 (Juvenal) : les pannes vues par les joueurs, aujourd'hui et les jours d'avant (8 jours)
      const jours = []; for (let i = 0; i < 8; i++) { const d = parisDay(new Date(Date.now() - i * 86400e3)); let l = []; if (REDIS) { try { l = await redis(["LRANGE", "pannes:" + d, "0", "299"]) || []; } catch {} } else if (i === 0) l = PANNES; if (l.length) jours.push({ jour: d, pannes: l.map(x => { try { return JSON.parse(x); } catch { return x; } }) }); }
      return J(200, { demarrage_du_serveur: new Date(Date.now() - process.uptime() * 1000).toISOString(), jours }); }
    if (url.pathname === "/admin/stats") { statFlush(); const days = []; for (let i = 0; i < 14; i++) { const d = parisDay(new Date(Date.now() - i * 86400e3)); let o = null; if (d === STAT.day) o = { c: STAT.c, errs: STAT.errs }; else if (REDIS) { try { o = JSON.parse(await redis(["GET", "stat:" + d]) || "null"); } catch {} } if (o) days.push({ jour: d, compteurs: o.c, erreurs: i === 0 ? o.errs : (o.errs || []).length }); } if (url.searchParams.get("format") === "json") return J(200, { aide: "accueil = visites de l'accueil ; <jeu>:ouverte-solo / -multi = parties lancées ; <jeu>:finie = parties terminées avec points ; erreurs = pages qui ont planté chez un joueur (détail du jour)", jours: days });
      const moiOff = url.searchParams.get("moi") === "0", sec = req.headers["x-forwarded-proto"] === "https" ? "; Secure" : "";
      res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "referrer-policy": "no-referrer", "set-cookie": moiOff ? "mp_moi=; Max-Age=0; Path=/" : "mp_moi=1; Max-Age=31536000; Path=/; SameSite=Lax" + sec });
      return res.end(adminStatsHtml(days, url.searchParams.get("key"), !moiOff)); }
    if (url.pathname === "/admin/champion") {          // image « champion du Mot du jour » d'hier, à télécharger pour les réseaux
      const back = Math.max(1, Math.min(30, +url.searchParams.get("jours") || 1)), yd = parisDay(new Date(Date.now() - back * 864e5));
      let d = null; try { d = await MJ.dayList(yd); } catch {}
      res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "referrer-policy": "no-referrer" });
      return res.end(championHtml(yd, d ? d.list.filter(x => x.pts > 0 && !x.guest).slice(0, 3) : [], d ? d.played : 0, d ? d.w : "", url.searchParams.get("key"), back)); }
    if (!REDIS) return J(503, { error: "Pas de stockage Redis sur ce serveur" });
    try {
      if (url.pathname === "/admin/sauvegardes" && req.method === "GET") return J(200, { sauvegardes: await listBackups(), aide: "Télécharger : /admin/telecharger?key=…&date=AAAAMMJJ · Sauvegarde immédiate : POST /admin/sauvegarder · Restaurer : POST /admin/restaurer?date=AAAAMMJJ&confirmer=RESTAURER" });
      if (url.pathname === "/admin/telecharger" && req.method === "GET") { const tag = String(url.searchParams.get("date") || ""); if (!/^[\w-]{1,40}$/.test(tag)) return J(400, { error: "date ?" }); const b = await readBackup(tag); if (!b) return J(404, { error: "sauvegarde introuvable" });
        res.writeHead(200, { "content-type": "application/json; charset=utf-8", "content-disposition": "attachment; filename=\"motipop-sauvegarde-" + tag + ".json\"", "cache-control": "no-store" }); return res.end(JSON.stringify(b)); }
      if (url.pathname === "/admin/sauvegarder" && req.method === "POST") return J(200, await writeBackup(parisDay() + "-" + new Date().toISOString().slice(11, 16).replace(":", "")));
      if (url.pathname === "/admin/restaurer" && req.method === "POST") { const tag = String(url.searchParams.get("date") || ""); if (url.searchParams.get("confirmer") !== "RESTAURER") return J(400, { error: "ajoute confirmer=RESTAURER" }); if (!/^[\w-]{1,40}$/.test(tag)) return J(400, { error: "date ?" });
        const r = await restoreBackup(tag); console.log("Restauration de la sauvegarde " + tag + " : " + r.restored + " clés (état précédent gardé dans " + r.safety + ")"); return J(200, r); }
    } catch (e) { console.error("Admin :", e.message); return J(500, { error: e.message }); }
    return J(404, { error: "inconnu" });
  }
const server = http.createServer((req, res) => REQ.run({ moi: cookieOf(req, "mp_moi") === "1" }, () => handleHttp(req, res)));
function handleHttp(req, res) {
  const url = new URL(req.url, "http://x");
  // en-têtes de sécurité sur toutes les réponses (audit du 21/11) : pas d'affichage du site dans un cadre d'un autre site,
  // pas de devinette du type de fichier, adresse d'origine discrète, pas d'accès caméra/micro/position, HTTPS imposé en ligne
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=()");
  res.setHeader("Content-Security-Policy", "frame-ancestors 'self'; base-uri 'self'; object-src 'none'; form-action 'self'");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  if (String(req.headers["x-forwarded-proto"] || "").split(",")[0] === "https") res.setHeader("Strict-Transport-Security", "max-age=31536000");
  // nouveau domaine : une fois SITE_URL réglé sur le domaine (ex. https://tuilo.fr), les visites de l'ancienne adresse
  // onrender sont redirigées (301) vers la même page du domaine. Les appels API (POST) et le WebSocket ne sont pas touchés.
  if (OLDHOST_REDIRECT && (req.method === "GET" || req.method === "HEAD") && /\.onrender\.com$/i.test(String(req.headers.host || "").split(":")[0]) && !url.pathname.startsWith("/api/") && url.pathname !== "/healthz") {   // /healthz jamais redirigé : le contrôle de santé de Render doit répondre ici
    // 20/11 : un joueur qui ouvre une page de l'ancienne adresse dans son navigateur garde sa session et ses réglages :
    // une petite page lit son stockage local (pseudo connecté, thème, son, tutoriels vus…) et l'emporte vers le domaine
    // dans le fragment de l'adresse (#motipop-transfert=…, jamais envoyé au serveur). Robots et fichiers : 301 classique.
    const nav = req.method === "GET" && req.headers["sec-fetch-mode"] === "navigate" && /text\/html/.test(req.headers.accept || "") && !/\.[a-z0-9]{2,5}$/i.test(url.pathname);
    if (nav) {
      const to = JSON.stringify(SITE + url.pathname + url.search).replace(/</g, "\\u003c");
      res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" });
      return res.end('<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Motipop déménage…</title></head><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#121214;color:#ECEDF2;font-family:system-ui,sans-serif">Motipop déménage sur ' + escH(SITE.replace(/^https?:\/\//, "")) + '…<script>(function(){var to=' + to + ',d={};try{for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(/^fl-(me|theme|sound|deco|icons|guest-asked|salon-names|tuto-|cfg-lvl-)/.test(k)){var v=localStorage.getItem(k);if(v&&v.length<4000)d[k]=v}}}catch(e){}var j=JSON.stringify(d);if(j!=="{}")to+="#motipop-transfert="+encodeURIComponent(j);location.replace(to)})()</script></body></html>');
    }
    res.writeHead(301, { location: SITE + url.pathname + url.search, "cache-control": "public, max-age=3600" }); return res.end();
  }
  // lecture : /admin/journal?jt=… (jeton à part, seule son empreinte est ici) ; &n=300 lignes ; &u=PSEUDO pour un seul joueur
  if (url.pathname === "/admin/journal" && req.method === "GET") { void (async () => {
    const jt = String(url.searchParams.get("jt") || "");
    if (crypto.createHash("sha256").update(jt).digest("hex") !== JRN_HASH) { res.writeHead(404); res.end(); return; }
    const n = Math.max(20, Math.min(3000, Number(url.searchParams.get("n")) || 400)), qu = String(url.searchParams.get("u") || "").toUpperCase();
    let L = JRN.slice(-3000);
    if (REDIS) { try { const v = await redis(["LRANGE", "journal:" + parisDay(), "0", "2999"]); if (Array.isArray(v)) L = v.map(x => { try { return JSON.parse(x); } catch { return null; } }).filter(Boolean).reverse(); } catch {} }
    if (qu) L = L.filter(e => String(e.u || "").toUpperCase() === qu);
    L = L.slice(-n);
    const hh = t => new Date(t).toLocaleTimeString("fr-FR", { timeZone: "Europe/Paris" }) + "." + String(t % 1000).padStart(3, "0");
    const txt = L.map(e => hh(e.t) + " | " + (e.u || "?") + " | " + e.s + " | " + e.p + " | " + e.k + " | " + e.d).join("\n");
    res.writeHead(200, { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" }); res.end(txt || "(journal vide)"); })(); return;
  }
  if (url.pathname.startsWith("/admin/")) return void adminRoute(req, res, url);
  // liens courts à donner dans les vidéos et les bios (22/11) : motipop.fr/tt → accueil, provenance comptée dans /admin/stats
  // 24/11 : liens de suivi /<canal><jeu><n> — ex. /tmd1 = TikTok, Mot du jour, vidéo 1 → /motdujour?ref=t-md-1
  // 26/12 : la vidéo continue sur le site — /tmg1, /tbm2… ouvrent directement une partie facile du jeu montré, sans fenêtre de réglage.
  // /tt (lien de la bio TikTok) mène au jeu de la vidéo du moment : variable JEU_VIDEO sur Render (mg par défaut ; md = Mot du jour).
  const SUITE = (jeu, ref) => ({ tm: "/tranche", vf: "/vraifaux", cs: "/cascade", rb: "/rebus-pop" }[jeu] || "/appli") + "?ref=" + ref + ({ tm: "#niv/facile", vf: "#niv/facile", cs: "", rb: "" }[jeu] ?? "#suite/" + jeu);
  { const m = (req.method === "GET" || req.method === "HEAD") && url.pathname.toLowerCase().match(/^\/([tfiwyq])(mg|fl|mm|ml|tm|vf|cs|bm|rb)([1-9]\d?)?\/?$/);
    if (m) { res.writeHead(302, { location: SUITE(m[2], m[1] + "-" + m[2] + (m[3] ? "-" + m[3] : "")), "cache-control": "no-store" }); return res.end(); } }
  if ((req.method === "GET" || req.method === "HEAD") && url.pathname === "/tt") { const j = /^(mg|fl|mm|ml|tm|vf|cs|bm)$/.test(process.env.JEU_VIDEO || "mg") ? process.env.JEU_VIDEO || "mg" : "";
    if (j) { res.writeHead(302, { location: SUITE(j, "tiktok"), "cache-control": "no-store" }); return res.end(); } }
  // 07/12 : aussi en HEAD (vérificateurs de liens, aperçus) — avant : 404
  { const m = (req.method === "GET" || req.method === "HEAD") && url.pathname.toLowerCase().match(/^\/([tfiwyq])(md|fl|mm|rd|cg|mg|wf|ac)([1-9])?\/?$/);
    if (m) { const dest = { md: "/motdujour", fl: "/fleches", mm: "/meles", rd: "/rond", cg: "/culture", mg: "/magnetico", wf: "/poker", ac: "/" }[m[2]];
      res.writeHead(302, { location: dest + "?ref=" + m[1] + "-" + m[2] + (m[3] ? "-" + m[3] : ""), "cache-control": "no-store" }); return res.end(); } }
  const SHORT = { "/tt": "tiktok", "/fb": "facebook", "/ig": "instagram", "/yt": "youtube", "/wa": "whatsapp", "/qr": "affiche" };
  if ((req.method === "GET" || req.method === "HEAD") && SHORT[url.pathname]) { const src = SHORT[url.pathname]; res.writeHead(302, { location: (["tiktok", "facebook", "instagram", "youtube"].includes(src) ? "/motdujour?ref=" : "/?ref=") + src, "cache-control": "no-store" }); return res.end(); }   // 23/11 : les pubs promettent le Mot du jour → on y arrive directement
  if (url.pathname === "/healthz" && url.searchParams.get("redis") === "1") {
    const t0 = Date.now();
    return void (REDIS ? redis(["PING"]).then(v => ({ ping: v }), e => ({ ping: "échec", err: e.message })) : Promise.resolve({ ping: "pas de Redis" }))
      .then(o => { res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" }); res.end(JSON.stringify({ ...o, ms: Date.now() - t0, depuisDemarrage: redisDiag, comptesEnMemoire: players.size })); });
  }
  // /healthz répond 503 si le stockage refuse l'accès : UptimeRobot (qui surveille /healthz) envoie alors une alerte par e-mail
  if (url.pathname === "/healthz" && url.searchParams.get("wstest") === "1") {   // 26/11 : test de la connexion temps réel depuis un navigateur (rien de personnel affiché)
    res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
    return res.end('<!doctype html><meta charset=utf-8><title>Test temps réel</title><pre id=o style="white-space:pre-wrap;font:14px monospace"></pre><script>var o=document.getElementById("o"),t0=Date.now();function L(s){o.textContent+=((Date.now()-t0)/1000).toFixed(1)+" s  "+s+"\\n"}'
      + 'L("connexion à "+location.host+"/ws");var w=new WebSocket("wss://"+location.host+"/ws");var m={};try{m=JSON.parse(localStorage.getItem("fl-me")||"{}")}catch(e){}'
      + 'w.onopen=function(){L("ouverte");w.send(JSON.stringify({t:"lob",game:"fleches",name:m.name||"",token:m.token||""}));L("envoyé : lob");setTimeout(function(){w.send(JSON.stringify({t:"loblink"}));L("envoyé : loblink")},1500)};'
      + 'w.onmessage=function(e){var d={};try{d=JSON.parse(e.data)}catch(x){}L("reçu : "+(d.t||"?")+(d.t==="loblink"?" (table "+d.id+")":"")+(d.msg?" — "+d.msg:""))};w.onerror=function(){L("erreur")};w.onclose=function(e){L("fermée, code "+e.code+" "+e.reason)};'
      + 'setTimeout(function(){fetch("/healthz?ws=1&key="+encodeURIComponent(new URLSearchParams(location.search).get("key")||"")).then(function(r){return r.json()}).then(function(j){L("serveur : instance "+j.instance+", connexions "+j.connexions+", sockets "+JSON.stringify(j.sockets))})},4000)</script>');
  }
  if (url.pathname === "/healthz" && url.searchParams.get("ws") === "1" && !adminOk(url.searchParams.get("key"))) { res.writeHead(403, { "content-type": "text/plain; charset=utf-8" }); return res.end("Réservé à l'administrateur."); }
  if (url.pathname === "/healthz" && url.searchParams.get("ws") === "1") { res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" }); const now = Date.now(); return res.end(JSON.stringify({ instance: wsDiag.inst, demarrage: wsDiag.boot, connexions: wss.clients.size, refus: wsDiag.refus, erreurs: wsDiag.err, rejets: wsDiag.rej, fermetures: wsDiag.fin, lobby: LOBBY.stats(), sockets: [...wss.clients].map(w => ({ etat: w.readyState, file: w.busy || 0, enCours: w.cur ? w.cur.t + " depuis " + Math.round((now - w.cur.at) / 1000) + " s" : null, recus: (w.log || []).map(x => x.t + " (" + Math.round((now - x.at) / 1000) + " s)") })) })); }
  if (url.pathname === "/healthz" && url.searchParams.get("ip") === "1") { res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" }); return res.end(JSON.stringify(ipSource(req))); }   // quels en-têtes d'adresse arrivent (sans les valeurs)
  if (url.pathname === "/healthz") { const bad = REDIS && storage.ok === false; res.writeHead(bad ? 503 : 200, { "content-type": "text/plain; charset=utf-8" }); return res.end(bad ? "STOCKAGE KO depuis " + storage.since + " : " + storage.msg : "ok " + salons.size + (REDIS ? " redis" : "")); }
  const am = url.pathname.match(/^\/api\/p\/(guest|invite|create|login|me|pin|logout|rank|mj|ml|mlp|champ|stats|fiche|act|sal|pt|en|score|wallet|conv|salons|sjoin|screate|skick|scode|sleave|sdelete|sdecide|hist|solo|skin|delme|rename|bombe|cour|push|mgdj|panne|cascade|rebus|liberepop|laronde|billepop)$/);
  if (am) return void api(req, res, am[1]).catch(e => { console.error(e); try { res.writeHead(500); res.end("{}"); } catch {} });
  // 06/12 : vrai visiteur = un navigateur qui exécute la page (les robots sans JavaScript ne passent pas ici), une fois par jour
  if (url.pathname === "/api/version") { let v = ""; try { v = (fs.readFileSync(path.join(__dirname, "public", "appli.html"), "utf8").match(/\/d\/appli-([0-9a-f]+)\.js/) || [])[1] || ""; } catch (e) {}
    res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" }); return res.end(JSON.stringify({ v })); }   // 13/12 : l'appli compare et se recharge
  if (url.pathname === "/api/vu" && req.method === "POST") {
    let body = ""; req.on("data", d => { body += d; if (body.length > 200) req.destroy(); });
    req.on("end", () => { try { const o = JSON.parse(body || "{}"), s = String(o.s || ""), ip = clientIp(req), d = parisDay();
      if (VU_IP.day !== d) { VU_IP.clear(); VU_IP.day = d; } const n = (VU_IP.get(ip) || 0) + 1; VU_IP.set(ip, n);
      if (n <= 6 && VU_IP.size < 50000 && /^[a-z]{3,12}$/.test(s) && cookieOf(req, "mp_moi") !== "1") { statAdd("h:tous"); statAdd("h:" + s); if (o.n) statAdd("hn:tous"); } } catch {} res.writeHead(204); res.end(); });
    return;
  }
  // 26/12 (Juvenal : « une méthode pour que les gens installent le jeu sur le téléphone ») : page /app et mesure des installations
  // vue / interne (ouverte dans l'appli TikTok…) / clic / ok (installée, Android) ; lance = 1re ouverture depuis l'écran d'accueil (tous téléphones)
  if ((req.method === "GET" || req.method === "HEAD") && /^\/(app|installer)\/?$/.test(url.pathname)) return sendPage(req, res, path.join(__dirname, "public", "app.html"));
  if (url.pathname === "/api/installe" && req.method === "POST") {
    let body = ""; req.on("data", d => { body += d; if (body.length > 200) req.destroy(); });
    req.on("end", () => { try { const o = JSON.parse(body || "{}"), k = "inst:" + clientIp(req); if (/^(vue|interne|clic|ok|lance)$/.test(o.e) && /^(iphone|android|ordi)$/.test(o.o) && !locked(k)) { fail(k, 20, 3600e3); if (cookieOf(req, "mp_moi") !== "1") statAdd("inst:" + o.e + ":" + o.o); } } catch {} res.writeHead(204); res.end(); });
    return;
  }
  if (url.pathname === "/api/suivi" && req.method === "POST") {   // parcours des visiteurs venus d'un lien : arrive, joue, fini, revient
    let body = ""; req.on("data", d => { body += d; if (body.length > 400) req.destroy(); });
    req.on("end", () => { try { const o = JSON.parse(body || "{}"); suivi(String(o.r || ""), String(o.e || ""), String(o.v || "")); } catch {} res.writeHead(204); res.end(); });
    return;
  }
  // 28/11 : journal des tests (appareils qui l'ont activé avec ?journal=1) : touches, échanges, erreurs, saccades — gardé 3 jours
  if (url.pathname === "/api/journal" && req.method === "POST") {
    let body = ""; req.on("data", d => { body += d; if (body.length > 60000) req.destroy(); });
    req.on("end", () => { try { jrnAdd(JSON.parse(body || "{}"), clientIp(req)); } catch {} res.writeHead(204); res.end(); });
    return;
  }
  if (url.pathname === "/api/err" && req.method === "POST") {
    let body = ""; req.on("data", d => { body += d; if (body.length > 4000) req.destroy(); });
    req.on("end", () => { try { statErr(JSON.parse(body || "{}"), clientIp(req)); } catch {} res.writeHead(204); res.end(); });
    return;
  }
  // images des skins (fichiers binaires, gardées en mémoire après la 1re lecture)
  { const sm = url.pathname.match(/^\/d\/skins\/([a-z0-9-]{3,80})\.(jpg|png|webp)$/); if (sm) return sendSkin(req, res, sm[1] + "." + sm[2], sm[2]); }
  if (url.pathname.startsWith("/d/")) return sendStatic(req, res, url.pathname.slice(3));
  // 29/11 (Juvenal) : le site motipop.fr est fermé, tout le monde va dans l'appli (/appli). Restent ouverts : l'appli, ses jeux
  // d'action, les informations légales (exigées par le Play Store), les fichiers et l'API. Les anciennes pages de jeu ne s'ouvrent
  // plus que depuis l'appli (cookie mp_appli posé à l'ouverture de /appli), le temps qu'elles soient recréées dans l'appli.
  if (req.method === "GET" || req.method === "HEAD") { let vers = /Google-Site-Verification/i.test(req.headers["user-agent"] || "") && url.pathname === "/" ? null : versAppli(url, cookieOf(req, "mp_appli") === "1"); if (vers) { const rf = url.searchParams.get("ref"); if (rf && /^[a-z0-9-]{2,20}$/.test(rf) && !/[?&]ref=/.test(vers)) { const i = vers.indexOf("#"), a = i < 0 ? vers : vers.slice(0, i), h = i < 0 ? "" : vers.slice(i); vers = a + (a.includes("?") ? "&" : "?") + "ref=" + rf + h; }   // 06/12 : le lien de suivi survit à la redirection vers l'appli
 res.writeHead(302, { location: vers, "cache-control": "no-store" }); return res.end(); } }
  if (url.pathname === "/solution" || url.pathname === "/solution/") { const d = solDays()[0]; res.writeHead(302, { location: "/solution/" + d, "cache-control": "no-store" }); return res.end(); }
  { const sm = url.pathname.match(/^\/solution\/(\d{4}-\d{2}-\d{2})\/?$/); if (sm) { if (!solDays().includes(sm[1])) { res.writeHead(302, { location: "/solution", "cache-control": "no-store" }); return res.end(); }
    solHtml(sm[1]).then(html => sendBody(req, res, pack(Buffer.from(html)), "text/html; charset=utf-8", "no-cache")).catch(e => { console.error("solution :", e.message); res.writeHead(500); res.end("Erreur"); }); return; } }
  if (url.pathname === "/robots.txt") { res.writeHead(200, { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=86400" }); return res.end("User-agent: *\nAllow: /appli\nAllow: /mentions-legales\nDisallow: /api/\nDisallow: /maquette\nDisallow: /healthz\n\nSitemap: " + SITE + "/sitemap.xml\n"); }
  if (url.pathname === "/sitemap.xml") {
    const day = new Date().toISOString().slice(0, 10);
    res.writeHead(200, { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=86400" });
    return res.end('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + SITEMAP_PATHS.concat(solDays().slice(0, 60).map(d => "/solution/" + d)).map(p => "  <url><loc>" + SITE + p + "</loc><lastmod>" + day + "</lastmod><changefreq>" + "weekly" + "</changefreq><priority>" + (p === "/" ? "1.0" : "0.8") + "</priority></url>").join("\n") + "\n</urlset>\n");
  }
  // Wordflush = le nom du poker (8/11/2026) : /wordflush et /CODE/wordflush mènent à la table
  { const wf = url.pathname.match(/^(\/[A-Za-z0-9]{5})?\/wordflush\/?$/i); if (wf) { res.writeHead(301, { location: (wf[1] || "") + "/poker" + url.search }); return res.end(); } }
  // le mot du jour a été retiré le 8/11/2026 : les anciens liens ramènent à l'accueil
  if (url.pathname === "/mot" || url.pathname === "/mot/") { res.writeHead(301, { location: "/" }); return res.end(); }
  // pages d'information : règles et jetons, informations légales (3 adresses vers la même page, ouverte à la bonne section)
  { const lp = url.pathname.replace(/^\/|\/$/g, ""); if (LANDING.includes(lp)) return sendPage(req, res, path.join(__dirname, "public", "l", lp + ".html")); }
  if (/^\/(?:mentions-legales|confidentialite|conditions|legal|supprimer-compte)\/?$/.test(url.pathname)) return sendPage(req, res, path.join(__dirname, "public", "legal.html"));
  // 25/11 : mode direct (Twitch, Facebook Live…) à filmer avec OBS : Mot du jour joué avec le tchat, énigme, QR code
  // 26/11 : défi différé (même grille, scores comparés) : /duel/ID ouvre la grille du défi
  { const dm = url.pathname.match(/^\/duel\/([a-z2-9]{7})\/?$/); if (dm) { const PG = { fleches: "/fleches", magnetico: "/magnetico", rond: "/rond", meles: "/meles", culture: "/culture", sudoku: "/sudoku" };
    LOBBY.duelGet(dm[1]).then(o => { res.writeHead(302, { location: o ? PG[o.game] + "?duel=" + o.id : "/", "cache-control": "no-store" }); res.end(); }, () => { res.writeHead(302, { location: "/" }); res.end(); }); return; } }
  { const dm = url.pathname.match(/^\/api\/duel\/(new|get|res)$/); if (dm) { if (req.method !== "POST") { res.writeHead(405); return res.end("{}"); }
    let body = ""; req.on("data", d => { body += d; if (body.length > 2000) req.destroy(); });
    req.on("end", async () => { let b = {}; try { b = JSON.parse(body || "{}"); } catch {} if (!b || typeof b !== "object" || Array.isArray(b)) b = {}; const ip = clientIp(req);
      if (dm[1] === "new") { const k = "duel:" + ip, f = fails.get(k); if (f && f.until > Date.now()) { res.writeHead(429, { "content-type": "application/json" }); return res.end('{"error":"trop"}'); } fail(k, 30, 3600e3); }
      let r; try { r = await LOBBY.duelApi(dm[1], b, String(b.id || "")); } catch (e) { console.error("défi :", e.message); r = [500, { error: "erreur" }]; }
      res.writeHead(r[0], { "content-type": "application/json", "cache-control": "no-store" }); res.end(JSON.stringify(r[1])); }); return; } }
  // icône du site (onglet du navigateur)
  // icônes Motipop : onglet (SVG) et écran d'accueil du téléphone (PNG)
  if (url.pathname === "/favicon.ico" || url.pathname === "/favicon.svg") { res.writeHead(200, { "content-type": "image/svg+xml", "cache-control": "public, max-age=86400" }); return res.end(FAVICON); }
  // 20/11 : manifeste d'application (Motipop s'installe sur l'écran d'accueil du téléphone, plein écran, sans barre du navigateur)
  if (url.pathname === "/manifest.webmanifest") { res.writeHead(200, { "content-type": "application/manifest+json; charset=utf-8", "cache-control": "public, max-age=3600" }); return res.end(JSON.stringify({ id: "/", screenshots: [{ src: "/d/appli-accueil-929110ec26.webp", sizes: "540x960", type: "image/webp", form_factor: "narrow", label: "L'accueil : tous les jeux et le champion du moment" }, { src: "/d/appli-motdujour-7535896bbc.webp", sizes: "540x960", type: "image/webp", form_factor: "narrow", label: "Le Mot du jour : 6 essais pour trouver le mot" }, { src: "/d/appli-fleches-a6b3bf3ede.webp", sizes: "540x960", type: "image/webp", form_factor: "narrow", label: "Les Mots fléchés, seul ou à plusieurs" }, { src: "/d/appli-magnetico-1aebc20b9b.webp", sizes: "540x960", type: "image/webp", form_factor: "narrow", label: "Magnético : attrape les syllabes dans l'ordre" }, { src: "/d/appli-meles-ff75f02086.webp", sizes: "540x960", type: "image/webp", form_factor: "narrow", label: "Les Mots mêlés : retrouve les mots cachés" }], display_override: ["standalone"], launch_handler: { client_mode: "navigate-existing" }, name: "Motipop — jeux de mots entre amis", short_name: "Motipop", description: "10 jeux de mots en solo ou entre amis : Mot du jour, Rébus Pop, Cascade, Mot libre, Magnético, Mots fléchés, Mots mêlés, Tranche-mots, Vrai ou faux, Bombe à mots.", lang: "fr", dir: "ltr", start_url: "/appli", scope: "/", display: "standalone", orientation: "portrait", background_color: "#24113d", theme_color: "#24113d", categories: ["games", "education"], icons: [{ src: "/motipop-app-192.png", sizes: "192x192", type: "image/png", purpose: "any" }, { src: "/motipop-app-512.png", sizes: "512x512", type: "image/png", purpose: "any" }, { src: "/motipop-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }], shortcuts: [{ name: "Mot du jour", url: "/appli#motdujour", icons: [{ src: "/motipop-app-192.png", sizes: "192x192" }] }, { name: "Mot libre", url: "/appli#motlibre", icons: [{ src: "/motipop-app-192.png", sizes: "192x192" }] }] })); }
  if (/^\/motipop-(app-192|app-512|maskable-512)\.png$/.test(url.pathname)) { res.writeHead(200, { "content-type": "image/png", "cache-control": "public, max-age=86400" }); return res.end(fs.readFileSync(path.join(__dirname, "public", "d", url.pathname.slice(1)))); }
  // application installée (et future appli Android) : service worker minimal = écran « hors connexion » aux couleurs de Motipop
  if (url.pathname === "/sw.js") { res.writeHead(200, { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-cache", "service-worker-allowed": "/" }); return res.end(SW_JS); }
  if (url.pathname === "/hors-ligne") { res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" }); return res.end(OFFLINE_HTML); }
  // lien entre l'appli Android (TWA) et le site : contenu fourni par PWABuilder/Bubblewrap, collé dans la variable ASSETLINKS_JSON sur Render
  if (url.pathname === "/.well-known/assetlinks.json") { const a = (process.env.ASSETLINKS_JSON || "").trim(); if (!a) { res.writeHead(404, { "content-type": "application/json" }); return res.end("[]"); } res.writeHead(200, { "content-type": "application/json", "cache-control": "public, max-age=3600" }); return res.end(a); }
  if (url.pathname === "/motipop-192.png") { res.writeHead(200, { "content-type": "image/png", "cache-control": "public, max-age=86400" }); return res.end(fs.readFileSync(path.join(__dirname, "public", "d", "motipop-192.png"))); }
  if (url.pathname === "/apple-touch-icon.png" || url.pathname === "/motipop-512.png") { const f = url.pathname === "/motipop-512.png" ? "motipop-512.png" : "motipop-180.png"; res.writeHead(200, { "content-type": "image/png", "cache-control": "public, max-age=86400" }); return res.end(fs.readFileSync(path.join(__dirname, "public", "d", f))); }
  // 29/11 : l'appli du Play Store (design de l'appli Reddit). Une fois ouverte, l'appareil reste « en mode appli » : l'accueil du site
  // (et celui d'un salon) renvoie vers elle, pour que le bouton Accueil des jeux y ramène. /?site=1 rend le site normal.
  if (url.pathname === "/serpent") { res.writeHead(301, { Location: "/appli" }); return res.end(); }   // 05/12 : Serpent des mots supprimé
  if (url.pathname === "/tranche" || url.pathname === "/vraifaux" || url.pathname === "/cascade" || url.pathname === "/rebus-pop" || url.pathname === "/libere-pop" || url.pathname === "/la-ronde" || url.pathname === "/bille-pop") return sendPage(req, res, path.join(__dirname, "public", url.pathname.slice(1) + ".html"));
  // 12/12 : overlay des lives Twitch, chargé par OBS (pas compté dans les visites)
  if (url.pathname === "/live" || url.pathname === "/live-suivi") { let p; try { p = page(path.join(__dirname, "public", url.pathname.slice(1) + ".html"), true); } catch (e) { res.writeHead(500); return res.end("Page manquante"); } return sendBody(req, res, p, "text/html; charset=utf-8", "no-cache"); }
  if (url.pathname === "/appli" || url.pathname === "/appli/") { res.setHeader("Set-Cookie", "mp_appli=1; Path=/; Max-Age=31536000; SameSite=Lax"); statAdd("appli:ouverture"); return sendPage(req, res, path.join(__dirname, "public", "appli.html")); }
  if ((url.pathname === "/" || /^\/[A-Za-z0-9]{5}\/?$/.test(url.pathname)) && req.method === "GET") {
    if (url.searchParams.get("site") === "1") res.setHeader("Set-Cookie", "mp_appli=; Path=/; Max-Age=0; SameSite=Lax");
    else if (cookieOf(req, "mp_appli") === "1" && !/[?&]join=/.test(url.search)) { const c = url.pathname.replace(/\//g, ""); res.writeHead(302, { location: "/appli" + (c ? "?salon=" + c : ""), "cache-control": "no-store" }); return res.end(); }
  }
  if (url.pathname === "/" || /^\/[A-Za-z0-9]{5}\/?$/.test(url.pathname)) {
    // anciens liens d'invitation vers une partie de mots fléchés : on garde le chemin du jeu
    if (/[?&]join=/.test(url.search) && !/[?&]join=1\b/.test(url.search) && url.pathname !== "/") { res.writeHead(302, { location: url.pathname.replace(/\/$/, "") + "/fleches" + url.search }); return res.end(); }
    return sendPage(req, res, HOME);
  }
  res.writeHead(404, { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache" });
  res.end(NOTFOUND_HTML);
}
const RT = require("./appli_rt")({ getPlayer, tokOk, normPseudo, PSEUDO_RE, isGuest, getAcc, addPoints, journal, savePlayer, statAdd, DAYKEY,
  redis, REDIS, prevenir: (nom, msg) => PUSH.joueur(nom, msg).catch(() => 0),
  creeCourse: name => { const c = { code: courseCode(), w: mlpNew(), p: { [name]: mlpPlayer(null) }, order: [name], go: null, at: Date.now(), pub: false, win: null, id: crypto.randomBytes(6).toString("hex") }; c.p[name].w = c.w; COURSES.set(c.code, c); return c.code; }, send, bombe: { syl: bmSyl, mot: bmMot, ex: bmEx } });
const LOBBY = require("./lobby")({ send, getPlayer, tokOk, normPseudo, PSEUDO_RE, accs, getAcc, saveAcc, redis, REDIS, CAT });
const wss = new WebSocketServer({ server, path: "/ws", maxPayload: MAX_DOC + 4096 });
// garde-fous (test de charge du 2/11/2026) : connexions par adresse, total, et débit de messages par connexion
const WS_PER_IP = 24, WS_TOTAL = 4000, MSG_RATE = 25, MSG_BURST = 80;
const wsByIp = new Map();
// 26/11 : diagnostic public sans données personnelles (/healthz?ws=1) : connexions, refus, erreurs de traitement, salon d'attente
const wsDiag = { refus: 0, err: [], rej: [], fin: [], inst: crypto.randomUUID().slice(0, 6), boot: new Date().toISOString() };
wss.on("connection", (ws, req) => {
  ws.pid = crypto.randomUUID(); ws.isAlive = true; ws.ip = clientIp(req);
  const n = (wsByIp.get(ws.ip) || 0) + 1;
  if (n > WS_PER_IP || wss.clients.size > WS_TOTAL) { wsDiag.refus++; if (process.env.WSDBG) console.log("refus connexion", ws.ip, n); try { ws.close(1013, "Trop de connexions"); } catch {} return; }
  wsByIp.set(ws.ip, n); ws.counted = true;
  ws.tok = MSG_BURST; ws.tokAt = Date.now(); ws.drop = 0;
  ws.on("pong", () => (ws.isAlive = true));
  ws.on("message", raw => {
    const now = Date.now(); ws.tok = Math.min(MSG_BURST, ws.tok + (now - ws.tokAt) * MSG_RATE / 1000); ws.tokAt = now;
    if (ws.tok < 1) { if (process.env.WSDBG && !ws.drop) console.log("débit dépassé", ws.ip, ws.user); if (++ws.drop > 400) { try { ws.close(1008, "Trop de messages"); } catch {} } return; }   // rafale : messages ignorés, puis connexion coupée
    ws.tok -= 1; if (ws.drop) ws.drop = Math.max(0, ws.drop - 1);
    if (ws.busy > 200) return;                                       // file d'attente pleine : on n'empile pas sans fin
    let m; try { m = JSON.parse(raw); } catch { return; }
    ws.busy = (ws.busy || 0) + 1; (ws.log = ws.log || []).push({ t: String(m && m.t).slice(0, 12), at: now }); if (ws.log.length > 12) ws.log.shift();
    ws.q = (ws.q || Promise.resolve()).then(() => { ws.cur = { t: String(m && m.t).slice(0, 12), at: Date.now() }; return handle(ws, m); }).catch(e => { console.error(e); wsDiag.err.unshift({ t: new Date().toISOString(), m: String(m && m.t), e: String(e && e.message || e).slice(0, 160) }); wsDiag.err.length = Math.min(wsDiag.err.length, 15); }).finally(() => { ws.busy--; ws.cur = null; });
  });
  ws.on("close", (code) => { if (ws.room && !ws.solo) { wsDiag.fin.unshift({ t: new Date().toISOString().slice(11, 19), code, duree: Math.round((Date.now() - (ws.joinAt || Date.now())) / 1000) + " s", derniers: (ws.log || []).slice(-5).map(x => x.t) }); wsDiag.fin.length = Math.min(wsDiag.fin.length, 30); }
    if (ws.counted) { ws.counted = false; const k = (wsByIp.get(ws.ip) || 1) - 1; if (k > 0) wsByIp.set(ws.ip, k); else wsByIp.delete(ws.ip); } LOBBY.gone(ws); const s = ws.room && salons.get(ws.room); if (s) { s.sockets.delete(ws); broadcastPeers(s); if (ws.solo && !s.sockets.size) salons.delete(ws.room); } });
  send(ws, { t: "hello", id: ws.pid });
});
setInterval(() => {
  for (const ws of wss.clients) { if (!ws.isAlive) { ws.terminate(); continue; } ws.isAlive = false; ws.ping(); }
  const now = Date.now();
  for (const [code, s] of salons) if (!s.sockets.size && now - s.touched > 30 * 24 * 3600e3) { salons.delete(code); scheduleSave(); }
  LOBBY.prune(salons);
}, 30000);
// ---------- remise à zéro demandée par Juvenal (1/11/2026) : comptes, salons, classement ----------
// Rien n'est effacé : chaque clé est renommée en arch1:<clé> (récupérable). Ne s'exécute qu'une fois (clé reset:arch1).
const RESET_TAG = "arch1";
async function resetOnce() {
  const files = ["players.json", "access.json", "salons.json"].map(f => path.join(DATA_DIR, f));
  const wipeMem = () => { players.clear(); accs.clear(); codeIdx.clear(); salons.clear(); rankMem.clear(); };
  if (!REDIS) {
    const flag = path.join(DATA_DIR, "reset-" + RESET_TAG);
    if (fs.existsSync(flag)) return;
    for (const f of files) try { if (fs.existsSync(f)) fs.renameSync(f, f + "." + RESET_TAG); } catch {}
    wipeMem(); try { fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(flag, String(Date.now())); } catch {}
    console.log("Remise à zéro faite (fichiers archivés)"); return;
  }
  try {
    if (await redis(["EXISTS", "reset:" + RESET_TAG])) return;
    let n = 0;
    for (const pat of ["pl:*", "sa:*", "sc:*", "salon:*"]) {
      let cur = "0";
      do { const r = await redis(["SCAN", cur, "MATCH", pat, "COUNT", "200"]); cur = String(r[0]);
        for (const k of r[1] || []) { await redis(["RENAME", k, RESET_TAG + ":" + k]); n++; } } while (cur !== "0");
    }
    if (await redis(["EXISTS", "rank"])) { await redis(["RENAME", "rank", RESET_TAG + ":rank"]); n++; }
    await redis(["SET", "reset:" + RESET_TAG, String(Date.now())]);
    for (const f of files) try { if (fs.existsSync(f)) fs.renameSync(f, f + "." + RESET_TAG); } catch {}
    wipeMem();
    console.log("Remise à zéro faite : " + n + " clés archivées sous " + RESET_TAG + ":");
  } catch (e) { console.error("Remise à zéro impossible :", e.message); }
}
// une erreur imprévue dans un salon ne doit pas arrêter tout le site (les autres parties continuent) : on la note dans le journal
process.on("uncaughtException", e => console.error("Erreur imprévue (le serveur continue) :", e && e.stack || e));
process.on("unhandledRejection", e => console.error("Promesse rejetée (le serveur continue) :", e && e.stack || e));
// port déjà pris ou autre erreur d'écoute : on s'arrête net (sinon le processus resterait vivant sans servir, à cause du filet uncaughtException)
server.on("error", e => { console.error("Écoute impossible :", e.message); process.exit(1); });
// 19/12 : tables de Bombe à mots (familles, syllabes) préparées AVANT d'ouvrir le serveur : calculées à la première partie, elles
// figeaient toutes les parties en cours (0,6 s ici, plusieurs secondes sur Render). Render garde l'ancienne version en ligne pendant ce temps.
try { const t = Date.now(); bmLem(); bmSyllabes(); console.log("Bombe à mots prête en " + (Date.now() - t) + " ms"); } catch (e) { console.error("Bombe à mots :", e.message); }
Promise.all([backupReady, resetOnce()]).then(() => server.listen(PORT, () => console.log("Motipop en ligne sur http://localhost:" + PORT + (REDIS ? " (stockage Redis actif)" : ""))));
