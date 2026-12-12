# Code et styles communs aux pages de jeu, sortis des pages et mis en cache par le téléphone (fichiers à empreinte, gardés 1 an).
# Sources : outils/site/sk.js (en-tête du site), sk.css (habillage), jeu.css (styles communs des jeux), icones.js (icônes « verre »).
# Usage : python3 outils/site/partage.py   (après toute modification d'une source ; met à jour public/d/*-<empreinte>.* et les pages)
import os, re, glob, hashlib
D = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(D, "..", ".."))
PUB = os.path.join(ROOT, "public")
PAGES = ["fl.html", "mm.html", "rd.html", "mg.html", "md.html", "ml.html", "sd.html", "regles.html", "legal.html"]
def src(n): return open(os.path.join(D, n), encoding="utf8").read()
def emit(prefix, ext, body):
    h = hashlib.sha1(body.encode()).hexdigest()[:10]
    for old in glob.glob(os.path.join(PUB, "d", prefix + "-" + "[0-9a-f]" * 10 + "." + ext)):
        if not old.endswith(h + "." + ext): os.remove(old)
    open(os.path.join(PUB, "d", prefix + "-" + h + "." + ext), "w", encoding="utf8").write(body)
    return "/d/" + prefix + "-" + h + "." + ext
SK_JS, SK_CSS, JEU, ICO = src("sk.js"), src("sk.css"), src("jeu.css"), src("icones.js")
u_skjs, u_skcss, u_jeu, u_ico = emit("sk", "js", SK_JS), emit("sk", "css", SK_CSS), emit("jeu", "css", JEU), emit("ic", "js", ICO)
u_theme = emit("theme", "css", src("theme.css"))   # style D (28/11) : chargé en dernier, juste avant </head>, sur les pages de jeu
u_thac = emit("theme-accueil", "css", src("theme_accueil.css"))
u_thpg = emit("theme-pages", "css", src("theme_pages.css"))   # style D des pages Règles, Mentions légales et Solution (étape 8)   # style D de la page d'accueil (étape 4)
JEUX = {"fl.html", "mm.html", "rd.html", "mg.html", "md.html", "ml.html", "sd.html"}
H = "[0-9a-f]{10}"
# icônes dessinées (public/d/icons.js, source unique) : copie à empreinte pour toutes les pages
u_mj = emit("mj", "js", src("mj.js"))
u_cpt = emit("compte", "js", src("compte.js"))   # fenêtres Pseudo et Salon (accueil + en-tête des jeux), chargé avant sk.js
u_inv = emit("invit", "js", src("invit.js"))      # bandeau « X propose une partie » des salons (jeux + accueil)
u_band = emit("bandeau", "js", src("bandeau.js")) # bandeau des scores lié sur téléphone (jeux à 2-4)   # multijoueur hors salon (bouton « À plusieurs »)
u_icons = emit("icons", "js", open(os.path.join(PUB, "d", "icons.js"), encoding="utf8").read())
u_sudo = "/d/" + os.path.basename(glob.glob(os.path.join(PUB, "d", "sudoku-" + "[0-9a-f]" * 10 + ".js"))[0])   # grilles de Sudoku (outils/sudoku/gen_sudoku.py)
for name in [os.path.basename(x) for x in glob.glob(os.path.join(PUB, "*.html"))]:
    p = os.path.join(PUB, name); s = open(p, encoding="utf8").read()
    t = re.sub(r'/d/icons(?:-' + H + r')?\.js', u_icons, s)
    t = re.sub(r'/d/sudoku-' + H + r'\.js', u_sudo, t)
    if t != s: open(p, "w", encoding="utf8").write(t)
for name in PAGES:
    p = os.path.join(PUB, name)
    if not os.path.exists(p): continue
    s = open(p, encoding="utf8").read(); n0 = len(s)
    # en-tête du site
    s = re.sub(r'<script id="sk-js">.*?</script>', '<script src="' + u_skjs + '"></script>', s, count=1, flags=re.S)
    s = re.sub(r'<script src="/d/sk-' + H + r'\.js"></script>', '<script src="' + u_skjs + '"></script>', s)
    s = re.sub(r'<script src="/d/compte-' + H + r'\.js"></script>', '', s)
    s = s.replace('<script src="' + u_skjs + '"></script>', '<script src="' + u_cpt + '"></script><script src="' + u_skjs + '"></script>', 1)
    # habillage
    s = re.sub(r'<style id="sk-css">.*?</style>', '<link rel="stylesheet" href="' + u_skcss + '">', s, count=1, flags=re.S)
    s = re.sub(r'<link rel="stylesheet" href="/d/sk-' + H + r'\.css">', '<link rel="stylesheet" href="' + u_skcss + '">', s)
    # styles communs des jeux : seulement si la page a exactement la même feuille (sinon elle garde la sienne)
    if "<style>" + JEU + "</style>" in s: s = s.replace("<style>" + JEU + "</style>", '<link rel="stylesheet" href="' + u_jeu + '">', 1)
    s = re.sub(r'<link rel="stylesheet" href="/d/jeu-' + H + r'\.css">', '<link rel="stylesheet" href="' + u_jeu + '">', s)
    # icônes « verre »
    if "<script>" + ICO + "</script>" in s: s = s.replace("<script>" + ICO + "</script>", '<script src="' + u_ico + '"></script>', 1)
    s = re.sub(r'<script src="/d/ic-' + H + r'\.js"></script>', '<script src="' + u_ico + '"></script>', s)
    # scripts communs sortis des pages (26/11) : invitations des salons, bandeau des scores
    s = re.sub(r'<script>// ---------- invitations : un joueur du salon.*?</script>', '<script src="' + u_inv + '"></script>', s, count=1, flags=re.S)
    s = re.sub(r'<script src="/d/invit-' + H + r'\.js"></script>', '<script src="' + u_inv + '"></script>', s)
    s = re.sub(r'<script>\(function\(\)\{/\* bandeau des scores lié.*?</script>', '<script src="' + u_band + '"></script>', s, count=1, flags=re.S)
    s = re.sub(r'<script src="/d/bandeau-' + H + r'\.js"></script>', '<script src="' + u_band + '"></script>', s)
    # multijoueur hors salon
    s = re.sub(r'<script (?:id="mj-js"|src="/d/mj-' + H + r'\.js")></script>', '<script src="' + u_mj + '"></script>', s)
    # style D : une seule feuille, toujours la dernière de l'en-tête
    s = re.sub(r'<link rel="stylesheet" href="/d/theme-' + H + r'\.css">', '', s)
    s = re.sub(r'<link rel="stylesheet" href="/d/theme-accueil-' + H + r'\.css">', '', s)
    s = re.sub(r'<link rel="stylesheet" href="/d/theme-pages-' + H + r'\.css">', '', s)
    if name in JEUX: s = s.replace('</head>', '<link rel="stylesheet" href="' + u_theme + '"></head>', 1)
    if name in ("regles.html", "legal.html"): s = s.replace('</head>', '<link rel="stylesheet" href="' + u_thpg + '"></head>', 1)
    # 28/11 : Magnético reçoit aussi le script commun des fenêtres (croix de fermeture, Pop dans la fenêtre de fin)
    if name == "mg.html" and '/d/ic-' not in s: s = s.replace('</body>', '<script src="' + u_ico + '"></script></body>', 1)
    open(p, "w", encoding="utf8").write(s)
    print(f"{name:10s} {n0 // 1024:4d} Ko → {len(s) // 1024:4d} Ko")
# accueil : boîte d'invitations (même script, sans bouton « À plusieurs »)
p = os.path.join(PUB, "accueil.html"); s = open(p, encoding="utf8").read()
s2 = re.sub(r'<script (?:id="mj-js"|src="/d/mj-' + H + r'\.js")></script>', '<script src="' + u_mj + '"></script>', s)
s2 = re.sub(r'<script (?:id="compte-js"|src="/d/compte-' + H + r'\.js")></script>', '<script src="' + u_cpt + '"></script>', s2)
s2 = re.sub(r'<script>// ---------- invitations : un joueur du salon.*?</script>', '<script src="' + u_inv + '"></script>', s2, count=1, flags=re.S)
s2 = re.sub(r'<script src="/d/invit-' + H + r'\.js"></script>', '<script src="' + u_inv + '"></script>', s2)
s2 = re.sub(r'<script src="/d/ic-' + H + r'\.js"></script>', '<script src="' + u_ico + '"></script>', s2)   # croix des fenêtres (même fichier que les jeux)
s2 = re.sub(r'<link rel="stylesheet" href="/d/theme-accueil-' + H + r'\.css">', '', s2)
s2 = s2.replace('</head>', '<link rel="stylesheet" href="' + u_thac + '"></head>', 1)   # style D de l'accueil, toujours en dernier
if s2 != s: open(p, "w", encoding="utf8").write(s2)
print(u_skjs, u_skcss, u_jeu, u_ico, u_icons)

# ---------- 29/11 : l'appli du Play Store (/appli), au design de l'appli Reddit ----------
import re as _re
_acc = open(os.path.join(PUB, "accueil.html"), encoding="utf8").read()
_m = _re.search(r'<svg[^>]*viewBox="0 0 850 188".*?</svg>', _acc, _re.S)
_logo = _re.sub(r'^<svg style="[^"]*"', "<svg", _m.group(0)) if _m else ""
u_alogo = emit("logo-motipop", "svg", _logo) if _logo else "/favicon.svg"
_AP = os.path.join(os.path.dirname(__file__), "..", "appli")
u_rt = emit("rt", "js", open(os.path.join(_AP, "rt.js"), encoding="utf8").read())           # 29/11 : présence, défis (appli + jeux d'action)
u_pa = emit("partie", "js", open(os.path.join(_AP, "partie.js"), encoding="utf8").read())    # 29/11 : parties à plusieurs (moteur commun)
import glob as _gs
_sons = sorted(_gs.glob(os.path.join(PUB, "d", "sons-" + "[0-9a-f]" * 10 + ".js")), key=os.path.getmtime)
u_sons = emit("sons-appli", "js", open(os.path.join(_AP, "sons_appli.js"), encoding="utf8").read().replace("{{SONSJS}}", "/d/" + os.path.basename(_sons[-1]) if _sons else ""))   # 29/11 : vrais bruitages (banque de Juvenal)
u_acss = emit("appli", "css", open(os.path.join(_AP, "appli.css"), encoding="utf8").read())
u_ajs = emit("appli", "js", open(os.path.join(_AP, "appli.js"), encoding="utf8").read())
# 29/11 : jeux recréés dans l'appli (Magnético, Mots mêlés, Mots fléchés) + leurs données, chargées à l'ouverture du jeu
import re as _re2, json as _json2, glob as _glob
_mgm2 = _re2.search(r'/d/magnetico-[0-9a-f]{10}\.js', open(os.path.join(PUB, "mg.html"), encoding="utf8").read())
def _dernier(motif):
    l = sorted(_glob.glob(os.path.join(PUB, "d", motif)), key=os.path.getmtime)
    return "/d/" + os.path.basename(l[-1]) if l else ""
_adata = {"mgmots": _mgm2.group(0) if _mgm2 else "", "fl": {l: _dernier("gl-" + l + "-t-??????????.js") for l in ("facile", "moyen", "difficile")}}
# 05/12 : Pays mystère — les 197 pays (nom, code ISO, niveau, petite histoire) tirés de outils/donnees/
_DON = os.path.join(os.path.dirname(_AP), "donnees")
_hist = {l.split("|")[0]: l.rstrip("\n").split("|", 2) for l in open(os.path.join(_DON, "pays_histoires.txt"), encoding="utf8") if l.strip() and not l.startswith("#")}
_pays = [{"n": x["nom"], "i": x["iso"], "v": int(_hist[x["iso"]][1]), "h": _hist[x["iso"]][2]} for x in _json2.load(open(os.path.join(_DON, "pays.json"), encoding="utf8"))["pays"]]
u_pays = emit("pays-donnees", "js", "window.PAYS=" + _json2.dumps(_pays, ensure_ascii=False, separators=(",", ":")) + ";")
# 07/12 : Bombe à mots — décor de la table (personnages, effets, chiffres, craie) : manifeste des images public/d/bt-*.webp
u_bt = emit("bt-manifeste", "js", "window.BT=" + open(os.path.join(os.path.dirname(_AP), "bombe", "table", "manifeste.json"), encoding="utf8").read() + ";")
u_ill = emit("illus", "js", open(os.path.join(_AP, "illus.js"), encoding="utf8").read())   # 12/12 : illustrations des cartes de jeux
u_fx = emit("fx", "js", open(os.path.join(_AP, "fx.js"), encoding="utf8").read())   # 12/12 : feux d'artifice et scintillements communs
u_jeux = [u_fx, u_pays, u_bt] + [emit(n.replace("_", "-"), "js", open(os.path.join(_AP, n + ".js"), encoding="utf8").read()) for n in ("meles_gen", "fleches_mots", "jeu_mg", "jeu_mm", "jeu_fl", "jeu_bm", "jeu_py")]
_h = open(os.path.join(_AP, "appli.html"), encoding="utf8").read().replace("{{DATA}}", _json2.dumps(_adata)).replace("{{ILL}}", u_ill).replace("{{JEUX}}", "\n".join('<script src="' + u + '"></script>' for u in u_jeux)).replace("{{CSS}}", u_acss).replace("{{JS}}", u_ajs).replace("{{LOGO}}", u_alogo).replace("{{RT}}", u_rt).replace("{{PA}}", u_pa).replace("{{SONS}}", u_sons).replace("{{FX}}", u_fx)
_h = _re.sub(r"(?<=[\wÀ-ÿ’»)]) ([!?:;])(?=[\s<])", "\u00a0\\1", _h)   # espaces insécables avant ! ? : ; dans les textes
open(os.path.join(PUB, "appli.html"), "w", encoding="utf8").write(_h)
print("appli :", u_acss, u_ajs, u_alogo)
# ---------- 29/11 : jeux d'action de l'appli (Tranche-mots, Vrai ou faux express) ----------
import json as _json
u_actcss = emit("action", "css", open(os.path.join(_AP, "action.css"), encoding="utf8").read())
u_actjs = emit("act-commun", "js", open(os.path.join(_AP, "act_commun.js"), encoding="utf8").read())
_vf = {k: v for k, v in _json.load(open(os.path.join(_AP, "vraifaux_mots.json"), encoding="utf8")).items() if not k.startswith("_")}
import subprocess as _sp; _sp.run(["python3", os.path.join(_AP, "vf_dessins.py")], check=True, stdout=_sp.DEVNULL)   # dessins 2D des mots-objets
_vfimg = _json.load(open(os.path.join(_AP, "vf_dessins.json"), encoding="utf8"))
u_vfmots = emit("vf-mots", "js", "window.VF_MOTS=" + _json.dumps(_vf, ensure_ascii=False, separators=(",", ":")) + ";window.VF_IMG=" + _json.dumps(_vfimg, ensure_ascii=False, separators=(",", ":")) + ";")
_mgm = _re.search(r'/d/magnetico-[0-9a-f]{10}\.js', open(os.path.join(PUB, "mg.html"), encoding="utf8").read())   # mêmes mots que la page de Magnético
u_mgmots = _mgm.group(0) if _mgm else ""
_CORPS = {
 "vraifaux": ("Vrai ou faux", u_vfmots, """  <main class="vf">
    <div class="vf-barre"><i id="barre"></i></div>
    <div class="vf-combo" id="combo" aria-live="polite"></div>
    <div class="vf-carte" id="carte" aria-live="polite"><span class="vf-verdict" id="verdict" aria-hidden="true"></span><span class="vf-q">Bien écrit ?</span><b id="mot">…</b><span class="vf-dessin" id="dessin" aria-hidden="true"></span><span class="vf-cor" id="cor"></span></div>
    <div class="vf-boutons">
      <button class="vf-b faux" id="bFaux" type="button" aria-label="Faux : mal écrit"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg><span>Faux</span></button>
      <button class="vf-b juste" id="bJuste" type="button" aria-label="Juste : bien écrit"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg><span>Juste</span></button>
    </div>
  </main>"""),
 "tranche": ("Tranche-mots", u_mgmots, """  <main class="tm">
    <div class="tm-haut">
      <div class="tm-temps" aria-hidden="true"><i id="temps"></i></div>
      <p class="tm-def"><small>Définition</small><span id="def">…</span></p>
      <div class="tm-slots" id="slots" aria-live="polite"></div>
    </div>
    <div class="tm-zone" id="zone"><canvas id="cv" aria-label="Zone de jeu : tranche les bulles"></canvas><div class="tm-msg" id="msg"></div></div>
  </main>"""),
}
_ATPL = open(os.path.join(_AP, "action.html"), encoding="utf8").read()
_EXTRA = {}
for _cle, (_nom, _data, _corps) in _CORPS.items():
    _js = emit(_cle, "js", open(os.path.join(_AP, _cle + ".js"), encoding="utf8").read())
    _h = (_ATPL.replace("{{CORPS}}", _corps).replace("{{NOM}}", _nom).replace("{{CLE}}", _cle).replace("{{CSS}}", u_acss).replace("{{CSS2}}", u_actcss)
          .replace("{{JSC}}", u_actjs).replace("{{RT}}", u_rt).replace("{{PA}}", u_pa).replace("{{SONS}}", u_sons).replace("{{FX}}", u_fx).replace("{{EXTRA}}", _EXTRA.get(_cle, "")).replace("{{JS}}", _js).replace("{{DATA}}", "".join('<script src="' + d + '"></script>' for d in [_data] if d)))
    _h = _re.sub(r"(?<=[\wÀ-ÿ’»)]) ([!?:;])(?=[\s<])", " \\1", _h)
    open(os.path.join(PUB, _cle + ".html"), "w", encoding="utf8").write(_h)
print("jeux d'action :", u_actcss, u_actjs, u_vfmots, u_mgmots)
# 06/12 : pages d'arrivée pour Google (public/l/)
import importlib.util as _ilu
_sp = _ilu.spec_from_file_location("pages_google", os.path.join(D, "pages_google.py")); _pg = _ilu.module_from_spec(_sp); _sp.loader.exec_module(_pg)
print("pages Google :", ", ".join(_pg.genere()))
