// 12/12 (audit) : Mots mêlés à plusieurs — le chrono doit suivre l'heure réelle, quel que soit l'écran.
// Avant : il perdait 1/60 s à chaque image ; sur un téléphone à 120 images/s il descendait deux fois trop vite,
// puis sautait en arrière à chaque mise à jour du serveur (toutes les 2,5 s). Ici on simule un écran à 240 images/s.
const { chromium } = require(process.env.PW || "playwright");
const U = process.env.U || "http://localhost:3999";
let n = 0, ko = 0; const ok = (c, m) => { n++; if (!c) ko++; console.log((c ? "✅ " : "❌ ") + m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function api(route, body) { const r = await fetch(U + "/api/p/" + route, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); return r.json(); }
(async () => {
  const J = {}; for (const k of ["A", "B"]) { const r = await api("create", { name: ("C" + Math.floor(Math.random() * 90000 + 10000) + k).slice(0, 7), pin: "2468" }); J[k] = { name: r.name, token: r.token }; }
  const s = (await api("screate", { ...J.A, sname: "Chrono " + J.A.name })).salon;
  await api("sjoin", { ...J.B, sname: s.name, scode: s.acode });
  await api("sdecide", { ...J.A, salon: s.code, member: J.B.name, ok: true });
  const d = await api("sal", { ...J.A, op: "defie", salon: s.code, a: [J.B.name], jeu: "mm", niv: "facile" });
  const r = await api("sal", { ...J.B, op: "repond", id: d.defi && d.defi.id, ok: true });
  const code = r.defi && r.defi.go && r.defi.go.code;
  ok(!!code, "défi Mots mêlés lancé (" + code + ")");
  await api("pt", { ...J.B, code });   // B est là (sinon la partie attend 12 s les absents)
  const br = await chromium.launch({ executablePath: process.env.CHROMIUM || "/opt/pw-browsers/chromium" }); const errs = [];
  const c = await br.newContext({ viewport: { width: 390, height: 844 } }); const p = await c.newPage(); p.on("pageerror", e => errs.push(e.message));
  await p.route(/fonts\./, x => x.abort());
  // écran rapide : une image toutes les ~4 ms
  await p.addInitScript(() => { window.requestAnimationFrame = f => setTimeout(() => f(performance.now()), 4); window.cancelAnimationFrame = id => clearTimeout(id); });
  await p.goto(U + "/mentions-legales"); await p.evaluate(m => localStorage.setItem("fl-me", JSON.stringify(m)), J.A);
  await p.goto(U + "/appli#partie/mm/" + code);
  await p.waitForSelector(".mm-grille", { timeout: 20000 }).catch(() => {});
  ok(await p.isVisible(".mm-grille"), "la grille commune s'affiche");
  const lit = async () => { const t = (await p.textContent("#mmTemps").catch(() => "")) || ""; const m = t.match(/(\d+):(\d\d)/); return m ? +m[1] * 60 + +m[2] : null; };
  await sleep(1500);
  const t0 = Date.now(), v0 = await lit(); await sleep(6000); const v1 = await lit(), ecoule = (Date.now() - t0) / 1000;
  ok(v0 > 0 && v1 > 0, "le chrono est affiché (" + v0 + " s puis " + v1 + " s)");
  ok(Math.abs((v0 - v1) - ecoule) <= 1.5, "en " + ecoule.toFixed(1) + " s, le chrono perd " + (v0 - v1) + " s (pas plus vite que l'heure réelle)");
  ok(!errs.length, "aucune erreur JavaScript" + (errs.length ? " : " + errs[0] : ""));
  await br.close(); console.log(ko ? "❌ " + ko + "/" + n + " en échec" : "✅ " + n + "/" + n); process.exit(ko ? 1 : 0);
})().catch(e => { console.log("❌ " + e.message); process.exit(1); });
