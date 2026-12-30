/* Rébus Pop sur motipop.fr : sons, clavier, progression gardée sur l'appareil et dans le compte, points au classement */
{
  const lit = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
  const ecrit = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const reduit = matchMedia("(prefers-reduced-motion:reduce)").matches;
  let MOI = lit("fl-me", null); if (!MOI || !MOI.name || !MOI.token || MOI.guest) MOI = null;   // sans pseudo, le serveur reconnaît l'invité à son cookie

  /* ---- progression : { f: étoiles par niveau, or: cartes en or, suite: 3 étoiles d'affilée } ---- */
  const vide = () => ({ f: {}, or: {}, suite: 0 }), prog = lit("rebus-prog", null) || {};
  const autre = MOI && prog.qui && prog.qui !== MOI.name;   // un autre joueur utilisait cet appareil : sa progression est dans son compte
  const mem = { rb: autre ? vide() : Object.assign(vide(), { f: prog.f || {}, or: prog.or || {}, suite: prog.suite || 0 }) };
  const garde = () => ecrit("rebus-prog", { qui: MOI ? MOI.name : prog.qui && !autre ? prog.qui : "", ...mem.rb });

  async function serveur(op, x) {
    const r = await fetch("/api/p/rebus", { method: "POST", keepalive: true, headers: { "content-type": "application/json" }, body: JSON.stringify({ op, ...(MOI ? { name: MOI.name, token: MOI.token } : {}), ...x }) });
    if (!r.ok) throw Error(r.status); return r.json();
  }
  // réunit le compte et l'appareil : on garde toujours le meilleur des deux
  async function synchro() {
    if (!MOI) return; garde();
    try {
      const { reb } = await serveur("sync", { f: mem.rb.f, or: mem.rb.or }); if (!reb) return; let neuf = false;
      for (const k in reb.f) if (reb.f[k] > (mem.rb.f[k] || 0)) { mem.rb.f[k] = reb.f[k]; neuf = true; }
      for (const k in reb.or) if (!mem.rb.or[k]) { mem.rb.or[k] = 1; neuf = true; }
      if (neuf) { garde(); if (LABO_REBUS.enAlbum()) LABO_REBUS.album(); }
    } catch (e) {}   // hors connexion : ce sera fait au prochain passage
  }
  let gid = null; const debut = id => { gid = serveur("start", { n: id }).then(r => r.gid).catch(() => null); };
  async function fini(o, el) {
    const g = await gid, dit = (t, gain) => { if (!el.isConnected) return; el.innerHTML = t; el.classList.toggle("gain", !!gain); el.hidden = !t; }, pts = n => { n = Math.max(1, Math.round(n)); return n + (n > 1 ? " points" : " point"); }, lien = '<a href="/appli#profil">Crée ton pseudo</a>';
    if (g) try {
      const r = await serveur("fin", { gid: g, n: o.id, et: o.et, or: o.or ? 1 : 0 });
      if (r.invite) dit(r.gain > 0 ? "+" + pts(r.gain) + ". " + lien + " pour entrer au classement." : lien + " pour garder ta progression.", r.gain > 0);
      else dit(r.gain > 0 ? "+" + pts(r.gain) + " au classement" : r.plafond ? "Maximum du jour atteint." : "", r.gain > 0);
    } catch (e) {}
    synchro();
  }

  /* ---- sons doux, jamais de buzzer ---- */
  let ac = null, muet = !!lit("rebus-muet", false);
  const note = (f, t, d, v) => { if (muet) return; try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === "suspended") ac.resume(); const o = ac.createOscillator(), g = ac.createGain(), a = ac.currentTime + t; o.type = "sine"; o.frequency.value = f; g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(v || .12, a + .015); g.gain.exponentialRampToValueAtTime(.0001, a + d); o.connect(g).connect(ac.destination); o.start(a); o.stop(a + d + .03); } catch (e) {} };
  const son = {
    touche: k => note(480 + 45 * ((k || 0) % 9), 0, .09, .07),
    pop: () => { note(392, 0, .1, .07); note(587, .05, .16, .09); },
    non: () => { note(300, 0, .16, .08); note(262, .1, .2, .07); },
    mot: () => [523, 659, 784].forEach((f, i) => note(f, i * .08, .26)),
    gagne: () => [523, 659, 784, 1047].forEach((f, i) => note(f, i * .11, .45)),
    perdu: () => [392, 349, 330].forEach((f, i) => note(f, i * .16, .4, .08))
  };
  const secoue = e => { if (!e) return; e.classList.remove("non"); void e.offsetWidth; e.classList.add("non"); };

  let J = null;
  addEventListener("keydown", e => {
    if (!J || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key.toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");   // « é » compte comme E
    if (/^[A-Z]$/.test(k)) J.touche(k); else if (e.key === "Backspace") J.touche("ef"); else if (e.key === "Enter" && !(document.activeElement && document.activeElement.closest("button"))) { e.preventDefault(); J.touche("ok"); }
  });
  window.LABO = {
    mem, garde, debut, fini, api: { son, secoue, reduit }, muet: () => muet, note() {}, accueil: () => { location.href = "/appli"; },
    coupe() { muet = !muet; ecrit("rebus-muet", muet); if (!muet) son.touche(3); },
    jeu(id, o) { J = o; },
    // première visite : on joue tout de suite ; sinon l'album
    lance() { J.plein(Object.keys(mem.rb.f).length ? null : 0); synchro(); }
  };
}

/* Pop, dessiné à plat dans le style des scènes. Repère : 100 x 120. Ses yeux sont ceux des mots : ils suivent le doigt.
   Humeurs, par classe : rien = il attend, « joie » = il saute, « dort » = il dort, « veut » = il espère. */
{
  const oeil = '<i class="o"><i class="p"></i></i>';
  const M = '<path d="M41 66V55.500l9 7 9-7V66" fill="none" stroke="#7a4dff" stroke-width="4.200" stroke-linecap="round" stroke-linejoin="round"/>';
  const corps = `<svg viewBox="0 0 100 120" aria-hidden="true">
    <g class="jb" fill="#e2872a"><rect x="31" y="92" width="12" height="22" rx="6"/><rect x="57" y="92" width="12" height="22" rx="6"/><ellipse cx="35" cy="114" rx="11" ry="6"/><ellipse cx="65" cy="114" rx="11" ry="6"/></g>
    <g class="bas0" fill="none" stroke="#e2872a" stroke-width="10" stroke-linecap="round"><path d="M12 60Q-1 70 4 84"/><path d="M88 60q13 10 8 24"/></g>
    <g class="haut0" fill="none" stroke="#e2872a" stroke-width="10" stroke-linecap="round"><path d="M13 58Q-3 46 2 28"/><path d="M87 58q16-12 11-30"/></g>
    <rect x="10" y="14" width="80" height="84" rx="24" fill="#d98422"/><rect x="10" y="8" width="80" height="84" rx="24" fill="#ffb84a"/>
    <rect x="13.500" y="11.500" width="73" height="77" rx="20.500" fill="none" stroke="#39d3d9" stroke-width="5"/><path d="M50 88.500h16A20.500 20.500 0 0086.500 68V32A20.500 20.500 0 0066 11.500H50" fill="none" stroke="#a55bff" stroke-width="5"/>
    <g fill="#ff8f6b"><ellipse cx="25" cy="60" rx="6.500" ry="4.500"/><ellipse cx="75" cy="60" rx="6.500" ry="4.500"/></g>${M}
    <path class="m0" d="M43 77h14" stroke="#5a2a0c" stroke-width="4.500" stroke-linecap="round"/><ellipse class="m2" cx="50" cy="77" rx="5" ry="6" fill="#5a2a0c"/><path class="m1" d="M35 71h30q0 16-15 16T35 71z" fill="#8a1f2b"/><path class="m1" d="M41 82q9-6 18 0-4 5-9 5t-9-5z" fill="#ff7d7d"/></svg>`;
  window.POPV = (x, y, w, k = "", z = 6) => `<div class="wpop ${k}" aria-hidden="true" style="left:${x / 3.6}%;top:${y / 3.6}%;font-size:calc(var(--u,1px)*${w});z-index:${z}"><div class="wcorps">${corps}<i class="yx" style="left:50%;top:.31em;--e:.26em">${oeil + oeil}</i></div></div>`;
}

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

/* Rébus Pop : les 20 expressions, puis les scènes sans un mot (« muet »). Chaque mot est un personnage qui joue l'expression.
   Repère de dessin : 360 x 360. Dans « rep » : * = mot caché, ~ = petit mot donné, ? = mot donné par l'énigme, rien = indice (mot de la scène, lettres mélangées ; un seul par expression).
   Énigme : la scène commence muette (classe « calme ») et ses objets sont mal placés, voir rebus-enigmes.js. Les pièces « cal » n'existent que dans ce temps-là.
   Fin : « acte » = [x, y, échelle] de la scène de départ, « dep » = mots qui se décalent, « fin » = mots qui entrent [texte, x, y, taille]. */
{
  const L = t => [...t].map((l, i) => `<b style="--i:${i}">${l}</b>`).join("");
  const boite = (k, m, x, y, s, c, o, dans, z) => `<button class="mo ${k}" data-m="${m}" aria-label="Mot mélangé" style="left:${x / 3.6}%;top:${y / 3.6}%;font-size:calc(var(--u)*${s});--c:${c};--o:${o};z-index:${z || 3}">${dans}</button>`;
  const T = (t, x, y, s, c, o, e = {}) => boite(e.k || "", e.m || t, x, y, s, c, o, `<span class="mi">${L(t)}${e.y || ""}</span>`, e.z);
  const oe = '<i class="o"><i class="p"></i></i>';
  const Y = (x, y, s, h, un) => `<i class="yx ${h || ""}" style="left:${x}%;top:${y}em;--e:${s}em">${un ? oe : oe + oe}</i>`;
  const D = (k, x, y, w, vb, d, z) => `<svg class="de ${k}" aria-hidden="true" viewBox="${vb}" style="left:${x / 3.6}%;top:${y / 3.6}%;width:calc(var(--u)*${w});z-index:${z || 2}">${d}</svg>`;
  const N = (n, k, f) => Array.from({ length: n }, (_, i) => `<i class="${k}" aria-hidden="true" style="--n:${i};${f ? f(i) : ""}"></i>`).join("");
  const en = (x, y) => `left:${x / 3.6}%;top:${y / 3.6}%;`;
  const COEUR = '<path d="M50 88C10 58 6 34 18 20 30 7 45 14 50 28 55 14 70 7 82 20 94 34 90 58 50 88z"/>';
  /* lettres qui tournent : sur une ellipse (devant et derrière) ou sur un cercle */
  /* tant que la scène est muette les lettres attendent, ensuite elles rejoignent la ronde */
  const tourne = (st, u, f, calme, fixe) => {
    let vif = true, t0 = 0, muet = !!st.dataset.calme, t1 = muet ? 0 : -9; const mele = (a, b, k) => a.map((v, i) => i === 3 ? b[3] : v + (b[i] - v) * k);
    const pose = t => { const l = [...st.querySelectorAll(".orb")], fin = !!st.dataset.fin; if (muet && !st.dataset.calme) { muet = false; t1 = t; } st.sc = (st.sc || 0) + ((st.serre || 0) - (st.sc || 0)) * .12; const k = muet ? 0 : Math.min(1, (t - t1) / .8), d = k * k * (3 - 2 * k); l.forEach((e, i) => { const n = l.length, v = muet ? calme(i, n, st) : f(fin ? +e.dataset.rang : i, t - Math.max(0, t1), n, fin), [x, y, s, z] = k < 1 && !muet ? mele(calme(i, n, st), v, d) : v; e.style.transform = `translate(-50%,-50%) translate(${x * u()}px,${y * u()}px) scale(${s})`; e.style.zIndex = z; }); };
    st.repose = () => { if (fixe) { muet = !!st.dataset.calme; t1 = -9; } pose(0); }; pose(0); if (fixe) return () => {}; const pas = t => { if (!vif) return; t0 = t0 || t; if (st.offsetParent) pose((t - t0) / 1000); requestAnimationFrame(pas); }; requestAnimationFrame(pas); return () => { vif = false; };
  };
  const orb = (mot, s, c, o, yeux) => [...mot].map((l, i) => T(l, 180, 180, s, c, o, { k: "orb", m: mot, y: yeux === i ? Y(50, -.12, .34) : "" })).join("");

  /* morceaux des scènes sans mot */
  const MOUTON = '<path d="M34 66v20M60 66v20" stroke="#38305a" stroke-width="8" stroke-linecap="round"/><g fill="#d6cdea"><circle cx="24" cy="50" r="18"/><circle cx="44" cy="40" r="20"/><circle cx="64" cy="50" r="18"/><circle cx="42" cy="58" r="18"/></g><g fill="#fff"><circle cx="22" cy="46" r="16"/><circle cx="42" cy="36" r="18"/><circle cx="60" cy="47" r="16"/></g><ellipse cx="82" cy="42" rx="14" ry="17" fill="#38305a"/><circle cx="86" cy="38" r="4" fill="#fff"/>';
  const NU = (k, x, y, w) => D(k, x, y, w, "0 0 124 66", '<path d="M26 62a22 22 0 01-2-44 32 32 0 0160-6 25 25 0 0114 50z" fill="#eef7fc"/><path d="M26 62a22 22 0 01-20-14q52 12 104-18a25 25 0 01-12 32z" fill="#cfe2f0"/>', 6);
  const BULLE = (x, y, d) => `<svg class="wbul cal" viewBox="0 0 84 96" aria-hidden="true" style="left:${x / 3.6}%;top:${y / 3.6}%"><g fill="#fff"><circle cx="42" cy="38" r="37"/><circle cx="46" cy="82" r="6"/><circle cx="50" cy="92" r="3.500"/></g>${d}</svg>`;

  const S = [
    { id: "rire", fc: ["#fff04a", "#8d9400"], acte: [0,-58,.86], fin: [["JAUNE", 180, 288, 84]], rep: "RIRE JAUNE*", a: "#6b3df0", b: "#5529cf", g: "#7d4dff", sens: "Se forcer à rire alors qu’on est gêné.",
      h: () => T("RIRE", 180, 200, 118, "#ffd23f", "#b57c00", { y: Y(50, -.2, .32, "rit") }) + N(4, "ha") + N(4, "larme") + N(8, "citron") + '<i class="citron seul" aria-hidden="true" style="left:50%;top:52%"></i><i class="larme oblar cal" aria-hidden="true"></i><i class="ha obha cal" aria-hidden="true"></i>' },
    { id: "gros", fc: ["#fff3df", "#cf9a5c"], acte: [0,54,.88], fin: [["GROS", 180, 88, 102]], rep: "GROS* MOT", a: "#ff6a48", b: "#ee4f2d", g: "#ff7d5c", sens: "Un mot grossier.",
      h: () => T("MOT", 180, 205, 136, "#fff3df", "#cf9a5c", { y: Y(56, -.16, .28, "fache") }) + N(8, "juron") },
    { id: "rose", fc: ["#ff5fa8", "#a62a68"], acte: [0,-32,.78], fin: [["LA", 180, 26, 40], ["EN", 56, 290, 40], ["ROSE", 216, 290, 84]], rep: "LA~ VIE EN~ ROSE*", a: "#7487b8", b: "#61749f", g: "#ffc4dd", sens: "Voir seulement le bon côté des choses.",
      h: () => T("VIE", 180, 215, 138, "#ff8cc0", "#b23a74", { y: Y(50, -.16, .3) + '<svg class="lun" viewBox="0 0 120 54" aria-hidden="true"><g fill="rgba(255,70,150,.42)" stroke="#ff2f8a" stroke-width="7"><circle cx="31" cy="27" r="22"/><circle cx="89" cy="27" r="22"/></g><path d="M53 24q7-6 14 0" fill="none" stroke="#ff2f8a" stroke-width="7" stroke-linecap="round"/></svg>' }) + N(9, "petale") + '<i class="petale pc1 cal"></i><i class="petale pc2 cal"></i><i class="petale pc3 cal"></i>' },
    { id: "envers", fc: ["#fff3df", "#8a6a3c"], acte: [0,-46,.86], fin: [["LE", 46, 44, 36], ["À L’", 180, 250, 34], ["ENVERS", 180, 308, 64]], rep: "LE~ MONDE À~ L’~ ENVERS*", a: "#25a9c4", b: "#1c93ac", g: "#3cc0da", sens: "Une situation contraire à ce qui est normal.",
      f: '<i class="nuage" style="left:10%;top:12%"></i><i class="nuage n2" style="left:62%;top:20%"></i>',
      h: () => '<i class="herbe" aria-hidden="true"></i>' + T("MONDE", 180, 160, 80, "#fff3df", "#bd8f55", { y: Y(50, -.24, .36) }) + D("mais", 84, 262, 84, "0 0 100 100", '<path d="M14 48v44h72V48z" fill="#ffe3a8"/><path d="M4 52L50 10l46 42z" fill="#f0483e"/><rect x="42" y="62" width="18" height="30" rx="4" fill="#8a4a1c"/>') + D("arb", 290, 256, 66, "0 0 80 110", '<rect x="34" y="62" width="12" height="44" rx="5" fill="#8a4a1c"/><circle cx="40" cy="38" r="32" fill="#2f8f4e"/><circle cx="30" cy="30" r="12" fill="#46ad68"/>') + '<i class="nuage nc nc1 cal" aria-hidden="true"></i><i class="nuage nc nc2 cal" aria-hidden="true"></i>' },
    { id: "tomber", fc: ["#fff3df", "#8a1a47"], acte: [0,16,.98], fin: [["TOMBER", 180, 146, 70]], rep: "TOMBER* AMOUREUX", a: "#e23c74", b: "#c92a60", g: "#ff5a90", sens: "Se mettre à aimer quelqu’un.", sol: 1,
      h: () => T("AMOUREUX", 180, 262, 54, "#fff3df", "#8a1a47", { y: Y(50, -.34, .5) }) + Array.from({ length: 5 }, (_, i) => D("coe c" + i, [70, 290, 180, 116, 244][i], [120, 96, 60, 40, 150][i], [40, 62, 30, 22, 50][i], "0 0 100 96", `<g fill="${["#ffd1e0", "#ff9dbd", "#fff3df", "#ff9dbd", "#ffd1e0"][i]}">${COEUR}</g>`)).join("") },
    { id: "coeur", fc: ["#ff5d6c", "#a3202f"], acte: [0,-56,.9], fin: [["BRISÉ", 180, 286, 88]], rep: "CŒUR BRISÉ*", a: "#3d2c86", b: "#322272", g: "#5b43b8", sens: "Avoir un grand chagrin d’amour.",
      h: () => boite("cas", "CŒUR", 180, 205, 92, "#ff5d6c", "#a3202f", `<span class="mi"><span class="h1">${L("CŒUR")}${Y(37, -.24, .36, "triste", 1)}</span><span class="h2" aria-hidden="true">${L("CŒUR")}${Y(68, -.24, .36, "triste", 1)}</span></span>`) + N(7, "pluie", i => en(30 + i * 50, 20 + (i % 3) * 26)) + D("pans", 190, 206, 124, "0 0 140 60", '<g transform="rotate(-14 70 30)"><rect x="6" y="12" width="128" height="36" rx="18" fill="#ffd9a8"/><rect x="46" y="12" width="48" height="36" fill="#f3bf83"/><g fill="#c98f52"><circle cx="58" cy="24" r="3"/><circle cx="82" cy="24" r="3"/><circle cx="58" cy="37" r="3"/><circle cx="82" cy="37" r="3"/></g></g>', 6) },
    { id: "peur", fc: ["#5db8ff", "#1b57a3"], acte: [0,-30,.86], fin: [["UNE", 180, 38, 40], ["BLEUE", 180, 290, 84]], rep: "UNE~ PEUR BLEUE*", a: "#13275c", b: "#0d1c46", g: "#1e3d8c", sens: "Avoir une très grande peur.",
      h: () => T("PEUR", 180, 210, 110, "#5db8ff", "#1b57a3", { y: Y(50, -.24, .4, "peur") }) + N(4, "yn", i => en([44, 314, 70, 286][i], [70, 96, 316, 326][i])) },
    { id: "pot", fin: [], rep: "TOURNER AUTOUR* DU~ POT?", a: "#f7a823", b: "#ea9410", g: "#ffbd45", sens: "Ne pas oser dire les choses directement.", sol: 1,
      h: () => D("potx", 180, 190, 152, "0 0 160 210", '<path d="M80 92V52" stroke="#2f8f4e" stroke-width="8" stroke-linecap="round"/><path d="M80 74q-34 4-42-26 34-4 42 26zM80 62q30 0 40-28-34-2-40 28z" fill="#3fae60"/><circle cx="80" cy="34" r="15" fill="#fff3df"/><circle cx="80" cy="34" r="7" fill="#f0483e"/><path d="M26 112h108l-14 84a10 10 0 01-10 8H50a10 10 0 01-10-8z" fill="#c4552a"/><rect x="16" y="90" width="128" height="30" rx="10" fill="#db6a3b"/>', 10) + T("POT", 180, 222, 44, "#fff3df", "#7d300f", { z: 11, k: "motpot" }) + '<i class="trou" aria-hidden="true"></i>' + orb("TOURNER", 56, "#5b2a91", "#33125a", 1),
      ronde: [["AUTOUR", 8], ["DU", 15]],
      v: (st, u, fixe) => tourne(st, u, (i, t, n, fin) => { const a = fin ? Math.PI / 2 + (i - 3) * Math.PI / 9 - t * .55 : Math.PI / 2 + (i - (n - 1) / 2) * .54 - (t * .55 - .85 * Math.sin(t * .55)), p = Math.sin(a), k = fin ? .7 : .9; return [-(fin ? 158 : 148) * Math.cos(a), 34 + (fin ? 104 : 84) * p, k * (.84 + .18 * p), p > 0 ? 20 : 1]; }, (i, n, st) => { const a = Math.PI / 2 + (i - (n - 1) / 2) * .54 - (st.tour || 0), p = Math.sin(a); return [-148 * Math.cos(a), 34 + 84 * p, .9 * (.84 + .18 * p), p > 0 ? 20 : 1]; }, fixe) },
    { id: "voir", fc: ["#e8232e", "#860d16"], acte: [0,-54,.88], fin: [["ROUGE", 180, 288, 82]], rep: "VOIR ROUGE*", a: "#ffd3bb", b: "#ffc2a3", g: "#ff9c80", sens: "Se mettre dans une grande colère.",
      h: () => T("VOIR", 180, 210, 114, "#e8232e", "#860d16", { y: Y(50, -.2, .34, "fache") }) + N(6, "vap", i => en(i % 2 ? 326 : 34, 150)) },
    { id: "tour", fc: ["#fff3df", "#0d5a50"], acte: [0,64,.94], fin: [["DEMI", 180, 56, 80]], rep: "DEMI* - TOUR", a: "#1f9c8c", b: "#178374", g: "#2fbaa8", sens: "Repartir dans l’autre sens.",
      h: () => T("TOUR", 180, 176, 112, "#fff3df", "#0d5a50", { k: "moitie", y: Y(50, -.2, .34) }) + '<i class="route" aria-hidden="true"></i>' + D("auto", 180, 226, 82, "0 0 110 56", '<path d="M8 34q0-10 12-12l12-2q8-16 22-16h14q14 0 22 16l8 2q8 2 8 12v6H8z" fill="#ffd23f"/><path d="M38 20q6-9 14-9h2v9zM60 11h8q8 0 13 9H60z" fill="#2b5b73"/><circle cx="30" cy="42" r="11" fill="#1d0d30"/><circle cx="80" cy="42" r="11" fill="#1d0d30"/><circle cx="30" cy="42" r="4" fill="#fff"/><circle cx="80" cy="42" r="4" fill="#fff"/>', 6) },
    { id: "double", fc: ["#ffd23f", "#b57c00"], acte: [0,38,.82], fin: [["DOUBLE", 180, 50, 74]], rep: "DOUBLE* JEU", a: "#c92a7c", b: "#b01c68", g: "#e24795", sens: "Tromper les autres en jouant deux rôles.",
      h: () => T("JEU", 146, 128, 106, "#ffd23f", "#b57c00", { z: 4, k: "un", y: Y(50, -.16, .32) }) + T("JEU", 214, 262, 106, "#fff3df", "#7d1250", { k: "deux", y: Y(50, -.16, .32, "ruse") }) },
    { id: "nuit", fc: ["#ffffff", "#8698d8"], acte: [0,-54,.86], fin: [["BLANCHE", 180, 290, 62]], rep: "NUIT BLANCHE*", a: "#141a42", b: "#0f1433", g: "#2a3478", sens: "Passer la nuit sans dormir.",
      h: () => N(14, "etl", i => en((i * 97) % 350 + 5, (i * 61) % 150 + 6)) + D("lune", 300, 62, 74, "0 0 80 80", '<path d="M54 8a34 34 0 100 62A40 40 0 0154 8z" fill="#ffe9a8"/>') + T("NUIT", 180, 232, 116, "#ffffff", "#8698d8", { y: Y(50, -.2, .4, "cerne") }) + `<i class="saut" aria-hidden="true">${D("mout", 180, 190, 70, "0 0 90 66", '<g fill="#fff"><circle cx="26" cy="30" r="17"/><circle cx="44" cy="22" r="18"/><circle cx="60" cy="32" r="17"/><circle cx="40" cy="38" r="17"/></g><path d="M30 50v12M52 50v12" stroke="#1d0d30" stroke-width="6" stroke-linecap="round"/><ellipse cx="74" cy="28" rx="11" ry="13" fill="#1d0d30"/><circle cx="77" cy="25" r="2.500" fill="#fff"/>')}</i>` + N(3, "dodo") },
    { id: "chaises", fc: ["#5b2a91", "#33125a"], acte: [0,-22,.95], fin: [["ENTRE", 107, 322, 46], ["DEUX", 266, 322, 46]], rep: "ASSIS ENTRE? DEUX? CHAISES~", a: "#f0b23a", b: "#e09f22", g: "#ffc95c", sens: "Être dans une situation peu claire, sans choisir.", sol: 1,
      h: () => [54, 306].map((x, i) => D("cha d" + i, x, 214, 104, "0 0 124 176", `<g fill="#8a4a1c"><rect x="14" y="40" width="12" height="130" rx="5"/><rect x="98" y="40" width="12" height="130" rx="5"/></g><rect x="4" y="6" width="116" height="48" rx="12" fill="#a85c25"/><rect x="2" y="100" width="120" height="20" rx="9" fill="#a85c25"/>`) + T("CHAISE", x, 165, 23, "#fff3df", "#6b3410", { m: "CHAISES", k: "lab" + i })).join("") + T("ASSIS", 180, 206, 44, "#5b2a91", "#33125a", { k: "ass", z: 6, y: Y(50, -.34, .5, "peur") }) },
    { id: "cercle", fin: [], rep: "CERCLE* VICIEUX", a: "#2c1a63", b: "#221250", g: "#452b94", sens: "Un problème qui se nourrit de lui-même.",
      h: () => D("rond", 180, 180, 250, "0 0 250 250", '<circle cx="125" cy="125" r="112" fill="none" stroke="#5a3fae" stroke-width="10" stroke-dasharray="26 18" stroke-linecap="round"/>', 1) + D("diab", 180, 180, 104, "0 0 110 110", '<path d="M22 34Q10 20 16 4q18 6 24 20zM88 34q12-14 6-30-18 6-24 20z" fill="#ffd23f"/><circle cx="55" cy="60" r="42" fill="#f0483e"/><path d="M36 78q19 16 38 0" fill="none" stroke="#1d0d30" stroke-width="6" stroke-linecap="round"/>', 2) + `<i class="mo sansmot" aria-hidden="true" style="left:50%;top:50%;font-size:calc(var(--u)*80);z-index:3"><span class="mi">${Y(0, -.16, .3, "fache")}</span></i>` + orb("VICIEUX", 58, "#ff6f9f", "#8f1f4c"),
      ronde: [["CERCLE", 8]],
      v: (st, u, fixe) => tourne(st, u, (i, t, n, fin) => { const a = -Math.PI / 2 + i / (fin ? 15 : n) * 2 * Math.PI + t * (fin ? .3 : .4); return [128 * Math.cos(a), 128 * Math.sin(a), fin ? .84 : 1, 4]; }, (i, n, st) => { const k = st.sc || 0, j = i - (n - 1) / 2, a = Math.PI / 2 - j / n * 2 * Math.PI, x = j * 47; return [x + (128 * Math.cos(a) - x) * k, 104 + (128 * Math.sin(a) - 104) * k, .94, 4]; }, fixe) },
    { id: "cheval", fc: ["#fff3df", "#2f6f9e"], dep: { CHEVAL: [0, -30], PRINCIPES: [0, 48] }, fin: [["À", 30, 52, 42], ["SUR", 133, 222, 44], ["LES", 232, 222, 44]], rep: "À~ CHEVAL SUR? LES~ PRINCIPES~", a: "#4fa9e6", b: "#3d95d1", g: "#6fc0f5", sens: "Être très strict sur les règles.", f: '<i class="nuage" style="left:12%;top:20%"></i><i class="nuage n2" style="left:64%;top:12%"></i>', sol: "#3f9e5a",
      h: () => T("CHEVAL", 176, 148, 66, "#c06c2c", "#6b3410", { k: "gal", y: Y(90, -.3, .34) + '<svg class="crin" viewBox="0 0 60 70" aria-hidden="true"><path d="M8 66Q0 30 22 8q-2 14 6 18 0-14 12-20-2 16 8 20-14 8-20 24-6 14-20 16z" fill="#5a2a0c"/></svg><svg class="queue" viewBox="0 0 60 60" aria-hidden="true"><path d="M58 14Q30 6 20 28T4 54q26 4 34-14 6-14 20-12z" fill="#5a2a0c"/></svg>' + N(4, "pat") }) + T("PRINCIPES", 180, 262, 55, "#eef1f8", "#8492ad", { k: "prin" }) + '<i class="nuage nc nc1 cal" aria-hidden="true"></i><i class="nuage nc nc2 cal" aria-hidden="true"></i>' },
    { id: "poire", fc: ["#fff3df", "#0e4a3e"], acte: [0,-2,.9], fin: [["COUPER", 138, 44, 52], ["LA", 299, 44, 52], ["EN", 69, 310, 50], ["DEUX", 224, 310, 72]], rep: "COUPER? LA~ POIRE EN~ DEUX?", a: "#1f7a68", b: "#176555", g: "#2c9a84", sens: "Trouver un accord où chacun fait un effort.",
      h: () => boite("coupe", "POIRE", 180, 214, 92, "#c9e24b", "#6c860f", `<span class="mi"><span class="h1">${L("POI")}${Y(56, -.2, .36, "peur")}</span><span class="h2">${L("RE")}</span></span>`) + D("feui", 96, 138, 58, "0 0 70 50", '<path d="M8 46Q14 26 34 22" stroke="#7a4a1c" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M30 24Q40 0 68 6 60 34 30 24z" fill="#58b85a"/>', 2) + D("cout", 206, 150, 58, "0 0 60 230", '<path d="M14 90h32v106q0 26-32 30z" fill="#e8eef6"/><path d="M14 90h9v134l-9 2z" fill="#b9c6d8"/><rect x="12" y="6" width="36" height="88" rx="13" fill="#5b2a91"/>', 6) },
    { id: "conscience", fc: ["#fff3df", "#4c3b86"], dep: { CONSCIENCE: [0, 34] }, fin: [["UN", 44, 50, 44], ["SUR", 140, 234, 44], ["LA", 232, 234, 44]], rep: "UN~ POIDS SUR? LA~ CONSCIENCE~", a: "#8573c4", b: "#725fb3", g: "#a08fe0", sens: "Avoir un regret qui pèse.",
      h: () => `<span class="masse">${D("", 180, 112, 222, "0 0 200 150", '<circle cx="100" cy="26" r="19" fill="none" stroke="#2b2f3c" stroke-width="13"/><path d="M44 44h112l34 90a10 10 0 01-10 12H20a10 10 0 01-10-12z" fill="#2b2f3c"/><path d="M52 52h96l4 12H48z" fill="#454b5e"/>')}${T("POIDS", 180, 143, 52, "#ffd23f", "#8a5f00", { z: 5 })}</span>` + T("CONSCIENCE", 180, 268, 45, "#fff3df", "#4c3b86", { k: "ecr", y: Y(9, -.18, .46, "peur") }) },
    { id: "mesures", fc: ["#fff3df", "#8a3a08"], acte: [0,-14,.96], fin: [["DEUX", 78, 280, 42], ["DEUX", 282, 280, 42]], rep: "DEUX? POIDS DEUX? MESURES~", a: "#ee7d2b", b: "#db6a18", g: "#ff9747", sens: "Juger différemment deux cas pareils.",
      h: () => D("pied", 180, 214, 120, "0 0 120 270", '<rect x="53" y="10" width="14" height="240" rx="7" fill="#5a2a0c"/><rect x="14" y="244" width="92" height="20" rx="10" fill="#5a2a0c"/>', 1) + '<i class="fleau" aria-hidden="true"></i>' + [86, 274].map((x, i) => `<span class="plat p${i}">${D("", x, 158, 140, "0 0 140 190", '<path d="M70 4L16 128M70 4l54 124" stroke="#5a2a0c" stroke-width="5" stroke-linecap="round"/><path d="M4 128h132q-8 38-66 38T4 128z" fill="#ffd23f"/><path d="M4 128h132l-2 9H6z" fill="#ffe48a"/>')}${T("POIDS", x, 141, 41, "#fff3df", "#8a3a08", { z: 4 })}${T("MESURE", x, 178, 25, "#fff3df", "#8a3a08", { m: "MESURES", z: 4 })}</span>`).join("") },
    { id: "points", fc: ["#fff3df", "#0a5358"], dep: { POINTS: [0, 34] }, fin: [["METTRE", 134, 38, 44], ["LES", 278, 38, 44], ["SUR", 140, 146, 32], ["LES", 218, 146, 32]], rep: "METTRE* LES~ POINTS SUR? LES~ I~", a: "#0f8f96", b: "#0b7a80", g: "#19b3bb", sens: "Dire les choses très clairement.", sol: 1,
      h: () => T("POINTS", 180, 66, 56, "#ffd23f", "#9c6d00") + [84, 180, 276].map((x, i) => T("ı", x, 236, 172, "#fff3df", "#0a5358", { m: "I", k: "ii" + i }) + `<i class="bil" aria-hidden="true" style="${en(x, 186)}--n:${i}"></i>`).join("") },
    { id: "cheveux", fc: ["#fff3df", "#1f4470"], dep: { CHEVEUX: [0, -28] }, fin: [["COUPER", 130, 58, 48], ["LES", 290, 58, 48], ["EN", 57, 298, 44], ["QUATRE", 217, 298, 54]], rep: "COUPER? LES~ CHEVEUX EN~ QUATRE*", a: "#3a6ea8", b: "#2c5b90", g: "#4f8acb", sens: "Se perdre dans des détails inutiles.",
      h: () => boite("mech", "CHEVEUX", 180, 228, 56, "#ffb066", "#9a4d12", `<span class="mi">${["CH", "EV", "EU", "X"].map((p, k) => `<span class="q" style="--k:${k}">${L(p)}<svg viewBox="0 0 60 50" preserveAspectRatio="none" aria-hidden="true"><path d="M8 48Q0 24 12 4M24 48Q16 22 28 2M40 48Q34 24 44 4M54 48Q50 26 58 8" fill="none" stroke="#c4661c" stroke-width="6" stroke-linecap="round"/></svg></span>`).join("")}</span>`) + D("cis", 180, 96, 122, "0 0 130 100", '<g class="l1"><path d="M60 52L122 30" stroke="#e8eef6" stroke-width="12" stroke-linecap="round"/><circle cx="28" cy="70" r="17" fill="none" stroke="#f0483e" stroke-width="10"/><path d="M42 60l18-8" stroke="#f0483e" stroke-width="11" stroke-linecap="round"/></g><g class="l2"><path d="M60 48L122 70" stroke="#c9d5e4" stroke-width="12" stroke-linecap="round"/><circle cx="28" cy="30" r="17" fill="none" stroke="#f0483e" stroke-width="10"/><path d="M42 40l18 8" stroke="#f0483e" stroke-width="11" stroke-linecap="round"/></g><circle cx="60" cy="50" r="6" fill="#24113d"/>', 6) },
    /* ---- sans un mot : Pop veut quelque chose, sa bulle le montre. La scène est dessinée résolue ; « o » (rebus-enigmes.js) la dérange. ---- */
    { id: "wdodo", muet: 1, nom: "Pop dort enfin !", rep: "", a: "#2b3076", b: "#232864", g: "#1d2154", sens: "Résolu sans un mot.",
      h: () => '<svg class="wray cal" viewBox="0 0 360 360" aria-hidden="true"><path d="M262 60L96 318H262L318 82z" fill="#ffe9a0" opacity=".2"/></svg>' + D("wter", 180, 544, 1500, "0 0 1500 600", '<path d="M0 34Q750 -22 1500 34V600H0z" fill="#3d3389"/><path d="M0 34Q750 -22 1500 34v20Q750 -2 0 54z" fill="#4a3fa0"/>', 1) + D("wlune", 292, 62, 84, "0 0 80 80", '<circle cx="40" cy="40" r="36" fill="#ffe9a0"/><g fill="#f2d272"><circle cx="28" cy="30" r="7"/><circle cx="50" cy="48" r="9"/><circle cx="50" cy="22" r="4"/></g>', 1) + NU("wnu", 288, 78, 124)
        + D("wmais", 66, 196, 112, "0 0 112 120", '<path d="M14 50v68h84V50z" fill="#8f6fd6"/><path d="M2 58L56 8l54 50z" fill="#5b3aa8"/><rect x="46" y="84" width="22" height="34" rx="6" fill="#3a2478"/>', 2) + '<i class="wfen f0" aria-hidden="true"></i><i class="wfen f1" aria-hidden="true"></i>'
        + D("wmout", 262, 306, 92, "0 0 100 92", MOUTON, 5) + '<i class="wbru cal" aria-hidden="true"></i>' + POPV(176, 252, 98, "veut") + BULLE(168, 146, '<path d="M26 34h16L26 54h16M50 20h13L50 36h13" fill="none" stroke="#3a2478" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>') + N(3, "wzz") },
    { id: "wpoire", muet: 1, nom: "Pop a sa poire !", rep: "", a: "#6cc0ec", b: "#58aede", g: "#83d0f6", sens: "Résolu sans un mot.",
      h: () => D("wter", 180, 598, 1500, "0 0 1500 600", '<path d="M0 34Q750 -22 1500 34V600H0z" fill="#58b368"/><path d="M0 34Q750 -22 1500 34v20Q750 -2 0 54z" fill="#7ccc7c"/>', 1) + D("warb", 272, 192, 196, "0 0 196 300", '<path d="M122 90v210h26V90z" fill="#8a4a1c"/><path d="M132 116Q84 100 34 108" fill="none" stroke="#8a4a1c" stroke-width="13" stroke-linecap="round"/><g fill="#2f8f4e"><circle cx="108" cy="52" r="38"/><circle cx="152" cy="44" r="46"/><circle cx="168" cy="88" r="30"/></g><g fill="#4fb870"><circle cx="102" cy="42" r="15"/><circle cx="146" cy="30" r="18"/></g>', 1) + '<i class="wtig cal" aria-hidden="true"></i>' + NU("wnu", 74, 46, 112)
        + D("wpoi", 86, 296, 50, "0 0 60 76", '<path d="M32 12q-2-8 4-12" fill="none" stroke="#6b3d12" stroke-width="5" stroke-linecap="round"/><path d="M30 10c12 0 14 12 16 22 3 10 12 14 12 26 0 12-12 18-28 18S2 70 2 58c0-12 9-16 12-26 2-10 4-22 16-22z" fill="#c9e24a"/><path d="M46 32c3 10 12 14 12 26 0 12-12 18-28 18-10 0-18-2-23-7 30 6 44-10 39-37z" fill="#a8c22c"/><ellipse cx="21" cy="50" rx="5" ry="9" fill="#eaf7a0"/>', 8)
        + D("wcis", 176, 330, 56, "0 0 100 100", '<path d="M44 58L78 6" stroke="#dfe7f2" stroke-width="12" stroke-linecap="round"/><path d="M56 58L22 6" stroke="#fff" stroke-width="12" stroke-linecap="round"/><g fill="none" stroke="#f0483e" stroke-width="11"><circle cx="28" cy="76" r="15"/><circle cx="72" cy="76" r="15"/></g><circle cx="50" cy="49" r="5" fill="#38305a"/>', 7)
        + POPV(76, 256, 96, "veut") + BULLE(92, 148, '<g transform="translate(24 14) scale(.62)"><path d="M32 12q-2-8 4-12" fill="none" stroke="#6b3d12" stroke-width="6" stroke-linecap="round"/><path d="M30 10c12 0 14 12 16 22 3 10 12 14 12 26 0 12-12 18-28 18S2 70 2 58c0-12 9-16 12-26 2-10 4-22 16-22z" fill="#a8c22c"/></g>') },
    { id: "wtoit", muet: 1, nom: "Pop est rentré !", rep: "", a: "#ffb562", b: "#ffa548", g: "#ffc67f", sens: "Résolu sans un mot.",
      h: () => D("wter", 180, 560, 1500, "0 0 1500 600", '<path d="M700 26h100v574H700z" fill="#3a9fdc"/><path d="M700 34q12-10 25 0t25 0 25 0 25 0" fill="none" stroke="#a6dcf7" stroke-width="6"/><path d="M0 0h690q16 0 16 16v584H0zM794 16q0-16 16-16h690v600H794z" fill="#58b368"/><path d="M0 0h690q16 0 16 16v6H0zM794 16q0-16 16-16h690v22H794z" fill="#7ccc7c"/>', 1)
        + D("wmai2", 318, 210, 84, "0 0 100 124", '<path d="M14 54v68h72V54z" fill="#fff0d0"/><path d="M2 62L50 14l48 48z" fill="#e8453c"/><rect x="36" y="76" width="28" height="46" rx="8" fill="#8a4a1c"/><circle cx="57" cy="100" r="3.500" fill="#ffd23f"/>', 2)
        + D("warb2", 180, 252, 118, "0 0 134 60", '<path d="M0 23h92v15H0z" fill="#8a4a1c"/><path d="M0 31h92v7H0z" fill="#6e3813"/><circle cx="104" cy="30" r="28" fill="#2f8f4e"/><circle cx="112" cy="22" r="10" fill="#4fb870"/>', 4)
        + D("wfle", 92, 240, 28, "0 0 60 90", '<path d="M30 40v50" stroke="#2f8f4e" stroke-width="8" stroke-linecap="round"/><path d="M30 76q-22 2-26-16 22-2 26 16z" fill="#3fa35a"/><g fill="#ff5f8f"><circle cx="30" cy="10" r="11"/><circle cx="47" cy="22" r="11"/><circle cx="41" cy="42" r="11"/><circle cx="19" cy="42" r="11"/><circle cx="13" cy="22" r="11"/></g><circle cx="30" cy="28" r="10" fill="#ffd23f"/>', 5)
        + D("wmou2", 44, 238, 64, "0 0 100 92", MOUTON, 5) + POPV(318, 226, 66, "veut", 7) + BULLE(62, 132, '<path d="M26 38v20h32V38z" fill="#d9b98a"/><path d="M20 41l22-21 22 21z" fill="#e8453c"/><rect x="37" y="44" width="10" height="14" rx="3" fill="#8a4a1c"/>') },
  ];
  /* du plus simple au plus tordu */
  const ORDRE = ["rire", "coeur", "rose", "gros", "envers", "voir", "chaises", "pot", "nuit", "cheveux", "tour", "points", "poire", "cercle", "double", "tomber", "conscience", "peur", "mesures", "cheval", "wdodo", "wpoire", "wtoit"];
  S.sort((a, b) => ORDRE.indexOf(a.id) - ORDRE.indexOf(b.id));
  const nu = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  S.forEach(s => {
    if (s.muet) { s.mots = []; s.dit = s.nom; return; }
    s.mots = s.rep.split(" ").map(m => m === "-" ? { t: "-", q: "tiret" } : { t: m.replace(/[*~?]/, ""), q: /\*$/.test(m) ? "trouve" : /~$/.test(m) ? "donne" : /\?$/.test(m) ? "apres" : "indice" });
    s.dit = s.mots.map(m => m.t).join(" ").replace(/ - /g, "-").replace(/’ /g, "’").replace(/POIDS DEUX/, "POIDS, DEUX");
  });

  /* les objets de la scène, à leur place de départ (décalage en unités de dessin) */
  const place = (e, x, y, k, a) => {
    if (k != null || a != null) { const ciseaux = e.matches(".cis"); if (!ciseaux && e.matches(".de,.mo")) e.style.transformOrigin = "0 0"; /* le centre reste en place */ if (k != null) { e.style.scale = k; e.ec = ciseaux ? (k - 1) * 50 : 0; } if (a != null) e.style.rotate = a + "deg"; }
    const c = e.ec ? ` + ${e.ec}%` : ""; e.style.translate = `calc(var(--u)*${x}${c}) calc(var(--u)*${y}${c})`; e.dec = [x, y];
  };
  const pieces = (el, s) => Object.values(RE[s.id].obj).flatMap(d => [...el.querySelectorAll(d.s)].map(e => [e, d]));
  function depart(el, s) { pieces(el, s).forEach(([e, d]) => { if (d.o) place(e, ...d.o); }); }
  /* le bon geste réveille la scène : chaque objet rejoint sa vraie place */
  function eveille(el, s) {
    const st = el.querySelector(".st"); el.className = "rb-monde s-" + s.id + " eveil"; el.style.removeProperty("--bal"); delete st.dataset.calme; if (LABO.api.reduit && st.repose) st.repose();
    pieces(el, s).forEach(([e]) => { e.classList.remove("tenu", "mv", "fait", "ouv"); ["translate", "scale", "rotate", "transform-origin", "--r", "--rot"].forEach(p => e.style.removeProperty(p)); }); el.querySelectorAll(".q").forEach(q => { q.style.translate = ""; }); setTimeout(() => el.classList.remove("eveil"), 700);
  }

  /* pose une scène dans un élément ; fige = image arrêtée pour l'album */
  function pose(el, s, fige, deco, calme) {
    const html = fige || deco ? s.h().replace(/<button /g, "<span ").replace(/<\/button>/g, "</span>").replace(/ data-m="([^"]*)" aria-label="[^"]*"/g, ' data-mot="$1"') : s.h();
    el.className = "rb-monde s-" + s.id + (fige ? " fige" : "") + (calme ? " calme" : ""); el.style.setProperty("--a", s.a); el.style.setProperty("--b", s.b); el.style.setProperty("--g", s.g);
    el.innerHTML = `<div class="fdx"><i class="ray"></i><i class="tache t1"></i><i class="tache t2"></i>${s.sol ? `<i class="solx" ${s.sol !== 1 ? `style="background:${s.sol}"` : ""}></i>` : ""}${s.f || ""}</div><div class="cadre"><div class="st"><div class="acte">${html}</div></div></div>`;
    const st = el.querySelector(".st"); if (calme) { st.dataset.calme = 1; depart(el, s); } const cadre = el.querySelector(".cadre"); let u = 1;
    const mesure = () => { u = Math.max(.1, Math.min(cadre.clientWidth, cadre.clientHeight, 620) / 360); st.style.setProperty("--u", u + "px"); };
    el.mesure = mesure; mesure(); const ro = new ResizeObserver(() => { mesure(); if (s.v && fige) s.v(st, () => u, true); }); ro.observe(cadre);
    const stop = s.v ? s.v(st, () => u, fige || LABO.api.reduit) : null;
    return () => { ro.disconnect(); if (stop) stop(); };
  }

  /* la fin : la scène se pousse, les mots trouvés entrent, toute l'expression se lit */
  function finir(el, s, fige) {
    el.classList.add("gagne"); el.querySelectorAll(".wpop").forEach(p => { p.classList.remove("veut"); p.classList.add(s.id === "wdodo" ? "dort" : "joie"); }); const st = el.querySelector(".st"), acte = el.querySelector(".acte"), u = n => `calc(var(--u)*${n})`; const net = h => fige ? h.replace(/<button /g, "<span ").replace(/<\/button>/g, "</span>") : h;
    if (s.acte) { acte.style.translate = `${u(s.acte[0])} ${u(s.acte[1])}`; acte.style.scale = s.acte[2]; }
    Object.entries(s.dep || {}).forEach(([m, [x, y]]) => el.querySelectorAll(`.mo[data-m="${m}"],.mo[data-mot="${m}"]`).forEach(e => { e.style.translate = `${u(x)} ${u(y)}`; }));
    if (s.ronde) { const l = [...st.querySelectorAll(".orb")]; l.forEach((e, i) => { e.dataset.rang = i; }); const o = l[1]; const c = o.style.getPropertyValue("--c"), b = o.style.getPropertyValue("--o"), t = parseFloat(o.style.fontSize.match(/\*\s*([\d.]+)/)[1]); s.ronde.forEach(([m, d]) => { acte.insertAdjacentHTML("beforeend", net([...m].map(x => T(x, 180, 180, t, "#fff3df", b, { k: "orb neuf", m })).join(""))); [...st.querySelectorAll(".orb")].slice(-m.length).forEach((e, i) => { e.dataset.rang = d + i; }); }); st.dataset.fin = 1; if (st.repose) st.repose(); }
    const d = document.createElement("div"); d.className = "suite"; d.innerHTML = net((s.fin || []).map(([m, x, y, t]) => T(m, x, y, t, s.fc[0], s.fc[1], { k: "neuf" + (m === "ENVERS" ? " renverse" : ""), z: 7 })).join("")); [...d.children].forEach((e, i) => e.style.setProperty("--i", i)); st.appendChild(d);
  }

  /* ---- l'indice mélangé : deux lettres échangent leur place toutes les 3 secondes ---- */
  const PAUSE = 3000;
  function melange(el, mot, hasard = Math.random) {
    const mo = [...el.querySelectorAll(".mo")].filter(e => (e.dataset.m || e.dataset.mot) === mot); if (!mo.length) return null;
    /* une « copie » = une suite de cases qui écrit le mot (certains mots sont dessinés deux fois) */
    const copies = mo[0].classList.contains("orb") ? [mo.map(e => e.querySelector("b"))] : mo.flatMap(e => e.classList.contains("cas") ? [...e.querySelectorAll(".h1,.h2")].map(h => [...h.querySelectorAll("b")]) : [[...e.querySelectorAll("b")]]);
    const bon = copies[0].map(b => b.textContent), rang = bon.map((_, i) => i); let l = [...rang], pris = new Set(), trouve = false; /* l[place] = numéro de la lettre */
    const lu = a => a.map(i => bon[i]).join(""), mot0 = bon.join("");
    const ecrit = (nouv, de, vite) => copies.forEach(c => {
      const c0 = b => { const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.height]; }; const avant = vite ? null : c.map(c0);
      c.forEach((b, i) => { b.textContent = bon[nouv[i]]; }); if (!avant || !c[0].animate) return; const sens = c[0].closest(".s-envers:not(.gagne):not(.calme)") ? -1 : 1;
      c.forEach((b, i) => { const v = avant[de[i]], a = c0(b), dx = (v[0] - a[0]) * sens, dy = (v[1] - a[1]) * sens; if (Math.abs(dx) + Math.abs(dy) < 1) return; const saut = de[i] === i ? 0 : (de[i] < i ? -1 : 1) * a[2] * .62; b.animate([{ translate: `${dx}px ${dy}px` }, { translate: `${dx / 2}px ${dy / 2 + saut}px` }, { translate: "0px 0px" }], { duration: 560, easing: "cubic-bezier(.45,0,.3,1)" }); });
    });
    const marque = () => copies.forEach(c => c.forEach((b, i) => b.classList.toggle("mis", pris.has(l[i]))));
    let g = 0; do { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(hasard() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } } while (lu(l) === mot0 && ++g < 60); ecrit(l, null, true);
    const vite = LABO.api.reduit;
    const echange = () => {
      if (trouve || document.hidden || !copies[0][0].offsetParent) return; const libres = rang.filter(i => !pris.has(l[i])), P = [];
      libres.forEach((i, a) => libres.slice(a + 1).forEach(j => { if (bon[l[i]] === bon[l[j]]) return; const t = [...l]; [t[i], t[j]] = [t[j], t[i]]; if (lu(t) !== mot0) P.push([i, j, t]); })); if (!P.length) return;
      const [i, j, t] = P[Math.floor(Math.random() * P.length)], d = [...rang]; d[i] = j; d[j] = i; l = t; ecrit(l, d, vite); marque();
    };
    const h = setInterval(echange, PAUSE);
    return { lettres: bon, ordre: () => lu(l), echange, prend(n) { pris = new Set(n); marque(); }, stop: () => clearInterval(h), ou: n => copies[0][l.indexOf(n)],
      /* la lettre libre la plus proche du doigt : pas besoin de viser juste */
      proche(x, y) { let m = null, dm = 1e9; copies.forEach(c => getComputedStyle(c[0]).visibility !== "hidden" && c.forEach((b, i) => { if (pris.has(l[i])) return; const r = b.getBoundingClientRect(), dx = Math.max(0, r.left - x, x - r.right), dy = Math.max(0, r.top - y, y - r.bottom), d = Math.hypot(dx, dy) + Math.hypot(r.left + r.width / 2 - x, r.top + r.height / 2 - y) * .2; if (Math.hypot(dx, dy) < 30 && d < dm) { dm = d; m = [l[i], b]; } })); return m; },
      /* le mot est trouvé : chaque lettre saute à sa place */
      range() { trouve = true; clearInterval(h); pris = new Set(); const d = rang.map(k => l.indexOf(k)), deja = lu(l) === mot0; l = [...rang]; if (!deja) ecrit(l, d, vite); marque(); } };
  }
  window.RB = { S, nu, pose, melange, finir, eveille, place };
}

/* Rébus Pop : l'indice bouge et ses lettres sont mélangées ; on le remet dans l'ordre, on joue avec les objets de la scène pour la réveiller, puis on trouve le mot caché */
{
  const { S, nu, pose, melange, finir, eveille, place } = RB; const A = () => LABO.api; const $ = (s, e) => (e || document).querySelector(s);
  const HTML = `<div class="rb-album" hidden></div><div class="rb-jeu" hidden><div class="rb-vue"><div class="rb-fonds"></div><div class="rb-haut"></div><div class="rb-pop">${POPV(180, 180, 1, "joie")}</div></div><div class="rb-dock"></div></div>`;
  const IC = { ret: '<path d="M15 5l-7 7 7 7"/>', amp: '<path d="M9 17h6M10 21h4M12 3a6 6 0 00-3.500 10.900V15h7v-1.100A6 6 0 0012 3z"/>', son: '<path d="M4 10v4h4l5 4V6L8 10z"/><path d="M16.500 9a4 4 0 010 6M19 6.500a8 8 0 010 11"/>', mu: '<path d="M4 10v4h4l5 4V6L8 10z"/><path d="M17 9.500l5 5M22 9.500l-5 5"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>' };
  const NB = S.filter(s => !s.muet).length; /* les expressions ; ensuite viennent les niveaux sans un mot */
  const bt = (k, i, l) => `<button class="ib" data-b="${k}" aria-label="${l}"><svg viewBox="0 0 24 24">${IC[i]}</svg></button>`;
  const bson = () => bt("son", LABO.muet() ? "mu" : "son", LABO.muet() ? "Remettre le son" : "Couper le son");
  let C = null, main = null; /* énigme en cours, objet tenu */
  let R = null, P = null, stops = [], horloges = [], duel = null;
  const mem = () => LABO.mem.rb = LABO.mem.rb || { f: {}, suite: 0 };
  const plus = (f, ms) => { const t = setTimeout(f, ms); horloges.push(t); return t; };
  const vide = () => { horloges.forEach(clearTimeout); horloges = []; stops.forEach(f => f()); stops = []; P = null; C = null; main = null; };
  const vibre = n => { try { navigator.vibrate && navigator.vibrate(n); } catch (e) {} };
  const base = () => { if (!R) { R = document.createElement("section"); R.id = "rb"; R.innerHTML = HTML; document.body.appendChild(R); R.addEventListener("click", clic); $(".rb-vue", R).addEventListener("pointerdown", toucheScene); addEventListener("pointermove", bougeObjet); addEventListener("pointerup", lacheObjet); addEventListener("pointercancel", lacheObjet); addEventListener("pointermove", regarde, { passive: true }); addEventListener("pointerdown", regarde, { passive: true }); } R.hidden = false; };

  /* ---- les yeux suivent le doigt ---- */
  let dernier = 0;
  function regarde(e) { if (!R || R.hidden) return; const t = performance.now(); if (e.type === "pointermove" && t - dernier < 40) return; dernier = t; R.querySelectorAll(".rb-jeu:not([hidden]) .yx,.rb-une .yx").forEach(y => { const b = y.getBoundingClientRect(), dx = e.clientX - b.left - b.width / 2, dy = e.clientY - b.top - b.height / 2, d = Math.max(1, Math.hypot(dx, dy)), m = R.querySelector(".s-envers:not(.gagne):not(.calme)") ? -1 : 1; if (C && C.v.regard && y.closest(".rb-jeu")) return; /* cette énigme choisit où ils regardent */ y.style.setProperty("--px", (m * dx / d).toFixed(2)); y.style.setProperty("--py", (m * dy / d).toFixed(2)); }); }

  /* ---- album ---- */
  const prochain = () => { const f = mem().f; const i = S.findIndex(s => !s.muet && !f[s.id]); return i < 0 ? 0 : i; };
  const etoiles = n => `<div class="et" aria-label="${n} étoiles sur 3">${[0, 1, 2].map(i => `<svg style="--i:${i}" class="${i < n ? "on" : ""}" viewBox="0 0 24 24"><path d="M12 2.600l2.900 6 6.500.9-4.700 4.600 1.100 6.500L12 17.500l-5.800 3.100 1.100-6.500L2.600 9.500l6.500-.9z"/></svg>`).join("")}</div>`;
  function album() {
    vide(); duel = null; base(); LABO.note("rebus", null, false); $(".rb-jeu", R).hidden = true; const el = $(".rb-album", R); el.hidden = false; el.scrollTop = 0; const f = mem().f, nb = S.filter(s => !s.muet && f[s.id]).length, p = prochain(), or = mem().or || {}, nor = Object.keys(or).length;
    const carte = (s, i) => `<button class="rb-ca ${or[s.id] ? "enor" : ""}" data-n="${i}" style="--a:${s.a};--g:${s.g}" aria-label="${f[s.id] ? s.dit : s.muet ? "Niveau sans un mot " + (i - NB + 1) : "Rébus " + (i + 1)}">${f[s.id] ? `<div class="vig"></div>${etoiles(f[s.id])}` : s.muet ? '<div class="vig muette"></div>' : `<em>${i + 1}</em>`}</button>`;
    el.innerHTML = `<div><div class="rb-tete">${bt("sortir", "ret", "Retour aux jeux")}<h2>Rébus Pop</h2>${bson()}</div><div class="rb-une" data-b="jouer"><div class="une"></div><div class="rb-bt"><button class="gros" data-b="jouer">${nb && nb < NB ? "Continuer" : "Jouer"}</button><button class="gros b" data-b="duel">Duel</button></div></div><div class="rb-som"><span>Sans un mot</span><small>Nouveau</small></div><div class="rb-gr trois">${S.map((s, i) => s.muet ? carte(s, i) : "").join("")}</div><div class="rb-som"><span>Mon album : ${nb} sur ${NB}${nor ? `, ${nor} en or` : ""}</span><div class="jauge"><i style="width:${nb / NB * 100}%"></i></div></div><div class="rb-gr">${S.map((s, i) => s.muet ? "" : carte(s, i)).join("")}</div></div>`;
    const une = $(".une", el); stops.push(pose(une, S[p], false, true, !f[S[p].id])); if (!f[S[p].id]) S[p].mots.filter(m => m.q === "indice").forEach(m => { const x = melange(une, m.t); if (x) stops.push(x.stop); }); el.querySelectorAll(".rb-ca").forEach(c => { const i = +c.dataset.n, v = $(".vig", c); if (!v) return; if (v.matches(".muette")) return stops.push(pose(v, S[i], true, false, true)); /* pas encore résolu : la scène en miniature */ stops.push(pose(v, S[i], true)); finir(v, S[i], true); });
  }

  /* ---- une partie ---- */
  const REM = "ETASINRULOMDPCGBVHF";
  const hasard = g => { let x = [...g].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7); return () => (x = (x * 1664525 + 1013904223) >>> 0) / 4294967296; };
  function tuilesDe(mot, graine) { const r = hasard(graine), l = [...mot], n = l.length < 5 ? 8 : 10; const dispo = [...REM].filter(c => !nu(mot).includes(c)); while (l.length < n) l.push(dispo.splice(Math.floor(r() * Math.min(9, dispo.length)), 1)[0]); for (let k = 0; k < 9; k++) { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } if (!l.join("").includes(mot.slice(0, 2))) break; } return l; }

  function jouer(n, depuis) {
    const s = S[n], ancien = $(".rb-jeu", R); vide(); $(".rb-album", R).hidden = true; $(".rb-album", R).innerHTML = ""; ancien.hidden = false; ancien.classList.remove("gagnee", "aux"); LABO.note("rebus", n, !!duel);
    P = { s, n, fautes: 0, aides: 0, fini: false, trouve: new Set(), melanges: {}, saisie: [], fixe: [], cible: null, tuiles: [], enigme: { fait: false, cle: "" }, essais: s.muet ? 0 : 2, perdu: 0, txt: "" };
    /* nouveau monde : il s'ouvre en rond depuis le bouton touché */
    const F = $(".rb-fonds", R), avant = [...F.children], m = document.createElement("div"); F.appendChild(m); stops.push(pose(m, s, false, false, true)); s.mots.filter(x => x.q === "indice").forEach(x => { const g = melange(m, x.t); if (g) { P.melanges[x.t] = g; stops.push(g.stop); } });
    const b = F.getBoundingClientRect(), x = depuis ? depuis[0] - b.left : b.width / 2, y = depuis ? depuis[1] - b.top : b.height;
    if (!A().reduit && m.animate) { const an = m.animate([{ clipPath: `circle(0px at ${x}px ${y}px)` }, { clipPath: `circle(${Math.hypot(b.width, b.height) + 60}px at ${x}px ${y}px)` }], { duration: 560, easing: "cubic-bezier(.5,0,.3,1)" }); an.onfinish = () => avant.forEach(e => e.remove()); setTimeout(() => avant.forEach(e => e.remove()), 800); } else avant.forEach(e => e.remove());
    entete(); dock(true);
    if (!duel && LABO.debut) LABO.debut(s.id); /* sur le site : la partie est ouverte côté serveur */
    if (duel) robot(); else if (n === 0 && !mem().f[s.id]) $(".mo", m).classList.add("guide");
  }
  function entete() { $(".rb-haut", R).innerHTML = bt("album", "ret", "Retour à l’album") + (duel ? `<div class="rb-duel"><div><b>Toi</b><div class="jauge"><i class="jm"></i></div></div><strong>${duel.moi} à ${duel.lui}</strong><div class="lui"><b>Robot</b><div class="jauge"><i class="jl"></i></div></div></div>` : `<div class="rb-rang"><span>${P.s.muet ? "" : `${P.n + 1}<em>&nbsp;sur ${NB}</em>`}<i class="rb-ets" aria-label="Étoiles restantes">${[0, 1, 2].map(() => '<svg viewBox="0 0 24 24"><path d="M12 2.600l2.900 6 6.500.9-4.700 4.600 1.100 6.500L12 17.500l-5.800 3.100 1.100-6.500L2.600 9.500l6.500-.9z"/></svg>').join("")}</i></span></div>`) + (duel ? "" : bt("aide", "amp", "Indice")) + bson(); }

  /* une erreur est permise ; ensuite les étoiles s'éteignent */
  const note = () => { const e = P.fautes + P.aides; return Math.max(1, (e < 2 ? 3 : e < 5 ? 2 : 1) - P.perdu); };
  const majEt = () => { const n = note(); R.querySelectorAll(".rb-ets svg").forEach((e, i) => e.classList.toggle("off", i >= n)); };
  const aTrouver = m => m.q === "trouve" || m.q === "indice";
  /* trois temps : l'indice, l'énigme des objets, le mot caché */
  const auxObjets = () => P && !P.fini && !P.enigme.fait && P.s.mots.every((m, i) => m.q !== "indice" || P.trouve.has(i));
  const manquants = () => ["indice", "trouve"].flatMap(q => P.s.mots.map((m, i) => i).filter(i => P.s.mots[i].q === q && !P.trouve.has(i)));
  function phrase() {
    if (P.s.muet) return "";
    if (!P.enigme.fait) { const M = P.s.mots, k = M.findIndex(m => m.q === "indice"), l = M.map((m, i) => i).filter(i => M[i].q === "indice"); const mot = i => P.trouve.has(i) ? `<span class="mq fini">${M[i].t}</span>` : `<span class="mq ici" data-t="${i}">${[...M[i].t].map((x, k) => { const c = P.cible !== i ? "" : P.fixe[k] ? x : P.saisie[k] != null ? P.tuiles[P.saisie[k]] : ""; return `<i class="pu ${P.cible === i && P.fixe[k] ? "ok" : c ? "pl" : ""}" data-k="${k}">${c}</i>`; }).join("")}</span>`; const reste = n => n ? '<span class="g sus" aria-label="mots cachés">…</span>' : ""; return `<div class="rb-phr">${reste(k > 0)}${mot(l[0])}${reste(k < M.length - 1)}</div>`; }
    return `<div class="rb-phr">${P.s.mots.map((m, i) => { if (m.q === "tiret") return '<span class="g">-</span>'; if (m.q === "donne" || m.q === "apres" && P.enigme.fait) return `<span class="g ${m.q === "apres" ? "neuf" : ""}">${m.t}</span>`; if (P.trouve.has(i)) return `<span class="mq fini">${m.t}</span>`; const ici = i === P.cible; return `<span class="mq ${ici ? "ici" : ""}" ${ici ? `data-t="${i}"` : ""}>${[...m.t].map((l, k) => { const c = !ici ? "" : P.fixe[k] ? l : P.saisie[k] != null ? P.tuiles[P.saisie[k]] : ""; return `<i class="pu ${ici && P.fixe[k] ? "ok" : c ? "pl" : ""}" data-k="${k}">${c}</i>`; }).join("")}</span>`; }).join("")}</div>`;
  }
  function choisit(i) { P.cible = i; const m = P.s.mots[i].t; P.saisie = Array(m.length).fill(null); P.fixe = Array(m.length).fill(false); P.tuiles = P.melanges[m] ? P.melanges[m].lettres : tuilesDe(m, P.s.id + i); efface(); }
  /* les lettres déjà posées pâlissent dans la scène */
  const efface = () => { const c = P.cible != null && P.s.mots[P.cible].t; Object.entries(P.melanges).forEach(([t, g]) => { if (!P.s.mots.some((m, i) => m.t === t && P.trouve.has(i))) g.prend(c === t ? P.saisie.filter(v => v != null) : []); }); };
  /* quand le plan de travail change de hauteur, la scène glisse au lieu de sauter */
  function glisse(change) { const m = $(".rb-fonds", R).lastElementChild, st = m && $(".st", m); if (!st || A().reduit || !st.animate) { change(); if (m && m.mesure) m.mesure(); return; } const c = () => { const b = st.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2, st.offsetWidth]; }, a = c(); change(); m.mesure(); const b = c(); if (Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 2) return; st.animate([{ translate: `${a[0] - b[0]}px ${a[1] - b[1]}px`, scale: a[2] / b[2] }, { translate: "0px 0px", scale: 1 }], { duration: 420, easing: "cubic-bezier(.3,1.2,.5,1)" }); }
  /* « Je sais ! » : tenter toute l'expression avant d'avoir résolu l'énigme */
  const sais = () => P.essais > 0 && !P.enigme.fait && (duel || Object.keys(mem().f).length > 0) ? '<button class="rb-sais" data-b="sais">Je sais !</button>' : "";
  const ligne = t => { const b = sais(); return t || b ? `<div class="rb-lig">${t}${b}</div>` : ""; };
  function dock(neuf) {
    if (auxObjets()) return dockObjets();
    if (P.cible == null || P.trouve.has(P.cible)) { const m = manquants(); if (m.length) choisit(m[0]); }
    const D = $(".rb-dock", R), nb = P.tuiles.length, col = Math.ceil(nb / 2), ind = P.s.mots[P.cible].q === "indice", debut = !duel && Object.keys(mem().f).length < 3 && !mem().f[P.s.id];
    const dit = !debut ? "" : ind ? "Touche les lettres dans le bon ordre." : "";
    const change = () => { D.style.removeProperty("--h"); D.classList.toggle("bas", ind); D.classList.remove("rien"); D.innerHTML = ligne(dit ? `<p class="rb-dit">${dit}</p>` : "") + phrase() + (ind ? "" : `<div class="rb-tuiles" style="--n:${col}">${P.tuiles.map((l, i) => `<button class="tl ${P.saisie.includes(i) ? "vide" : ""}" data-i="${i}" style="--i:${i}">${l}</button>`).join("")}</div>`); largeur(); };
    if (neuf) { change(); $(".rb-fonds", R).lastElementChild.mesure(); } else glisse(change);
  }
  /* ---- l'énigme : on bouge ou on touche les objets déjà dans la scène (voir rebus-enigmes.js) ---- */
  const F = () => $(".rb-fonds", R).lastElementChild;
  function dockObjets() {
    P.cible = null; P.tuiles = []; P.saisie = []; P.fixe = []; const D = $(".rb-dock", R), debut = Object.keys(mem().f).length < 2 && !mem().f[P.s.id];
    glisse(() => { D.style.removeProperty("--h"); D.classList.add("bas"); D.classList.toggle("rien", !!P.s.muet); D.innerHTML = P.s.muet ? "" : ligne(`<p class="rb-q">${debut ? "Joue avec les objets de l’image." : "Que faire ?"}</p>`) + phrase(); });
    if (C) return; /* on revient du clavier : l'énigme continue */
    C = contexte(); let k = 0; Object.values(C.o).forEach(o => { if (!o.fixe) o.els.forEach(e => { e.classList.add("mv"); e.style.setProperty("--r", k); e.style.setProperty("--rot", e.style.rotate || "0deg"); }); k++; }); $(".rb-jeu", R).classList.add("aux"); if (C.E.debut) C.E.debut(C);
  }
  /* le clavier de « Je sais ! » : Valider à gauche, Effacer à droite */
  const ouvreSais = msg => { P.ouvre = true; P.txt = ""; glisse(() => { const D = $(".rb-dock", R), t = (l, c = "") => `<button class="kc ${c}" data-c="${l}">${l}</button>`; D.classList.add("bas"); D.innerHTML = `<div class="rb-dire"><span></span><button class="ib" data-b="ferme" aria-label="Revenir au jeu"><svg viewBox="0 0 24 24">${IC.x}</svg></button></div>${duel || mem().f[P.s.id] ? "" : '<p class="rb-mise">Juste : carte en or. Faux : − 1 étoile.</p>'}<div class="rb-clav">${["AZERTYUIOP", "QSDFGHJKLM", "WXCVBN"].map(l => `<div>${[...l].map(x => t(x)).join("")}</div>`).join("")}<div><button class="kc ok" data-c="ok">Valider</button><button class="kc esp" data-c=" " aria-label="Espace"></button><button class="kc ef" data-c="ef">Effacer</button></div></div>`; }); majDire(msg); };
  const fermeSais = () => { P.ouvre = false; dock(); };
  const majDire = msg => { const e = $(".rb-dire span", R); if (!e) return; e.innerHTML = P.txt ? "" : `<em>${msg || "Écris toute l’expression"}</em>`; if (P.txt) e.textContent = P.txt; e.style.fontSize = P.txt ? Math.max(12, Math.min(20, (e.clientWidth - 22) / (P.txt.length * .68))) + "px" : ""; e.classList.toggle("plein", !!P.txt); };
  /* les petits mots et le mot déjà visible sont facultatifs, les accents et les espaces aussi */
  const lettres = t => nu(t.toUpperCase()).replace(/Œ/g, "OE").replace(/[^A-Z]/g, "");
  const juste = t => new RegExp("^" + P.s.mots.filter(m => m.q !== "tiret").map(m => { const l = lettres(m.t); return m.q === "indice" || /^(L|LE|LA|LES|UN|UNE|DU|EN|A|I|SUR)$/.test(l) ? `(?:${l})?` : l; }).join("") + "$").test(lettres(t));
  function frappe(k) {
    if (k === "ok") return valide(); if (k === "ef") P.txt = P.txt.slice(0, -1); else if (k === " ") { if (P.txt && !P.txt.endsWith(" ")) P.txt += " "; } else if (P.txt.length < 34) P.txt += k; else return; A().son.touche(k === "ef" ? 0 : 3); vibre(4); majDire();
  }
  function valide() {
    if (!lettres(P.txt)) return; if (juste(P.txt)) return devine(); P.essais--; P.perdu++; majEt(); A().son.non(); vibre([10, 40, 10]); A().secoue($(".rb-dire", R)); P.txt = ""; const id = P;
    if (P.essais) return majDire("Non. Encore un essai."); majDire("Non. Résous l’énigme !"); plus(() => { if (P === id && P.ouvre && !P.fini) fermeSais(); }, 1100);
  }
  /* trouvé avant l'énigme : la scène se réveille d'un coup, la carte est en or */
  function devine() {
    P.ouvre = false; P.or = !duel && !mem().f[P.s.id]; P.s.mots.forEach((m, i) => { if (aTrouver(m)) P.trouve.add(i); }); Object.values(P.melanges).forEach(g => g.range()); C = null; main = null; P.enigme.fait = true; P.cible = null; $(".rb-jeu", R).classList.remove("aux"); eveille(F(), P.s); A().son.mot(); vibre([14, 40, 20]); if (duel) avance();
    glisse(() => { const D = $(".rb-dock", R); D.classList.remove("bas"); D.innerHTML = phrase(); }); fin(1000);
  }
  addEventListener("keydown", e => { if (P && P.ouvre && !P.fini && e.key === " ") { e.preventDefault(); frappe(" "); } });

  /* ce qu'une énigme peut faire */
  function contexte() {
    const f = F(), st = $(".st", f), id = P, E = RE[P.s.id], c = { f, st, E, v: {}, o: {} }, u = () => st.offsetWidth / 360, vif = () => P === id && !P.fini && !P.enigme.fait;
    Object.entries(E.obj).forEach(([k, d]) => { const els = [...f.querySelectorAll(d.s)], s = els[0].style, a = d.a || [parseFloat(s.left) * 3.6, parseFloat(s.top) * 3.6], o = d.o || [0, 0]; c.o[k] = { k, els, a, tap: d.tap, axe: d.axe, fixe: !!d.fixe, p: [a[0] + o[0], a[1] + o[1]], b: [a[0] + o[0], a[1] + o[1], o[2], o[3]] }; });
    c.versU = (x, y) => { const r = st.getBoundingClientRect(); return [(x - r.left) / u(), (y - r.top) / u()]; };
    c.centre = s => { const b = (typeof s === "string" ? $(s, f) : s).getBoundingClientRect(); return c.versU(b.left + b.width / 2, b.top + b.height / 2); };
    c.bord = e => { const b = e.getBoundingClientRect(); return [c.versU(b.left, 0)[0], c.versU(b.right, 0)[0]]; };
    c.xy = k => c.o[k].p; const ar = v => +v.toFixed(1);
    c.met = (k, x, y, s, a) => { const o = c.o[k]; o.p = [x, y]; o.els.forEach(e => place(e, ar(x - o.a[0]), ar(y - o.a[1]), s, a)); if (a != null) o.els.forEach(e => e.style.setProperty("--rot", a + "deg")); };
    c.base = (k, x, y, s, a) => { const b = c.o[k].b; c.o[k].b = [x, y, s == null ? b[2] : s, a == null ? b[3] : a]; c.met(k, x, y, s, a); };
    c.retour = k => c.met(k, ...c.o[k].b);
    c.cache = k => { c.o[k].fait = true; c.o[k].els.forEach(e => e.classList.add("fait")); }; c.montre = k => { c.o[k].fait = false; c.o[k].els.forEach(e => e.classList.remove("fait")); }; c.fixe = k => { c.o[k].fixe = true; c.o[k].els.forEach(e => e.classList.remove("mv")); };
    c.cl = (n, v = true) => { f.classList.toggle(n, !!v); if (typeof v === "number") c.apres(v, () => f.classList.remove(n)); };
    c.apres = (ms, g) => plus(() => { if (vif()) g(); }, ms); c.toutes = (ms, g) => { const h = setInterval(() => { if (!vif()) return clearInterval(h); if (!document.hidden) g(); }, ms); stops.push(() => clearInterval(h)); };
    c.son = n => A().son.touche(n); c.bien = n => { A().son.touche(4 + n * 2); vibre(12); };
    c.tremble = k => { const e = c.o[k].els[0]; if (e.animate && !A().reduit) { const a = parseFloat(e.style.rotate) || 0; e.animate([0, -7, 6, -3, 0].map(d => ({ rotate: a + d + "deg" })), { duration: 240 }); } };
    c.non = k => { P.fautes++; majEt(); A().son.non(); vibre([10, 40, 10]); if (st.animate && !A().reduit) st.animate([0, -11, 10, -7, 5, 0].map(d => ({ translate: d + "px 0px" })), { duration: 360 }); if (k) c.apres(170, () => c.retour(k)); };
    /* une erreur qui s'explique : l'objet passe par ces points sous nos yeux, puis revient */
    c.rate = (k, pts, ms) => { P.fautes++; majEt(); A().son.non(); vibre([10, 40, 10]); c.occupe = true; f.classList.add("rate"); f.style.setProperty("--ms", ms + "ms"); if (A().reduit) pts = pts.slice(-1); pts.forEach((p, i) => i ? c.apres(i * ms, () => c.met(k, ...p)) : c.met(k, ...p)); c.apres(pts.length * ms + 90, () => { f.classList.remove("rate"); const b = c.o[k].b; c.met(k, b[0], b[1], b[2] == null ? 1 : b[2], b[3] || 0); c.occupe = false; }); };
    c.regard = (x, y) => { c.v.regard = true; f.querySelectorAll(".yx").forEach(e => { const [a, b] = c.centre(e), d = Math.hypot(x - a, y - b) || 1; e.style.setProperty("--px", (1.35 * (x - a) / d).toFixed(2)); e.style.setProperty("--py", (1.35 * (y - b) / d).toFixed(2)); }); };
    c.melange = l => l.map(v => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(v => v[1]);
    c.fin = k => { if (vif()) bonGeste(k); };
    return c;
  }
  /* l'objet le plus proche du doigt */
  function vise(e) {
    if (C.occupe) return null;
    const [x, y] = C.versU(e.clientX, e.clientY); if (C.E.vise) { const k = C.E.vise(C, x, y); if (k !== undefined) return k; }
    let m = null, dm = 1e9; Object.values(C.o).forEach(o => { if (o.fait || o.fixe) return; o.els.forEach(el => { const b = el.getBoundingClientRect(), dx = Math.max(0, b.left - e.clientX, e.clientX - b.right), dy = Math.max(0, b.top - e.clientY, e.clientY - b.bottom), d = Math.hypot(dx, dy) + Math.hypot(b.left + b.width / 2 - e.clientX, b.top + b.height / 2 - e.clientY) * .3; if (Math.hypot(dx, dy) < 32 && d < dm) { dm = d; m = o.k; } }); }); return m;
  }
  function prend(e) {
    const k = vise(e), [x, y] = C.versU(e.clientX, e.clientY), E = C.E;
    if (!k) { if (E.libre && !C.occupe) { main = { P, libre: 1, id: e.pointerId }; E.libre(C, "debut", x, y); } return; }
    const o = C.o[k]; if (o.tap) { vibre(6); return E.touche(C, k); }
    o.els.forEach(q => q.classList.add("tenu")); if (E.prend) E.prend(C, k, x, y); const b = o.els[0].getBoundingClientRect(), petit = e.pointerType === "touch" && o.axe !== "x" && b.height < 100 && b.width < 150; main = { P, k, x, y, id: e.pointerId, p: [...o.p], haut: petit ? 52 / (C.st.offsetWidth / 360) : 0 }; A().son.touche(3); vibre(5);
  }
  function bougeObjet(e) {
    if (!main || e.pointerId !== main.id) return; if (P !== main.P || !C) { main = null; return; } const [x, y] = C.versU(e.clientX, e.clientY); if (main.libre) return C.E.libre(C, "bouge", x, y);
    const dx = x - main.x, dy = C.o[main.k].axe === "x" ? 0 : y - main.y; if (Math.hypot(dx, dy) > 6) main.bouge = true; C.met(main.k, main.p[0] + dx, main.p[1] + dy - main.haut * Math.min(1, Math.hypot(dx, dy) / 26)); /* un petit objet se tient au-dessus du doigt, pour rester visible */ if (C.E.bouge) C.E.bouge(C, main.k, ...C.xy(main.k));
  }
  function lacheObjet(e) {
    if (!main || e.pointerId !== main.id) return; const m = main; main = null; if (P !== m.P || !C || m.libre) return; const o = C.o[m.k]; o.els.forEach(q => q.classList.remove("tenu"));
    if (e.type === "pointercancel") { if (C.E.prend) return C.E.lache(C, m.k, ...o.p); return C.retour(m.k); } if (!m.bouge && !C.E.prend) { C.retour(m.k); return C.tremble(m.k); } C.E.lache(C, m.k, ...o.p);
  }
  function bonGeste(k) {
    if (P.enigme.fait) return; const id = P, f = F(), V = $(".rb-vue", R), r = V.getBoundingClientRect(), b = (k ? C.o[k].els[0] : $(".st", f)).getBoundingClientRect(); P.enigme.fait = true; C = null; main = null; $(".rb-jeu", R).classList.remove("aux"); eveille(f, P.s); A().son.mot(); vibre([14, 40, 20]); if (duel) avance();
    if (V.animate && !A().reduit) { const i = document.createElement("i"); i.className = "onde"; i.style.left = b.left + b.width / 2 - r.left + "px"; i.style.top = b.top + b.height / 2 - r.top + "px"; V.appendChild(i); i.animate([{ transform: "scale(.6)", opacity: 1 }, { transform: "scale(9)", opacity: 0 }], { duration: 620, easing: "cubic-bezier(.1,.6,.4,1)" }).onfinish = () => i.remove(); }
    /* un temps pour voir la scène vivre, puis on écrit */
    plus(() => { if (P !== id || P.fini) return; if (manquants().length) return dock(); if (!P.s.muet) glisse(() => { const D = $(".rb-dock", R); D.classList.remove("bas"); D.innerHTML = phrase(); }); fin(P.s.muet ? 300 : 650); }, A().reduit ? 150 : 1100);
  }
  /* l'ampoule montre le prochain geste ; si on appuie encore, elle le fait */
  function aideObjet() {
    if (main || C.occupe) return; const c = C, E = c.E, e = P.enigme, s = E.suite(c), cle = E.direct || s[0] === "attend" ? "x" : s[0] + s[1], encore = e.cle === cle; e.cle = encore ? "" : cle; P.aides++; majEt(); A().son.touche(6);
    if (s[0] === "tour" || cle === "x") { if (encore) return c.fin(); if (s[0] === "tour") { let n = 0; const t0 = c.v.t; const h = () => { n++; c.st.tour = t0 + Math.sin(Math.min(1, n / 60) * Math.PI) * 1.4; if (n < 60) c.apres(22, h); }; return h(); } return Object.keys(c.o).filter(k => !c.o[k].fixe).forEach(k => c.tremble(k)); }
    if (s[0] === "tape") return encore ? E.touche(c, s[1]) : [0, 280, 560].forEach(t => c.apres(t, () => c.tremble(s[1])));
    const [, k, x, y] = s, [a, b] = c.xy(k); if (!encore) { c.met(k, a + (x - a) * .6, b + (y - b) * .6); return c.apres(900, () => c.retour(k)); }
    if (E.prend) E.prend(c, k, a, b); c.met(k, x, y); if (E.bouge) E.bouge(c, k, x, y); c.apres(430, () => E.lache(c, k, x, y));
  }

  /* le mot en cours est grand, les autres sont petits : la phrase tient sur trois lignes */
  function largeur() { const ph = $(".rb-phr", R), D = $(".rb-dock", R); if (!ph || P.cible == null) return; const w = D.clientWidth - 28 - ph.querySelectorAll(".sus").length * 38, long = P.s.mots[P.cible].t.length; let t = Math.min(40, Math.floor((w - 8 - (long - 1) * 4) / long)); const max = innerHeight < 620 ? 122 : 158; ph.style.setProperty("--w", t + "px"); while (t > 25 && ph.offsetHeight > max) { t--; ph.style.setProperty("--w", t + "px"); } }
  function rafraichit() { const v = $(".rb-phr", R); if (!v) return; const w = v.style.getPropertyValue("--w"); v.outerHTML = phrase(); $(".rb-phr", R).style.setProperty("--w", w); R.querySelectorAll(".tl").forEach((e, i) => e.classList.toggle("vide", P.saisie.includes(i))); efface(); if (duel) avance(); }

  /* un élément vole d'un endroit à l'autre */
  function vole(de, vers, texte, style, fini) { if (A().reduit || !de || !vers) return fini && fini(); const a = de.getBoundingClientRect(), b = vers.getBoundingClientRect(), v = document.createElement("div"); v.className = "vol"; v.textContent = texte; v.style.cssText = `left:${b.left}px;top:${b.top}px;width:${b.width}px;height:${b.height}px;${style}`; R.appendChild(v); const dx = a.left + a.width / 2 - b.left - b.width / 2, dy = a.top + a.height / 2 - b.top - b.height / 2, k = Math.min(3.2, Math.max(1, a.height / b.height)); v.animate([{ transform: `translate(${dx}px,${dy}px) scale(${k})` }, { transform: `translate(${dx * .45}px,${dy * .45 - 34}px) scale(${1 + (k - 1) * .4})`, offset: .5 }, { transform: "none" }], { duration: 300, easing: "cubic-bezier(.4,0,.3,1)" }).onfinish = () => { v.remove(); fini && fini(); }; }

  /* on attrape les lettres de l'indice dans la scène */
  function toucheScene(e) {
    if (!P || P.fini || e.target.closest(".rb-haut")) return; if (P.ouvre) return fermeSais(); if (auxObjets()) return main || e.button || !C ? null : prend(e); const i = P.s.mots.findIndex((m, k) => m.q === "indice" && !P.trouve.has(k)), el = e.target.closest(".mo[data-m]");
    if (i < 0 || !P.melanges[P.s.mots[i].t]) { if (!el) return; el.classList.remove("pris"); void el.offsetWidth; el.classList.add("pris"); setTimeout(() => el.classList.remove("pris"), 450); return A().son.touche(2); }
    if (P.cible !== i) { choisit(i); dock(); } const v = P.melanges[P.s.mots[i].t].proche(e.clientX, e.clientY); if (v) met(v[0], v[1]);
  }
  function met(i, depuis) {
    if (P.fini || P.saisie.includes(i)) return; const k = P.saisie.findIndex((v, j) => v == null && !P.fixe[j]); if (k < 0) return; const g = P.melanges[P.s.mots[P.cible].t], tuile = depuis || (g ? g.ou(i) : $(`.tl[data-i="${i}"]`, R)), id = P; R.querySelectorAll(".guide").forEach(e => e.classList.remove("guide"));
    P.saisie[k] = i; A().son.touche(k * 2); vibre(6); rafraichit(); const c = $(`.mq.ici .pu[data-k="${k}"]`, R); if (c && tuile) { c.style.visibility = "hidden"; vole(tuile, c, P.tuiles[i], "background:#fff3df;color:#5b2a91;box-shadow:inset 0 -4px 0 #e2b97a", () => { c.style.visibility = ""; }); }
    if (P.saisie.every((v, j) => v != null || P.fixe[j])) setTimeout(() => { if (P === id) juge(); }, A().reduit ? 0 : 320);
  }
  function retire(k) { if (P.fini || P.saisie[k] == null) return; P.saisie[k] = null; A().son.touche(0); rafraichit(); }
  function juge() {
    if (P.fini || P.saisie.some((v, j) => v == null && !P.fixe[j])) return; const mot = P.s.mots[P.cible].t, bon = [...mot].map((l, k) => P.fixe[k] || P.tuiles[P.saisie[k]] === l);
    if (bon.every(Boolean)) return motTrouve();
    P.fautes++; majEt(); A().son.non(); vibre([10, 40, 10]); A().secoue($(".mq.ici", R)); const id = P; setTimeout(() => { if (P !== id) return; bon.forEach((b, k) => { if (b) P.fixe[k] = true; else P.saisie[k] = null; }); rafraichit(); }, 340);
  }
  function motTrouve() {
    const c = P.s.mots[P.cible], t = c.t; P.s.mots.forEach((m, i) => { if (m.t === t && aTrouver(m)) P.trouve.add(i); }); A().son.mot(); vibre(14);
    if (P.melanges[t]) { P.melanges[t].range(); R.querySelectorAll(`.rb-fonds>:last-child .mo[data-m="${t}"]`).forEach(e => { setTimeout(() => e.classList.add("pris"), 420); setTimeout(() => e.classList.remove("pris"), 900); }); }
    P.cible = null; if (auxObjets() || manquants().length) { dock(); if (duel) avance(); } else { rafraichit(); fin(); }
  }
  function aide() { if (P.fini) return; if (auxObjets()) return C && !P.ouvre && aideObjet(); if (P.cible == null || P.ouvre) return; P.aides++; majEt(); const mot = P.s.mots[P.cible].t; const k = [...mot].findIndex((l, j) => !P.fixe[j] && !(P.saisie[j] != null && P.tuiles[P.saisie[j]] === l)); if (k < 0) return; let i = P.tuiles.findIndex((l, j) => l === mot[k] && !P.saisie.includes(j)); if (i < 0) i = P.saisie.find(v => v != null && P.tuiles[v] === mot[k]); const a = P.saisie.indexOf(i); if (a >= 0) P.saisie[a] = null; P.saisie[k] = i; P.fixe[k] = true; A().son.touche(6); rafraichit(); const id = P; if (P.saisie.every((v, j) => v != null || P.fixe[j])) setTimeout(() => { if (P === id) juge(); }, 260); }

  function fin(attente) {
    if (P.fini || !P.enigme.fait || manquants().length) return;
    P.fini = true; const n = note(), M = mem(); plus(() => victoire(duel ? null : n), attente || 420);
    if (!duel) { M.suite = n === 3 ? (M.suite || 0) + 1 : 0; M.f[P.s.id] = Math.max(M.f[P.s.id] || 0, n); if (P.or) (M.or = M.or || {})[P.s.id] = 1; LABO.garde(); } else { duel.moi++; duel.clos = true; }
  }
  function fete() { if (A().reduit) return; const V = $(".rb-vue", R), w = V.clientWidth, h = V.clientHeight, C = ["#ffd23f", "#fff3df", "#ff6b6b", "#39d3b9", "#b98cff"]; for (let i = 0; i < 26; i++) { const c = document.createElement("i"); c.className = "cf"; c.style.cssText = `left:${w / 2}px;top:${h * .62}px;background:${C[i % 5]}`; V.appendChild(c); const a = -Math.PI / 2 + (i / 25 - .5) * 2.7, d = h * (.5 + (i * 7 % 10) / 22), x = Math.cos(a) * d * .8, y = Math.sin(a) * d; c.animate([{ transform: "scale(.4)" }, { transform: `translate(${x}px,${y}px) rotate(${i * 50}deg)`, offset: .42, easing: "ease-in" }, { transform: `translate(${x * 1.16}px,${h * .5}px) rotate(${i * 110}deg)`, opacity: .9 }], { duration: 1500 + i * 22, easing: "cubic-bezier(.1,.7,.3,1)" }).onfinish = () => c.remove(); } }
  function carteFin(titre, texte, et, bts, serie) { const D = $(".rb-dock", R); D.classList.remove("rien", "bas"); D.style.setProperty("--h", D.offsetHeight + "px"); D.innerHTML = `<div class="rb-fin" aria-live="polite">${et ? etoiles(et) : ""}<h3>${titre}</h3><p>${texte}</p><p class="rb-pts" hidden></p>${serie ? `<span class="serie">${serie}</span>` : ""}<div class="rb-bt">${bts.map(([k, t], i) => `<button class="gros${i ? " b" : ""}" data-b="${k}">${t}</button>`).join("")}</div></div>`; const g = $(".gros", D); g && g.focus({ preventScroll: true }); }
  function victoire(et) {
    const F = $(".rb-fonds", R).lastElementChild; finir(F, P.s); $(".rb-jeu", R).classList.add("gagnee"); fete(); A().son.gagne(); vibre([12, 50, 22]); const dit = P.s.dit;
    if (duel) { entete(); const g = duel.moi === 3; return carteFin(dit, (g ? "Tu gagnes le duel, " : "Manche pour toi, ") + duel.moi + " à " + duel.lui + ".", 0, g ? [["revanche", "Revanche"], ["album", "Album"]] : [["manche", "Manche suivante"]]); }
    entete(); majEt(); const s = mem().suite; carteFin(dit, P.s.sens, et, S.every(x => !!x.muet !== !!P.s.muet || mem().f[x.id]) ? [["album", "Voir l’album"]] : [["suite", "Suivant"], ["album", "Album"]], P.or ? "Carte en or" : s > 2 ? s + " fois 3 étoiles de suite" : "");
    if (LABO.fini) LABO.fini({ id: P.s.id, et, or: !!P.or }, $(".rb-pts", R));
  }

  /* ---- duel contre le robot ---- */
  function lanceDuel() { duel = { moi: 0, lui: 0, no: 0, clos: false, ordre: [...S.keys()].filter(i => !S[i].muet).map(i => [Math.random(), i]).sort((a, b) => a[0] - b[0]).map(x => x[1]) }; }
  const longueur = () => 12 + P.s.mots.filter(aTrouver).reduce((a, m) => a + m.t.length, 0); /* l'énigme compte comme douze lettres */
  const avance = () => { const j = $(".jm", R); if (j && P) { const T = longueur(), f = (P.enigme.fait ? 12 : 0) + P.s.mots.reduce((a, m, i) => a + (P.trouve.has(i) ? m.t.length : 0), 0) + (P.cible != null ? P.fixe.filter(Boolean).length : 0); j.style.width = f / T * 100 + "%"; } };
  function robot() { const T = longueur(), but = (12 + T * 1.6 + Math.random() * 10) * 1000, id = P, t0 = performance.now(); const pas = () => { if (P !== id || P.fini) return; const x = Math.min(1, (performance.now() - t0) / but), j = $(".jl", R); if (j) j.style.width = Math.floor(x * T) / T * 100 + "%"; if (x < 1) return plus(pas, 250); P.fini = true; duel.lui++; A().son.perdu(); entete(); const g = duel.lui === 3; carteFin(P.s.dit, (g ? "Le robot gagne le duel, " : "Le robot trouve en premier, ") + duel.lui + " à " + duel.moi + ".", 0, g ? [["revanche", "Revanche"], ["album", "Album"]] : [["manche", "Manche suivante"]]); }; plus(pas, 250); }

  /* ---- gestes ---- */
  function clic(e) {
    const ou = [e.clientX || innerWidth / 2, e.clientY || innerHeight], c = e.target.closest("[data-b],[data-n],[data-m],[data-i],[data-t],[data-c]"); if (!c) return; const d = c.dataset;
    if (d.n != null && c.classList.contains("rb-ca")) { duel = null; return jouer(+d.n, ou); }
    if (d.b) {
      if (d.b === "sortir") return LABO.accueil(); if (d.b === "son") { LABO.coupe(); c.outerHTML = bson(); return; }
      if (d.b === "jouer") { duel = null; return jouer(prochain(), ou); } if (d.b === "duel" || d.b === "revanche") { lanceDuel(); return jouer(duel.ordre[0], ou); }
      if (d.b === "manche") { duel.no++; duel.clos = false; return jouer(duel.ordre[duel.no % NB], ou); } if (d.b === "album") return album(); if (d.b === "sais") return P && !P.fini && P.essais > 0 && ouvreSais(); if (d.b === "ferme") return P && P.ouvre && fermeSais(); if (d.b === "aide") return P && aide();
      if (d.b === "suite") { let k = P.n; do k = (k + 1) % S.length; while ((!!S[k].muet !== !!P.s.muet || mem().f[S[k].id]) && k !== P.n); return jouer(k, ou); }
      return;
    }
    if (!P) return; if (d.c) return P.ouvre && !P.fini && P.essais > 0 && frappe(d.c); if (d.m) return; if (d.i) return met(+d.i);
    if (d.t) { const i = +d.t; if (P.fini || P.trouve.has(i)) return; if (i !== P.cible) { choisit(i); return dock(); } const pu = e.target.closest(".pu"); if (pu && !P.fixe[+pu.dataset.k]) retire(+pu.dataset.k); }
  }
  function touche(k) { if (!P) return; if (P.ouvre && !P.fini) return P.essais > 0 && frappe(k); if (P.fini) { if (k === "ok") { const g = $(".rb-dock .gros", R); g && g.click(); } return; } if (k === "ef") { const j = P.saisie.map((v, i) => v != null && !P.fixe[i] ? i : -1).filter(i => i >= 0).pop(); if (j != null) retire(j); return; } if (k.length !== 1) return; const i = P.tuiles.findIndex((l, j) => (nu(l) === k || l === "Œ" && k === "O") && !P.saisie.includes(j)); if (i >= 0) met(i); }

  LABO.jeu("rebus", {
    nom: "Rébus Pop", nb: S.length, note: 28, grand: 1, phrase: "Remets les lettres dans l’ordre, joue avec les objets, trouve l’expression.",
    vitrine: el => { const s = S.find(s => s.id === "pot"); pose(el, s, false, true); melange(el, "TOURNER"); },
    plein(n, enDuel) { base(); if (n == null) return album(); if (enDuel) { lanceDuel(); return jouer(duel.ordre[0]); } duel = null; jouer(n); },
    ferme() { vide(); duel = null; if (R) R.hidden = true; }, touche
  });
  window.LABO_REBUS = { S, NB, enAlbum: () => !!R && !R.hidden && !$(".rb-album", R).hidden, etat: () => ({ P, duel }), album, enigme: () => C };
}
