// 28/12 : suivi du live, « J'aime et mise en avant » — calcul des essais, verdict, bouton, moment choisi au hasard
const { chromium } = require(process.env.PW), U = process.env.URL_SITE || "http://localhost:3999";
let ko = 0; const ok = (c, m) => { console.log((c ? "✅ " : "❌ ") + m); if (!c) ko++; };
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM }), c = await b.newContext({ viewport: { width: 900, height: 1000 } }), p = await c.newPage(); p.on("pageerror", e => { console.log("ERR", e.message); ko++; });
  await p.goto(U + "/live-suivi#h=2026-12-19T19:57,111,1519,60,24,1330,5564;2026-12-24T23:00,103,1447,180,,1211,2044"); await p.waitForTimeout(500);
  // calcul : un live qui baisse tout seul de 0,2 arrivée par minute ; 6 demandes, avec ou sans vrai effet
  const V = eff => p.evaluate(eff => { const m0 = 30000000, ap = [15, 30, 45, 60, 75, 90].map(i => (m0 + i) * 60e3 + 5000), T = Array.from({ length: 110 }, (_, i) => { const a = [15, 30, 45, 60, 75, 90].some(k => i > k && i <= k + 5); return { t: m0 + i, like: a ? 200 : 20 + i % 3, arr: 40 - .2 * i + (i * 7 % 5) * .4 + (a ? eff : 0) }; }); const e = LIVE_ESSAIS.essais(T, ap); return { n: e.length, ...LIVE_ESSAIS.verdict(e) }; }, eff);
  let v = await V(0); ok(v.n === 6 && /Pas d'effet/.test(v.t), "aucun effet : " + v.t);
  v = await V(6); ok(/^Oui/.test(v.t) && v.m > 4.5 && v.m < 7.5, "effet de +6 retrouvé : " + v.t);
  v = await V(-6); ok(/^Non/.test(v.t), "effet inverse : " + v.t);
  // live en cours, simulé dans le navigateur
  await p.evaluate(() => { const n = Date.now(), m = Math.floor(n / 60e3), M = {}, l = []; for (let i = 40; i >= 0; i--) { M[m - i] = { j: "Mot libre", spec: 60 - i, like: i <= 20 && i > 15 ? 250 : 30, arr: 14 + (i % 4), vu: 1 }; l.push([(m - i) * 60e3 + 1000, "Mot libre", i % 9 + 1, "MOT"]); } localStorage.setItem("mp-live-journal", JSON.stringify({ t0: n - 41 * 60e3, maj: n, nv: 9, l, m: M })); localStorage.setItem("mp-live-lien", JSON.stringify({ t: n + 15e3, ok: true, jeu: "Mot libre" })); localStorage.setItem("mp-live-appels", JSON.stringify([(m - 20) * 60e3 + 2000])); localStorage.setItem("mp-live-plan", JSON.stringify({ id: (m - 40) * 60e3, t: n - 5000 })); });
  await p.waitForTimeout(2600);
  ok(await p.locator("#ap.la").count() === 1 && /maintenant/.test(await p.textContent("#apT")), "le moment choisi s'allume");
  ok(/1 essai sur 6/.test(await p.textContent("#ver")) && await p.locator("#te tr").count() === 2, "l'essai passé est mesuré");
  ok(await p.locator("#g3 path").count() > 20 && await p.locator("#g4 path").count() > 20, "deux graphiques");
  await p.screenshot({ path: "/tmp/su1.png", fullPage: true });
  await p.click("#apB"); await p.waitForTimeout(300); ok(/noté/.test(await p.textContent("#apT")) && await p.evaluate(() => JSON.parse(localStorage.getItem("mp-live-appels")).length) === 2, "la demande est notée");
  await p.click("#apB"); ok(await p.evaluate(() => JSON.parse(localStorage.getItem("mp-live-appels")).length) === 2, "double clic : une seule demande");
  await p.click("#apX"); await p.waitForTimeout(200); ok(await p.evaluate(() => JSON.parse(localStorage.getItem("mp-live-appels")).length) === 1 && await p.locator("#ap.la").count() === 1, "annuler");
  ok(/50/.test(await p.textContent("#tl")) && await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "anciens lives avec j'aime et arrivées, rien ne dépasse");
  await b.close(); process.exit(ko ? 1 : 0);
})();
