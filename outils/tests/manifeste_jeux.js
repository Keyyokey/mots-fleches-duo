// 15/12 (audit) : le manifeste de l'appli (texte montré à l'installation sur Android) ne cite plus de jeu supprimé
// et nomme les jeux de l'appli. Avant : « 8 jeux … Serpent des mots ». 21/12 : Pays mystère retiré, Cascade ajouté.
const U = process.env.U || "http://localhost:3999";
let n = 0, ko = 0; const ok = (c, m) => { n++; if (!c) ko++; console.log((c ? "✅ " : "❌ ") + m); };
(async () => {
  const m = await (await fetch(U + "/manifest.webmanifest")).json(), d = m.description || "";
  for (const x of ["Serpent", "Wordflush", "Tourniquet", "Culture", "Pays mystère"]) ok(!d.includes(x), "manifeste : pas de « " + x + " » (jeu supprimé)");
  for (const x of ["Mot du jour", "Mot libre", "Magnético", "Mots fléchés", "Mots mêlés", "Tranche-mots", "Vrai ou faux", "Cascade", "Rébus Pop", "Bombe à mots"]) ok(d.includes(x), "manifeste : « " + x + " » est cité");
  const nb = Number((d.match(/(\d+) jeux/) || [])[1]); ok(nb === 10, "manifeste : le nombre de jeux annoncé (" + nb + ") est juste");
  console.log(ko ? ko + " échec(s) sur " + n : "Tout est bon (" + n + ")"); process.exit(ko ? 1 : 0);
})();
