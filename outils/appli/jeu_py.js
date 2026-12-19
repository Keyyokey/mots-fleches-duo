/* Pays mystère (05/12, idée de Juvenal ; remplace Serpent des mots) : jeu de stratégie à deux, contre l'ordinateur.
   À tour de rôle, chacun ajoute UNE lettre au mot commun ; les lettres doivent toujours mener à un nom de pays (197 pays).
   Chaque bonne lettre = 1 point pour celui qui la pose. Quand le mot formé est un pays entier, la manche s'arrête et la
   cagnotte (nombre de lettres posées ÷ 2, arrondi au-dessus) va à celui qui a posé LE PLUS de lettres dans la manche
   (12/12, Juvenal ; à égalité, à celui qui a posé la dernière). Rater exprès pour laisser l'autre bloqué ne paie plus.
   Lettre qui ne mène à aucun pays ou 20 s écoulées : le tour passe à l'autre, sans point. 12/12 (Juvenal) : deux ratés de
   suite = -1 pt ; un joueur à 0 pt qui rate encore : le jeu pose la bonne lettre à sa place (personne ne bloque la partie).
   Au-dessus du mot, un cadre : dès qu'il ne reste qu'un pays possible, son drapeau y apparaît pixelisé et flouté,
   puis de plus en plus net à chaque lettre ; à la fin de la manche, il est révélé avec une petite histoire du pays.
   5 manches ; celui qui a le plus de points gagne (+10). Niveau : ce que l'ordinateur connaît (Facile : 62 pays très
   connus, Normal : 145, Difficile : tous) et sa ruse. */
(function () {
  "use strict";
  const J = (window.JEUX_APPLI = window.JEUX_APPLI || {});
  const LIGNES = ["AZERTYUIOP", "QSDFGHJKLM", "WXCVBN'-", " "], MANCHES = 5, TOUR = 20;
  const BOT = { facile: { sait: 1, fin: 0.7, ruse: 0, t: [2, 4.5] }, normal: { sait: 3, fin: 0.95, ruse: 0.75, t: [1.3, 3] }, difficile: { sait: 3, fin: 1, ruse: 1, t: [1, 2.2] } };
  let reduit = matchMedia("(prefers-reduced-motion: reduce)").matches;   // 19/12 : aussi « Mouvements réduits » du Confort de jeu (relu à chaque partie)
  const calme = () => matchMedia("(prefers-reduced-motion: reduce)").matches || !!(window.MP_CF && MP_CF("calme"));
  const norm = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[’‘]/g, "'").replace(/[^A-Z '-]/g, "");   // 05/12 : orthographe exacte, espaces, traits d'union et apostrophes compris (SIERRA LEONE)
  let C = null, P = null, raf = 0, phase = "attente", t0 = 0, ticProchain = 0, botT = 0, envoi = false;
  const $ = s => C.corps.querySelector(s), $$ = s => [...C.corps.querySelectorAll(s)];
  const vibre = m => { try { if (navigator.vibrate) navigator.vibrate(m); } catch (e) {} };
  const hasard = (a, b) => a + Math.random() * (b - a), choix = l => l[Math.floor(Math.random() * l.length)];
  const PAYS = () => (window.PAYS || []).map(p => (p.k || (p.k = norm(p.n)), p));
  const mot = () => P.mot.map(x => x.l).join("");
  const cands = (pre, maxNiv) => PAYS().filter(p => p.k.startsWith(pre) && (!maxNiv || p.v <= maxNiv));
  const cagnotte = () => Math.ceil(P.mot.length / 2);
  const ROBOT = '<svg viewBox="0 0 64 64" aria-hidden="true"><line x1="32" y1="6" x2="32" y2="14" stroke="#ffd23f" stroke-width="3" stroke-linecap="round"/><circle cx="32" cy="6" r="4" fill="#ff6b6b"/><rect x="10" y="14" width="44" height="38" rx="14" fill="#2ec4b6"/><rect x="16" y="22" width="32" height="18" rx="9" fill="#1d0d33"/><circle cx="25" cy="31" r="4" fill="#7cf5ea"/><circle cx="39" cy="31" r="4" fill="#7cf5ea"/><rect x="24" y="44" width="16" height="3" rx="1.5" fill="#1a8f84"/></svg>';
  const GLOBE = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.8 3 2.8 15 0 18M12 3c-2.8 3-2.8 15 0 18M5 7.5h14M5 16.5h14"/></svg>';
  const PIECE = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4.5"/></svg>';
  // 05/12 (v3, design) : barre de duel — chaque joueur a son avatar entouré d'un anneau qui sert de chrono quand c'est son tour
  const joueur = (id, nom, av) => '<div class="py-j" id="' + id + '"><span class="py-av"><svg class="py-anneau" viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="24" pathLength="100"/></svg><span class="py-tete">' + av + '</span></span>' +
    '<span class="py-id"><span class="py-nom">' + nom + '</span><b class="py-pts">0</b></span></div>';

  function ecran() {
    const moi = C.moi(), sk = C.skin ? C.skin() : "", av = sk ? '<img src="' + sk + '" alt="">' : "<b>" + C.esc(((moi && moi.name) || "T").slice(0, 1)) + "</b>";
    C.corps.innerHTML = '<div class="py-arene" id="pyArene">' +
      '<div class="py-duel">' + joueur("pyMoi", moi ? C.esc(moi.name) : "Toi", av) + '<div class="py-pips" id="pyPips" aria-label="Pays de la partie">' + "<i></i>".repeat(MANCHES) + "</div>" + joueur("pyAdv", "Ordinateur", ROBOT) + "</div>" +
      '<div class="py-cadre" id="pyCadre"><span class="py-q" aria-hidden="true">' + GLOBE + '</span>' +
      '<span class="py-cagnotte" id="pyCag" hidden><span class="py-cag-p">' + PIECE + '</span><b>0</b></span><img class="py-net" id="pyNet" alt=""><canvas class="py-gratte" id="pyGratte" hidden aria-hidden="true"></canvas></div>' +
      '<div class="py-mot" id="pyMot" aria-live="polite"></div>' +
      '<p class="py-info" id="pyInfo"></p>' +
      '</div>' +
      '<p class="py-msg" id="pyMsg" aria-live="polite"></p>' +
      '<div class="py-clavier" id="pyClavier">' + LIGNES.map(li => "<div>" + [...li].map(k => k === " " ? '<button class="k espace" type="button" data-k=" ">Espace</button>' : '<button class="k' + (/[A-Z]/.test(k) ? "" : " signe") + '" type="button" data-k="' + k + '" aria-label="' + (k === "-" ? "Trait d\'union" : k === "\'" ? "Apostrophe" : k) + '">' + k + "</button>").join("") + "</div>").join("") + "</div>" + '<div class="py-revele" id="pyRevele" hidden></div>';
    $$(".py-clavier .k").forEach(b => b.addEventListener("pointerdown", e => { e.preventDefault(); touche(b.dataset.k); }));
  }
  function clavierPhysique(e) { if (!C || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key.length === 1 ? e.key.toUpperCase() : e.key; if (/^[A-Z '-]$/.test(k)) { e.preventDefault(); touche(k); } }

  // ---------- affichage
  function peint() {
    const m = mot(), c = cands(m), un = c.length === 1;
    // 05/12 : le mot passe à la ligne après une espace ou un trait d'union (AFRIQUE DU / SUD) : les lettres restent grandes
    const tuiles = P.mot.map((x, i) => '<span class="' + (x.qui === 0 ? "moi" : x.qui === 1 ? "adv" : "auto") + (x.l === " " ? " blanc" : "") + (i === P.mot.length - 1 && P.neuf ? " neuf" : "") + '">' + (x.l === " " ? "&nbsp;" : x.l) + "</span>");
    if (phase === "jeu") tuiles.push('<span class="vide' + (P.tour === 0 ? " a-toi" : "") + '">?</span>');
    if (phase === "revele" && P.auto) for (const l of P.auto) tuiles.push('<span class="auto' + (l === " " ? " blanc" : "") + '">' + (l === " " ? "&nbsp;" : l) + "</span>");
    const grp = [[]]; tuiles.forEach((t, i) => { grp[grp.length - 1].push(t); const l = P.mot[i] && P.mot[i].l; if (l === " " || l === "-") grp.push([]); else if (i >= P.mot.length && (P.auto || "")[i - P.mot.length] === " ") grp.push([]); });
    $("#pyMot").style.setProperty("--n", Math.max(8, ...grp.map(g => g.length)));
    $("#pyMot").innerHTML = grp.filter(g => g.length).map(g => '<span class="grp">' + g.join("") + "</span>").join("");
    const cg = cagnotte(), monte = cg !== P.cgVu; P.cgVu = cg;
    $("#pyInfo").innerHTML = !m.length ? "197 pays possibles" : un ? '<span class="un">Un seul pays possible</span>' : c.length + " pays possibles";
    const cag = $("#pyCag"); cag.hidden = !cg; cag.querySelector("b").textContent = cg; cag.setAttribute("aria-label", "Cagnotte : " + cg + " point" + (cg > 1 ? "s" : ""));
    if (monte && cg && !reduit) cag.animate([{ transform: "translateX(-50%) scale(1)" }, { transform: "translateX(-50%) scale(1.3) rotate(-8deg)" }, { transform: "translateX(-50%) scale(1)" }], { duration: 450, easing: "cubic-bezier(.3,1.6,.5,1)" });
    if (P.neuf && !reduit) vole(P.mot[P.mot.length - 1].qui);
    P.neuf = false;
    [["#pyMoi", 0], ["#pyAdv", 1]].forEach(([sel, k]) => { const e = $(sel + " .py-pts"); if (e.textContent !== String(P.pts[k])) { e.textContent = P.pts[k]; if (!reduit) e.animate([{ transform: "scale(1)" }, { transform: "scale(1.45)", color: k ? "#ff8a3d" : "#2ec4b6" }, { transform: "scale(1)" }], { duration: 420, easing: "cubic-bezier(.3,1.6,.5,1)" }); } });
    const a = $("#pyArene"); a.classList.toggle("tour-moi", phase === "jeu" && P.tour === 0); a.classList.toggle("tour-adv", phase === "jeu" && P.tour === 1);
    $("#pyClavier").classList.toggle("off", !(phase === "jeu" && P.tour === 0));
    drapeau(un ? c[0] : null);
  }
  // 05/12 (Juvenal) : dès qu'il ne reste qu'un pays, son drapeau est caché sous un ticket argenté au-dessus du mot ;
  // chaque lettre posée ensuite le gratte un peu, tout seul ; à la fin de la manche, le ticket se gratte entièrement.
  function drapeau(p) {
    if (!p || phase === "revele") return;
    if (!P.tk) {   // chaque bonne lettre découvre une part égale du ticket, jusqu'à la dernière lettre
      P.tk = prepare(p); P.tk.N = Math.max(1, p.k.length - P.mot.length + 1); P.tk.fait = 0; P.gratte = P.mot.length - 1;
    }
    while (P.gratte < P.mot.length) { P.gratte++; bande(); }
  }

  function prepare(p) {
    const cadre = $("#pyCadre"), cv = $("#pyGratte"), net = $("#pyNet");
    net.src = "/d/flag-" + p.i.toLowerCase() + ".svg"; net.alt = "Drapeau : " + p.n; cadre.classList.add("ticket");
    const r = cadre.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); cv.width = Math.max(10, Math.round(r.width * d)); cv.height = Math.max(10, Math.round(r.height * d));
    const g = cv.getContext("2d"), W = cv.width, H = cv.height;
    dorure(g, W, H, d);
    g.globalAlpha = 1; g.globalCompositeOperation = "destination-out"; g.lineCap = "round"; g.lineJoin = "round"; g.lineWidth = Math.max(22 * d, W * 0.15);
    cv.hidden = false; cv.style.opacity = 1;
    if (!reduit) cadre.animate([{ transform: "scale(.92) rotate(-2deg)" }, { transform: "scale(1.04) rotate(1deg)", offset: 0.6 }, { transform: "none" }], { duration: 500, easing: "ease-out" });
    return { g, W, H, cv, file: null };
  }
  // 05/12 (Juvenal : « imite une vraie carte à gratter, son côté doré ») : feuille d'or métallisée, grain, motif
  // de losanges en relief, reflet en biais, bande centrale « GRATTEZ ICI » gravée et liseré pointillé
  function dorure(g, W, H, d) {
    const fond = g.createLinearGradient(0, 0, W, H);
    [[0, "#8a6410"], [0.18, "#e9b93a"], [0.32, "#fff0a6"], [0.45, "#d9a326"], [0.6, "#f7d35c"], [0.75, "#b8860b"], [0.9, "#f3cf63"], [1, "#7a5608"]].forEach(([o, c]) => fond.addColorStop(o, c));
    g.fillStyle = fond; g.fillRect(0, 0, W, H);
    // grain métallique
    const im = g.getImageData(0, 0, W, H), px = im.data; for (let i = 0; i < px.length; i += 4) { const v = (Math.random() - 0.5) * 34; px[i] += v; px[i + 1] += v; px[i + 2] += v * 0.6; } g.putImageData(im, 0, 0);
    // losanges en relief (ombre puis lumière décalées)
    const pas = 26 * d;
    for (const [dx, coul] of [[1.2 * d, "rgba(90,60,0,.28)"], [-1.2 * d, "rgba(255,250,210,.32)"]]) {
      g.strokeStyle = coul; g.lineWidth = 1.4 * d;
      for (let y = 0; y < H + pas; y += pas) for (let x = (y / pas) % 2 ? pas / 2 : 0; x < W + pas; x += pas) { g.beginPath(); g.moveTo(x + dx, y - pas * 0.32 + dx); g.lineTo(x + pas * 0.32 + dx, y + dx); g.lineTo(x + dx, y + pas * 0.32 + dx); g.lineTo(x - pas * 0.32 + dx, y + dx); g.closePath(); g.stroke(); }
    }
    // reflet en biais
    const ref = g.createLinearGradient(0, 0, W, H * 0.6); ref.addColorStop(0.3, "rgba(255,255,255,0)"); ref.addColorStop(0.42, "rgba(255,255,240,.45)"); ref.addColorStop(0.5, "rgba(255,255,255,0)"); g.fillStyle = ref; g.fillRect(0, 0, W, H);
    // liseré pointillé
    g.setLineDash([7 * d, 5 * d]); g.strokeStyle = "rgba(110,75,0,.55)"; g.lineWidth = 2 * d; g.strokeRect(8 * d, 8 * d, W - 16 * d, H - 16 * d); g.setLineDash([]);
    // bande centrale « GRATTEZ ICI », lettres gravées
    const bh = H * 0.26, by = H / 2 - bh / 2; g.fillStyle = "rgba(120,80,0,.22)"; g.fillRect(0, by, W, bh);
    g.strokeStyle = "rgba(255,245,200,.5)"; g.lineWidth = 1.5 * d; g.beginPath(); g.moveTo(0, by); g.lineTo(W, by); g.moveTo(0, by + bh); g.lineTo(W, by + bh); g.stroke();
    g.textAlign = "center"; g.textBaseline = "middle"; g.font = "1000 " + Math.round(bh * 0.52) + "px Nunito, sans-serif";
    g.fillStyle = "rgba(255,246,200,.75)"; g.fillText("GRATTEZ ICI", W / 2 + 1.5 * d, H / 2 + 1.5 * d);
    g.fillStyle = "#6b4a00"; g.fillText("GRATTEZ ICI", W / 2, H / 2);
  }
  // 05/12 (Juvenal) : grattage automatique en directions aléatoires (pas de bandes carrées) : à chaque bonne lettre,
  // la pièce passe en traits ondulés dans tous les sens jusqu'à découvrir sa part du ticket (k / N) ; la dernière lettre découvre tout
  function bande(vite) {
    const T = P.tk; if (!T || T.fait >= T.N) return T ? T.file || Promise.resolve() : Promise.resolve();
    const k = ++T.fait, cible = k >= T.N ? 1 : k / T.N;
    T.file = (T.file || Promise.resolve()).then(async () => {
      for (let n = 0; n < 14 && C && P.tk === T && couvert(T) < cible - 0.02; n++) await trait(T, vite);
      if (cible >= 1 && C && P.tk === T) { const { g, W, H } = T; g.save(); g.globalCompositeOperation = "destination-out"; g.fillRect(0, 0, W, H); g.restore(); }
    });
    return T.file;
  }
  function couvert(T) { const im = T.g.getImageData(0, 0, T.W, T.H).data; let v = 0, t = 0; for (let i = 3; i < im.length; i += 4 * 41) { t++; if (im[i] < 40) v++; } return v / t; }
  function trait(T, vite) {
    return new Promise(ok => {
      const { g, W, H, cv } = T, a = Math.random() * Math.PI, cx = hasard(0.15, 0.85) * W, cy = hasard(0.15, 0.85) * H, R = Math.hypot(W, H) * 0.55;
      const A = [cx - Math.cos(a) * R, cy - Math.sin(a) * R], B = [cx + Math.cos(a) * R, cy + Math.sin(a) * R], onde = hasard(0.04, 0.09) * H, tours = hasard(1.5, 3);
      g.lineWidth = Math.max(18, Math.min(W, H) * hasard(0.16, 0.24));
      const pc = document.createElement("i"); pc.className = "py-piece"; pc.innerHTML = PIECE; $("#pyCadre").appendChild(pc);
      const duree = reduit ? 1 : vite ? 220 : 480, t0 = performance.now(); let der = null, son = 0;
      const pas = t => {
        if (!C || P.tk !== T) { pc.remove(); return ok(); }
        const q = Math.min(1, (t - t0) / duree), o = Math.sin(q * Math.PI * 2 * tours) * onde;
        const x = A[0] + (B[0] - A[0]) * q - Math.sin(a) * o, y = A[1] + (B[1] - A[1]) * q + Math.cos(a) * o;
        g.beginPath(); g.moveTo(der ? der[0] : x, der ? der[1] : y - 0.1); g.lineTo(x, y); g.stroke(); der = [x, y];
        const b = cv.getBoundingClientRect(), px = Math.max(0, Math.min(b.width, x * b.width / W)), py = Math.max(0, Math.min(b.height, y * b.height / H));
        pc.style.transform = "translate(" + px + "px," + py + "px) rotate(" + (q * 720) + "deg)";
        if (!reduit && Math.random() < 0.45 && x > 0 && x < W && y > 0 && y < H) copeau(px, py);
        // 15/12 (Juvenal) : plus aucun son pendant le grattage de la carte (le « gommage » répété était désagréable)
        if (q < 1) return requestAnimationFrame(pas);
        pc.classList.add("part"); setTimeout(() => pc.remove(), 250); ok();
      };
      requestAnimationFrame(pas);
    });
  }
  function pips() { $$("#pyPips i").forEach((e, k) => { const b = P.bilan[k]; e.className = b ? (b.qui === 0 ? "moi" : "adv") : k === P.manche - 1 ? "cours" : ""; }); }
  function msg(t) { $("#pyMsg").innerHTML = t; }

  // ---------- tours
  function touche(k) {
    if (phase !== "jeu" || P.tour !== 0 || envoi) return;
    if (!/^[A-Z '-]$/.test(k)) return;
    if (!P.multi) return lettre(0, k);
    // 06/12 : à deux, le serveur vérifie la lettre ; la réponse arrive par multi()
    const c = cands(mot() + k); envoi = true; phase = "attente"; if (!c.length) { refus(); vibre(40); } else { C.SONS.ok(); vibre(15); }
    PARTIE.joue(0, k).then(() => { envoi = false; });
  }
  function tour(qui) {
    P.tour = qui; t0 = performance.now(); ticProchain = 0; phase = "jeu"; peint();
    if (qui === 1) msg("L'ordinateur réfléchit…"); else if (P.mot.length) msg("");
    if (qui === 1) botJoue();
  }
  // 12/12 (Juvenal) : deux ratés de suite = -1 pt ; à 0 pt, le jeu pose la bonne lettre à sa place
  function passe(qui, t) {
    P.rates[qui]++;
    if (P.rates[qui] >= 2) {
      if (P.pts[qui] <= 0) return dOffice(qui, t);
      P.pts[qui]--; if (qui === 0) C.score(P.pts[0]);
      t += " <b>" + (qui === 0 ? "Deux ratés de suite : −1 pt." : "Deux ratés de suite pour l'ordinateur : −1 pt.") + "</b>";
    }
    phase = "attente"; msg(t); peint(); setTimeout(() => C && P && !P.fini && phase === "attente" && tour(1 - qui), 1300);
  }
  const suiteSure = m => { const n = {}; for (const p of cands(m)) if (p.k.length > m.length) { const l = p.k[m.length]; n[l] = (n[l] || 0) + 1; } return Object.keys(n).sort((a, b) => n[b] - n[a])[0]; };
  function dOffice(qui, t) {
    P.rates[qui] = 0; const m = mot(), l = suiteSure(m); if (!l) { phase = "attente"; msg(t); peint(); return setTimeout(() => C && P && !P.fini && tour(1 - qui), 1300); }
    phase = "attente"; msg(t + " <b>" + (qui === 0 ? "Tu es à 0 pt : le jeu pose la lettre à ta place." : "L'ordinateur est à 0 pt : le jeu pose la lettre à sa place.") + "</b>"); peint();
    setTimeout(() => {
      if (!C || !P || P.fini || phase !== "attente") return;
      P.mot.push({ l, qui: 2 }); P.neuf = true; peint();
      const fini = cands(mot()).find(p => p.k === mot()); if (fini) return finManche(fini);
      setTimeout(() => C && P && !P.fini && tour(1 - qui), reduit ? 150 : 900);
    }, reduit ? 150 : 1300);
  }
  // fin de manche : la cagnotte va à celui qui a posé le plus de lettres (à égalité, à celui qui a posé la dernière)
  function finManche(p) {
    const n = [0, 1].map(q => P.mot.filter(x => x.qui === q).length), der = (P.mot.filter(x => x.qui !== 2).pop() || { qui: 0 }).qui;
    const g = n[0] === n[1] ? der : n[0] > n[1] ? 0 : 1;
    gagneManche(g, p, n[0] === n[1] ? "a posé la dernière lettre, à égalité de lettres" : "a posé le plus de lettres");
  }
  function lettre(qui, l) {
    const m = mot() + l, c = cands(m);
    if (!c.length) { if (qui === 0) { refus(); vibre(40); } passe(qui, (qui === 0 ? "Aucun pays ne s'écrit " : "L'ordinateur s'est trompé : aucun pays ne s'écrit ") + "<b>" + C.esc(m.replace(/ /g, "␣")) + "…</b> La main passe."); tombe(l); return; }
    P.mot.push({ l, qui }); P.neuf = true; P.pts[qui]++; P.rates[qui] = 0; if (qui === 0) { C.score(P.pts[0]); C.SONS.ok(); vibre(15); } else if (C.SONS.pop) C.SONS.pop(2);
    const fini = c.find(p => p.k === m); if (fini) return finManche(fini);   // le mot formé est un pays entier
    phase = "attente"; peint(); setTimeout(() => C && P && !P.fini && tour(1 - qui), reduit ? 150 : 600);
  }
  function refus() { const e = $("#pyMot"); e.classList.remove("ko"); void e.offsetWidth; e.classList.add("ko"); if (window.BRUIT && BRUIT.cercle) { BRUIT.cercle(); try { navigator.vibrate && navigator.vibrate(30); } catch (x) {} } }   // 15/12 (Juvenal) : aucun son, seulement vibration et cercle rouge
  // la lettre posée part de l'avatar de son auteur et atterrit dans le mot
  function vole(qui) {
    if (qui === 2) return; const t = $$("#pyMot .grp > span:not(.vide):not(.auto)").pop(), av = $(qui === 0 ? "#pyMoi .py-tete" : "#pyAdv .py-tete"); if (!t || !av) return;
    const a = av.getBoundingClientRect(), b = t.getBoundingClientRect(), dx = a.left + a.width / 2 - (b.left + b.width / 2), dy = a.top + a.height / 2 - (b.top + b.height / 2);
    t.animate([{ transform: "translate(" + dx + "px," + dy + "px) scale(.5) rotate(" + (qui ? -20 : 20) + "deg)", opacity: 0.6 }, { transform: "translate(" + dx * 0.4 + "px," + (dy * 0.4 - 40) + "px) scale(1.1)", opacity: 1, offset: 0.55 }, { transform: "none" }], { duration: 480, easing: "cubic-bezier(.3,.8,.4,1)" });
  }
  // une lettre qui ne mène à aucun pays : elle s'affiche en rouge au bout du mot, puis tombe
  function tombe(l) {
    if (reduit) return; const m = $("#pyMot"), grp = m.querySelectorAll(".grp"), dernier = grp[grp.length - 1] || m, e = document.createElement("span"); e.className = "faux"; e.textContent = l === " " ? "␣" : l;
    const v = dernier.querySelector(".vide"); if (v) v.replaceWith(e); else dernier.appendChild(e);
    e.animate([{ transform: "scale(.6)", opacity: 0 }, { transform: "scale(1.1)", opacity: 1, offset: 0.2 }, { transform: "translateX(-6px) rotate(-6deg)", offset: 0.35 }, { transform: "translateX(6px) rotate(6deg)", offset: 0.5 }, { transform: "translate(10px,60px) rotate(40deg)", opacity: 0 }], { duration: 1100, easing: "ease-in" }).onfinish = () => e.remove();
  }

  // ---------- ordinateur
  function botJoue() {
    const cfg = BOT[P.niv] || BOT.normal, id = ++botT, m = mot(), connus = cands(m, cfg.sait);
    setTimeout(() => {
      if (!C || !P || id !== botT || phase !== "jeu" || P.tour !== 1) return;
      const suites = {}; for (const p of connus) if (p.k.length > m.length) { const l = p.k[m.length]; (suites[l] = suites[l] || []).push(p); }
      const ls = Object.keys(suites); if (!ls.length) return passe(1, "L'ordinateur ne connaît pas de pays en <b>" + C.esc(m) + "</b>. La main passe.");
      // il pose la dernière lettre d'un pays quand il la voit (plus souvent au niveau Difficile)
      const finit = ls.filter(l => suites[l].some(p => p.k === m + l));
      if (finit.length && Math.random() < cfg.fin) return lettre(1, choix(finit));
      // ruse : éviter une lettre qui te laisserait finir un pays au coup suivant
      const sur = ls.filter(l => !cands(m + l).some(p => p.k.length === m.length + 2));
      lettre(1, choix(Math.random() < cfg.ruse && sur.length ? sur : ls));
    }, hasard(cfg.t[0], cfg.t[1]) * 1000);
  }


  // ---------- fin de manche : le drapeau révélé et la petite histoire
  // fin de manche : le ticket se gratte entièrement tout seul, puis le nom, la cagnotte et la petite histoire apparaissent
  async function gagneManche(qui, p, comment) {
    phase = "revele"; botT++; P.neuf = false; const g = cagnotte(); if (!P.multi) P.pts[qui] += g; P.bilan.push({ p: p.i, n: p.n, qui }); P.gagnant = qui; pips();
    if (qui === 0) { C.score(P.pts[0]); C.SONS.ok(); vibre([30, 40, 30]); } else if (C.SONS.pop) C.SONS.pop(1);
    const hc = $("#pyClavier").offsetHeight; peint(); $("#pyClavier").hidden = true;
    const r = $("#pyRevele"); r.hidden = false; r.style.minHeight = hc + "px";   // même hauteur que le clavier : rien ne saute
    r.innerHTML = '<p class="py-qui ' + (qui === 0 ? "moi" : "adv") + '">' + (qui === 0 ? "Tu " + comment.replace("a ", "as ") : (P.multi ? C.esc(M.adv || "Ton adversaire") : "L'ordinateur") + " " + comment) + " : +" + g + " pt" + (g > 1 ? "s" : "") + "</p>";
    msg(""); let T = P.tk; if (!T) { T = prepare(p); await new Promise(ok => setTimeout(ok, 350)); }
    P.tk = null;   // arrête net tout grattage en cours
    await tourne(T); if (!C || !P || P.fini) return; revele(p);
  }
  // 06/12 (Juvenal : « le grattage final est trop long ») : le ticket tourne sur lui-même (un tour et demi, ~1,2 s)
  // et, quand il est de profil, la couche dorée disparaît : il finit de tourner en montrant le vrai drapeau
  async function tourne(T) {
    const cadre = $("#pyCadre"), enleve = () => { T.cv.hidden = true; T.cv.style.opacity = 0; };
    if (reduit) return enleve();
    if (C.SONS.pop) C.SONS.pop(3);
    await cadre.animate([{ transform: "perspective(800px) rotateY(0) scale(1)" }, { transform: "perspective(800px) rotateY(200deg) scale(1.06)", offset: 0.55 }, { transform: "perspective(800px) rotateY(450deg) scale(1.1)" }], { duration: 650, easing: "cubic-bezier(.45,0,.75,.6)" }).finished.catch(() => {});
    enleve(); if (!C) return;
    await cadre.animate([{ transform: "perspective(800px) rotateY(-90deg) scale(1.1)" }, { transform: "perspective(800px) rotateY(14deg) scale(1.05)", offset: 0.65 }, { transform: "perspective(800px) rotateY(0) scale(1)" }], { duration: 560, easing: "cubic-bezier(.2,.8,.3,1)" }).finished.catch(() => {});
  }
  function copeau(x, y) {
    const c = document.createElement("i"); c.className = "py-copeau"; c.style.left = x + "px"; c.style.top = y + "px"; $("#pyCadre").appendChild(c);
    c.animate([{ transform: "translate(0,0) rotate(0)", opacity: 1 }, { transform: "translate(" + hasard(-30, 30) + "px," + hasard(40, 80) + "px) rotate(" + hasard(-200, 200) + "deg)", opacity: 0 }], { duration: 700, easing: "ease-in" }).onfinish = () => c.remove();
  }
  function revele(p) {
    const cadre = $("#pyCadre"); cadre.classList.add("brille"); if (P.gagnant === 0 && C.confettis && !reduit) C.confettis(50);
    const r = $("#pyRevele"), qui = r.querySelector(".py-qui").outerHTML;
    r.innerHTML = '<h3>' + C.esc(p.n) + "</h3>" + qui + '<p class="py-histoire">' + C.esc(p.h || "") + "</p>" +
      '<button class="btn jaune" id="pySuite" type="button">' + (P.manche >= MANCHES ? "Voir le résultat" : "Pays suivant") + "</button>";
    r.classList.remove("entre"); void r.offsetWidth; r.classList.add("entre");
    if (P.multi) { const b = r.querySelector("#pySuite"); b.onclick = () => { b.disabled = true; b.textContent = "En attente de " + (M.adv || "ton adversaire") + "…"; RT.api("pt", { op: "suite", code: M.code }).then(v => v && v.code && multi(v)).catch(() => {}); }; return; }
    r.querySelector("#pySuite").onclick = () => { r.hidden = true; $("#pyClavier").hidden = false; cadre.classList.remove("ticket", "brille"); $("#pyNet").removeAttribute("src"); P.tk = null; if (P.manche >= MANCHES) return fin(); P.manche++; manche(); };
  }

  function manche() {
    P.mot = []; P.rates = [0, 0]; P.unique = -1; P.auto = ""; P.tk = null; P.gratte = 0; $("#pyGratte").hidden = true; pips(); const qui = (P.premier + P.manche - 1) % 2;
    msg(qui === 0 ? "Nouveau pays : à toi de commencer" : "Nouveau pays : l'ordinateur commence"); phase = "attente"; peint();
    if (!reduit) $("#pyCadre").animate([{ transform: "perspective(700px) rotateY(90deg)" }, { transform: "perspective(700px) rotateY(-12deg)", offset: 0.7 }, { transform: "none" }], { duration: 650, easing: "ease-out" });
    setTimeout(() => C && P && !P.fini && tour(qui), reduit ? 200 : 1100);
  }
  async function fin() {
    phase = "fini"; P.fini = true; const gagne = P.pts[0] > P.pts[1], egal = P.pts[0] === P.pts[1]; if (gagne) P.pts[0] += 10; C.score(P.pts[0]);
    let txt = (gagne ? "Tu as battu l'ordinateur" + C.N + "!" : egal ? "Égalité" + C.N + "!" : "L'ordinateur gagne cette fois.") + "<br>Toi " + (P.pts[0] - (gagne ? 10 : 0)) + " · Ordinateur " + P.pts[1] + (gagne ? "<br>+10 de victoire" : "");
    try { if (P.gid) { const r = await C.api("act", { op: "fin", jeu: "pays", gid: P.gid, score: P.pts[0] }); if (r.gain > 0) txt += "<br><b>+" + RT.nb(r.gain) + C.N + "pts</b> au classement"; else if (r.plafond) txt += "<br>Plafond du jour atteint pour ce jeu."; txt += "<br>" + RT.finMed(r); } } catch (e) {}
    const det = '<div class="py-bilan">' + P.bilan.map(b => '<span class="' + (b.qui === 0 ? "moi" : "adv") + '"><img src="/d/flag-' + b.p.toLowerCase() + '.svg" alt="">' + C.esc(b.n) + "</span>").join("") + "</div>";
    C.fin({ titre: gagne ? "Victoire" + C.N + "!" : egal ? "Égalité" : "Perdu", score: P.pts[0], texte: txt, bon: gagne, niv: P.niv, detail: det });
  }
  function boucle(now) {
    raf = requestAnimationFrame(boucle); if (!C || !$("#pyPips")) return cancelAnimationFrame(raf);
    const anneaux = [$("#pyMoi .py-anneau circle"), $("#pyAdv .py-anneau circle")];
    if (phase !== "jeu") { anneaux.forEach(a => { a.style.strokeDashoffset = 0; }); $("#pyArene").classList.remove("urgence"); return; }
    const e = (now - t0) / 1000, reste = Math.max(0, TOUR - e), k = Math.min(1, e / TOUR);
    anneaux[P.tour].style.strokeDashoffset = (k * 100).toFixed(2); anneaux[1 - P.tour].style.strokeDashoffset = 0;
    $("#pyArene").classList.toggle("urgence", reste <= 5);
    if (reste <= 5 && now >= ticProchain) { ticProchain = now + 1000; if (C.SONS.tic) C.SONS.tic(k); if (P.tour === 0) vibre(10); }
    if (reste <= 0 && P.multi) { phase = "attente"; return; }   // à deux, c'est le serveur qui fait passer la main
    if (reste <= 0) { botT++; passe(P.tour, (P.tour === 0 ? "Temps écoulé" : "L'ordinateur a dépassé le temps") + ". La main passe."); }
  }

  // ---------- 06/12 (Juvenal) : contre un joueur du salon — le serveur mène la partie (lettres, tours, chrono, points) ; ici, on l'affiche
  let M = null;   // { code, adv, manche, n, nFaux, rev }
  function nettoieCadre() { const r = $("#pyRevele"), cadre = $("#pyCadre"); r.hidden = true; $("#pyClavier").hidden = false; cadre.classList.remove("ticket", "brille"); $("#pyNet").removeAttribute("src"); $("#pyGratte").hidden = true; P.tk = null; P.gratte = 0; }
  function multi(v) {
    if (!C || !P || !M || v.mode !== "pays") return; const me = (C.moi() || {}).name, adv = v.joueurs.find(j => j.name !== me) || {};
    if (M.adv !== adv.name) { M.adv = adv.name; $("#pyAdv .py-tete").innerHTML = RT.av(adv.name, adv.skin, 42); $("#pyAdv .py-nom").textContent = adv.name || ""; C.sous(({ facile: "Facile", normal: "Normal", difficile: "Difficile" }[v.niv] || "") + " · contre " + adv.name); }
    const pt = n => (v.joueurs.find(j => j.name === n) || {}).pts || 0; P.pts = [pt(me), pt(adv.name)]; C.score(P.pts[0]);
    P.bilan = (v.bilan || []).map(b => ({ p: b.i, n: b.n, qui: b.q === me ? 0 : 1 }));
    if (!v.manche) return;
    if (v.manche !== M.manche) {   // nouveau pays
      const premiere = !M.manche; M.manche = v.manche; P.manche = v.manche; M.n = 0; M.rev = false; nettoieCadre(); P.mot = []; P.auto = ""; P.cgVu = 0; pips();
      if (!reduit && !premiere) $("#pyCadre").animate([{ transform: "perspective(700px) rotateY(90deg)" }, { transform: "perspective(700px) rotateY(-12deg)", offset: 0.7 }, { transform: "none" }], { duration: 650, easing: "ease-out" });
      msg(v.tour === me ? "Nouveau pays : à toi de commencer" : "Nouveau pays : " + C.esc(adv.name) + " commence");
    }
    const n = (v.mot || []).length; P.mot = (v.mot || []).map(x => ({ l: x.l, qui: x.a ? 2 : x.q === me ? 0 : 1 }));
    if (n > M.n) { P.neuf = true; if (P.mot[n - 1].qui === 1 && C.SONS.pop) C.SONS.pop(2); }
    M.n = n;
    let dit = false;
    if (v.faux && v.faux.n > M.nFaux) {
      M.nFaux = v.faux.n; dit = true; const moi = v.faux.q === me, m = C.esc((v.faux.m || "").replace(/ /g, "␣"));
      const qui = moi ? "Tu" : C.esc(v.faux.q), plus = v.faux.pen ? " <b>Deux ratés de suite : −1 pt" + (moi ? "" : " pour " + C.esc(v.faux.q)) + ".</b>" : v.faux.auto ? " <b>" + qui + (moi ? " es" : " est") + " à 0 pt : le jeu pose la lettre " + (moi ? "à ta place" : "à sa place") + ".</b>" : "";
      if (v.faux.pourquoi === "temps") msg((moi ? "Temps écoulé" : C.esc(v.faux.q) + " a dépassé le temps") + ". La main passe." + plus);
      else { msg((moi ? "Aucun pays ne s'écrit " : C.esc(v.faux.q) + " s'est trompé : aucun pays ne s'écrit ") + "<b>" + m + "…</b> La main passe." + plus); phase = "attente"; peint(); tombe(v.faux.l); }
    }
    if (v.rev) {
      if (!M.rev) { M.rev = true; const p = PAYS().find(x => x.i === v.rev.p.i) || { i: v.rev.p.i, n: v.rev.p.n, h: v.rev.p.h, k: norm(v.rev.p.n) }; P.cgVu = cagnotte(); gagneManche(v.rev.q === me ? 0 : 1, p, v.rev.c === "egal" ? "a posé la dernière lettre, à égalité de lettres" : "a posé le plus de lettres"); }
      return;
    }
    if (v.tour) {
      const qui = v.tour === me ? 0 : 1, neuf = P.tour !== qui || phase !== "jeu" || M.nTour !== n + ":" + M.nFaux; M.nTour = n + ":" + M.nFaux;
      t0 = performance.now() - (TOUR * 1000 - v.reste);
      if (neuf) { P.tour = qui; phase = "jeu"; ticProchain = 0; peint(); if (!dit && n) msg(qui === 1 ? C.esc(adv.name) + " cherche une lettre…" : "À toi" + C.N + "!"); }
    } else peint();
  }

  J.py = {
    ouvre(ctx, opts) { reduit = calme();
      C = ctx; ecran(); addEventListener("keydown", clavierPhysique);
      if (opts.partie) {
        P = { multi: true, niv: "normal", manche: 1, mot: [], pts: [0, 0], unique: -1, bilan: [], tour: -1 }; M = { code: opts.partie, adv: null, manche: 0, n: 0, nFaux: 0, rev: false };
        $("#pyAdv .py-nom").textContent = ""; ctx.sous("contre un joueur du salon"); pips(); phase = "attente"; peint(); msg("La partie va commencer…");
        cancelAnimationFrame(raf); raf = requestAnimationFrame(boucle);
        PARTIE.ouvre(opts.partie, { ou: "py", libre: multi, demarre: multi, fin() { phase = "fini"; if (P) P.fini = true; }, accueil: () => ctx.accueil() });
        return;
      }
      const niv = opts.niv || "normal"; P = { niv, manche: 1, mot: [], pts: [0, 0], unique: -1, bilan: [], premier: Math.random() < 0.5 ? 0 : 1, gid: null, tour: -1 };
      if (ctx.moi()) ctx.api("act", { op: "start", jeu: "pays", niv }).then(r => { P.gid = r.gid; }).catch(() => {});
      ctx.sous(({ facile: "Facile", normal: "Normal", difficile: "Difficile" }[niv] || "") + " · contre l'ordinateur");
      cancelAnimationFrame(raf); raf = requestAnimationFrame(boucle); manche();
    },
    enCours: () => !!(P && !P.fini),
    pause(on) { if (!P || P.multi) return; if (on && phase === "jeu") { P.pauseA = performance.now(); phase = "pause"; } else if (!on && phase === "pause") { t0 += performance.now() - P.pauseA; phase = "jeu"; } },
    quitte() { cancelAnimationFrame(raf); botT++; M = null; removeEventListener("keydown", clavierPhysique); phase = "fini"; C = null; P = null; },
  };
})();
