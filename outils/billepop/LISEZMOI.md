# Bille Pop (/bille-pop), 4e défi du jour depuis le 26/12/2026
- `moteur.js` : règles, simulation toujours identique, solveur. Aucun dessin. `moteur.cjs` : la même chose pour le serveur, fabriquée par `outils/site/partage.py`.
- `niveaux.json` : 100 niveaux en 5 univers et 120 plateaux du jour. `node gen.mjs` les fabrique et prouve qu'ils ont une solution.
- `rendu.js` : plateau 3D, décor des univers, caméra, trajet de la bille. `pop3d.js` : Pop, son corps et ses chorégraphies.
- `jeu.js` : partie, inventaire, sons, étoiles, accueil, points et classement du jour. `index.html` et `tete.html` : la page.
- `three-0.186.1.js` : Three.js réduit à ce qui sert, fabriqué depuis `three-entree.js`.
- Serveur : `billepop.js` à la racine (rejoue les pièces posées), avec `defi_jour.js`. Test : `outils/tests/billepop.js`.
- `sons.py` fabrique `sons.mp3` et `sons.json` (bois, verre, marimba, bille qui roule). `vignettes.cjs` photographie les pièces de l'inventaire.
- Vitesse (26/12) : `soude.js` réunit le décor en quelques objets ; `rendu.js` baisse seul la finesse si le téléphone peine (`mesure`, niveaux `FIN`, gardé dans mp-bille-finesse). Ne pas remettre de matière « Physical », ni de masque CSS sur la toile, ni d'ombre au-dessus de 1024.
- Décor (26/12) : `img/fond-*.webp`, cinq décors peints (ChatGPT, d'après la maquette « Le jardin »), affichés derrière la toile par `decor()` dans `jeu.js` ; le plateau, son socle (`socles()` dans `rendu.js`) et Pop restent en 3D. Une fois le rendu changé, refaire les vignettes `img/u0.jpg` à `u4.jpg`.
