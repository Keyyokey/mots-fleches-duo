# 06/12/2026 : pages d'arrivée pour Google (une par recherche visée), écrites dans public/l/.
# Chaque page : un titre clair, un bouton « Jouer » qui ouvre le jeu dans l'appli, des explications lisibles et des liens vers les autres pages.
# Lancé par partage.py ; peut aussi se lancer seul : python3 outils/site/pages_google.py
import glob, html, json, os, re

RAC = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
PUB = os.path.join(RAC, "public")
SITE = "https://motipop.fr"
OUT = os.path.join(PUB, "l")


def fichier(motif):
    f = sorted(glob.glob(os.path.join(PUB, "d", motif)), key=os.path.getmtime)
    return "/d/" + os.path.basename(f[-1]) if f else ""


NUNITO, INTER = fichier("f-nunito-*.woff2"), fichier("f-inter-*.woff2")
IMG = {"fl": fichier("appli-fleches-*.webp"), "mm": fichier("appli-meles-*.webp"), "cs": fichier("appli-cascade-*.webp"), "mg": fichier("appli-magnetico-*.webp"), "pop": fichier("pop-bonjour-*.webp"), "pop2": fichier("pop-explique-*.webp")}

# ---------- contenu ----------
PAGES = [
    {
        "slug": "mots-fleches-gratuits", "jeu": "fl", "img": "fl", "court": "Mots fléchés",
        "title": "Mots fléchés gratuits en ligne, grandes cases, sans inscription — Motipop",
        "desc": "Près de 2 000 grilles de mots fléchés gratuites, en Facile, Normal et Difficile. Grandes cases sur téléphone, sans inscription, seul ou à plusieurs.",
        "h1": "Mots fléchés gratuits en ligne",
        "chapo": "Près de 2 000 grilles, du Facile au Difficile. Des cases larges et des lettres bien lisibles, sur téléphone comme sur ordinateur. Sans inscription, sans téléchargement.",
        "etapes": [("Choisis ton niveau", "Facile pour se mettre en route, Normal pour le plaisir, Difficile pour les amateurs de vocabulaire."),
                   ("Touche une définition", "La case de départ s'allume. Tape le mot avec le clavier en bas de l'écran, puis « Valider »."),
                   ("Trouve le mot mystère", "Les cases numérotées forment un dernier mot, avec un indice sous la grille.")],
        "blocs": [("Pensé pour le téléphone", "Sur téléphone, les grilles font 8 cases sur 8 : chaque case est assez grande pour être touchée du doigt sans se tromper. Sur ordinateur, tu retrouves le format classique de 10 colonnes."),
                  ("Seul ou à plusieurs", "Tu peux jouer seul à ton rythme, ou ouvrir un salon et inviter des proches par WhatsApp : vous remplissez la même grille, chacun votre tour, et le meilleur score gagne."),
                  ("Tes points comptent", "Chaque mot trouvé te rapporte des points. Avec un pseudo, ils entrent au classement du jour, de la semaine et du mois.")],
        "faq": [("Les mots fléchés de Motipop sont-ils vraiment gratuits ?", "Oui. Toutes les grilles sont gratuites et se jouent sans compte. Le pseudo sert seulement à garder tes points et à apparaître au classement."),
                ("Faut-il télécharger une application ?", "Non. Le jeu s'ouvre dans le navigateur du téléphone, de la tablette ou de l'ordinateur. Tu peux l'ajouter à l'écran d'accueil pour le retrouver d'un geste."),
                ("Quelle différence avec les mots croisés ?", "Dans les mots fléchés, les définitions sont écrites dans la grille, dans des cases avec une flèche qui indique le sens du mot. Il n'y a pas de liste de définitions à côté de la grille."),
                ("Je suis bloqué sur un mot, que faire ?", "Passe à une autre définition : les lettres trouvées ailleurs t'aideront à revenir sur le mot difficile.")],
    },
    {
        "slug": "mots-fleches-faciles", "jeu": "fl", "img": "fl", "court": "Mots fléchés faciles",
        "title": "Mots fléchés faciles gratuits, pour débuter en douceur — Motipop",
        "desc": "Des grilles de mots fléchés faciles et gratuites, avec des définitions simples et des cases larges. Idéal pour débuter ou pour une pause tranquille.",
        "h1": "Mots fléchés faciles",
        "chapo": "Des définitions simples, des mots courants et de grandes cases. De quoi passer un bon moment sans se casser la tête, et progresser à son rythme.",
        "etapes": [("Ouvre le jeu", "Touche « Jouer aux mots fléchés » : le jeu s'ouvre tout de suite, sans compte à créer."),
                   ("Choisis « Facile »", "Le niveau Facile propose des mots courts et des définitions directes."),
                   ("Remplis la grille", "Touche une définition, écris le mot et valide. Les bonnes lettres se colorent.")],
        "blocs": [("Des grilles faites pour commencer", "Le niveau Facile utilise des mots du quotidien et des définitions sans piège. C'est le bon endroit pour découvrir les mots fléchés ou pour reprendre l'habitude."),
                  ("Lisible sans lunettes de lecture", "Sur téléphone, la grille fait 8 cases sur 8 : les lettres sont grandes et le clavier est large. On joue sans plisser les yeux."),
                  ("Quand tu es prêt, monte d'un cran", "Les niveaux Normal et Difficile attendent ceux qui veulent un peu plus de défi. Tu changes de niveau quand tu veux.")],
        "faq": [("Combien de grilles faciles y a-t-il ?", "Plusieurs centaines, et elles font partie des près de 2 000 grilles du jeu. Tu n'en verras pas le bout de sitôt."),
                ("Les mots fléchés sont-ils bons pour la mémoire ?", "Ils font travailler le vocabulaire et l'attention, et c'est surtout un plaisir. Une grille par jour est une bonne habitude."),
                ("Puis-je jouer avec mes petits-enfants ?", "Oui. Ouvre un salon et envoie-leur le lien par WhatsApp : vous jouez sur la même grille, chacun depuis son téléphone.")],
    },
    {
        "slug": "mots-meles-gratuits", "jeu": "mm", "img": "mm", "court": "Mots mêlés",
        "title": "Mots mêlés gratuits en ligne, des dizaines de thèmes — Motipop",
        "desc": "Près de 1 200 grilles de mots mêlés gratuites, rangées par thèmes : animaux, cuisine, jardin, voyages, régions de France. Sans inscription.",
        "h1": "Mots mêlés gratuits en ligne",
        "chapo": "Près de 1 200 grilles rangées par thèmes : animaux, cuisine, jardin, voyages, régions de France et bien d'autres. Les mots à trouver sont écrits au-dessus de la grille.",
        "etapes": [("Choisis un thème", "Chaque grille a son thème et sa liste de mots."),
                   ("Repère un mot", "Les mots se cachent dans tous les sens : à l'endroit, à l'envers, en diagonale."),
                   ("Glisse le doigt", "Glisse du début à la fin du mot, ou touche sa première puis sa dernière lettre.")],
        "blocs": [("Un jeu calme et prenant", "Les mots mêlés se jouent sans se presser. Le chronomètre est là pour ceux qui aiment battre leur record, pas pour mettre la pression."),
                  ("Des grilles lisibles", "Les lettres sont grandes et bien espacées, et chaque mot trouvé se colore dans la grille et se barre dans la liste."),
                  ("À plusieurs aussi", "Dans un salon, chaque mot ne compte qu'une fois : le plus rapide le prend. Une bonne façon de jouer en famille.")],
        "faq": [("Comment trouver les mots plus vite ?", "Cherche d'abord la première lettre du mot, puis regarde autour d'elle si la deuxième lettre suit, dans les huit directions."),
                ("Les mots mêlés sont-ils gratuits ?", "Oui, toutes les grilles sont gratuites et se jouent sans compte."),
                ("Peut-on jouer sur tablette ?", "Oui, sur tablette, téléphone ou ordinateur, directement dans le navigateur.")],
    },
    {
        "slug": "jeu-mot-du-jour", "jeu": "md", "img": "pop2", "court": "Mot du jour",
        "title": "Mot du jour : le jeu du mot à deviner en 6 essais — Motipop",
        "desc": "Chaque jour, un nouveau mot de 6 ou 7 lettres à deviner en 6 essais, le même pour tous. La première lettre est donnée. Gratuit, en français.",
        "h1": "Le Mot du jour",
        "chapo": "Un mot de 6 ou 7 lettres, le même pour tout le monde, à trouver en 6 essais. La première lettre est donnée. Un nouveau mot chaque jour à minuit.",
        "etapes": [("Propose un mot", "Écris un mot de la bonne longueur qui commence par la lettre donnée, puis valide."),
                   ("Lis les couleurs", "Une case verte : la lettre est à la bonne place. Cerclée de jaune : elle est dans le mot, mais ailleurs. Grise : elle n'y est pas."),
                   ("Trouve en 6 essais", "Sers-toi des indices pour resserrer ta recherche. Moins d'essais, plus de points.")],
        "blocs": [("Le même mot pour tous", "Tout le monde cherche le même mot le même jour. De quoi en parler à table, ou comparer son résultat avec ses amis en le partageant."),
                  ("Un rendez-vous de quelques minutes", "Une partie dure le temps d'un café. C'est la petite gymnastique de l'esprit à glisser dans sa journée."),
                  ("Des points pour le classement", "Moins tu utilises d'essais, plus tu marques de points. Et chaque jour, le meilleur joueur de Motipop, tous jeux confondus, est couronné Roi ou Reine du jour.")],
        "lien_sol": True,
        "faq": [("Le Mot du jour est-il gratuit ?", "Oui, entièrement gratuit et sans inscription."),
                ("À quelle heure change le mot ?", "À minuit, heure de Paris."),
                ("En quoi est-ce différent d'autres jeux du même genre ?", "Le mot fait 6 ou 7 lettres, la première lettre est donnée, et tes points entrent dans le classement de Motipop avec ceux de tous les autres jeux.")],
    },
    {
        "slug": "jeux-pour-seniors", "jeu": "", "img": "pop", "court": "Jeux pour seniors",
        "title": "Jeux de mots gratuits pour seniors, simples et lisibles — Motipop",
        "desc": "Mots fléchés, mots mêlés, Mot du jour : des jeux de mots gratuits, lisibles et faciles à prendre en main, sur téléphone, tablette ou ordinateur.",
        "h1": "Des jeux de mots pour les seniors",
        "chapo": "Des jeux simples à prendre en main, de grandes lettres et aucun compte obligatoire. Juste le plaisir des mots, seul ou en famille.",
        "etapes": [("Ouvre Motipop", "Sur ton téléphone, ta tablette ou ton ordinateur, dans le navigateur. Rien à installer."),
                   ("Choisis un jeu", "Mot du jour, mots fléchés, mots mêlés, et d'autres jeux à découvrir."),
                   ("Joue à ton rythme", "Pas de compte obligatoire. Un pseudo, si tu le souhaites, pour garder tes points.")],
        "blocs": [("Lisible avant tout", "Les grilles sont pensées pour le téléphone : grandes cases, lettres épaisses, clavier large. Tout se fait du bout du doigt."),
                  ("Pour garder l'esprit vif", "Chercher ses mots, se souvenir d'une définition, repérer une lettre dans une grille : c'est un exercice agréable pour la mémoire et l'attention."),
                  ("Pour jouer avec ses proches", "Ouvre un salon et invite enfants et petits-enfants par WhatsApp. Chacun joue depuis chez soi, sur la même grille.")],
        "faq": [("Est-ce gratuit ?", "Oui, tous les jeux sont gratuits."),
                ("Faut-il créer un compte ?", "Non. Le pseudo est facultatif : il sert seulement à garder tes points et à apparaître au classement."),
                ("Je ne suis pas à l'aise avec le téléphone, est-ce compliqué ?", "Non. Chaque jeu s'explique en trois étapes, et le bouton « Comment jouer » est toujours là pour revoir les règles.")],
        "liste": True,
    },
    {
        "slug": "jeux-de-mots-gratuits", "jeu": "", "img": "pop", "court": "Jeux de mots",
        "title": "Jeux de mots gratuits en ligne, seul ou entre amis — Motipop",
        "desc": "10 jeux de mots gratuits : Mot du jour, Rébus Pop, Cascade, mots fléchés, mots mêlés, Magnético, Bombe à mots et d'autres. Seul ou entre amis, sans inscription.",
        "h1": "Jeux de mots gratuits en ligne",
        "chapo": "Dix jeux de lettres et de vocabulaire, gratuits et en français. À jouer seul pour se détendre, ou entre amis pour se lancer des défis.",
        "etapes": [("Ouvre Motipop", "Le site s'ouvre directement dans le navigateur, sans téléchargement."),
                   ("Choisis ton jeu", "Un mot à deviner, une grille à remplir, des syllabes à attraper ou une bombe à désamorcer."),
                   ("Grimpe au classement", "Tes points comptent pour le classement du jour, de la semaine et du mois.")],
        "blocs": [("Des jeux pour tous les goûts", "Des jeux calmes comme les mots fléchés et les mots mêlés, des jeux rapides comme Tranche-mots et Vrai ou faux, et des jeux à plusieurs comme la Bombe à mots."),
                  ("Entre amis, en direct", "Ouvre un salon, envoie le lien par WhatsApp, et jouez ensemble en direct, chacun sur son téléphone."),
                  ("Une couronne à gagner", "Chaque jour, chaque semaine et chaque mois, le meilleur joueur est couronné Roi ou Reine, et sa médaille reste sur son profil.")],
        "faq": [("Combien de jeux y a-t-il ?", "Dix : Mot du jour, Rébus Pop, Cascade, Mot libre, Magnético, Tranche-mots, Vrai ou faux, mots fléchés, mots mêlés et Bombe à mots."),
                ("Est-ce gratuit ?", "Oui, tous les jeux sont gratuits et se jouent sans inscription."),
                ("Peut-on jouer à plusieurs ?", "Oui, la plupart des jeux se jouent à plusieurs, en direct, dans un salon.")],
        "liste": True,
    },
    {   # 22/12 : le jeu pivot
        "slug": "jeu-cascade", "jeu": "cs", "img": "cs", "court": "Cascade", "og": "apercu-cascade-*.jpg",
        "title": "Cascade : jeu de lettres gratuit, forme des mots en chaîne — Motipop",
        "desc": "Échange deux lettres, forme un mot et regarde les autres tomber en cascade. 100 niveaux et 100 mots cachés. Gratuit, en français, sans inscription.",
        "h1": "Cascade, le jeu de lettres en chaîne",
        "chapo": "Échange deux lettres voisines pour former un mot : il éclate, les lettres tombent et d'autres mots se forment. 100 niveaux, et un mot caché à trouver dans chacun.",
        "etapes": [("Échange deux lettres", "Fais glisser une lettre vers sa voisine. L'échange compte s'il forme un mot de 3 lettres ou plus."),
                   ("Profite de la cascade", "Le mot éclate, les lettres du dessus tombent. Si un autre mot se forme, tes points se multiplient."),
                   ("Trouve le mot caché", "Une définition s'affiche au-dessus de la grille. Le mot trouvé entre dans ton dictionnaire et aide à gagner la 3e étoile.")],
        "blocs": [("Un dictionnaire à remplir", "Tu commences avec un livre vide. Chaque niveau cache un mot, de la maison aux sentiments : à toi de réunir les 100."),
                  ("Une difficulté qui monte doucement", "Les premiers niveaux se jouent sans effort. Puis arrivent les lettres gelées, les pierres, les bombes et les niveaux contre la montre, l'un après l'autre."),
                  ("Ta progression te suit", "Avec un pseudo, gratuit, tu retrouves tes étoiles et ton dictionnaire sur ton téléphone comme sur ton ordinateur, et tu marques des points au classement.")],
        "faq": [("Le jeu Cascade est-il gratuit ?", "Oui, les 100 niveaux sont gratuits et se jouent sans inscription. Rien n'est à vendre dans le jeu."),
                ("Quels mots sont acceptés ?", "Plus de 130 000 mots français de 3 à 10 lettres, avec les pluriels et les verbes conjugués. Ils se lisent de gauche à droite ou de haut en bas."),
                ("Comment ouvrir les niveaux suivants ?", "Il faut réussir le niveau précédent et avoir assez d'étoiles. Tu peux rejouer un ancien niveau pour en gagner d'autres."),
                ("Faut-il télécharger une application ?", "Non. Cascade s'ouvre dans le navigateur du téléphone, de la tablette ou de l'ordinateur.")],
    },
    {
        "slug": "jeu-magnetico", "jeu": "mg", "img": "mg", "court": "Magnético",
        "title": "Magnético : le jeu des syllabes à remettre dans l'ordre — Motipop",
        "desc": "Lis la définition et attrape les syllabes dans le bon ordre pour former le mot. Un défi du jour, seul ou à plusieurs. Gratuit, sans inscription.",
        "h1": "Magnético, le jeu des syllabes",
        "chapo": "Une définition, des syllabes qui rebondissent, et un mot à reconstituer avant la fin du temps. Gratuit, seul ou à plusieurs.",
        "etapes": [("Lis la définition", "Elle s'affiche en haut de l'écran."),
                   ("Touche les syllabes dans l'ordre", "Elles viennent se ranger dans les cases, et le mot se valide tout seul."),
                   ("Évite les pièges", "Une mauvaise syllabe coûte 5 points. Plus tu es rapide, plus tu en gagnes.")],
        "blocs": [("Dix mots par partie", "Tu as 30 secondes par mot en Facile, 26 en Normal et 22 en Difficile. Une partie tient dans une pause."),
                  ("Le défi du jour", "Chaque jour, les mêmes dix mots pour tout le monde et un classement à part. Tu peux ensuite partager ton résultat."),
                  ("À plusieurs, en direct", "Ouvre un salon et invite tes proches : tout le monde cherche le même mot, et le premier qui le forme gagne le point.")],
        "faq": [("Magnético est-il gratuit ?", "Oui, entièrement gratuit et sans inscription. Le pseudo sert à garder tes points et à entrer au classement."),
                ("À qui s'adresse le jeu ?", "À tous ceux qui aiment les mots. Le niveau Facile n'a pas de piège, le Difficile propose surtout des mots longs."),
                ("Combien de joueurs peuvent jouer ensemble ?", "Jusqu'à 4 joueurs, chacun sur son téléphone ou son ordinateur.")],
    },
]

JEUX = [("md", "Mot du jour", "Un mot à deviner en 6 essais, le même pour tous."), ("cs", "Cascade", "Échange deux lettres, fais tomber les mots en cascade et remplis ton dictionnaire."), ("fl", "Mots fléchés", "Près de 2 000 grilles, du Facile au Difficile."),
        ("mm", "Mots mêlés", "Des mots cachés dans tous les sens, par thèmes."), ("mg", "Magnético", "Attrape les syllabes dans l'ordre pour former le mot."),
        ("ml", "Mot libre", "Des mots de 4 à 9 lettres, de plus en plus longs."), ("tm", "Tranche-mots", "Tranche les syllabes au vol pour écrire le mot."),
        ("vf", "Vrai ou faux", "Bien écrit ou pas ? Réponds vite."),
        ("bm", "Bombe à mots", "Un mot avant que ça saute, à tour de rôle.")]

e = lambda s: html.escape(s, quote=True)


def lien_jeu(p):
    return "/appli#jeu/" + p["jeu"] if p["jeu"] else "/appli"


def cta_txt(p):
    return {"fl": "Jouer aux mots fléchés", "mm": "Jouer aux mots mêlés", "md": "Jouer au Mot du jour", "cs": "Jouer à Cascade", "mg": "Jouer à Magnético"}.get(p["jeu"], "Choisir un jeu")


CSS = """@font-face{font-family:Nunito;font-weight:200 1000;font-display:swap;src:url(%(n)s) format("woff2")}
@font-face{font-family:Inter;font-weight:100 900;font-display:swap;src:url(%(i)s) format("woff2")}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%%}
body{margin:0;background:#24113d;color:#fff3df;font:400 1.2rem/1.65 Inter,system-ui,sans-serif}
a{color:#ffd23f}
a:focus-visible,.cta:focus-visible,summary:focus-visible{outline:3px solid #ffd23f;outline-offset:3px}
.w{width:min(1040px,100%%);margin:0 auto;padding:0 22px}
header.top{display:flex;align-items:center;justify-content:space-between;padding:16px 0}
.logo{font:1000 1.6rem/1 Nunito,sans-serif;color:#fff3df;text-decoration:none;letter-spacing:-.01em}
.logo b{color:#ffd23f}
.top a.app{font:800 1.05rem Nunito,sans-serif;color:#fff3df;text-decoration:none;padding:10px 16px;border-radius:14px;background:#3b1d5c}
.hero{display:grid;grid-template-columns:1.15fr .85fr;gap:36px;align-items:center;padding:28px 0 46px}
h1{font:1000 clamp(2.3rem,6vw,3.6rem)/1.04 Nunito,sans-serif;margin:0 0 18px;letter-spacing:-.02em;color:#fff}
.chapo{font-size:1.32rem;line-height:1.55;margin:0 0 28px;color:#e2d3f2;max-width:34em}
.cta{display:inline-flex;align-items:center;justify-content:center;min-height:68px;padding:0 34px;border-radius:22px;background:#ffd23f;color:#2a0f1a;font:1000 1.45rem Nunito,sans-serif;text-decoration:none;box-shadow:0 6px 0 #c79a00;transition:transform .12s,box-shadow .12s}
.cta:hover{transform:translateY(-2px);box-shadow:0 8px 0 #c79a00}
.cta:active{transform:translateY(4px);box-shadow:0 2px 0 #c79a00}
.sous{margin:16px 0 0;font-size:1.05rem;color:#c9b6e0}
.vis{justify-self:center;position:relative}
.vis img.tel{display:block;width:min(300px,72vw);height:auto;border-radius:34px;border:8px solid #45265f;box-shadow:0 26px 60px rgba(10,2,20,.55)}
.vis img.pop{display:block;width:min(320px,70vw);height:auto;filter:drop-shadow(0 22px 40px rgba(10,2,20,.5))}
section{padding:46px 0;border-top:1px solid rgba(226,211,242,.14)}
h2{font:1000 clamp(1.7rem,4vw,2.2rem)/1.15 Nunito,sans-serif;margin:0 0 24px;color:#fff}
ol.et{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(3,1fr);gap:18px;counter-reset:e}
ol.et li{counter-increment:e;background:#3b1d5c;border-radius:22px;padding:24px 22px}
ol.et li::before{content:counter(e);display:grid;place-items:center;width:48px;height:48px;border-radius:50%%;background:#ffd23f;color:#2a0f1a;font:1000 1.5rem Nunito,sans-serif;margin-bottom:14px}
ol.et h3{font:900 1.3rem/1.2 Nunito,sans-serif;margin:0 0 8px;color:#fff}
ol.et p{margin:0;color:#e2d3f2}
.blocs{display:grid;gap:30px;max-width:46em}
.blocs h3{font:900 1.4rem/1.2 Nunito,sans-serif;margin:0 0 6px;color:#ffd23f}
.blocs p{margin:0}
.jeux{display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:14px;list-style:none;margin:0;padding:0}
.jeux a{display:block;height:100%%;padding:20px 22px;border-radius:20px;background:#45265f;color:#fff3df;text-decoration:none;border:2px solid transparent}
.jeux a:hover{border-color:#ffd23f}
.jeux b{display:block;font:1000 1.3rem Nunito,sans-serif;color:#fff;margin-bottom:4px}
.jeux span{color:#e2d3f2;font-size:1.08rem}
details{border-bottom:1px solid rgba(226,211,242,.16);padding:4px 0;max-width:46em}
summary{cursor:pointer;font:800 1.25rem/1.4 Nunito,sans-serif;padding:14px 0;color:#fff;list-style-position:outside}
details p{margin:0 0 16px;color:#e2d3f2}
.fin{text-align:center;padding:56px 0 64px}
.fin p{font-size:1.3rem;margin:0 0 24px;color:#e2d3f2}
.voir{display:flex;flex-wrap:wrap;gap:10px;margin:0;padding:0;list-style:none}
.voir a{display:inline-block;padding:12px 18px;border-radius:14px;background:#3b1d5c;color:#fff3df;text-decoration:none;font:800 1.05rem Nunito,sans-serif}
.voir a:hover{background:#4a2a6e}
footer{padding:28px 0 40px;color:#b9a5d2;font-size:1rem;border-top:1px solid rgba(226,211,242,.14)}
footer a{color:#e2d3f2}
@media(max-width:820px){.hero{grid-template-columns:1fr;gap:28px;padding-top:12px;text-align:center}.chapo{margin-left:auto;margin-right:auto}.vis img.tel{width:min(230px,62vw)}.vis img.pop{width:min(190px,50vw)}ol.et{grid-template-columns:1fr}.cta{width:100%%}}
@media(prefers-reduced-motion:reduce){.cta{transition:none}}
"""


def construit(p):
    can = SITE + "/" + p["slug"]
    img = IMG.get(p["img"], "")
    tel = p["img"] in ("fl", "mm", "cs", "mg")
    alt = {"fl": "Une grille de mots fléchés sur Motipop", "mm": "Une grille de mots mêlés sur Motipop", "cs": "Un niveau de Cascade : une grille de lettres et un mot caché à trouver", "mg": "Une partie de Magnético : des syllabes à remettre dans l'ordre"}.get(p["img"], "Pop, la mascotte de Motipop")
    vis = ('<div class="vis"><img class="%s" src="%s" alt="%s" width="%d" height="%d" fetchpriority="high"></div>' % ("tel" if tel else "pop", img, e(alt), 540 if tel else 600, 960 if tel else 600)) if img else ""
    autres = [q for q in PAGES if q["slug"] != p["slug"]]
    ld = [{"@context": "https://schema.org", "@type": "WebPage", "name": p["h1"], "url": can, "inLanguage": "fr-FR", "description": p["desc"], "isPartOf": {"@type": "WebSite", "name": "Motipop", "url": SITE + "/"}},
          {"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [{"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in p["faq"]]}]
    if p["jeu"]:
        ld.append({"@context": "https://schema.org", "@type": "VideoGame", "name": p["h1"], "url": can, "genre": "Jeu de mots", "gamePlatform": ["Navigateur web", "Android", "iOS"], "inLanguage": "fr", "isAccessibleForFree": True,
                   "offers": {"@type": "Offer", "price": "0", "priceCurrency": "EUR"}, "publisher": {"@type": "Organization", "name": "Motipop", "url": SITE + "/"}})
    h = []
    h.append('<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#24113d">')
    h.append("<title>%s</title><meta name=\"description\" content=\"%s\"><link rel=\"canonical\" href=\"%s\">" % (e(p["title"]), e(p["desc"]), can))
    h.append('<link rel="icon" href="/favicon.svg"><link rel="apple-touch-icon" href="/apple-touch-icon.png">')
    h.append('<meta property="og:type" content="website"><meta property="og:site_name" content="Motipop"><meta property="og:locale" content="fr_FR"><meta property="og:url" content="%s"><meta property="og:title" content="%s"><meta property="og:description" content="%s"><meta property="og:image" content="%s"><meta name="twitter:card" content="%s">' % (can, e(p["h1"] + " — Motipop"), e(p["desc"]), SITE + (fichier(p["og"]) if p.get("og") else "/motipop-512.png"), "summary_large_image" if p.get("og") else "summary"))
    h.append('<link rel="preload" href="%s" as="font" type="font/woff2" crossorigin>' % NUNITO)
    h.append("<style>" + CSS % {"n": NUNITO, "i": INTER} + "</style>")
    h.append('<script type="application/ld+json">' + json.dumps(ld, ensure_ascii=False).replace("<", "\\u003c") + "</script></head><body>")
    h.append('<div class="w"><header class="top"><a class="logo" href="/appli">Moti<b>pop</b></a><a class="app" href="/appli">Tous les jeux</a></header>')
    h.append('<main><div class="hero"><div><h1>%s</h1><p class="chapo">%s</p><a class="cta" href="%s">%s</a><p class="sous">Gratuit, sans inscription, sans téléchargement.</p></div>%s</div>' % (e(p["h1"]), e(p["chapo"]), lien_jeu(p), e(cta_txt(p)), vis))
    h.append('<section><h2>Comment jouer</h2><ol class="et">' + "".join("<li><h3>%s</h3><p>%s</p></li>" % (e(a), e(b)) for a, b in p["etapes"]) + "</ol></section>")
    if p.get("liste"):
        h.append('<section><h2>Les jeux de Motipop</h2><ul class="jeux">' + "".join('<li><a href="/appli#jeu/%s"><b>%s</b><span>%s</span></a></li>' % (i, e(n), e(t)) for i, n, t in JEUX) + "</ul></section>")
    h.append('<section><h2>Pourquoi jouer sur Motipop</h2><div class="blocs">' + "".join("<div><h3>%s</h3><p>%s</p></div>" % (e(a), e(b)) for a, b in p["blocs"]) + "</div></section>")
    h.append('<section><h2>Questions fréquentes</h2>' + "".join("<details><summary>%s</summary><p>%s</p></details>" % (e(q), e(a)) for q, a in p["faq"]) + "</section>")
    sol = '<li><a href="/solution">Solution du mot du jour d\'hier</a></li>' if p.get("lien_sol") else ""
    h.append('<section><h2>À voir aussi</h2><ul class="voir">' + sol + "".join('<li><a href="/%s">%s</a></li>' % (q["slug"], e(q["court"])) for q in autres) + '<li><a href="/regles">Les règles de tous les jeux</a></li></ul></section>')
    h.append('<div class="fin"><p>Prêt pour une partie ?</p><a class="cta" href="%s">%s</a></div></main>' % (lien_jeu(p), e(cta_txt(p))))
    h.append('<footer>Motipop, jeux de mots gratuits en français. <a href="/mentions-legales">Mentions légales</a>, <a href="/confidentialite">Confidentialité</a></footer></div></body></html>')
    return "".join(h)


def genere():
    os.makedirs(OUT, exist_ok=True)
    for p in PAGES:
        t = re.sub(r"(?<=[\wÀ-ÿ’»)]) ([!?:;])(?=[\s<])", "\u202f\\1", construit(p))
        f = os.path.join(OUT, p["slug"] + ".html")
        if not os.path.exists(f) or open(f, encoding="utf8").read() != t:
            open(f, "w", encoding="utf8").write(t)
    return [p["slug"] for p in PAGES]


if __name__ == "__main__":
    print("\n".join(genere()))
