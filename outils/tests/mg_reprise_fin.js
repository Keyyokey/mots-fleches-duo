// 15/12 (audit Magnético) : une partie seule fermée sur le résultat du 10e mot (avant « Voir mon résultat ») doit reprendre
// sur l'écran de fin, avec son score et son niveau. Avant la correction, « Reprendre » lançait une nouvelle partie en Normal
// et le score de la partie terminée était perdu.
const { chromium } = require(process.env.PW || "playwright");
const U = process.env.U || "http://localhost:3999";
let n = 0, ko = 0; const ok = (c, m) => { n++; if (!c) ko++; console.log((c ? "✅ " : "❌ ") + m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROMIUM || "/opt/pw-browsers/chromium" }); const errs = [];
  const c = await br.newContext({ viewport: { width: 393, height: 740 }, isMobile: true, hasTouch: true });
  await c.addInitScript(() => { try { localStorage.setItem("mp-tuto", "1"); } catch (e) {} });
  const p = await c.newPage(); p.on("pageerror", e => errs.push(e.message)); await p.route(/fonts\./, r => r.abort());
  await p.goto(U + "/appli"); await sleep(1500);
  await p.click("#jeux [data-j=mg]"); await sleep(300); await p.click("#fjNiv button[data-v=facile]"); await p.click("#fjSeul"); await sleep(1500);
  ok(/Mot 1\/10/.test(await p.textContent("#mgNum")), "partie seule lancée en Facile");
  // la sauvegarde telle que resultat() la laisse après le 10e mot : P.i = 10, partie pas encore « finie »
  await p.evaluate(() => { const g = JSON.parse(localStorage.getItem("mp-mg-partie")); g.i = g.mots.length; g.score = 321; g.trouves = 7;
    g.bilan = g.mots.map((m, k) => ({ mot: m.s.join(""), ok: k < 7, pts: 10, part: 0 })); localStorage.setItem("mp-mg-partie", JSON.stringify(g)); });
  await p.goto(U + "/mentions-legales"); await p.goto(U + "/appli"); await sleep(1500);
  if (await p.isVisible("#fenQuit")) { await p.click("#fqAccueil"); await sleep(300); }
  await p.click("#jeux [data-j=mg]"); await sleep(400);
  ok(await p.isVisible("#fjReprendre"), "« Reprendre » est proposé");
  await p.click("#fjReprendre"); await sleep(1800);
  ok(await p.isVisible("#fin"), "Reprendre ouvre l'écran de fin de la partie terminée");
  ok(/321/.test(await p.textContent("#finS").catch(() => "")), "le score de la partie (321) est gardé");
  ok(/7 mots trouvés sur 10/.test(await p.textContent("#finN").catch(() => "")), "le bilan (7 mots sur 10) est gardé");
  ok(!(await p.evaluate(() => localStorage.getItem("mp-mg-partie"))), "la sauvegarde est effacée après l'écran de fin");
  await p.click("#finRejouer").catch(() => {}); await sleep(1500);
  ok(/Mot 1\/10/.test(await p.textContent("#mgNum").catch(() => "")) && /Facile/.test(await p.textContent("#jeuS").catch(() => "")), "Rejouer relance une partie au même niveau (Facile)");
  ok(!errs.length, "aucune erreur JavaScript" + (errs.length ? " : " + errs.join(" | ") : ""));
  await br.close(); console.log(ko ? ko + " échec(s) sur " + n : "Tout est bon (" + n + ")"); process.exit(ko ? 1 : 0);
})();
