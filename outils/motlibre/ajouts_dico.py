# 16/12/2026 (Juvenal : « augmente le nombre de mots dans le dictionnaire »)
# Ajoute au dictionnaire de validation (motlibre_mots.json → "valid") les mots reconnus par le dictionnaire orthographique
# français Hunspell de Grammalecte / Dicollecte (paquet npm « dictionary-fr », licence MPL 2.0, LICENSE-dictionary-fr.txt) :
#   - mots de 3 à 25 lettres (avant : 3 à 12), y compris les formes conjuguées, pluriels et féminins ;
#   - candidats tirés de la liste « an-array-of-french-words » (toutes longueurs) et de la liste de fréquence wordfreq ;
#   - écartés : abréviations et sigles (marqués « sans suggestion » ou « casse fixe »), mots sans voyelle, mots grossiers.
# Les mots à deviner (pool, daily6) ne changent pas : seuls les mots ACCEPTÉS comme essai augmentent.
# Met aussi à jour bombe_lemmes.json pour les nouveaux mots (forme conjuguée → infinitif ; pluriel / féminin → famille),
# pour que la règle de Bombe à mots (seul l'infinitif compte, une famille par partie) reste la même.
# Usage (après build_mots.py et lemmes.py s'ils sont relancés ; puis conj_hunspell.py) :
#   pip install wordfreq spylls ; npm i dictionary-fr an-array-of-french-words (dans /tmp/dicofr)
#   node -e "require('fs').writeFileSync('/tmp/dicofr/all.json',JSON.stringify(require('an-array-of-french-words')))"
#   python3 outils/motlibre/ajouts_dico.py /tmp/dicofr
import sys, os, re, json, unicodedata
import wordfreq
from spylls.hunspell import Dictionary
D = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(D, "..", ".."))
SRC = sys.argv[1] if len(sys.argv) > 1 else "/tmp/dicofr"
def plain(s): return "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn").upper().replace("Œ", "OE").replace("Æ", "AE")
hs = Dictionary.from_files(os.path.join(SRC, "node_modules", "dictionary-fr", "index"))
ML = json.load(open(os.path.join(ROOT, "motlibre_mots.json"), encoding="utf8"))
old = set(ML["valid"])
# mêmes mots écartés que build_mots.py, plus quelques mots anglais grossiers
BLOCK = set(plain(w) for w in """con conne connard connasse salope salaud pute putain merde chier chiotte bite couille cul enculer foutre
nique niquer pédé tapette gouine nègre négresse bougnoule youpin bâtard batard bordel branler branlette suicide viol violeur pédophile
nazi nazisme génocide inceste cocu crétin débile abruti idiot imbécile mongol trisomique taré pétasse poufiasse grognasse enfoiré
cadavre meurtre tuer torture prostituée prostitution drogue cocaïne héroïne zizi coït transsexuel islamiste terroriste jihad djihad
jihadiste djihadiste fasciste raciste intégriste shit shits dyke dykes fuck fucks bitch bitches bibliogr bibl""".split())
VERBE = re.compile(r"^[a-z][0-9]$")            # drapeaux de conjugaison de Dicollecte (a0, a1, f0, i0…)
def formes(w):
    try: return list(hs.lookuper.good_forms(w))
    except Exception: return []
cands = set(json.load(open(os.path.join(SRC, "all.json"), encoding="utf8"))) | set(wordfreq.get_frequency_dict("fr"))
new, info = {}, {}
for w in cands:
    if not re.fullmatch(r"[a-zàâäçéèêëîïôöùûüÿœæ]{3,25}", w): continue
    p = plain(w)
    if p in old or p in new or p in BLOCK or not re.search(r"[AEIOUY]", p): continue
    fs = [f for f in formes(w) if f.in_dictionary is not None]
    if not fs: continue
    if all(("--" in f.in_dictionary.flags) or ("||" in f.in_dictionary.flags) for f in fs): continue   # abréviation, sigle, symbole
    new[p] = w; info[p] = fs
valid = old | set(new)
# Bombe à mots : familles et formes conjuguées des nouveaux mots
BL = json.load(open(os.path.join(ROOT, "bombe_lemmes.json"), encoding="utf8"))
nc = nf = 0
for p, fs in info.items():
    verbe = [f for f in fs if any(VERBE.match(x) for x in f.in_dictionary.flags)]
    autre = [f for f in fs if f not in verbe]
    if verbe and not autre:
        inf = plain(verbe[0].stem)
        if inf != p and inf in valid: BL["c"][p] = inf + "|c"; nc += 1
        continue
    base = plain((autre or fs)[0].stem)
    if base != p and base in valid: BL["f"][p] = BL["f"].get(base, base); nf += 1
    elif p[-1] in "SX" and p[:-1] in valid: BL["f"][p] = BL["f"].get(p[:-1], p[:-1]); nf += 1
ML["valid"] = sorted(valid)
json.dump(ML, open(os.path.join(ROOT, "motlibre_mots.json"), "w", encoding="utf8"), ensure_ascii=False, separators=(",", ":"))
BL["source"] = "Lexique 383 (www.lexique.org), CC BY-SA 4.0 ; nouveaux mots du 16/12/2026 : dictionary-fr (Dicollecte), MPL 2.0"
json.dump(BL, open(os.path.join(ROOT, "bombe_lemmes.json"), "w"), separators=(",", ":"))
print(len(old), "→", len(valid), "mots valides (+", len(new), ") ;", nc, "formes conjuguées et", nf, "familles ajoutées pour Bombe à mots")
