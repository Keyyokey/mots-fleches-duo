# Fabrique les grilles de La Ronde (niv.json, jours.json) : pip install wordfreq, puis python3 mots.py et python3 gen.py
import json,unicodedata,re
from wordfreq import top_n_list,zipf_frequency as z
import os
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','')
d=json.load(open(R+'motlibre_mots.json'));V={w for w in d['valid'] if 3<=len(w)<=8}
P={w for v in d['pool'].values() for l in v.values() for w in l};N={w for v in d['pool'].values() for w in v['n']}
b=json.load(open(R+'bombe_lemmes.json'));C,F=b['c'],b['f']
st=lambda w:re.sub('[^A-Z]','',unicodedata.normalize('NFD',w.replace('œ','oe')).encode('ascii','ignore').decode().upper())
Z={}
for w in top_n_list('fr',320000):
    if re.search(r"[^a-zàâäéèêëîïôöùûüçœ]",w): continue
    s=st(w)
    if s in V: Z[s]=max(Z.get(s,0),z(w,'fr'))
ok={}
for w,f in Z.items():
    if f<3: continue
    e=z(w.lower(),'en')
    if e-f>1.2 and f<5 and w not in N: continue
    if w in P: ok[w]=f
    elif w in F and F[w] in P: ok[w]=f-.2
    elif w in C and f>=4: ok[w]=f-.4
json.dump(ok,open('ok.json','w'))
if __name__=='__main__':
    print(len(ok))
    for n in (3,4): print(n,' '.join(sorted(w for w in ok if len(w)==n and ok[w]>=3.3)))
    print(' '.join(sorted((w for w in ok if len(w)>=5 and w not in P and ok[w]>=3.3),key=lambda w:-ok[w])[:500]))
