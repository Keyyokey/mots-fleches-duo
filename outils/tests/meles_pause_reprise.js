// 12/12 (audit) : Mots mêlés seul — on met en pause, on actualise la page, on reprend.
// Avant : la sauvegarde gardait « en pause » ; après « Reprendre le jeu », le chrono restait figé (ou négatif)
// et le temps passé en pause était compté.
const { chromium } = require(process.env.PW || "playwright");
const U = process.env.U || "http://localhost:3999";
let n = 0, ko = 0; const ok = (c, m) => { n++; if (!c) ko++; console.log((c ? "✅ " : "❌ ") + m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function api(route, body) { const r = await fetch(U + "/api/p/" + route, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); return r.json(); }
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROMIUM || "/opt/pw-browsers/chromium" }); const errs = [];
  const c = await br.newContext({ viewport: { width: 390, height: 844 } }); const p = await c.newPage(); p.on("pageerror", e => errs.push(e.message));
  await p.route(/fonts\./, x => x.abort());
  const C3 = await api("create", { name: ("P" + Math.floor(Math.random() * 90000 + 10000)).slice(0, 7), pin: "2468" });
  await p.goto(U + "/mentions-legales"); await p.evaluate(m => localStorage.setItem("fl-me", JSON.stringify(m)), { name: C3.name, token: C3.token });
  await p.goto(U + "/appli"); await sleep(1200);
  await p.click("#jeux [data-j=mm]"); await sleep(300); await p.click("#fjNiv button[data-v=facile]"); await p.click("#fjSeul"); await sleep(1200);
  const lit = async () => { const t = (await p.textContent("#mmTemps").catch(() => "")) || ""; const m = t.match(/(-?\d+):(-?\d\d)/); return m ? +m[1] * 60 + +m[2] : null; };
  await sleep(3000); const avant = await lit();
  await p.goBack().catch(() => {}); await sleep(500); await p.click("#fqPause"); await sleep(200);
  ok(await p.isVisible("#fenPause"), "écran de pause");
  await sleep(7000);   // la sauvegarde se fait toutes les 5 s
  await p.reload(); await sleep(1800);
  ok(await p.isVisible("#fqReprendre"), "après actualisation : « Reprendre le jeu » proposé");
  await p.click("#fqReprendre"); await sleep(1500);
  const v1 = await lit(); await sleep(3000); const v2 = await lit();
  ok(v1 !== null && v1 >= avant - 1 && v1 <= avant + 3, "le chrono repart d'où il était (" + avant + " s avant la pause, " + v1 + " s à la reprise)");
  ok(v2 - v1 >= 2 && v2 - v1 <= 4, "le chrono avance de nouveau (" + v1 + " → " + v2 + " s en 3 s)");
  ok(!errs.length, "aucune erreur JavaScript" + (errs.length ? " : " + errs[0] : ""));
  await br.close(); console.log(ko ? "❌ " + ko + "/" + n + " en échec" : "✅ " + n + "/" + n); process.exit(ko ? 1 : 0);
})().catch(e => { console.log("❌ " + e.message); process.exit(1); });
