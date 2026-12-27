// Chat du live Motipop : lit les commentaires du live TikTok et les donne à la page « Motipop live », sans TikFinity.
// Utilise tiktok-live-connector 2.6.0 (AGPL-3.0, github.com/zerodytrash/TikTok-Live-Connector), outil non officiel.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { WebSocketServer, WebSocket } from "ws";
import { TikTokLiveConnection, WebcastEvent, ControlEvent, UserOfflineError, SignatureRateLimitError } from "tiktok-live-connector";
const COMPTE = (process.argv[2] || "cheetah_lom").replace(/^@/, "").toLowerCase(), ESSAI = process.argv.includes("--essai"), PORT = 21214;
const heure = () => new Date().toLocaleTimeString("fr-FR"), JOURNAL = path.join(path.dirname(process.argv[1]), "chat-journal.txt"), LOG = [], dit = t => { LOG.push(heure() + "  " + t); LOG.splice(0, LOG.length - 30); console.log(heure() + "  " + t); try { fs.appendFileSync(JOURNAL, heure() + "  " + t + "\n"); } catch (e) {} }, attends = s => new Promise(r => setTimeout(r, s * 1000));
let relie = false, vus = 0, dernier = Date.now(); const CLIENTS = new Set();
const envoie = (event, data) => { const m = JSON.stringify({ event, data }); for (const c of CLIENTS) if (c.readyState === 1) c.send(m); };
const etat = v => { relie = v; if (!v) for (const c of CLIENTS) c.close(); };
// serveur local : seul ce PC, et seule la page Motipop, peuvent s'y brancher
const PERMIS = /^https?:\/\/((www\.)?motipop\.fr|localhost(:\d+)?|127\.0\.0\.1(:\d+)?)$/;
const srv = http.createServer((q, r) => { r.writeHead(200, { "content-type": "text/plain; charset=utf-8" }); r.end(relie ? "relié" : "en attente"); });
// 27/12 : /etat, pour l'alerte de la page de suivi (programme ouvert ? relié ?), répond même avant le live
const wss = new WebSocketServer({ server: srv, verifyClient: i => (relie || i.req.url === "/etat") && PERMIS.test(i.origin || "") });
wss.on("connection", (c, q) => { if (q.url === "/etat") { const f = () => c.readyState === 1 && c.send(JSON.stringify({ relie, vus, log: LOG })); f(); const h = setInterval(f, 5000); c.on("close", () => clearInterval(h)); c.on("error", () => {}); return; } CLIENTS.add(c); dit("La page Motipop live reçoit le chat."); c.on("close", () => CLIENTS.delete(c)); c.on("error", () => {}); });
wss.on("error", () => {}); srv.on("error", e => { dit(e.code === "EADDRINUSE" ? "Le chat est déjà ouvert dans une autre fenêtre. Celle-ci se ferme." : "Erreur : " + e.message); setTimeout(() => process.exit(0), 4000); });
srv.listen(PORT, "127.0.0.1", () => { try { fs.writeFileSync(JOURNAL, new Date().toLocaleString("fr-FR") + "\n"); } catch (e) {} console.log("\n  CHAT DU LIVE MOTIPOP (@" + COMPTE + ")\n  Laisse cette fenêtre ouverte pendant le live. Tu peux la réduire.\n"); ESSAI ? essai() : boucle(); });
const qui = u => u ? { uniqueId: u.displayId || u.uniqueId || u.id || "", nickname: u.nickname || "", isModerator: !!(u.userAttr && (u.userAttr.isAdmin || u.userAttr.isSuperAdmin)) } : {};
// une liaison : se termine quand le live s'arrête ou que la connexion se coupe
function ecoute(c) { return new Promise(fin => {
  let clos = false; const stop = r => { if (clos) return; clos = true; fin(r); }, sur = (e, f) => c.on(e, d => { try { f(d || {}); } catch (x) {} });
  sur(WebcastEvent.CHAT, d => { const u = qui(d.user); if (!u.uniqueId) return; if (d.userIdentity && d.userIdentity.isModeratorOfAnchor) u.isModerator = true; vus++; envoie("chat", { ...u, comment: d.content || d.comment || "" }); });
  sur(WebcastEvent.LIKE, d => envoie("like", { likeCount: Number(d.count || d.likeCount) || 1 }));
  sur(WebcastEvent.MEMBER, () => envoie("member", {})); sur(WebcastEvent.FOLLOW, () => envoie("follow", {})); sur(WebcastEvent.SHARE, () => envoie("share", {})); sur(WebcastEvent.GIFT, d => (d.repeatEnd === undefined || d.repeatEnd) && envoie("gift", {}));
  sur(WebcastEvent.ROOM_USER, d => envoie("roomUser", { viewerCount: Number(d.total || d.viewerCount) || 0 }));
  sur(WebcastEvent.STREAM_END, () => { envoie("streamEnd", {}); stop("fin"); }); sur(ControlEvent.DISCONNECTED, () => stop("coupure")); c.on(ControlEvent.ERROR, () => {});
}); }
// secours : si TikTok refuse la liaison directe et que TikFinity est ouvert, on passe par lui
const secours = () => new Promise(fin => { const w = new WebSocket("ws://127.0.0.1:21213/"); let ok = false; w.on("open", () => { ok = true; etat(true); dit("Chat reçu par TikFinity (secours)."); }); w.on("message", m => { for (const c of CLIENTS) if (c.readyState === 1) c.send(String(m)); }); w.on("error", () => {}); w.on("close", () => { if (ok) etat(false); fin(ok); }); });
async function boucle() {
  let rates = 0, attente = false;
  for (;;) {
    const c = new TikTokLiveConnection(COMPTE, { processInitialData: false }); let pause = 30;
    try { const suite = ecoute(c); await c.connect(); rates = 0; attente = false; vus = 0; etat(true); dit("CHAT RELIÉ au live de @" + COMPTE + ".");
      const r = await suite; etat(false); if (r === "fin") { dit("Live terminé : " + vus + " commentaires lus."); pause = 30; } else { dit("Coupure, je me rebranche…"); pause = 4; } try { await c.disconnect(); } catch (e) {} }
    catch (e) { etat(false); try { await c.disconnect(); } catch (x) {}
      if (e instanceof UserOfflineError || /offline|isn't online|not online/i.test(String(e && e.message))) { if (!attente) dit("Le live n'est pas encore lancé. Je me relie tout seul dès qu'il commence (30 secondes au plus)."); attente = true; pause = 25; }
      else { rates++; const limite = e instanceof SignatureRateLimitError; pause = limite ? Math.min(120, Math.max(20, e.retryAfter > 1000 ? e.retryAfter / 1000 : e.retryAfter || 60)) : Math.min(60, 10 * rates); dit((limite ? "Trop de connexions pour l'instant" : "Liaison refusée (" + String(e && e.message || e).split("\n")[0].slice(0, 160) + ")") + ". Nouvel essai dans " + Math.round(pause) + " s."); if (rates >= 2) { if (rates === 2) dit("Secours possible : ouvre TikFinity, je l'utiliserai."); if (await secours()) pause = 2; } } }
    await attends(pause);
  }
}
// essai sans live : de faux spectateurs, avec --essai
function essai() { etat(true); dit("ESSAI : faux spectateurs."); const N = ["LunaMots", "Kev_59", "MamieRose"], W = ["maison", "arbre", "jardin", "orange"]; setInterval(() => { const n = N[Math.random() * 3 | 0]; envoie("chat", { uniqueId: n.toLowerCase(), nickname: n, comment: W[Math.random() * 4 | 0] }); envoie("roomUser", { viewerCount: 42 }); envoie("like", { likeCount: 3 }); }, 1500); }
process.on("unhandledRejection", () => {}); process.on("uncaughtException", e => dit("Incident ignoré : " + e.message));
// 27/12 : lancé sans fenêtre (Juvenal l'avait fermée pendant un live) : il s'arrête seul après 6 heures sans live
setInterval(() => { if (relie) dernier = Date.now(); else if (Date.now() - dernier > 6 * 36e5) process.exit(0); }, 60e3);
