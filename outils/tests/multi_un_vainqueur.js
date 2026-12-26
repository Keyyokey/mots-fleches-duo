// 26/12 : à plusieurs, un seul vainqueur, toujours devant au score. node outils/tests/multi_un_vainqueur.js (serveur local sur 3999)
const U = process.env.U || "http://localhost:3999"; let ko = 0; const ok = (c, m) => { if (!c) ko++; console.log((c ? "✅ " : "❌ ") + m); }, dort = ms => new Promise(r => setTimeout(r, ms));
const api = async (r, b) => (await fetch(U + "/api/p/" + r, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) })).json();
const VF = require("../appli/vraifaux_mots.json"), justes = new Set(["facile", "normal", "difficile"].flatMap(k => VF[k]).map(x => x[0]));
(async () => {
  const J = []; for (let i = 0; i < 2; i++) { const r = await api("create", { name: "V" + Math.floor(Math.random() * 90000 + 10000) + "AB"[i], pin: "2468" }); J.push({ name: r.name, token: r.token }); }
  const [A, B] = J, s = (await api("screate", { ...A, sname: "Duel " + A.name })).salon, j = await api("sjoin", { ...B, scode: s.acode, sname: s.name }); for (const x of J) await api("sal", { ...x, op: "pres", salon: s.code });
  const ouvre = async jeu => { const d = (await api("sal", { ...A, op: "defie", salon: s.code, a: [B.name], jeu, niv: "facile" })).defi; if (!d) throw Error("défi refusé " + JSON.stringify(j)); return (await api("sal", { ...B, op: "repond", id: d.id, ok: true })).defi.go.code; };
  // Vrai ou faux : chacun marque à son tour → 6 à 6 → manche décisive
  let code = await ouvre("vf"), v, vu = -1, deci = 0; for (let t = 0; t < 900; t++) { v = await api("pt", { ...A, code }); await api("pt", { ...B, code }); if (v.etat === "fin") break; if (v.deci) deci = v.deci; if (v.item && !v.revele && v.i !== vu) { vu = v.i; await api("pt", { ...(v.i % 2 && v.i < 12 ? B : A), code, op: "joue", i: v.i, rep: justes.has(v.item.montre) }); } await dort(120); }
  await dort(600); v = await api("pt", { ...A, code }); const S = v => v.joueurs.map(x => x.pts).join(" à "); ok(deci === 1, "6 à 6 : une manche décisive"); ok(v.gagnant === A.name && v.joueurs.find(x => x.name === A.name).pts === 7, "un vainqueur, " + S(v)); ok(v.ajouts[A.name] === 20 && v.ajouts[B.name] === 10, "20 points au 1er, 10 au 2e " + JSON.stringify(v.ajouts));
  // Bombe à mots : A joue un mot puis B laisse exploser trois fois
  code = await ouvre("bm"); const dit = []; let max = Date.now() + 200e3; while (Date.now() < max) { v = await api("pt", { ...A, code }); await api("pt", { ...B, code }); if (v.etat === "fin") break; if (v.tour && !v.explo && (v.tour === A.name || dit.length < 3)) { const q = v.tour === A.name ? A : B, m = (await api("bombe", { op: "bot", syl: v.syl, niv: "facile", deja: dit })).mot; if (m) { dit.push(m); await api("pt", { ...q, code, op: "joue", rep: m }); } } await dort(300); }
  await dort(600); v = await api("pt", { ...A, code }); const a = v.joueurs.find(x => x.name === A.name), b = v.joueurs.find(x => x.name === B.name); ok(v.gagnant === A.name && a.pts >= 9 + 1 && a.pts > b.pts, "Bombe : +3 par explosion, vainqueur devant, " + S(v)); ok(v.ajouts[A.name] > v.ajouts[B.name], "points au classement " + JSON.stringify(v.ajouts));
  console.log(ko ? ko + " raté(s)" : "TOUT EST BON"); process.exit(ko ? 1 : 0);
})();
