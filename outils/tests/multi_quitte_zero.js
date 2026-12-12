// 12/12 (audit) : partie à plusieurs de l'appli (ici Mots mêlés à 3) — un joueur qui quitte repart avec 0 point (règle de Juvenal).
// Avant : il gardait ses mots, pouvait gagner la partie (+5) et recevoir des points au classement ; son onglet resté ouvert
// pouvait même encore prendre des mots après son départ.
const M = require("../appli/meles_gen.js");
const U = process.env.U || "http://localhost:3999";
let n = 0, ko = 0; const ok = (c, m) => { n++; if (!c) ko++; console.log((c ? "✅ " : "❌ ") + m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function api(route, body) { const r = await fetch(U + "/api/p/" + route, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); return r.json(); }
(async () => {
  const J = {}; for (const k of ["A", "B", "C"]) { const r = await api("create", { name: ("Q" + Math.floor(Math.random() * 90000 + 10000) + k).slice(0, 7), pin: "2468" }); J[k] = { name: r.name, token: r.token }; }
  const s = (await api("screate", { ...J.A, sname: "Quitte " + J.A.name })).salon;
  for (const k of ["B", "C"]) { await api("sjoin", { ...J[k], sname: s.name, scode: s.acode }); await api("sdecide", { ...J.A, salon: s.code, member: J[k].name, ok: true }); }
  const d = await api("sal", { ...J.A, op: "defie", salon: s.code, a: [J.B.name, J.C.name], jeu: "mm", niv: "facile" });
  await api("sal", { ...J.B, op: "repond", id: d.defi.id, ok: true }); const r = await api("sal", { ...J.C, op: "repond", id: d.defi.id, ok: true });
  const code = r.defi && r.defi.go && r.defi.go.code; ok(!!code, "partie de Mots mêlés à 3 lancée (" + code + ")");
  let v = null; for (let t = 0; t < 40; t++) { await api("pt", { ...J.B, code }); await api("pt", { ...J.C, code }); v = await api("pt", { ...J.A, code }); if (v.etat === "jeu" && !v.depart) break; await sleep(300); }
  const G = M.grille(v.pub.n, v.pub.lvl), mot = i => { const w = G.words[i]; return [w.r, w.c, w.r + w.dr * (w.w.length - 1), w.c + w.dc * (w.w.length - 1)]; };
  const N = G.words.length;
  // A prend tous les mots sauf deux, puis quitte la partie
  ok(v.etat === "jeu", "la partie commence");
  for (let i = 0; i < N - 2; i++) await api("pt", { ...J.A, code, op: "joue", i, c: mot(i) });
  await api("pt", { ...J.A, code, op: "quitte" });
  // l'onglet de A, resté ouvert, essaie encore de prendre un mot
  const tard = await api("pt", { ...J.A, code, op: "joue", i: N - 2, c: mot(N - 2) });
  ok(!tard.gagne, "après son départ, A ne peut plus prendre de mot");
  for (let i = N - 2; i < N; i++) await api("pt", { ...J.B, code, op: "joue", i, c: mot(i) });
  for (let t = 0; t < 10 && v.etat !== "fin"; t++) { v = await api("pt", { ...J.B, code }); await sleep(300); }
  ok(v.etat === "fin", "la grille est finie, la partie se termine");
  ok(v.gagnant === J.B.name, "le gagnant est un joueur resté (B), pas celui qui a quitté (gagnant : " + v.gagnant + ")");
  ok(!(v.gains && v.gains[J.A.name]), "A, parti, repart avec 0 point au classement (" + (v.gains && v.gains[J.A.name]) + ")");
  ok(v.gains && v.gains[J.B.name] > 0, "B reçoit ses points (" + (v.gains && v.gains[J.B.name]) + ")");
  console.log(ko ? "❌ " + ko + "/" + n + " en échec" : "✅ " + n + "/" + n); process.exit(ko ? 1 : 0);
})().catch(e => { console.log("❌ " + e.message); process.exit(1); });
