# Nuit du 6/12 — contrôle de disposition des 9 jeux et corrections de Bombe à mots

Parti de la dernière version (commits de la tâche de 00h : 472b57a, 24a7185) ; son travail n'a pas été refait.

## 1. Contrôle automatique de disposition

Nouveau test : `outils/tests/disposition.js` (`PW=… node outils/tests/disposition.js`, `JEUX=md,bm` pour n'en lancer que certains, `SHOT=dossier` pour les captures).
Chaque jeu est ouvert en solo au niveau Normal (compte de test créé par /api/p/create, tutoriel passé), à 360×640, 393×740 et 412×915, avec trois relevés espacés (les jeux bougent).
Il fait échouer : texte coupé ou hors de son cadre, lettre de jeu < 18 px, texte d'interface < 12 px, bouton < 44×44 px (touches : 30 px de large, 44 de haut),
chevauchement d'éléments importants, élément hors de l'écran, bulle de Magnético hors du plateau, page ou zone qui défile, bande vide > 25 % de la zone de jeu.

### Résultats par jeu et par taille (avant → après)

| Jeu | 360×640 | 393×740 | 412×915 |
|---|---|---|---|
| Mot du jour | 2 défauts → OK | 1 → OK | 1 → OK |
| Mot libre | 1 → OK | OK | OK |
| Magnético | OK | OK | 1 → OK |
| Tranche-mots | OK | OK | OK |
| Vrai ou faux | OK | OK | OK |
| Mots fléchés | 61 → OK* | 9 → OK* | OK* |
| Mots mêlés | 36 → OK | 36 → OK | 36 → OK |
| Pays mystère | 29 → OK | 1 → OK | OK |
| Bombe à mots | 3 → OK | 3 (+8 avec un mot long dans la bulle) → OK | 3 → OK |

Résultat final : 28/28 (27 cases + « aucune erreur JavaScript »).
\* Mots fléchés passe avec deux exceptions déclarées dans le test, en attente de décision (voir § 5).

### Défauts trouvés et corrections (toutes en CSS, à la fin de `outils/appli/appli.css`)

- **Mot du jour** : « Classement du jour » faisait 28 px de haut → zone de toucher de 44 px, pastille dessinée à l'identique. « Valider » à 11,9 px à 360 px de large → 12 px minimum (aussi Mot libre et Mots fléchés).
- **Mots fléchés** : lettres de la grille à 14,7 px sur 360×640 → 18 px minimum ; touches de 40 px de haut sur écran court → 44 px.
- **Mots mêlés** : lettres de la grille à 13,5–15,1 px → 18 px minimum ; mots à trouver à 14,4–15,7 px → 18 px. Sur 360×640 la grille est un peu moins large (la liste de mots prend une ligne de plus).
- **Pays mystère** : touches à 42 px et barre d'espace à 38 px sur écran court → 44 px ; à 393×740, « 197 pays possibles » était coupé sous le mot (l'arène débordait) → le ticket est un peu moins haut sur les écrans de 700 à 800 px.
- **Bombe à mots** : noms sous les avatars à 11,2 px → 12 px minimum ; lettres d'un mot long dans la bulle à 10,3 px → 12 px minimum, le mot passe sur deux lignes.
- **Magnético** : rien à corriger — la « sortie » vue au départ venait de la boîte d'une bulle qui tourne ; le test mesure maintenant le vrai cercle (4 px de tolérance pour l'écrasement au rebond).
- Commit : `900008e` (contrôle + corrections), ajustement du test dans `6fc6536`.

Captures avant/après : `outils/audit/nuit/captures-2026-12-06/` (Mot du jour 393×740, Mots fléchés 360×640 et 393×740, Mots mêlés 360×640, Pays mystère 393×740, Bombe à mots 360×640).

## 2. Bombe à mots (`outils/appli/jeu_bm.js`, `appli.css`) — commit `6fc6536`

1. **Pseudos longs** : 12 px minimum sous l'avatar, sans déborder de la colonne (vérifié avec un pseudo de 7 caractères, « Juvenal » et « Ordinateur », à 360 et 393 px).
2. **Ancienne syllabe entrevue après une explosion** : cause trouvée — quand le chrono passait sous 3 s, la règle CSS « urgence » (tremblement) écrasait l'animation d'explosion ; la bombe restait affichée avec l'ancienne syllabe jusqu'à la nouvelle. Maintenant l'explosion retire l'urgence, cache la pancarte, et bombe + pancarte ne réapparaissent qu'avec la nouvelle syllabe (solo et à deux).
3. **Bombe invisible pendant un tour** : au début de chaque tour (`tour()` en solo, nouveau tour reçu en multi), une bombe restée « explosée » est remise visible.
4. **Vérifications** : en passant, la mèche ne brûlait pas et la bombe ne rougissait jamais (sa variable de chrono était figée à 0 sur la bombe elle-même) → la bombe suit maintenant le chrono : mèche qui raccourcit, étincelle qui descend, bombe qui rougit.
   Nouveau test `outils/tests/bombe_boum.js` (9/9) : mèche, urgence, visage paniqué, explosion au chrono, pas d'ancienne syllabe, pancarte, tour suivant visible avec visage calme, console sans erreur. Sur l'ancienne version il donnait 6/9 (il reproduit bien le défaut).
   À deux : `bombe_multi.js` 17/17 (passe, cœurs, explosion, syllabes, fin).

## 3. Vérification sur le vrai téléphone

**Non faite.** scrcpy n'est pas installé sur le PC (absent de la liste des applications) et les terminaux ne peuvent pas être pilotés au clavier ; je n'ai donc pas pu voir ni piloter le téléphone. Sons et vibrations non vérifiés.
Vérification en ligne (navigateur du PC, 393×740, visiteur sans compte — le Mot du jour de Juvenal n'a pas été touché), après le déploiement (appli-580e7baabc.css, jeu-bm-85afe48ee3.js en ligne) :
- /appli s'ouvre, 9 jeux sur l'accueil, la page ne défile pas.
- Mot du jour : s'ouvre (36 cases), « Classement du jour » à 44 px. Un premier essai pendant le redémarrage du serveur a donné « Petit souci. Réessaie. » (erreurs 502 du déploiement) ; normal juste après.
- Bombe à mots : syllabe reçue, mot TENTE accepté (+5), l'ordinateur joue, la mèche brûle ; chrono à zéro → explosion, pancarte cachée, nouvelle syllabe (INE) puis bombe et pancarte visibles : pas d'ancienne syllabe entrevue. Noms à 12 px.
- Pays mystère : « 197 pays possibles » bien dans l'arène, touches de 54 px, lettres jouées, ticket doré qui se gratte, dernière lettre « +2 pts » (LAOS).
- Aucune erreur JavaScript dans la console (hors les 502 du redémarrage).

## 4. Tests (avant → après)

| Test | Avant | Après |
|---|---|---|
| appli.js | 28 | 28 |
| appli_multi.js | 30 | 30 |
| rt_api.js | 28 | 34 (6 ajoutés par la tâche de 00h) |
| bombe_multi.js | 17 | 17 |
| pays.js | 10 | 10 |
| lancement.js | 59 | 59 |
| jeux_action.js | 14 | 14 |
| bombe_petit_ecran.js, sons_bombe.js, icone_pays.js (00h) | — | 10, 4, 10 |
| bombe_boum.js (nouveau) | — | 9/9 |
| disposition.js (nouveau) | 13/28 | 28/28 |

Remarque : lancés à la suite sur le même serveur, appli.js, rt_api.js et bombe_multi.js échouent à la création de comptes (limite par adresse 127.0.0.1) ; avec un serveur neuf par test (comme `tout_lancer.sh`), tout passe.

## 5. En attente d'une décision de Juvenal

- **Mots fléchés, définitions dans la grille** : 5,8 à 7,5 px sur 360×640, ~8 px sur 393×740. Les passer à 12 px demanderait des cases plus grandes, donc moins de colonnes (grilles différentes sur petit écran). Déclaré en exception dans le test (minimum 5,5 px) en attendant.
- **Mots fléchés, numéros du mot mystère dans les cases** : 6,8 à 9,7 px. À 12 px ils couvriraient la lettre. Exception dans le test (minimum 6,5 px).
- **Mots mêlés sur 360×640** : lettres et mots à 18 px rendent la grille un peu moins large ; à valider à l'œil (capture fournie).
- **Bombe à mots** : la bombe rougit désormais au fil du chrono (c'était prévu par le dessin mais ne marchait pas) — à confirmer.
