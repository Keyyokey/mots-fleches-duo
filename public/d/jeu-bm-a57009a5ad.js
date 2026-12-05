/* Bombe à mots (05/12, v2) : toujours à deux — contre l'ordinateur ou contre un joueur du salon (partie menée par le serveur, appli_rt.js).
   Une syllabe est posée sur la bombe ; à tour de rôle, chacun doit donner un mot qui la contient (dictionnaire de Mot libre,
   jamais un mot déjà joué). Chacun a SON chrono de 30 s, bien visible, remis à neuf à chaque tour : personne n'est avantagé.
   Les mots déjà joués sur la syllabe restent affichés : ils ne peuvent plus servir.
   Chrono à zéro ou mot raté : la bombe explose sur celui qui la tient, il perd un cœur ; nouvelle syllabe, il commence.
   3 cœurs chacun ; le dernier debout gagne. Facile : syllabes de 2 lettres ; Normal : 3 lettres ; Difficile : 3 lettres rares (l'ordinateur est aussi plus fort). */
(function () {
  "use strict";
  const J = (window.JEUX_APPLI = window.JEUX_APPLI || {});
  const LIGNES = ["AZERTYUIOP", "QSDFGHJKLM", "<WXCVBN>"], BASE = { facile: 30, normal: 30, difficile: 30 }, VIES = 3;
  const BOT = { facile: { rate: 0.22, t: [3, 7] }, normal: { rate: 0.12, t: [2, 5] }, difficile: { rate: 0.06, t: [1.2, 3.5] } };
  const reduit = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let C = null, P = null, raf = 0, phase = "attente", saisie = "", syl = "", t0 = 0, duree = 10, ticProchain = 0, envoi = false, botT = 0;
  const $ = s => C.corps.querySelector(s), $$ = s => [...C.corps.querySelectorAll(s)];
  const vibre = m => { try { if (navigator.vibrate) navigator.vibrate(m); } catch (e) {} };
  const hasard = (a, b) => a + Math.random() * (b - a);
  // 05/12 (v3, design inspiré de BombParty et Word Bomb) : table ronde, joueurs autour, flèche qui pointe celui qui doit jouer,
  // bombe dessinée façon dessin animé moderne, robot pour l'ordinateur, bulles de paroles pour les mots, anneau de chrono autour de la table.
  const BOMBE = '<svg class="bm-svg" viewBox="0 0 200 200" aria-hidden="true"><defs><radialGradient id="bmG" cx=".32" cy=".28" r=".85"><stop offset="0" stop-color="#7a64a8"/><stop offset=".55" stop-color="#3a2a5c"/><stop offset="1" stop-color="#170c2b"/></radialGradient>' +
    '<linearGradient id="bmCap" x1="0" x2="1"><stop offset="0" stop-color="#8c7aa8"/><stop offset="1" stop-color="#4c3c66"/></linearGradient></defs>' +
    '<ellipse cx="100" cy="186" rx="52" ry="8" fill="#000" opacity=".25"/>' +
    '<path class="bm-meche" d="M126 50 C136 30 152 24 168 20"/><rect x="108" y="40" width="30" height="22" rx="6" transform="rotate(32 123 51)" fill="url(#bmCap)"/>' +
    '<circle class="bm-corps" cx="100" cy="112" r="66"/><circle cx="100" cy="112" r="66" fill="url(#bmG)" opacity=".9"/>' +
    '<path d="M58 92 A48 48 0 0 1 92 62" stroke="#fff" stroke-width="9" stroke-linecap="round" fill="none" opacity=".28"/><circle cx="64" cy="112" r="5" fill="#fff" opacity=".22"/></svg>';
  const ROBOT = '<svg viewBox="0 0 64 64" aria-hidden="true"><line x1="32" y1="6" x2="32" y2="14" stroke="#ffd23f" stroke-width="3" stroke-linecap="round"/><circle cx="32" cy="6" r="4" fill="#ff6b6b"/>' +
    '<rect x="10" y="14" width="44" height="38" rx="14" fill="#2ec4b6"/><rect x="16" y="22" width="32" height="18" rx="9" fill="#1d0d33"/><circle class="oeil" cx="25" cy="31" r="4" fill="#7cf5ea"/><circle class="oeil" cx="39" cy="31" r="4" fill="#7cf5ea"/>' +
    '<rect x="24" y="44" width="16" height="3" rx="1.5" fill="#1a8f84"/><rect x="5" y="27" width="6" height="12" rx="3" fill="#1a8f84"/><rect x="53" y="27" width="6" height="12" rx="3" fill="#1a8f84"/></svg>';
  const joueur = (id, nom, av) => '<div class="bm-j" id="' + id + '"><div class="bm-bulle bm-dit"></div><span class="bm-av">' + av + '</span><span class="bm-nom">' + nom + '</span><span class="bm-vies"></span></div>';

  function ecran() {
    const moi = C.moi(), sk = C.skin ? C.skin() : "", av = sk ? '<img src="' + sk + '" alt="">' : '<b>' + C.esc(((moi && moi.name) || "T").slice(0, 1)) + "</b>";
    // 05/12 (v5) : une rangée en 3 colonnes mesurées — joueur | table | joueur — rien ne déborde ; la bulle du mot tient dans sa colonne
    C.corps.innerHTML = '<div class="bm-arene" id="bmArene"><div class="bm-rayons" aria-hidden="true"></div><div class="bm-rangee">' + joueur("bmAdv", "Ordinateur", ROBOT) +
      '<div class="bm-table" id="bmScene"><svg class="bm-anneau" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="47"/><circle class="v" id="bmAnneau" cx="50" cy="50" r="47" pathLength="100"/></svg>' +
      '<div class="bm-plateau"></div><div class="bm-fleche" id="bmFleche" aria-hidden="true"><i></i></div>' +
      '<div class="bm-bombe" id="bmBombe">' + BOMBE + '<b class="bm-syl" id="bmSyl">…</b><i class="bm-etin"></i></div><b class="bm-chrono" id="bmChrono"></b></div>' +
      joueur("bmMoi", moi ? C.esc(moi.name) : "Toi", av) + "</div>" +
      '<div class="bm-joues" id="bmJoues" aria-label="Mots déjà joués sur cette syllabe"></div></div>' +
      '<p class="bm-msg" id="bmMsg" aria-live="polite"></p><div class="bm-saisie" id="bmSaisie"></div>' +
      '<div class="bm-clavier" id="bmClavier">' + LIGNES.map(li => "<div>" + [...li].map(k => k === "<" ? '<button class="k large" type="button" data-k="Backspace" aria-label="Effacer"><svg viewBox="0 0 24 24"><path d="M9 5h11v14H9l-6-7z"/><path d="m12 9 5 6m0-6-5 6"/></svg></button>' : k === ">" ? '<button class="k large ok-k" type="button" data-k="Enter">Valider</button>' : '<button class="k" type="button" data-k="' + k + '">' + k + "</button>").join("") + "</div>").join("") + "</div>";
    $$(".bm-clavier .k").forEach(b => b.addEventListener("pointerdown", e => { e.preventDefault(); touche(b.dataset.k); }));
  }
  function clavierPhysique(e) { if (!C || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key.length === 1 ? e.key.toUpperCase() : e.key; if (/^[A-Z]$/.test(k) || k === "Backspace" || k === "Enter") { e.preventDefault(); touche(k); } }
  function peintVies() { [["#bmMoi", P.vies[0]], ["#bmAdv", P.vies[1]]].forEach(([s, n]) => { $(s + " .bm-vies").innerHTML = Array.from({ length: VIES }, (_, i) => '<i class="' + (i < n ? "" : "perdu") + '">' + RT.icone("coeur") + "</i>").join(""); }); }
  const bulle = (sel, m) => { const e = $(sel + " .bm-dit"); e.style.setProperty("--n", Math.max(6, m.length)); e.innerHTML = marque(m); };
  const marque = (m, cl) => { const i = syl && m.includes(syl) ? m.indexOf(syl) : -1; return [...m].map((l, k) => '<span class="' + (i >= 0 && k >= i && k < i + syl.length ? "dans" : "") + (cl ? " " + cl : "") + '">' + l + "</span>").join(""); };
  function peintSaisie() { $("#bmSaisie").innerHTML = saisie ? marque(saisie) : '<span class="vide">' + (P && P.tour === 0 && phase === "jeu" ? "À toi" + C.N + "!" : "…") + "</span>"; }
  // 05/12 : les mots déjà joués sur la syllabe restent affichés (et ne peuvent plus servir) ; couleur de celui qui l'a joué
  function peintJoues() { const e = $("#bmJoues"); e.innerHTML = P.joues.length ? '<small>Déjà joués</small>' + P.joues.slice(-6).map(x => '<span class="' + (x.qui === 0 ? "moi" : "adv") + '">' + marque(x.m) + "</span>").join("") : ""; e.scrollLeft = e.scrollWidth; }
  function peintTour() {
    const a = $("#bmArene"); a.classList.toggle("tour-moi", P.tour === 0); a.classList.toggle("tour-adv", P.tour === 1);
    $("#bmClavier").classList.toggle("off", P.tour !== 0);
  }
  function touche(k) {
    if (phase !== "jeu" || P.tour !== 0 || envoi) return;
    if (k === "Backspace") { saisie = saisie.slice(0, -1); if (C.SONS.retour) C.SONS.retour(); }
    else if (k === "Enter") return valide();
    else if (/^[A-Z]$/.test(k) && saisie.length < 20) { saisie += k; if (C.SONS.touche) C.SONS.touche(); }
    peintSaisie();
    if (P.multi) { clearTimeout(M.tapeT); M.tapeT = setTimeout(() => RT.api("pt", { op: "tape", code: M.code, rep: saisie }).catch(() => {}), 120); }   // l'adversaire voit le mot s'écrire
  }
  // ---------- déroulé ----------
  async function manche(qui) {
    phase = "attente"; P.tour = qui; P.echanges = 0; saisie = ""; P.joues = []; peintJoues(); $("#bmMoi .bm-dit").innerHTML = ""; $("#bmAdv .bm-dit").innerHTML = "";
    let r; try { r = await C.api("bombe", { op: "syl", niv: P.niv, deja: P.syls.slice(-30) }); } catch (e) { $("#bmMsg").textContent = e.message; return; }
    if (!C) return; syl = r.syl; P.syls.push(syl); $("#bmSyl").textContent = syl;
    const b = $("#bmBombe"); b.className = "bm-bombe"; void b.offsetWidth; b.classList.add("arrive");
    $("#bmMsg").innerHTML = "Nouvelle syllabe : <b>" + syl + "</b>"; setTimeout(() => C && tour(qui), reduit ? 100 : 900);
  }
  function tour(qui) {
    P.tour = qui; saisie = ""; peintSaisie(); peintTour();
    duree = BASE[P.niv] || 30;   // 05/12 : 30 s pour chacun, à chaque tour
    t0 = performance.now(); ticProchain = 0; phase = "jeu";
    $("#bmMsg").innerHTML = qui === 0 ? "À toi : un mot avec <b>" + syl + "</b>" : "L'ordinateur cherche…";
    if (qui === 1) botJoue();
  }
  async function botJoue() {
    const cfg = BOT[P.niv] || BOT.normal, rate = cfg.rate + Math.floor(P.echanges / 2) * 0.07, delai = hasard(cfg.t[0], cfg.t[1]) * 1000, id = ++botT;
    let mot = ""; try { mot = (await C.api("bombe", { op: "bot", syl, niv: P.niv, deja: P.utilises })).mot || ""; } catch (e) {}
    if (Math.random() < rate) mot = "";
    if (!mot) { setTimeout(() => { if (C && id === botT && phase === "jeu" && P.tour === 1) { $("#bmMsg").textContent = "L'ordinateur sèche…"; setTimeout(() => { if (C && id === botT && phase === "jeu" && P.tour === 1) explose(); }, 1500); } }, hasard(8, 16) * 1000); return; }   // il abandonne avant la fin du chrono : pas d'attente interminable
    setTimeout(async () => {
      if (!C || id !== botT || phase !== "jeu" || P.tour !== 1) return;
      if (!mot || (performance.now() - t0) / 1000 >= duree) return;
      const dit = $("#bmAdv .bm-dit");   // il « tape » son mot lettre par lettre
      for (let i = 1; i <= mot.length; i++) { if (!C || id !== botT || phase !== "jeu") return; bulle("#bmAdv", mot.slice(0, i)); void dit; if (C.SONS.touche) C.SONS.touche(); await new Promise(r => setTimeout(r, reduit ? 0 : 90)); }
      if (!C || id !== botT || phase !== "jeu") return; passe(mot, 1);
    }, Math.min(delai, duree * 1000 - mot.length * 90 - 300));
  }
  async function valide() {
    const m = saisie; if (!m) return;
    if (m.length < 3) return refus("3 lettres au moins");
    if (!m.includes(syl)) return refus("Le mot doit contenir « " + syl + " »");
    if (P.utilises.includes(m)) return refus("Déjà joué dans cette partie");
    if (P.multi) { envoi = true; const r = await PARTIE.joue(0, m); envoi = false; if (C && r.faux) refus(r.raison || "Pas dans le dictionnaire"); return; }
    envoi = true; let r; try { r = await C.api("bombe", { op: "mot", mot: m, syl }); } catch (e) { r = { ok: false, raison: e.message }; } envoi = false;
    if (!C || phase !== "jeu" || P.tour !== 0) return;
    if (!r.ok) return refus(r.raison || "Pas dans le dictionnaire");
    bulle("#bmMoi", m); passe(m, 0);
  }
  function passe(m, qui) {
    P.utilises.push(m); P.echanges++; P.joues.push({ m, qui }); peintJoues();
    if (qui === 0) { P.mots++; const g = m.length + (m.length >= 8 ? 3 : 0); P.score += g; C.score(P.score); flotte("+" + g, "moi"); C.SONS.ok(); vibre(20); }
    else { if (C.SONS.pop) C.SONS.pop(2); }
    phase = "passe"; const b = $("#bmBombe"); b.className = "bm-bombe " + (qui === 0 ? "vers-adv" : "vers-moi");
    setTimeout(() => C && tour(1 - qui), reduit ? 100 : 420);
  }
  function refus(t) { $("#bmMsg").textContent = t; const s = $("#bmSaisie"); s.classList.remove("ko"); void s.offsetWidth; s.classList.add("ko"); if (C.SONS.faux) C.SONS.faux(); vibre(40); }
  function flotte(t, ou) { if (reduit) return; const e = document.createElement("b"); e.className = "bm-flotte " + ou; e.textContent = t; $("#bmScene").appendChild(e); e.animate([{ transform: "translate(-50%,0) scale(.6)", opacity: 0 }, { transform: "translate(-50%,-30px) scale(1.2)", opacity: 1, offset: 0.3 }, { transform: "translate(-50%,-70px)", opacity: 0 }], { duration: 900 }).onfinish = () => e.remove(); }
  function boum(qui) {
    phase = "boum"; vibre(qui === 0 ? [140, 50, 220] : [60]); if (C.SONS.bombe) C.SONS.bombe();
    const a = $("#bmArene"), b = $("#bmBombe"); b.className = "bm-bombe boum"; a.classList.remove("secoue", "flash"); void a.offsetWidth; a.classList.add("secoue", "flash");
    $(qui === 0 ? "#bmMoi" : "#bmAdv").classList.add("touche"); setTimeout(() => C && $(qui === 0 ? "#bmMoi" : "#bmAdv").classList.remove("touche"), 900);
  }
  async function explose() {
    const qui = P.tour; botT++; P.vies[qui]--; peintVies(); boum(qui);
    let ex = ""; if (qui === 0) { try { ex = (await C.api("bombe", { op: "ex", syl })).ex || ""; } catch (e) {} }
    if (!C) return; $("#bmMsg").innerHTML = (qui === 0 ? "Boum" + C.N + "! Tu perds un cœur." + (ex ? " Il y avait par exemple <b>" + C.esc(ex) + "</b>." : "") : "Boum" + C.N + "! L'ordinateur perd un cœur.");
    if (P.vies[0] <= 0 || P.vies[1] <= 0) return setTimeout(fin, 1800);
    setTimeout(() => C && manche(qui), 2000);   // celui qui a perdu le cœur commence la syllabe suivante
  }
  async function fin() {
    phase = "fini"; P.fini = true; const gagne = P.vies[0] > 0; if (gagne) P.score += 20; C.score(P.score);
    let txt = (gagne ? "Tu as eu le dernier mot" + C.N + "!" : "L'ordinateur a gagné cette fois.") + "<br>" + P.mots + " mot" + (P.mots > 1 ? "s" : "") + " trouvé" + (P.mots > 1 ? "s" : "") + (gagne ? " · +20 de victoire" : "");
    try { if (P.gid) { const r = await C.api("act", { op: "fin", jeu: "bombe", gid: P.gid, score: P.score }); if (r.gain > 0) txt += "<br><b>+" + RT.nb(r.gain) + C.N + "pts</b> au classement"; else if (r.plafond) txt += "<br>Plafond du jour atteint pour ce jeu."; txt += "<br>" + RT.finMed(r); } } catch (e) {}
    const best = P.utilises.filter((_, i) => true).sort((a, b) => b.length - a.length)[0];
    C.fin({ titre: gagne ? "Victoire" + C.N + "!" : "Perdu", score: P.score, texte: txt, bon: gagne, niv: P.niv, detail: best ? '<div class="mg-bilan"><span class="ok">' + C.esc(best) + "</span></div>" : "" });
  }
  function boucle(now) {
    raf = requestAnimationFrame(boucle); if (!C || !$("#bmBombe")) return cancelAnimationFrame(raf);
    if (phase !== "jeu") return;
    const e = (now - t0) / 1000, reste = Math.max(0, duree - e), k = Math.min(1, e / duree);
    const ch = $("#bmChrono"), txt = reste < 10 ? reste.toFixed(1).replace(".", ",") : String(Math.ceil(reste)); if (ch.textContent !== txt) ch.textContent = txt;
    $("#bmArene").style.setProperty("--k", k.toFixed(3)); $("#bmAnneau").style.strokeDashoffset = (k * 100).toFixed(2);
    $("#bmArene").classList.toggle("urgence", reste <= 3);
    if (now >= ticProchain) { ticProchain = now + (900 - 720 * k); if (C.SONS.tic) C.SONS.tic(k); if (reste <= 3 && P.tour === 0) vibre(15); }
    if (reste <= 0) { if (P.multi) phase = "attente"; else explose(); }   // à deux joueurs, c'est le serveur qui fait exploser la bombe
  }
  // ---------- 05/12 : contre un joueur du salon — le serveur mène la partie (syllabe, tour, chrono, cœurs) ; ici, on l'affiche
  let M = null;   // { code, adv, nMots, nExplo }
  function multi(v) {
    if (!C || !P || !v.vies) return; const me = (C.moi() || {}).name, adv = v.joueurs.find(j => j.name !== me) || {};
    if (M.adv !== adv.name) { M.adv = adv.name; $("#bmAdv .bm-av").innerHTML = RT.av(adv.name, adv.skin, 64); $("#bmAdv .bm-nom").textContent = adv.name || ""; C.sous(({ facile: "Facile", normal: "Normal", difficile: "Difficile" }[v.niv] || "") + " · contre " + adv.name); }
    P.vies = [v.vies[me] ?? VIES, v.vies[adv.name] ?? VIES]; peintVies();
    if (v.syl && v.syl !== syl) {   // nouvelle syllabe
      syl = v.syl; $("#bmSyl").textContent = syl; saisie = ""; $("#bmMoi .bm-dit").innerHTML = ""; $("#bmAdv .bm-dit").innerHTML = "";
      const b = $("#bmBombe"); b.className = "bm-bombe"; void b.offsetWidth; b.classList.add("arrive");
    }
    P.joues = (v.joues || []).map(x => ({ m: x.m, qui: x.q === me ? 0 : 1 }));
    if (v.nMots > M.nMots) {   // un mot vient d'être joué : bulle, bombe passée à l'autre
      const d = P.joues[P.joues.length - 1]; M.nMots = v.nMots;
      if (d) { P.utilises.push(d.m); bulle(d.qui === 0 ? "#bmMoi" : "#bmAdv", d.m); const b = $("#bmBombe"); b.className = "bm-bombe " + (d.qui === 0 ? "vers-adv" : "vers-moi");
        if (d.qui === 0) { P.mots++; C.score(P.mots); flotte("+1", "moi"); C.SONS.ok(); vibre(20); } else if (C.SONS.pop) C.SONS.pop(2); }
    }
    peintJoues();
    if (v.nExplo > M.nExplo) { M.nExplo = v.nExplo; if (v.explo) { const q = v.explo.qui === me ? 0 : 1; boum(q); $("#bmMsg").innerHTML = q === 0 ? "Boum" + C.N + "! Tu perds un cœur." + (v.explo.ex ? " Il y avait par exemple <b>" + C.esc(v.explo.ex) + "</b>." : "") : "Boum" + C.N + "! " + C.esc(adv.name) + " perd un cœur."; } }
    if (v.tour) {
      const qui = v.tour === me ? 0 : 1, neuf = P.tour !== qui || phase !== "jeu"; P.tour = qui; duree = v.duree / 1000; t0 = performance.now() - (v.duree - v.reste);
      if (neuf) { phase = "jeu"; ticProchain = 0; saisie = ""; peintSaisie(); peintTour(); $("#bmMsg").innerHTML = qui === 0 ? "À toi : un mot avec <b>" + syl + "</b>" : C.esc(adv.name) + " cherche…"; }
      if (qui === 1 && v.tape && v.tape.n === adv.name) bulle("#bmAdv", v.tape.t);
    }
  }
  J.bm = {
    ouvre(ctx, opts) {
      C = ctx; ecran(); addEventListener("keydown", clavierPhysique);
      if (opts.partie) {
        P = { multi: true, niv: "normal", vies: [VIES, VIES], score: 0, mots: 0, utilises: [], syls: [], tour: -1, echanges: 0, joues: [] }; M = { code: opts.partie, adv: null, nMots: 0, nExplo: 0 };
        $("#bmAdv .bm-nom").textContent = ""; ctx.sous("contre un joueur du salon"); peintVies(); peintSaisie(); $("#bmClavier").classList.add("off");
        cancelAnimationFrame(raf); raf = requestAnimationFrame(boucle);
        PARTIE.ouvre(opts.partie, { ou: "bm", libre: multi, demarre: multi, fin() { phase = "fini"; if (P) P.fini = true; }, accueil: () => ctx.accueil() });
        return;
      }
      const niv = opts.niv || "normal"; P = { niv, vies: [VIES, VIES], score: 0, mots: 0, utilises: [], syls: [], gid: null, tour: 0, echanges: 0, joues: [] };
      if (ctx.moi()) ctx.api("act", { op: "start", jeu: "bombe", niv }).then(r => { P.gid = r.gid; }).catch(() => {});
      ctx.sous(({ facile: "Facile", normal: "Normal", difficile: "Difficile" }[niv] || "") + " · contre l'ordinateur"); peintVies(); peintSaisie();
      cancelAnimationFrame(raf); raf = requestAnimationFrame(boucle);
      const qui = Math.random() < 0.5 ? 0 : 1; $("#bmMsg").innerHTML = qui === 0 ? "C'est toi qui commences" + C.N + "!" : "L'ordinateur commence.";
      setTimeout(() => C && manche(qui), 1200);
    },
    enCours: () => !!(P && !P.fini),
    pause(on) { if (!P || P.multi) return; if (on && phase === "jeu") { P.pauseA = performance.now(); phase = "pause"; } else if (!on && phase === "pause") { t0 += performance.now() - P.pauseA; ticProchain = 0; phase = "jeu"; } },
    quitte() { cancelAnimationFrame(raf); botT++; if (M) clearTimeout(M.tapeT); M = null; removeEventListener("keydown", clavierPhysique); phase = "fini"; C = null; P = null; },
  };
})();
