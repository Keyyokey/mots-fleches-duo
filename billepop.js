// 26/12 : Bille Pop, 4e défi du jour (/bille-pop). Le joueur envoie les pièces qu'il a posées : le serveur refait rouler la bille avec
// le même moteur que la page (outils/billepop/moteur.cjs, fabriqué par partage.py). Points, progression, classement du jour : defi_jour.js.
// Résultat = le nombre de lancers. Étoiles : 3 = deux lancers au plus sans indice ; 2 = cinq lancers et un indice au plus ; 1 sinon.
const { defi, calendrier } = require("./defi_jour"), { univers, jours: JOURS } = require("./outils/billepop/niveaux.json"), NIV = univers.flat();
const { PIECES, pilesDe, posable, simule, cle, etoiles } = require("./outils/billepop/moteur.cjs");
const { numDe, grilleDuJour } = calendrier(Date.UTC(2026, 11, 26), JOURS);   // même date de départ que dans la page
// pieces = « x,z,pièce,sens;… » dans l'ordre de pose de chaque pile. Vrai si tout est permis et que la bille arrive dans le trou
function rejoue(niv, pieces) {
  const L = String(pieces || "").split(";").filter(Boolean), P = pilesDe(niv), reste = { ...niv.pieces }; if (L.length > 40) return false;
  for (const s of L) {
    const m = /^([0-5]),([0-5]),([a-z]{3,9}),([0-3])$/.exec(s); if (!m || !Object.hasOwn(PIECES, m[3]) || !(reste[m[3]] > 0)) return false;
    const x = +m[1], z = +m[2], t = m[3]; if (!posable(niv, P, x, z, t)) return false;
    reste[t]--; const k = cle(x, z); (P[k] = P[k] || []).push({ t, r: +m[4] });
  }
  return simule(niv, P).ok;
}
function juge(niv, b, sec) {
  const c = Math.floor(Number(b.lancers)), a = Math.min(99, Math.max(0, Math.floor(Number(b.indices)) || 0)); if (!(c >= 1 && c <= 500) || sec < 1 + c || !rejoue(niv, b.pieces)) return null;
  return { c, a, et: etoiles(c, a) };
}
module.exports = deps => defi({ nom: "billepop", champ: "bp", red: "bpj", max: 500, numDe, grilleDuJour, NIV, juge }, deps);
Object.assign(module.exports, { grilleDuJour, numDe, rejoue, juge, JOURS, NIV });
