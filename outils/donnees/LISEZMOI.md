# Données de référence de Motipop

- `pays.json` : les 197 pays du monde (193 membres de l'ONU, Vatican et Palestine observateurs, Kosovo et Taïwan reconnus par une partie des États).
  Pour chaque pays : `nom` (usage français), `officiel`, `iso` (code à 2 lettres), `continent`, `statut`, `drapeau` (chemin servi par le site, `/d/flag-xx.svg`).
  Noms : world-countries (ODbL), revus en français (Cap-Vert, Eswatini, Maurice, Suriname, Vatican, République démocratique du Congo…).
- `drapeaux/` : les 197 drapeaux en SVG 4×3, nommés par code ISO (`fr.svg`). Source : flag-icons (MIT). Les mêmes fichiers sont servis par le site dans `public/d/flag-xx.svg`.
- Crédits dans les mentions légales (public/legal.html).
