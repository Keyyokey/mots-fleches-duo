# Fichiers à empreinte (mis en cache 1 an par le téléphone) : icônes, style des Mentions légales, et toute l'appli (/appli, /tranche, /vraifaux, /cascade, /rebus-pop).
# Sources : outils/appli/*, outils/site/theme_pages.css, outils/site/logo_motipop.svg, public/d/icons.js.
# Usage : python3 outils/site/partage.py   (après toute modification d'une source ; met à jour public/d/*-<empreinte>.* et les pages)
import os, re, glob, hashlib
D = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(D, "..", ".."))
PUB = os.path.join(ROOT, "public")
# 12/12 : l'ancien site est fermé (toutes ses pages mènent à l'appli) ; il ne reste ici que la page des Mentions légales
def src(n): return open(os.path.join(D, n), encoding="utf8").read()
def emit(prefix, ext, body):
    h = hashlib.sha1(body.encode()).hexdigest()[:10]
    for old in glob.glob(os.path.join(PUB, "d", prefix + "-" + "[0-9a-f]" * 10 + "." + ext)):
        if not old.endswith(h + "." + ext): os.remove(old)
    open(os.path.join(PUB, "d", prefix + "-" + h + "." + ext), "w", encoding="utf8").write(body)
    return "/d/" + prefix + "-" + h + "." + ext
H = "[0-9a-f]{10}"
u_thpg = emit("theme-pages", "css", src("theme_pages.css"))   # style D des Mentions légales et des pages Solution
# icônes dessinées (public/d/icons.js, source unique) : copie à empreinte pour toutes les pages
u_icons = emit("icons", "js", open(os.path.join(PUB, "d", "icons.js"), encoding="utf8").read())
for name in [os.path.basename(x) for x in glob.glob(os.path.join(PUB, "*.html"))]:
    p = os.path.join(PUB, name); s = open(p, encoding="utf8").read()
    t = re.sub(r'/d/icons(?:-' + H + r')?\.js', u_icons, s)
    t = re.sub(r'<link rel="stylesheet" href="/d/theme-pages-' + H + r'\.css">', '<link rel="stylesheet" href="' + u_thpg + '">', t)
    if t != s: open(p, "w", encoding="utf8").write(t)

# ---------- 29/11 : l'appli du Play Store (/appli), au design de l'appli Reddit ----------
import re as _re
_logo = open(os.path.join(D, "logo_motipop.svg"), encoding="utf8").read()   # 12/12 : source du logo (avant : tiré de l'ancienne page d'accueil)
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
_mgm2 = _re2.search(r'/d/magnetico-[0-9a-f]{10}\.js', "/d/" + os.path.basename(sorted(glob.glob(os.path.join(PUB, "d", "magnetico-" + "[0-9a-f]" * 10 + ".js")), key=os.path.getmtime)[-1]))
def _dernier(motif):
    l = sorted(_glob.glob(os.path.join(PUB, "d", motif)), key=os.path.getmtime)
    return "/d/" + os.path.basename(l[-1]) if l else ""
_adata = {"mgmots": _mgm2.group(0) if _mgm2 else "", "fl": {l: _dernier("gl-" + l + "-t-??????????.js") for l in ("facile", "moyen", "difficile")}}
# 07/12 : Bombe à mots — décor de la table (personnages, effets, chiffres, craie) : manifeste des images public/d/bt-*.webp
u_bt = emit("bt-manifeste", "js", "window.BT=" + open(os.path.join(os.path.dirname(_AP), "bombe", "table", "manifeste.json"), encoding="utf8").read() + ";")
u_fx = emit("fx", "js", open(os.path.join(_AP, "fx.js"), encoding="utf8").read())   # 12/12 : feux d'artifice et scintillements communs
u_jeux = [u_fx, u_bt] + [emit(n.replace("_", "-"), "js", open(os.path.join(_AP, n + ".js"), encoding="utf8").read()) for n in ("meles_gen", "fleches_mots", "jeu_mg", "jeu_mm", "jeu_fl", "jeu_bm")]   # 21/12 : Pays mystère retiré du site
_h = open(os.path.join(_AP, "appli.html"), encoding="utf8").read().replace("{{DATA}}", _json2.dumps(_adata)).replace("{{JEUX}}", "\n".join('<script src="' + u + '"></script>' for u in u_jeux)).replace("{{CSS}}", u_acss).replace("{{JS}}", u_ajs).replace("{{LOGO}}", u_alogo).replace("{{RT}}", u_rt).replace("{{PA}}", u_pa).replace("{{SONS}}", u_sons).replace("{{FX}}", u_fx)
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
_mgm = _re.search(r'/d/magnetico-[0-9a-f]{10}\.js', "/d/" + os.path.basename(sorted(glob.glob(os.path.join(PUB, "d", "magnetico-" + "[0-9a-f]" * 10 + ".js")), key=os.path.getmtime)[-1]))   # mêmes mots que la page de Magnético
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
# 12/12 : overlay des lives Twitch (/live, source navigateur d'OBS) — mêmes mots que Magnético
_LV = os.path.join(os.path.dirname(_AP), "live")
_bil = open(os.path.join(_LV, "bilan.js"), encoding="utf8").read()
u_live = emit("live", "js", _bil + open(os.path.join(_LV, "live.js"), encoding="utf8").read())
open(os.path.join(PUB, "live.html"), "w", encoding="utf8").write(open(os.path.join(_LV, "live.html"), encoding="utf8").read().replace("{{DATA}}", u_mgmots).replace("{{JS}}", u_live).replace("{{LOGO}}", u_alogo).replace("{{POP}}", "/d/pop-victoire-d9b3c764d3.webp"))
open(os.path.join(PUB, "live-suivi.html"), "w", encoding="utf8").write(open(os.path.join(_LV, "suivi.html"), encoding="utf8").read().replace("{{BILAN}}", _bil).replace("{{AFFICHE}}", open(os.path.join(_LV, "affiche.js"), encoding="utf8").read()).replace("{{LOGO}}", u_alogo))   # 26/12 : suivi du live, lu dans le même navigateur
print("live :", u_live)
# ---------- 21/12 : Cascade, le jeu pivot (/cascade) — page du jeu tel qu'il a été créé, images, décor et dictionnaire à empreinte ----------
# Sources : outils/cascade/cascade.html (le jeu), tuiles/*.webp, decor/*.svg, mots.json (130 260 mots, formes fléchies de Lexique 383)
_CS = os.path.join(os.path.dirname(_AP), "cascade")
def emit_bin(prefix, ext, chemin):
    raw = open(chemin, "rb").read(); h = hashlib.sha1(raw).hexdigest()[:10]
    for old in glob.glob(os.path.join(PUB, "d", prefix + "-" + "[0-9a-f]" * 10 + "." + ext)):
        if not old.endswith(h + "." + ext): os.remove(old)
    open(os.path.join(PUB, "d", prefix + "-" + h + "." + ext), "wb").write(raw)
    return "/d/" + prefix + "-" + h + "." + ext
_cst = {os.path.splitext(os.path.basename(p))[0]: emit_bin("cascade-t-" + os.path.splitext(os.path.basename(p))[0].replace("_", "-"), "webp", p) for p in sorted(glob.glob(os.path.join(_CS, "tuiles", "*.webp")))}
_csd = {n: emit_bin("cascade-decor-" + n, "svg", os.path.join(_CS, "decor", n + ".svg")) for n in ("jeu", "carte")}
_csf = {"tuiles": _cst, "decor": _csd, "mots": emit_bin("cascade-mots", "json", os.path.join(_CS, "mots.json"))}
_h = open(os.path.join(_CS, "cascade.html"), encoding="utf8").read()
for _n, _u in _cst.items(): _h = _h.replace("url(tuiles/" + _n + ".webp)", "url(" + _u + ")")
for _n, _u in _csd.items(): _h = _h.replace("url(decor/" + _n + ".svg)", "url(" + _u + ")")
_h = _h.replace("<!--FICHIERS-->", "<script>window.CASCADE_FICHIERS=" + _json2.dumps(_csf, separators=(",", ":")) + ";</script>")
_ubaloo = emit_bin("f-baloo-2", "woff2", os.path.join(_CS, "baloo-2.woff2"))   # police des chiffres et des titres de Cascade (licence SIL OFL), hébergée comme Nunito
_unun = "/d/" + os.path.basename(sorted(glob.glob(os.path.join(PUB, "d", "f-nunito-" + "[0-9a-f]" * 10 + ".woff2")))[-1])
_h = _h.replace("<!--POLICES-->", "<style>@font-face{font-family:'Baloo 2';font-style:normal;font-display:swap;font-weight:400 800;src:url(" + _ubaloo + ") format('woff2')}@font-face{font-family:'Nunito';font-style:normal;font-display:swap;font-weight:200 1000;src:url(" + _unun + ") format('woff2')}</style>")
assert "tuiles/" not in _h.replace('"tuiles/" + n', "") and "decor/" not in _h, "Cascade : un chemin d'image n'a pas été remplacé"
_h = _h.replace("<!--APERCU-->", emit_bin("apercu-cascade", "jpg", os.path.join(_CS, "apercu.jpg")))   # 22/12 : image montrée quand on partage le lien
emit_bin("appli-cascade", "webp", os.path.join(_CS, "capture.webp"))   # capture montrée sur la page Google /jeu-cascade
open(os.path.join(PUB, "cascade.html"), "w", encoding="utf8").write(_h)
print("cascade :", _csf["mots"], len(_cst), "tuiles")
# ---------- 30/12 : Rébus Pop (/rebus-pop) — expressions à trouver dans une scène vivante ; style et code en deux fichiers à empreinte ----------
_RB = os.path.join(os.path.dirname(_AP), "rebus"); _rb = lambda *n: "\n".join(open(os.path.join(_RB, x), encoding="utf8").read() for x in n)
_h = _rb("rebus.html")
for _k, _u in (("<!--STYLE-->", emit("rebus", "css", _rb("socle.css", "rebus.css"))), ("<!--JEU-->", emit("rebus", "js", _rb("socle.js", "rebus-pop.js", "rebus-enigmes.js", "rebus-scenes.js", "rebus.js"))), ("<!--APERCU-->", emit_bin("apercu-rebus-pop", "jpg", os.path.join(_RB, "apercu.jpg"))),
               ("<!--POLICES-->", "<style>@font-face{font-family:'Nunito';font-style:normal;font-display:swap;font-weight:200 1000;src:url(" + _unun + ") format('woff2')}</style>")):
    assert _k in _h, "Rébus Pop : " + _k; _h = _h.replace(_k, _u)
open(os.path.join(PUB, "rebus-pop.html"), "w", encoding="utf8").write(_h); print("Rébus Pop :", len(_h) // 1024, "Ko")
# ---------- 24/12 : pages des défis du jour — Libère Pop (/libere-pop) et La Ronde (/la-ronde) ; style, fins et code communs dans outils/defis/ ----------
_DJ = os.path.join(os.path.dirname(_AP), "defis")
_dj = lambda *p: open(os.path.join(*p), encoding="utf8").read()
def page_defi(dossier, page, nom, tuto, donnees=()):
    d = os.path.join(os.path.dirname(_AP), dossier); h = _dj(d, dossier + ".html")
    for rep, val in (("/*STYLE*/", _dj(_DJ, "commun.css")), ("<!--ACCUEIL-->", _dj(_DJ, "accueil.html")), ("<!--FIN-->", _dj(_DJ, "fin.html")), ("/*COMMUN*/", _dj(_DJ, "commun.js")), ("{{NOM}}", nom), ("{{TUTO}}", tuto),
                     ("<!--POLICES-->", "<style>@font-face{font-family:'Nunito';font-style:normal;font-display:swap;font-weight:200 1000;src:url(" + _unun + ") format('woff2')}</style>"), ("<!--APERCU-->", emit_bin("apercu-" + page, "jpg", os.path.join(d, "apercu.jpg")))):
        assert rep in h, dossier + " : " + rep; h = h.replace(rep, val)
    for n in donnees: h = h.replace("/*" + n.upper() + "*/", _dj(d, n + ".json"))
    open(os.path.join(PUB, page + ".html"), "w", encoding="utf8").write(h); print(nom, ":", len(h) // 1024, "Ko")
page_defi("liberepop", "libere-pop", "Libère Pop", "-24 -24 652 648", ("jours", "niv"))
page_defi("laronde", "la-ronde", "La Ronde", "0 0 600 600")
# ---------- 26/12 : Bille Pop (/bille-pop), 4e défi du jour : page 3D en modules, chaque fichier à empreinte ; le moteur est aussi donné au serveur (moteur.cjs) ----------
_BP = os.path.join(os.path.dirname(_AP), "billepop"); _bp = lambda n: open(os.path.join(_BP, n), encoding="utf8").read()
_mo = _bp("moteur.js"); _noms = re.findall(r"^export (?:const|function) (\w+)", _mo, re.M)
open(os.path.join(_BP, "moteur.cjs"), "w", encoding="utf8").write("// fabriqué par outils/site/partage.py à partir de moteur.js : ne pas modifier\n" + re.sub(r"^export ", "", _mo, flags=re.M) + "\nmodule.exports = { " + ", ".join(_noms) + " };\n")
_bpu = {"three-0.186.1.js": emit("bille-three", "js", _bp("three-0.186.1.js"))}
for _n, _p in (("moteur.js", "bille-moteur"), ("soude.js", "bille-soude"), ("pop3d.js", "bille-pop3d"), ("rendu.js", "bille-rendu"), ("jeu.js", "bille-jeu")):
    _t = _bp(_n)
    for _k, _u in _bpu.items(): _t = _t.replace('"./' + _k + '"', '"' + _u + '"')
    assert not re.search(r'from "\./', _t), "Bille Pop : import non remplacé dans " + _n
    _bpu[_n] = emit(_p, "js", _t)
_bpi = {n: emit_bin("bille-" + os.path.splitext(n)[0], n.rsplit(".", 1)[1], os.path.join(_BP, "img", n)) for n in ("bonjour.webp", "u0.jpg", "u1.jpg", "u2.jpg", "u3.jpg", "u4.jpg", *("p-" + t + ".webp" for t in ("cube", "demi", "rampe", "petite", "virage", "pont", "tremplin")), *(k + t + ".webp" for k in ("fond-", "pied-") for t in ("atelier", "jardin", "fabrique", "ciel", "grotte")))}
_h = _bp("index.html").replace('src="img/bonjour.webp"', 'src="' + _bpi["bonjour.webp"] + '"').replace("url(nunito.woff2)", "url(" + _unun + ")")
_h = _h.replace("<title>Bille Pop</title>", "<title>Bille Pop, le défi du jour — Motipop</title>" + _bp("tete.html").replace("<!--APERCU-->", emit_bin("apercu-bille-pop", "jpg", os.path.join(_BP, "apercu.jpg"))))
_h = _h.replace('<script type="module" src="jeu.js"></script>', "".join('<link rel="modulepreload" href="' + u + '">' for u in _bpu.values()) + "<script>window.BILLE_FICHIERS=" + _json2.dumps({"niveaux": emit("bille-niveaux", "json", _bp("niveaux.json")), "img": _bpi, "sons": emit_bin("bille-sons", "mp3", os.path.join(_BP, "sons.mp3")), "sonsJ": emit("bille-sons", "json", _bp("sons.json"))}, separators=(",", ":")) + '</script><script type="module" src="' + _bpu["jeu.js"] + '"></script>')
assert 'src="jeu.js"' not in _h and "img/bonjour" not in _h, "Bille Pop : page incomplète"
open(os.path.join(PUB, "bille-pop.html"), "w", encoding="utf8").write(_h); print("Bille Pop :", _bpu["jeu.js"])
# 26/12 : page « installer sur le téléphone » (/app)
_ap2 = os.path.join(os.path.dirname(_AP), "app"); open(os.path.join(PUB, "app.html"), "w", encoding="utf8").write(open(os.path.join(_ap2, "app.html"), encoding="utf8").read().replace("<!--QR-->", open(os.path.join(_ap2, "qr.svg"), encoding="utf8").read()).replace("<!--POLICES-->", "<style>@font-face{font-family:'Nunito';font-style:normal;font-display:swap;font-weight:200 1000;src:url(" + _unun + ") format('woff2')}</style>")); print("page /app écrite")
# 06/12 : pages d'arrivée pour Google (public/l/)
import importlib.util as _ilu
_sp = _ilu.spec_from_file_location("pages_google", os.path.join(D, "pages_google.py")); _pg = _ilu.module_from_spec(_sp); _sp.loader.exec_module(_pg)
print("pages Google :", ", ".join(_pg.genere()))
