// fabriqué par outils/site/partage.py à partir de moteur.js : ne pas modifier
// ===== Bille Pop : moteur logique (26/12/2026) =====
// Aucun dessin ici : des règles, une simulation toujours identique, et un solveur. Marche dans la page comme dans Node.
// Hauteurs comptées en demi-cubes (cube = 2). Directions : 0 = +x, 1 = +z, 2 = -x, 3 = -z. Deux murs au fond : « x » (à gauche) et « z » (à droite).
const N = 6;
const DIR = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const PIECES = {
  cube:   { nom: "Cube", h: 2, forme: "plat" },
  demi:   { nom: "Demi-cube", h: 1, forme: "plat" },
  rampe:  { nom: "Rampe", h: 2, forme: "pente" },
  petite: { nom: "Petite rampe", h: 1, forme: "pente" },
  virage: { nom: "Virage", h: 2, forme: "virage" },
  pont:   { nom: "Pont", h: 2, forme: "pont" },      // on roule dessus dans son sens, on passe dessous en travers, et il tient au-dessus du vide
  tremplin: { nom: "Tremplin", h: 1, forme: "saut" },   // la bille saute par-dessus la case suivante et retombe à la même hauteur
  porte:  { nom: "Porte magique", h: 2, forme: "porte" },   // toujours fixe, toujours par deux : on entre dans l'une, on ressort de l'autre dans le même sens
};
// l'autre porte du niveau, vue depuis la case x, z
function autrePorte(niv, x, z) { return (niv.fixes || []).find(f => f[f.length - 1] === "porte" && !(f[0] === x && f[1] === z)); }
const cle = (x, z) => x + "," + z;
const haut = pile => (pile || []).reduce((s, p) => s + PIECES[p.t].h, 0);
const sommet = pile => pile && pile.length ? pile[pile.length - 1] : null;
const dedans = (x, z) => x >= 0 && z >= 0 && x < N && z < N;
// piles de départ d'un niveau : seulement les blocs fixes
function pilesDe(niv) { const P = {}; for (const [x, z, ...t] of niv.fixes || []) P[cle(x, z)] = t.map(t => { const [n, r] = t.split(":"); return { t: n, r: +r || 0, fixe: true }; }); return P; }
const vide = (niv, x, z) => (niv.vides || []).some(v => v[0] === x && v[1] === z);
const depart = niv => niv.depart.mur === "x" ? { x: 0, z: niv.depart.i, d: 0, h: niv.depart.h } : { x: niv.depart.i, z: 0, d: 1, h: niv.depart.h };
// peut-on poser quelque chose ici ? (pas sur le trou, pas sur une rampe ni un virage, pas plus haut que les murs)
function posable(niv, P, x, z, t) {
  if (!dedans(x, z) || (niv.trou[0] === x && niv.trou[1] === z)) return false;
  const s = sommet(P[cle(x, z)]); if (s && PIECES[s.t].forme !== "plat") return false; if (!s && t !== "pont" && vide(niv, x, z)) return false;
  return haut(P[cle(x, z)]) + PIECES[t].h <= 8;
}
// la bille arrive sur une case dans la direction d à la hauteur h : { d, h } en sortie, ou { raison }
function traverse(pile, d, h, trou) {
  const T = haut(pile), s = sommet(pile);
  if (trou && !T) return { raison: "chute", bas: -5 };
  if (s && PIECES[s.t].forme === "pont" && T - 2 === h && (s.r + d) % 2 && !(trou && h === 0)) return { d, h, forme: "droit", dessous: true };
  if (T < h) return { raison: "chute", bas: T };
  if (T > h) { if (s && PIECES[s.t].forme === "pente" && T - PIECES[s.t].h === h && s.r === (d + 2) % 4) return { raison: "monte" }; return { raison: "choc" }; }
  if (s && PIECES[s.t].forme === "pont") return (s.r + d) % 2 ? { raison: "choc" } : { d, h, forme: "droit" };
  if (!s || PIECES[s.t].forme === "plat") return { d, h, forme: "droit" };
  if (PIECES[s.t].forme === "pente") return s.r === d ? { d, h: h - PIECES[s.t].h, forme: "pente" } : { raison: "choc" };
  if (PIECES[s.t].forme === "saut" || PIECES[s.t].forme === "porte") return { d, h, forme: PIECES[s.t].forme };
  if (s.r === d) return { d: (d + 1) % 4, h, forme: "virage" };
  if ((s.r + 3) % 4 === d) return { d: (d + 3) % 4, h, forme: "virage" };
  return { raison: "choc" };
}
// simulation complète : la liste des cases traversées avec leur durée, puis le résultat
function simule(niv, P) {
  let { x, z, d, h } = depart(niv), v = 2.1; const pas = [], fini = (ok, raison, plus) => ({ ok, raison, pas, arret: { x, z, d, h, v, ...plus } });
  for (let n = 0; n < 160; n++) {
    if (!dedans(x, z)) return fini(false, x < 0 || z < 0 ? "mur" : "bord");
    if (niv.trou[0] === x && niv.trou[1] === z) { if (h > 0) return fini(false, "chute", { bas: 0 }); return fini(true, "trou"); }
    const r = traverse(P[cle(x, z)], d, h, vide(niv, x, z)); if (r.raison) return fini(false, r.raison, r);
    v = r.forme === "pente" ? Math.min(4.4, v + (h - r.h) * .55) : Math.max(2.1, v * (r.forme === "virage" ? .9 : .95));
    if (r.forme === "saut") {   // la case survolée : hors du plateau ou trop haute, le saut est raté
      const mx = x + DIR[d][0], mz = z + DIR[d][1], dur = haut(P[cle(mx, mz)]) > h + 2, dehors = !dedans(mx, mz);
      pas.push({ x, z, d, ds: d, h, hs: h, forme: dur || dehors ? "droit" : "saut", t: dur || dehors ? 1 / v : .4 / v + .62 }); x = mx; z = mz; if (dehors) return fini(false, x < 0 || z < 0 ? "mur" : "bord"); if (dur) return fini(false, "choc"); x += DIR[d][0]; z += DIR[d][1]; continue; }
    if (r.forme === "porte") { const o = autrePorte(niv, x, z); if (!o) return fini(false, "choc"); const h2 = haut(P[cle(o[0], o[1])]); pas.push({ x, z, d, ds: d, h, hs: h2, forme: "porte", vers: [o[0], o[1]], t: .9 / v + .55 }); h = h2; x = o[0] + DIR[d][0]; z = o[1] + DIR[d][1]; continue; }
    pas.push({ x, z, d, ds: r.d, h, hs: r.h, forme: r.forme, t: (r.forme === "virage" ? .785 : 1) / v });
    d = r.d; h = r.h; x += DIR[d][0]; z += DIR[d][1];
  }
  return fini(false, "boucle");
}
const copie = P => { const o = {}; for (const k in P) o[k] = P[k].slice(); return o; };
// solveur : suit la bille et essaie, case après case, toutes les façons de la porter avec les pièces qui restent.
// Rend jusqu'à « max » solutions : { piles, ajouts: [{x, z, t, r}] dans l'ordre du parcours }.
function resous(niv, P0, reste, max = 1, budget = 400000) {
  const sols = []; let tours = 0; const total = Object.values(reste).reduce((a, b) => a + b, 0);
  function va(x, z, d, h, P, R, A, vus, prof, lim) {
    if (sols.length >= max || ++tours > budget || prof > 40 || !dedans(x, z)) return;
    if (niv.trou[0] === x && niv.trou[1] === z) { if (!h && A.length === lim) sols.push({ piles: P, ajouts: A }); return; }
    const c = cle(x, z), pile = P[c], T = haut(pile), trou = vide(niv, x, z);
    const passe = (P, R, A) => { const r = traverse(P[c], d, h, trou); if (r.raison) return; const V = new Set(vus); const e = c + "/" + d; if (V.has(e)) return; V.add(e); V.add(c);
      if (r.forme === "saut") { const mx = x + DIR[d][0], mz = z + DIR[d][1]; if (!dedans(mx, mz) || haut(P[cle(mx, mz)]) > h + 2) return; V.add(cle(mx, mz)); return va(mx + DIR[d][0], mz + DIR[d][1], d, h, P, R, A, V, prof + 1, lim); }
      if (r.forme === "porte") { const o = autrePorte(niv, x, z); if (!o) return; V.add(cle(o[0], o[1])); return va(o[0] + DIR[d][0], o[1] + DIR[d][1], d, haut(P[cle(o[0], o[1])]), P, R, A, V, prof + 1, lim); }
      va(x + DIR[r.d][0], z + DIR[r.d][1], r.d, r.h, P, R, A, V, prof + 1, lim); };
    if (T === h || (T - 2 === h && sommet(pile)?.t === "pont")) passe(P, R, A);
    if (T >= h || vus.has(c) || !posable(niv, P, x, z, "pont")) return;
    for (const [t, r] of [["rampe", d], ["petite", d], ["virage", d], ["virage", (d + 1) % 4], ["pont", d % 2], ["tremplin", 0], [null, 0]]) {
      if (trou && !pile && t !== "pont") continue;
      if (t && !(R[t] > 0)) continue; const creux = h - T - (t ? PIECES[t].h : 0); if (creux < 0 || (!t && !creux) || (trou && !pile && creux)) continue;
      for (let nc = Math.min(creux >> 1, R.cube || 0); nc >= 0; nc--) {
        const nd = creux - 2 * nc; if (nd > (R.demi || 0)) break;
        const aj = [...Array(nc).fill("cube"), ...Array(nd).fill("demi"), ...(t ? [t] : [])].map(t2 => ({ x, z, t: t2, r: t2 === t ? r : 0 }));
        if (A.length + aj.length > lim) continue;
        const P2 = copie(P), R2 = { ...R }; P2[c] = [...(pile || []), ...aj.map(a => ({ t: a.t, r: a.r }))]; aj.forEach(a => R2[a.t]--);
        passe(P2, R2, [...A, ...aj]);
      }
    }
  }
  const s = depart(niv); for (let lim = 0; lim <= total && !sols.length; lim++) va(s.x, s.z, s.d, s.h, P0, reste, [], new Set(), 0, lim);
  return sols;
}
const etoiles = (lancers, indices) => lancers <= 2 && !indices ? 3 : lancers <= 5 && indices <= 1 ? 2 : 1;

module.exports = { N, DIR, PIECES, autrePorte, cle, haut, sommet, dedans, pilesDe, vide, depart, posable, traverse, simule, resous, etoiles };
