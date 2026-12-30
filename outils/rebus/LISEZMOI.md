# Rébus Pop (/rebus-pop)

20 expressions et 3 niveaux « Sans un mot ». Une partie : attraper les lettres mélangées, résoudre l'énigme avec les objets de la scène, trouver l'expression. « Je sais ! » permet de la tenter avant : carte en or.

- `rebus.html` : la page. `socle.css`, `socle.js` : couleurs, boutons, sons, clavier, compte et points.
- `rebus-pop.js` : Pop dessiné à plat. `rebus-scenes.js` : les scènes et l'ordre des niveaux (`ORDRE`).
- `rebus-enigmes.js` : les énigmes (objets, règles, et `suite` = le prochain bon geste, pour l'ampoule et les tests).
- `rebus.js` : le jeu (album, partie, duel contre le robot). `rebus.css` : son style et ses animations.
- `apercu.jpg` : image montrée quand on partage le lien.

`python3 outils/site/partage.py` construit `public/rebus-pop.html` et deux fichiers à empreinte (`rebus-<empreinte>.css`, `rebus-<empreinte>.js`).

Côté serveur : `rebuspop.js`. La liste `IDS` doit rester la même que celle des scènes (vérifié par `outils/tests/rebuspop.js`).
Points : 10, 15 ou 20 selon les étoiles (seulement ce qui améliore le meilleur score), +10 pour une carte en or, 150 par jour au plus.
