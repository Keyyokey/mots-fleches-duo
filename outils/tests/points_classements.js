// 06/12 : contrôle de bout en bout des points — une partie terminée compte dans le général (avec sa courbe, 2 500 au plus)
// et, telle quelle (points bruts), dans les classements du jour, de la semaine et du mois ; le profil et la fiche suivent.
const U = process.env.U || "http://localhost:3999";
let n = 0, ko = 0; const ok = (c, m) => { n++; if (!c) ko++; console.log((c ? "✅ " : "❌ ") + m); };
const api = async (r, b) => (await fetch(U + "/api/p/" + r, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) })).json();
const W = ms => new Promise(r => setTimeout(r, ms));
const rang = async (per, nom) => { const r = await api("stats", { periode: per, name: nom.name, token: nom.token }); return r.me ? r.me.pts : 0; };
(async () => {
  const nm = "PC" + Math.floor(Math.random() * 90000 + 10000), a = await api("create", { name: nm, pin: "4321" }), T = { name: nm, token: a.token };
  const st = await api("act", { ...T, op: "start", jeu: "vraifaux", niv: "normal" }); ok(!!st.gid, "une partie de Vrai ou faux démarre (Normal)");
  await W(9000);
  const f = await api("act", { ...T, op: "fin", jeu: "vraifaux", gid: st.gid, score: 12 });
  const brut = Math.round(12 * 1.5); ok(f.gain > 0, "fin de partie : " + f.gain + " pts au général (score 12 × 1,5 = " + brut + " bruts)");
  const me = await api("me", T); ok(Math.abs(((me.pts || {}).tot || 0) - f.gain) < 0.2, "profil : le total du général suit la partie (" + (me.pts || {}).tot + ")");
  for (const [per, lib] of [["d", "du jour"], ["w", "de la semaine"], ["m", "du mois"]]) { const v = await rang(per, T); ok(v === brut, "classement " + lib + " : " + v + " pts, les points du jeu tels quels (" + brut + " attendus)"); }
  const g = await rang("g", T); ok(Math.abs(g - Math.round(f.gain)) <= 1, "classement général : " + g + " pts (avec la courbe)");
  // une 2e partie s'ajoute
  const st2 = await api("act", { ...T, op: "start", jeu: "tranche", niv: "facile" }); await W(9000);
  const f2 = await api("act", { ...T, op: "fin", jeu: "tranche", gid: st2.gid, score: 10 });
  ok(await rang("d", T) === brut + 10, "2e partie (Tranche-mots, Facile, score 10) : le jour passe à " + (brut + 10));
  ok(await rang("w", T) === brut + 10 && await rang("m", T) === brut + 10, "semaine et mois suivent aussi");
  // triche : partie trop courte, partie inventée
  const st3 = await api("act", { ...T, op: "start", jeu: "vraifaux", niv: "normal" }); const f3 = await api("act", { ...T, op: "fin", jeu: "vraifaux", gid: st3.gid, score: 50 });
  ok(f3.gain === 0 && await rang("d", T) === brut + 10, "partie de moins de 8 s : 0 point, classements inchangés");
  const f4 = await api("act", { ...T, op: "fin", jeu: "vraifaux", gid: "inventee123", score: 50 }); ok(f4.gain === 0, "partie inventée : 0 point");
  // la fiche (vue par les autres) et les couronnes
  const fi = await api("fiche", { qui: nm }); ok(fi.pts >= 1 && fi.cour && fi.cour.d === 0, "fiche du joueur : points et couronnes (aucune pour l'instant)");
  const cr = await api("cour", { ...T, op: "titre", titre: "reine" }); ok(cr.cour && cr.cour.titre === "reine", "profil : choisir « Reine »");
  const stt = await api("stats", { periode: "m" }); ok(stt.couronnes && typeof stt.couronnes === "object", "classement : les derniers couronnés sont fournis à tous");
  console.log("\n" + (n - ko) + "/" + n + (ko ? " — " + ko + " échec(s)" : ""));
  process.exit(ko ? 1 : 0);
})();
