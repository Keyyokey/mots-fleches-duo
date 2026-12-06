/* Mots fléchés dans l'appli (29/11) : touche une case (ou une définition), la définition s'affiche en grand au-dessus du clavier,
   tape le mot puis Valider. Les lettres justes restent, les fausses s'effacent.
   Grilles 8 × 8 (Juvenal : « réduis le nombre de définitions, plus accessible à tous ») : une vingtaine de mots au lieu de 42,
   des cases plus grandes et des définitions plus lisibles.
   Seul : grilles du niveau choisi (Facile : quelques lettres offertes). Points : 1 par lettre, 3 par mot complet.
   À plusieurs (défi) : la même grille pour tous ; le premier qui valide un mot juste le prend (ses lettres apparaissent chez tout le monde).
   06/12 (Juvenal) : contre l'ordinateur, la même course sur une grille : tu valides des mots entiers, l'ordinateur en prend un de temps
   en temps (plus vite au niveau Difficile) ; ses mots s'affichent en orange. Celui qui a pris le plus de mots gagne (+10). */
(function () {
  "use strict";
  const J = (window.JEUX_APPLI = window.JEUX_APPLI || {});
  const NIVL = { facile: "facile", normal: "moyen", difficile: "difficile" };
  const LIGNES = ["AZERTYUIOP", "QSDFGHJKLM", ">WXCVBN<"];   // 05/12 (Juvenal) : Valider à gauche, Effacer à droite, sur tous les claviers
  // flèches dessinées (et non des caractères, dont le rendu change d'un téléphone à l'autre)
  const AR = {
    R: '<svg viewBox="0 0 12 12"><path d="M3 1.2 11 6 3 10.8z" fill="currentColor"/></svg>',
    D: '<svg viewBox="0 0 12 12"><path d="M1.2 3 6 11 10.8 3z" fill="currentColor"/></svg>',
    RD: '<svg viewBox="0 0 12 12"><path d="M-1 3h8v4" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><path d="M3.2 6.5 7 12l3.8-5.5z" fill="currentColor"/></svg>',
    DR: '<svg viewBox="0 0 12 12"><path d="M3 -1v8h4" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><path d="M6.5 3.2 12 7l-5.5 3.8z" fill="currentColor"/></svg>',
  };
  // un mot long peut se couper entre deux syllabes (MOU-TARDE), jamais n'importe où (même règle que les grilles du site, 25/11)
  const VOY = /[AEIOUYÀÂÄÉÈÊËÎÏÔÖÙÛÜŒÆ]/, INSEP = /^(CH|PH|TH|GN|[BCDFGKPTV][RL])$/;
  const V = x => VOY.test(x || ""), K = x => !!x && /[A-ZÇÑ]/.test(x) && !VOY.test(x), I = (x, y) => INSEP.test((x || "") + (y || ""));
  // coupure avant une syllabe qui commence par une consonne (ou CH, PH, BR, TR…) suivie d'une voyelle : MÉ-CHANT, TRAN-CHER, OBS-TA-CLE
  const syl = t => t.replace(/[A-ZÀ-ÜŒÆ]{6,}/g, w => { let o = w[0]; for (let i = 1; i < w.length; i++) { const b = w[i];
    const debut = K(b) && (V(w[i + 1]) || (I(b, w[i + 1]) && V(w[i + 2]))), avant = V(w[i - 1]) || (K(w[i - 1]) && !I(w[i - 1], b) && (V(w[i - 2]) || (K(w[i - 2]) && V(w[i - 3]))));
    o += (i >= 2 && i <= w.length - 3 && debut && avant && /[AEIOUYÀ-ÜŒÆ]/.test(w.slice(0, i)) ? "\u00AD" : "") + b; } return o; });
  J.flSyl = syl;
  let C = null, P = null, D = null, F = null, sel = null, sens = "h", pend = {}, gel = 0, RO = null;
  const $ = s => C.corps.querySelector(s), $$ = s => [...C.corps.querySelectorAll(s)];
  const garde = () => { if (!P || P.multi) return; try { C.LS.set("mp-fl-partie", JSON.stringify(P)); } catch (e) {} };
  const grillesDe = lvl => (window.__GRIDS || []).filter(g => g.lvl === lvl || (g.id && g.id[0] === { facile: "F", moyen: "M", difficile: "D" }[lvl]));

  function ecran() {
    const NC = F.NC, NR = F.NR;
    let h = '<div class="fl-zone" id="flZone"><div class="fl-grille" id="flGrille" style="--nc:' + NC + '">';
    for (let r = 0; r < NR; r++) for (let c = 0; c < NC; c++) {
      const k = r + "," + c, ch = F.case(r, c), dash = (D.dash || []).filter(([rr, cc]) => rr === r && cc === c).map(x => x[2] === "b" ? " db" : " dr").join("");
      if (ch === "#") { const cl = D.clues[k] || []; h += '<div class="fl-q n' + cl.length + '" data-k="' + k + '">' + cl.map((x, i) => '<span class="h" data-i="' + i + '">' + syl(C.esc(x[0].replace(/-\n/g, "").replace(/\n/g, " "))) + '</span><i class="ar a' + x[1] + (cl.length === 2 ? " i" + i : "") + '">' + AR[x[1]] + "</i>").join("") + "</div>"; }
      else if (ch === "@") h += '<div class="fl-pic"></div>';
      else h += '<div class="fl-c' + dash + '" data-k="' + k + '"><span class="L"></span>' + (D.nums && D.nums[k] ? '<span class="n">' + D.nums[k] + "</span>" : "") + "</div>";
    }
    h += '</div></div><div class="fl-def" id="flDef" aria-live="polite">Touche une case pour commencer</div>' + (D.myst ? '<div class="fl-myst" id="flMyst"></div>' : "") +
      '<div class="fl-clavier" id="flClavier">' + LIGNES.map(li => "<div>" + [...li].map(k => k === "<" ? '<button class="k large" type="button" data-k="Backspace" aria-label="Effacer"><svg viewBox="0 0 24 24"><path d="M9 5h11v14H9l-6-7z"/><path d="m12 9 5 6m0-6-5 6"/></svg></button>' : k === ">" ? '<button class="k large ok-k" type="button" data-k="Enter">Valider</button>' : '<button class="k" type="button" data-k="' + k + '">' + k + "</button>").join("") + "</div>").join("") + "</div>";
    C.corps.innerHTML = h;
    $$(".fl-c").forEach(e => e.onclick = () => choisit(e.dataset.k, true));
    $$(".fl-q").forEach(e => e.onclick = ev => { const hh = ev.target.closest(".h"), i = hh ? +hh.dataset.i : 0, w = F.mots.find(m => m.q === e.dataset.k && m.qi === i) || F.mots.find(m => m.q === e.dataset.k); if (w) { sens = w.sens; choisit(w.cases.find(k => !P.rempli[k]) || w.cases[0], false, w); } });
    $("#flClavier").addEventListener("click", ev => { const b = ev.target.closest("[data-k]"); if (b) touche(b.dataset.k); });
    taille(); addEventListener("resize", taille); peint();
    if (window.ResizeObserver) { RO = new ResizeObserver(() => taille()); RO.observe($("#flZone")); }   // la grille tient toujours en entier à l'écran
  }
  // une définition trop longue pour sa case : le texte rapetisse jusqu'à tenir en entier (rien de coupé)
  function ajusteTextes() { $$(".fl-q .h").forEach(h => { h.style.fontSize = ""; let f = parseFloat(getComputedStyle(h).fontSize); for (let n = 0; n < 24 && (h.scrollHeight > h.clientHeight + 1 || h.scrollWidth > h.clientWidth + 1) && f > 5; n++) { f -= 0.5; h.style.fontSize = f + "px"; } }); }
  // cases carrées, les plus grandes possible (toute la largeur, ou toute la hauteur libre si l'écran est bas)
  function taille() {
    const z = $("#flZone"); if (!z) return; const g = F.NC > 9 ? 3 : 4, cadre = 14;
    const fw = Math.floor((z.clientWidth - 12 - cadre - (F.NC - 1) * g) / F.NC), fh = Math.floor((z.clientHeight - 18 - cadre - (F.NR - 1) * g) / F.NR) || 60;
    const s = Math.max(22, Math.min(64, fw, fh)), G = $("#flGrille"); G.style.setProperty("--s", s + "px"); G.style.setProperty("--g", g + "px");
    requestAnimationFrame(ajusteTextes);
  }
  const motsDe = k => F.mots.filter(m => m.cases.includes(k));
  function motCourant() { if (!sel) return null; const ms = motsDe(sel); return ms.find(m => m.sens === sens) || ms[0] || null; }
  function choisit(k, toucheCase, force) {
    if (toucheCase && sel === k) { const o = sens === "h" ? "v" : "h"; if (motsDe(k).some(m => m.sens === o)) sens = o; }
    else if (!force && !motsDe(k).some(m => m.sens === sens)) sens = sens === "h" ? "v" : "h";
    sel = k; C.SONS.choix(); peint();
  }
  function avance(d) { const w = motCourant(); if (!w) return; let i = w.cases.indexOf(sel) + d; while (i >= 0 && i < w.cases.length && P.rempli[w.cases[i]]) i += d; if (i >= 0 && i < w.cases.length) sel = w.cases[i]; }
  function touche(k) {
    if (!jouable() || !sel) return; if (performance.now() < gel) return;
    if (k === "Enter") return valide();
    if (k === "Backspace") { if (pend[sel]) delete pend[sel]; else { const w = motCourant(); if (w) { const i = w.cases.indexOf(sel); if (i > 0) { sel = w.cases[i - 1]; delete pend[sel]; } } } C.SONS.retour(); peint(); return; }
    if (!/^[A-Z]$/.test(k)) return;
    if (P.rempli[sel]) { avance(1); if (P.rempli[sel]) return; }
    pend[sel] = k; C.SONS.touche(); const w = motCourant(); if (w) { const i = w.cases.indexOf(sel); if (i < w.cases.length - 1) sel = w.cases[i + 1]; if (P.rempli[sel]) avance(1); } peint();
  }
  const jouable = () => P && !P.fini && (!P.multi || P.lance);
  async function valide() {
    const w = motCourant(); if (!w) return;
    if (P.bot) return valideBot(w);
    if (P.multi) {
      const rep = w.cases.map(k => P.rempli[k] || pend[k] || "").join(""); if (rep.length < w.cases.length) { annonce("Complète le mot avant de valider."); return; }
      const r = await PARTIE.joue(w.id, rep);
      if (r.faux) { w.cases.forEach(k => delete pend[k]); gel = performance.now() + 1500; secoue(w); C.SONS.faux(); annonce("Raté : 1,5 s de pause"); }
      else if (r.tard) { annonce("Trop tard, ce mot est déjà pris" + C.N + "!"); w.cases.forEach(k => delete pend[k]); }
      else if (r.gagne) C.SONS.ok();
      peint(); return;
    }
    const ks = w.cases.filter(k => pend[k] && !P.rempli[k]); if (!ks.length) { annonce("Écris au moins une lettre avant de valider."); return; }
    const bons = ks.filter(k => F.juste(k, pend[k])), faux = ks.filter(k => !F.juste(k, pend[k])), avant = F.mots.filter(m => m.cases.every(k => P.rempli[k])).length;
    bons.forEach(k => { P.rempli[k] = pend[k]; P.score += 1 + (D.nums && D.nums[k] ? 2 : 0); delete pend[k]; });
    faux.forEach(k => delete pend[k]);
    const finis = F.mots.filter(m => m.cases.every(k => P.rempli[k])).length - avant; P.score += 3 * finis; C.score(P.score);
    if (faux.length) { secoue(w, faux); C.SONS.faux(); annonce((bons.length ? bons.length + " lettre" + (bons.length > 1 ? "s" : "") + " juste" + (bons.length > 1 ? "s" : "") + ", " : "") + faux.length + " fausse" + (faux.length > 1 ? "s" : "") + " : à corriger."); }
    else C.SONS.ok();
    garde(); peint();
    if (F.toutes.every(k => P.rempli[k])) fin();
  }
  // case fausse : rouge un court instant (avec une secousse), puis elle redevient vide, prête à être corrigée
  // message court dans la barre de définition (et non par-dessus la grille)
  let msgT = 0; function annonce(t, ordi) { const d = $("#flDef"); if (!d) return; clearTimeout(msgT); d.classList.add("msg"); d.classList.toggle("ordi", !!ordi); d.innerHTML = "<b>" + C.esc(t) + "</b>"; msgT = setTimeout(() => { if (C) { d.classList.remove("msg"); peint(); } }, 1800); }
  function secoue(w, ks) { (ks || w.cases).forEach(k => { const e = C.corps.querySelector('.fl-c[data-k="' + k + '"]'); if (e) { e.classList.remove("ko"); void e.offsetWidth; e.classList.add("ko"); clearTimeout(e._ko); e._ko = setTimeout(() => e.classList.remove("ko"), 900); } }); }
  // lettres justes : surlignées de la couleur du joueur qui les a trouvées (vert quand on joue seul), lettres en blanc
  const couleur = qui => P.bot ? (qui === "bot" ? "#ff8a3d" : "#2ec4b6") : P.multi && qui ? PARTIE.couleur(qui) : "#2ec4b6";
  function peint() {
    const w = motCourant(), dans = new Set(w ? w.cases : []), proprio = {};
    if ((P.multi || P.bot) && P.trouves) for (const t of P.trouves) { const m = F.mots[t.i]; if (m && t.g) m.cases.forEach(k => { if (!proprio[k]) proprio[k] = couleur(t.g); }); }
    $$(".fl-c").forEach(e => { const k = e.dataset.k, l = P.rempli[k] || pend[k] || ""; e.querySelector(".L").textContent = l;
      e.classList.toggle("ok", !!P.rempli[k]); e.classList.toggle("dans", dans.has(k)); e.classList.toggle("sel", k === sel); e.style.setProperty("--k", P.rempli[k] ? proprio[k] || couleur(null) : ""); });
    $$(".fl-q").forEach(e => { const on = !!(w && w.q === e.dataset.k); e.classList.toggle("dans", on); e.querySelectorAll(".h").forEach(h => h.classList.toggle("on", on && (+h.dataset.i === (w.qi || 0) || e.querySelectorAll(".h").length === 1))); });
    if (!$("#flDef").classList.contains("msg")) $("#flDef").innerHTML = w ? '<span class="fl-sens">' + RT.icone(w.sens === "h" ? "droite" : "bas") + "</span><b>" + C.esc(w.def) + "</b><small>" + w.cases.length + " lettres</small>" : "Touche une case pour commencer";
    const my = $("#flMyst"); if (my && D.myst) { const ns = Object.entries(D.nums || {}).sort((a, b) => a[1] - b[1]); my.innerHTML = "<small>Mot mystère" + (D.hint ? " · " + C.esc(D.hint.replace(/^Indice : /, "")) : "") + "</small><div class=\"cs" + (ns.length > 6 ? " l" : "") + "\">" + ns.map(([k], i) => '<span data-n="' + (i + 1) + '"' + (P.rempli[k] ? ' class="ok"' : "") + ">" + C.esc(P.rempli[k] || "") + "</span>").join("") + "</div>"; }
  }
  async function fin() {
    P.fini = true; C.LS.set("mp-fl-partie", ""); const nm = F.mots.length;
    let txt = "Grille complète" + C.N + "! " + nm + " mots";
    try { if (P.gid) { const r = await C.api("act", { op: "fin", jeu: "fleches", gid: P.gid, score: Math.min(40, Math.round(P.score / 6)) }); if (r.gain > 0) txt += "<br><b>+" + RT.nb(r.gain) + C.N + "pts</b> au classement"; else if (r.plafond) txt += "<br>Plafond du jour atteint pour ce jeu."; txt += "<br>" + RT.finMed(r); } } catch (e) {}
    C.confettis(80); setTimeout(() => C.fin({ titre: "Bravo" + C.N + "!", score: P.score, texte: txt, bon: true, niv: P.niv }), 700);
  }
  // ---------- 06/12 : contre l'ordinateur
  const BOT = { facile: [38, 58], normal: [24, 40], difficile: [14, 26] };
  const complet = m => m.cases.every(k => P.rempli[k]);
  function bandeBot() {
    const b = C.bande; if (!b) return; b.hidden = false; const moi = C.moi(), nom = (moi && moi.name) || "Toi";
    b.innerHTML = '<span class="pa-j moi" style="--pc:#2ec4b6">' + RT.av(nom, "", 26) + "Toi<b>" + P.mes + '</b></span><span class="pa-j" style="--pc:#ff8a3d">' + RT.av("O", "", 26) + "Ordinateur<b>" + P.adv + "</b></span>";
  }
  function prends(w, qui) {   // le mot est à qui l'a validé ; un mot complété par les croisements n'est à personne
    w.cases.forEach(k => { if (!P.rempli[k]) { P.rempli[k] = F.sol[k]; if (qui === "moi") P.score += 1 + (D.nums && D.nums[k] ? 2 : 0); } delete pend[k]; });
    P.trouves.push({ i: F.mots.indexOf(w), g: qui }); if (qui === "moi") { P.mes++; P.score += 3; } else P.adv++;
    for (const m of F.mots) if (m !== w && complet(m) && !P.trouves.some(t => t.i === F.mots.indexOf(m))) P.trouves.push({ i: F.mots.indexOf(m), g: null });
    C.score(P.score); bandeBot(); peint(); garde();
    if (F.toutes.every(k => P.rempli[k])) finBot();
  }
  function valideBot(w) {
    if (complet(w)) return;
    const rep = w.cases.map(k => P.rempli[k] || pend[k] || ""); if (rep.join("").length < w.cases.length) { annonce("Complète le mot avant de valider."); return; }
    if (!w.cases.every((k, i) => P.rempli[k] || F.juste(k, rep[i]))) { const faux = w.cases.filter((k, i) => !P.rempli[k] && !F.juste(k, rep[i])); faux.forEach(k => delete pend[k]); gel = performance.now() + 1500; secoue(w, faux); C.SONS.faux(); annonce("Raté : 1,5 s de pause"); peint(); return; }
    C.SONS.ok(); prends(w, "moi");
  }
  function botPlus(ms) { clearTimeout(P.botT); if (P.fini) return; const [a, b] = BOT[P.niv] || BOT.normal; P.botDans = ms != null ? ms : (a + Math.random() * (b - a)) * 1000; P.botA = performance.now(); P.botT = setTimeout(botJoue, P.botDans); }
  function botJoue() {
    if (!C || !P || P.fini) return; const libres = F.mots.filter(m => !complet(m)); if (!libres.length) return;
    const w = libres[Math.floor(Math.random() * libres.length)]; if (C.SONS.pop) C.SONS.pop(2);
    prends(w, "bot"); if (P.fini) return; annonce("L'ordinateur a trouvé : " + w.cases.map(k => F.sol[k]).join(""), true); botPlus();
  }
  async function finBot() {
    P.fini = true; clearTimeout(P.botT); C.LS.set("mp-fl-partie", ""); const gagne = P.mes > P.adv, egal = P.mes === P.adv; if (gagne) P.score += 10; C.score(P.score);
    let txt = (gagne ? "Tu as battu l'ordinateur" + C.N + "!" : egal ? "Égalité" + C.N + "!" : "L'ordinateur gagne cette fois.") + "<br>Toi " + P.mes + " mot" + (P.mes > 1 ? "s" : "") + " · Ordinateur " + P.adv + (gagne ? "<br>+10 de victoire" : "");
    try { if (P.gid) { const r = await C.api("act", { op: "fin", jeu: "fleches", gid: P.gid, score: Math.min(40, Math.round(P.score / 6)) }); if (r.gain > 0) txt += "<br><b>+" + RT.nb(r.gain) + C.N + "pts</b> au classement"; else if (r.plafond) txt += "<br>Plafond du jour atteint pour ce jeu."; txt += "<br>" + RT.finMed(r); } } catch (e) {}
    if (gagne) C.confettis(80); setTimeout(() => C && C.fin({ titre: gagne ? "Victoire" + C.N + "!" : egal ? "Égalité" : "Perdu", score: P.score, texte: txt, bon: gagne, niv: P.niv, bot: true }), 700);
  }
  function offre(niv) {   // Facile : quelques lettres offertes au départ
    const part = niv === "facile" ? 0.25 : niv === "normal" ? 0.08 : 0; F.toutes.forEach(k => { if (Math.random() < part) P.rempli[k] = F.sol[k]; });
  }

  J.fl = {
    async donnees(opts) {
      const Dd = window.APPLI_D || {}, lvl = opts.partie ? null : NIVL[opts.niv || "normal"];
      const charge = l => (grillesDe(l).length ? Promise.resolve() : new Promise((ok, ko) => { const e = document.createElement("script"); e.src = Dd.fl[l]; e.onload = ok; e.onerror = () => ko(new Error("Pas de connexion. Réessaie.")); document.head.appendChild(e); }));
      if (opts.reprendre) { let g = null; try { g = JSON.parse(localStorage.getItem("mp-fl-partie") || "null"); } catch (e) {} if (g) return charge(g.lvl); }
      if (lvl) return charge(lvl);
      J.fl.charge = charge;
    },
    ouvre(ctx, opts) {
      C = ctx; pend = {}; sel = null; sens = "h";
      if (opts.partie) {
        P = { multi: true, rempli: {}, trouves: [], lance: false }; C.corps.innerHTML = '<p class="vide">La grille arrive…</p>';
        const prepare = async v => { if (D) return; await J.fl.charge(v.pub.lvl); D = (window.__GRIDS || []).find(g => g.id === v.pub.id); F = window.FLECHES.lit(D); P.lance = true; ecran(); };
        PARTIE.ouvre(opts.partie, { bande: ctx.bande, ou: "fl",
          demarre: v => prepare(v),
          async libre(v) { await prepare(v); P.rempli = Object.assign({}, v.rempli); P.trouves = v.trouves; Object.keys(pend).forEach(k => { if (P.rempli[k]) delete pend[k]; }); const moi = (ctx.moi() || {}).name, j = v.joueurs.find(x => x.name === moi); ctx.score(j ? j.pts : 0); peint(); },
          fin() { P.fini = true; }, accueil: () => ctx.accueil() });
        return;
      }
      if (opts.bot) {
        const niv = opts.niv || "normal", lvl = NIVL[niv], L = grillesDe(lvl); let deja = {}; try { deja = JSON.parse(ctx.LS.get("mp-fl-joues") || "{}"); } catch (e) {}
        let d = L[0]; for (let t = 0; t < 60; t++) { d = L[Math.floor(Math.random() * L.length)]; if (!deja[d.id]) break; } deja[d.id] = 1; ctx.LS.set("mp-fl-joues", JSON.stringify(deja));
        P = { bot: true, niv, lvl, id: d.id, rempli: {}, trouves: [], mes: 0, adv: 0, score: 0, gid: null };
        if (ctx.moi()) ctx.api("act", { op: "start", jeu: "fleches", niv }).then(r => { P.gid = r.gid; }).catch(() => {});
        D = d; F = window.FLECHES.lit(D); if (niv === "facile") offre(niv);
        ctx.sous(({ facile: "Facile", normal: "Normal", difficile: "Difficile" }[niv] || "") + " · contre l'ordinateur"); ctx.score(0); ecran(); bandeBot();
        const k0 = F.mots[0] && F.mots[0].cases.find(k => !P.rempli[k]); if (k0) { sens = F.mots[0].sens; sel = k0; peint(); }
        garde(); botPlus(); return;
      }
      let g = null; if (opts.reprendre) { try { g = JSON.parse(ctx.LS.get("mp-fl-partie") || "null"); } catch (e) {} }
      if (g && !g.fini && grillesDe(g.lvl).some(x => x.id === g.id)) P = g;   // (une partie sur une ancienne grande grille n'est pas reprise)
      else {
        const niv = opts.niv || "normal", lvl = NIVL[niv], L = grillesDe(lvl); let deja = {}; try { deja = JSON.parse(ctx.LS.get("mp-fl-joues") || "{}"); } catch (e) {}
        let d = L[0]; for (let t = 0; t < 60; t++) { d = L[Math.floor(Math.random() * L.length)]; if (!deja[d.id]) break; } deja[d.id] = 1; ctx.LS.set("mp-fl-joues", JSON.stringify(deja));
        P = { niv, lvl, id: d.id, rempli: {}, score: 0, gid: null };
        if (ctx.moi()) ctx.api("act", { op: "start", jeu: "fleches", niv }).then(r => { P.gid = r.gid; garde(); }).catch(() => {});
      }
      D = grillesDe(P.lvl).find(x => x.id === P.id); F = window.FLECHES.lit(D);
      if (!g) offre(P.niv);
      if (P.bot) { ctx.sous(({ facile: "Facile", normal: "Normal", difficile: "Difficile" }[P.niv] || "") + " · contre l'ordinateur"); ctx.score(P.score); ecran(); bandeBot(); garde(); botPlus(); return; }   // partie contre l'ordinateur reprise
      ctx.sous(({ facile: "Facile", normal: "Normal", difficile: "Difficile" }[P.niv] || "") + " · " + (D.name || "")); ctx.score(P.score); ecran(); garde();
      const k0 = F.mots[0] && F.mots[0].cases.find(k => !P.rempli[k]); if (k0) { sens = F.mots[0].sens; sel = k0; peint(); }
    },
    enCours: () => !!(P && !P.fini),
    pause(on) { if (!P || !P.bot || P.fini) return; if (on) { clearTimeout(P.botT); P.botReste = Math.max(1000, P.botDans - (performance.now() - P.botA)); } else if (P.botReste) { botPlus(P.botReste); P.botReste = 0; } },
    quitte() { if (P && P.bot) clearTimeout(P.botT); removeEventListener("resize", taille); if (RO) { RO.disconnect(); RO = null; } if (P && !P.multi && !P.fini) garde(); C = null; P = null; D = null; F = null; },
  };
  addEventListener("keydown", ev => { if (!C || !P || ev.ctrlKey || ev.metaKey || ev.altKey || (ev.target && ev.target.tagName === "INPUT")) return; if (ev.key === "Enter" || ev.key === "Backspace") { ev.preventDefault(); return touche(ev.key); } const k = ev.key.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase(); if (/^[A-Z]$/.test(k)) touche(k); });
})();
