// fabrique et vérifie des niveaux : node gen.mjs (écrit niveaux.json). Tirage fixe : toujours les mêmes niveaux.
import { writeFileSync } from "node:fs"; import { N, pilesDe, resous, simule, cle, dedans } from "./moteur.js";
let g = 7; const al = () => { g = (g * 1664525 + 1013904223) >>> 0; return g / 4294967296; }, ent = n => Math.floor(al() * n), pris = a => a[ent(a.length)];
const nb = p => Object.values(p).reduce((a, b) => a + b, 0);
// spec : pièces utiles, leurres, hauteurs de départ, nombre de blocs fixes, cases traversées au moins, nombre de solutions au plus
const SPECS = [
  ["Première descente", { rampe: 1 }, {}, [2], 0, 3, 1],
  ["Le petit pont", { cube: 1, rampe: 1 }, {}, [2], 1, 4, 1, 1],
  ["Deux étages", { cube: 1, rampe: 2 }, {}, [4], 0, 4, 1],
  ["La demi-marche", { demi: 1, petite: 1, rampe: 1 }, {}, [3], 0, 4, 2],
  ["Premier virage", { virage: 1, rampe: 1 }, {}, [2], 1, 5, 1],
  ["Le détour", { virage: 1, cube: 2, rampe: 1 }, {}, [2], 3, 6, 2, 1],
  ["Haut perché", { virage: 1, cube: 2, rampe: 2 }, { demi: 1 }, [4], 3, 6, 2, 1],
  ["Le zigzag", { virage: 2, cube: 2, rampe: 1 }, {}, [2], 4, 7, 2, 1],
  ["Marches et virages", { virage: 2, cube: 1, demi: 1, petite: 1, rampe: 1 }, {}, [3], 4, 7, 2, 1],
  ["La grande descente", { virage: 2, cube: 4, rampe: 2 }, { demi: 1 }, [4], 5, 8, 2, 1],
];
function essai([nom, util, leurre, hs, nf, long, maxS, pont]) {
  const mur = pris(["x", "z"]), niv = { nom, depart: { mur, i: 1 + ent(4), h: pris(hs) }, trou: [1 + ent(5), 1 + ent(5)], fixes: [], pieces: { ...util } };
  for (const k in leurre) niv.pieces[k] = (niv.pieces[k] || 0) + leurre[k];
  const vu = new Set([cle(...niv.trou)]);
  for (let i = 0; i < nf; i++) { const x = ent(N), z = ent(N); if (vu.has(cle(x, z))) return; vu.add(cle(x, z)); niv.fixes.push([x, z, ...pris([["cube"], ["cube"], ["cube", "cube"], ["demi"]])]); }
  const P = pilesDe(niv), S = resous(niv, P, niv.pieces, maxS + 1, 30000); if (!S.length || S.length > maxS) return;
  const s = S[0]; if (s.ajouts.length !== nb(util)) return; const r = simule(niv, s.piles); if (!r.ok || r.pas.length < long) return;
  const use = new Set(r.pas.map(p => cle(p.x, p.z))), surFixe = niv.fixes.filter(f => use.has(cle(f[0], f[1]))).length; if (pont && !surFixe) return;
  // la bille doit rester loin des coins cachés : note de lisibilité et d'intérêt
  const sol = r.pas.filter(p => !p.h && !p.hs).length;
  return { niv: { ...niv, min: s.ajouts.length }, note: r.pas.length - sol * .7 + surFixe * 1.5 - S.length * .5, r, s };
}
const niveaux = SPECS.map((sp, i) => { let b; for (let t = 0, ok = 0; t < 400000 && ok < 60; t++) { const e = essai(sp); if (e) { ok++; if (!b || e.note > b.note) b = e; } } if (!b) throw Error("rien pour " + sp[0]); return b; });
// Voyage des lettres : un parcours avec deux virages ; les lettres du mot sur le chemin, un chemin plus court existe sans elles
function lettres(mot, util, h, nf) {
  let b; for (let t = 0, ok = 0; t < 600000 && ok < 40; t++) {
    const e = essai(["Le mot " + mot, util, {}, [h], nf, mot.length + 2, 3]); if (!e) continue;
    const c = [...new Set(e.r.pas.map(p => cle(p.x, p.z)))]; if (c.length < mot.length) continue;
    const pos = [...c.keys()].sort(() => al() - .5).slice(0, mot.length).sort((a, b) => a - b); if (pos[0] < 1) continue;
    const niv = { ...e.niv, mot, lettres: pos.map((p, i) => [...c[p].split(",").map(Number), mot[i]]) };
    const S = resous(niv, pilesDe(niv), niv.pieces, 4, 60000); if (!S.length || S.length > 2) continue; ok++;
    const note = e.note + pos[pos.length - 1] * .3; if (!b || note > b.note) b = { niv, note, r: e.r, s: S[0] };
  } if (!b) throw Error("pas de niveau pour " + mot); return b;
}
const L = lettres("CHAT", { virage: 2, cube: 2, rampe: 1 }, 2, 3);
const sortie = { classique: niveaux.map(b => b.niv), lettres: [L.niv] };
writeFileSync(new URL("./niveaux.json", import.meta.url), JSON.stringify(sortie).replace(/\{"nom"/g, '\n{"nom"') + "\n");
for (const b of [...niveaux, L]) console.log(b.niv.nom, JSON.stringify(b.niv.depart), "trou", b.niv.trou, "fixes", JSON.stringify(b.niv.fixes), "pièces", JSON.stringify(b.niv.pieces), "min", b.niv.min, "|", b.r.pas.map(p => p.x + "" + p.z + ":" + p.h + (p.forme === "droit" ? "" : p.forme[0])).join(" "), b.niv.lettres ? JSON.stringify(b.niv.lettres) : "");
