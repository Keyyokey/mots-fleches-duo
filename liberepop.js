// 24/12 : Libère Pop, 2e défi du jour (/libere-pop). Le joueur envoie ses coups : le serveur les rejoue sur la grille,
// il compte lui-même les coups et les étoiles. Points, progression et classement du jour : defi_jour.js.
const { defi, calendrier } = require("./defi_jour"), JOURS = require("./outils/liberepop/jours.json"), NIV = require("./outils/liberepop/niv.json");
const { numDe, grilleDuJour } = calendrier(Date.UTC(2026, 11, 22), JOURS);   // même date de départ que dans la page
function lire(s) { const m = {}; [...s].forEach((c, i) => { if (c !== ".") (m[c] = m[c] || []).push(i); }); return Object.keys(m).sort().map(k => { const a = m[k], h = a[1] - a[0] === 1; return { h, f: h ? a[0] / 6 | 0 : a[0] % 6, s: h ? a[0] % 6 : a[0] / 6 | 0, n: a.length }; }); }
// coups = « A4C0… » (bloc, case d'arrivée). Rend le nombre de coups si tout est permis et que Pop sort, sinon 0
function rejoue(grille, coups) {
  if (!/^([A-Z][0-5]){1,500}$/.test(coups)) return 0;
  const e = lire(grille), cases = (b, s) => Array.from({ length: b.n }, (_, k) => b.h ? b.f * 6 + s + k : (s + k) * 6 + b.f);
  for (let i = 0; i < coups.length; i += 2) {
    const j = coups.charCodeAt(i) - 65, b = e[j], s = +coups[i + 1]; if (!b || s === b.s || s + b.n > 6) return 0;
    const occ = new Set(e.flatMap((o, x) => x === j ? [] : cases(o, o.s))); for (let q = Math.min(s, b.s); q <= Math.max(s, b.s); q++) if (cases(b, q).some(c => occ.has(c))) return 0;
    b.s = s; if (!j && s === 4) return i + 2 === coups.length ? coups.length / 2 : 0;
  }
  return 0;
}
const etoiles = (c, min, aide) => Math.min(aide ? 2 : 3, c <= min ? 3 : c <= Math.ceil(min * 1.4) ? 2 : 1);
function juge([min, grille], b, sec) { const c = rejoue(grille, String(b.coups || "")), a = b.aide ? 1 : 0; return !c || sec < c * 0.25 ? null : { c, a, et: etoiles(c, min, a) }; }
module.exports = deps => defi({ nom: "liberepop", champ: "lp", red: "lpj", max: 500, numDe, grilleDuJour, NIV, juge }, deps);
Object.assign(module.exports, { grilleDuJour, rejoue, numDe, lire, JOURS, NIV });
