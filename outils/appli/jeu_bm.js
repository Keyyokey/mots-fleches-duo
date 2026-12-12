/* Bombe à mots (05/12, v2 ; 12/12 : nouvel écran validé par Juvenal sur maquette) : toujours à deux — contre l'ordinateur ou contre
   un joueur du salon (partie menée par le serveur, appli_rt.js).
   Écran : deux personnages de la famille de Pop tirés au hasard (à deux : tirés des pseudos, chacun voit les mêmes), assis de part et
   d'autre d'un tableau noir où la syllabe s'écrit à la craie ; au-dessus, pseudo, cœurs et score centrés sur chaque personnage, et la
   mèche qui sert de chrono. Les images sont dans outils/bombe/table (manifeste.json → window.BT, servi par partage.py).
   Une syllabe est écrite au tableau ; à tour de rôle, chacun doit donner un mot qui la contient (dictionnaire de Mot libre,
   jamais un mot déjà joué). Chacun a SON chrono (20 s en Facile, 17 en Normal, 14 en Difficile), bien visible, remis à neuf à chaque tour : personne n'est avantagé.
   Les mots déjà joués sur la syllabe restent affichés : ils ne peuvent plus servir.
   Chrono à zéro ou mot raté : la bombe explose sur celui qui la tient, il perd un cœur ; nouvelle syllabe, il commence.
   3 cœurs chacun ; le dernier debout gagne. Facile : syllabes de 2 lettres ; Normal : 3 lettres ; Difficile : 3 lettres rares (l'ordinateur est aussi plus fort). */
(function () {
  "use strict";
  const J = (window.JEUX_APPLI = window.JEUX_APPLI || {});
  const LIGNES = ["AZERTYUIOP", "QSDFGHJKLM", ">WXCVBN<"], BASE = { facile: 20, normal: 17, difficile: 14 }, VIES = 3;
  const BOT = { facile: { rate: 0.22, t: [3, 7] }, normal: { rate: 0.08, t: [1.6, 4] }, difficile: { rate: 0.03, t: [1, 2.8] } };
  const reduit = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let chute = null, C = null, P = null, raf = 0, phase = "attente", saisie = "", syl = "", t0 = 0, duree = 10, ticProchain = 0, envoi = false, botT = 0;
  const $ = s => C.corps.querySelector(s), $$ = s => [...C.corps.querySelectorAll(s)];
  const vibre = m => { try { if (navigator.vibrate) navigator.vibrate(m); } catch (e) {} };
  const hasard = (a, b) => a + Math.random() * (b - a);
  // 07/12 (v8, maquette validée par Juvenal) : deux personnages de la famille de Pop (dessins ChatGPT, tirés au hasard) assis de part et d'autre,
  // la syllabe écrite à la craie au tableau noir, la mèche de la bombe comme chrono, les points qui s'envolent jusqu'au score de chaque joueur.
  // Images : window.BT (public/d/bt-*.webp, outils/bombe/table/). Le joueur est à gauche, l'adversaire à droite (dessin retourné).
  const PERSOS = ["pop", "mamie", "papi", "vert", "violette", "barbu"];
  const MAIN = { arme: [0.14, 0.30], reflechit: [0.71, 0.63], panique: [0.84, 0.52] };   // où est la bombe dans chaque pose (fraction de l'image)
  let PERS = [null, null], poseCour = ["", ""], vol = null, PTS = [0, 0], ecr = 0;
  const BT = () => window.BT || { P: {}, E: {}, D: {}, G: { G: {} } };
  const hacheNom = s => [...String(s || "")].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  function choisitPersos(moi, adv) {
    let a, b;
    if (adv) {   // à deux : chacun voit les mêmes personnages (tirés du pseudo, jamais les deux pareils)
      const [n1, n2] = [moi, adv].sort(), p1 = hacheNom(n1) % 6; let p2 = hacheNom(n2) % 6; if (p2 === p1) p2 = (p2 + 1) % 6;
      a = PERSOS[n1 === moi ? p1 : p2]; b = PERSOS[n1 === moi ? p2 : p1];
    } else { a = PERSOS[Math.floor(Math.random() * 6)]; do b = PERSOS[Math.floor(Math.random() * 6)]; while (b === a); }
    PERS = [a, b]; poseCour = ["", ""];
    PERS.forEach(p => ["attend", "reflechit", "arme", "lance", "panique", "boum"].forEach(q => { const u = BT().P[p + "-" + q]; if (u) { const i = new Image(); i.src = u; } }));
    pose(0, "attend"); pose(1, "attend");
  }
  function pose(k, p) { if (!C || poseCour[k] === p) return; const u = BT().P[PERS[k] + "-" + p], im = $("#btP" + k + " img"); if (!im || !u) return; poseCour[k] = p; im.src = u; }
  function point(k, p) { const im = $("#btP" + k + " img"), sc = $("#btSc"), b = MAIN[p] || MAIN.reflechit; if (!im || !sc) return { x: 0, y: 0 }; const r = im.getBoundingClientRect(), s = sc.getBoundingClientRect(); return { x: r.left - s.left + r.width * (k ? 1 - b[0] : b[0]), y: r.top - s.top + r.height * b[1] }; }
  const chiffres = t => [...String(t)].map(c => '<img src="' + (BT().D[c] || "") + '" alt="">').join("");
  function peintPts(k, bump) { const e = $("#btS" + k); if (!e) return; e.innerHTML = chiffres(PTS[k]); e.setAttribute("aria-label", PTS[k] + " points"); if (bump) { e.classList.remove("bump"); void e.offsetWidth; e.classList.add("bump"); } }
  // les points s'envolent du personnage jusqu'au score du joueur, comme les cœurs d'un live : ils ondulent, rétrécissent et s'effacent
  function envole(k, g, fini) {
    const bt = $("#bt"), p = $("#btP" + k), s = $("#btS" + k); if (!bt || !p || !s) return fini && fini();
    if (reduit) return fini && fini();
    const q = bt.getBoundingClientRect(), pr = p.getBoundingClientRect(), sr = s.getBoundingClientRect(), el = document.createElement("div"); el.className = "bt-vole"; el.innerHTML = chiffres("+" + g); bt.appendChild(el);
    const w = el.getBoundingClientRect().width, x0 = pr.left - q.left + pr.width / 2 - w / 2, y0 = pr.top - q.top + 6, x1 = sr.left - q.left + sr.width / 2 - w / 2, y1 = sr.top - q.top - 2, ph = Math.random() * 6.28, amp = 14 + Math.random() * 8, T0 = performance.now();
    (function pas(now) {
      if (!el.isConnected) return fini && fini();
      const t = Math.min(1, (now - T0) / 1900), e = 1 - (1 - t) ** 2, x = x0 + (x1 - x0) * e + Math.sin(ph + t * 7.5) * amp * (1 - t), y = y0 + (y1 - y0) * e;
      const sc = t < 0.12 ? 0.3 + t / 0.12 * 1.25 : 1.55 - (t - 0.12) / 0.88, o = t < 0.35 ? 1 : Math.max(0, 1 - (t - 0.35) / 0.65);
      el.style.transform = "translate(" + x + "px," + y + "px) rotate(" + Math.cos(ph + t * 7.5) * 10 + "deg) scale(" + sc + ")"; el.style.opacity = o;
      if (t < 1) requestAnimationFrame(pas); else { el.remove(); fini && fini(); }
    })(T0);
  }
  const marque = (m, s) => { const i = s && m.includes(s) ? m.indexOf(s) : -1; return i < 0 ? C.esc(m) : C.esc(m.slice(0, i)) + "<em>" + s + "</em>" + C.esc(m.slice(i + s.length)); };
  const CLAVIER = '<div class="bm-clavier bt-kb off" id="bmClavier">' + LIGNES.map(li => "<div>" + [...li].map(k => k === "<" ? '<button class="k large" type="button" data-k="Backspace" aria-label="Effacer"><svg viewBox="0 0 24 24"><path d="M9 5h11v14H9l-6-7z"/><path d="m12 9 5 6m0-6-5 6"/></svg></button>' : k === ">" ? '<button class="k large ok-k" type="button" data-k="Enter">Valider</button>' : '<button class="k" type="button" data-k="' + k + '">' + k + "</button>").join("") + "</div>").join("") + "</div>";
  const nomMoi = () => { const m = C.moi(); return m && m.name ? m.name : "Toi"; };
  function ecran() {
    const f = BT().F; if (f && !document.getElementById("btCraie")) { const st = document.createElement("style"); st.id = "btCraie"; st.textContent = '@font-face{font-family:BtCraie;src:url(' + f + ') format("woff2");font-display:swap}'; document.head.appendChild(st); }
    C.corps.innerHTML = '<div class="bt" id="bt">' +
      '<div class="bt-hd"><div class="bt-j" id="btJ0"><b class="bt-pseudo">' + C.esc(nomMoi()) + '</b><span class="bt-vies"></span><span class="bt-pts" id="btS0"></span></div>' +
      '<div class="bt-j" id="btJ1"><b class="bt-pseudo" id="btNomAdv">Ordinateur</b><span class="bt-vies"></span><span class="bt-pts" id="btS1"></span></div></div>' +
      '<div class="bt-meche" id="btMeche" aria-hidden="true"><span class="bt-cendre"></span><b class="bt-corde"></b><img class="bt-etin" src="' + (BT().E.etincelle || "") + '" alt=""></div>' +
      '<div class="bt-zone"><div class="bt-sc" id="btSc">' +
      '<div class="bt-perso" id="btP0"><img alt=""></div><div class="bt-perso adv" id="btP1"><img alt=""></div>' +
      '<div class="bt-tableau"><div class="bt-ardoise" id="btArdoise"><span class="bt-trace t1"></span><span class="bt-trace t2"></span><div class="bt-syl" id="bmSyl" aria-live="polite"></div></div><div class="bt-rebord"><i></i><i></i><b></b></div></div>' +
      '<img class="bt-suie" id="btSuie" src="' + (BT().E.suie || "") + '" alt=""><img class="bt-vol" id="btVol" src="' + (BT().E.bombe || "") + '" alt=""><img class="bt-boom" id="btBoom" src="' + (BT().E.explosion || "") + '" alt="">' +
      '</div></div>' +
      '<div class="bt-joues" id="bmJoues" aria-label="Mots déjà joués dans la partie"></div>' +
      '<p class="bt-msg" id="bmMsg" aria-live="polite"></p><div class="bt-champ" id="bmSaisie"></div>' + CLAVIER + "</div>";
    $$(".bm-clavier .k").forEach(b => b.addEventListener("pointerdown", e => { e.preventDefault(); touche(b.dataset.k); }));
    PTS = [0, 0]; peintPts(0); peintPts(1);
  }
  function clavierPhysique(e) { if (!C || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key.length === 1 ? e.key.toUpperCase() : e.key; if (/^[A-Z]$/.test(k) || k === "Backspace" || k === "Enter") { e.preventDefault(); touche(k); } }
  function peintVies() { [0, 1].forEach(k => { const e = $("#btJ" + k + " .bt-vies"); if (e) e.innerHTML = Array.from({ length: VIES }, (_, i) => '<i class="' + (i < P.vies[k] ? "" : "perdu") + '"></i>').join(""); e && e.setAttribute("aria-label", P.vies[k] + " cœur" + (P.vies[k] > 1 ? "s" : "")); }); }
  // la case du mot : ce que je tape, ou ce que l'adversaire écrit (en orange), la syllabe en jaune
  let advTape = "";
  function peintSaisie() {
    const c = $("#bmSaisie"); if (!c) return; const adv = P && P.tour === 1 && (phase === "jeu" || phase === "passe"), m = adv ? advTape : saisie;
    c.classList.toggle("adv", !!adv);
    if (!m) { c.classList.add("vide"); c.innerHTML = adv ? C.esc($("#btNomAdv").textContent) + " écrit…" : P && P.tour === 0 && phase === "jeu" ? "Écris un mot avec " + syl : "…"; return; }
    c.classList.remove("vide"); c.innerHTML = marque(m, syl);
  }
  const bulle = (k, m) => { if (k === 1) { advTape = m; peintSaisie(); } };
  // les mots déjà joués sur la syllabe restent affichés (et ne peuvent plus servir)
  // 12/12 (Juvenal : « on perd en cours de jeu la liste des mots déjà joués ») : la liste garde TOUS les mots de la partie,
  // syllabe après syllabe (elle n'est plus vidée à chaque nouvelle syllabe), le dernier toujours visible au bout ; on peut la faire défiler
  function peintJoues() { const e = $("#bmJoues"); if (!e) return; const h = P.hist || [];
    e.innerHTML = h.length ? '<small>Déjà joués (' + h.length + ')</small>' + h.map(x => '<span class="' + (x.qui === 0 ? "moi" : "adv") + '">' + marque(x.m, x.s) + "</span>").join("") : ""; e.scrollLeft = e.scrollWidth; }
  function retientMot(m, qui) { P.hist = P.hist || []; if (!P.hist.some(x => x.m === m)) P.hist.push({ m, qui, s: syl }); }
  function peintTour() { const kb = $("#bmClavier"); if (kb) kb.classList.toggle("off", P.tour !== 0 || phase !== "jeu"); peintSaisie(); }   // grisé aussi pendant que la syllabe s'écrit
  function touche(k) {
    if (phase !== "jeu" || P.tour !== 0 || envoi) return;
    if (k === "Backspace") { saisie = saisie.slice(0, -1); if (C.SONS.retour) C.SONS.retour(); }
    else if (k === "Enter") return valide();
    else if (/^[A-Z]$/.test(k) && saisie.length < 20) { saisie += k; if (C.SONS.touche) C.SONS.touche(); }
    $("#bmMsg").innerHTML = "À toi : un mot avec <b>" + syl + "</b>"; peintSaisie();
    if (P.multi) { clearTimeout(M.tapeT); M.tapeT = setTimeout(() => RT.api("pt", { op: "tape", code: M.code, rep: saisie }).catch(() => {}), 120); }   // l'adversaire voit le mot s'écrire
  }
  // ---------- la syllabe s'écrit au tableau comme à l'école : chaque lettre est tracée à la craie (contour, puis remplissage),
  // un bâton de craie suit le trait et laisse un peu de poussière
  function ecrisSyl(s) {
    const id = ++ecr, z = $("#bmSyl"), G = BT().G || { G: {} }; if (!z) return; z.setAttribute("aria-label", s);
    if (![...s].every(c => G.G[c])) { z.innerHTML = '<span class="bt-texte">' + C.esc(s) + "</span>"; return; }
    const ES = 50; let x = 0; const pos = []; for (const c of s) { pos.push(x); x += G.G[c].w + ES; } const W = x - ES;
    z.innerHTML = '<svg viewBox="-30 -790 ' + (W + 60) + ' 860" aria-hidden="true">' + [...s].map((c, i) => '<g transform="translate(' + pos[i] + ' 0) scale(1 -1)"><path class="o" d="' + G.G[c].d + '"/><path class="f" d="' + G.G[c].d + '"/></g>').join("") +
      '<g class="bt-baton" opacity="0"><g transform="rotate(30)"><rect x="-34" y="-250" width="68" height="250" rx="22" fill="#fbf8ee"/><rect x="-34" y="-70" width="68" height="70" rx="20" fill="#e4ddc8"/><rect x="-34" y="-250" width="20" height="250" rx="10" fill="#fff" opacity=".7"/></g></g></svg>';
    const svg = z.firstChild, os = [...svg.querySelectorAll(".o")], fs = [...svg.querySelectorAll(".f")], baton = svg.querySelector(".bt-baton"), L = os.map(p => p.getTotalLength ? p.getTotalLength() : 0);
    if (reduit || !L.every(l => l > 0)) { fs.forEach(f => f.style.opacity = 0.95); os.forEach(o => o.style.opacity = 0); return; }
    os.forEach((p, i) => { p.style.strokeDasharray = L[i]; p.style.strokeDashoffset = L[i]; });
    const PAR = 420, T0 = performance.now(); baton.setAttribute("opacity", 1); let derP = 0;
    (function pas(now) {
      if (id !== ecr || !svg.isConnected) return; const t = Math.max(0, now - T0), i = Math.min(os.length - 1, Math.floor(t / PAR)), u = Math.min(1, (t - i * PAR) / (PAR * 0.8));
      for (let j = 0; j < i; j++) { os[j].style.strokeDashoffset = 0; fs[j].style.opacity = 0.95; }
      os[i].style.strokeDashoffset = L[i] * (1 - u); if (u >= 1) fs[i].style.opacity = Math.min(0.95, (t - i * PAR - PAR * 0.8) / (PAR * 0.2) * 0.95);
      const pt = os[i].getPointAtLength(L[i] * u); baton.setAttribute("transform", "translate(" + (pos[i] + pt.x) + " " + (-pt.y) + ")");
      if (now - derP > 70 && u < 1) { derP = now; poussiere(baton); }
      if (t < os.length * PAR) requestAnimationFrame(pas); else { os.forEach(p => p.style.strokeDashoffset = 0); fs.forEach(f => f.style.opacity = 0.95); baton.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 250, fill: "forwards" }); }
    })(T0);
  }
  function poussiere(baton) { const a = $("#btArdoise"), b = baton.getBoundingClientRect(); if (!a || !b.width) return; const r = a.getBoundingClientRect(), d = document.createElement("i"); d.className = "bt-poussiere"; d.style.left = (b.left - r.left + b.width * 0.2) + "px"; d.style.top = (b.bottom - r.top - 4) + "px"; a.appendChild(d);
    d.animate([{ transform: "translate(0,0)", opacity: 0.8 }, { transform: "translate(" + (Math.random() * 10 - 5) + "px," + (14 + Math.random() * 14) + "px)", opacity: 0 }], { duration: 700, easing: "ease-in" }).onfinish = () => d.remove(); }
  // ---------- déroulé ----------
  async function manche(qui) {
    phase = "attente"; P.tour = qui; P.echanges = 0; saisie = ""; advTape = ""; P.joues = []; peintJoues(); peintTour();
    // 12/12 (Juvenal : « les mêmes syllabes reviennent ») : les syllabes des dernières parties sont évitées aussi
    const cle = "mp-bm-vus-" + P.niv; let vus = []; try { vus = JSON.parse(localStorage.getItem(cle) || "[]"); } catch (e) {}
    let r; try { r = await C.api("bombe", { op: "syl", niv: P.niv, deja: vus.concat(P.syls).slice(-120) }); } catch (e) { $("#bmMsg").textContent = e.message; return; }
    if (!C) return; syl = r.syl; P.syls.push(syl); try { localStorage.setItem(cle, JSON.stringify(vus.filter(x => x !== syl).concat(syl).slice(-120))); } catch (e) {} ecrisSyl(syl); pose(0, "attend"); pose(1, "attend");
    $("#bmMsg").innerHTML = "Nouvelle syllabe : <b>" + syl + "</b>"; setTimeout(() => C && tour(qui), reduit ? 100 : 1000 + syl.length * 300);
  }
  function tour(qui) {
    P.tour = qui; saisie = ""; advTape = ""; peintTour();
    chute = null; duree = BASE[P.niv] || 20;   // 06/12 (Juvenal) : même temps pour chacun, à chaque tour ; 12/12 : 20 s en Facile, 17 en Normal, 14 en Difficile
    t0 = performance.now(); ticProchain = 0; phase = "jeu"; peintTour();
    if (!vol) { pose(qui, "reflechit"); pose(1 - qui, "attend"); }
    $("#bmMsg").innerHTML = qui === 0 ? "À toi : un mot avec <b>" + syl + "</b>" : C.esc($("#btNomAdv").textContent) + " cherche un mot avec <b>" + syl + "</b>";
    if (qui === 1 && !P.multi) botJoue();
  }
  async function botJoue() {
    const cfg = BOT[P.niv] || BOT.normal, rate = cfg.rate + Math.floor(P.echanges / 2) * 0.07, delai = hasard(cfg.t[0], cfg.t[1]) * 1000, id = ++botT;
    let mot = ""; try { mot = (await C.api("bombe", { op: "bot", syl, niv: P.niv, deja: P.utilises })).mot || ""; } catch (e) {}
    if (Math.random() < rate) mot = "";
    if (!mot) { setTimeout(() => { if (C && id === botT && phase === "jeu" && P.tour === 1) { $("#bmMsg").textContent = "L'ordinateur sèche…"; chute = { t: performance.now(), e: (performance.now() - t0) / 1000 }; } }, hasard(8, 16) * 1000); return; }   // 06/12 : il abandonne avant la fin, mais la mèche file jusqu'au bout avant l'explosion
    setTimeout(async () => {
      if (!C || id !== botT || phase !== "jeu" || P.tour !== 1) return;
      if (!mot || (performance.now() - t0) / 1000 >= duree) return;
      for (let i = 1; i <= mot.length; i++) { if (!C || id !== botT || phase !== "jeu") return; bulle(1, mot.slice(0, i)); if (C.SONS.touche) C.SONS.touche(); await new Promise(r => setTimeout(r, reduit ? 0 : 110)); }   // il écrit son mot lettre par lettre
      if (!C || id !== botT || phase !== "jeu") return; passe(mot, 1);
    }, Math.min(delai, duree * 1000 - mot.length * 110 - 300));
  }
  async function valide() {
    const m = saisie; if (!m) return;
    if (m.length < 3) return refus("3 lettres au moins");
    if (!m.includes(syl)) return refus("Le mot doit contenir « " + syl + " »");
    if (P.utilises.includes(m)) return refus("Déjà joué dans cette partie");
    if (P.multi) { envoi = true; const r = await PARTIE.joue(0, m); envoi = false; if (C && r.faux) refus(r.raison || "Pas dans le dictionnaire"); return; }
    envoi = true; let r; try { r = await C.api("bombe", { op: "mot", mot: m, syl, deja: P.utilises }); } catch (e) { r = { ok: false, raison: e.message }; } envoi = false;
    if (!C || phase !== "jeu" || P.tour !== 0) return;
    if (!r.ok) return refus(r.raison || "Pas dans le dictionnaire");
    passe(m, 0);
  }
  const gain = m => m.length + (m.length >= 8 ? 3 : 0);
  function passe(m, qui) {
    P.utilises.push(m); P.echanges++; P.joues.push({ m, qui }); retientMot(m, qui); peintJoues();
    const g = gain(m); envole(qui, g, () => { PTS[qui] += g; peintPts(qui, true); });
    if (qui === 0) { P.mots++; P.score += g; C.score(P.score); C.SONS.ok(); vibre(20); } else if (C.SONS.pop) C.SONS.pop(2);
    phase = "passe"; peintTour(); lancer(qui);
    setTimeout(() => C && tour(1 - qui), reduit ? 100 : 1050);   // le tour suivant commence quand la bombe est arrivée
  }
  function refus(t) { $("#bmMsg").textContent = t; const s = $("#bmSaisie"); s.classList.remove("ko"); void s.offsetWidth; s.classList.add("ko"); if (C.SONS.faux) C.SONS.faux(); vibre(40); }

  // ---------- la bombe passe de l'un à l'autre : il arme son bras, la lance par-dessus, l'autre la reçoit
  function lancer(qui) {
    const v = $("#btVol"); pose(qui, "arme"); if (reduit || !v) { pose(qui, "attend"); return; }
    const id = (vol = { de: qui, a: 1 - qui });
    setTimeout(() => {
      if (!C || vol !== id) return; pose(qui, "lance"); id.p0 = point(qui, "arme"); id.p1 = point(1 - qui, "reflechit"); id.t = performance.now(); v.style.opacity = 1;
      (function pas(now) {
        if (!C || vol !== id) return; const t = Math.min(1, (now - id.t) / 680), x = id.p0.x + (id.p1.x - id.p0.x) * t, y = id.p0.y + (id.p1.y - id.p0.y) * t - Math.sin(Math.PI * t) * 50;
        v.style.transform = "translate(" + (x - 20) + "px," + (y - 25) + "px) rotate(" + (qui ? -1 : 1) * t * 420 + "deg) scale(" + (1 + Math.sin(Math.PI * t) * 0.25) + ")";
        if (t < 1) return requestAnimationFrame(pas);
        v.style.opacity = 0; vol = null; const r = 1 - qui;
        pose(r, phase === "jeu" && P.tour === r ? "reflechit" : "attend"); const el = $("#btP" + r); if (el) el.animate([{ transform: "scale(1)" }, { transform: "scale(1.06,.94)" }, { transform: "scale(1)" }], { duration: 240 });
        setTimeout(() => { if (C && !vol && phase !== "boum" && P && P.tour !== qui) pose(qui, "attend"); }, 450);
      })(performance.now());
    }, 330);
  }
  function boum(qui) {
    phase = "boum"; vibre(qui === 0 ? [140, 50, 220] : [60]); if (C.SONS.bombe) C.SONS.bombe();
    vol = null; const v = $("#btVol"); if (v) v.style.opacity = 0;
    const p = point(qui, poseCour[qui] === "panique" ? "panique" : "reflechit"); pose(qui, "boum"); pose(1 - qui, "attend");
    const b = $("#btBoom"), sc = $("#btSc"), pr = $("#btP" + qui);
    if (b && !reduit) { b.style.left = (p.x - 70) + "px"; b.style.top = (p.y - 70) + "px"; b.animate([{ opacity: 1, transform: "scale(.2)" }, { opacity: 1, transform: "scale(1.15)", offset: 0.35 }, { opacity: 0, transform: "scale(1.5)" }], { duration: 900, easing: "ease-out" }); }
    const su = $("#btSuie"); if (su && pr && sc && !reduit) { const r = pr.getBoundingClientRect(), s = sc.getBoundingClientRect(); su.style.left = (r.left - s.left + r.width / 2 - 40) + "px"; su.style.top = (r.bottom - s.top - 22) + "px"; su.animate([{ opacity: 0 }, { opacity: 0.85, offset: 0.2 }, { opacity: 0.85, offset: 0.75 }, { opacity: 0 }], { duration: 2600 }); }
    if (sc && !reduit) sc.animate([{ transform: "translate(0,0)" }, { transform: "translate(-6px,3px)" }, { transform: "translate(5px,-4px)" }, { transform: "translate(-3px,2px)" }, { transform: "translate(0,0)" }], { duration: 360 });
    const h = $$("#btJ" + qui + " .bt-vies i.perdu")[0]; if (h && h.animate && !reduit) h.animate([{ transform: "scale(1)" }, { transform: "scale(1.8)" }, { transform: "scale(1)" }], { duration: 500 });
  }
  async function explose() {
    const qui = P.tour; botT++; P.vies[qui]--; peintVies(); boum(qui);
    let ex = ""; if (qui === 0) { try { ex = (await C.api("bombe", { op: "ex", syl })).ex || ""; } catch (e) {} }
    if (!C) return; $("#bmMsg").innerHTML = (qui === 0 ? "Boum" + C.N + "! Tu perds un cœur." + (ex ? " Il y avait par exemple <b>" + C.esc(ex) + "</b>." : "") : "Boum" + C.N + "! L'ordinateur perd un cœur.");
    if (P.vies[0] <= 0 || P.vies[1] <= 0) return setTimeout(fin, 1800);
    setTimeout(() => C && manche(qui), 2200);   // celui qui a perdu le cœur commence la syllabe suivante
  }
  async function fin() {
    phase = "fini"; P.fini = true; const gagne = P.vies[0] > 0; if (gagne) P.score += 20; C.score(P.score);
    const g = gagne ? 0 : 1; pose(g, "attend"); const el = $("#btP" + g); if (el && !reduit) el.animate([{ transform: "translateY(0)" }, { transform: "translateY(-16px)" }, { transform: "translateY(0)" }], { duration: 500, iterations: 3 });
    envole(g, 20, () => { PTS[g] += 20; peintPts(g, true); });
    let txt = (gagne ? "Tu as eu le dernier mot" + C.N + "!" : "L'ordinateur a gagné cette fois.") + "<br>" + P.mots + " mot" + (P.mots > 1 ? "s" : "") + " trouvé" + (P.mots > 1 ? "s" : "") + (gagne ? " · +20 de victoire" : "");
    try { if (P.gid) { const r = await C.api("act", { op: "fin", jeu: "bombe", gid: P.gid, score: P.score }); if (r.gain > 0) txt += "<br><b>+" + RT.nb(r.gain) + C.N + "pts</b> au classement"; else if (r.plafond) txt += "<br>Plafond du jour atteint pour ce jeu."; txt += "<br>" + RT.finMed(r); } } catch (e) {}
    const best = P.utilises.slice().sort((a, b) => b.length - a.length)[0];
    await new Promise(r => setTimeout(r, reduit ? 0 : 2000));
    if (C) C.fin({ titre: gagne ? "Victoire" + C.N + "!" : "Perdu", score: P.score, texte: txt, bon: gagne, niv: P.niv, detail: best ? '<div class="mg-bilan"><span class="ok">' + C.esc(best) + "</span></div>" : "" });
  }
  // ---------- la mèche (chrono) : la corde se consume de droite à gauche, l'étincelle au bout ; derrière, une allumette grise
  function meche(k, now) {
    const m = $("#btMeche"); if (!m) return; const r = Math.max(0, 1 - k);
    m.querySelector(".bt-corde").style.width = r * 100 + "%"; m.querySelector(".bt-cendre").style.left = r * 100 + "%";
    const e = m.querySelector(".bt-etin"); e.style.left = r * 100 + "%"; e.style.opacity = r > 0 ? 1 : 0; e.style.transform = reduit ? "" : "rotate(" + (now / 6 % 360) + "deg) scale(" + (0.85 + Math.random() * 0.35) + ")";
    m.classList.toggle("urge", r < 0.3);
  }
  function boucle(now) {
    raf = requestAnimationFrame(boucle); if (!C || !$("#btMeche")) return cancelAnimationFrame(raf);
    if (phase !== "jeu") { if (phase !== "pause") meche(phase === "boum" ? 1 : 0, now); return; }
    let e = (now - t0) / 1000; if (chute) e = chute.e + (duree - chute.e) * Math.min(1, (now - chute.t) / 1500);
    const reste = Math.max(0, duree - e), k = Math.min(1, e / duree); meche(k, now);
    if (!vol) { if (reste <= 6) pose(P.tour, "panique"); else pose(P.tour, "reflechit"); }
    const el = $("#btP" + P.tour); if (el) el.style.translate = reste <= 6 && !reduit ? Math.sin(now / 45) * 1.6 + "px 0" : "";
    if (now >= ticProchain) { ticProchain = now + (900 - 720 * k); if (C.SONS.ticBombe) C.SONS.ticBombe(k); if (reste <= 3 && P.tour === 0) vibre(15); }
    if (reste <= 0) { chute = null; if (el) el.style.translate = ""; if (P.multi) phase = "attente"; else explose(); }   // à deux joueurs, c'est le serveur qui fait exploser la bombe
  }
  // ---------- 05/12 : contre un joueur du salon — le serveur mène la partie (syllabe, tour, chrono, cœurs) ; ici, on l'affiche
  let M = null;   // { code, adv, nMots, nExplo }
  function multi(v) {
    if (!C || !P || !v.vies) return; const me = (C.moi() || {}).name, adv = v.joueurs.find(j => j.name !== me) || {};
    if (M.adv !== adv.name) { M.adv = adv.name; $("#btNomAdv").textContent = adv.name || ""; choisitPersos(me || "", adv.name || "?"); C.sous(({ facile: "Facile", normal: "Normal", difficile: "Difficile" }[v.niv] || "") + " · contre " + adv.name); }
    P.vies = [v.vies[me] ?? VIES, v.vies[adv.name] ?? VIES]; peintVies();
    if (v.syl && v.syl !== syl) { syl = v.syl; ecrisSyl(syl); saisie = ""; advTape = ""; }   // nouvelle syllabe
    P.joues = (v.joues || []).map(x => ({ m: x.m, qui: x.q === me ? 0 : 1 }));
    if (v.nMots > M.nMots) {   // un mot vient d'être joué : la bombe passe à l'autre
      const d = P.joues[P.joues.length - 1]; M.nMots = v.nMots;
      if (d) { P.utilises.push(d.m); retientMot(d.m, d.qui); if (d.qui === 1) bulle(1, d.m); lancer(d.qui); envole(d.qui, 1, () => { PTS[d.qui] += 1; peintPts(d.qui, true); });
        if (d.qui === 0) { P.mots++; C.score(P.mots); C.SONS.ok(); vibre(20); } else if (C.SONS.pop) C.SONS.pop(2); }
    }
    peintJoues();
    if (v.nExplo > M.nExplo) { M.nExplo = v.nExplo; if (v.explo) { const q = v.explo.qui === me ? 0 : 1; boum(q); $("#bmMsg").innerHTML = q === 0 ? "Boum" + C.N + "! Tu perds un cœur." + (v.explo.ex ? " Il y avait par exemple <b>" + C.esc(v.explo.ex) + "</b>." : "") : "Boum" + C.N + "! " + C.esc(adv.name) + " perd un cœur."; } }
    if (v.tour) {
      const qui = v.tour === me ? 0 : 1, neuf = P.tour !== qui || phase !== "jeu"; P.tour = qui; duree = v.duree / 1000; t0 = performance.now() - (v.duree - v.reste);
      if (neuf) { phase = "jeu"; ticProchain = 0; saisie = ""; advTape = ""; peintTour(); if (!vol) { pose(qui, "reflechit"); pose(1 - qui, "attend"); } $("#bmMsg").innerHTML = qui === 0 ? "À toi : un mot avec <b>" + syl + "</b>" : C.esc(adv.name) + " cherche un mot avec <b>" + syl + "</b>"; }
      if (qui === 1 && v.tape && v.tape.n === adv.name) bulle(1, v.tape.t);
    }
  }
  J.bm = {
    ouvre(ctx, opts) {
      C = ctx; ecran(); addEventListener("keydown", clavierPhysique); vol = null;
      if (opts.partie) {
        P = { multi: true, niv: "normal", vies: [VIES, VIES], score: 0, mots: 0, utilises: [], syls: [], tour: -1, echanges: 0, joues: [] }; M = { code: opts.partie, adv: null, nMots: 0, nExplo: 0 };
        $("#btNomAdv").textContent = "…"; ctx.sous("contre un joueur du salon"); peintVies(); peintSaisie(); $("#bmClavier").classList.add("off");
        cancelAnimationFrame(raf); raf = requestAnimationFrame(boucle);
        PARTIE.ouvre(opts.partie, { ou: "bm", libre: multi, demarre: multi, fin() { phase = "fini"; if (P) P.fini = true; }, accueil: () => ctx.accueil() });
        return;
      }
      const niv = opts.niv || "normal"; P = { niv, vies: [VIES, VIES], score: 0, mots: 0, utilises: [], syls: [], gid: null, tour: 0, echanges: 0, joues: [] };
      if (ctx.moi()) ctx.api("act", { op: "start", jeu: "bombe", niv }).then(r => { P.gid = r.gid; }).catch(() => {});
      choisitPersos();
      ctx.sous(({ facile: "Facile", normal: "Normal", difficile: "Difficile" }[niv] || "") + " · contre l'ordinateur"); peintVies(); peintSaisie();
      cancelAnimationFrame(raf); raf = requestAnimationFrame(boucle);
      const qui = Math.random() < 0.5 ? 0 : 1; $("#bmMsg").innerHTML = qui === 0 ? "C'est toi qui commences" + C.N + "!" : "L'ordinateur commence.";
      setTimeout(() => C && manche(qui), 1200);
    },
    enCours: () => !!(P && !P.fini),
    pause(on) { if (!P || P.multi) return; if (on && phase === "jeu") { P.pauseA = performance.now(); phase = "pause"; } else if (!on && phase === "pause") { t0 += performance.now() - P.pauseA; ticProchain = 0; phase = "jeu"; } },
    quitte() { cancelAnimationFrame(raf); botT++; ecr++; vol = null; if (M) clearTimeout(M.tapeT); M = null; removeEventListener("keydown", clavierPhysique); phase = "fini"; C = null; P = null; },
  };
})();
