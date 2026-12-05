/* Pays mystère (05/12, idée de Juvenal ; remplace Serpent des mots) : jeu de stratégie à deux, contre l'ordinateur.
   À tour de rôle, chacun ajoute UNE lettre au mot commun ; les lettres doivent toujours mener à un nom de pays (197 pays).
   Chaque bonne lettre = 1 point pour celui qui la pose. Celui qui pose la DERNIÈRE lettre d'un nom de pays (le mot formé
   est un pays entier) gagne la cagnotte = nombre de lettres posées ÷ 2 (arrondi au-dessus), et la manche s'arrête.
   Lettre qui ne mène à aucun pays ou 20 s écoulées : le tour passe à l'autre, sans point.
   Au-dessus du mot, un cadre : dès qu'il ne reste qu'un pays possible, son drapeau y apparaît pixelisé et flouté,
   puis de plus en plus net à chaque lettre ; à la fin de la manche, il est révélé avec une petite histoire du pays.
   5 manches ; celui qui a le plus de points gagne (+10). Niveau : ce que l'ordinateur connaît (Facile : 62 pays très
   connus, Normal : 145, Difficile : tous) et sa ruse. */
(function () {
  "use strict";
  const J = (window.JEUX_APPLI = window.JEUX_APPLI || {});
  const LIGNES = ["AZERTYUIOP", "QSDFGHJKLM", "<WXCVBN>"], MANCHES = 5, TOUR = 20;
  const BOT = { facile: { sait: 1, fin: 0.7, ruse: 0, t: [2, 4.5] }, normal: { sait: 2, fin: 0.9, ruse: 0.5, t: [1.5, 3.5] }, difficile: { sait: 3, fin: 1, ruse: 1, t: [1.2, 2.8] } };
  const reduit = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const norm = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z]/g, "");
  let C = null, P = null, raf = 0, phase = "attente", t0 = 0, ticProchain = 0, botT = 0, envoi = false;
  const $ = s => C.corps.querySelector(s), $$ = s => [...C.corps.querySelectorAll(s)];
  const vibre = m => { try { if (navigator.vibrate) navigator.vibrate(m); } catch (e) {} };
  const hasard = (a, b) => a + Math.random() * (b - a), choix = l => l[Math.floor(Math.random() * l.length)];
  const PAYS = () => (window.PAYS || []).map(p => (p.k || (p.k = norm(p.n)), p));
  const mot = () => P.mot.map(x => x.l).join("");
  const cands = (pre, maxNiv) => PAYS().filter(p => p.k.startsWith(pre) && (!maxNiv || p.v <= maxNiv));
  const cagnotte = () => Math.ceil(P.mot.length / 2);
  const ROBOT = '<svg viewBox="0 0 64 64" aria-hidden="true"><line x1="32" y1="6" x2="32" y2="14" stroke="#ffd23f" stroke-width="3" stroke-linecap="round"/><circle cx="32" cy="6" r="4" fill="#ff6b6b"/><rect x="10" y="14" width="44" height="38" rx="14" fill="#2ec4b6"/><rect x="16" y="22" width="32" height="18" rx="9" fill="#1d0d33"/><circle cx="25" cy="31" r="4" fill="#7cf5ea"/><circle cx="39" cy="31" r="4" fill="#7cf5ea"/><rect x="24" y="44" width="16" height="3" rx="1.5" fill="#1a8f84"/></svg>';
  const joueur = (id, nom, av) => '<div class="py-j" id="' + id + '"><span class="py-av">' + av + '</span><span class="py-nom">' + nom + '</span><b class="py-pts">0</b></div>';

  function ecran() {
    const moi = C.moi(), sk = C.skin ? C.skin() : "", av = sk ? '<img src="' + sk + '" alt="">' : "<b>" + C.esc(((moi && moi.name) || "T").slice(0, 1)) + "</b>";
    C.corps.innerHTML = '<div class="py-arene" id="pyArene">' +
      '<div class="py-haut">' + joueur("pyMoi", moi ? C.esc(moi.name) : "Toi", av) + '<div class="py-centre"><small id="pyManche">Pays 1/' + MANCHES + '</small><div class="py-temps"><i id="pyTemps"></i></div></div>' + joueur("pyAdv", "Ordinateur", ROBOT) + "</div>" +
      '<div class="py-cadre" id="pyCadre"><span class="py-q" aria-hidden="true">?</span><canvas id="pyFlou" aria-hidden="true"></canvas></div>' +
      '<div class="py-mot" id="pyMot" aria-live="polite"></div>' +
      '<p class="py-info" id="pyInfo"></p>' +
      '</div>' +
      '<p class="py-msg" id="pyMsg" aria-live="polite"></p>' +
      '<div class="py-clavier" id="pyClavier">' + LIGNES.map(li => "<div>" + [...li].map(k => k === "<" ? '<button class="k large" type="button" data-k="Backspace" aria-label="Effacer"><svg viewBox="0 0 24 24"><path d="M9 5h11v14H9l-6-7z"/><path d="m12 9 5 6m0-6-5 6"/></svg></button>' : k === ">" ? '<button class="k large ok-k" type="button" data-k="Enter">Valider</button>' : '<button class="k" type="button" data-k="' + k + '">' + k + "</button>").join("") + "</div>").join("") + "</div>" + '<div class="py-revele" id="pyRevele" hidden></div>';
    $$(".py-clavier .k").forEach(b => b.addEventListener("pointerdown", e => { e.preventDefault(); touche(b.dataset.k); }));
  }
  function clavierPhysique(e) { if (!C || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key.length === 1 ? e.key.toUpperCase() : e.key; if (/^[A-Z]$/.test(k) || k === "Backspace" || k === "Enter") { e.preventDefault(); touche(k); } }

  // ---------- affichage
  function peint() {
    const m = mot(), c = cands(m), un = c.length === 1;
    $("#pyMot").style.setProperty("--n", Math.max(8, m.length + 1));
    $("#pyMot").innerHTML = P.mot.map(x => '<span class="' + (x.qui === 0 ? "moi" : "adv") + '">' + x.l + "</span>").join("") + (phase === "jeu" ? '<span class="vide' + (P.tour === 0 ? " a-toi" : "") + '">?</span>' : "");
    $("#pyInfo").innerHTML = !m.length ? "Première lettre : n'importe quel pays" : (un ? "<b>Un seul pays possible</b>" : "<b>" + c.length + "</b> pays possibles") + ' · cagnotte <b class="cg">' + cagnotte() + " pt" + (cagnotte() > 1 ? "s" : "") + "</b>";
    $("#pyMoi .py-pts").textContent = P.pts[0]; $("#pyAdv .py-pts").textContent = P.pts[1];
    const a = $("#pyArene"); a.classList.toggle("tour-moi", phase === "jeu" && P.tour === 0); a.classList.toggle("tour-adv", phase === "jeu" && P.tour === 1);
    $("#pyClavier").classList.toggle("off", !(phase === "jeu" && P.tour === 0));
    drapeau(un ? c[0] : null);
  }
  // drapeau pixelisé et flouté dès qu'il ne reste qu'un pays : de plus en plus net à chaque lettre posée ensuite
  function drapeau(p) {
    const cadre = $("#pyCadre"), cv = $("#pyFlou");
    if (!p) { cadre.classList.remove("indice"); P.unique = -1; return; }
    if (P.unique < 0) P.unique = P.mot.length;
    const net = Math.min(4, P.mot.length - P.unique), larg = [6, 9, 13, 18, 26][net];
    cadre.classList.add("indice"); cadre.style.setProperty("--flou", [7, 5, 3.5, 2, 1][net] + "px");
    const img = new Image(); img.onload = () => { if (!C) return; cv.width = larg; cv.height = Math.round(larg * 0.75); const g = cv.getContext("2d"); g.imageSmoothingEnabled = true; g.drawImage(img, 0, 0, cv.width, cv.height); };
    img.src = "/d/flag-" + p.i.toLowerCase() + ".svg";
  }
  function msg(t) { $("#pyMsg").innerHTML = t; }

  // ---------- tours
  function touche(k) {
    if (phase !== "jeu" || P.tour !== 0 || envoi) return;
    if (/^[A-Z]$/.test(k)) lettre(0, k);
  }
  function tour(qui) {
    P.tour = qui; t0 = performance.now(); ticProchain = 0; phase = "jeu"; peint();
    msg(qui === 0 ? (P.mot.length ? "À toi : une lettre" : "À toi de commencer : une première lettre") : "L'ordinateur réfléchit…");
    if (qui === 1) botJoue();
  }
  function passe(qui, t) { phase = "attente"; msg(t); peint(); setTimeout(() => C && P && !P.fini && phase === "attente" && tour(1 - qui), 1300); }
  function lettre(qui, l) {
    const m = mot() + l, c = cands(m);
    if (!c.length) { if (qui === 0) { refus(); vibre(40); } return passe(qui, (qui === 0 ? "Aucun pays ne commence par " : "L'ordinateur s'est trompé : aucun pays en ") + "<b>" + m + "</b>. La main passe."); }
    P.mot.push({ l, qui }); P.pts[qui]++; if (qui === 0) { C.score(P.pts[0]); C.SONS.ok(); vibre(15); } else if (C.SONS.pop) C.SONS.pop(2);
    flotte("+1", qui);
    const fini = c.find(p => p.k === m); if (fini) return gagneManche(qui, fini, "a posé la dernière lettre");   // le mot formé est un pays entier
    phase = "attente"; peint(); setTimeout(() => C && P && !P.fini && tour(1 - qui), reduit ? 150 : 600);
  }
  function refus() { const e = $("#pyMot"); e.classList.remove("ko"); void e.offsetWidth; e.classList.add("ko"); if (C.SONS.faux) C.SONS.faux(); }
  function flotte(t, qui) { if (reduit) return; const e = document.createElement("b"); e.className = "py-flotte " + (qui === 0 ? "moi" : "adv"); e.textContent = t; $(qui === 0 ? "#pyMoi" : "#pyAdv").appendChild(e); e.animate([{ transform: "translate(-50%,0) scale(.6)", opacity: 0 }, { transform: "translate(-50%,-26px) scale(1.2)", opacity: 1, offset: 0.3 }, { transform: "translate(-50%,-52px)", opacity: 0 }], { duration: 900 }).onfinish = () => e.remove(); }

  // ---------- ordinateur
  function botJoue() {
    const cfg = BOT[P.niv] || BOT.normal, id = ++botT, m = mot(), connus = cands(m, cfg.sait);
    setTimeout(() => {
      if (!C || !P || id !== botT || phase !== "jeu" || P.tour !== 1) return;
      const suites = {}; for (const p of connus) if (p.k.length > m.length) { const l = p.k[m.length]; (suites[l] = suites[l] || []).push(p); }
      const ls = Object.keys(suites); if (!ls.length) return passe(1, "L'ordinateur ne connaît pas de pays en <b>" + m + "</b>. La main passe.");
      // il pose la dernière lettre d'un pays quand il la voit (plus souvent au niveau Difficile)
      const finit = ls.filter(l => suites[l].some(p => p.k === m + l));
      if (finit.length && Math.random() < cfg.fin) return lettre(1, choix(finit));
      // ruse : éviter une lettre qui te laisserait finir un pays au coup suivant
      const sur = ls.filter(l => !cands(m + l).some(p => p.k.length === m.length + 2));
      lettre(1, choix(Math.random() < cfg.ruse && sur.length ? sur : ls));
    }, hasard(cfg.t[0], cfg.t[1]) * 1000);
  }


  // ---------- fin de manche : le drapeau révélé et la petite histoire
  function gagneManche(qui, p, comment) {
    phase = "revele"; botT++; const g = cagnotte(); P.pts[qui] += g; P.bilan.push({ p: p.i, n: p.n, qui });
    if (qui === 0) { C.score(P.pts[0]); C.SONS.ok(); vibre([30, 40, 30]); if (C.confettis && !reduit) C.confettis(40); } else if (C.SONS.faux) C.SONS.faux();
    peint(); const cadre = $("#pyCadre"); cadre.classList.remove("indice");
    const r = $("#pyRevele"); r.hidden = false;
    r.innerHTML = '<div class="py-carte"><div class="py-drap"><img src="/d/flag-' + p.i.toLowerCase() + '.svg" alt="Drapeau : ' + C.esc(p.n) + '"></div>' +
      '<h3>' + C.esc(p.n) + "</h3><p class=\"py-qui " + (qui === 0 ? "moi" : "adv") + '">' + (qui === 0 ? "Tu " + comment.replace("a ", "as ") : "L'ordinateur " + comment) + " : +" + g + " pt" + (g > 1 ? "s" : "") + "</p>" +
      '<p class="py-histoire">' + C.esc(p.h || "") + "</p>" +
      '<button class="btn jaune" id="pySuite" type="button">' + (P.manche >= MANCHES ? "Voir le résultat" : "Pays suivant") + "</button></div>";
    if (!reduit) r.querySelector(".py-drap img").animate([{ filter: "blur(10px)", transform: "scale(.6) rotate(-6deg)" }, { filter: "blur(0)", transform: "scale(1.08)", offset: 0.6 }, { filter: "blur(0)", transform: "none" }], { duration: 900, easing: "cubic-bezier(.3,1.4,.5,1)" });
    msg(""); r.querySelector("#pySuite").onclick = () => { r.hidden = true; if (P.manche >= MANCHES) return fin(); P.manche++; manche(); };
  }
  function manche() {
    P.mot = []; P.unique = -1; $("#pyManche").textContent = "Pays " + P.manche + "/" + MANCHES; const qui = (P.premier + P.manche - 1) % 2;
    msg(qui === 0 ? "Nouveau pays : tu commences" : "Nouveau pays : l'ordinateur commence"); phase = "attente"; peint();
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
    raf = requestAnimationFrame(boucle); if (!C || !$("#pyTemps")) return cancelAnimationFrame(raf);
    if (phase !== "jeu") { $("#pyTemps").style.transform = "scaleX(1)"; return; }
    const e = (now - t0) / 1000, reste = Math.max(0, TOUR - e), k = Math.min(1, e / TOUR);
    $("#pyTemps").style.transform = "scaleX(" + (1 - k).toFixed(3) + ")"; $("#pyArene").classList.toggle("urgence", reste <= 5);
    if (reste <= 5 && now >= ticProchain) { ticProchain = now + 1000; if (C.SONS.tic) C.SONS.tic(k); if (P.tour === 0) vibre(10); }
    if (reste <= 0) { botT++; passe(P.tour, (P.tour === 0 ? "Temps écoulé" : "L'ordinateur a dépassé le temps") + ". La main passe."); }
  }
  J.py = {
    ouvre(ctx, opts) {
      C = ctx; ecran(); addEventListener("keydown", clavierPhysique);
      const niv = opts.niv || "normal"; P = { niv, manche: 1, mot: [], pts: [0, 0], unique: -1, bilan: [], premier: Math.random() < 0.5 ? 0 : 1, gid: null, tour: -1 };
      if (ctx.moi()) ctx.api("act", { op: "start", jeu: "pays", niv }).then(r => { P.gid = r.gid; }).catch(() => {});
      ctx.sous(({ facile: "Facile", normal: "Normal", difficile: "Difficile" }[niv] || "") + " · contre l'ordinateur");
      cancelAnimationFrame(raf); raf = requestAnimationFrame(boucle); manche();
    },
    enCours: () => !!(P && !P.fini),
    pause(on) { if (!P) return; if (on && phase === "jeu") { P.pauseA = performance.now(); phase = "pause"; } else if (!on && phase === "pause") { t0 += performance.now() - P.pauseA; phase = "jeu"; } },
    quitte() { cancelAnimationFrame(raf); botT++; removeEventListener("keydown", clavierPhysique); phase = "fini"; C = null; P = null; },
  };
})();
