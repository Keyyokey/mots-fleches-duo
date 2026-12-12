// 12/12 : Bombe à mots en solo, nouvel écran (tableau noir, deux personnages, mèche) — on laisse filer son tour :
// la mèche se consume, le personnage panique à la fin, la bombe explose (image d'explosion), un cœur se perd,
// puis une nouvelle syllabe s'écrit au tableau et la partie reprend ; un mot valide fait voler les points jusqu'au score.
const { chromium } = require(process.env.PW || "playwright");
const U = process.env.U || "http://localhost:3999";
let n = 0, ko = 0; const ok = (c, m) => { n++; if (!c) ko++; console.log((c ? "✅ " : "❌ ") + m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function api(route, body) { const r = await fetch(U + "/api/p/" + route, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); return r.json(); }
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROMIUM || "/opt/pw-browsers/chromium" }); const errs = [];
  const c = await br.newContext({ viewport: { width: 393, height: 740 }, isMobile: true, hasTouch: true });
  await c.addInitScript(() => { localStorage.setItem("mp-tuto", "1"); });
  const p = await c.newPage(); p.on("pageerror", e => errs.push(e.message)); p.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(m.text()); }); await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  await p.goto(U + "/appli"); await sleep(1200); await p.click("#jeux [data-j=bm]"); await sleep(300); await p.click("#fjNiv button[data-v=normal]"); await p.click("#fjSeul");
  const etat = () => p.evaluate(() => { const q = s => document.querySelector(s), src = k => (q("#btP" + k + " img").src.match(/\/bt-[a-z]+-([a-z]+)-/) || [])[1];
    return { syl: q("#bmSyl").getAttribute("aria-label"), craie: !!q("#bmSyl svg path.o, #bmSyl .bt-texte"), moi: !q("#bmClavier").classList.contains("off"), p0: src(0), p1: src(1),
      corde: parseFloat(q("#btMeche .bt-corde").style.width), urge: q("#btMeche").classList.contains("urge"), perdus: document.querySelectorAll("#btJ0 .bt-vies i.perdu").length,
      boom: q("#btBoom").getAnimations().length > 0, s0: q("#btS0").innerHTML, msg: q("#bmMsg").textContent }; });
  // 1. à mon tour : je joue un vrai mot, les points s'envolent vers mon score
  let e = null; for (let i = 0; i < 240; i++) { e = await etat(); if (e.moi && e.syl) break; await sleep(250); }   // si l'ordinateur commence, son tour peut durer 20 s
  await sleep(700); e = await etat();
  ok(e.moi && e.syl && e.craie, "à mon tour : la syllabe (" + e.syl + ") est écrite à la craie au tableau, clavier actif");
  ok(e.p0 === "reflechit" && e.p1 === "attend", "mon personnage réfléchit, l'autre attend (" + e.p0 + ", " + e.p1 + ")");
  const mot = (await api("bombe", { op: "bot", syl: e.syl, niv: "facile", deja: [] })).mot;
  const s0 = e.s0; for (const l of mot) await p.click('#bmClavier [data-k="' + l + '"]');
  ok((await p.textContent("#bmSaisie")) === mot, "le mot s'écrit dans la case (" + mot + ")");
  await p.click('#bmClavier [data-k="Enter"]');
  let vole = false; for (let i = 0; i < 40 && !vole; i++) { vole = await p.$$eval(".bt-vole", x => x.length) === 1; await sleep(50); }
  ok(vole, "mot accepté : « +" + mot.length + " » s'envole du personnage");
  for (let i = 0; i < 40 && await p.$(".bt-vole"); i++) await sleep(100); e = await etat();
  ok(e.s0 !== s0 && !(await p.$(".bt-vole")), "les points arrivent sur mon score, puis disparaissent");
  ok(!e.moi, "la bombe est passée à l'ordinateur (clavier grisé)");
  // 2. on attend que la bombe revienne, puis on laisse filer le chrono
  for (let i = 0; i < 120; i++) { e = await etat(); if (e.moi && e.corde > 90) break; await sleep(300); }
  ok(e.moi, "la bombe revient vers moi");
  const ancienne = e.syl; let urge = false, panique = false, boom = false, cordeMin = 100;
  for (let i = 0; i < 100; i++) { e = await etat(); if (e.urge) urge = true; if (e.p0 === "panique") panique = true; if (e.boom) boom = true; cordeMin = Math.min(cordeMin, e.corde || 100); if (e.perdus) break; await sleep(250); }
  ok(cordeMin < 20 && urge, "la mèche se consume jusqu'au bout, en rouge à la fin (" + Math.round(cordeMin) + " %)");
  ok(panique, "mon personnage panique dans les dernières secondes");
  await sleep(150); e = await etat(); if (e.boom) boom = true;
  ok(e.perdus === 1 && /Boum/.test(e.msg), "chrono à zéro : boum, je perds un cœur");
  ok(boom && e.p0 === "boum", "image d'explosion et pose « boum »");
  let nouvelle = null; for (let i = 0; i < 40; i++) { e = await etat(); if (e.syl !== ancienne) { nouvelle = e; break; } await sleep(200); }
  ok(nouvelle && nouvelle.craie, "nouvelle syllabe écrite au tableau (" + (nouvelle && nouvelle.syl) + ")");
  for (let i = 0; i < 20; i++) { e = await etat(); if (e.moi) break; await sleep(250); }
  ok(e.moi && e.corde > 90, "le perdant recommence, mèche remise à neuf");
  ok(!errs.length, "aucune erreur dans la console " + errs.slice(0, 3).join(" | "));
  console.log(n - ko + "/" + n); await br.close(); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
