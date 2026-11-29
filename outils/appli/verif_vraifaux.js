// Vérifie la liste de Vrai ou faux express avec le dictionnaire du Mot libre (mots de 4 à 9 lettres) :
// la faute ne doit pas être un mot du dictionnaire ; la bonne orthographe doit y être quand sa longueur le permet.
const V = new Set(require("../../motlibre_mots.json").valid), L = require("./vraifaux_mots.json");
const plat = s => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();
let pb = 0;
for (const niv of ["facile", "normal", "difficile"]) for (const [bon, faux] of L[niv]) {
  const b = plat(bon), f = plat(faux);
  if (b === f) { pb++; console.log("⚠ même mot sans accents (faute d'accent seule) :", niv, bon, faux); }
  if (/^[A-Z]{4,9}$/.test(f) && V.has(f)) { pb++; console.log("❌ la faute est un mot :", niv, faux); }
  if (/^[A-Z]{4,9}$/.test(b) && !V.has(b)) console.log("· absent du dictionnaire (à vérifier) :", niv, bon);
}
console.log(pb ? pb + " problème(s)" : "ok", "—", Object.keys(L).filter(k => k[0] !== "_").map(k => k + " " + L[k].length).join(", "));
