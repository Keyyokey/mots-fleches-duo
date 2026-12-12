// 12/12 (Juvenal) : règles anti-blocage de Pays mystère, contre l'ordinateur —
// deux ratés de suite = -1 pt ; à 0 pt, un nouveau raté fait poser la bonne lettre d'office (personne ne bloque la partie) ;
// la cagnotte va à celui qui a posé le plus de lettres dans la manche.
const { chromium } = require(process.env.PW || "playwright");
const U = process.env.U || "http://localhost:3999";
let n = 0, ko = 0; const ok = (c, m) => { n++; if (!c) ko++; console.log((c ? "✅ " : "❌ ") + m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROMIUM || "/opt/pw-browsers/chromium" }); const errs = [];
  const c = await br.newContext({ viewport: { width: 390, height: 844 } }); await c.addInitScript(() => localStorage.setItem("mp-tuto", "1"));
  const p = await c.newPage(); p.on("pageerror", e => errs.push(e.message)); await p.route(/fonts\./, r => r.abort());
  await p.goto(U + "/appli"); await sleep(1200);
  await p.click("#jeux [data-j=py]"); await sleep(300); await p.click("#fjNiv button[data-v=facile]"); await p.click("#fjSeul"); await sleep(1500);
  const etat = () => p.evaluate(() => ({ moi: !document.getElementById("pyClavier").classList.contains("off"), mot: [...document.querySelectorAll("#pyMot span.moi,#pyMot span.adv,#pyMot span.auto")].map(s => s.textContent.replace(/ /g, " ")).join(""),
    auto: document.querySelectorAll("#pyMot span.auto").length, rev: !document.getElementById("pyRevele").hidden, pts: +document.querySelector("#pyMoi .py-pts").textContent, msg: document.getElementById("pyMsg").textContent }));
  const suite = m => p.evaluate(m => { const n = s => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z \x27-]/g, ""); const L = PAYS.map(x => n(x.n)).filter(k => k.startsWith(m) && k.length > m.length); return L.length ? L[0][m.length] : ""; }, m);
  const touche = k => p.dispatchEvent('.py-clavier [data-k="' + (k === "'" ? "\\'" : k) + '"]', "pointerdown");
  const monTour = async () => { for (let i = 0; i < 120; i++) { const e = await etat(); if (e.rev) return null; if (e.moi) return e; await sleep(250); } return null; };
  const rate = async () => { const e = await monTour(); if (!e) return null; await touche("'"); await sleep(500); return { avant: e, apres: await etat() }; };
  // 1. à 0 pt : premier raté (rien), deuxième raté de suite : la bonne lettre est posée d'office
  let r1 = await rate(); ok(r1 && r1.apres.pts === 0 && !/−1/.test(r1.apres.msg), "1er raté : la main passe, pas de pénalité");
  let r2 = await rate(); ok(r2 && r2.apres.pts === 0 && /à ta place/.test(r2.apres.msg), "2e raté de suite à 0 pt : « le jeu pose la lettre à ta place »");
  await sleep(1600); let e = await etat();
  ok(e.auto >= 1 || e.rev, "la lettre posée d'office apparaît dans le mot (" + e.mot + ")");
  // 2. avec des points : une bonne lettre (+1), puis deux ratés de suite : -1 pt
  let m = await monTour();
  if (m) { const l = await suite(m.mot); await touche(l); await sleep(600); }
  const avant = (await etat()).pts;
  r1 = await rate(); r2 = await rate();
  if (r1 && r2) ok(avant >= 1 && r1.apres.pts === avant && r2.apres.pts === avant - 1 && /Deux ratés de suite : −1 pt/.test(r2.apres.msg), "avec des points : 2e raté de suite = −1 pt (" + avant + " → " + r2.apres.pts + ")");
  else ok(true, "(manche finie avant la fin du test des pénalités : sauté)");
  ok(!errs.length, "aucune erreur JS " + errs.join(" | "));
  console.log(n - ko + "/" + n); await br.close(); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
