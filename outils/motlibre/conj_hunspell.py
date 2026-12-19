# 19/12/2026 (Juvenal : « déloveras est un verbe conjugué, sur Bombe à mots c'est accepté »)
# Repère les formes conjuguées que lemmes.py n'avait pas vues (verbes absents de Lexique 383, comme DÉLOVER) grâce au
# dictionnaire orthographique Hunspell (dictionary-fr, Dicollecte, MPL 2.0) et les ajoute à bombe_lemmes.json ("c").
# Une forme n'est marquée que si TOUTES ses écritures ne sont que des formes de verbe (aucune lecture nom / adjectif),
# et jamais si elle peut être un participe (-é, -i, -u, -it, -ant…) : comme avant, BLESSÉ, FINI, VENU restent acceptés.
# Usage (après ajouts_dico.py) : python3 outils/motlibre/conj_hunspell.py /tmp/dicofr
import json,re,unicodedata,collections,time,sys,os
SRC=sys.argv[1] if len(sys.argv)>1 else '/tmp/dicofr'
ROOT=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..'))
from spylls.hunspell import Dictionary
hs=Dictionary.from_files(os.path.join(SRC,'node_modules','dictionary-fr','index'))
def plain(s): return "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn").upper().replace("Œ","OE").replace("Æ","AE")
V=set(json.load(open(os.path.join(ROOT,'motlibre_mots.json')))["valid"]); BL=json.load(open(os.path.join(ROOT,'bombe_lemmes.json')))
var=collections.defaultdict(set)
import wordfreq
for w in set(json.load(open(os.path.join(SRC,'all.json'))))|set(wordfreq.get_frequency_dict("fr")):
    if re.fullmatch(r"[a-zàâäçéèêëîïôöùûüÿœæ]{3,25}",w): var[plain(w)].add(w)
VERBE=re.compile(r"^[a-z][0-9]$")
nouv={}; t=time.time()
for p in V:
    if p in BL["c"]: continue
    vs=var.get(p)
    if not vs: continue
    infs=None; garde=any(re.search(r"(é|ée|és|ées|i|ie|is|ies|u|ue|us|ues|it|ite|its|ites|ant|ante|ants|antes|ert|erte|erts|ertes|int|inte|ints|intes|ort|orte|orts|ortes|ût|ûe|ûs|ûes)$",w) for w in vs)
    for w in vs:
        try: fs=[f for f in hs.lookuper.good_forms(w) if f.in_dictionary is not None]
        except Exception: fs=[]
        if not fs: continue
        vb=[f for f in fs if any(VERBE.match(x) for x in f.in_dictionary.flags)]
        if len(vb)<len(fs) or any(plain(f.stem)==p for f in vb): garde=True; break
        infs=infs or plain(vb[0].stem)
    if not garde and infs and infs in V and infs!=p: nouv[p]=infs
print(len(nouv),"nouvelles formes conjuguées",round(time.time()-t),"s")
for p,inf in nouv.items():
    BL["c"][p]=inf+"|c"; BL["f"].pop(p,None)
json.dump(BL,open(os.path.join(ROOT,'bombe_lemmes.json'),'w'),separators=(",",":"))
print("bombe_lemmes.json :",len(BL["c"]),"formes conjuguées")
