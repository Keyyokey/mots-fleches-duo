# Bombe à mots (05/12) : table des formes conjuguées et des familles, construite à partir de Lexique 383
# (New, Pallier et al., www.lexique.org, licence CC BY-SA 4.0) et du dictionnaire de Mot libre.
# Usage : python3 outils/bombe/lemmes.py <chemin de Lexique383.txt>  → écrit bombe_lemmes.json (même licence CC BY-SA 4.0)
import json, sys, unicodedata, os
ICI = os.path.dirname(os.path.abspath(__file__)); RACINE = os.path.dirname(os.path.dirname(ICI))
def strip(w): return "".join(c for c in unicodedata.normalize("NFD", w) if unicodedata.category(c) != "Mn").upper()
valid = set(json.load(open(os.path.join(RACINE, "motlibre_mots.json")))["valid"])
lex = {}
with open(sys.argv[1], encoding="latin-1") as f:
    next(f)
    for l in f:
        c = l.rstrip("\n").split("\t"); o = strip(c[0])
        if not o.isalpha(): continue
        fq = lambda x: float(x.replace(",", ".") or 0)
        lex.setdefault(o, []).append((strip(c[2]), c[3], c[10].strip('"'), c[0], fq(c[8]) + fq(c[9])))
infs = {lem for es in lex.values() for (lem, cg, inf, _o, _f) in es if cg.startswith("VER") or cg.startswith("AUX")}
infs &= valid
# terminaisons des verbes réguliers en -ER et -IR (formes absentes de Lexique, ex. CHOMERAI)
ER = "E ES ENT ONS EZ AIS AIT AIENT IONS IEZ ERAI ERAS ERA ERONS EREZ ERONT ERAIS ERAIT ERIONS ERIEZ ERAIENT AI AS A AMES ATES ERENT ASSE ASSES AT ASSIONS ASSIEZ ASSENT EE EES ANT".split()
IR = "IS IT ISSONS ISSEZ ISSENT ISSAIS ISSAIT ISSAIENT ISSIONS ISSIEZ IRAI IRAS IRA IRONS IREZ IRONT IRAIS IRAIT IRIONS IRIEZ IRAIENT IMES ITES IRENT ISSE ISSES ISSANT I IE IES".split()
SUF = sorted([(t, "ER") for t in ER] + [(t, "IR") for t in IR], key=lambda x: -len(x[0]))
conj, fam = {}, {}
for w in valid:
    es = lex.get(w)
    if es:
        noms = [e for e in es if e[1] == "NOM"]
        verbes = [e for e in es if e[1].startswith("VER") or e[1].startswith("AUX")]
        # 05/12 (règle de Juvenal) : seul l'infinitif compte pour un verbe. Un mot qui est AUSSI un nom ou un adjectif reste
        # accepté quand ce sens est au moins aussi courant que le participe (ÉTUDIANT, ENTRÉE, SORTIE, MORT) ; sinon il est
        # refusé comme participe (BLESSÉ, FATIGUÉ, FINI). Les accents sont effacés dans le jeu : chaque orthographe d'origine
        # (« porte », « porté ») est jugée à part, et le mot est gardé si l'une d'elles est un vrai nom ou adjectif.
        if verbes and not any("inf" in e[2] for e in verbes):
            garde = False
            for o in {e[3] for e in es}:
                eo = [e for e in es if e[3] == o]; na = [e for e in eo if e[1] in ("NOM", "ADJ")]; vo = [e for e in eo if e in verbes]
                if not na: continue
                vpar = sum(e[4] for e in vo if "par:" in e[2])
                if not vo or not vpar or sum(e[4] for e in na) >= vpar: garde = True; break
            if not garde:
                parts = [x for e in verbes for x in e[2].split(";") if x]
                k = "pp" if parts and all(x.startswith("par:pas") for x in parts) else "ppr" if parts and all(x.startswith("par:pre") for x in parts) else "c"
                inf = verbes[0][0]
                if inf != w: conj[w] = inf + "|" + k; continue
        lem = (noms or [e for e in es if e[1] == "ADJ"] or es)[0][0]
        if lem != w and lem in valid: fam[w] = lem
        continue
    for t, fin in SUF:
        if len(w) > len(t) + 1 and w.endswith(t):
            inf = w[:-len(t)] + fin
            if inf in infs and inf != w:
                conj[w] = inf + "|c"; break
    else:
        if w[-1] in "SX" and w[:-1] in valid: fam[w] = fam.get(w[:-1], w[:-1])
out = os.path.join(RACINE, "bombe_lemmes.json")
json.dump({"source": "Lexique 383 (www.lexique.org), CC BY-SA 4.0", "c": conj, "f": fam}, open(out, "w"), separators=(",", ":"))
print(len(valid), "mots ;", len(conj), "formes conjuguées ;", len(fam), "familles ;", os.path.getsize(out) // 1024, "Ko")
for t in ["MORT", "FINI", "ASSIS", "MANGE", "MANGEES", "MARCHE", "SORTIE", "ARRIVEE", "BLESSER", "BLESSURE", "ETUDIANT", "ENTREE", "COURANT", "PASSE", "ECRIT", "CHOMER", "CHOMERAI", "CHOMERA", "CHOMEREZ", "CHOME", "CHOMEUR", "CHOMEURS", "PORTE", "FATIGUE", "ETUDIANT", "DEPETRIONS", "AMENES", "CAMERA", "BLESSE", "FINISSONS", "CHAMELLE"]:
    print(t, "conj→" + conj[t] if t in conj else "fam→" + fam[t] if t in fam else ("ok" if t in valid else "absent"))
