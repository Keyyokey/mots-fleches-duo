// 29/12 : live, chats TikTok et Twitch lus ensemble (faux chats)
const { chromium } = require(process.env.PW), { WebSocketServer } = require("ws"), U = process.env.URL_SITE || "http://localhost:3999";
let ko = 0; const ok = (c, m) => { console.log((c ? "✅ " : "❌ ") + m); if (!c) ko++; }, Z = s => new Promise(r => setTimeout(r, s * 1000));
(async () => {
  const tt = new WebSocketServer({ port: 21298 }), tw = new WebSocketServer({ port: 21297 }); let salon = "", pong = 0;
  tw.on("connection", c => c.on("message", d => { d = String(d); if (/^JOIN #/.test(d)) { salon = d.slice(6); c.send(":justinfan1.tmi.twitch.tv 366 justinfan1 #" + salon + " :End of /NAMES list\r\n"); } if (/^PONG/.test(d)) pong++; }));
  const T = (id, nom, t) => { for (const c of tt.clients) c.send(JSON.stringify({ event: "chat", data: { uniqueId: id, nickname: nom, comment: t } })); };
  const W = (id, nom, t) => { for (const c of tw.clients) c.send(`@badges=;display-name=${nom} :${id}!${id}@${id}.tmi.twitch.tv PRIVMSG #${salon} :${t}\r\n`); };
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM }), cx = await b.newContext({ viewport: { width: 608, height: 1080 } }), p = await cx.newPage(); p.on("pageerror", e => { console.log("ERR", e.message); ko++; });
  const base = U + "/live?tiktok=cheetah_lom&ws=ws://localhost:21298/&wst=ws://localhost:21297/";
  await p.goto(base, { waitUntil: "domcontentloaded" }); await Z(3);
  ok(tt.clients.size === 1 && tw.clients.size === 1 && salon === "keyyokey", "les deux chats sont reliés d'office, chaîne " + salon);
  const t0 = Date.now(), qui = m => p.evaluate(([m, t]) => window.MOTQUI(m, t), [m, t0]);
  W("lea", "Léa_TW", "je dis maison"); await Z(.3); T("max", "Max", "MAISON"); T("zoe", "Zoé", "jardin"); await Z(.3); W("lea", "Léa_TW", "jardin"); W("keyyokey", "Keyyokey", "secret"); T("lea", "Lea TikTok", "coucou"); await Z(.4);
  ok(await qui("MAISON") === "Léa_TW", "Twitch écrit en premier : pseudo Twitch"); ok(await qui("JARDIN") === "Zoé", "TikTok écrit en premier : pseudo TikTok"); ok(await qui("SECRET") === "", "l'animateur sur Twitch n'est pas compté");
  const l = await p.evaluate(() => window.__live.journal().l); ok(l.length === 6 && l.filter(e => e[4] === "Twitch").length === 2 && new Set(l.filter(e => e[2]).map(e => e[2])).size === 4, "journal : plateforme notée, même pseudo sur les deux chats = deux personnes");
  for (const c of tw.clients) c.send("PING :tmi.twitch.tv\r\n"); await Z(.3); ok(pong === 1, "réponse au contrôle de Twitch");
  const s = await cx.newPage(); await s.goto(U + "/live-suivi", { waitUntil: "domcontentloaded" }); await Z(6); ok(/TikTok et Twitch/.test(await s.locator("#lien").textContent()), "suivi : les deux chats affichés"); await s.close();
  for (const c of tw.clients) c.terminate(); await Z(.5); T("max", "Max", "bateau"); await Z(.4); ok(await qui("BATEAU") === "Max", "Twitch coupé : TikTok continue"); await Z(3); ok(tw.clients.size === 1, "Twitch se rebranche tout seul");
  for (const [q, n] of [["&twitch=0", 0], ["&twitch=autre", 1]]) { await p.goto(base + q, { waitUntil: "domcontentloaded" }); await Z(2.5); ok(tw.clients.size === n && (!n || salon === "autre"), q); }
  await p.goto(U + "/live?chaine=solo&wst=ws://localhost:21297/", { waitUntil: "domcontentloaded" }); await Z(2.5); ok(salon === "solo" && await p.locator("#etat2.ok, #etat.ok").count() > 0, "Twitch seul marche comme avant");
  await b.close(); tt.close(); tw.close(); process.exit(ko ? 1 : 0);
})();
