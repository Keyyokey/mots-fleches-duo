// 12/12 : Tranche-mots — quand le mot est un objet (GATEAU…), son émoji est parfois lancé avec les syllabes : il tourne sur lui-même
// et le trancher coûte une vie
const { chromium } = require(process.env.PW || "playwright");
const U = process.env.U || "http://localhost:3999";
let n = 0, ko = 0; const ok = (c, m) => { n++; if (!c) ko++; console.log((c ? "✅ " : "❌ ") + m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROMIUM || "/opt/pw-browsers/chromium" }); const errs = [];
  const c = await br.newContext({ viewport: { width: 390, height: 844 } });
  await c.addInitScript(() => { try { localStorage.setItem("mp-tuto", "1"); } catch (e) {} });
  const p = await c.newPage(); p.on("pageerror", e => errs.push(e.message));
  await p.goto(U + "/tranche"); await sleep(1200);
  const go = p.locator("[data-niv=normal], [data-v=normal]").first(); if (await go.count()) await go.click(); await sleep(300);
  const btn = p.locator("#go, .go, button:has-text('Jouer')").first(); if (await btn.count()) await btn.click(); await sleep(800);
  // on force un mot-objet pour le test
  await p.evaluate(() => { const G = window.__tm.etat(); G.mots.splice(G.i + 1, 0, { s: ["GA", "TEAU"], def: "Pâtisserie d'anniversaire" }); G.bulles.forEach(b => b.fuit = true); });
  let emo = null, rots = [];
  for (let essai = 0; essai < 8 && !emo; essai++) {
    await p.evaluate(() => { const G = window.__tm.etat(); G.i = G.mots.findIndex(m => m.s.join("") === "GATEAU") - 1; G.k = 0; });
    await p.evaluate(() => { const G = window.__tm.etat(); G.i = (G.i + 1) % G.mots.length; G.mot = G.mots[G.i]; G.emo = "🎂"; G.emoN = 0; G.emoT = G.t + 0.3; });
    for (let i = 0; i < 30; i++) { await sleep(120); const e = await p.evaluate(() => { const b = window.__tm.etat().bulles.find(x => x.emo && !x.mort); return b ? { e: b.emo, rot: b.rot } : null; }); if (e) { emo = e.e; rots.push(e.rot); if (rots.length > 4) break; } }
  }
  ok(emo === "🎂", "le gâteau est lancé avec les syllabes (" + emo + ")");
  ok(rots.length > 3 && Math.abs(rots[rots.length - 1] - rots[0]) > 0.3, "il tourne sur lui-même");
  const v0 = await p.evaluate(() => window.__tm.etat().vies);
  await p.evaluate(() => { const G = window.__tm.etat(), b = G.bulles.find(x => x.emo && !x.mort); const cv = document.querySelector("#cv"), r = cv.getBoundingClientRect();
    for (const t of ["pointerdown", "pointerup"]) cv.dispatchEvent(new PointerEvent(t, { clientX: r.left + b.x, clientY: r.top + b.y, bubbles: true, pointerId: 1 })); });
  await sleep(300);
  ok(await p.evaluate(() => window.__tm.etat().vies) === v0 - 1, "le trancher coûte une vie");
  ok(!errs.length, "aucune erreur JavaScript " + errs.join(" | "));
  console.log(n + " vérifications, " + ko + " en échec"); await br.close(); process.exit(ko ? 1 : 0);
})();
