// 06/12 : Mots fléchés contre l'ordinateur — bouton dans la fenêtre du jeu, bande Toi / Ordinateur, mot faux refusé, mot juste pris,
// mot pris par l'ordinateur (en orange), pause pendant le menu, reprise après actualisation, fin de partie.
const { chromium } = require(process.env.PW || "playwright");
const U = process.env.U || "http://localhost:3999";
let n = 0, ko = 0; const ok = (c, m) => { n++; if (!c) ko++; console.log((c ? "✅ " : "❌ ") + m); };
const shot = (p, nm) => process.env.SHOTS ? p.screenshot({ path: process.env.SHOTS + "/" + nm + ".png" }) : null;
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROMIUM || "/opt/pw-browsers/chromium" }); const errs = [];
  const c = await br.newContext({ viewport: { width: 390, height: 844 } }); const p = await c.newPage(); p.on("pageerror", e => errs.push(e.message)); await p.route(/fonts\./, r => r.abort());
  // les coups de l'ordinateur (délais de plus de 10 s) sont réglés par le test : window.__botMs
  await p.addInitScript(() => { window.__botMs = 3600e3; const st = window.setTimeout; window.setTimeout = (f, ms, ...a) => st(f, ms > 10000 ? window.__botMs : ms, ...a); });
  await p.goto(U + "/appli#jeu/fl"); await sleep(2500);
  ok(await p.isVisible("#fjBot"), "fenêtre Mots fléchés : bouton « Jouer contre l'ordinateur »");
  await p.click("#fjBot"); await sleep(2500);
  ok(await p.isVisible("#jeuBande") && /Toi\s*0/.test(await p.textContent("#jeuBande")) && /Ordinateur\s*0/.test(await p.textContent("#jeuBande")), "bande Toi 0 / Ordinateur 0");
  ok(/contre l'ordinateur/.test(await p.textContent("#jeuS")), "sous-titre « contre l'ordinateur »");
  // la grille jouée et la solution du mot sélectionné (lues dans les données de la grille)
  const sol = () => p.evaluate(() => { const g = JSON.parse(localStorage.getItem("mp-fl-partie")), D = window.__GRIDS.find(x => x.id === g.id), F = window.FLECHES.lit(D);
    const ks = [...document.querySelectorAll(".fl-c.dans")].map(e => e.dataset.k), w = F.mots.find(m => m.cases.length === ks.length && m.cases.every(k => ks.includes(k)));
    return { lettres: w.cases.map(k => F.sol[k]).join(""), vides: w.cases.filter(k => !g.rempli[k]).length, n: F.mots.length }; });
  let s = await sol(); ok(s.lettres.length > 1, "mot sélectionné : " + s.lettres.length + " lettres");
  for (let i = 0; i < s.vides; i++) await p.click('#flClavier [data-k="' + (s.lettres[0] === "Q" ? "Z" : "Q") + '"]');
  await p.click('#flClavier [data-k="Enter"]'); await sleep(300);
  ok(/Raté/.test(await p.textContent("#flDef")), "mot faux : refusé, 1,5 s de pause");
  await sleep(1800);
  const g0 = await p.evaluate(() => JSON.parse(localStorage.getItem("mp-fl-partie")));
  const ksel = await p.$$eval(".fl-c.dans", x => x.map(e => e.dataset.k));
  for (const k of ksel) if (!g0.rempli[k]) { const i = ksel.indexOf(k); await p.click('.fl-c[data-k="' + k + '"]'); await p.click('#flClavier [data-k="' + s.lettres[i] + '"]'); }
  await p.click('.fl-c[data-k="' + ksel[0] + '"]').catch(() => {});
  const g1 = await p.evaluate(() => JSON.parse(localStorage.getItem("mp-fl-partie")));
  await p.click('#flClavier [data-k="Enter"]'); await sleep(600);
  let g = await p.evaluate(() => JSON.parse(localStorage.getItem("mp-fl-partie")));
  ok(g.mes === 1 && /Toi\s*1/.test(await p.textContent("#jeuBande")), "mot juste (" + s.lettres + ") : il est à toi, Toi 1");
  // le menu met l'ordinateur en pause ; en reprenant, il joue (délai raccourci)
  await p.click("#jeuRetour"); await sleep(400); ok(/en pause/.test(await p.textContent("#fqT")), "menu : le jeu est en pause");
  await p.evaluate(() => { window.__botMs = 400; }); await sleep(800);
  g = await p.evaluate(() => JSON.parse(localStorage.getItem("mp-fl-partie"))); ok(g.adv === 0, "pendant la pause, l'ordinateur ne joue pas");
  await p.click("#fqReprendre"); await sleep(1500);
  g = await p.evaluate(() => JSON.parse(localStorage.getItem("mp-fl-partie")));
  ok(g.adv >= 1 && /Ordinateur\s*[1-9]/.test(await p.textContent("#jeuBande")), "l'ordinateur prend un mot (Ordinateur " + g.adv + ")");
  const orange = await p.$$eval(".fl-c.ok", x => x.filter(e => e.style.getPropertyValue("--k") === "#ff8a3d").length); ok(orange > 1, "ses lettres sont en orange (" + orange + " cases)");
  await shot(p, "flbot1");
  // actualisation : la partie contre l'ordinateur reprend
  await p.evaluate(() => { window.__botMs = 3600e3; }); await p.goto(U + "/mentions-legales"); await p.goto(U + "/appli#jeu/fl"); await sleep(1500);
  ok(await p.isVisible("#fjReprendre"), "après actualisation : « Reprendre la partie »");
  await p.click("#fjReprendre"); await sleep(2000);
  ok(/contre l'ordinateur/.test(await p.textContent("#jeuS")) && /Toi\s*1/.test(await p.textContent("#jeuBande")), "partie reprise contre l'ordinateur, scores gardés");
  // l'ordinateur finit la grille tout seul : écran de fin
  await p.evaluate(() => { window.__botMs = 30; }); await p.click("#jeuRetour"); await sleep(200); await p.click("#fqReprendre"); await sleep(Math.min(20000, 400 * s.n + 3000));
  ok(await p.isVisible("#fin") && /Perdu|Égalité|Victoire/.test(await p.textContent("#finT")), "grille finie : écran de fin (" + (await p.textContent("#finT")) + ")");
  ok(/Ordinateur/.test(await p.textContent("#finN")), "le bilan donne les mots de chacun");
  await shot(p, "flbot2");
  ok(!errs.length, "aucune erreur JS " + errs.join(" | "));
  console.log(n - ko + "/" + n); await br.close(); process.exit(ko ? 1 : 0);
})();
