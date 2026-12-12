/* Mots mêlés dans l'appli (29/11) : glisse le doigt d'une lettre à l'autre pour entourer un mot caché (8 sens possibles).
   Seul : une grille du niveau choisi (même générateur que l'ancien site, meles_gen.js), la liste des mots reste toujours affichée.
   À plusieurs (défi) : la même grille pour tous ; le premier qui entoure un mot le prend (sa couleur), le serveur vérifie. */
(function () {
  "use strict";
  const J = (window.JEUX_APPLI = window.JEUX_APPLI || {});
  // 12/12 (modernisation) : une couleur par mot trouvé en solo ; à plusieurs, la couleur du joueur
  const COUL = ["#2ec4b6", "#ff6b6b", "#8b5cf6", "#ffa94d", "#3b9dff", "#8cc63f", "#ff7ad9", "#e8b400"];
  let C = null, P = null, G = null, sel = null, raf = 0;
  const $ = s => C.corps.querySelector(s);
  const NIVL = { facile: "facile", normal: "moyen", difficile: "difficile" };
  const garde = () => { if (!P || P.multi) return; try { C.LS.set("mp-mm-partie", JSON.stringify(P)); } catch (e) {} };
  const fin2 = w => [w.r + w.dr * (w.w.length - 1), w.c + w.dc * (w.w.length - 1)];

  function ecran() {
    C.corps.innerHTML = '<div class="mm-haut"><span id="mmInfo"></span><span id="mmTemps"></span></div><div class="mm-bas"><p class="mm-titre">Trouve les mots</p><div class="mm-mots" id="mmMots" aria-live="polite"></div></div><div class="mm-zone" id="mmZone"><div class="mm-plateau"><div class="mm-grille" id="mmGrille"></div></div></div>';
    const g = $("#mmGrille"), N = G.size;
    g.style.setProperty("--n", N);
    g.innerHTML = '<svg class="mm-traits" aria-hidden="true"><g class="pris"></g><g class="sel"></g></svg>' + G.grid.map((ligne, r) => [...ligne].map((l, c) => '<span class="mm-c" data-r="' + r + '" data-c="' + c + '">' + l + "</span>").join("")).join("");
    taille(); addEventListener("resize", taille);
    g.addEventListener("pointerdown", bas); g.addEventListener("pointermove", bouge); g.addEventListener("pointerup", haut); g.addEventListener("pointercancel", () => { sel = null; effaceSel(); });
    mots(); caps(); taille(); requestAnimationFrame(() => C && taille());   // 05/12 : la taille dépend aussi de la hauteur du panneau des mots
  }
  // 05/12 : chaque lettre est une tuile séparée des autres par un petit espace (GAP) ; la grille est centrée dans la place libre
  let GAP = 4;
  function taille() {
    const z = $("#mmZone"); if (!z) return; const n = G.size, h = $(".mm-haut"), b = $(".mm-bas");
    // hauteur restante, sans compter la grille elle-même (12/12 : les marges entre les blocs comptent, elles ont grandi)
    const cs = e => e ? getComputedStyle(e) : null, mb = cs(b), mz = cs(z);
    const libre = C.corps.clientHeight - (h ? h.offsetHeight : 0) - (b ? b.offsetHeight + parseFloat(mb.marginTop) + parseFloat(mb.marginBottom) : 0) - parseFloat(mz.paddingTop) - parseFloat(mz.paddingBottom) - 30;
    const cote = Math.min(z.clientWidth - 20, Math.max(libre, 200));
    const s = Math.max(18, Math.min(54, Math.floor((cote - 24) / (n + 0.06 * (n - 1))))); GAP = Math.max(1, Math.round(s * 0.06));
    const g = $("#mmGrille"); g.style.setProperty("--s", s + "px"); g.style.setProperty("--g", GAP + "px"); caps();
  }
  const pasG = () => ($("#mmGrille").getBoundingClientRect().width + GAP) / G.size;   // tuile + espace
  function cellule(e) {
    const g = $("#mmGrille"), r = g.getBoundingClientRect(), q = pasG();
    return [Math.max(0, Math.min(G.size - 1, Math.floor((e.clientY - r.top + GAP / 2) / q))), Math.max(0, Math.min(G.size - 1, Math.floor((e.clientX - r.left + GAP / 2) / q)))];
  }
  function bas(e) { if (!jouable()) return; e.preventDefault(); try { e.currentTarget.setPointerCapture(e.pointerId); } catch (x) {} const a = cellule(e); sel = { a, b: a }; dessineSel(); }
  function bouge(e) {
    if (!sel) return; let [r, c] = cellule(e); const dr = r - sel.a[0], dc = c - sel.a[1];
    // on accroche la direction la plus proche (horizontale, verticale ou diagonale)
    const ang = Math.atan2(dr, dc), pas = Math.round(ang / (Math.PI / 4)), dir = [[0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1]][(pas + 8) % 8];
    const L = Math.max(Math.abs(dr), Math.abs(dc)); r = sel.a[0] + dir[0] * L; c = sel.a[1] + dir[1] * L;
    while ((r < 0 || r >= G.size || c < 0 || c >= G.size) && (r !== sel.a[0] || c !== sel.a[1])) { r -= dir[0]; c -= dir[1]; }
    if (r !== sel.b[0] || c !== sel.b[1]) { sel.b = [r, c]; C.SONS.touche(); dessineSel(); }
  }
  function haut() {
    if (!sel) return; const { a, b } = sel; sel = null; effaceSel();
    if (a[0] === b[0] && a[1] === b[1]) return;
    const i = G.words.findIndex((w, k) => !pris(k) && (eq([w.r, w.c], a) && eq(fin2(w), b) || eq([w.r, w.c], b) && eq(fin2(w), a)));
    if (i < 0) { C.SONS.faux(); secoueGrille(); return; }
    if (P.multi) { PARTIE.joue(i, [a[0], a[1], b[0], b[1]]).then(r => { if (r.tard) C.bulle("Trop tard, ce mot est déjà pris" + C.N + "!"); }); trouve(i, (C.moi() || {}).name, true); return; }
    trouve(i, null, false);
  }
  const eq = (p, q) => p[0] === q[0] && p[1] === q[1];
  const pris = k => P.trouves.some(x => x.i === k);
  const jouable = () => P && !P.fini && (!P.multi || P.lance);
  function secoueGrille() { const g = $("#mmZone"); g.classList.remove("ko"); void g.offsetWidth; g.classList.add("ko"); }
  function trouve(i, qui, provisoire) {
    if (pris(i)) return; P.trouves.push({ i, g: qui, prov: provisoire }); neuf = i; C.SONS.ok(); caps();
    if (window.FX) { const w = G.words[i], gr = $("#mmGrille").getBoundingClientRect(); [[w.r, w.c], fin2(w)].forEach(([r, c]) => { const [x, y] = centre(r, c); window.FX.etoiles(gr.left + x, gr.top + y, 6, 20); }); } mots(); { const w = G.words[i]; cases([w.r, w.c], fin2(w)).forEach(([r, c]) => { const t = tuile(r, c); if (t) { t.classList.add("trouve"); setTimeout(() => t.classList.remove("trouve"), 400); } }); }
    if (!P.multi) { P.score = P.trouves.length; C.score(P.score); garde(); if (P.trouves.length === G.words.length) fin(); }
  }
  function centre(r, c) { const q = pasG(), s = q - GAP; return [c * q + s / 2, r * q + s / 2, s]; }

  const couleur = x => P.multi && x && x.g ? PARTIE.couleur(x.g) : COUL[Math.max(0, P.trouves.indexOf(x)) % COUL.length];
  // 05/12 : surlignage façon Dribbble — ce sont les tuiles qui se colorent (plus de capsule par-dessus) :
  // jaune pendant le glissé, couleur du joueur (turquoise en solo) une fois le mot trouvé
  const tuile = (r, c) => $('.mm-c[data-r="' + r + '"][data-c="' + c + '"]');
  function cases(a, b) { const dr = Math.sign(b[0] - a[0]), dc = Math.sign(b[1] - a[1]), L = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])), l = []; for (let k = 0; k <= L; k++) l.push([a[0] + dr * k, a[1] + dc * k]); return l; }
  // 12/12 : capsules arrondies dessinées sous les lettres (SVG) — une par mot trouvé, et celle qui suit le doigt
  function trait(a, b, k, cl) { const [x1, y1, s] = centre(a[0], a[1]), [x2, y2] = centre(b[0], b[1]), L = Math.hypot(x2 - x1, y2 - y1) || 1;
    return '<g class="' + (cl || "") + '" style="--k:' + k + ";--L:" + L.toFixed(1) + '"><line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke-width="' + (s * 0.86).toFixed(1) + '" class="fond"/></g>'; }
  let neuf = -1;
  function caps() {
    const g = $("#mmGrille"); if (!g || !G) return;
    const sv = g.querySelector(".mm-traits g.pris"); if (sv) sv.innerHTML = P.trouves.map(x => { const w = G.words[x.i]; return trait([w.r, w.c], fin2(w), couleur(x), x.i === neuf ? "neuf" : ""); }).join(""); neuf = -1;
    g.querySelectorAll(".mm-c.pris").forEach(t => { t.classList.remove("pris"); t.style.removeProperty("--k"); });
    P.trouves.forEach(x => { const w = G.words[x.i], k = couleur(x); cases([w.r, w.c], fin2(w)).forEach(([r, c]) => { const t = tuile(r, c); if (t) { t.classList.add("pris"); t.style.setProperty("--k", k); } }); });
  }
  function effaceSel() { const g = $("#mmGrille"); if (!g) return; g.querySelectorAll(".mm-c.sel").forEach(t => t.classList.remove("sel")); const sv = g.querySelector(".mm-traits g.sel"); if (sv) sv.innerHTML = ""; }
  function dessineSel() { effaceSel(); cases(sel.a, sel.b).forEach(([r, c]) => { const t = tuile(r, c); if (t) t.classList.add("sel"); }); const sv = $("#mmGrille .mm-traits g.sel"); if (sv) sv.innerHTML = trait(sel.a, sel.b, "#ffd23f", "doigt"); }
  function mots() {
    const tot = G.words.length, n = P.trouves.length;
    $("#mmInfo").innerHTML = "<b>" + n + "/" + tot + "</b> mots · " + C.esc(G.theme); { const h = $(".mm-haut"); if (h) h.style.setProperty("--p", tot ? n / tot : 0); }
    $("#mmMots").innerHTML = G.words.map((w, k) => { const x = P.trouves.find(y => y.i === k); return '<span class="' + (x ? "ok" : "") + (w.w.length >= 8 ? " long" : "") + '"' + (x ? ' style="--k:' + couleur(x) + '"' : "") + ">" + C.esc(w.w) + "</span>"; }).join("");
  }
  function chrono() {
    cancelAnimationFrame(raf); const tic = () => { if (!P || !C) return; if (!P.fini) { const s = P.multi ? Math.ceil(Math.max(0, (P.reste || 0) - (Date.now() - (P.resteA || Date.now()))) / 1000) : Math.floor(((P.enPause ? P.pauseA : Date.now()) - P.t0) / 1000); const e = $("#mmTemps"); if (e) e.textContent = (P.multi ? "⏳ " : "⏱ ") + Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); } raf = requestAnimationFrame(tic); }; raf = requestAnimationFrame(tic);
  }
  async function fin() {
    P.fini = true; C.LS.set("mp-mm-partie", ""); const sec = Math.round((Date.now() - P.t0) / 1000);
    let txt = "Tous les mots trouvés en " + Math.floor(sec / 60) + " min " + String(sec % 60).padStart(2, "0") + " s";
    try { if (P.gid) { const r = await C.api("act", { op: "fin", jeu: "meles", gid: P.gid, score: G.words.length + (sec < 180 ? 5 : 0) }); if (r.gain > 0) txt += "<br><b>+" + RT.nb(r.gain) + C.N + "pts</b> au classement"; else if (r.plafond) txt += "<br>Plafond du jour atteint pour ce jeu."; txt += "<br>" + RT.finMed(r); } } catch (e) {}
    setTimeout(() => C.fin({ titre: "Grille terminée" + C.N + "!", score: null, texte: txt, bon: true, niv: P.niv }), 600);
  }

  J.mm = {
    ouvre(ctx, opts) {
      C = ctx; const M = window.MELES;
      if (opts.partie) {
        P = { multi: true, trouves: [], lance: false, reste: 0 }; C.corps.innerHTML = '<p class="vide">La grille arrive…</p>';
        PARTIE.ouvre(opts.partie, { bande: ctx.bande, ou: "mm",
          demarre(v) { G = M.grille(v.pub.n, v.pub.lvl); P.lance = true; ecran(); chrono(); },
          libre(v) {
            if (!G) { G = M.grille(v.pub.n, v.pub.lvl); P.lance = true; ecran(); chrono(); }
            P.reste = v.reste || 0; P.resteA = Date.now(); const moi = (ctx.moi() || {}).name;
            const avant = new Set(P.trouves.filter(x => !x.prov).map(x => x.i));
            P.trouves = v.trouves.map(t => ({ i: t.i, g: t.g })).concat(P.trouves.filter(x => x.prov && !v.trouves.some(t => t.i === x.i) && Date.now() - (x.at || (x.at = Date.now())) < 3000));
            v.trouves.forEach(t => { if (!avant.has(t.i) && t.g !== moi) ctx.SONS.retour(); });
            caps(); mots(); ctx.score(v.joueurs.find(j => j.name === moi) ? v.joueurs.find(j => j.name === moi).pts : 0);
          },
          fin() { P.fini = true; }, accueil: () => ctx.accueil() });
        return;
      }
      let g = null; if (opts.reprendre) { try { g = JSON.parse(ctx.LS.get("mp-mm-partie") || "null"); } catch (e) {} }
      if (g && !g.fini) { P = g; P.t0 = Date.now() - (g.ecoule || 0); P.enPause = false; }   // 12/12 : une partie reprise n'est plus en pause
      else {
        const niv = opts.niv || "normal", lvl = NIVL[niv] || "moyen"; let deja = {}; try { deja = JSON.parse(ctx.LS.get("mp-mm-joues") || "{}"); } catch (e) {}
        let n = 1; for (let t = 0; t < 50; t++) { n = 1 + Math.floor(Math.random() * M.NMELES); if (!deja[lvl + n]) break; } deja[lvl + n] = 1; ctx.LS.set("mp-mm-joues", JSON.stringify(deja));
        P = { niv, lvl, n, trouves: [], score: 0, t0: Date.now(), gid: null };
        if (ctx.moi()) ctx.api("act", { op: "start", jeu: "meles", niv }).then(r => { P.gid = r.gid; garde(); }).catch(() => {});
      }
      G = M.grille(P.n, P.lvl); ctx.sous({ facile: "Facile", normal: "Normal", difficile: "Difficile" }[P.niv] || ""); ecran(); C.score(P.trouves.length); chrono(); garde();
      P.ecoule = 0; P.tick = setInterval(() => { if (P && !P.fini && !P.enPause) { P.ecoule = Date.now() - P.t0; garde(); } }, 5000);   // 12/12 : le temps de pause ne compte pas
    },
    enCours: () => !!(P && !P.fini),
    pause(on) { if (!P || P.multi) return; if (on) { if (!P.enPause) { P.pauseA = Date.now(); P.enPause = true; if (!P.fini) { P.ecoule = P.pauseA - P.t0; garde(); } } } else if (P.enPause) { P.t0 += Date.now() - P.pauseA; P.enPause = false; } },
    quitte() { cancelAnimationFrame(raf); removeEventListener("resize", taille); if (P) { clearInterval(P.tick); if (!P.multi && !P.fini) { P.ecoule = (P.enPause ? P.pauseA : Date.now()) - P.t0; garde(); } } C = null; P = null; G = null; },
  };
})();
