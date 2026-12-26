# Bille Pop : fabrique les sons (bois, verre, marimba) en un seul fichier, sons.mp3, et sons.json (début, durée, volume). python3 sons.py
# Aucun son pris ailleurs : chaque choc est la somme des vibrations d'un petit objet (bois creux, bille de verre), sans bip ni buzzer.
import numpy as np, json, os, subprocess
from scipy.signal import butter, sosfilt, fftconvolve
F = 44100; al = np.random.default_rng(12); ICI = os.path.dirname(os.path.abspath(__file__))
def vide(d): return np.zeros(int(d * F))
def met(x, y, t=0, g=1):
    i = int(t * F); n = min(len(y), len(x) - i); x[i:i + n] += g * y[:n]; return x
def modes(L, d):   # L = [(fréquence, force, durée en s)]
    t = np.arange(int(d * F)) / F; y = sum(a * np.sin(2 * np.pi * f * t + i) * np.exp(-t * 6.9 / q) for i, (f, a, q) in enumerate(L)); return y * np.minimum(1, t / .0012)
def bande(y, a, b, o=2): return sosfilt(butter(o, [a, b], "band", fs=F, output="sos"), y)
def bas(y, a, o=2): return sosfilt(butter(o, a, "low", fs=F, output="sos"), y)
def clic(d=.02, a=500, b=3500): t = np.arange(int(d * F)) / F; return bande(al.normal(0, 1, len(t)) * np.exp(-t * 500), a, b)
def bois(f, d=.22, dur=1.0, c=.5): return met(modes([(f, 1, .15 * dur), (f * 2.41, .55, .09 * dur), (f * 4.2, .28, .05 * dur), (f * 6.7, .12, .03 * dur)], d), clic(), 0, c)
def verre(f, d=.3): return modes([(f, 1, .16), (f * 1.52, .5, .11), (f * 2.31, .3, .07)], d)
def marimba(f, d=1.1): return met(modes([(f, 1, .95), (f * 2, .1, .4), (f * 3.93, .22, .16), (f * 9.2, .05, .05)], d), clic(.015, 400, 2200), 0, .18)
def piece(y, m=.14, d=.7):   # une petite pièce autour du son
    t = np.arange(int(d * F)) / F; r = bas(al.normal(0, 1, len(t)) * np.exp(-t * 9), 3800); r /= np.sqrt((r ** 2).sum()); w = fftconvolve(y, r); o = np.zeros(len(w)); o[:len(y)] += y; return o + m * w
S = {}
def son(nom, y, vol, coupe=7000):
    y = bas(y, coupe); f = int(.03 * F); y[-f:] *= np.linspace(1, 0, f) ** 2; k = np.argmax(np.abs(np.cumsum(y[::-1] ** 2)) > 1e-6 * (y ** 2).sum()); y = y[:len(y) - k] if k else y; S[nom] = (y / np.abs(y).max(), vol)
son("prend", met(met(vide(.12), bois(640, .1, .45, .25)), bois(960, .08, .3, .1), .012, .35), .30)
son("pose", piece(met(met(vide(.3), bois(345, .26, .9, .7)), bois(505, .2, .7, .3), .034, .3), .09, .3), .62)
son("tourne", met(met(vide(.2), bois(470, .1, .45, .4), 0, .7), bois(590, .14, .6, .4), .075), .38)
son("ote", met(met(vide(.22), bois(520, .1, .5, .2), 0, .8), bois(345, .16, .7, .3), .06, .8), .40)
son("non", met(met(vide(.32), bois(262, .16, .9, .12)), bois(233, .18, .9, .12), .11, .85), .48, 1800)
t = np.arange(int(.42 * F)) / F; e = np.sin(np.pi * np.clip(t / .42, 0, 1) ** 1.7) ** 2; b = al.normal(0, 1, len(t)); w = np.clip(t / .36, 0, 1); son("elan", e * (bande(b, 250, 600) * (1 - w) + bande(b, 500, 1500) * w), .20, 2600)
son("lache", piece(met(met(met(vide(.4), bois(300, .3, 1.1, .5)), verre(1750, .1), 0, .16), bois(330, .2, .8, .3), .085, .35), .08, .3), .60)
son("tac", met(bois(510, .09, .4, .35), verre(2100, .05), 0, .1), .17)
son("choc", piece(met(bois(300, .2, .7, .8), verre(1900, .12), 0, .25), .08, .3), .42)
# tremplin : la toile se tend puis relance, avec un léger tremblement de ressort
t = np.arange(int(.5 * F)) / F; f = 215 + 270 * (1 - np.exp(-t * 7)) + 16 * np.sin(2 * np.pi * 17 * t) * np.exp(-t * 5); p = 2 * np.pi * np.cumsum(f) / F; y = (np.sin(p) + .32 * np.sin(2 * p) + .12 * np.sin(3 * p)) * np.exp(-t * 7.5) * np.minimum(1, t / .006); son("saut", piece(met(y, modes([(118, 1, .16), (188, .5, .1)], .2), 0, .8), .1, .4), .50, 4000)
# porte magique : clochettes de verre qui montent dans un souffle
y = vide(1.1); t = np.arange(int(.55 * F)) / F; met(y, bande(al.normal(0, 1, len(t)), 1200, 4200) * np.sin(np.pi * t / .55) ** 2, 0, .1)
for i, m in enumerate([76, 79, 83, 86, 88, 91]): f = 440 * 2 ** ((m - 69) / 12); met(y, modes([(f, 1, .5), (f * 2.76, .28, .2), (f * 5.4, .08, .08)], .6), .05 * i, .5 + .06 * i)
son("porte", piece(y, .3, .9), .36)
# la bille se casse : un choc puis des éclats légers, sans rien de strident
y = met(vide(.75), bois(330, .2, .8, .8), 0, .8)
for i in range(17): met(y, verre(al.uniform(1500, 3900), .25), .004 + .42 * (i / 17) ** 1.6 + al.uniform(0, .015), .5 * (1 - i / 20) * al.uniform(.5, 1))
son("casse", piece(y, .1, .4), .44, 5200)
# la bille tombe dans le trou et rebondit au fond d'un gobelet de bois
y = vide(.62); q = 0
for i, g in enumerate([1, .55, .34, .2, .12, .07]): met(y, met(modes([(305 + 8 * i, 1, .2), (640, .5, .12), (1010, .3, .08)], .25), verre(1650 + 60 * i, .06), 0, .14), q, g); q += .15 * .66 ** i
son("trou", piece(y, .12, .4), .62)
for i, f in enumerate([330, 392, 440]): son("hop%d" % i, met(bois(f, .14, .7, .2), clic(.02, 200, 900), 0, .3), .30, 3000)
note = lambda m: 440 * 2 ** ((m - 69) / 12)
y = vide(1.9)   # réussite : une petite phrase de marimba, puis l'accord
for m, q, g in [(67, 0, .7), (72, .11, .75), (76, .22, .8), (79, .33, .9), (76, .5, .6), (84, .62, 1), (72, .62, .5), (79, .62, .45), (60, .62, .5)]: met(y, marimba(note(m), 1.2), q, g)
son("gagne", piece(y, .22, .9), .55)
for i, m in enumerate([79, 84, 88]): son("etoile%d" % i, piece(met(marimba(note(m), .7), modes([(note(m) * 4, 1, .18)], .3), 0, .07), .2, .6), .36)
# la bille qui roule sur le bois : un grondement doux et de minuscules chocs, en boucle parfaite (calcul circulaire)
n = 2 * F; b = np.fft.rfft(al.normal(0, 1, n)); fr = np.fft.rfftfreq(n, 1 / F); r = sum(a / (1 + ((fr - f) / l) ** 2) for f, l, a in [(150, 60, .9), (310, 80, 1), (560, 130, .55), (980, 240, .22), (1700, 400, .07)]); y = np.fft.irfft(b * r, n); y /= y.std()
im = np.zeros(n); im[al.integers(0, n, 95)] = al.uniform(.2, 1, 95); y2 = np.fft.irfft(np.fft.rfft(im) * np.fft.rfft(met(np.zeros(n), bois(430, .1, .35, .2)))); y2 /= y2.std(); tt = np.arange(n) / F; y = (y * .75 + y2 * .5) * (1 + .18 * np.sin(2 * np.pi * 3 * tt) + .1 * np.sin(2 * np.pi * 5.5 * tt)); y /= np.abs(y).max()
S["roule"] = (np.concatenate([y, y[:F // 2]]), .30)
T = [vide(.08)]; pos = .08; J = {}
for k, (y, v) in S.items(): J[k] = [round(pos, 3), round(len(y) / F, 3), v]; T += [y * .89, vide(.12)]; pos += len(y) / F + .12
x = (np.concatenate(T) * 32767).astype("<i2").tobytes(); subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "s16le", "-ar", str(F), "-ac", "1", "-i", "-", "-b:a", "80k", os.path.join(ICI, "sons.mp3")], input=x, check=True)
json.dump(J, open(os.path.join(ICI, "sons.json"), "w"), separators=(",", ":")); print(round(pos, 1), "s", os.path.getsize(os.path.join(ICI, "sons.mp3")) // 1024, "ko", list(J))
if __name__ == "__main__":
    for k, (y, v) in S.items(): s = np.abs(np.fft.rfft(y)) ** 2; f = np.fft.rfftfreq(len(y), 1 / F); print(f"{k:8} {len(y)/F:.2f}s  centre {int((s*f).sum()/s.sum())} Hz  >4k {100*s[f>4000].sum()/s.sum():.1f}%  volume {20*np.log10(v*np.sqrt((y**2).mean())):.0f} dB")
