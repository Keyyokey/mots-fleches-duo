# Journal des audits de Motipop

## 23/11/2026 — Restes des anciennes versions

Parcours : les 16 pages (accueil, 7 jeux en solo, règles, mentions) à 1280 px et 390 px sans erreur JavaScript ni débordement ; recherche des anciens noms, des fonctions en double, des clés localStorage, du code mort et des règles périmées ; tests de l'accueil, multijoueur, salons, points, reprise/annulation passés.

### Bugs trouvés et corrigés
1. **Magnético : retouche perdue à la prochaine régénération.** Le style « textes plus lisibles sur mobile » (58fd75b) avait été ajouté à la main dans public/mg.html ; `python3 outils/magnetico/build_mg.py` l'effaçait. Reproduire : lancer build_mg.py puis `git diff public/mg.html`. Corrigé : règle déplacée dans outils/magnetico/mg_style.css, mg.html régénéré (rendu identique).
2. **Règles du Mot du jour périmées.** regles.html décrivait l'ancien classement (« le moins d'essais », « nombre de mots trouvés ») alors que le jeu compte des points depuis a891d79. Corrigé : barème +2 / +1 / +12, classements aux points (égalité : essais puis temps), 5 jetons au 1er du jour.
3. **Règles et tutoriels « À deux » pour des jeux à 4.** Mots fléchés et mots mêlés se jouent jusqu'à 4, mais regles.html et le tutoriel de l'accueil disaient « À deux ». Corrigé en « À plusieurs (2 à 4) » / « À plusieurs ». Descriptions (référencement) de fl.html, mm.html et regles.html alignées (4 joueurs, Mot du jour et Magnético dans la liste des règles).
4. **Code mort.** Accueil : ancienne clé `fl-salon-names` lue dans NAMES jamais utilisé, `saveNames()` et `newCode()` jamais appelés (les codes de salon viennent du serveur). Serveur : `liveInfo()` jamais appelé. Retirés.
5. **Deux tests périmés** (pas des bugs du site) : lancement_1clic.js attendait Culture G lancé sans réglage (le thème se choisit depuis fa65205) ; pages_info.js attendait 4 liens en pied de page (5 depuis la Visite guidée, 261166c). Mis à jour.

Test ajouté : outils/tests/restes_anciennes_versions.js (pages générées à jour, règles conformes, code mort absent, 1280 et 390 px).

### Questions pour Juvenal (rien changé)
- **Page /maquette** : l'ancienne maquette « Mots Fléchés Duo » avec « Poker lettres » est toujours servie (cachée aux moteurs de recherche). La retirer ?
- **Culture G et Tourniquet** : le multijoueur reste à 2 (bandeau « Duo », « Les deux joueurs ont quitté »), alors que les autres jeux vont jusqu'à 4. Voulu ?
- **Tuiles de l'accueil** : Mots fléchés porte l'étiquette « Duo » / « Seul ou à deux » et la Visite guidée dit « Seul ou à deux ! » alors que le jeu va jusqu'à 4. Changer le texte ?
- **Skin « Le Croupier »** (et « La Croupière néon ») : nom hérité de l'époque Poker, alors que le meneur s'appelle maintenant l'Académicien. Renommer ?
- **Wordflush** : le panneau de relance « Relancer à … / ½ pot / Tapis » (pkRaise, rzShow) n'est plus jamais affiché depuis le passage à S'arrêter / Miser + ; à retirer (à voir à l'audit Wordflush du 10/12).
- **Magnético solo** : la partie est enregistrée dans `fl2-solo-mg` mais jamais relue (pas de « Reprendre » pour Magnético). Reprise voulue ou enregistrement à supprimer ?
- **Fichiers inutilisés** (à voir à l'audit performance du 31/12) : public/d/culture-*.js, grilles-*.js, f-playfair-display-*.woff2 ne sont chargés par aucune page ; outils/pages/regles.py contient d'anciennes règles et écraserait regles.html s'il était relancé ; outils/site/sk.js garde l'ancien en-tête complet (mount/fleches/jeux, ~11 Ko, titre « Mots Fléchés Duo ») qui ne sert plus puisque toutes les pages utilisent l'en-tête simple.
- Tests : 11 tests ont encore un chemin Playwright d'une ancienne session et plusieurs utilisent le port 3100 (à harmoniser à l'audit du 11/01) ; sauvegardes.js demande le faux Upstash.

Prochain thème : 26/11 — Mots fléchés.


## 23/11/2026 (soir) — Garde-fous après deux incidents (fait avec Juvenal, hors calendrier)

Incidents :
1. **liveInfo() supprimé par l'audit du matin** alors qu'il sert à la liste des salons → « Serveur occupé » en ligne sur « Mes salons » et à la création de salon. Rétabli (8eacb73). Le test restes_anciennes_versions.js exigeait cette suppression : corrigé, il vérifie maintenant que liveInfo est présent ET appelé.
2. **Mot du jour sur téléphone** : les lettres au-dessus de la grille ressemblaient à un clavier mais ne réagissaient pas, et la consigne était cachée → les visiteurs venus de Facebook repartaient sans jouer. Corrigé (87bb59e : lettres qui écrivent au toucher, bouton Effacer, consigne visible).

Garde-fous ajoutés :
- `bash outils/tests/tout_lancer.sh` : lance TOUS les tests (serveurs 3999 et 3100 démarrés par le script, SOLO_MIN_MS=2000). Résultat ce soir : 31 réussis, 0 en échec. Sautés et pourquoi : faux_upstash.js (outil), magnetico_bulles_passage_trace.js (trace), wordflush_mobile_phases.js (captures d'écran, ne vérifie rien), poker_v2_moteur.js (ancien moteur v2 remplacé par le v3), sauvegardes.js (demande le faux Upstash).
- Tous les tests : `require(process.env.PW||'playwright')` et Chromium via `process.env.CHROMIUM` (fini les chemins d'anciennes sessions). poker_v2_moteur.js : chemin relatif vers poker.js.
- Nouveau test `nouveau_visiteur_mobile.js` : téléphone neuf, navigateur Facebook, 8 pages d'arrivée ; consigne visible, rien qui déborde, tuiles-lettres qui écoutent le toucher, et parcours complet du Mot du jour. Il échoue bien sur l'ancien md.html. Il a trouvé 3 pages sans consigne, corrigées : Mots mêlés (« fais glisser ton doigt sur les lettres d'un mot »), Magnético (« Touche les N syllabes dans l'ordre »), Tourniquet (« Touche un rond pour lire sa définition, puis tape le mot »).
- Magnético : les calculs (53cbda7) avaient été écrits dans public/mg.html ; reportés dans outils/magnetico/mg_engine.js et mg_style.css, page régénérée identique.
- Consigne de l'audit de nuit mise à jour : suite complète AVANT et APRÈS, pas de commit si un test qui passait échoue, recherche de tous les appels avant de supprimer du code, vérification en ligne de l'accueil, de « Mes salons » et du Mot du jour après déploiement, revert immédiat si cassé.


## 26/11/2026 — Mots fléchés

Parcours : solo (ordinateur 1280 px et iPhone 390 px), à deux (un ordinateur + un téléphone, comptes de test), mot mystère, clavier du téléphone, zoom pendant la saisie, niveaux ; lecture complète du moteur de public/fl.html et des règles. Aucune erreur JavaScript, rien ne déborde à 390 px.

Suite complète avant : 36 réussis, 0 en échec. Après : 37 réussis (dont le nouveau test), 0 en échec ; `node --check server.js` OK.
À noter : un passage intermédiaire a vu magnetico.js échouer une fois (« solo : le bon mot ») sans aucun changement à Magnético, puis passer seul et dans la suite finale : test instable à regarder à l'audit des tests du 11/01.
Le 1er essai de correction du zoom faisait échouer table_jeu_mobile.js (« la grille reste là où on l'a mise ») : la vue ne suit maintenant la case en cours que quand celle-ci change, une grille déplacée au doigt reste en place.

### Bugs trouvés et corrigés (public/fl.html)
1. **Mot mystère : +20 à chaque nouvelle proposition.** Une fois le mot trouvé, on pouvait rouvrir la fenêtre et le reproposer : +20 à chaque fois (jusqu'au plafond serveur de 800). À plusieurs c'était pire : le mot trouvé s'affiche dans les cases, le joueur suivant le recopiait et gagnait +20 lui aussi. Reproduire : grille facile n° 1 (`/fleches?go=solo&lvl=facile&n=1`), proposer REPONDRE trois fois → 60 points. Corrigé : la fenêtre ne s'ouvre plus et la proposition est refusée quand le mot mystère est déjà trouvé.
2. **Téléphone, zoom : la fin d'un long mot s'écrivait hors de l'écran.** Le zoom centre la vue sur le mot ; un mot vertical de 8 cases ne tient pas en entier, et les dernières lettres se tapaient dans une case invisible. Reproduire : iPhone, grille normale n° 136, toucher la 1re case de « VILLE DU VIN » et taper 8 lettres. Corrigé : la vue zoomée suit la case en cours quand elle sort de l'écran (le déplacement d'un doigt et la loupe marchent comme avant).
3. **Textes.** En solo, la fenêtre du mot mystère disait « Faux : tu passes ton tour » (il n'y a pas de tours en solo) : phrase masquée en solo. Le message de l'aide 💡 disait « réservée au niveau Facile en duo » alors que le jeu va jusqu'à 4 : « à plusieurs ».

Test ajouté : outils/tests/fleches_mystere_zoom.js (échoue sur l'ancienne page, passe après).

### Questions pour Juvenal (rien changé)
- **Coupure de connexion à deux** : à 3 ou 4 joueurs, un joueur absent plus d'1 minute sort avec 0 point. À deux (d'après le code, lostCheck ne s'applique qu'à partir de 3), rien ne se passe : son tour s'écoule à chaque fois (45 à 90 s d'attente pour l'autre) et il garde ses points. Faut-il appliquer la même règle (0 point, l'autre gagne) ?
- **Règles écrites des mots fléchés** (regles.html) : il manque le bonus +20 quand on termine la grille, la pénalité −2 par lettre fausse en Difficile, et le fait qu'en Normal/Difficile une seule lettre fausse annule tout l'essai (en Facile les bonnes lettres sont gardées). Les ajouter (texte un peu plus long) ?
- Commentaire périmé dans fl.html sur le « format téléphone 8 × 8 » (fin du choix 8×8 depuis c992228) : sans effet, laissé tel quel.


## 30/11/2026 — Le Tourniquet

**Constat principal : le Tourniquet n'est plus jouable.** Depuis bc9a0ef et 4a25914 (29/11, « site motipop.fr fermé »), /rond (et /CODE/rond, /duel/…, le lien court rd) renvoie vers /appli, qui ne propose pas le Tourniquet (8 jeux : Mot du jour, Mot libre, Magnético, Mots fléchés, Mots mêlés, Tranche-mots, Vrai ou faux, Serpent). public/rd.html n'est plus servi (/rd.html → 404). Vérifié dans le navigateur à 390 px (navigateur Facebook) : /rond, /fleches et / arrivent sur l'accueil de l'appli sans erreur JavaScript ni débordement. Comme le jeu est inaccessible, le code de rd.html n'a pas été audité en détail : aucun bug n'y a d'effet pour les joueurs.

Suite complète avant : 13 réussis, 35 en échec. Après : identique (aucun changement de code du site aujourd'hui).
Les 35 échecs sont des **tests périmés**, pas des bugs : ils ouvrent les anciennes pages (/fleches, /motdujour, /culture, /poker, /, /regles…) qui renvoient maintenant vers /appli, et ne trouvent plus les fonctions de test (`window.__t`), les tuiles ou les boutons qu'ils attendent. Les tests de l'appli passent (appli.js, appli_multi.js, rt_api.js, jeux_action.js, serpent.js, score_motipop.js, points_controle.js, supprimer_compte.js, meles_*). La remise à plat de ces tests revient à l'audit des tests du 11/01, après décision de Juvenal (voir ci-dessous).

Vérification complémentaire : le bug du mot mystère corrigé le 26/11 (+20 à chaque proposition) n'existe pas dans la version de l'appli (outils/appli/jeu_fl.js) : le mot mystère s'y remplit avec les cases, sans proposition séparée.

Vérification en ligne impossible depuis cette session (motipop.fr refusé par le réseau de l'audit) ; rien n'a été changé sur le site.

### Questions pour Juvenal (rien changé)
- **Tourniquet** : il n'est plus dans l'appli. Le recréer dans l'appli (comme Mots fléchés et Mots mêlés), ou l'abandonner ? S'il est abandonné : retirer public/rd.html, outils/tests/tourniquet_clavier_mobile.js et « rond » de la liste des jeux de multi_hors_salon dans tout_lancer.sh. Ses points déjà gagnés restent au classement (aucune donnée de joueur touchée).
- **Tests de l'ancien site** (35) : les adapter à l'appli ou retirer ceux des jeux fermés (Culture G, Wordflush, Sudoku, Tourniquet, ancien accueil, salons de l'ancien site) ? Tant qu'ils échouent, la suite ne sert plus de garde-fou pour l'ancien code.
- **Calendrier des audits** : Culture générale (07/12) et Wordflush (10/12) ne sont plus accessibles non plus ; garder ces dates pour la partie serveur seulement, ou les remplacer par les jeux de l'appli (Mot libre, Tranche-mots, Vrai ou faux, Serpent) ?
- **Nouveau visiteur sur téléphone** : le Mot du jour de l'appli (/appli#motdujour) n'affiche aucune consigne (seulement « 6 essais restants »), alors que le garde-fou du 23/11 l'exigeait (test nouveau_visiteur_mobile.js, qui vise encore l'ancienne page). Ajouter une courte ligne du type « Trouve le mot en 6 essais » ? Le clavier de l'écran, lui, écrit bien au toucher.
- Commentaire périmé dans server.js (au-dessus de l'appel à versAppli) : il dit que les anciennes pages s'ouvrent encore depuis l'appli grâce au cookie mp_appli, alors que versAppli ignore ce cookie. Sans effet, laissé tel quel.

Prochain thème : 03/12 — Mots mêlés.


## 07/12/2026 — Culture générale

**Constat** : comme le Tourniquet, la Culture générale n'est plus jouable depuis le 29/11 : /culture, /CODE/culture et /culture?theme=… renvoient vers /appli (302), public/cg.html n'est plus servi (/cg.html → 404), et l'appli n'a pas de Culture générale. L'audit a donc porté sur ce qui reste côté serveur (points, tirage des questions, /d/cg-index.js, /api/cg/q).
L'audit des Mots mêlés du 03/12 n'a pas eu lieu (un seul audit sauté : pas rattrapé en entier) ; `meles_sens_recensement.js` et `meles_repartition.js` passent.

Suite complète avant : 26 réussis, 1 en échec (appli.js, test périmé). Après : 28 réussis (dont le nouveau test), 0 en échec ; `node --check server.js` OK.

### Bug trouvé et corrigé
1. **Points gratuits par l'ancienne voie des pages fermées (server.js, route /api/p/score).** Les anciennes pages de jeu envoyaient leurs points par /api/p/score ; elles sont fermées et l'appli passe par d'autres voies (act, pt, mlp, bombe), mais la route acceptait toujours les points. N'importe quel compte pouvait s'ajouter jusqu'à 1 600 points bruts par « partie » (40 par heure), même en Culture générale qu'on ne peut plus jouer, et donc prendre la tête du classement du jour ou de la semaine et la couronne. Reproduire (ancien code) : créer un compte, `POST /api/p/solo {game:"culture", op:"put", doc:{solo:true, gid:"abc123"}}`, attendre 20 s, `POST /api/p/score {game:"culture", gid:"abc123", solo:true, pts:800, level:"difficile"}` → `add: 1045.5, brut: 1600`. Corrigé : la route refuse les jeux des anciennes pages (fleches, rond, meles, culture, magnetico, sudoku) comme elle refusait déjà poker et mot (« ancienne page fermée »). Aucun point déjà gagné n'est touché. Si une ancienne page rouvre, retirer son jeu de la liste.

Test ajouté : outils/tests/score_anciennes_pages.js (0/7 sur l'ancien code, 7/7 après).
À noter : au 1er passage après correction, pays.js a échoué sans message (délai de 5 min dépassé ?) ; il passe seul deux fois de suite (10/10) et dans la suite finale : test instable à regarder à l'audit des tests du 11/01.
Tests mis à jour : score_motipop.js (la partie de test passe maintenant par Vrai ou faux ; l'ancien repli « formule seule » avait une valeur attendue fausse, 57,4 au lieu de 35,6) ; points_controle.js (la « vraie partie solo » par l'ancienne voie doit maintenant rapporter 0) ; appli.js (périmé depuis le 06/12 : le classement s'ouvre sur « Aujourd'hui » avec le podium, le texte « classement est vide » n'apparaît plus).

### Questions pour Juvenal (rien changé)
- **Points déjà donnés par cette voie** depuis le 29/11 : à vérifier dans /admin (journal des points des jeux fleches/rond/meles/culture/magnetico/sudoku après le 29/11 ; toute partie de ces jeux est forcément fausse puisque les pages étaient fermées). Les retirer ? (rien supprimé)
- **Restes de la Culture générale** encore servis : /d/cg-index.js, /api/cg/q, les 7 400 questions chargées en mémoire au démarrage (catalog.js), public/cg.html, la fiche « Quiz de culture générale » de seo_pages.js. Inoffensifs ; à garder si la Culture G doit revenir dans l'appli, à retirer sinon (à voir à l'audit performance du 31/12).
- Même question qu'au 30/11 : recréer la Culture générale dans l'appli ou l'abandonner ? Et le calendrier : Wordflush (10/12) est aussi fermé.

Prochain thème : 10/12 — Wordflush.

### 07/12 (suite, à la demande de Juvenal) — Wordflush et Culture générale supprimés
Réponse de Juvenal : « supprime Wordflush et Culture générale, garde les questions et photos dans le PC ».
- Sauvegarde envoyée à Juvenal avant suppression : Culture_generale_Motipop.zip (7 459 questions en Excel et JSON, liens et crédits des 4 076 photos Wikimedia, programme telecharger_photos.py pour les récupérer sur le PC, scripts de fabrication). Les photos n'étaient pas sur le serveur (liens Wikimedia) ; tout reste aussi dans l'historique git.
- Retirés : public/poker.html, poker.js (moteur), public/cg.html, public/d/culture-*.js (questions), outils/culture/, outils/culture_*.{js,txt}, outils/wordflush_v3/, tests Wordflush et Culture (dont ceux de outils/tests/ancien/). server.js : moteur poker et messages « pk », routes /api/cg/q et /d/cg-index.js, tirage et lancement des parties de culture ; catalog.js démarre sans fichier de questions ; seo_pages.js et partage.py sans cg.html ni poker.html.
- Gardés exprès : poker_mots.txt (dictionnaire du Mot du jour), jetons et cagnotte des salons, points et historique déjà gagnés à ces jeux (noms dans les classements et fiches), redirections /culture, /poker, /wordflush → /appli (anciens liens partagés).
- Test ajouté : outils/tests/jeux_supprimes.js (12/12). Suite complète : 28 réussis, 0 en échec ; `node --check server.js` OK.
- Calendrier des audits : le thème du 10/12 (Wordflush) n'a plus d'objet.


## 12/12/2026 — Wordflush (thème du 10/12) + rattrapage des Mots mêlés (03/12)

**Lecture du thème** : Wordflush a été supprimé le 07/12 à la demande de Juvenal ; le thème du 10/12 n'avait donc plus d'objet. L'audit a porté sur (1) les restes de Wordflush encore dans le code, (2) les Mots mêlés de l'appli, jamais audités (l'audit du 03/12 avait sauté), seul et à plusieurs, à 390 px.

Suite complète avant : 28 réussis, 0 en échec. Après : 31 réussis (dont les 3 nouveaux tests), 0 en échec ; `node --check server.js` et `appli_rt.js` OK.

### Restes de Wordflush (rien de visible pour les joueurs dans l'appli)
- L'appli (outils/appli) ne mentionne plus Wordflush ; /poker, /wordflush, /CODE/poker renvoient bien vers /appli.
- Restes inoffensifs, laissés tels quels (pages fermées, non servies ou redirigées) : public/accueil.html (carte « Wordflush », tutoriel de l'Académicien, skin « Le Croupier »), public/regles.html (section Wordflush, « les jetons servent uniquement à miser dans Wordflush »), public/maquette.html (« Poker Lettres », « Mots Fléchés Duo »), lobby.js et server.js (noms « Wordflush » / « Partie de Wordflush » dans les listes de jeux, commentaires « poker contre le robot », « jetons du Poker Lettres »), sk.css (`body.sk-poker`), mj.js (`poker`). Rien supprimé : ces noms servent encore à afficher l'historique des parties déjà jouées.
- **À décider (rien changé)** : la route /api/p/conv convertit toujours des points du classement en jetons (4 points = 1 jeton, 500 points / 2 h). Plus aucun écran ne l'appelle, et les jetons ne servent plus à rien depuis la suppression de Wordflush : quelqu'un qui l'appellerait directement perdrait ses points pour rien. Les jetons gagnés aussi (série du Mot du jour, roi du jour : +5) n'ont plus d'usage.

### Mots mêlés
Règle de répartition vérifiée sur les 1 191 grilles réellement jouées (397 par niveau, générateur outils/appli/meles_gen.js) : 4 axes et endroit/envers dans chaque grille, jamais plus de 40 % sur un axe. Le test `meles_sens_recensement.js` vérifiait encore l'ancienne page fermée public/mm.html (297 grilles) : il vérifie maintenant meles_gen.js (toutes les grilles).

### Bugs trouvés et corrigés
1. **Partie à plusieurs : un joueur qui quitte gardait ses points** (appli_rt.js, tous les jeux à plusieurs de l'appli). Contraire à la règle « qui quitte ou perd la connexion repart avec 0 point » : il pouvait même gagner la partie (+5) et recevoir ses points au classement, et son onglet resté ouvert pouvait encore prendre des mots aux autres. Reproduire (ancien code) : Mots mêlés à 3, A prend 6 mots sur 8 puis quitte, B finit la grille → gagnant A, +11,95 pts pour A. Corrigé : à la fin de la partie, les joueurs partis sont ramenés à 0 point (pas de victoire, pas de points au classement) ; après « Quitter », le serveur refuse les coups de ce joueur. Un joueur qui revient avant la fin (actualisation de la page) n'est pas touché.
2. **Mots mêlés à plusieurs : chrono faux sur les téléphones récents** (outils/appli/jeu_mm.js). Le compte à rebours retirait 1/60 s à chaque image : sur un écran à 120 images/s (iPhone Pro, beaucoup d'Android), il descendait deux fois trop vite puis sautait en arrière toutes les 2,5 s ; il se figeait quand l'onglet passait en arrière-plan. Corrigé : il se calcule à partir de l'heure de la dernière mise à jour du serveur.
3. **Mots mêlés seul : chrono bloqué après une pause** (outils/appli/jeu_mm.js). Mettre en pause, actualiser la page puis « Reprendre le jeu » : la partie restait « en pause », le chrono figé à 0:00 ; le temps passé en pause comptait aussi dans la sauvegarde (bonus des 3 minutes perdu). Corrigé : la partie reprise n'est plus en pause, le temps de pause n'est plus compté.

Tests ajoutés (échouent sur l'ancien code, passent après) : outils/tests/multi_quitte_zero.js, meles_chrono_multi.js, meles_pause_reprise.js.

### Questions pour Juvenal (rien changé)
- **Jetons** : depuis la suppression de Wordflush ils ne servent plus. Retirer la conversion points → jetons (/api/p/conv) et l'attribution de jetons (série du Mot du jour, roi du jour) ? Les soldes des joueurs ne seraient pas touchés.
- **Fin de partie à plusieurs** : l'écran de fin affiche maintenant 0 pour un joueur parti (avec la mention « (parti) »). Ça te va ?
- Pages de l'ancien site encore dans public/ (accueil.html, regles.html, maquette.html, fl.html, rd.html, mm.html, md.html…) : non servies ou redirigées ; à archiver à l'audit performance du 31/12 ?

Prochain thème : 14/12 — Magnético.

## 15/12/2026 — Magnético (thème du 14/12, audit lancé le 14 au soir)

**Où** : corrections faites sur le PC (copie locale). Le shell du PC est une machine Linux virtuelle sans accès USB : `adb` n'y existe pas, et aucun Chromium ne peut y être téléchargé (adresse refusée). Les tests à navigateur ont donc tourné dans le conteneur cloud, sur une copie exacte du dépôt du PC (mêmes fichiers, fins de ligne LF). **Téléphone non vérifié** (pas d'adb accessible) ; contrôle visuel à 393×740 dans Chromium à la place. Le `git push` est refusé depuis le PC comme depuis le cloud : le commit est fait sur le PC mais **pas poussé** (à faire par Juvenal : `git push`).

Suite complète avant : 38 réussis, 1 en échec (mg_clone.js, instable). Après (avec le commit 3213bbd de Juvenal, arrivé pendant l'audit) : 40 réussis, 1 en échec (disposition.js, instable : il échoue aussi au hasard sur le code d'avant, 1 fois sur 3, sur un jeu différent à chaque fois ; seul, il passe). `node --check server.js` et `appli_rt.js` OK.

### Bugs trouvés et corrigés
1. **Magnético seul : « Reprendre » relançait une nouvelle partie et le score était perdu** (outils/appli/jeu_mg.js). Fermer l'appli (ou revenir à l'accueil) sur le résultat du 10e mot, avant « Voir mon résultat » : la partie restait gardée, « Reprendre » était proposé, mais il lançait une partie neuve en Normal (quel que soit le niveau joué) ; le score et les points au classement de la partie terminée étaient perdus. Corrigé : la partie reprend sur son écran de fin (score, bilan, points envoyés), « Rejouer » garde le niveau. Test : outils/tests/mg_reprise_fin.js.
2. **Manifeste de l'appli : « 8 jeux … Serpent des mots »** (server.js, texte montré à l'installation sur Android). Serpent des mots est supprimé ; Pays mystère et Bombe à mots manquaient. Corrigé : « 9 jeux … Pays mystère, Bombe à mots ». Test : outils/tests/manifeste_jeux.js.
3. **Test mg_clone.js instable** (le site n'était pas en cause) : le clone ne sort qu'à 20 % des mots (10 mots le rataient 1 fois sur 9), et en Difficile il ne se divise pas quand le plateau a déjà 8 bulles (limite voulue). Le test cherche maintenant sur 30 mots un mot où la division est possible (6 passages réussis de suite).

### Vérifié, sans défaut
Tempo commun à plusieurs (35 s par mot, 8 mots, le premier qui valide gagne le point, erreur = 1,5 s de pause), pièges selon le niveau en solo (Facile 1→2, Normal 1→2, Difficile 2→3, disparaissent 6 s avant la fin), barème solo (syllabes × 10 × rareté + secondes restantes, −5 par erreur, séries), seconde chance absente en Difficile, joueur qui quitte = 0 point (test multi_quitte_zero), défi du jour (mêmes mots pour tous).

### Questions pour Juvenal (rien changé)
- **Défi du jour rejouable avant d'être fini** : on peut lancer le défi, voir les 10 mots, « Annuler la partie », relancer : c'est la 2e partie qui compte (vérifié par l'API : deux lancements acceptés, le 2e classé). Bloquer au 1er lancement (une partie annulée ne compterait plus) ?
- **Calculs « 2 + … = 7 »** mélangés aux mots : ils n'existent que dans l'ancienne page fermée (public/mg.html), pas dans le Magnético de l'appli. Les remettre ? (rien ajouté)
- **Pièges à plusieurs** : toujours 1 puis 2, quel que soit le niveau choisi (en solo ils dépendent du niveau). Les aligner sur le solo ?
- **Reprendre remet le chrono du mot à zéro** (en solo) : quitter puis reprendre redonne tout le temps du mot. À laisser ?
- **Push** : le commit de cet audit attend sur le PC (`git push` depuis Git Bash). Pour que les prochains audits puissent pousser, il faut donner à la tâche planifiée l'accès au dépôt Keyyokey/mots-fleches-duo (à recréer depuis une conversation sur claude.ai).

Prochain thème : 17/12 — accueil, Mot du jour, fenêtre de réglage, tutoriel, classements, Reprendre / Annuler.
