# Bille Pop (prototype du 26/12/2026, pas encore sur le site)
- `moteur.js` : règles, simulation toujours identique, solveur. Aucun dessin. Marche dans la page et dans Node.
- `niveaux.json` : les niveaux. `gen.mjs` les fabrique et prouve qu'ils ont une solution (`node gen.mjs`).
- `rendu.js` : plateau 3D (Three.js), animations, toucher. `jeu.js` : partie, inventaire, Pop, sons, étoiles.
- `three-0.186.1.js` : Three.js réduit à ce qui sert, fabriqué depuis `three-entree.js`.
- Essai : servir ce dossier (`python3 -m http.server`) et ouvrir index.html.
