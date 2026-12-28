// 28/12 : live, « Trouvé par … » : le premier spectateur qui a écrit le mot, pas celui d'après ni celui d'avant le mot
const { chromium } = require(process.env.PW), { WebSocketServer } = require("ws"), ML = require("../../motlibre")({ KEY: process.env.ML_KEY || "test1234567890abcdef" }), U = process.env.URL_SITE || "http://localhost:3999";
let ko = 0; const ok = (c, m) => { console.log((c ? "✅ " : "❌ ") + m); if (!c) ko++; }, Z = s => new Promise(r => setTimeout(r, s * 1000));
(async () => {
  const wss = new WebSocketServer({ port: 21299 }), dit = (id, nom, t) => { for (const c of wss.clients) c.send(JSON.stringify({ event: "chat", data: { uniqueId: id, nickname: nom, comment: t } })); };
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM }), p = await b.newPage({ viewport: { width: 608, height: 1080 } }); p.on("pageerror", e => { console.log("ERR", e.message); ko++; });
  await p.addInitScript(() => { localStorage.setItem("mp-tuto", "1"); localStorage.setItem("mp-inst-vu", String(Date.now())); });
  let tok; p.on("response", async r => { if (/api\/p\/mlp/.test(r.url())) try { const j = await r.json(); if (j.tok) tok = j.tok; } catch (e) {} });
  await p.goto(U + "/live?tiktok=essai&ws=ws://localhost:21299/", { waitUntil: "domcontentloaded" }); await Z(4); ok(wss.clients.size === 1, "page reliée au faux chat"); ok(!await p.locator("#ligne").isVisible(), "pas de barre de chat");
  const f = p.frames().find(x => /appli/.test(x.url())); await f.getByText("Mot libre", { exact: true }).first().click(); await Z(1); if (await f.locator("#fjSeul").isVisible()) await f.locator("#fjSeul").click(); await Z(2);
  const s = () => { const x = ML.peek ? ML.peek(tok) : ML.open(tok); return { w: x.w[x.e], tous: x.w }; }, tape = async w => { await f.locator("#clavier").evaluate(() => 0); for (const c of w.slice(1)) await f.locator("#clavier button", { hasText: new RegExp("^" + c + "$") }).click(); await f.locator("#clavier .ok-k").click(); await Z(w.length * .14 + 1.6); };
  const { w, tous } = s();
  dit("a", "Paul", "bonjour"); dit("lina", "Lina 🌸", "je dis " + w.toLowerCase() + " !"); await Z(.3); dit("max", "Max", w); dit("zoe", "Zoé", tous[1]); await Z(.5);   // Zoé écrit le mot suivant trop tôt
  await tape(w); ok(await f.locator(".lv-qui b").textContent() === "Lina 🌸", "le premier qui l'a écrit est affiché"); await Z(.6); await p.screenshot({ path: "/tmp/qui1.png" });
  await Z(6); const w2 = s().w; ok(w2 === tous[1] && await f.locator("#entre").isHidden(), "le mot suivant arrive tout seul"); await tape(w2); ok(await f.locator(".lv-qui").count() === 0 && await f.locator("#entre").isVisible(), "écrit avant que le mot soit là : personne n'est cité");
  await Z(4); const w3 = s().w; dit("long", "Un-pseudo-vraiment-tres-long-avec-<b>balise</b>", w3.split("").join(" ")); await Z(.4); await tape(w3); const n = await f.locator(".lv-qui b").textContent(); ok([...n].length <= 22 && n.startsWith("Un-pseudo"), "mot épelé reconnu, pseudo long coupé : " + n);
  ok(await f.evaluate(() => { const r = document.querySelector(".lv-qui b").getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; }), "rien ne dépasse"); await p.screenshot({ path: "/tmp/qui2.png" });
  // duel : le bandeau, avec un vrai adversaire
  await Z(6); const post = (x, o) => fetch(U + "/api/p/" + x, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(o) }).then(r => r.json()), al = () => Math.random() * 9e4 + 1e4 | 0;
  const A = await post("create", { name: "QA" + al(), pin: "1234" }), B = await post("create", { name: "QB" + al(), pin: "1234" }), c = await post("mlp", { name: B.name, token: B.token, op: "cnew" });
  await f.evaluate(x => localStorage.setItem("fl-me", JSON.stringify(x)), { name: A.name, token: A.token }); await f.evaluate(h => { location.hash = h; location.reload(); }, "course/" + c.code); await Z(9);
  const L = await f.locator("#enCours .c").count(), pr = (await f.locator("#enCours .c").first().textContent()).trim(); ok(L === 4 && pr === c.moi.premiere, "le duel commence dans la page du live");
  // l'adversaire cherche le mot par élimination, puis un spectateur l'écrit et l'animateur le joue
  let cand = ML.courants()["4"].n.filter(m => m[0] === pr), mot = ""; for (let k = 0; k < 6 && cand.length && !mot; k++) { const g = cand[0], r = await post("mlp", { name: B.name, token: B.token, op: "cessai", code: c.code, g }); if (r.trouve) mot = g; else { const col = JSON.stringify((r.last || r.moi.essais[r.moi.essais.length - 1]).c); cand = cand.filter(x => x !== g && JSON.stringify(ML.colors(g, x)) === col); } }
  if (!mot) console.log("ℹ️ duel : mot non trouvé par élimination, bandeau non vérifié");
  else { dit("k", "Kaina971", mot); await Z(.4); await tape(mot); ok(await f.locator("#lvBan").isVisible() && /Kaina971/.test(await f.locator("#lvBan").textContent()), "duel : bandeau avec le pseudo"); ok(await f.evaluate(() => document.querySelector("#lvBan").getBoundingClientRect().bottom <= document.querySelector("#grille").getBoundingClientRect().top + 2), "il ne cache pas la grille"); await Z(.6); await p.screenshot({ path: "/tmp/qui3.png" }); await Z(5); ok(!await f.locator("#lvBan").isVisible(), "le bandeau s'en va"); }
  await b.close(); wss.close(); process.exit(ko ? 1 : 0);
})();
