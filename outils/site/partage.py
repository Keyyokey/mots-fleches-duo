# Fichiers à empreinte (mis en cache 1 an par le téléphone) : icônes, style des Mentions légales, et toute l'appli (/appli, /tranche, /vraifaux).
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
# 05/12 : Pays mystère — les 197 pays (nom, code ISO, niveau, petite histoire) tirés de outils/donnees/
_DON = os.path.join(os.path.dirname(_AP), "donnees")
_hist = {l.split("|")[0]: l.rstrip("\n").split("|", 2) for l in open(os.path.join(_DON, "pays_histoires.txt"), encoding="utf8") if l.strip() and not l.startswith("#")}
_pays = [{"n": x["nom"], "i": x["iso"], "v": int(_hist[x["iso"]][1]), "h": _hist[x["iso"]][2]} for x in _json2.load(open(os.path.join(_DON, "pays.json"), encoding="utf8"))["pays"]]
u_pays = emit("pays-donnees", "js", "window.PAYS=" + _json2.dumps(_pays, ensure_ascii=False, separators=(",", ":")) + ";")
# 07/12 : Bombe à mots — décor de la table (personnages, effets, chiffres, craie) : manifeste des images public/d/bt-*.webp
u_bt = emit("bt-manifeste", "js", "window.BT=" + open(os.path.join(os.path.dirname(_AP), "bombe", "table", "manifeste.json"), encoding="utf8").read() + ";")
u_fx = emit("fx", "js", open(os.path.join(_AP, "fx.js"), encoding="utf8").read())   # 12/12 : feux d'artifice et scintillements communs
u_jeux = [u_fx, u_pays, u_bt] + [emit(n.replace("_", "-"), "js", open(os.path.join(_AP, n + ".js"), encoding="utf8").read()) for n in ("meles_gen", "fleches_mots", "jeu_mg", "jeu_mm", "jeu_fl", "jeu_bm", "jeu_py")]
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
u_live = emit("live", "js", open(os.path.join(_LV, "live.js"), encoding="utf8").read())
open(os.path.join(PUB, "live.html"), "w", encoding="utf8").write(open(os.path.join(_LV, "live.html"), encoding="utf8").read().replace("{{DATA}}", u_mgmots).replace("{{JS}}", u_live).replace("{{LOGO}}", u_alogo))
print("live :", u_live)
# 06/12 : pages d'arrivée pour Google (public/l/)
import importlib.util as _ilu
_sp = _ilu.spec_from_file_location("pages_google", os.path.join(D, "pages_google.py")); _pg = _ilu.module_from_spec(_sp); _sp.loader.exec_module(_pg)
print("pages Google :", ", ".join(_pg.genere()))
