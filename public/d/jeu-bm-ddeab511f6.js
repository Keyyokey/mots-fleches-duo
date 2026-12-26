/* Bombe à mots (05/12, v2) : toujours à deux — contre l'ordinateur ou contre un joueur du salon (partie menée par le serveur, appli_rt.js).
   Une syllabe est posée sur la bombe ; à tour de rôle, chacun doit donner un mot qui la contient (dictionnaire de Mot libre,
   jamais un mot déjà joué). Chacun a SON chrono (20 s en Facile, 17 en Normal, 14 en Difficile), bien visible, remis à neuf à chaque tour : personne n'est avantagé.
   Les mots déjà joués sur la syllabe restent affichés : ils ne peuvent plus servir.
   Chrono à zéro ou mot raté : la bombe explose sur celui qui la tient, il perd un cœur ; nouvelle syllabe, il commence.
   3 cœurs chacun ; le dernier debout gagne. Facile : syllabes de 2 lettres ; Normal : 3 lettres ; Difficile : 3 lettres rares (l'ordinateur est aussi plus fort). */
(function () {
  "use strict";
  const J = (window.JEUX_APPLI = window.JEUX_APPLI || {});
  const LIGNES = ["AZERTYUIOP", "QSDFGHJKLM", ">WXCVBN<"], BASE = { facile: 20, normal: 17, difficile: 14 }, VIES = 3;
  // 19/12 (Juvenal : « ergonomie et gaming ») : bonus alphabet, comme dans BombParty — chaque lettre de tes mots se colore sur le clavier ;
  // les 21 lettres utilisées (sans K, W, X, Y, Z) = +1 cœur (jusqu'à 3), sinon +10 points ; puis l'alphabet repart de zéro
  const ALPHA = "ABCDEFGHIJLMNOPQRSTUV";
  // 26/12 : l'ordinateur joue comme quelqu'un — temps de réflexion plus variés, il hésite (hes : commence un mot puis efface) et trouve parfois à la dernière seconde (der)
  const BOT = { facile: { rate: 0.2, t: [3, 8], hes: 0.3, der: 0.12 }, normal: { rate: 0.09, t: [2, 6], hes: 0.22, der: 0.1 }, difficile: { rate: 0.03, t: [1.2, 4], hes: 0.12, der: 0.06 } };
  let reduit = matchMedia("(prefers-reduced-motion: reduce)").matches;   // 19/12 : aussi « Mouvements réduits » du Confort de jeu (relu à chaque partie)
  const calme = () => matchMedia("(prefers-reduced-motion: reduce)").matches || !!(window.MP_CF && MP_CF("calme"));
  let chute = null, C = null, P = null, raf = 0, phase = "attente", saisie = "", syl = "", t0 = 0, duree = 10, ticProchain = 0, envoi = false, botT = 0;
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
    '<path d="M58 92 A48 48 0 0 1 92 62" stroke="#fff" stroke-width="9" stroke-linecap="round" fill="none" opacity=".28"/>' +
    '<g class="bm-face">' +
    '<g class="f f-calme"><g class="oe"><ellipse cx="78" cy="108" rx="13" ry="15" fill="#fff"/><ellipse cx="122" cy="108" rx="13" ry="15" fill="#fff"/><g class="pup"><circle cx="80" cy="111" r="7" fill="#1d0d33"/><circle cx="124" cy="111" r="7" fill="#1d0d33"/><circle cx="83" cy="107" r="2.5" fill="#fff"/><circle cx="127" cy="107" r="2.5" fill="#fff"/></g></g>' +
    '<ellipse cx="62" cy="130" rx="9" ry="5" fill="#ff6b9e" opacity=".55"/><ellipse cx="138" cy="130" rx="9" ry="5" fill="#ff6b9e" opacity=".55"/><path d="M88 138 Q100 148 112 138" stroke="#1d0d33" stroke-width="5" fill="none" stroke-linecap="round"/></g>' +
    '<g class="f f-inquiet"><g class="oe"><ellipse cx="78" cy="110" rx="14" ry="16" fill="#fff"/><ellipse cx="122" cy="110" rx="14" ry="16" fill="#fff"/><g class="pup"><circle cx="79" cy="114" r="6" fill="#1d0d33"/><circle cx="121" cy="114" r="6" fill="#1d0d33"/></g></g>' +
    '<path d="M62 96 L90 86 M138 96 L110 86" stroke="#1d0d33" stroke-width="6" stroke-linecap="round"/><path d="M84 142 Q92 136 100 142 T116 142" stroke="#1d0d33" stroke-width="5" fill="none" stroke-linecap="round"/><path class="goutte" d="M152 92 q8 12 0 18 q-8 -6 0 -18z" fill="#7cf5ea"/></g>' +
    '<g class="f f-panique"><circle cx="76" cy="106" r="19" fill="#fff"/><circle cx="124" cy="106" r="19" fill="#fff"/><g class="pup"><circle cx="76" cy="106" r="4" fill="#1d0d33"/><circle cx="124" cy="106" r="4" fill="#1d0d33"/></g>' +
    '<path d="M56 80 L90 72 M144 80 L110 72" stroke="#1d0d33" stroke-width="6" stroke-linecap="round"/><ellipse cx="100" cy="145" rx="12" ry="15" fill="#1d0d33"/><ellipse cx="100" cy="151" rx="7" ry="5" fill="#ff6b6b"/>' +
    '<path class="goutte" d="M150 86 q9 13 0 20 q-9 -7 0 -20z" fill="#7cf5ea"/><path class="goutte g2" d="M46 96 q7 10 0 16 q-7 -6 0 -16z" fill="#7cf5ea"/></g>' +
    '<g class="f f-soulage"><path d="M66 110 Q78 98 90 110 M110 110 Q122 98 134 110" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round"/><ellipse cx="62" cy="128" rx="9" ry="5" fill="#ff6b9e" opacity=".55"/><ellipse cx="138" cy="128" rx="9" ry="5" fill="#ff6b9e" opacity=".55"/>' +
    '<path d="M84 134 Q100 156 116 134 Z" fill="#1d0d33"/><path d="M90 140 Q100 150 110 140" fill="#ff6b6b"/></g></g></svg>';
  const ROBOT = '<svg viewBox="0 0 64 64" aria-hidden="true"><line x1="32" y1="6" x2="32" y2="14" stroke="#ffd23f" stroke-width="3" stroke-linecap="round"/><circle cx="32" cy="6" r="4" fill="#ff6b6b"/>' +
    '<rect x="10" y="14" width="44" height="38" rx="14" fill="#2ec4b6"/><rect x="16" y="22" width="32" height="18" rx="9" fill="#1d0d33"/><circle class="oeil" cx="25" cy="31" r="4" fill="#7cf5ea"/><circle class="oeil" cx="39" cy="31" r="4" fill="#7cf5ea"/>' +
    '<rect x="24" y="44" width="16" height="3" rx="1.5" fill="#1a8f84"/><rect x="5" y="27" width="6" height="12" rx="3" fill="#1a8f84"/><rect x="53" y="27" width="6" height="12" rx="3" fill="#1a8f84"/></svg>';
  const joueur = (id, nom, av) => '<div class="bm-j" id="' + id + '"><div class="bm-bulle bm-dit"></div><span class="bm-av">' + av + '</span><span class="bm-nom">' + nom + '</span><span class="bm-vies"></span></div>';

  function ecran() {
    const moi = C.moi(), sk = C.skin ? C.skin() : "", av = sk ? '<img src="' + sk + '" alt="">' : '<b>' + C.esc(((moi && moi.name) || "T").slice(0, 1)) + "</b>";
    // 05/12 (v5) : une rangée en 3 colonnes mesurées — joueur | table | joueur — rien ne déborde ; la bulle du mot tient dans sa colonne
    C.corps.innerHTML = '<div class="bm-arene" id="bmArene"><div class="bm-rayons" aria-hidden="true"></div><div class="bm-pancarte" id="bmPancarte" aria-live="polite"><small>Un mot avec</small><b class="bm-syl" id="bmSyl">…</b></div><div class="bm-rangee">' + joueur("bmAdv", "Ordinateur", ROBOT) +
      '<div class="bm-table" id="bmScene"><svg class="bm-anneau" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="47"/><circle class="v" id="bmAnneau" cx="50" cy="50" r="47" pathLength="100"/></svg>' +
      '<div class="bm-plateau"></div><div class="bm-fleche" id="bmFleche" aria-hidden="true"><i></i></div>' +
      '<div class="bm-bombe" id="bmBombe" data-h="calme">' + BOMBE + '<i class="bm-etin"></i></div><b class="bm-chrono" id="bmChrono"></b></div>' +
      joueur("bmMoi", moi ? C.esc(moi.name) : "Toi", av) + "</div>" +
      '<div class="bm-joues" id="bmJoues" aria-label="Mots déjà joués sur cette syllabe"></div></div>' +
      '<p class="bm-msg" id="bmMsg" aria-live="polite"></p><div class="bm-saisie" id="bmSaisie"></div>' +
      '<div class="bm-clavier" id="bmClavier">' + LIGNES.map(li => "<div>" + [...li].map(k => k === "<" ? '<button class="k large" type="button" data-k="Backspace" aria-label="Effacer"><svg viewBox="0 0 24 24"><path d="M9 5h11v14H9l-6-7z"/><path d="m12 9 5 6m0-6-5 6"/></svg></button>' : k === ">" ? '<button class="k large ok-k" type="button" data-k="Enter">Valider</button>' : '<button class="k" type="button" data-k="' + k + '">' + k + "</button>").join("") + "</div>").join("") + "</div>";
    // 19/12 (pistes de ChatGPT) : la touche grossit un instant au toucher ; Effacer gardé appuyé efface en continu (après 400 ms, toutes les 90 ms)
    let rep = 0; const stop = () => { clearTimeout(rep); clearInterval(rep); rep = 0; };
    $$(".bm-clavier .k").forEach(b => { b.addEventListener("pointerdown", e => { e.preventDefault(); touche(b.dataset.k); b.classList.remove("presse"); void b.offsetWidth; b.classList.add("presse");
      if (b.dataset.k === "Backspace") { stop(); rep = setTimeout(() => { rep = setInterval(() => { if (!saisie) return stop(); touche("Backspace"); }, 90); }, 400); } });
      ["pointerup", "pointercancel", "pointerleave"].forEach(ev => b.addEventListener(ev, stop)); });
  }
  function clavierPhysique(e) { if (!C || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key.length === 1 ? e.key.toUpperCase() : e.key; if (/^[A-Z]$/.test(k) || k === "Backspace" || k === "Enter") { e.preventDefault(); touche(k); } }
  function peintVies() { [["#bmMoi", P.vies[0]], ["#bmAdv", P.vies[1]]].forEach(([s, n]) => { $(s + " .bm-vies").innerHTML = Array.from({ length: VIES }, (_, i) => '<i class="' + (i < n ? "" : "perdu") + '">' + RT.icone("coeur") + "</i>").join(""); }); }
  const bulle = (sel, m) => { const e = $(sel + " .bm-dit"); e.style.setProperty("--n", Math.max(6, m.length)); e.innerHTML = marque(m); };
  const marque = (m, cl) => { const i = syl && m.includes(syl) ? m.indexOf(syl) : -1; return [...m].map((l, k) => '<span class="' + (i >= 0 && k >= i && k < i + syl.length ? "dans" : "") + (cl ? " " + cl : "") + '">' + l + "</span>").join(""); };
  function peintSaisie() { $("#bmSaisie").style.setProperty("--n", Math.max(8, saisie.length)); $("#bmSaisie").innerHTML = saisie ? marque(saisie) : '<span class="vide">' + (P && P.tour === 0 && phase === "jeu" ? "À toi" + C.N + "!" : "…") + "</span>"; }
  // 05/12 : les mots déjà joués sur la syllabe restent affichés (et ne peuvent plus servir) ; couleur de celui qui l'a joué
  function peintJoues() { const e = $("#bmJoues"); e.innerHTML = P.joues.length ? '<small>Déjà joués</small>' + P.joues.slice(-6).map(x => '<span class="' + (x.qui === 0 ? "moi" : "adv") + '">' + marque(x.m) + "</span>").join("") : ""; e.scrollLeft = e.scrollWidth; }
  // 19/12 soir (Juvenal : « j'aime pas les surlignages sur les lettres, ça n'a rien de fonctionnel ») : plus aucune marque sur les touches ;
  // la progression du bonus alphabet reste dans la ligne de message (« Alphabet 10/21 »)
  function peintAlpha() {}
  const alphaTxt = () => { const n = ((P && P.alpha && P.alpha[0]) || "").length; return n ? '<span class="bm-alpha">Alphabet ' + n + "/" + ALPHA.length + "</span>" : ""; };
  // ajoute les lettres d'un mot ; alphabet complet → renvoie vrai et repart de zéro
  function alphaAjoute(qui, m) { let a = P.alpha[qui]; for (const l of m) if (ALPHA.includes(l) && !a.includes(l)) a += l; if (a.length >= ALPHA.length) { P.alpha[qui] = ""; return true; } P.alpha[qui] = a; return false; }
  function bonusAlpha(qui, coeur) {   // fête : cœur qui apparaît (ou points), message
    flotte(coeur ? "Alphabet complet" + C.N + "! +1 cœur" : "Alphabet complet" + C.N + "! +10", qui === 0 ? "moi bonus" : "adv bonus"); if (C.SONS.victoire && qui === 0) C.SONS.ding ? C.SONS.ding() : 0; vibre(qui === 0 ? [30, 40, 30] : 0);
    const e = $((qui === 0 ? "#bmMoi" : "#bmAdv") + " .bm-vies"); if (e) { e.classList.remove("gagne"); void e.offsetWidth; e.classList.add("gagne"); }
  }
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
    if (P.multi) { clearTimeout(M.tapeT); M.tapeT = setTimeout(() => (PARTIE.envoie ? PARTIE.envoie({ op: "tape", code: M.code, rep: saisie }) : RT.api("pt", { op: "tape", code: M.code, rep: saisie })).catch(() => {}), 60); }   // l'adversaire voit le mot s'écrire
  }
  // ---------- déroulé ----------
  async function manche(qui) {
    phase = "attente"; P.tour = qui; P.echanges = 0; saisie = ""; P.joues = []; peintJoues(); $("#bmMoi .bm-dit").innerHTML = ""; $("#bmAdv .bm-dit").innerHTML = "";
    // 12/12 (Juvenal : « les mêmes syllabes reviennent ») : les syllabes des dernières parties sont évitées aussi
    const cle = "mp-bm-vus-" + P.niv; let vus = []; try { vus = JSON.parse(localStorage.getItem(cle) || "[]"); } catch (e) {}
    let r; try { r = await C.api("bombe", { op: "syl", niv: P.niv, deja: vus.concat(P.syls).slice(-120) }); } catch (e) { $("#bmMsg").textContent = e.message; return; }
    if (!C) return; syl = r.syl; P.syls.push(syl); try { localStorage.setItem(cle, JSON.stringify(vus.filter(x => x !== syl).concat(syl).slice(-120))); } catch (e) {} $("#bmSyl").textContent = syl; montre(); pancarte(); humeur("calme", 1);
    $("#bmMsg").innerHTML = "Nouvelle syllabe : <b>" + syl + "</b>"; setTimeout(() => C && tour(qui), reduit ? 100 : 900);
  }
  function tour(qui) {
    P.tour = qui; saisie = ""; peintSaisie(); peintTour(); bombeVisible();
    chute = null; duree = (BASE[P.niv] || 20) * (window.MP_CF && MP_CF("temps") ? 1.25 : 1);   // 19/12 : « Plus de temps » (solo contre l'ordinateur)   // 06/12 (Juvenal) : même temps pour chacun, à chaque tour ; 12/12 : 20 s en Facile, 17 en Normal, 14 en Difficile
    t0 = performance.now(); ticProchain = 0; phase = "jeu";
    $("#bmMsg").innerHTML = qui === 0 ? "À toi" + C.N + "!" + alphaTxt() : "L'ordinateur cherche…";   // 19/12 : la syllabe est déjà sur la pancarte, plus répétée ici
    pense("#bmAdv", qui === 1); if (qui === 1) botJoue();
  }
  async function botJoue() {
    const cfg = BOT[P.niv] || BOT.normal, rate = cfg.rate + Math.floor(P.echanges / 2) * 0.07, id = ++botT, der = Math.random() < cfg.der, delai = der ? 1e9 : hasard(cfg.t[0], cfg.t[1]) * 1000;
    let mot = ""; try { mot = (await C.api("bombe", { op: "bot", syl, niv: P.niv, deja: P.utilises })).mot || ""; } catch (e) {}
    if (Math.random() < rate) mot = "";
    if (!mot) { setTimeout(() => { if (C && id === botT && phase === "jeu" && P.tour === 1) { $("#bmMsg").textContent = "L'ordinateur sèche…"; chute = { t: performance.now(), e: (performance.now() - t0) / 1000 }; } }, hasard(8, 16) * 1000); return; }   // 06/12 : il abandonne avant la fin, mais le chrono file jusqu'à zéro avant l'explosion (plus de « boum » avec du temps affiché)
    setTimeout(async () => {
      if (!C || id !== botT || phase !== "jeu" || P.tour !== 1) return;
      if (!mot || (performance.now() - t0) / 1000 >= duree) return;
      const dit = $("#bmAdv .bm-dit"); pense("#bmAdv", false);   // il « tape » son mot lettre par lettre, sans bruit (17/12, Juvenal : la rafale de clics sonnait comme un buzzer)
      const vif = () => C && id === botT && phase === "jeu", att = ms => new Promise(r => setTimeout(r, reduit ? 0 : ms));
      if (!der && Math.random() < cfg.hes && duree - (performance.now() - t0) / 1000 > 5) {   // il se trompe de début, s'arrête, efface, réfléchit encore un peu
        const faux = P.utilises.length ? P.utilises[P.utilises.length - 1].slice(0, 3) : syl + "E"; for (let i = 1; i <= faux.length; i++) { if (!vif()) return; bulle("#bmAdv", faux.slice(0, i)); await att(130); }
        await att(500); for (let i = faux.length - 1; i >= 1; i--) { if (!vif()) return; bulle("#bmAdv", faux.slice(0, i)); await att(90); } if (!vif()) return; pense("#bmAdv", false); dit.innerHTML = ""; pense("#bmAdv", true); await att(hasard(500, 1200)); if (!vif()) return; pense("#bmAdv", false); }
      for (let i = 1; i <= mot.length; i++) { if (!vif()) return; bulle("#bmAdv", mot.slice(0, i)); await att(der ? 60 : hasard(60, 130)); }
      if (!C || id !== botT || phase !== "jeu") return; passe(mot, 1);
    }, Math.max(300, Math.min(delai, duree * 1000 - mot.length * (der ? 60 : 130) - (der ? 900 : 1500))));
  }
  async function valide() {
    const m = saisie; if (!m) return;
    if (m.length < 3) return refus("3 lettres au moins");
    if (!m.includes(syl)) return refus("Il manque " + syl);
    if (P.utilises.includes(m)) return refus("Déjà joué");
    if (P.multi) { envoi = true; const r = await PARTIE.joue(0, m); envoi = false; if (C && r.faux) refus(r.raison || "Pas dans le dictionnaire"); return; }
    envoi = true; let r; try { r = await C.api("bombe", { op: "mot", mot: m, syl, deja: P.utilises }); } catch (e) { r = { ok: false, raison: e.message }; } envoi = false;
    if (!C || phase !== "jeu" || P.tour !== 0) return;
    if (!r.ok) return refus(r.raison || "Pas dans le dictionnaire");
    bulle("#bmMoi", m); passe(m, 0);
  }
  function passe(m, qui) {
    P.utilises.push(m); P.echanges++; P.joues.push({ m, qui }); peintJoues();
    if (qui === 0) { (P.mesMots || (P.mesMots = [])).push(m); P.mots++; const g = m.length + (m.length >= 8 ? 3 : 0); P.score += g; C.score(P.score); flotte(longTxt(m) + "+" + g, "moi"); C.SONS.ok(); vibre(20); }
    else { if (C.SONS.pop) C.SONS.pop(2); }
    if (alphaAjoute(qui, m)) { const coeur = P.vies[qui] < VIES; if (coeur) { P.vies[qui]++; peintVies(); } else if (qui === 0) { P.score += 10; C.score(P.score); } setTimeout(() => C && bonusAlpha(qui, coeur), 450); }
    peintAlpha();
    phase = "passe"; $("#bmMsg").innerHTML = ""; lancer(qui); serie();   // 19/12 : plus de « À toi ! » pendant que la bombe part
    setTimeout(() => C && tour(1 - qui), reduit ? 100 : 560);
  }
  // 19/12 : un mot long est fêté (8 lettres et plus : « Mot long ! », 11 et plus : « Énorme ! »)
  const longTxt = m => m.length >= 11 ? "Énorme" + C.N + "! " : m.length >= 8 ? "Mot long" + C.N + "! " : "";
  function refus(t) { $("#bmMsg").textContent = t; const s = $("#bmSaisie"); s.classList.remove("ko"); void s.offsetWidth; s.classList.add("ko"); if (C.SONS.faux) C.SONS.faux(); vibre(40); }
  function flotte(t, ou) { if (reduit) return; const e = document.createElement("b"); e.className = "bm-flotte " + ou; const i = t.lastIndexOf("! "); if (i > 0) { const s = document.createElement("small"); s.textContent = t.slice(0, i + 1); e.append(s, t.slice(i + 2)); } else e.textContent = t; $("#bmScene").appendChild(e);   /* 19/12 : « Mot long ! » en petite ligne au-dessus des points */ e.animate([{ transform: "translate(-50%,0) scale(.6)", opacity: 0 }, { transform: "translate(-50%,-30px) scale(1.2)", opacity: 1, offset: 0.3 }, { transform: "translate(-50%,-70px)", opacity: 0 }], { duration: 900 }).onfinish = () => e.remove(); }

  // ---------- 05/12 (v6) : effets — passe en cloche avec traînée d'étincelles, mèche qui crépite, explosion en couches
  // (éclair, onde de choc, boule de feu, éclats, étincelles, fumée, « BOUM », cœur qui s'envole). Canvas + Web Animations, sans bibliothèque.
  const FX = { cv: null, x: null, p: [], raf: 0, w: 0, t: 0 };
  function fxPrep() {
    const a = $("#bmArene"); if (!a) return null; let cv = a.querySelector(".bm-fx");
    if (!cv) { cv = document.createElement("canvas"); cv.className = "bm-fx"; cv.setAttribute("aria-hidden", "true"); a.appendChild(cv); FX.w = 0; }
    const r = a.getBoundingClientRect(); FX.r = r;
    if (FX.cv !== cv || FX.w !== r.width || FX.h !== r.height) { const d = Math.min(2, devicePixelRatio || 1); cv.width = r.width * d; cv.height = r.height * d; FX.cv = cv; FX.x = cv.getContext("2d"); FX.x.setTransform(d, 0, 0, d, 0, 0); FX.w = r.width; FX.h = r.height; }
    return r;
  }
  const centre = (el, fx, fy) => { const r = el.getBoundingClientRect(), a = FX.r; return { x: r.left + r.width * (fx ?? 0.5) - a.left, y: r.top + r.height * (fy ?? 0.5) - a.top, w: r.width }; };
  const alea = (a, b) => a + Math.random() * (b - a), choix = l => l[Math.floor(Math.random() * l.length)];
  function emet(o) { if (reduit || !FX.x) return; o.v0 = o.vie; FX.p.push(o); if (!FX.raf) { FX.t = performance.now(); FX.raf = requestAnimationFrame(fxBoucle); } }
  function fxBoucle(t) {
    const g = FX.x; if (!C || !g || !FX.cv.isConnected) { FX.p = []; FX.raf = 0; return; }
    const dt = Math.min(0.05, (t - FX.t) / 1000); FX.t = t; g.clearRect(0, 0, FX.w, FX.h);
    FX.p = FX.p.filter(p => (p.vie -= dt) > 0 && (p.retard = (p.retard || 0) - dt, true));
    for (const p of FX.p) {
      if (p.retard > 0) { p.vie += dt; continue; }
      const k = 1 - p.vie / p.v0;   // 0 → 1 sur la vie de la particule
      p.vx *= p.frein || 1; p.vy = p.vy * (p.frein || 1) + (p.grav || 0) * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      g.globalAlpha = Math.max(0, p.alpha ?? 1 - k);
      if (p.t === "etin") { g.strokeStyle = p.c; g.lineWidth = p.l || 2.5; g.lineCap = "round"; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * 0.04, p.y - p.vy * 0.04); g.stroke(); }
      else if (p.t === "onde") { const r = p.r0 + (p.r1 - p.r0) * (1 - (1 - k) ** 3); g.strokeStyle = p.c; g.lineWidth = Math.max(0.5, p.l * (1 - k)); g.beginPath(); g.arc(p.x, p.y, r, 0, 7); g.stroke(); }
      else if (p.t === "feu") { const r = p.r * (0.6 + k * 0.9), gr = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r); gr.addColorStop(0, "#fff6c8"); gr.addColorStop(0.35, p.c); gr.addColorStop(1, "rgba(255,93,93,0)"); g.fillStyle = gr; g.beginPath(); g.arc(p.x, p.y, r, 0, 7); g.fill(); }
      else if (p.t === "fumee") { g.globalAlpha = 0.32 * Math.sin(Math.PI * k); g.fillStyle = p.c; g.beginPath(); g.arc(p.x, p.y, p.r * (0.5 + k), 0, 7); g.fill(); }
      else if (p.t === "eclat") { p.a += p.va * dt; g.globalAlpha = k < 0.7 ? 1 : (1 - k) / 0.3; g.fillStyle = p.c; g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.beginPath(); g.moveTo(-p.r, -p.r * 0.6); g.lineTo(p.r, -p.r * 0.3); g.lineTo(p.r * 0.4, p.r); g.lineTo(-p.r * 0.8, p.r * 0.5); g.closePath(); g.fill(); g.restore(); }
    }
    g.globalAlpha = 1; FX.raf = FX.p.length ? requestAnimationFrame(fxBoucle) : 0; if (!FX.raf) g.clearRect(0, 0, FX.w, FX.h);
  }
  const FEU = ["#ffd23f", "#ffa94d", "#ff8a3d", "#ff6b6b"];
  function gerbe(x, y, n, v0, v1, cols, opt) { for (let i = 0; i < n; i++) { const a = alea(0, Math.PI * 2), v = alea(v0, v1); emet(Object.assign({ t: "etin", x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vie: alea(0.35, 0.8), c: choix(cols), frein: 0.94, grav: 260, l: alea(1.6, 3.2) }, opt)); } }
  // la mèche crépite pendant le tour, de plus en plus fort quand le temps file
  function crepite(k) { if (reduit || Math.random() > 0.2 + 0.7 * k) return; const e = $("#bmBombe .bm-etin"); if (!e || !fxPrep()) return; const c = centre(e); gerbe(c.x, c.y, k > 0.8 ? 2 : 1, 40, 120 + 160 * k, FEU, { vie: alea(0.2, 0.45), l: 1.8 }); }
  // passe : la bombe part en cloche vers celui qui la reçoit, en tournant, traîne d'étincelles ; il la « rattrape » (son avatar sursaute), puis elle revient au centre
  function lancer(qui) {
    const b = $("#bmBombe"), dest = $(qui === 0 ? "#bmAdv .bm-av" : "#bmMoi .bm-av"); b.className = "bm-bombe"; humeur("soulage", 1300); if (!b.animate || reduit || !fxPrep() || !dest) return;
    const o = centre(b), d = centre(dest), dx = d.x - o.x, dy = d.y - o.y, s = Math.sign(dx) || 1;
    // 12/12 (Juvenal) : un vrai lancer — on recule pour prendre de l'élan, puis on s'en débarrasse d'un coup sec
    const an = b.animate([
      { transform: "none" },
      { transform: `translate(${-dx * 0.14}px,${-dy * 0.14 + 8}px) rotate(${-s * 28}deg) scale(1.08,.9)`, offset: 0.16, easing: "cubic-bezier(.5,0,.9,.4)" },
      { transform: "scale(1.15,.82)", offset: 0.24 },
      { transform: `translate(${dx * 0.5}px,${dy * 0.5 - 70}px) rotate(${s * 200}deg) scale(.72)`, offset: 0.45, easing: "ease-in" },
      { transform: `translate(${dx * 0.78}px,${dy * 0.78}px) rotate(${s * 330}deg) scale(.5)`, offset: 0.62 },
      { transform: `translate(${dx * 0.4}px,${dy * 0.4 - 30}px) rotate(${s * 360}deg) scale(.8)`, offset: 0.82 },
      { transform: "scale(1.12,.88)", offset: 0.93 }, { transform: "none" }], { duration: 860, easing: "cubic-bezier(.3,.7,.4,1)" });
    etat(qui === 0 ? "#bmMoi" : "#bmAdv", "ouf", 1100); setTimeout(() => C && etat(qui === 0 ? "#bmAdv" : "#bmMoi", "recoit", 600), 520);
    const t0 = performance.now(), trace = () => { if (!C || performance.now() - t0 > 600) return; if (!fxPrep()) return; const c = centre(b); gerbe(c.x, c.y, 2, 20, 90, FEU, { vie: alea(0.25, 0.5), grav: 60 }); requestAnimationFrame(trace); }; trace();
    setTimeout(() => { if (!C || !fxPrep()) return; const c = centre(dest); gerbe(c.x, c.y, 14, 120, 320, ["#fff3df", "#ffd23f", "#7cf5ea"]); dest.animate([{ transform: "scale(1)" }, { transform: "scale(1.3) rotate(-8deg)" }, { transform: "scale(1)" }], { duration: 380, easing: "ease-out" }); }, 560);
    an.onfinish = () => { if (b.isConnected && phase !== "boum") b.className = "bm-bombe arrive"; };
  }
  // 12/12 : émotions des joueurs — « ouf » (soulagé) pour celui qui vient de lancer, sursaut pour celui qui reçoit ;
  // celui qui tient la bombe tremble de plus en plus et transpire (CSS, selon --k)
  function etat(sel, cl, ms) { const e = $(sel); if (!e) return; e.classList.remove(cl); void e.offsetWidth; e.classList.add(cl); setTimeout(() => e.isConnected && e.classList.remove(cl), ms); }
  function pense(sel, on) { const e = $(sel + " .bm-dit"); if (!e) return; if (on) { if (!e.querySelector(".bm-pense")) e.innerHTML = '<span class="bm-pense" aria-label="Réfléchit"><i></i><i></i><i></i></span>'; } else if (e.querySelector(".bm-pense")) e.innerHTML = ""; }
  // un long échange sur la même syllabe : « Ça chauffe ! » avec une gerbe d'étincelles
  function serie() {
    const n = P.echanges; if (n < 4 || n % 2) return; const t = n >= 10 ? "Brûlant" : n >= 6 ? "Ça chauffe" : "Bel échange";
    flotte(t + C.N + "! ×" + n, "serie"); const b = $("#bmBombe"); if (window.FX && b) { const r = b.getBoundingClientRect(); window.FX.feu(r.left + r.width / 2, r.top + r.height * 0.35, n >= 8); }
  }
  // explosion en couches
  function eclate(qui) {
    const b = $("#bmBombe"); if (reduit || !fxPrep() || !b) return; const c = centre(b), w = c.w;
    emet({ t: "onde", x: c.x, y: c.y, r0: w * 0.3, r1: w * 1.9, l: 14, c: "#fff3df", vie: 0.55, vx: 0, vy: 0 });
    emet({ t: "onde", x: c.x, y: c.y, r0: w * 0.2, r1: w * 1.5, l: 9, c: "#ff8a3d", vie: 0.7, retard: 0.08, vx: 0, vy: 0 });
    for (let i = 0; i < 16; i++) { const a = alea(0, 7), v = alea(20, 140); emet({ t: "feu", x: c.x + Math.cos(a) * w * 0.12, y: c.y + Math.sin(a) * w * 0.12, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, r: alea(w * 0.14, w * 0.3), c: choix(FEU), vie: alea(0.45, 0.8), frein: 0.92 }); }
    gerbe(c.x, c.y, 46, 260, 720, ["#fff6c8", "#ffd23f", "#ffa94d", "#ff6b6b"], { vie: alea(0.5, 1), frein: 0.95, grav: 380 });
    for (let i = 0; i < 20; i++) { const a = alea(0, 7), v = alea(220, 560); emet({ t: "eclat", x: c.x, y: c.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 140, grav: 1100, frein: 0.985, a: alea(0, 7), va: alea(-14, 14), r: alea(3, 8), c: choix(["#3a2a5c", "#241640", "#55327a", "#e2b97a"]), vie: alea(0.8, 1.3) }); }
    for (let i = 0; i < 12; i++) { const a = alea(0, 7), v = alea(20, 70); emet({ t: "fumee", x: c.x, y: c.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, r: alea(w * 0.2, w * 0.4), c: choix(["#5c4a7a", "#463a5c", "#6b5a85"]), vie: alea(1.1, 1.8), retard: 0.15, frein: 0.97 }); }
    // « BOUM » façon bande dessinée
    const sc = $("#bmArene"), mot = document.createElement("div"); mot.style.left = c.x + "px"; mot.style.top = c.y + "px"; mot.style.width = Math.round(w * 1.5) + "px"; mot.className = "bm-boum-txt"; mot.setAttribute("aria-hidden", "true");
    mot.innerHTML = '<svg viewBox="0 0 200 120"><polygon points="100,4 118,32 152,14 146,46 196,44 160,66 190,96 146,88 140,118 112,94 84,116 78,86 30,104 52,70 6,58 48,44 34,12 76,30" fill="#ffd23f" stroke="#2b1442" stroke-width="6" stroke-linejoin="round"/></svg><b>BOUM</b>';
    sc.appendChild(mot); mot.animate([{ transform: "translate(-50%,-50%) scale(.2) rotate(-25deg)", opacity: 0 }, { transform: "translate(-50%,-50%) scale(1.25) rotate(6deg)", opacity: 1, offset: 0.25 }, { transform: "translate(-50%,-50%) scale(1) rotate(-3deg)", opacity: 1, offset: 0.7 }, { transform: "translate(-50%,-50%) scale(1.1)", opacity: 0 }], { duration: 1300, easing: "ease-out" }).onfinish = () => mot.remove();
    // le cœur perdu s'envole de chez le perdant
    const vies = $$((qui === 0 ? "#bmMoi" : "#bmAdv") + " .bm-vies i.perdu"), h = vies[0];
    if (h) { const r = h.getBoundingClientRect(), f = document.createElement("i"); f.className = "bm-coeur-vole"; f.innerHTML = RT.icone("coeur"); f.style.left = r.left + r.width / 2 + "px"; f.style.top = r.top + r.height / 2 + "px"; document.body.appendChild(f);
      f.animate([{ transform: "translate(-50%,-50%) scale(1)", opacity: 1 }, { transform: "translate(-50%,-50%) scale(2.2)", opacity: 1, offset: 0.25 }, { transform: "translate(-50%,-160%) scale(.6) rotate(25deg)", opacity: 0 }], { duration: 1100, easing: "ease-out" }).onfinish = () => f.remove(); }
  }
  // 05/12 (v7) : la bombe a un visage — tranquille, inquiète (10 s), panique (3 s), soulagée juste après une passe
  let humeurJusqua = 0;
  function humeur(h, ms) { const b = $("#bmBombe"); if (!b) return; const now = performance.now(); if (ms) humeurJusqua = now + ms; else if (now < humeurJusqua) return; if (b.dataset.h !== h) b.dataset.h = h; }
  // 06/12 : la bombe et la pancarte ne se montrent qu'avec la nouvelle syllabe (plus d'ancienne syllabe entrevue après une explosion)
  function montre() { const b = $("#bmBombe"), p = $("#bmPancarte"); if (!b) return; b.getAnimations().forEach(x => x.cancel()); b.className = "bm-bombe"; void b.offsetWidth; b.classList.add("arrive"); if (p) p.classList.remove("cache"); }
  // au début d'un tour, la bombe doit être visible : filet de sécurité si elle est restée « explosée »
  function bombeVisible() { const b = $("#bmBombe"); if (b && b.classList.contains("boum")) montre(); else { const p = $("#bmPancarte"); if (p) p.classList.remove("cache"); } }
  function pancarte() { const e = $("#bmPancarte"); if (!e || !e.animate || reduit) return; e.animate([{ transform: "scale(.6) rotate(-6deg)", opacity: 0 }, { transform: "scale(1.15) rotate(2deg)", opacity: 1, offset: 0.6 }, { transform: "none" }], { duration: 450, easing: "cubic-bezier(.3,1.5,.5,1)" }); }
  function boum(qui) {
    phase = "boum"; humeur("panique", 1); vibre(qui === 0 ? [140, 50, 220] : [60]); if (C.SONS.bombe) C.SONS.bombe();
    const a = $("#bmArene"), b = $("#bmBombe"); b.getAnimations().forEach(x => x.cancel()); b.className = "bm-bombe boum"; a.classList.remove("secoue", "flash", "urgence"); $("#bmPancarte").classList.add("cache"); void a.offsetWidth; a.classList.add("secoue", "flash");
    $(qui === 0 ? "#bmMoi" : "#bmAdv").classList.add("touche"); setTimeout(() => C && $(qui === 0 ? "#bmMoi" : "#bmAdv").classList.remove("touche"), 900);
    { const e = $(qui === 0 ? "#bmMoi" : "#bmAdv"); etat(qui === 0 ? "#bmMoi" : "#bmAdv", "suie", 2600); for (let i = 1; i < 9; i++) setTimeout(() => { if (!C || !e.isConnected || !fxPrep()) return; const c = centre(e.querySelector(".bm-av"), 0.5, 0.1); emet({ t: "fumee", x: c.x + alea(-8, 8), y: c.y, vx: alea(-8, 8), vy: alea(-60, -35), r: alea(7, 13), c: choix(["#8a7aa6", "#6b5a85", "#a99bc0"]), vie: alea(0.7, 1.1) }); }, i * 220); }   // 26/12 : l'avatar du perdant est plein de suie et fume un instant
    eclate(qui);
  }
  async function explose() {
    const qui = P.tour; botT++; P.vies[qui]--; peintVies(); boum(qui);
    let ex = ""; if (qui === 0) { try { ex = (await C.api("bombe", { op: "ex", syl, deja: P.utilises })).ex || ""; } catch (e) {} }
    if (!C) return; $("#bmMsg").innerHTML = (qui === 0 ? "Boum" + C.N + "! Tu perds un cœur." + (ex ? " Il y avait <b>" + C.esc(ex) + "</b>." : "") : "Boum" + C.N + "! L'ordinateur perd un cœur.");
    if (P.vies[0] <= 0 || P.vies[1] <= 0) return setTimeout(fin, 1800);
    setTimeout(() => C && manche(qui), ex ? 2900 : 2000);   // 26/12 : le temps de lire les mots qu'il fallait trouver ; celui qui a perdu le cœur commence la syllabe suivante
  }
  async function fin() {
    phase = "fini"; P.fini = true; const gagne = P.vies[0] > 0; if (gagne) P.score += 20; C.score(P.score);
    let txt = (gagne ? "Tu as eu le dernier mot" + C.N + "!" : "L'ordinateur a gagné cette fois.") + "<br>" + P.mots + " mot" + (P.mots > 1 ? "s" : "") + " trouvé" + (P.mots > 1 ? "s" : "") + (gagne ? " · +20 de victoire" : "");
    try { if (P.gid) { const r = await C.api("act", { op: "fin", jeu: "bombe", gid: P.gid, score: P.score }); if (r.gain > 0) txt += "<br><b>+" + RT.nb(r.gain) + C.N + "pts</b> au classement"; else if (r.plafond) txt += "<br>Plafond du jour atteint pour ce jeu."; txt += "<br>" + RT.finMed(r); } } catch (e) {}
    const best = (P.mesMots || []).slice().sort((a, b) => b.length - a.length)[0] || "";   // 19/12 : seulement TES mots (avant, ceux de l'ordinateur comptaient aussi)
    // 19/12 (pistes de ChatGPT) : objectif de longueur pour la prochaine partie — « Ton plus long mot : 9 lettres. Arriveras-tu à 10 ? »
    if (best) { const k = "mp-bm-long", av = Number((() => { try { return localStorage.getItem(k); } catch (e) { return 0; } })()) || 0;
      if (best.length > av) { try { localStorage.setItem(k, String(best.length)); } catch (e) {} if (av) txt += "<br><b>Ton plus long mot jamais joué" + C.N + "!</b> " + best.length + " lettres"; }
      else txt += "<br>Ton plus long mot : " + av + " lettres. Arriveras-tu à " + (av + 1) + C.N + "?"; }
    C.fin({ titre: gagne ? "Victoire" + C.N + "!" : "Perdu", score: P.score, texte: txt, bon: gagne, niv: P.niv, detail: best ? '<div class="mg-bilan"><span class="ok">' + C.esc(best) + "</span></div>" : "" });
  }
  function boucle(now) {
    raf = requestAnimationFrame(boucle); if (!C || !$("#bmBombe")) return cancelAnimationFrame(raf);
    if (phase !== "jeu") return;
    let e = (now - t0) / 1000; if (chute) e = chute.e + (duree - chute.e) * Math.min(1, (now - chute.t) / 1500);
    const reste = Math.max(0, duree - e), k = Math.min(1, e / duree);
    const ch = $("#bmChrono"), txt = reste < 10 ? reste.toFixed(1).replace(".", ",") : String(Math.ceil(reste)); if (ch.textContent !== txt) ch.textContent = txt;
    $("#bmArene").style.setProperty("--k", k.toFixed(3)); $("#bmAnneau").style.strokeDashoffset = (k * 100).toFixed(2);
    $("#bmArene").classList.toggle("urgence", reste <= 3); crepite(k); humeur(reste <= 3 ? "panique" : reste <= 10 ? "inquiet" : "calme");
    if (now >= ticProchain) { ticProchain = now + (900 - 720 * k); if (C.SONS.ticBombe) C.SONS.ticBombe(k); if (reste <= 3 && P.tour === 0) vibre(15); }
    if (reste <= 0) { chute = null; if (P.multi) phase = "attente"; else explose(); }   // à deux joueurs, c'est le serveur qui fait exploser la bombe
  }
  // ---------- 05/12 : contre un joueur du salon — le serveur mène la partie (syllabe, tour, chrono, cœurs) ; ici, on l'affiche
  let M = null;   // { code, adv, nMots, nExplo }
  function multi(v) {
    if (!C || !P || !v.vies) return; const me = (C.moi() || {}).name, adv = v.joueurs.find(j => j.name !== me) || {};
    if (M.adv !== adv.name) { M.adv = adv.name; $("#bmAdv .bm-av").innerHTML = RT.av(adv.name, adv.skin, 64); $("#bmAdv .bm-nom").textContent = adv.name || ""; C.sous(({ facile: "Facile", normal: "Normal", difficile: "Difficile" }[v.niv] || "") + " · contre " + adv.name); }
    P.vies = [v.vies[me] ?? VIES, v.vies[adv.name] ?? VIES]; peintVies(); C.score((v.joueurs.find(j => j.name === me) || {}).pts || 0);
    if (v.syl && v.syl !== syl) {   // nouvelle syllabe
      syl = v.syl; $("#bmSyl").textContent = syl; montre(); pancarte(); humeur("calme", 1); saisie = ""; $("#bmMoi .bm-dit").innerHTML = ""; $("#bmAdv .bm-dit").innerHTML = "";
    }
    P.joues = (v.joues || []).map(x => ({ m: x.m, qui: x.q === me ? 0 : 1 }));
    if (v.nMots > M.nMots) {   // un mot vient d'être joué : bulle, bombe passée à l'autre
      const d = P.joues[P.joues.length - 1]; M.nMots = v.nMots;
      if (d) { P.utilises.push(d.m); P.echanges = P.joues.length; bulle(d.qui === 0 ? "#bmMoi" : "#bmAdv", d.m); lancer(d.qui); serie();
        if (d.qui === 0) { P.mots++; flotte(longTxt(d.m) + "+1", "moi"); C.SONS.ok(); vibre(20); } else if (C.SONS.pop) C.SONS.pop(2); }
    }
    if (typeof v.alpha === "string") { P.alpha[0] = v.alpha; peintAlpha(); }
    if ((v.nBonus || 0) > M.nBonus) { M.nBonus = v.nBonus; if (v.bonusQ) setTimeout(() => C && bonusAlpha(v.bonusQ === me ? 0 : 1, true), 450); }
    peintJoues();
    if (v.nExplo > M.nExplo) { M.nExplo = v.nExplo; if (v.explo) { const q = v.explo.qui === me ? 0 : 1; boum(q); $("#bmMsg").innerHTML = q === 0 ? "Boum" + C.N + "! Tu perds un cœur." + (v.explo.ex ? " Il y avait <b>" + C.esc(v.explo.ex) + "</b>." : "") : "Boum" + C.N + "! " + C.esc(adv.name) + " perd un cœur : <b>+3 points</b> pour toi."; } }
    if (v.tour) {
      const qui = v.tour === me ? 0 : 1, neuf = P.tour !== qui || phase !== "jeu"; P.tour = qui; duree = v.duree / 1000; t0 = performance.now() - (v.duree - v.reste);
      if (neuf) { phase = "jeu"; ticProchain = 0; saisie = ""; peintSaisie(); peintTour(); bombeVisible(); $("#bmMsg").innerHTML = qui === 0 ? "À toi" + C.N + "!" + alphaTxt() : C.esc(adv.name) + " cherche…"; }
      if (qui === 1 && v.tape && v.tape.n === adv.name && v.tape.t) bulle("#bmAdv", v.tape.t); else pense("#bmAdv", qui === 1);
    }
  }
  J.bm = {
    ouvre(ctx, opts) { reduit = calme();
      C = ctx; ecran(); addEventListener("keydown", clavierPhysique);
      if (opts.partie) {
        P = { multi: true, niv: "normal", vies: [VIES, VIES], score: 0, mots: 0, utilises: [], syls: [], tour: -1, echanges: 0, joues: [], alpha: ["", ""] }; M = { code: opts.partie, adv: null, nMots: 0, nExplo: 0, nBonus: 0 };
        $("#bmAdv .bm-nom").textContent = ""; ctx.sous("contre un joueur du salon"); peintVies(); peintSaisie(); $("#bmClavier").classList.add("off");
        cancelAnimationFrame(raf); raf = requestAnimationFrame(boucle);
        PARTIE.ouvre(opts.partie, { ou: "bm", libre: multi, demarre: multi, fin() { phase = "fini"; if (P) P.fini = true; }, accueil: () => ctx.accueil() });
        return;
      }
      const niv = opts.niv || "normal"; P = { niv, vies: [VIES, VIES], score: 0, mots: 0, utilises: [], syls: [], gid: null, tour: 0, echanges: 0, joues: [], alpha: ["", ""] };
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
