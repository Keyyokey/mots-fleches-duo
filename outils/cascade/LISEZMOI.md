# Cascade — le jeu pivot de Motipop (/cascade)

- `cascade.html` : le jeu complet (HTML, CSS, JavaScript), tel qu'il a été créé dans l'artefact.
- `tuiles/*.webp` : les 26 lettres, la bombe, la pierre, les glaçons (dessins de ChatGPT, 144 px).
- `decor/*.svg` : décor de la bibliothèque (jeu et carte des niveaux).
- `mots.json` : dictionnaire de validation, 130 260 mots de 3 à 10 lettres rangés par longueur (listes de Motipop + formes fléchies de Lexique 383, CC BY-SA 4.0).
- `baloo-2.woff2` : police Baloo 2 (SIL Open Font License).

`python3 outils/site/partage.py` construit `public/cascade.html` et copie ces fichiers dans `public/d/` avec une empreinte (`cascade-t-a-<empreinte>.webp`, `cascade-mots-<empreinte>.json`…), gardés en cache un an par le téléphone.

Les 100 mots cachés, leurs définitions et la recette des 100 niveaux sont dans `cascade.html` (MOTS_CACHES, PROFIL, genNiveau). La progression du joueur reste dans son navigateur (clés `cascade2-…`).
