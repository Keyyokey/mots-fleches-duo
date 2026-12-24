import json,random,sys
from collections import Counter,defaultdict
from multiprocessing import Pool
from mots import ok,V,N,C,F
NON=set('''AIS ANA ACE BEN BEY BOY BYE CAL DAN DIA FAX FOX GAY GUS HAN HIC HUI IVE JAN LET LYS MAC MAN MAX NEO OFF OUT PAF PAL PAT PIS PUS PUY ROB SEN SIC SIR SIL SOC TAN TEE TIC UNI VAL VAN VAR VAS VIA VIT USA DAM PLU REM TAC ANE DOT HEU RAS SIS TAS GRE
ANAL ANUS BABY BILL BOBO BOSS BOYS BRIE BUSH CAKE CASH CHIE CLIN COKE CUBA CONE DORS DOUE EDIT FIAT FLOP FOUT FULL GAGA GANG GAYS GIRL HANS HART HATE HOME HOMO IDEM INSU JACK JANV KHAN KIKI LADY LAND LORD LUIS LULU MALI MANS MARC MARK MATH MAYA NERF OPEN PACK PERS PETE POLE PUNK RACE RATS RIME RING RUSH SAXE SELF SEXE SEXY SHOW SITE SODA SPOT SUCE TARA TATA TAIN TOLE TRIP TSAR TURC TYPE VISA YANG ZOOM MIMI MARS MORT TUER TUES MEURT TUEUR TETON NICHON SEINS SEIN PIPI CACA PEPE JUIF JUIFS ARABE ARABES IMAM SEXES SEXUEL SEXUELLE NAZI NAZIS VIOL VIOLS VIOLE VIOLER VIOLEE PUTE PUTES MERDE SALOPE CONNE CONNARD BITE BITES COUILLE BORDEL PENIS VAGIN VIBRO FOUTRE FOUTU ENCULE CHIER CHIOTTE PEDE GOUINE NEGRE NEGRES RACISTE SUICIDE SPERME CLITORIS ORGASME NAINE NAIN NAINS OBESE CLODO DENIS PARIS ALPES RENNES NICE CANNES NANTES TOURS LILLE LAURENT MARTIN PIERRE LOUIS MARIE MARIO CAMUS CELTE SANTOS MILAN ROMAIN ADAM EDEN EMMA LENA JEAN SARAH ANGE LUCIE SERIAL MEDIAS CEDEX CODEX ALIAS CLONE STAFF SPEED STAND MATCH MATCHS COACH BREAK DRONE LEADER REMIX BASIC MASTER POKER TENNIS CARTEL LASER TERROR TERRORISTE ATTENTAT CADAVRE CANCER TUMEUR ESCLAVE STERILE DEBILE CRETIN IDIOT IDIOTE IDIOTS ALLEZ MERCI SEANT ADIOS LATIN RADIO RADIN REICH SLAVE ISLAM CORAN RABBIN PASTEUR TORAH RITAL SALAUD SALOP SALOPS TRANS DROGUE DROGUES DROGUER COCAINE HEROINE LESBIENNE PORNO CULOT CUL CULS NIQUE BAISE BAISER BAISERS BAISEE EROTIQUE TRUIE GARCE GARCES POUFFE CATIN CATINS PINE PINES MAURES INTER EXTRA PRIMO TIRANT SERENA PLAIE PLATES ABBE ADO MERE VERGE TETER SUCER JOUIR PISSER PENETRE PENETRER PERVERS PERVERSE FANTASME CHIALER CHOPER AFRO DEALER GALLO GOLDEN MARIA LICE DECA SIEUR SERRA MOISE MOREAU PERSE EUT LAI ORES CATCH DRIVE DRIVER SAOUL BOT NOVA LECHE LECHER TABOU MATER ENTUBER SYRIEN SERBE TUNISIEN TURCS GRECS GREC ISOLES MAGE LAS MONO DOM NEF ONCE SEIN ALTO CASTE SECTE RACES NOIRE NOIRES JAUNES VIERGE TIREUR FUSIL'''.split())-{'MERE','MERCI','ALLEZ','RADIO','LATIN','PASTEUR','PLATES','POKER','TENNIS','LASER','MATCH','PIERRE','DRONE','TYPE','SITE','MARS','SODA','STAND','RIME','PLAIE','TOLE','POLE','ANE'}
ok={w:f for w,f in ok.items() if w not in NON}
SIG={w:Counter(w) for w in V};BY=defaultdict(list)
for w in V: BY[''.join(sorted(set(w)))].append(w)
def sous(lettres,src):
    S=set(lettres);c=Counter(lettres);from itertools import combinations as cb;r=[]
    L=sorted(S)
    for k in range(1,len(L)+1):
        for t in cb(L,k):
            for w in BY.get(''.join(t),()):
                if w in src and all(SIG[w][x]<=c[x] for x in t): r.append(w)
    return r
def pose(mots,W,H,n,rnd):
    g={};pl=[]
    def libre(w,r,c,h):
        x=0;m=len(w);suite=False
        if r<0 or c<0 or (c+m if h else c+1)>W*2 or (r+1 if h else r+m)>H*2: return -1
        if ((r,c-1) if h else (r-1,c)) in g or ((r,c+m) if h else (r+m,c)) in g: return -1
        for i,l in enumerate(w):
            p=(r,c+i) if h else (r+i,c);q=g.get(p)
            if q:
                if q!=l or suite: return -1   # deux cases déjà prises à la suite : un mot est déjà là
                x+=1;suite=True
            else: suite=False
            if not q and (((r-1,c+i) in g or (r+1,c+i) in g) if h else ((r+i,c-1) in g or (r+i,c+1) in g)): return -1
        return x if x<m else -1
    def met(w,r,c,h):
        for i,l in enumerate(w): g[(r,c+i) if h else (r+i,c)]=l
        pl.append([w,r,c,int(h)])
    met(mots[0],H,W//2,rnd.random()<.7)
    reste=mots[1:]
    for tour in range(2):
        for w in list(reste):
            if len(pl)>=n: break
            best=None
            rs=[p[0] for p in g];cs=[p[1] for p in g];a,b,e,f=min(rs),max(rs),min(cs),max(cs)
            for (r0,c0),l in g.items():
                for i,x in enumerate(w):
                    if x!=l: continue
                    for h in(0,1):
                        r,c=(r0,c0-i) if h else (r0-i,c0);k=libre(w,r,c,h)
                        if k<1: continue
                        hh=max(b,r+(0 if h else len(w)-1))-min(a,r)+1;ww=max(f,c+(len(w)-1 if h else 0))-min(e,c)+1
                        if hh>H or ww>W: continue
                        s=k*6-hh-ww+rnd.random()
                        if best is None or s>best[0]: best=(s,r,c,h)
            if best: met(w,*best[1:]);reste.remove(w)
    a=min(p[0] for p in g);e=min(p[1] for p in g);H2=max(p[0] for p in g)-a+1;W2=max(p[1] for p in g)-e+1
    return [[w,r-a,c-e,h] for w,r,c,h in pl],H2,W2,len(g)
def grille(a):
    base,seuil,n,court,W,H=a
    rnd=random.Random(base+str(seuil));cand=[w for w in sous(base,V) if w in ok and ok[w]>=seuil]
    # une seule forme d'une même famille (LIVRE, LIVRES) quand c'est possible
    pleins=[w for w in cand if len(w)==len(base)];cand=[w for w in cand if len(w)<len(base)]
    if len(cand)<n-1: return None
    best=None
    for _ in range(220):
        k3=0;t=[]
        L=sorted(cand,key=lambda w:-(len(w)*1.1+rnd.random()*4+min(ok[w],5)*.25))
        for w in L:
            if len(w)==3:
                if k3>=court: continue
                k3+=1
            if any(w==x+'S' or x==w+'S' or w==x+'E' or x==w+'E' or w==x+'ES' or x==w+'ES' for x in t+[base]): continue
            t.append(w)
        t=[base]+t[:n+6]
        p,h,w,c=pose(t,W,H,n,rnd)
        s=len(p)*30-c*.6-abs(h-w)*1.5-h
        if len(p)==n and (best is None or s>best[0]): best=(s,p,h,w)
    if not best: return None
    _,p,h,w=best;L=list(base)
    for _ in range(50):
        rnd.shuffle(L)
        if ''.join(L) not in V and ''.join(L)!=base: break
    m={x[0] for x in p};bonus=sorted(x for x in sous(base,V) if x not in m)
    return {'l':''.join(L),'h':h,'w':w,'m':p,'b':' '.join(bonus)}
def lot(q):  # q: liste (longueur, seuil base, seuil mots, n, court, W, H, combien)
    global pris;out=[]
    for ln,sb,sm,n,court,W,H,k in q:
        B=[w for w in ok if len(w)==ln and w in N and ok[w]>=sb and ''.join(sorted(w)) not in pris];random.shuffle(B);res=[];i=0
        while len(res)<k and i<len(B):
            part=B[i:i+24];i+=24
            for r in PO.map(grille,[(b,sm,n,court,W,H) for b in part]):
                if r and len(res)<k:
                    s=''.join(sorted(r['l']))
                    if s not in pris: pris.add(s);res.append(r)
        if len(res)<k: print('manque',ln,n,len(res),k,file=sys.stderr)
        out.append(res)
    return out
if __name__=='__main__':
    random.seed(2412);pris=set();PO=Pool()
    niv=sum(lot([(5,4,3.6,5,3,7,6,5),(5,3.8,3.5,6,3,7,7,7),(6,4,3.6,7,3,8,7,12),(6,3.7,3.4,8,3,8,8,16),(7,4,3.5,8,2,8,8,14),(7,3.7,3.4,9,2,9,8,18),(7,3.4,3.2,10,2,9,8,12),(8,3.7,3.4,10,1,9,8,8),(8,3.4,3.2,11,1,9,8,8)]),[])
    # jours : 106 faciles, 158 moyens, 106 difficiles (comme Libère Pop)
    f=lot([(6,3.6,3.4,7,3,8,7,106)])[0];m=lot([(7,3.6,3.4,9,2,9,8,158)])[0];d=lot([(8,3.5,3.3,10,1,9,8,70),(7,3.4,3.2,10,1,9,8,36)]);d=d[0]+d[1]
    for x in (f,m,d): random.shuffle(x)
    json.dump(niv,open('niv.json','w'),separators=(',',':'));json.dump([f,m,d],open('jours.json','w'),separators=(',',':'))
    print(len(niv),[len(x) for x in (f,m,d)])
    U=Counter(w[0] for g in niv+f+m+d for w in g['m']);print(len(U));print(' '.join(sorted(U,key=lambda w:ok[w])[:700]));
    print('3-4:',' '.join(sorted(w for w in U if len(w)<5)))
    for g in (niv[0],niv[40],niv[95],f[0],d[0]):
        G=[['·']*g['w'] for _ in range(g['h'])]
        for w,r,c,h in g['m']:
            for i,l in enumerate(w): G[r+(0 if h else i)][c+(i if h else 0)]=l
        print(g['l'],len(g['b'].split()));print('\n'.join(' '.join(r) for r in G))
