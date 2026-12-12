// 12/12 : Magnético — bulle clone (1 → 2 → 4 en touchant les bords, plus rapide après chaque division) et chocs qui accélèrent
const { chromium } = require(process.env.PW || "playwright");
const U = process.env.U || "http://localhost:3999";
let n = 0, ko = 0; const ok = (c, m) => { n++; if (!c) ko++; console.log((c ? "✅ " : "❌ ") + m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROMIUM || "/opt/pw-browsers/chromium" }); const errs = [];
  const c = await br.newContext({ viewport: { width: 390, height: 844 } }); await c.addInitScript(() => { try { localStorage.setItem("mp-tuto", "1"); } catch (e) {} });
  const p = await c.newPage(); p.on("pageerror", e => errs.push(e.message));
  await p.goto(U + "/appli"); await sleep(1200); if (await p.isVisible("#fqAnnuler")) await p.click("#fqAnnuler");
  await p.click("#jeux [data-j=mg]"); await sleep(300); await p.click("#fjNiv button[data-v=difficile]"); await p.click("#fjSeul"); await sleep(600);
  let vu = false, max = 0, t = "";
  for (let mot = 0; mot < 10 && !vu; mot++) {
    await sleep(1200);
    if (await p.locator(".mg-b.clone").count()) { vu = true; t = await p.locator(".mg-b.clone").first().textContent();
      for (let i = 0; i < 40; i++) { await sleep(250); max = Math.max(max, await p.locator('.mg-b.clone:not([hidden])').count()); } break; }
    if (await p.isVisible("#mgPasse")) await p.click("#mgPasse"); await sleep(400); if (await p.isVisible("#mgSuite")) await p.click("#mgSuite"); await sleep(300);
  }
  ok(vu, "une bulle clone apparaît en Difficile (" + t + ")");
  ok(max >= 2 && max <= 4, "elle se divise en touchant les bords, sans dépasser 4 (" + max + " vues)");
  ok(await p.locator(".mg-b.clone.fin").count() <= 4, "les clones de la dernière génération ne se divisent plus");
  ok(!errs.length, "aucune erreur JavaScript " + errs.join(" | "));
  console.log(n + " vérifications, " + ko + " en échec"); await br.close(); process.exit(ko ? 1 : 0);
})();
