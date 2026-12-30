/* Rébus Pop : les énigmes. On ne joue qu'avec les objets déjà dessinés dans la scène.
   obj   : objet = { s: sélecteur, a: centre (sinon lu dans le style), o: [x, y, échelle, angle] décalage de départ, tap: se touche, axe: ne bouge que dans un sens }
   debut : quand l'énigme commence ; lache(c, objet, x, y) : on pose un objet ; touche(c, objet) : on le touche ; prend, bouge, vise, libre : cas spéciaux.
   suite : le prochain bon geste (sert à l'ampoule et aux tests).
   c     : met, base, retour, non (erreur), rate (erreur qui se voit : l'objet passe par ces points puis revient), regard (où les yeux regardent), bien (étape réussie), fin (énigme résolue), cl (classe de la scène), v (mémoire de l'énigme). */
{
  const pres = (x, y, a, b, r) => Math.hypot(x - a, y - b) < r;
  window.RE = {
    /* de quelle couleur est ce rire ? la larme et le « ha » le teignent aussi, mais mal */
    rire: { obj: { citron: { s: ".seul", o: [112, 132] }, larme: { s: ".oblar", a: [68, 318] }, ha: { s: ".obha", a: [180, 318] } },
      lache(c, k, x, y) { if (y > 262) return c.retour(k); if (k === "citron") return c.fin(k); c.cl(k === "larme" ? "bleu" : "violet", 900); c.non(k); },
      suite: () => ["pose", "citron", 180, 200] },
    /* le pansement tient les deux moitiés : l'arracher, puis tirer */
    coeur: { obj: { pans: { s: ".pans" }, g: { s: ".h1", a: [110, 205] }, d: { s: ".h2", a: [250, 205] } },
      vise(c, x, y) { if (!c.v.nu) return pres(x, y, 190, 206, 74) ? "pans" : pres(x, y, 180, 205, 170) ? "g" : null; return pres(x, y, 180, 205, 180) ? (x < 188 ? "g" : "d") : null; },
      lache(c, k, x, y) { if (k === "pans") { if (pres(x, y, 190, 206, 84)) return c.retour(k); c.v.nu = 1; c.cache(k); c.cl("fendu"); return c.bien(1); } if (!c.v.nu) { c.tremble("pans"); return c.non(k); } const d = x - (k === "g" ? 110 : 250); if (k === "g" ? d < -34 : d > 34) return c.fin(); c.retour(k); },
      suite: c => c.v.nu ? ["pose", "d", 310, 215] : ["pose", "pans", 300, 316] },
    /* le mot regarde le signe qu'il veut avaler : tout est dans ses yeux */
    gros: { obj: Object.fromEntries([1, 2, 3, 4].map(i => ["s" + i, { s: `.juron:nth-of-type(${i})`, a: [180, 180], tap: 1 }])),
      debut(c) { c.v.n = 0; c.v.q = c.melange(["s1", "s2", "s3", "s4"]); this.veut(c); },
      veut(c) { const k = c.v.q[c.v.n]; if (k) c.regard(...c.centre(c.o[k].els[0])); },
      touche(c, k) { if (k !== c.v.q[c.v.n]) { c.v.n = 0; c.v.q.forEach(k => c.montre(k)); [1, 2, 3].forEach(i => c.cl("et" + i, false)); c.non(); return this.veut(c); } c.cache(k); c.v.n++; [1, 2, 3, 4].forEach(i => c.cl("et" + i, c.v.n === i)); c.bien(c.v.n); if (c.v.n === 4) return c.apres(260, () => c.fin()); this.veut(c); },
      suite: c => c.v.n < 4 ? ["tape", c.v.q[c.v.n]] : ["attend"] },
    /* les lunettes sont grises : les pétales les teintent d'abord */
    rose: { obj: { lun: { s: ".lun", a: [180, 150], o: [0, 206] }, p1: { s: ".pc1", a: [44, 74] }, p2: { s: ".pc2", a: [316, 96] }, p3: { s: ".pc3", a: [52, 306] } },
      debut(c) { c.v.n = 0; },
      lache(c, k, x, y) { if (k === "lun") { if (!pres(x, y, 180, 150, 105)) return c.retour(k); if (c.v.n === 3) return c.fin(k); c.cl("refus", 620); return c.rate(k, [[180, 150], [180, 150], [236, 268, 1, 40]], 300); } const [a, b] = c.xy("lun"); if (!pres(x, y, a, b, 74)) return c.retour(k); c.cache(k); c.v.n++; c.cl("ros" + c.v.n); c.bien(c.v.n); },
      suite: c => { const k = ["p1", "p2", "p3"].find(k => !c.o[k].fait); return k ? ["pose", k, ...c.xy("lun")] : ["pose", "lun", 180, 150]; } },
    /* tout doit changer de côté : la terre au ciel, le ciel par terre */
    envers: { obj: { mais: { s: ".mais" }, arb: { s: ".arb" }, n1: { s: ".nc1", a: [70, 34] }, n2: { s: ".nc2", a: [276, 58] } },
      but: { mais: [84, 46], arb: [286, 44], n1: [96, 320], n2: [262, 326] },
      debut(c) { c.v.ok = new Set(); },
      lache(c, k, x, y) { const ciel = k === "mais" || k === "arb"; if (c.v.ok.has(k)) return c.retour(k); if (ciel ? y > 118 : y < 262) return c.retour(k); c.base(k, ...this.but[k], 1, 180); c.v.ok.add(k); c.bien(c.v.ok.size); if (c.v.ok.size === 4) c.apres(420, () => c.fin()); },
      suite(c) { const k = ["mais", "n1", "arb", "n2"].find(k => !c.v.ok.has(k)); return k ? ["pose", k, ...this.but[k]] : ["attend"]; } },
    /* il se calme vite : il faut l'énerver plus vite qu'il ne refroidit */
    voir: { obj: { mot: { s: ".mo", tap: 1 } }, direct: 1,
      debut(c) { c.v.r = 0; c.toutes(560, () => { c.v.r = Math.max(0, c.v.r - 1); this.maj(c); }); },
      maj(c) { c.cl("et1", c.v.r >= 2 && c.v.r < 5); c.cl("et2", c.v.r >= 5); },
      touche(c) { c.v.r++; c.son(Math.min(12, c.v.r)); c.tremble("mot"); this.maj(c); if (c.v.r >= 8) c.fin("mot"); },
      suite: () => ["tape", "mot"] },
    /* les deux chaises sont du même côté : il n'y a pas d'« entre » */
    chaises: { obj: { ass: { s: ".ass", o: [-92, -150] }, c0: { s: ".d0,.lab0", a: [54, 214], o: [130, 0], axe: "x" }, c1: { s: ".d1,.lab1", a: [306, 214], axe: "x" } },
      debut(c) { c.v.p = { c0: 184, c1: 306 }; },
      lache(c, k, x, y) { const p = c.v.p; if (k !== "ass") { const autre = p[k === "c0" ? "c1" : "c0"], q = [54, 184, 306].filter(v => v !== autre && Math.abs(v - autre) > 110).sort((a, b) => Math.abs(a - x) - Math.abs(b - x))[0]; if (Math.abs(q - p[k]) > 60) c.bien(1); p[k] = q; return c.base(k, q, 214); }
        if (y < 110) return c.retour(k); const l = Object.values(p).sort((a, b) => a - b); if (l[0] === 54 && l[1] === 306 && Math.abs(x - 180) < 62) return c.fin(k);
        const q = l.find(v => Math.abs(v - x) < 58), d = q == null ? 1 : q > 180 && l[0] < 180 || q === 306 ? -1 : 1; /* sur une chaise il glisse, à côté il tombe */
        c.rate(k, q == null ? [[x, 206], [x, 324, 1, -80]] : [[q, 158], [q, 158, 1, d * 12], [q + d * 78, 326, 1, d * 95]], 250); },
      suite: c => { const l = Object.values(c.v.p).sort((a, b) => a - b); return l[0] === 54 && l[1] === 306 ? ["pose", "ass", 180, 206] : ["pose", c.v.p.c0 < c.v.p.c1 ? "c0" : "c1", 54, 214]; } },
    /* un coup de ciseaux ne suffit pas : il faut quatre morceaux */
    cheveux: { obj: { cis: { s: ".cis", o: [0, 218, .78] } },
      debut(c) { c.v.c = []; },
      trous: c => [...c.f.querySelectorAll(".q")].map(q => c.bord(q)).slice(0, 3).map((b, i, l) => [i, b[1]]),
      lache(c, k, x, y) { if (y > 262 || y < 90) return c.retour(k); const t = this.trous(c).filter(([i]) => !c.v.c.includes(i)).sort((a, b) => Math.abs(a[1] - x) - Math.abs(b[1] - x))[0]; if (Math.abs(t[1] - x) > 34) return c.non(k); c.v.c.push(t[0]); const l = c.f.querySelectorAll(".q"), n = c.v.c.length; l.forEach((q, i) => { q.style.translate = `${(c.v.c.filter(j => j < i).length - n / 2) * .2}em 0`; }); if (n === 3) return c.fin(k); c.bien(n); c.retour(k); },
      suite(c) { const t = this.trous(c).find(([i]) => !c.v.c.includes(i)); return ["pose", "cis", t[1], 200]; } },
    /* le pot au milieu, puis faire tourner les lettres du doigt */
    pot: { obj: { pot: { s: ".potx,.motpot", a: [180, 190], o: [-116, -118, .56] } },
      debut(c) { c.v.t = 0; },
      lache(c, k, x, y) { if (c.v.pose) return c.retour(k); if (!pres(x, y, 180, 200, 82)) return c.retour(k); c.v.pose = 1; c.base(k, 180, 190, 1); c.cl("pose"); c.bien(1); },
      vise: c => c.v.pose ? null : undefined,
      libre(c, e, x, y) { if (!c.v.pose) return; const a = Math.atan2(y - 214, x - 180); if (e === "debut") { c.v.a = a; return; } if (e === "bouge") { let d = a - c.v.a; d -= Math.round(d / (2 * Math.PI)) * 2 * Math.PI; c.v.a = a; c.v.t += d; c.st.tour = c.v.t; const q = Math.floor(Math.abs(c.v.t) / 1.2); if (q !== c.v.q) { c.v.q = q; c.son(q * 2); } if (Math.abs(c.v.t) > 5.6) c.fin(); } },
      suite: c => c.v.pose ? ["tour", 180, 214, 120] : ["pose", "pot", 180, 200] },
    /* tant qu'elle compte le mouton, elle dort : la lune seule ne suffit pas */
    nuit: { obj: { lune: { s: ".lune" }, mout: { s: ".mout", a: [180, 190], o: [0, 134] } },
      lache(c, k, x, y) { if (k === "mout") { if (x > 40 && x < 320 && y < 366 && y > 6) return c.retour(k); c.base(k, x < 180 ? -90 : 450, y); c.v.parti = 1; c.cl("reveil"); return c.bien(1); } if (y < 150) return c.retour(k); if (c.v.parti) return c.fin(k); c.cl("lueur", 900); c.cl("compte", 1000); c.rate(k, [[180, 226], [180, 226], [180, 226]], 280); },
      suite: c => c.v.parti ? ["pose", "lune", 180, 230] : ["pose", "mout", 346, 316] },
    /* la voiture file : l'attraper au vol et la ramener en arrière */
    tour: { obj: { auto: { s: ".auto", a: [180, 226], axe: "x" } },
      prend(c, k) { const x = c.centre(".auto")[0]; c.cl("arret", true); c.met(k, x, 226); c.v.x = x; },
      bouge(c, k, x) { c.cl("demi", x < c.v.x - 24); },
      lache(c, k, x) { if (x < c.v.x - 96) return c.fin(k); const v = x > c.v.x + 40; c.cl("arret", false); c.cl("demi", false); c.base(k, 180, 226); if (v) c.non(k); },
      suite: c => { const x = c.centre(".auto")[0]; return x > 190 && x < 320 ? ["pose", "auto", Math.max(24, x - 150), 226, 1] : ["attend"]; } },
    /* un point roule sur un i couché : il faut d'abord les relever */
    points: { obj: { i0: { s: ".ii0", o: [0, 0, 1, 90], tap: 1 }, i1: { s: ".ii1", tap: 1 }, i2: { s: ".ii2", o: [0, 0, 1, -90], tap: 1 }, ...Object.fromEntries([0, 1, 2].map(i => ["b" + i, { s: `.bil:nth-of-type(${i + 1})`, o: [0, 156] }])) },
      debut(c) { c.v.d = [0, 1, 0]; c.v.p = [0, 0, 0]; },
      touche(c, k) { const i = +k[1]; if (c.v.d[i]) return c.tremble(k); c.v.d[i] = 1; c.base(k, [84, 180, 276][i], 236, 1, 0); c.bien(1); },
      lache(c, k, x, y) { const X = [84, 180, 276], i = X.map((v, i) => [Math.abs(v - x), i]).sort((a, b) => a[0] - b[0])[0][1]; if (Math.abs(X[i] - x) > 46 || y > 262 || y < 130 || c.v.p[i]) return c.retour(k); if (!c.v.d[i]) { const d = i === 2 ? -1 : 1; return c.rate(k, [[X[i], 206], [X[i] + d * 48, 206, 1, d * 160], [X[i] + d * 66, 336, 1, d * 260]], 230); } c.v.p[i] = 1; c.base(k, X[i], 186); c.fixe(k); const n = c.v.p.filter(Boolean).length; c.bien(n + 1); if (n === 3) c.apres(320, () => c.fin()); },
      suite: c => { const i = c.v.d.indexOf(0); if (i >= 0) return ["tape", "i" + i]; const j = c.v.p.indexOf(0), k = ["b0", "b1", "b2"].find(k => !c.o[k].fixe); return j < 0 ? ["attend"] : ["pose", k, [84, 180, 276][j], 186]; } },
    /* la poire voit venir le couteau : lui cacher les yeux avec sa feuille, puis couper au milieu */
    poire: { obj: { feui: { s: ".feui", o: [208, -34] }, cout: { s: ".cout", o: [-26, 176, 1, 90] } },
      prend(c, k, x, y) { if (k === "cout") c.met(k, x, y - 30, 1, 0); if (k === "feui" && c.v.cache) { c.v.cache = 0; c.cl("aveugle", false); } },
      lache(c, k, x, y) { const [a, b] = c.centre(".acte .yx"); if (k === "feui") { if (!pres(x, y, a, b, 27)) { c.base(k, 304, 104, 1); return; } c.base(k, a - 34, b + 20, 3); c.v.cache = 1; c.cl("aveugle", true); return c.bien(1); } if (y > 272) return c.retour(k); if (!c.v.cache) { c.cl("esquive", 600); return c.non(k); } if (Math.abs(x - 186) < 40) return c.fin(k); c.cl(x < 186 ? "poussed" : "pousseg", 650); c.non(k); },
      suite: c => c.v.cache ? ["pose", "cout", 188, 196] : ["pose", "feui", ...c.centre(".acte .yx")] },
    /* le diable s'échappe à chaque tour, et le cercle se referme : il faut recommencer */
    cercle: { obj: { diab: { s: ".diab,.sansmot", a: [180, 180], o: [0, -92] } },
      debut(c) { c.v.n = 0; },
      lache(c, k, x, y) { if (!(c.v.n ? pres(x, y, 180, 230 - c.v.n * 12, 84) : y > 212)) return c.retour(k); c.v.n++; if (c.v.n === 3) return c.fin(k); c.st.serre = c.v.n * .36; c.bien(c.v.n); c.base(k, c.v.n === 1 ? 58 : 302, 62, .8); },
      suite: c => ["pose", "diab", 180, c.v.n ? 222 - c.v.n * 12 : 262] },
    /* l'autre se cache derrière et suit partout ; il ne reste à découvert que si on tire du côté opposé */
    double: { obj: { un: { s: ".un", o: [34, 52] }, deux: { s: ".deux", o: [-34, -82], fixe: 1 } },
      debut(c) { c.v.n = 0; this.cachette(c); },
      cachette(c) { const D = [[-1, -1], [1, -1], [-1, 1], [1, 1]].filter(d => !c.v.d || d[0] !== c.v.d[0] || d[1] !== c.v.d[1]); c.v.d = D[Math.floor(Math.random() * D.length)]; this.derriere(c, 180, 180); },
      derriere(c, x, y) { c.met("deux", x + c.v.d[0] * 27, y + c.v.d[1] * 30); },
      prend(c) { c.o.deux.els[0].classList.add("tenu"); },
      bouge(c, k, x, y) { const [a, b] = c.v.d, dx = x - 180, dy = y - 180, l = Math.hypot(dx, dy); c.v.bon = l > 8 && -(dx * a * 27 + dy * b * 30) / (l * Math.hypot(27, 30)) > .55; c.v.loin = l; c.v.bon ? this.derriere(c, 180, 180) : this.derriere(c, x, y); },
      lache(c, k) { c.o.deux.els[0].classList.remove("tenu"); const ok = c.v.bon && c.v.loin > 74; c.v.bon = 0; c.v.loin = 0; if (ok) { c.v.n++; if (c.v.n === 3) return c.fin("un"); c.bien(c.v.n); } c.retour("un"); this.derriere(c, 180, 180); if (ok) c.apres(480, () => this.cachette(c)); },
      suite: c => ["pose", "un", 180 - c.v.d[0] * 62, 180 - c.v.d[1] * 70] },
    /* les cœurs éclatent du plus petit au plus grand, sinon tout revient */
    tomber: { obj: Object.fromEntries([0, 1, 2, 3, 4].map(i => ["c" + i, { s: ".c" + i, tap: 1 }])), ordre: ["c3", "c2", "c0", "c4", "c1"],
      debut(c) { c.v.n = 0; },
      touche(c, k) { if (k !== this.ordre[c.v.n]) { c.v.n = 0; c.apres(520, () => c.tremble("c3")); this.ordre.forEach(k => c.montre(k)); [1, 2, 3, 4].forEach(i => c.cl("et" + i, false)); return c.non(); } c.cache(k); c.cl("et" + c.v.n, false); c.v.n++; c.bien(c.v.n); if (c.v.n === 5) return c.apres(240, () => c.fin()); c.cl("et" + c.v.n); },
      suite(c) { return c.v.n < 5 ? ["tape", this.ordre[c.v.n]] : ["attend"]; } },
    /* la conscience ne tient pas en place : lâcher le poids au bon moment */
    conscience: { obj: { masse: { s: ".masse", a: [180, 112], o: [0, -30, .82] }, mot: { s: ".ecr", fixe: 1 } }, direct: 1,
      ou: t => 180 + 92 * Math.sin(t / 1000 * 2 * Math.PI / 3.2),
      debut(c) { c.toutes(16, () => { if (!c.v.arret) c.met("mot", this.ou(performance.now()), 268); }); },
      lache(c, k, x, y) { if (c.v.tombe) return; if (Math.abs(x - 180) > 150) return c.retour(k); c.v.tombe = 1; c.met(k, x, 196, .82); c.f.classList.add("lourd"); c.apres(300, () => { c.v.tombe = 0; c.f.classList.remove("lourd"); if (Math.abs(this.ou(performance.now()) - x) < 40) return c.fin(k); c.rate(k, [[x, 306], [x, 306]], 260); }); },
      suite(c) { return !c.v.tombe && Math.abs(this.ou(performance.now() + 480) - 180) < 16 ? ["pose", "masse", 180, 120, 1] : ["attend"]; } },
    /* les yeux s'ouvrent dans un ordre : le refaire */
    peur: { obj: Object.fromEntries([0, 1, 2, 3].map(i => ["y" + i, { s: `.yn:nth-of-type(${i + 1})`, tap: 1 }])), direct: 1,
      debut(c) { const q = []; while (q.length < 4) { const n = Math.floor(Math.random() * 4); if (n !== q.at(-1)) q.push(n); } c.v.q = q; c.v.i = 0; c.v.j = 0; c.v.montre = 1; c.apres(500, () => this.montrer(c)); },
      ouvre(c, n, ms) { const e = c.o["y" + n].els[0]; e.classList.add("ouv"); c.apres(ms, () => e.classList.remove("ouv")); },
      montrer(c) { const j = ++c.v.j; c.v.montre = 1; c.v.i = 0; c.v.q.forEach((n, i) => c.apres(i * 620, () => { if (c.v.j !== j) return; this.ouvre(c, n, 430); c.son(i * 2); })); c.apres(2500, () => { if (c.v.j !== j) return; c.v.montre = 0; c.apres(5200, () => { if (c.v.j === j && !c.v.i) this.montrer(c); }); }); },
      touche(c, k) { if (c.v.montre) return; const n = +k[1]; this.ouvre(c, n, 300); if (n !== c.v.q[c.v.i]) { c.v.montre = 1; c.v.j++; c.non(); return c.apres(800, () => this.montrer(c)); } c.v.i++; c.v.j++; c.bien(c.v.i); if (c.v.i === 4) { c.v.montre = 1; c.apres(300, () => c.fin()); } else { const j = c.v.j; c.apres(6000, () => { if (c.v.j === j) this.montrer(c); }); } },
      suite: c => c.v.montre ? ["attend"] : ["tape", "y" + c.v.q[c.v.i]] },
    /* chaque plateau veut un poids et une mesure */
    mesures: { obj: { P0: { s: ".p0 .mo:nth-of-type(1)", o: [0, 28] }, P1: { s: ".p1 .mo:nth-of-type(1)", o: [-188, 7] }, M0: { s: ".p0 .mo:nth-of-type(2)", o: [188, -27] }, M1: { s: ".p1 .mo:nth-of-type(2)", o: [0, -36] } },
      debut(c) { c.v.c = { P0: 0, P1: 0, M0: 1, M1: 1 }; },
      range(c) { const K = Object.keys(c.v.c), w = k => k[0] === "P" ? 3 : 1, L = K.filter(k => !c.v.c[k]).reduce((a, k) => a + w(k), 0), bal = (2 * L - 8) / 6; c.f.style.setProperty("--bal", bal.toFixed(3)); [0, 1].forEach(s => { let bas = 190; K.filter(k => c.v.c[k] === s).sort((a, b) => (a[0] === "M" ? 0 : 1) - (b[0] === "M" ? 0 : 1)).forEach(k => { const h = k[0] === "P" ? 42 : 30, de = +k[1]; c.base(k, s ? 274 : 86, bas - h / 2 + (s === de ? 0 : (s ? -1 : 1) * 36 * bal)); bas -= h + 3; }); }); },
      lache(c, k, x) { const s = x > 180 ? 1 : 0, avant = c.v.c[k]; c.v.c[k] = s; this.range(c); if (avant !== s) c.bien(1); const v = c.v.c; if (v.P0 !== v.P1 && v.M0 !== v.M1) c.apres(520, () => c.fin()); },
      suite: c => { const v = c.v.c; return v.P0 === v.P1 ? ["pose", "P1", v.P1 ? 86 : 274, 140] : v.M0 === v.M1 ? ["pose", "M1", v.M1 ? 86 : 274, 170] : ["attend"]; } },
    /* trop haut pour sauter d'un coup : un nuage sert de marche */
    cheval: { obj: { gal: { s: ".gal", o: [0, 152] }, prin: { s: ".prin", o: [0, -160], fixe: 1 }, n1: { s: ".nc1", a: [64, 34] }, n2: { s: ".nc2", a: [296, 26] } },
      lache(c, k, x, y) {
        if (k !== "gal") { if (c.v.sur && c.v.marche === k) return c.retour(k); if (y > 176 && y < 292 && !c.v.marche) { c.v.marche = k; c.base(k, 180, 246); return c.bien(1); } if (c.v.marche === k) c.v.marche = 0; c.base(k, k === "n1" ? 64 : 296, k === "n1" ? 34 : 26); return; }
        if (y < 140) { if (c.v.sur) return c.fin(k); c.cl("chute", 900); return c.rate(k, [[176, 108, 1, -10], [176, 304, 1, 14]], 320); }
        if (y < 246 && c.v.marche) { if (!c.v.sur) c.bien(2); c.v.sur = 1; return c.base(k, 176, 196); }
        if (c.v.sur) { c.v.sur = 0; c.base(k, 176, 300); } else c.retour(k); },
      suite: c => c.v.sur ? ["pose", "gal", 176, 96] : c.v.marche ? ["pose", "gal", 176, 200] : ["pose", "n1", 180, 240] },

    /* ---- sans un mot ---- */
    /* trop de lumière et trop de bruit : la lune, les deux fenêtres, puis le mouton */
    wdodo: { obj: { nu: { s: ".wnu", o: [-216, -30] }, f0: { s: ".f0", a: [40, 210], tap: 1 }, f1: { s: ".f1", a: [92, 210], tap: 1 }, mout: { s: ".wmout", o: [-196, 8] } },
      debut(c) { c.v = Object.assign(c.v, { lune: 0, f0: 0, f1: 0 }); },
      maj(c) { const n = c.v.lune + c.v.f0 + c.v.f1; [1, 2, 3].forEach(i => c.cl("et" + i, n === i)); c.cl("ombre", c.v.lune); c.bien(n); },
      prend(c, k) { if (k === "nu" && c.v.lune) { c.v.lune = 0; this.maj(c); } },
      touche(c, k) { c.v[k] = 1 - c.v[k]; c.cl("off" + k[1], c.v[k]); this.maj(c); },
      lache(c, k, x, y) {
        if (k === "nu") { if (!pres(x, y, 290, 66, 62)) return c.base(k, 72, 48); c.base(k, 288, 78); c.v.lune = 1; return this.maj(c); }
        const loin = x < 16 || x > 344 || y > 372, pop = pres(x, y, 262, 306, 62) || pres(x, y, 176, 262, 74), chez = pres(x, y, 66, 210, 56); if (!loin && !pop && !chez) return c.retour(k);
        if (c.v.lune + c.v.f0 + c.v.f1 === 3) return c.fin(k); c.cl("ebloui", 900); c.rate(k, [[x, y - 26], [x, y], [(x + 66) / 2, 270]], 220); },
      suite: c => !c.v.lune ? ["pose", "nu", 288, 72] : !c.v.f0 ? ["tape", "f0"] : !c.v.f1 ? ["tape", "f1"] : ["pose", "mout", 262, 306] },
    /* une poire qui tombe de haut s'écrase : lui faire un coussin avant de couper */
    wpoire: { obj: { nu: { s: ".wnu" }, cis: { s: ".wcis" }, poi: { s: ".wpoi", o: [122, -92] } },
      prend(c, k) { if (k === "nu" && c.v.nu && !c.v.coupe) c.v.nu = 0; },
      bouge(c, k, x, y) { if (k !== "poi" || c.v.coupe) return; const dx = x - 208, dy = y - 204, l = Math.hypot(dx, dy); if (l > 20) c.met(k, 208 + dx / l * 20, 204 + dy / l * 20); },
      lache(c, k, x, y) {
        if (k === "nu") { if (c.v.coupe) return c.retour(k); if (!pres(x, y, 208, 282, 74)) return c.base(k, 74, 46); c.base(k, 208, 292); c.v.nu = 1; return c.bien(1); }
        if (k === "cis") { c.retour(k); if (c.v.coupe || !pres(x, y, 208, 164, 60)) return; c.cl("coupe", true); if (!c.v.nu) { c.rate("poi", [[208, 330, 1, 70], [214, 334, .92, 96]], 330); return c.apres(760, () => c.cl("coupe", false)); } c.v.coupe = 1; c.base("poi", 208, 250); return c.bien(2); }
        if (!c.v.coupe) return c.retour(k); if (pres(x, y, 78, 268, 86)) return c.fin(k); c.retour(k); },
      suite: c => !c.v.nu ? ["pose", "nu", 208, 286] : !c.v.coupe ? ["pose", "cis", 208, 166] : ["pose", "poi", 82, 280] },
    /* un trou et un gardien : l'arbre fait un pont, la fleur occupe le mouton */
    wtoit: { obj: { arb: { s: ".warb2", o: [-56, -50, 1, -90] }, fle: { s: ".wfle" }, mout: { s: ".wmou2", o: [232, 0], fixe: 1 }, pop: { s: ".wpop", o: [-280, 0] } },
      lache(c, k, x, y) {
        if (k === "arb") { if (c.v.pont) return c.retour(k); if (x < 156 || x > 262) return c.retour(k); c.v.pont = 1; c.base(k, 180, 252, 1, 0); c.fixe(k); return c.bien(1); }
        if (k === "fle") { if (!pres(x, y, 276, 236, 62)) return c.retour(k); c.v.mout = 1; c.cache(k); c.base("mout", 452, 238); return c.bien(2); }
        if (x < 112) return c.retour(k); if (!c.v.pont) return c.rate(k, [[176, 222], [180, 340, .9, 24]], 330); if (!c.v.mout) { c.tremble("mout"); return c.rate(k, [[226, 226], [150, 200, 1, -16]], 260); } c.fin(k); },
      suite: c => !c.v.pont ? ["pose", "arb", 190, 200] : !c.v.mout ? ["pose", "fle", 274, 232] : ["pose", "pop", 300, 224] }
  };
}
