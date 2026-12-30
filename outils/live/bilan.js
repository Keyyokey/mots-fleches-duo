// 26/12 (Juvenal : « un tracker pour la performance du live ») : résumé d'un journal de live, partagé par la page du live et /live-suivi.
// Journal : { t0, maj, fait, l: [[heure, jeu, spectateur, texte]…], m: { minute: { j: jeu, spec, like, arr, abo, part, cad, vu } } }
window.LIVE_BILAN = function (a) {
  const JEUX = ["Mot libre", "Bombe à mots", "La Ronde", "Bille Pop", "Libère Pop", "Magnético", "Mots mêlés", "Mots fléchés", "Vrai ou faux", "Tranche-mots", "Cascade", "Rébus Pop", "Mot du jour"];
  const nom = j => { j = String(j || ""); return JEUX.find(x => j.includes(x)) || (/^bille-pop/.test(j) ? "Bille Pop" : /^libere-pop/.test(j) ? "Libère Pop" : /^cascade/.test(j) ? "Cascade" : /^rebus-pop/.test(j) ? "Rébus Pop" : "Accueil et menus"); };
  const M = {}, de = t => M[t] || (M[t] = { t, com: 0, spec: 0, like: 0, arr: 0, abo: 0, part: 0, cad: 0, j: "" });
  for (const t in a.m || {}) { const o = de(+t), s = a.m[t]; o.j = nom(s.j); for (const k of ["spec", "like", "arr", "abo", "part", "cad"]) o[k] = s[k] || 0; }
  const gens = new Map(); for (const [t, j, qui] of a.l || []) { if (!qui) continue; const o = de(Math.floor(t / 60e3)); o.com++; o.j = nom(j); gens.set(qui, (gens.get(qui) || 0) + 1); }
  // 30/12 : loi de Pareto, le plus petit groupe de personnes qui écrit 80 % des messages
  const parts = [...gens.values()].sort((x, y) => y - x), tout = parts.reduce((s, n) => s + n, 0); let noyau = 0; for (let s = 0; noyau < parts.length && s < .8 * tout; noyau++) s += parts[noyau];
  const utiles = Object.values(M).filter(o => o.com || o.spec || o.like || o.arr).map(o => o.t), T = []; if (!utiles.length) return null;
  let der = null; for (let t = Math.min(...utiles), f = Math.max(...utiles); t <= f; t++) { const o = M[t] || { t, com: 0, spec: 0, like: 0, arr: 0, abo: 0, part: 0, cad: 0, j: "" }; o.j = o.j || (der ? der.j : ""); if (!o.spec && der) o.spec = der.spec; T.push(o); der = o; }
  const som = k => T.reduce((s, o) => s + o[k], 0), jeux = {};
  for (const o of T) { const g = jeux[o.j] = jeux[o.j] || { min: 0, com: 0, arr: 0, like: 0, abo: 0 }; g.min++; for (const k of ["com", "arr", "like", "abo"]) g[k] += o[k]; }
  return { t0: T[0].t * 60e3, fin: T[T.length - 1].t * 60e3, min: T.length, com: som("com"), gens: gens.size, noyau, fideles: parts.filter(n => n >= 5).length, hab: a.hab == null ? null : a.hab, like: som("like"), arr: som("arr"), abo: som("abo"), part: som("part"), cad: som("cad"), pic: Math.max(...T.map(o => o.spec)), jeux, T };
};
