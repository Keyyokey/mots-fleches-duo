// 15/12 (Juvenal) : revanche sur les pages Vrai ou faux / Tranche-mots — passer à la nouvelle partie recharge bien la page
const U = process.env.U || "http://localhost:3999";
const { chromium } = require(process.env.PW || "playwright");
let n = 0, ko = 0; const ok = (c, m) => { n++; if (!c) ko++; console.log((c ? "✅ " : "❌ ") + m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROMIUM || "/opt/pw-browsers/chromium" }); const errs = [];
  for (const [page, jeu] of [["/vraifaux", "vf"], ["/tranche", "tm"]]) {
    const p = await (await br.newContext({ viewport: { width: 390, height: 844 } })).newPage(); p.on("pageerror", e => errs.push(e.message));
    await p.goto(U + page); await sleep(800);
    await p.evaluate(() => { history.replaceState(null, "", location.pathname + "#partie/AAAAAA"); window.__marque = 1; });
    const nav = p.waitForEvent("load", { timeout: 8000 }).catch(() => null);
    await p.evaluate(j => RT.va({ jeu: j, code: "BBBBBB" }), jeu); await nav; await sleep(500);
    const r = await p.evaluate(() => [location.hash, typeof window.__marque]);
    console.log(r); ok(r[1] === "undefined", page + " : la revanche recharge la page sur la nouvelle partie");
  }
  ok(!errs.filter(e => !/partie|existe/i.test(e)).length, "aucune erreur JavaScript inattendue" + (errs.length ? " (" + errs[0] + ")" : ""));
  await br.close(); console.log("----\n" + (n - ko) + "/" + n); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
