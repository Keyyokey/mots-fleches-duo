// 06/12 : Bombe à mots en solo — après une explosion (chrono à zéro, bombe dans le rouge), la bombe et la pancarte restent cachées
// jusqu'à la nouvelle syllabe : on ne revoit jamais l'ancienne ; au tour suivant la bombe est bien visible ; visage, mèche, chrono.
const { chromium } = require(process.env.PW || "playwright");
const U = process.env.U || "http://localhost:3999";
let n = 0, ko = 0; const ok = (c, m) => { n++; if (!c) ko++; console.log((c ? "✅ " : "❌ ") + m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROMIUM || "/opt/pw-browsers/chromium" }); const errs = [];
  const c = await br.newContext({ viewport: { width: 393, height: 740 }, isMobile: true, hasTouch: true });
  await c.addInitScript(() => { localStorage.setItem("mp-tuto", "1"); });
  const p = await c.newPage(); p.on("pageerror", e => errs.push(e.message)); p.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(m.text()); }); await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  await p.goto(U + "/appli"); await sleep(1200); await p.click("#jeux [data-j=bm]"); await sleep(300); await p.click("#fjNiv button[data-v=normal]"); await p.click("#fjSeul");
  // l'ordinateur doit garder la bombe : on attend notre tour, puis on laisse filer le chrono sans rien taper
  const etat = () => p.evaluate(() => { const b = document.getElementById("bmBombe"), pa = document.getElementById("bmPancarte"); return { syl: document.getElementById("bmSyl").textContent, boum: b.classList.contains("boum"), op: +getComputedStyle(b).opacity, vis: getComputedStyle(pa).visibility, moi: !document.getElementById("bmClavier").classList.contains("off"), urg: document.getElementById("bmArene").classList.contains("urgence"), h: b.dataset.h, meche: getComputedStyle(b.querySelector(".bm-meche")).strokeDashoffset, ch: document.getElementById("bmChrono").textContent }; });
  let e = null; for (let i = 0; i < 120; i++) { e = await etat(); if (e.moi && !e.boum && e.syl !== "…" && /\d/.test(e.ch) && +e.ch.replace(",", ".") > 20) break; await sleep(300); }
  ok(e.moi && e.op > 0.9 && e.vis === "visible", "à mon tour : bombe et pancarte visibles (" + e.syl + ")");
  const ancienne = e.syl; let vuUrgence = false, vuPanique = false, mecheBouge = false, m0 = e.meche;
  for (let i = 0; i < 80; i++) { e = await etat(); if (e.urg) vuUrgence = true; if (e.h === "panique") vuPanique = true; if (e.meche !== m0) mecheBouge = true; if (e.boum) break; await sleep(500); }
  ok(e.boum, "chrono à zéro : la bombe explose");
  ok(mecheBouge && vuUrgence && vuPanique, "pendant le tour : la mèche brûle, l'arène passe à l'urgence, la bombe panique à la fin (" + [mecheBouge, vuUrgence, vuPanique, m0, e.meche] + ")");
  // relevés serrés jusqu'à la nouvelle syllabe
  const t0 = Date.now(); let revue = false, pancarteAncienne = false, nouvelle = null;
  while (Date.now() - t0 < 8000) {
    const s = await etat();
    if (s.syl === ancienne && Date.now() - t0 > 600 && s.op > 0.3) revue = true;
    if (s.syl === ancienne && Date.now() - t0 > 600 && s.vis === "visible") pancarteAncienne = true;
    if (s.syl !== ancienne) { nouvelle = s; break; }
    await sleep(40);
  }
  ok(!revue, "après l'explosion : la bombe ne réapparaît pas avec l'ancienne syllabe");
  ok(!pancarteAncienne, "après l'explosion : la pancarte reste cachée jusqu'à la nouvelle syllabe");
  ok(nouvelle && nouvelle.vis === "visible", "nouvelle syllabe (" + (nouvelle && nouvelle.syl) + ") : pancarte visible");
  await sleep(1200); e = await etat();
  ok(!e.boum && e.op > 0.9 && !e.urg, "tour suivant : bombe visible, chrono remis à neuf (" + e.ch + ")");
  ok(e.h === "calme" || e.h === "soulage", "visage tranquille au début du tour (" + e.h + ")");
  ok(!errs.length, "aucune erreur dans la console " + errs.slice(0, 3).join(" | "));
  console.log(n - ko + "/" + n); await br.close(); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
