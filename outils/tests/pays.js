// 05/12 : Pays mystère contre l'ordinateur — lettre refusée, lettre juste (+1), drapeau flouté quand un seul pays reste,
// celui qui a posé le plus de lettres gagne la cagnotte (12/12), carte de fin de manche avec l histoire, 5 pays puis écran de fin.
const { chromium } = require(process.env.PW || "playwright");
const U = process.env.U || "http://localhost:3999";
let n = 0, ko = 0; const ok = (c, m) => { n++; if (!c) ko++; console.log((c ? "✅ " : "❌ ") + m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function api(route, body) { const r = await fetch(U + "/api/p/" + route, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); return r.json(); }
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROMIUM || "/opt/pw-browsers/chromium" }); const errs = [];
  const me = await api("create", { name: ("P" + Math.floor(Math.random() * 90000 + 10000)).slice(0, 7), pin: "2468" });
  const c = await br.newContext({ viewport: { width: 390, height: 844 } }); await c.addInitScript(m => { localStorage.setItem("mp-tuto", "1"); localStorage.setItem("fl-me", m); }, JSON.stringify({ name: me.name, token: me.token }));
  const p = await c.newPage(); p.on("pageerror", e => errs.push(e.message)); await p.route(/fonts\./, r => r.abort());
  await p.goto(U + "/appli"); await sleep(1500);
  ok(await p.isVisible("#jeux [data-j=py]") && !(await p.isVisible("#jeux [data-j=sp]")), "accueil : la carte Pays mystère remplace Serpent des mots");
  ok((await p.evaluate(() => (window.PAYS || []).length)) === 197, "197 pays chargés avec leur histoire");
  await p.click("#jeux [data-j=py]"); await sleep(300); await p.click("#fjNiv button[data-v=facile]"); await p.click("#fjSeul"); await sleep(1500);
  const etat = () => p.evaluate(() => ({ moi: !document.getElementById("pyClavier").classList.contains("off"), mot: [...document.querySelectorAll("#pyMot span.moi,#pyMot span.adv,#pyMot span.auto")].map(s => s.textContent.replace(/\u00a0/g, " ")).join(""), rev: !document.getElementById("pyRevele").hidden, ind: document.getElementById("pyCadre").classList.contains("ticket") && !document.getElementById("pyGratte").hidden, pts: +document.querySelector("#pyMoi .py-pts").textContent, fin: !document.getElementById("fin").hidden, info: document.getElementById("pyInfo").textContent }));
  const suite = m => p.evaluate(m => { const n = s => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z \x27-]/g, ""); const L = PAYS.map(x => n(x.n)).filter(k => k.startsWith(m) && k.length > m.length); return L.length ? L[0][m.length] : null; }, m);
  const touche = k => p.dispatchEvent(k === "'" ? '.py-clavier [data-k="\'"]' : '.py-clavier [data-k="' + k + '"]', "pointerdown");
  let refuse = false, lettreOk = false, indice = false, revele = false, manches = 0;
  for (let i = 0; i < 900 && manches < 5; i++) {
    const e = await etat(); if (e.fin) break;
    if (e.rev && !(await p.isVisible("#pySuite"))) { await sleep(400); continue; }
    if (e.rev) { if (!revele) { revele = true; ok(await p.evaluate(() => { const c = document.getElementById("pyGratte"); return c.hidden || c.style.opacity === "0"; }), "fin de manche : le ticket s'est gratté tout seul"); ok(/\S/.test(await p.textContent(".py-histoire")) && /flag-/.test(await p.getAttribute("#pyNet", "src") || "") && /plus de lettres|dernière lettre/.test(await p.textContent(".py-qui")), "pays complet : cagnotte à celui qui a posé le plus de lettres, drapeau révélé, nom et petite histoire"); }
      manches++; await p.click("#pySuite"); await sleep(1400); continue; }
    if (!e.moi) { await sleep(300); continue; }
    if (!refuse && e.mot.length >= 1) { refuse = true; const av = e.pts; await touche("W"); await sleep(400); const e2 = await etat(); if (/^(KOW|.*W)$/.test(e.mot + "W") && e2.mot === e.mot) { ok(e2.pts === av && /aucun pays/i.test(await p.textContent("#pyMsg")), "lettre qui ne mène à aucun pays : refusée, pas de point, la main passe"); } continue; }
    if (e.ind) indice = true;
    const l = await suite(e.mot); if (!l) { await sleep(300); continue; }
    const av = e.pts; await touche(l); await sleep(250); if (!lettreOk) { lettreOk = (await etat()).pts === av + 1; ok(lettreOk, "lettre juste : +1 point"); }
    await sleep(500);
  }
  ok(!(await p.$("#pySais")), "pas de bouton « Je connais le pays » : on ne joue que des lettres");
  ok(indice, "un seul pays possible : le ticket à gratter apparaît au-dessus du mot");
  await sleep(2500); ok(await p.isVisible("#fin"), "après 5 pays : écran de fin avec les drapeaux joués (" + manches + " manches)");
  ok(!errs.length, "aucune erreur JS " + errs.join(" | "));
  console.log(n - ko + "/" + n); await br.close(); process.exit(ko ? 1 : 0);
})();
