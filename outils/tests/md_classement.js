// 29/12 : Mot du jour, tout le classement se lit dans un menu déroulant (écran de fin et fenêtre « Classement »)
const { chromium } = require(process.env.PW), U = process.env.URL_SITE || "http://localhost:3999", ML = require("../../motlibre")({ KEY: "x" });
let ko = 0; const ok = (c, m, x) => { console.log((c ? "✅ " : "❌ ") + m + (c || x === undefined ? "" : " → " + JSON.stringify(x))); if (!c) ko++; }, Z = s => new Promise(r => setTimeout(r, s * 1000));
const mj = async (b, ip) => (await fetch(U + "/api/p/mj", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": ip }, body: JSON.stringify(b) })).json();
(async () => {
  const e = await mj({ op: "etat" }, "10.1.1.1"), D = [...ML.valid].filter(w => w.length === e.len && w[0] === e.first);
  for (let i = 0; i < 24; i++) { const g = "joueur" + String(i).padStart(8, "0"); for (let j = 0, n = 0; j < 40 && n < (i < 9 ? 6 : 1); j++) { const r = await mj({ op: "essai", g: D[(i * 7 + j) % D.length], guest: g }, "10.2." + i + ".1"); if (r.tries) n++; } }
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM }), cx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true }); await cx.addInitScript(() => { localStorage.setItem("fl-mj-guest", "moiaaaaaaaaaaaaa"); localStorage.setItem("mp-tuto", "1"); localStorage.setItem("mp-inst-vu", String(Date.now())); });
  // je perds : 6 essais faux, donc loin dans le classement
  let n = 0; const faux = D.filter(w => /[KWXYZQ]/.test(w)).concat(D); for (const g of faux) { const r = await mj({ op: "essai", g, guest: "moiaaaaaaaaaaaaa" }, "10.9.9.9"); if (r.tries) n = r.tries.length; if (r.done) break; }
  const p = await cx.newPage(); p.on("pageerror", x => { console.log("ERR", x.message); ko++; });
  await p.goto(U + "/appli", { waitUntil: "domcontentloaded" }); await Z(2); await p.locator("#defis [data-j=md]").click(); await Z(2.5);
  const nb = (await mj({ op: "etat", guest: "moiaaaaaaaaaaaaa" }, "10.9.9.9")).board; ok(nb.today.length === 25 && nb.today.filter(x => x.moi).length === 1, "le serveur envoie les 25 joueurs, le mien est repéré", nb.today.length);
  if (!await p.locator("#fin").isVisible()) { console.log("ℹ écran de fin non rouvert tout seul"); ko++; }
  for (const [z, liste, cap] of [["#fin", "#finM", 5], ["#fenTop", "#topL", 5]]) {
    if (z === "#fenTop") { await p.evaluate(() => { document.querySelector("#fin").hidden = true; document.querySelector("#mdTop").click(); }); await Z(1.2); }
    const L = p.locator(liste), vis = () => L.locator(".ok:visible, .ko:visible").count(), rang = nb.today.findIndex(x => x.moi) + 1; ok(await vis() === cap + (rang > cap ? 1 : 0), z + " : les " + cap + " premiers" + (rang > cap ? " et ma ligne (" + rang + "e)" : ""), await vis());
    await p.screenshot({ path: "/tmp/cl-" + z.slice(1) + "-1.png" }); const s = L.locator("summary"); ok(/\(25\)/.test(await s.textContent()), "bouton « Tout le classement (25) »"); await s.scrollIntoViewIfNeeded(); await s.click(); await Z(.5);
    ok(await L.locator("section > div").count() === 25 - cap, "déroulé : la suite complète"); const der = L.locator("section > div").last(); await der.scrollIntoViewIfNeeded(); ok(/25/.test(await der.textContent()) && await der.isVisible(), "on peut descendre jusqu'au 25e"); await p.screenshot({ path: "/tmp/cl-" + z.slice(1) + "-2.png" });
    ok(await p.evaluate(z => { const f = document.querySelector(z + " .fen"); return f.scrollWidth <= f.clientWidth + 1; }, z), "rien ne déborde"); await s.scrollIntoViewIfNeeded(); await s.click(); ok(await L.locator("section").isHidden(), "se referme");
  }
  await b.close(); process.exit(ko ? 1 : 0);
})().catch(e => { console.log("ERR", e.message); process.exit(1); });
