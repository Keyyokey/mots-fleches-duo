// 24/12 : La Ronde, 3e défi du jour (/la-ronde). On relie les lettres de la roue pour former les mots d'une grille croisée.
// Les grilles restent sur le serveur : la page ne reçoit que celle qu'on ouvre. Grille = { l: lettres, h, w: taille, m: [[mot, ligne, colonne, couché]], b: autres mots acceptés }.
// Résultat = le temps en secondes, compté ici. Étoiles : 3 sans indice, 2 avec un ou deux, 1 au-delà. Mots bonus : +1 point chacun, 5 au plus.
const { defi, calendrier } = require("./defi_jour"), JOURS = require("./outils/laronde/jours.json"), NIV = require("./outils/laronde/niv.json");
const { numDe, grilleDuJour } = calendrier(Date.UTC(2026, 11, 24), JOURS), MAX = 5999;   // même date de départ que dans la page
const etoiles = a => a ? a < 3 ? 2 : 1 : 3;
function juge(g, b, sec) {
  if (sec < g.m.length) return null;   // moins d'une seconde par mot : pas un joueur
  const a = Math.min(99, Math.max(0, Math.floor(Number(b.aide)) || 0)), ok = new Set(g.b.split(" ")), bonus = new Set(String(b.bonus || "").split(" ").filter(m => m && ok.has(m)));
  return { c: Math.max(1, Math.min(MAX, Math.round(sec))), a, et: etoiles(a), plus: Math.min(5, bonus.size) };
}
module.exports = deps => defi({ nom: "laronde", champ: "lr", red: "lrj", max: MAX, numDe, grilleDuJour, NIV, juge, ouvre: g => ({ g }) }, deps);
Object.assign(module.exports, { grilleDuJour, numDe, juge, JOURS, NIV });
