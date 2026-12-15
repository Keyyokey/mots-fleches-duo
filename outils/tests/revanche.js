// 14/12 (Juvenal) : revanche — invitation marquée « revanche », fenêtre au-dessus de l'écran de fin, revanches croisées = partie lancée
const U = process.env.U || "http://localhost:3999";
const { chromium } = require(process.env.PW || "playwright");
let n = 0, ko = 0; const ok = (c, m) => { n++; if (!c) ko++; console.log((c ? "✅ " : "❌ ") + m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function api(route, body) { const r = await fetch(U + "/api/p/" + route, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); const j = await r.json().catch(() => ({})); j._s = r.status; return j; }
const nom = p => ("R" + Math.floor(Math.random() * 90000 + 10000) + p).slice(0, 7);
(async () => {
  const J = {}; for (const k of ["A", "B"]) { const r = await api("create", { name: nom(k), pin: "2468" }); J[k] = { name: r.name, token: r.token }; }
  const S = (await api("screate", { ...J.A, sname: "Famille " + J.A.name })).salon;
  const j = await api("sjoin", { ...J.B, sname: S.name, scode: S.acode }); ok(j.joined, "B entre dans le salon avec le code, sans validation");
  for (const k of ["A", "B"]) await api("sal", { ...J[k], op: "pres", salon: S.code });
  // revanche croisée : A propose, puis B propose aussi → la partie part tout de suite
  const d1 = await api("sal", { ...J.A, op: "defie", salon: S.code, a: [J.B.name], jeu: "mg", niv: "normal", rev: true });
  ok(d1.defi && d1.defi.rev, "le défi de A est marqué « revanche »");
  const pb = await api("sal", { ...J.B, op: "pres", salon: S.code }); ok(pb.invits.some(x => x.rev && x.de === J.A.name), "B reçoit une invitation de revanche");
  const d2 = await api("sal", { ...J.B, op: "defie", salon: S.code, a: [J.A.name], jeu: "mg", niv: "normal", rev: true });
  ok(d2.croise && d2.defi.etat === "lance", "B touche aussi « Revanche » : les deux revanches se rejoignent et la partie est lancée");
  // affichage : la fenêtre de revanche passe au-dessus de l'écran de fin
  const br = await chromium.launch({ executablePath: process.env.CHROMIUM || "/opt/pw-browsers/chromium" }); const errs = [];
  const c = await br.newContext({ viewport: { width: 390, height: 844 } }); const p = await c.newPage(); p.on("pageerror", e => errs.push(e.message));
  await p.goto(U + "/appli"); await p.evaluate(([m, sc]) => { localStorage.setItem("fl-me", JSON.stringify(m)); localStorage.setItem("mp-appli-salon", sc); localStorage.setItem("mp-tuto", "1"); }, [J.B, S.code]); await p.goto(U + "/mentions-legales"); await p.goto(U + "/appli"); await sleep(1500);
  await p.evaluate(() => { const v = document.createElement("div"); v.id = "paFin"; v.className = "rt-voile"; v.innerHTML = '<div class="rt-f">fin</div>'; document.body.appendChild(v); });
  await api("sal", { ...J.A, op: "defie", salon: S.code, a: [J.B.name], jeu: "py", niv: "normal", rev: true });
  await p.waitForSelector("#rtVoile:not([hidden]) #rtOui", { timeout: 9000 }).catch(() => {});
  ok((await p.textContent("#rtVoile").catch(() => "")).includes("veut sa revanche"), "B voit « … veut sa revanche à Pays mystère »");
  const dessus = await p.evaluate(() => { const r = document.querySelector("#rtOui").getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!(e && e.closest("#rtVoile")); });
  ok(dessus, "la fenêtre de revanche est au-dessus de l'écran de fin (bouton touchable)");
  ok((await p.textContent("#rtOui")).includes("On rejoue"), "bouton « On rejoue ! »");
  await p.click("#rtNon"); await sleep(400);
  const pa = await api("sal", { ...J.A, op: "pres", salon: S.code }); const dd = pa.defis.find(x => x.jeu === "py");
  ok(dd && dd.rep[J.B.name] === false, "A voit que B a refusé la revanche");
  // côté de celui qui propose : suivi des réponses, puis retour à l'écran de fin si refus
  const pA = await (await br.newContext({ viewport: { width: 390, height: 844 } })).newPage(); pA.on("pageerror", e => errs.push(e.message));
  await pA.goto(U + "/appli"); await pA.evaluate(([m, sc]) => { localStorage.setItem("fl-me", JSON.stringify(m)); localStorage.setItem("mp-appli-salon", sc); localStorage.setItem("mp-tuto", "1"); }, [J.A, S.code]); await pA.goto(U + "/mentions-legales"); await pA.goto(U + "/appli"); await sleep(1500);
  await pA.evaluate(async ([sc, b]) => { const v = document.createElement("div"); v.id = "paFin"; v.className = "rt-voile"; v.innerHTML = '<div class="rt-f">fin</div>'; document.body.appendChild(v);
    const r = await RT.api("sal", { op: "defie", salon: sc, a: [b], jeu: "mm", niv: "normal", rev: true }); v.hidden = true; RT.suivre(r.defi, () => { v.hidden = false; }); }, [S.code, J.B.name]);
  await sleep(800); ok((await pA.textContent("#rtVoile")).includes("Revanche proposée"), "A voit « Revanche proposée » et l'état de la réponse");
  const pb2 = await api("sal", { ...J.B, op: "pres", salon: S.code }); const inv = pb2.invits.find(x => x.jeu === "mm");
  await api("sal", { ...J.B, op: "repond", id: inv.id, ok: false }); await sleep(3500);
  ok(await pA.isVisible("#paFin") && !(await pA.isVisible("#rtVoile")), "refus de B → A revient à son écran de fin");
  // 15/12 : dans l'appli, revanche acceptée → l'écran de fin d'avant disparaît et la nouvelle partie s'affiche (Magnético, Mots mêlés, Mots fléchés, Bombe, Pays)
  for (const jeu of ["mm", "bm"]) {
    const dx = await api("sal", { ...J.A, op: "defie", salon: S.code, a: [J.B.name], jeu, niv: "normal", rev: true });
    const ib = (await api("sal", { ...J.B, op: "pres", salon: S.code })).invits.find(x => x.id === dx.defi.id); await api("sal", { ...J.B, op: "repond", id: ib.id, ok: true });
    const pr = await api("sal", { ...J.B, op: "pres", salon: S.code }); const go = pr.go || ((pr.defis || []).find(x => x.id === dx.defi.id) || {}).go || ((await api("sal", { ...J.A, op: "pres", salon: S.code })).defis.find(x => x.id === dx.defi.id) || {}).go;
    await p.evaluate(() => { let v = document.getElementById("paFin"); if (!v) { v = document.createElement("div"); v.id = "paFin"; v.className = "rt-voile"; v.innerHTML = '<div class="rt-f">fin</div>'; document.body.appendChild(v); } v.hidden = false; });
    await p.evaluate(g => RT.va(g), go); await sleep(1500);
    ok(!(await p.isVisible("#paFin")) && await p.isVisible("#v-jeu"), jeu + " : revanche acceptée dans l'appli → l'écran de fin d'avant disparaît, la nouvelle partie est affichée");
  }
  // course de Mot libre : la revanche passe par un défi « revanche » qui lance la course
  const dm = await api("sal", { ...J.A, op: "defie", salon: S.code, a: [J.B.name], jeu: "ml", niv: "normal", rev: true });
  const dm2 = await api("sal", { ...J.B, op: "defie", salon: S.code, a: [J.A.name], jeu: "ml", niv: "normal", rev: true });
  ok(dm.defi.rev && dm2.croise && dm2.defi.etat === "lance" && dm2.defi.go && /^[A-Z]{4}$/.test(dm2.defi.go.code), "Mot libre : revanche de course lancée (code de course " + (dm2.defi.go || {}).code + ")");
  ok(!errs.length, "aucune erreur JavaScript" + (errs.length ? " : " + errs[0] : ""));
  await br.close(); console.log("----\n" + (n - ko) + "/" + n); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
