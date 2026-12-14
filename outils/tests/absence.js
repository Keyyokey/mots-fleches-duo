// 14/12 (Juvenal) : un joueur sans nouvelles est d'abord « absent » (connexion perdue, on l'attend), puis compté parti seulement après 60 s
const U = process.env.U || "http://localhost:3999";
let n = 0, ko = 0; const ok = (c, m) => { n++; if (!c) ko++; console.log((c ? "✅ " : "❌ ") + m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function api(route, body) { const r = await fetch(U + "/api/p/" + route, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); const j = await r.json().catch(() => ({})); j._s = r.status; return j; }
const nom = p => ("Z" + Math.floor(Math.random() * 90000 + 10000) + p).slice(0, 7);
(async () => {
  const J = {}; for (const k of ["A", "B"]) { const r = await api("create", { name: nom(k), pin: "2468" }); J[k] = { name: r.name, token: r.token }; }
  const S = (await api("screate", { ...J.A, sname: "Abs " + J.A.name })).salon; await api("sjoin", { ...J.B, sname: S.name, scode: S.acode });
  for (const k of ["A", "B"]) await api("sal", { ...J[k], op: "pres", salon: S.code });
  const d = await api("sal", { ...J.A, op: "defie", salon: S.code, a: [J.B.name], jeu: "mm", niv: "normal" });
  const pb = await api("sal", { ...J.B, op: "pres", salon: S.code }); await api("sal", { ...J.B, op: "repond", id: pb.invits[0].id, ok: true });
  const pa = await api("sal", { ...J.A, op: "pres", salon: S.code }); const code = (pa.defis.find(x => x.id === d.defi.id).go || {}).code; ok(!!code, "partie lancée");
  for (const k of ["A", "B"]) await api("pt", { ...J[k], code });
  const B = () => async () => (await api("pt", { ...J.A, code })).joueurs.find(j => j.name === J.B.name);
  let t0 = Date.now(); while (Date.now() - t0 < 12e3) { await api("pt", { ...J.A, code }); await sleep(1500); }
  let jb = await B()(); ok(jb.absent && !jb.parti, "après 12 s sans nouvelles : B est « absent » (pas encore parti)");
  t0 = Date.now(); while (Date.now() - t0 < 25e3) { await api("pt", { ...J.A, code }); await sleep(2000); }
  jb = await B()(); ok(!jb.parti, "après 37 s : B n'est toujours pas compté parti");
  await api("pt", { ...J.B, code }); jb = await B()(); ok(!jb.absent && !jb.parti, "B revient : plus absent, la partie continue");
  console.log("----\n" + (n - ko) + "/" + n); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
