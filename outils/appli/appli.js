/* Motipop — l'appli (Play Store), refaite le 29/11/2026 : le site motipop.fr est fermé, tout se passe ici.
   Onglets : Jeux (champion du moment, ta place, ton salon, les 8 jeux), Salon (joueurs connectés, défis), Classement, Profil.
   Jeux joués dans l'appli : Mot du jour et Mot libre (même écran), Magnético, Mots mêlés, Mots fléchés (jeu_*.js) ;
   Tranche-mots et Vrai ou faux ont leur écran plein (/tranche, /vraifaux).
   À plusieurs : on choisit qui défier dans son salon (rt.js), les parties passent par le moteur commun (partie.js). */
(function () {
  "use strict";
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const N = " ";
  const pts = n => (Math.round(n * 10) / 10).toLocaleString("fr-FR") + N + "pt" + (Math.abs(n) >= 2 ? "s" : "");
  const LS = { get: k => { try { return localStorage.getItem(k) } catch (e) { return null } }, set: (k, v) => { try { localStorage.setItem(k, v) } catch (e) {} }, del: k => { try { localStorage.removeItem(k) } catch (e) {} } };
  let ME = null; try { ME = JSON.parse(LS.get("fl-me") || "null"); } catch (e) {} if (ME && !(ME.name && ME.token)) ME = null;
  if (ME && ME.guest) { LS.set("mp-inv-anc", JSON.stringify(ME)); LS.del("fl-me"); ME = null; }   // ancienne fiche d'invité (novembre) : reprise à l'inscription
  // salon : /CODE (5 caractères) ; les jeux s'ouvrent alors dans le salon
  const LIVE = (() => { try { return parent !== window && !!parent.MOTLIVE; } catch (e) { return false; } })();   // 27/12 : appli ouverte dans la page du live
  let SALON = new URLSearchParams(location.search).get("salon") || LS.get("mp-appli-salon") || "";
  if (!/^[A-Za-z0-9]{5}$/.test(SALON)) SALON = ""; else LS.set("mp-appli-salon", SALON);

  async function api(route, body) {
    let r; try { r = await fetch("/api/p/" + route, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(Object.assign(ME ? { name: ME.name, token: ME.token } : {}, body || {})) }); }
    catch (e) { throw new Error("Pas de connexion. Réessaie dans un instant."); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.detail || j.msg || j.error || "Petit souci. Réessaie."); e.status = r.status; e.field = j.field; e.data = j; throw e; }
    return j;
  }
  function bulle(t, d) { let e = $("#toast"); if (!e) { e = document.createElement("div"); e.id = "toast"; e.setAttribute("role", "status"); document.body.appendChild(e); } e.textContent = t; e.classList.remove("on"); void e.offsetWidth; e.classList.add("on"); clearTimeout(bulle.t); bulle.t = setTimeout(() => e.classList.remove("on"), d || 2800); }

  // ---------- sons (comme l'appli Reddit) ----------
  // 19/12 (Juvenal : « sur mon Redmi les sonneries ne passent toujours pas ») : le réglage « son coupé » de l'ancien site (fl-sound) était lu
  // par l'appli mais modifiable nulle part ; il est remis à zéro une fois, et l'interrupteur « Sons des jeux » du Profil le règle désormais
  if (!LS.get("mp-son-choix") && (LS.get("fl-sound") === "off" || LS.get("mp-act-muet") === "1")) { LS.del("fl-sound"); LS.del("mp-act-muet"); }
  let AC = null; const coupe = () => LS.get("fl-sound") === "off";
  // 19/12 (pistes de ChatGPT, choisies par Juvenal) : « Confort de jeu », réglé dans le Profil, gardé sur l'appareil.
  // lettres = textes et touches plus grands ; calme = mouvements réduits ; temps = +25 % de temps en solo ; lent = bulles de Magnético 30 % plus lentes (solo)
  window.MP_CF = k => LS.get("mp-cf-" + k) === "1";
  const cfClasses = () => { document.documentElement.classList.toggle("cf-lettres", MP_CF("lettres")); document.documentElement.classList.toggle("cf-calme", MP_CF("calme")); };
  cfClasses();
  // 30/11 : sur Android, le son ne se débloque qu'au relâché du doigt (Magnético se joue à l'appui : sans ça, aucun son)
  ["touchend", "click", "keydown"].forEach(ev => addEventListener(ev, () => { try { AC = AC || window.__MP_AC || (window.__MP_AC = new (window.AudioContext || window.webkitAudioContext)()); if (AC.state === "suspended") AC.resume(); } catch (e) {} }, { passive: true }));
  function ton(f, d, type, vol, apres) { if (coupe()) return; try { AC = AC || window.__MP_AC || (window.__MP_AC = new (window.AudioContext || window.webkitAudioContext)()); if (AC.state === "suspended") AC.resume(); const t = AC.currentTime + (apres || 0), o = AC.createOscillator(), g = AC.createGain(); o.type = type || "sine"; o.frequency.setValueAtTime(f, t); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime((vol || .12) * .7, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + (d || .15)); o.connect(g).connect(AC.destination); o.start(t); o.stop(t + (d || .15) + .03); } catch (e) {} }
  // vrais bruitages (banque de Juvenal, sons_appli.js) choisis pour chaque jeu ; le petit son fabriqué reste en secours
  const jeuSon = () => VUE === "jeu" && JEU_ACTIF ? JEU_ACTIF.id : mode === "md" ? "md" : "ml";
  const joue = (nom, secours, v, vit) => { if (coupe()) return; if (VUE === "ml") v = (v == null ? 1 : v) * 0.8;   // 30/11 : sons adoucis dans Mot du jour et Mot libre
    if (jeuSon() === "bm") v = (v == null ? 1 : v) * 0.55;   // 17/12 (Juvenal) : Bombe à mots, tous les sons nettement moins forts
    if (!(window.BRUIT && BRUIT.play(nom, v, vit))) secours(); };
  // 05/12 : explosion de la bulle bombe (bruit filtré qui retombe + grave qui descend), fabriquée sur place
  // 17/12 (Juvenal) : l'explosion de Bombe à mots faisait encore un grondement grave (buzzer) : remplacée par un « pouf » léger de dessin animé, sans grave
  function boum() { if (coupe()) return; try { AC = AC || window.__MP_AC || (window.__MP_AC = new (window.AudioContext || window.webkitAudioContext)()); if (AC.state === "suspended") AC.resume();
    const t = AC.currentTime, n = Math.floor(AC.sampleRate * 0.3), b = AC.createBuffer(1, n, AC.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
    const s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain(); s.buffer = b; f.type = "bandpass"; f.Q.value = 0.8; f.frequency.setValueAtTime(1200, t); f.frequency.exponentialRampToValueAtTime(450, t + 0.25); g.gain.value = 0.12; s.connect(f); f.connect(g); g.connect(AC.destination); s.start(t);
    const o = AC.createOscillator(), g2 = AC.createGain(); o.type = "sine"; o.frequency.setValueAtTime(420, t); o.frequency.exponentialRampToValueAtTime(210, t + 0.16); g2.gain.setValueAtTime(0.0001, t); g2.gain.exponentialRampToValueAtTime(0.09, t + 0.01); g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.24); o.connect(g2); g2.connect(AC.destination); o.start(t); o.stop(t + 0.26); } catch (e) {} }
  // 30/11 : son propre à Magnético : la syllabe « se colle » comme un aimant (petit glissé vers l'aigu + tintement doux), plus aigu à chaque syllabe
  function aimantSynth(k) { if (coupe()) return; try { AC = AC || window.__MP_AC || (window.__MP_AC = new (window.AudioContext || window.webkitAudioContext)()); if (AC.state === "suspended") AC.resume();
    const t = AC.currentTime, base = 392 * Math.pow(1.122, k || 0), g = AC.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.063, t + .03); g.gain.exponentialRampToValueAtTime(.0001, t + .42); g.connect(AC.destination);
    const o = AC.createOscillator(); o.type = "sine"; o.frequency.setValueAtTime(base * .75, t); o.frequency.exponentialRampToValueAtTime(base, t + .07); o.connect(g); o.start(t); o.stop(t + .45);
    const g2 = AC.createGain(); g2.gain.setValueAtTime(.0001, t + .05); g2.gain.exponentialRampToValueAtTime(.025, t + .07); g2.gain.exponentialRampToValueAtTime(.0001, t + .5); g2.connect(AC.destination);
    const o2 = AC.createOscillator(); o2.type = "sine"; o2.frequency.setValueAtTime(base * 2, t + .05); o2.connect(g2); o2.start(t + .05); o2.stop(t + .52); } catch (e) {} }
  const PAGE_PRETE = document.readyState === "loading" ? new Promise(r => addEventListener("DOMContentLoaded", r, { once: true })) : Promise.resolve();
  const SONS = {
    aimant: k => joue("mgPrise", () => aimantSynth(k), 2.2, Math.pow(2, [0, 2, 4, 5, 7, 9, 11, 12][Math.min(7, k || 0)] / 12)),   // 05/12 : notes de la gamme, une marche plus haut à chaque syllabe
    accord: () => [1, 1.26, 1.5, 2].forEach((r, i) => setTimeout(() => joue("mgPrise", () => aimantSynth(i * 2), 1.5, r), i * 80)),   // 05/12 : petit accord quand le mot est trouvé                           // 30/11 : Magnético, syllabe attrapée (son de Juvenal)
    apparition: () => joue("mgApp", () => {}, 1.3),
    bulle: j => joue("pop", () => ton(380 + j * 70, .09, "sine", .08), 1.1, 0.8 + (j || 0) * 0.1),   // 05/12 : Magnético, une bulle sort (une note par bulle)
    choc: f => joue("pop", () => ton(240, .05, "triangle", .05 * f), 0.25 + 0.6 * f, 1.5 + Math.random() * 0.3),   // 05/12 : deux bulles s'entrechoquent (plus fort si le choc est fort)
    bombe: () => boum(),
    ticBombe: k => joue(Math.random() < 0.5 ? "tic" : "tac", () => ton(900 + 500 * (k || 0), .04, "sine", .04), .5 + .6 * (k || 0), 1 + .35 * (k || 0)),   // 05/12 : Bombe à mots, tic-tac qui accélère et monte   // 05/12 : bulle bombe   // 05/12 : les sons de Magnético étaient 7 dB plus faibles que les autres                                                        // 30/11 : Magnético, les bulles arrivent
    pop: k => joue("pop", () => ton(520 + k * 90, .12, "triangle", .1), .7, 1 + (k || 0) * .07),          // lettre bien placée (Mot libre), syllabe attrapée
    place: () => joue(VUE === "ml" ? "tuileL" : "tuile", () => ton(420, .08, "triangle", .06), .55, .9),                            // lettre mal placée
    retour: () => { const j = jeuSon(); if (j === "mm" || j === "mg") joue("efface", () => ton(420, .08, "triangle", .06)); else joue("clavierEfface", () => ton(560, .04, "sine", .04)); },   // effacer — 12/12 (Juvenal) : sur les claviers, le même petit pop doux, un peu plus grave
    touche: () => { const j = jeuSon(); if (j === "mm" || j === "mg") return joue("pop", () => ton(1180, .05, "triangle", .05), j === "mm" ? .45 : undefined); joue("clavier", () => ton(900, .04, "sine", .04)); },   // 12/12 (Juvenal) : toutes les touches de clavier = un petit pop doux, pas envahissant (Mot du jour, Mot libre, Mots fléchés, Bombe à mots) ; bulles des Mots mêlés et de Magnético : inchangées   // 30/11 : tuile plus présente dans Mot libre et Mot du jour (on ne l'entendait pas au téléphone) —   // lettre tapée (bulle aux mots mêlés et à Magnético)
    choix: () => joue("pop", () => ton(1180, .05, "triangle", .04), .3, 1.25),                            // case choisie (mots fléchés)
    tic: () => joue("tic", () => ton(1500, .04, "sine", .06), .8),                                           // dernières secondes
    ok: () => joue("mot", () => [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => { ton(f, .5, "sine", .12, i * .08) })),   // mot trouvé
    faux: () => joue("erreur", () => ton(300, .2, "sine", .06)),   // 15/12 (Juvenal) : plus de buzzer — « bloup » doux + vibration + cercle rouge (sons_appli.js)
    perdu: () => joue("perdu", () => [659.25, 587.33, 523.25, 392].forEach((f, i) => { ton(f, .6, "triangle", .09, i * .14) })),
    // 12/12 (Juvenal : « un son sympa à chaque bonne lettre, un autre plus calme et plus terne quand ce n'est pas bon ») — Mot du jour, Mot libre
    bonne: i => { if (coupe()) return; const n = [783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760, 2093][Math.min(7, i || 0)];   // une note plus haut à chaque lettre
      ton(n, .42, "sine", .11); ton(n * 2, .22, "sine", .03, .01); ton(n * 1.5, .3, "triangle", .022, .06); },
    terne: () => { if (coupe()) return; try { AC = AC || window.__MP_AC || (window.__MP_AC = new (window.AudioContext || window.webkitAudioContext)()); if (AC.state === "suspended") AC.resume();
      const t = AC.currentTime, o = AC.createOscillator(), f = AC.createBiquadFilter(), g = AC.createGain(); o.type = "triangle"; o.frequency.setValueAtTime(210, t); o.frequency.exponentialRampToValueAtTime(165, t + .2);
      f.type = "lowpass"; f.frequency.value = 520; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.05, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + .24);
      o.connect(f).connect(g).connect(AC.destination); o.start(t); o.stop(t + .27); } catch (e) {} },
    victoire: () => joue("victoire", () => [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => { ton(f, .55, "sine", .12, i * .09) })) };
  // 12/12 (Juvenal : « des artifices comme Candy Crush ») : étoiles qui scintillent à chaque mot trouvé, gerbe quand un mot de
  // Magnético tombe juste, étoiles autour du score qui monte, feu d'artifice avec les confettis de victoire (fx.js)
  { const ok0 = SONS.ok, ac0 = SONS.accord; SONS.ok = () => { ok0(); if (window.FX) FX.ici(12); };
    SONS.accord = () => { ac0(); const d = window.FX && FX.doigt(); if (d && performance.now() - d.t < 1500) FX.feu(d.x, d.y); else if (window.FX) FX.ici(14); }; }
  let scoreAvant = 0;
  function confettis(n) { if (window.FX && (n || 60) >= 80) FX.spectacle(Math.round((n || 60) / 14)); if (matchMedia("(prefers-reduced-motion: reduce)").matches) return; const cols = ["#ffd23f", "#2ec4b6", "#ff6b6b", "#8b5cf6", "#fff3df"];
    for (let i = 0; i < (n || 60); i++) { const s = document.createElement("i"); s.className = "cf"; s.style.background = cols[i % 5]; s.style.left = Math.random() * 100 + "vw"; document.body.appendChild(s);
      s.animate([{ transform: "translate(0,-20px) rotate(0)" }, { transform: "translate(" + ((Math.random() - .5) * 200) + "px," + (innerHeight + 40) + "px) rotate(" + Math.random() * 720 + "deg)" }], { duration: 1600 + Math.random() * 1400, easing: "cubic-bezier(.2,.6,.4,1)", delay: Math.random() * 300 }).onfinish = () => s.remove(); } }

  // ---------- skins ----------
  const SK = window.SKINS || { LIST: [], BY: {} };
  const skinImg = id => { const o = SK.BY && SK.BY[id]; return o ? "/d/skins/" + o.file : ""; };
  function avatar(el, nom, skin) { const src = skinImg(skin); el.innerHTML = src ? '<img src="' + src + '" alt="">' : esc((nom || "?").slice(0, 1)); }

  // ---------- navigation ----------
  const VUES = ["accueil", "salon", "classement", "profil", "reglages", "regles", "ml", "jeu"], PLEIN = ["ml", "jeu"];
  let VUE = "accueil";
  // 29/11 (Juvenal) : le geste « retour » du téléphone ne doit jamais ramener à un ancien jeu. Entrer dans un jeu pose UNE marque
  // dans l'historique ; le retour la consomme et ouvre la fenêtre « Partie en cours » (reprendre, pause, annuler, accueil).
  // En sortant d'un jeu par l'appli, la marque est remplacée par l'onglet (jamais empilée) : l'historique ne garde aucun jeu.
  function montre(v, push) { const ib = document.getElementById("installe"); if (ib && v !== "accueil") ib.hidden = true;
    if (!VUES.includes(v)) v = "accueil";
    if (v === "classement") { if (CL_SIG) LS.set("mp-cl-vu", CL_SIG); peintPtClass(); }   // 13/12 : classement vu, la pastille s'éteint
    if (v === "salon") { LS.set("mp-salon-vu", String(Date.now())); try { LS.set("mp-salon-dem", demSig()); } catch (e) {} peintPtSalon(); }
    const sortie = PLEIN.includes(VUE) && !PLEIN.includes(v);
    if (sortie) quitteJeu();
    if (PLEIN.includes(v) && !(history.state && history.state.jeu)) history.pushState({ jeu: 1 }, "", location.href);
    VUE = v; VUES.forEach(x => { $("#v-" + x).hidden = x !== v; });
    $$("#nav button").forEach(b => b.classList.toggle("on", b.dataset.v === (v === "reglages" || v === "regles" ? "profil" : v)));
    $("#nav").hidden = PLEIN.includes(v); $(".barre-h").hidden = PLEIN.includes(v); document.body.classList.toggle("plein", PLEIN.includes(v));
    if (!PLEIN.includes(v)) { if (history.state && history.state.jeu) history.replaceState(null, "", "#" + v); else if (push !== false && location.hash !== "#" + v) history.pushState(null, "", "#" + v); }
    scrollTo(0, 0); if (window.RT && !PLEIN.includes(v)) RT.ou(v); if (window.plusJeux) plusJeux(v === "accueil");
    if (v === "accueil") chargeAccueil(); if (v === "classement") chargeClassement(); if (v === "profil") chargeProfil(); if (v === "reglages") chargeReglages(); if (v === "salon") chargeSalon();

    if (!PLEIN.includes(v)) verifVer();
  }
  $$("#nav button").forEach(b => b.onclick = () => montre(b.dataset.v));
  $("#moi").onclick = () => montre("profil");
  $("#vaRegles").onclick = () => montre("regles"); $("#rglRet").onclick = () => montre("profil");
  // 27/12 : les règles en grille d'icônes ; toucher un jeu ouvre sa règle seule
  const REGLES = $$("#rgT .regle");
  function ouvreRegle(i) { const r = REGLES[i]; if (!r) return; ouvreFen("#fenRegle"); $("#rgC").innerHTML = '<span class="rg-ic" style="' + r.getAttribute("style") + '">' + RT.icone(r.dataset.i) + '</span><h2 id="rgN">' + r.querySelector("h3").textContent + "</h2>" + r.querySelector("ul").outerHTML; }
  $("#rgG").innerHTML = REGLES.map((r, i) => '<button type="button" data-r="' + i + '" style="' + r.getAttribute("style") + '"><span class="rg-ic">' + RT.icone(r.dataset.i) + "</span>" + r.querySelector("h3").textContent + "</button>").join("");
  $$("#rgG button").forEach(b => b.onclick = () => ouvreRegle(+b.dataset.r));
  addEventListener("popstate", () => {
    const h = location.hash.slice(1);
    if (PLEIN.includes(VUE)) {   // retour pendant un jeu : la marque est consommée ; on la remet et on demande
      if (enPartie()) { history.pushState({ jeu: 1 }, "", location.href); return demandeQuitter(); }
      return montre("accueil", false);
    }
    if (h.startsWith("course/")) return ouvreCourse(h.slice(7)); if (h.startsWith("partie/")) return ouvrePartie(h.slice(7));
    if (h.startsWith("rejoindre/")) { montre("salon", false); return salonRejoindreLien(h.slice(10)); } if (h === "motdujour") return jouerMd();
    if (VUES.includes(h) && !PLEIN.includes(h)) montre(h, false); else if (!h) montre("accueil", false);
  });
  // ---------- fenêtre « Partie en cours » : reprendre le jeu, mettre en pause (seul), annuler la partie, accueil ----------
  const enPartie = () => (VUE === "ml" && E && !E.fini) || (VUE === "jeu" && JEU_ACTIF && JEU_ACTIF.enCours && JEU_ACTIF.enCours());
  const aPlusieurs = () => !!((window.PARTIE && PARTIE.actif()) || mode === "course");
  let enPause = false;
  const libelle = (el, t) => { const ic = el.querySelector("svg"); el.textContent = t; if (ic) el.prepend(ic); };   // garde l'icône
  function pauseJeu(on) { enPause = on; if (JEU_ACTIF && JEU_ACTIF.pause) try { JEU_ACTIF.pause(on); } catch (e) {} }
  function demandeQuitter() {
    const multi = VUE === "jeu" ? !!(window.PARTIE && PARTIE.actif()) : mode === "course", md = VUE === "ml" && mode === "md";
    if (!multi) pauseJeu(true);   // seul : le jeu s'arrête pendant qu'on choisit
    $("#fqT").textContent = multi ? "La partie continue pour les autres." : md ? "En pause. Tes essais sont gardés." : "Le jeu est en pause.";
    $("#fqPause").hidden = multi || md; $("#fqAnnuler").hidden = md;
    libelle($("#fqAnnuler"), multi ? "Abandonner la partie" : "Annuler la partie");
    libelle($("#fqAccueil"), multi ? "Accueil (je quitte la partie)" : "Accueil (partie gardée)");
    ouvreFen("#fenQuit");
  }
  let REPRISE = null;   // partie retrouvée après une actualisation de la page
  $("#fqReprendre").onclick = () => {
    fermeFens(); if (!REPRISE) return pauseJeu(false);
    const o = REPRISE; REPRISE = null;
    if (o.id === "md") return jouerMd(); if (o.course) return lanceCourse("cjoin", o.course); if (o.id === "ml") return jouerSolo(o.tok);
    ouvreNatif(o.id, o.partie ? { partie: o.partie } : { reprendre: true });
  };
  function repriseApresActualisation() {
    let o = null; try { o = JSON.parse(SS.get("mp-jeu-encours") || "null"); } catch (e) {} if (!o || !o.id) return false;
    if (CONF[o.id] && CONF[o.id].save && !o.partie && !partieGardee(CONF[o.id].save)) return false;
    // 07/12 : partie à plusieurs → on demande d'abord au serveur ; finie (« fin ») ou effacée (404) = pas de fenêtre « Partie en cours »
    if (o.partie) { RT.api("pt", { code: o.partie }).then(v => { if (v && v.etat === "fin") SS.set("mp-jeu-encours", ""); else proposeReprise(o); }, e => { if (e && e.status === 404) SS.set("mp-jeu-encours", ""); else proposeReprise(o); }); return true; }
    return proposeReprise(o);
  }
  function proposeReprise(o) {
    REPRISE = o; const nom = (JEUX.concat(DEFIS).find(x => x.id === o.id) || {}).nom || "ta partie";
    $("#fqT").textContent = (o.partie || o.course ? "Ta partie à plusieurs de " : "Ta partie de ") + nom + " est encore en cours." + (o.id === "ml" && !o.course && !o.tok ? " (Mot libre recommence une nouvelle partie.)" : "");
    $("#fqPause").hidden = true; $("#fqAnnuler").hidden = o.id === "md"; libelle($("#fqAnnuler"), o.partie || o.course ? "Abandonner la partie" : "Annuler la partie"); libelle($("#fqAccueil"), "Accueil");
    ouvreFen("#fenQuit"); return true;
  }
  $("#fqPause").onclick = () => { ouvreFen("#fenPause"); };
  $("#fpReprendre").onclick = () => { fermeFens(); pauseJeu(false); };
  // Annuler = la partie est abandonnée pour de bon (sauvegarde effacée APRÈS la sortie du jeu, qui la réécrivait) et retour à l'accueil, sans rouvrir le jeu
  $("#fqAnnuler").onclick = () => {
    fermeFens(); pauseJeu(false);
    if (REPRISE) { const o = REPRISE; REPRISE = null; SS.set("mp-jeu-encours", ""); if (o.partie) RT.api("pt", { op: "quitte", code: o.partie }).catch(() => {}); if (o.course) api("mlp", { op: "cquit", code: o.course }).catch(() => {}); if (CONF[o.id] && CONF[o.id].save) LS.del(CONF[o.id].save); montre("accueil"); return; }
    const id = VUE === "jeu" ? (JEU_ACTIF && JEU_ACTIF.id) : mode === "md" ? "md" : "ml";
    montre("accueil");
    if (id && CONF[id] && CONF[id].save) LS.del(CONF[id].save);
  };
  $("#fqAccueil").onclick = () => { fermeFens(); pauseJeu(false); if (REPRISE) { const o = REPRISE; REPRISE = null; SS.set("mp-jeu-encours", ""); if (o.partie) RT.api("pt", { op: "quitte", code: o.partie }).catch(() => {}); if (o.course) api("mlp", { op: "cquit", code: o.course }).catch(() => {}); return; } montre("accueil"); };
  function quitteJeu() { SS.set("mp-jeu-encours", ""); quitteCourse(); if (JEU_ACTIF) { try { JEU_ACTIF.quitte(); } catch (e) {} JEU_ACTIF = null; } if (window.PARTIE) PARTIE.quitte(); $("#jeuBande").hidden = true; }
  // partie en cours retenue pour cet onglet : après une actualisation de la page, on propose de la reprendre
  const SS = { get: k => { try { return sessionStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { sessionStorage.setItem(k, v); } catch (e) {} } };
  const retiens = o => SS.set("mp-jeu-encours", JSON.stringify(o));

  // ---------- en-tête : mon pseudo ----------
  let moiSkin = "";
  function peintMoi() { $("#moiNom").textContent = ME ? ME.name : "Mon pseudo"; if (ME) avatar($("#moiAv"), ME.name, moiSkin); else $("#moiAv").innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="12" cy="8" r="4" fill="currentColor"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" fill="currentColor"/></svg>'; if ($("#skinNom")) peintSkinBox(); }
  let RENOM = 0, MED = {};
  // 05/12 : sur la carte de chaque jeu (accueil), tes médailles de ce jeu : bronze (Facile), argent (Normal), or (Difficile) — en couleur si gagnée, sinon grisée
  const CLE_MED = { bm: "bombe", tm: "tranche", vf: "vraifaux", mg: "magnetico", mm: "meles", fl: "fleches" };
  function peintMedJeux() {
    $$("#jeux .jeu").forEach(b => { const k = CLE_MED[b.dataset.j], old = b.querySelector(".jc-med"); if (old) old.remove(); if (!k || !ME) return; const x = MED[k] || {};
      const h = [["facile", "bronze", "Facile"], ["normal", "argent", "Normal"], ["difficile", "or", "Difficile"]].map(([n, t, nom]) => { const c = x[n] || 0; return '<span class="mdl ' + t + (c >= 5 ? "" : " pas") + '" title="' + nom + " : " + (c >= 5 ? "médaille gagnée" : c + "/5 parties réussies") + '">' + RT.icone("medaille") + "</span>"; }).join("");
      b.querySelector(".sc").insertAdjacentHTML("beforeend", '<span class="jc-med" aria-label="Tes médailles">' + h + "</span>"); });
  }   // 03/12 : date à partir de laquelle le pseudo peut de nouveau changer (0 = tout de suite)
  async function chargeMoi() { if (!ME) { COUR = null; peintPtProfil(); peintMoi(); return; } try { const r = await api("me"); moiSkin = r.skin || ""; RENOM = r.renom || 0; MED = r.med || {}; peintMedJeux(); COUR = r.cour || null; peintPtProfil(); fete(); } catch (e) { if (e.status === 401 || e.status === 403) { ME = null; LS.del("fl-me"); } } peintMoi(); }

  // ---------- accueil ----------
  // 29/11 (dernier acte de la soirée) : illustrations animées de l'accueil, une petite scène qui montre comment on joue (CSS seul, voir « an- » dans appli.css)
  const t7 = (w, c) => [...w].map((l, i) => '<span class="t" style="--i:' + i + ";--c:" + c[i][0] + ";--k:" + c[i][1] + '">' + l + "</span>").join("");
  const VE = ["var(--ok)", "#fff"], JA = ["var(--mal)", "var(--malI)"], GR = ["rgba(36,17,61,.55)", "#fff3df"];
  const SC = {
    md: () => '<div class="an an-md">' + t7("MOTIPOP", [VE, JA, VE, GR, VE, JA, VE]) + "</div>",
    ml: () => '<div class="an an-ml">' + ["JEUX", "LIBRE", "MARCHE"].map((w, r) => '<div class="r r' + r + '">' + [...w].map(l => "<i>" + l + "</i>").join("") + "</div>").join("") + "</div>",
    mg: () => '<div class="an an-abs an-mg"><div class="slots"><i></i><i></i><i></i></div>' +
      '<span class="b c0" style="--ax:4px;--ay:-15px;--bx:-38px;--by:16px;animation-name:anMg0">MA</span>' +
      '<span class="b c1" style="--ax:48px;--ay:-12px;--bx:0px;--by:16px;animation-name:anMg1">GNÉ</span>' +
      '<span class="b c2" style="--ax:-42px;--ay:-6px;--bx:38px;--by:16px;animation-name:anMg2">TI</span></div>',
    tm: () => '<div class="an an-abs an-tm">' + [["TRAN", "-36px", "0s", "c0"], ["CHE", "36px", "1.6s", "c2"]].map(([w, x, d, c]) => '<span class="tb ' + c + '" style="--x:' + x + ";--d:" + d + '"><b class="h1">' + w + '</b><b class="h2">' + w + '</b></span><i class="sl" style="--x:' + x + ";--d:" + d + '"></i>').join("") + "</div>",
    vf: () => '<div class="an an-abs an-vf">' + [["BATEAU", "ok", "juste", "0s"], ["BATTEAU", "ko", "faux", "3s"]].map(([w, k, ic, d]) => '<div class="cd ' + k + '" style="--d:' + d + '"><i class="tm"></i><b>' + w + '</b><span class="vd">' + RT.icone(ic) + "</span></div>").join("") + "</div>",
    fl: () => { const R = (m, row) => [...m].map((c, i) => c === "d" ? '<i class="d"></i>' : c === "a" ? '<i class="d a">' + '<svg viewBox="0 0 10 10"><path d="M2 5h5M5 2.5 7.5 5 5 7.5"/></svg></i>' : c === "w" ? "<i></i>" : '<i class="L" style="--i:' + (i - 1) + '">' + c + "</i>").join("");
      return '<div class="an an-fl">' + R("dwwdwwwd") + R("aFLÉCHÉS") + R("wwdwwwdw") + "</div>"; },
    // 24/12 : Libère Pop — la petite grille se joue toute seule : deux blocs glissent, Pop sort par la porte jaune
    lp: () => '<svg class="lp-an" viewBox="-5 -5 130 130" aria-hidden="true"><rect x="-4" y="-4" width="128" height="128" rx="9" fill="#1c0c31"/><rect x="119" y="39" width="6" height="22" rx="1.5" fill="#ffd23f"/><g class="lpA"><rect x="21" y="41.5" width="38" height="17.5" rx="5" fill="#c98a45"/><rect x="21" y="41" width="38" height="16" rx="5" fill="#ffd9a0"/><g fill="#3a1c10"><circle cx="34" cy="47.5" r="2"/><circle cx="44" cy="47.5" r="2"/></g><path d="M35.5 51.5q3.5 3.6 7 0" fill="none" stroke="#3a1c10" stroke-width="1.4" stroke-linecap="round"/></g><g><rect x="1" y="1.5" width="18" height="57.5" rx="4.5" fill="#6238b0"/><rect x="1" y="1" width="18" height="56" rx="4.5" fill="#9a6cf0"/></g><g><rect x="41" y="1.5" width="38" height="17.5" rx="4.5" fill="#14857b"/><rect x="41" y="1" width="38" height="16" rx="4.5" fill="#2ec4b6"/></g><g class="lpE"><rect x="81" y="21.5" width="18" height="57.5" rx="4.5" fill="#6238b0"/><rect x="81" y="21" width="18" height="56" rx="4.5" fill="#9a6cf0"/></g><g><rect x="101" y="61.5" width="18" height="37.5" rx="4.5" fill="#6238b0"/><rect x="101" y="61" width="18" height="36" rx="4.5" fill="#9a6cf0"/></g><g><rect x="21" y="81.5" width="38" height="17.5" rx="4.5" fill="#14857b"/><rect x="21" y="81" width="38" height="16" rx="4.5" fill="#2ec4b6"/></g><g class="lpH"><rect x="61" y="101.5" width="38" height="17.5" rx="4.5" fill="#14857b"/><rect x="61" y="101" width="38" height="16" rx="4.5" fill="#2ec4b6"/></g></svg>',
    // 24/12 : La Ronde — une roue de quatre lettres que le trait relie une à une
    // 26/12 : la bille descend la rampe et entre dans le trou
    bp: () => '<svg class="lp-an" viewBox="0 0 120 120" aria-hidden="true"><path d="M60 34L118 63L60 92L2 63z" fill="#fff1d8"/><path d="M2 63L60 92V102L2 73z" fill="#d99a52"/><path d="M118 63L60 92V102L118 73z" fill="#b8762f"/><path d="M31 48.500L89 77.500M31 77.500L89 48.500" stroke="#e8c79b" stroke-width="1.500"/><ellipse cx="75" cy="78" rx="12" ry="6.500" fill="#1a0a2b" stroke="#2ec4b6" stroke-width="3.500"/><path d="M8 34L22 27L36 34V62L22 69L8 62z" fill="#e4668f"/><path d="M8 34L22 27L36 34L22 41z" fill="#ff8fbb"/><path d="M8 34L22 41V69L8 62z" fill="#f47aa6"/><path d="M22 41L36 34L66 64L52 73L22 69z" fill="#2ec4b6"/><path d="M22 41L52 73L22 69z" fill="#1c9489"/><g class="bpB"><circle r="9" fill="#ff5a8f"/><path d="M-8.600 -2.500Q0 3 8.600 -2.500L8.600 2.500Q0 8 -8.600 2.500z" fill="#fff"/><circle cx="-3" cy="-4.500" r="2" fill="#fff" opacity=".85"/></g></svg>',
    lr: () => '<svg class="lp-an" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="61" r="58" fill="#7d4a20"/><circle cx="60" cy="58" r="58" fill="#e0ab69"/><circle cx="60" cy="59" r="49" fill="#3b1b63" stroke="#7d4a20" stroke-width="2"/><path class="lrF" d="M60 29L91 60L60 91L29 60" pathLength="3" fill="none" stroke="#ffd23f" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><g class="lrT" style="animation-delay:0.0s"><circle cx="60" cy="31.5" r="14" fill="#a86a2c"/><circle cx="60" cy="29" r="14" fill="#ffdfae"/><text x="60" y="35.5" text-anchor="middle" font-size="19" font-weight="1000" fill="#3a1c10">M</text></g><g class="lrT" style="animation-delay:0.45s"><circle cx="91" cy="62.5" r="14" fill="#a86a2c"/><circle cx="91" cy="60" r="14" fill="#ffdfae"/><text x="91" y="66.5" text-anchor="middle" font-size="19" font-weight="1000" fill="#3a1c10">O</text></g><g class="lrT" style="animation-delay:0.9s"><circle cx="60" cy="93.5" r="14" fill="#a86a2c"/><circle cx="60" cy="91" r="14" fill="#ffdfae"/><text x="60" y="97.5" text-anchor="middle" font-size="19" font-weight="1000" fill="#3a1c10">T</text></g><g class="lrT" style="animation-delay:1.35s"><circle cx="29" cy="62.5" r="14" fill="#a86a2c"/><circle cx="29" cy="60" r="14" fill="#ffdfae"/><text x="29" y="66.5" text-anchor="middle" font-size="19" font-weight="1000" fill="#3a1c10">S</text></g></svg>',
    mot: () => '<i class="mt"><b>M</b><b>O</b><b>T</b></i>',
    cs: () => '<div class="an an-abs an-cs"><span class="ct co" style="--x:-48px">J</span><span class="ct vo s1" style="--x:0px">U</span><span class="ct vo s2" style="--x:48px">E</span><i class="eclat"></i></div>',
    // 30/12 : Rébus Pop — deux lettres se remettent en ordre, un citron vert tombe et FEU devient vert (expression absente du jeu : la carte ne dévoile rien)
    rb: () => '<div class="an an-abs an-rb"><span class="rm">' + [["F", 0], ["E", 1.42], ["U", -0.94]].map(([l, x], i) => '<b class="' + (x ? "ech" : "") + '" style="--x:' + x + '">' + l + "</b>").join("") + '<i class="ry"><i></i><i></i></i></span><i class="rc"></i></div>',
    bm: () => '<div class="an an-abs an-bm"><span class="bb"><i class="me"></i><b>TRA</b></span></div>',
    mm: () => '<div class="an an-mm"><div class="g">' + ["RANOTUB", "KMÊLÉST", "OPLIVEA"].map(r => [...r].map(l => "<i>" + l + "</i>").join("")).join("") + '<b class="pi"></b><b class="dg"></b></div></div>',
  };
  const JEUX = [
    // 21/12 (Juvenal) : ordre des jeux — Mot du jour en tête, puis Mot libre, Magnético, Tranche-mots, Vrai ou faux, Rébus Pop (31/12, à la place de Cascade), Bombe à mots, Mots fléchés, Mots mêlés
    { id: "ml", nom: "Mot libre", c: "#ff6b6b", txt: "De 4 à 9 lettres", badge: "Solo · Défi", scene: SC.ml },
    { id: "mg", nom: "Magnético", c: "#8b5cf6", txt: "Attrape les syllabes", badge: "Solo · Défi", scene: SC.mg },
    { id: "tm", nom: "Tranche-mots", c: "#ffa94d", txt: "Tranche les syllabes", url: "/tranche", act: true, badge: "Action · Défi", scene: SC.tm },
    { id: "vf", nom: "Vrai ou faux", c: "#ffd23f", txt: "Bien écrit ou pas" + N + "?", url: "/vraifaux", act: true, badge: "Action · Défi", scene: SC.vf },
    { id: "rb", nom: "Rébus Pop", c: "#3f7bf0", txt: "Trouve l'expression", url: "/rebus-pop", act: true, badge: "Nouveau", scene: SC.rb },   // 31/12 (Juvenal) : à la place de Cascade
    { id: "bm", nom: "Bombe à mots", c: "#ff8a3d", txt: "Un mot avant que ça saute", badge: "", scene: SC.bm },
    { id: "fl", nom: "Mots fléchés", c: "#2ec4b6", txt: "Des grilles à remplir", badge: "Solo · Défi", scene: SC.fl },
    { id: "mm", nom: "Mots mêlés", c: "#8cc63f", txt: "Trouve les mots cachés", badge: "Solo · Défi", scene: SC.mm },
    // 31/12 (Juvenal) : Cascade n'a plus de carte à l'accueil. La page /cascade, les liens, les progrès et les points restent. Pour la remettre : enlever « cache ».
    { id: "cs", nom: "Cascade", c: "#e84393", txt: "Des mots en cascade", url: "/cascade", act: true, cache: true, scene: SC.cs }
  ];
  // 24/12 (Juvenal) : « Défis du jour » à part, au-dessus des jeux : une ligne par défi, « Fait » en vert quand il est réussi.
  // Les trois lignes prennent la place de l'ancienne grande carte du Mot du jour : Mot libre reste le premier jeu, au même endroit.
  const DEFIS = [{ id: "md", nom: "Mot du jour", c: "#ff6b6b", txt: "Un mot, 6 essais", scene: SC.mot, go: () => jouerMd() }, { id: "lp", nom: "Libère Pop", c: "#9a6cf0", txt: "Ouvre la sortie à Pop", scene: SC.lp, go: () => { location.href = "/libere-pop"; }, cle: "pop", deb: Date.UTC(2026, 11, 22), route: "liberepop", fait: c => "Libéré en " + c + " coup" + (c > 1 ? "s" : "") },
    { id: "lr", nom: "La Ronde", c: "#2ec4b6", txt: "Relie les lettres", scene: SC.lr, go: () => { location.href = "/la-ronde"; }, cle: "ronde", deb: Date.UTC(2026, 11, 24), route: "laronde", fait: c => c < 60 ? "Fini en " + c + " s" : c < 3600 ? "Fini en " + Math.floor(c / 60) + " min " + String(c % 60).padStart(2, "0") : "Grille finie" },
    { id: "bp", nom: "Bille Pop", c: "#e0568a", txt: "Construis son chemin", scene: SC.bp, go: () => { location.href = "/bille-pop"; }, cle: "bille", deb: Date.UTC(2026, 11, 26), route: "billepop", fait: c => "Réussi en " + c + " lancer" + (c > 1 ? "s" : "") }];
  $("#defis").innerHTML = DEFIS.map(d => '<button class="defi" type="button" data-j="' + d.id + '" style="--jc:' + d.c + '"><span class="ds">' + d.scene() + '</span><span class="dt"><b>' + esc(d.nom) + "</b><small>" + esc(d.txt) + '</small></span><span class="dg">Jouer</span></button>').join("");
  addEventListener("pageshow", e => { if (e.persisted && VUE === "accueil") chargeAccueil(); });   // retour du navigateur depuis Libère Pop : « Fait » à jour
  $$("#defis .defi").forEach(b => b.onclick = DEFIS.find(d => d.id === b.dataset.j).go);
  const jourParis = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
  function peintDefi(id, txt, fait) { const b = $("#defis [data-j=" + id + "]"); b.querySelector("small").textContent = txt || DEFIS.find(d => d.id === id).txt; b.classList.toggle("fait", !!fait); b.querySelector(".dg").textContent = fait ? "Fait" : "Jouer"; }
  // défi réussi aujourd'hui ? { c: résultat } ou null (carnet de l'appareil ; le serveur complète pour un autre appareil)
  const defiFait = d => { try { const n = Math.round((Date.parse(jourParis()) - d.deb) / 864e5) + 1; return (JSON.parse(LS.get("mp-" + d.cle + "-faits" + (ME && !ME.guest ? ":" + ME.name : "")) || "{}"))["j" + n] || null; } catch (e) { return null; } };
  $("#jeux").innerHTML = JEUX.filter(j => !j.cache).map(j => '<button class="jeu' + (j.large ? " large" : "") + '" type="button" data-j="' + j.id + '" style="--jc:' + j.c + '"><div class="sc">' + j.scene() + '</div><div class="tx"><b>'  + esc(j.nom) + "</b><span>" + esc(j.txt) + '</span><span class="cta" aria-hidden="true"><i><svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z"/></svg></i>Jouer</span></div></button>').join("");
  // 21/12 (Juvenal) : inciter à faire défiler pour voir tous les jeux. Une pastille « ↓ 6 autres jeux » au-dessus de la barre du bas
  // (elle sautille doucement, disparaît dès qu'on fait défiler), et une fois par jour un aperçu : la page descend doucement d'une rangée
  // de jeux puis remonte, seulement si le joueur n'a encore rien touché (jamais avec « animations réduites »).
  (() => {
    const btn = $("#plusJeux"), txt = $("#plusJeuxT"); if (!btn) return;
    let bouge = false, auto = false, stop = false;
    const cachees = () => { const bas = innerHeight - 90; return $$("#jeux .jeu").filter(j => j.getBoundingClientRect().top + 70 > bas); };
    const fenetre = () => !!document.querySelector(".voile:not([hidden])");
    const maj = () => {
      if (VUE !== "accueil") { btn.hidden = true; return; }
      if (scrollY > 60 && !auto) bouge = true;
      const n = cachees().length, inst = $("#installe");
      btn.hidden = !n || bouge || (inst && !inst.hidden) || fenetre();
      if (!btn.hidden) txt.textContent = n === 1 ? "1 autre jeu" : n + " autres jeux";
    };
    const glisse = (vers, ms) => new Promise(fin => {
      const de = scrollY, t0 = performance.now();
      const pas = t => { if (stop) return fin(); const k = Math.min(1, (t - t0) / ms), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        scrollTo(0, de + (vers - de) * e); if (k < 1) requestAnimationFrame(pas); else fin(); };
      requestAnimationFrame(pas);
    });
    const touche = e => { if (!(e.target && e.target.closest && e.target.closest(".voile"))) stop = true; };   // toucher le tutoriel n'annule pas l'aperçu
    ["pointerdown", "wheel", "touchstart", "keydown"].forEach(ev => addEventListener(ev, touche, { passive: true }));
    const apercu = () => {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const auj = new Date().toDateString(); if (LS.get("mp-apercu") === auj) return;
      let essais = 0;
      const tente = async () => {
        if (VUE !== "accueil" || stop || bouge || scrollY > 10) return;
        if (fenetre()) { if (++essais < 40) setTimeout(tente, 1000); return; }   // le tutoriel est ouvert : on attend qu'il se ferme
        const j = cachees()[0]; if (!j) return;
        LS.set("mp-apercu", auj); auto = true;
        await glisse(Math.min(Math.max(140, j.getBoundingClientRect().top - innerHeight * .45), innerHeight * .5), 1100);
        if (!stop) await new Promise(r => setTimeout(r, 900));
        if (!stop) await glisse(0, 1000);
        auto = false; maj();
      };
      setTimeout(tente, 2500);
    };
    btn.onclick = () => { const j = cachees()[0]; bouge = true; btn.hidden = true;
      scrollTo({ top: j ? scrollY + j.getBoundingClientRect().top - innerHeight * .3 : scrollY + innerHeight * .6, behavior: "smooth" }); };
    addEventListener("scroll", maj, { passive: true }); addEventListener("resize", maj);
    if (window.ResizeObserver) new ResizeObserver(maj).observe($("#v-accueil"));
    window.plusJeux = accueil => { if (accueil) { bouge = false; stop = false; } maj(); };
    setTimeout(maj, 300); apercu();
  })();
  $$("#jeux .jeu").forEach(b => b.onclick = () => { ouvreJeu(JEUX.find(x => x.id === b.dataset.j)); });
  setTimeout(() => peintMedJeux(), 0);

  // 13/12 (Juvenal : « chaque nouveau changement du classement, la pastille rouge sur le bouton Classement ; pareil pour Salon, pour inciter à partager le lien ») :
  // le classement a une « signature » (champion, ses points, nombre de joueurs, ta place, tes points) ; si elle a changé depuis ta dernière visite de l'onglet, pastille rouge
  let CL_SIG = "";
  function majSigClass(r) { const c = r && r.champion, m = r && r.me; CL_SIG = [c && c.name, c && c.pts, r && r.joueurs, m && m.rank, m && m.pts].join("|"); if (VUE === "classement") LS.set("mp-cl-vu", CL_SIG); peintPtClass(); }
  function peintPtClass() { const e = $("#ptClass"); if (e) e.hidden = !CL_SIG || LS.get("mp-cl-vu") === CL_SIG; }
  setInterval(() => { if (!document.hidden) api("champ").then(majSigClass).catch(() => {}); }, 120e3);
  // salon (13/12, Juvenal) : la pastille revient chaque lundi et disparaît dès qu'on touche l'onglet Salon ; elle revient aussi pour une nouvelle demande d'entrée
  const lundi = () => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return d.getTime(); };
  const demSig = () => (MES_SALONS || []).filter(x => x.role === "owner").map(x => (x.pend || []).join(",")).join("|");
  function peintPtSalon() { try { const e = $("#ptSalon"); if (!e) return; const dem = demSig();
    e.hidden = !((RT.dernier && (RT.dernier.demandes || []).length) || (Number(LS.get("mp-salon-vu")) || 0) < lundi() || (dem.replace(/\|/g, "") && dem !== (LS.get("mp-salon-dem") || ""))); } catch (e) {} }
  async function chargeAccueil() {
    let r; try { r = await api("champ"); } catch (e) { $("#champNom").textContent = "—"; return; }
    const c = r.champion;
    // 30/11 : preuve sociale sur la carte du Mot du jour
    api("mj", { op: "etat", guest: ENG }).then(m => { const b = m.board || {}, f = b.found || 0, e = (m.tries || []).length; if (m.done) LS.set("mp-md-jour", jourParis());
      peintDefi("md", m.done ? m.ok ? "Trouvé en " + e + " essai" + (e > 1 ? "s" : "") : "Nouveau mot demain" : f >= 3 ? f + " joueurs l'ont trouvé" : "", m.done); }).catch(() => {});
    DEFIS.filter(d => d.cle).forEach(d => { const f = defiFait(d); peintDefi(d.id, f ? d.fait(f.c) : "", f);
      if (!f && ME && !ME.guest) api(d.route, { op: "etat" }).then(l => { if (l.moi) peintDefi(d.id, d.fait(l.moi.c), 1); }).catch(() => {}); });
    // 06/12 (Juvenal) : « Champion du moment » retiré de l'accueil ; à sa place, les couronnés (déroulant, fermé par défaut),
    // avec une pastille rouge quand il y a du nouveau (sacre de moins de 36 h pas encore vu) ou quand c'est toi qui es couronné
    { const a = $("#courAnn"), o = r.couronnes || {}, rec = ["d", "w", "m"].map(k => o[k] ? { k, ...o[k] } : null).filter(Boolean).sort((x, y) => y.t - x.t);
      if (rec.length) { const ouvert = a.open, der = String(rec[0].t), moi = ME && rec.some(x => x.name === ME.name && Date.now() - x.t < 36 * 3600e3);
        const neuf = (Date.now() - rec[0].t < 36 * 3600e3 && LS.get("mp-cour-ann") !== der) || (COUR && COUR.neuf > 0) || (moi && LS.get("mp-cour-ann-moi") !== der);
        a.hidden = false;
        a.innerHTML = "<summary>" + rec.map(x => medCour(x.k, 1, "mini")).join("") + '<span class="ca-s"><b>Les couronnés</b><small>' + rec.map(x => esc(ME && x.name === ME.name ? "toi" : x.name)).join(", ") + "</small></span>" + (neuf ? '<i class="pt-rouge ca-pt" aria-label="Nouveau"></i>' : "") + '<svg class="dr-ch" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></summary>' +
          '<div class="ca-corps">' + rec.map(x => '<span class="ca-l">' + medCour(x.k, 1, "mini") + '<span class="ca-t"><b>' + esc(x.name) + (ME && x.name === ME.name ? " (toi" + N + "!)" : "") + "</b><span>" + esc(x.titre) + "</span></span></span>").join("") +
          '<button class="btn petit" type="button" id="caClt">' + RT.icone("trophee") + "Voir le classement</button></div>";
        a.open = ouvert; $("#caClt").onclick = () => montre("classement");
        a.ontoggle = () => { if (a.open) { LS.set("mp-cour-ann", der); if (moi) LS.set("mp-cour-ann-moi", der); const pt = a.querySelector(".ca-pt"); if (pt && !(COUR && COUR.neuf > 0)) pt.remove(); } };
      } else a.hidden = true; }
    if (c) { avatar($("#champAv"), c.name, c.skin); $("#champNom").textContent = c.name + (ME && c.name === ME.name ? " (toi" + N + "!)" : ""); $("#champPts").textContent = pts(c.pts) + " · " + r.joueurs + " joueurs au classement"; }
    else { $("#champNom").textContent = "Personne encore"; $("#champPts").textContent = "Joue une partie et prends la place" + N + "!"; }
    majSigClass(r); peintPtSalon();
    if (ME && !MES_SALONS) api("salons").then(x => { if (!MES_SALONS) MES_SALONS = x.salons || []; peintPtSalon(); }).catch(() => {});
    const m = r.me;
    if (!ME) { $("#placeRg").textContent = "?"; $("#placeT").textContent = "Ta place au classement"; $("#placeS").innerHTML = 'Choisis un pseudo pour entrer au classement. <button class="lien" id="vaProfil" type="button">C\'est ici</button>'; $("#vaProfil").onclick = () => montre("profil"); $("#placeJ").hidden = true; return; }
    if (!m) { $("#placeRg").textContent = "—"; $("#placeT").textContent = ME.name + ", à toi de jouer" + N + "!"; $("#placeS").textContent = "Joue pour entrer au classement."; $("#placeJ").hidden = true; return; }
    $("#placeRg").textContent = m.rank + (m.rank === 1 ? "er" : "e");
    $("#placeT").textContent = m.rank === 1 ? "Tu es le champion du moment" + N + "!" : pts(m.pts) + " au classement";
    if (r.devant) { $("#placeS").textContent = "Encore " + pts(r.ecart) + " pour dépasser " + r.devant.name; $("#placeJ").hidden = false; $("#placeJi").style.width = Math.max(4, Math.min(100, 100 * m.pts / Math.max(1, r.devant.pts))) + "%"; }
    else { $("#placeS").textContent = "Défends ta place."; $("#placeJ").hidden = true; }
  }

  // ---------- classement ----------
  // ---------- 29/11 : énigme du jour (la même que sur le site : une réponse par jour, verdict le lendemain, +5 pts si juste) ----------
  let ENG = LS.get("fl-mj-guest"); if (!ENG || !/^[a-z0-9]{12,24}$/.test(ENG)) { ENG = (Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2)).replace(/[^a-z0-9]/g, "").slice(0, 16); LS.set("fl-mj-guest", ENG); }
  function peintEnigme(r) {
    if (!r || !r.q) return; ENIG_N = r.n; $("#ptE").hidden = !!r.mine || LS.get("mp-enig-vu") === String(r.n); $("#enN").textContent = "n°" + N + r.n; $("#enQ").textContent = r.q;
    const m = $("#enM"); if (r.mine) { $("#enF").hidden = true; m.hidden = false; m.textContent = "Réponse notée : « " + r.mine.a + " ». Verdict demain, avec la solution."; } else { $("#enF").hidden = false; m.hidden = true; }
    const h = $("#enH"), y = r.hier;
    if (y) { h.hidden = false; h.innerHTML = "<b>Hier :</b> " + esc(y.q) + " → <b>" + esc(y.s) + "</b>" + (y.total ? "<br>" + y.ok + " bonne" + (y.ok > 1 ? "s" : "") + " réponse" + (y.ok > 1 ? "s" : "") + " sur " + y.total : "") + (y.mine ? "<br>Ta réponse « " + esc(y.mine.a) + " » : " + (y.mine.ok ? '<span class="ok">c\'était juste' + N + "!" + (y.gain ? " +" + y.gain + N + "pts" : "") + "</span>" : '<span class="ko">pas cette fois</span>') : ""); }
    else h.hidden = true;
  }
  let ENIG_N = 0;
  $("#btnE").onclick = () => { ouvreFen("#fenEnig"); if (ENIG_N) { LS.set("mp-enig-vu", String(ENIG_N)); $("#ptE").hidden = true; } chargeEnigme(); };
  $("#enX").onclick = () => fermeFens();
  const chargeEnigme = () => api("en", { guest: ENG }).then(peintEnigme).catch(() => {});
  chargeEnigme(); document.addEventListener("visibilitychange", () => { if (!document.hidden) chargeEnigme(); });
  // 13/12 : nouvelle version publiée → l'appli se recharge d'elle-même (hors partie en cours)
  var verVu = 0, verNeuve = false;
  function maVer() { const s = [].find.call(document.scripts, x => /\/d\/appli-[0-9a-f]+\.js/.test(x.src)); return s ? s.src.match(/appli-([0-9a-f]+)\.js/)[1] : ""; }
  function recharge() { if (PLEIN.includes(VUE)) return; const a = document.activeElement; if (a && /INPUT|TEXTAREA/.test(a.tagName) && a.value) return;
    try { sessionStorage.setItem("mp-recharge", verNeuve + "|" + Date.now()); } catch (e) {} location.reload(); }
  async function verifVer() { if (verNeuve) return recharge(); const mv = maVer(); if (!mv || Date.now() - verVu < 60e3) return; verVu = Date.now();
    try { const j = await (await fetch("/api/version", { cache: "no-store" })).json(); if (!j.v || j.v === mv) return;
      const d = (sessionStorage.getItem("mp-recharge") || "").split("|"); if (d[0] === j.v && Date.now() - +d[1] < 10 * 60e3) return;   // déjà rechargé pour elle : pas de boucle
      verNeuve = j.v; recharge(); } catch (e) {} }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { verVu = 0; verifVer(); } });
  setInterval(() => { if (!document.hidden) verifVer(); }, 15 * 60e3);
  $("#enF").onsubmit = async e => {
    e.preventDefault(); const a = $("#enI").value.trim(); if (!a) { $("#enI").focus(); return; }
    const b = $("#enF button"); b.disabled = true;
    try { peintEnigme(await api("en", { guest: ENG, op: "answer", a })); bulle("Réponse notée" + N + "!"); } catch (er) { bulle(er.message); } finally { b.disabled = false; }
  };

  // ---------- fenêtre d'un jeu : reprendre, niveau (seul), défier des joueurs de son salon ----------
  const CONF = {
    md: { txt: "6 essais, le même mot pour tous.", seul: "Jouer au Mot du jour" },
    ml: { txt: "De 4 à 9 lettres, 6 essais par mot.", seul: "Jouer seul", multi: "ml" },
    mg: { txt: "Attrape les syllabes dans l'ordre.", nv: [["facile", "Facile"], ["normal", "Normal"], ["difficile", "Difficile"]], multi: "mg", save: "mp-mg-partie" },
    fl: { txt: "Remplis la grille.", nv: [["facile", "Facile"], ["normal", "Normal"], ["difficile", "Difficile"]], multi: "fl", bot: true, save: "mp-fl-partie" },
    cs: { txt: "Échange deux lettres pour former des mots.", seul: "Jouer", cle: "cascade" },
    rb: { txt: "L'image cache une expression.", seul: "Jouer", cle: "rebus" },
    bm: { txt: "Trouve un mot avec la syllabe, avant l'explosion.", nv: [["facile", "Facile"], ["normal", "Normal"], ["difficile", "Difficile"]], seul: "Jouer contre l'ordinateur", multi: "bm" },
    mm: { txt: "Trouve les mots cachés.", nv: [["facile", "Facile"], ["normal", "Normal"], ["difficile", "Difficile"]], multi: "mm", save: "mp-mm-partie" },
    // jeux d'action : même fenêtre ; « Jouer seul » ouvre leur écran au niveau choisi et la partie démarre tout de suite
    tm: { txt: "Tranche les syllabes dans l'ordre.", nv: [["facile", "Facile"], ["normal", "Normal"], ["difficile", "Difficile"]], multi: "tm", cle: "tranche" },
    vf: { txt: "Bien écrit ou pas ?", nv: [["facile", "Facile"], ["normal", "Normal"], ["difficile", "Difficile"]], multi: "vf", cle: "vraifaux" },
  };
  function partieGardee(cle) { try { const g = JSON.parse(LS.get(cle) || "null"); return !!(g && !g.fini); } catch (e) { return false; } }
  // 15/12 (Juvenal) : « Comment jouer ? » en 3 étapes, directement dans la fenêtre du jeu (ouverte d'office la 1re fois)
  const COMMENT = {
    md: ["6 essais, 1re lettre donnée.", "Turquoise : bien placée. Orange : ailleurs. Gris : absente.", "Un nouveau mot chaque jour."],
    ml: LIVE ? ["Mots de 4 à 6 lettres, sans s'arrêter.", "Turquoise : bien placée. Orange : ailleurs.", "Une lettre offerte après 1 min 30."] : ["6 mots, de 4 à 9 lettres.", "6 essais par mot, 1re lettre donnée.", "Un mot raté : c'est fini."],
    mg: ["Lis la définition.", "Touche les syllabes dans l'ordre.", "Piège : −5 points. Rapide : plus de points."],
    tm: ["Lis la définition.", "Tranche les syllabes dans l'ordre.", "Une erreur coûte une vie. Tu en as 3."],
    vf: ["Le mot est-il bien écrit ?", "Réponds avant la fin de la barre.", "3 vies. 5 bonnes d'affilée : points ×2."],
    fl: ["Touche une définition.", "Tape le mot, puis Valider.", "Remplis toute la grille" + N + "!"],
    mm: ["Les mots à trouver sont au-dessus de la grille.", "Glisse ton doigt dessus, dans tous les sens.", "Trouve-les tous, vite" + N + "!"],
    cs: ["Échange deux lettres voisines : 3 lettres ou plus, → ou ↓.", "Les mots en cascade multiplient les points.", "3e étoile : trouve aussi le mot caché."],
    rb: ["Touche les lettres dans le bon ordre.", "Joue avec les objets de l'image.", "Trouve l'expression. Avant l'énigme : carte en or."],
    bm: ["Tape un mot qui contient la syllabe.", "Vite, avant l'explosion" + N + "!", "3 cœurs. Le dernier debout gagne.", "21 lettres différentes : +1 cœur."]
  };
  function ouvreJeu(j) {
    const c = CONF[j.id], cle = c.cle ? "mp-act-niv-" + c.cle : "mp-appli-niv-" + j.id, dernier = LS.get(cle) || "normal";
    $("#fjT").textContent = j.nom; $("#fjP").textContent = c.txt;
    $("#fjReprendre").hidden = !(c.save && partieGardee(c.save));
    // 13/12 : défi Magnético du jour (mêmes mots pour tous, une partie classée par jour)
    { const d = $("#fjDefi"); d.hidden = j.id !== "mg"; d.disabled = false; d.classList.remove("fait");
      if (j.id === "mg") { $("#fjDefiS").textContent = "10 mots, les mêmes pour tous";
        api("mgdj", { op: "etat" }).then(r => { d.dataset.jour = r.jour;
          if (r.moi) { d.classList.add("fait"); $("#fjDefiS").textContent = "Fait : " + r.moi.s + " pts · " + r.moi.rang + (r.moi.rang === 1 ? "er" : "e") + " sur " + r.nb; }
          else $("#fjDefiS").textContent = "10 mots · " + (r.nb ? r.nb + " joueur" + (r.nb > 1 ? "s" : "") + " aujourd'hui" : "sois le premier aujourd'hui" + N + "!"); }).catch(() => {});
        d.onclick = () => { if (!ME) { bulle("Crée ton pseudo pour jouer le défi."); return; }
          if (d.classList.contains("fait")) { bulle("Déjà joué. Reviens demain" + N + "!"); return; }
          if (!d.dataset.jour) return; fermeFens(); ouvreNatif("mg", { defi: d.dataset.jour }); }; } }
    $("#fjReprendre").onclick = () => { fermeFens(); ouvreNatif(j.id, { reprendre: true }); };
    // 04/12 : choisir un niveau ne lance plus la partie ; on lance avec « Jouer seul », « Défier des amis » ou « Défier un inconnu »
    $("#fjNivT").hidden = !c.nv; $("#fjNiv").hidden = !c.nv;
    let niv = c.nv ? RT.niveaux($("#fjNiv"), c.nv, dernier, v => { niv = v; LS.set(cle, v); }) : "";
    if (c.nv) LS.set(cle, niv);
    $("#fjSeul").textContent = c.seul || "Jouer seul";
    $("#fjSeul").onclick = () => { fermeFens();
      if (j.act) { location.href = j.url + "#niv/" + niv; return; }
      if (j.id === "ml") return jouerSolo(); ouvreNatif(j.id, { niv }); };
    $("#fjBot").hidden = !c.bot; $("#fjBot").onclick = () => { fermeFens(); ouvreNatif(j.id, { niv, bot: true }); };   // 06/12 : Mots fléchés contre l'ordinateur
    $("#fjMulti").hidden = !c.multi; $("#fjMulti").onclick = () => { fermeFens(); RT.choisir(c.multi, niv || "normal"); };
    $("#fjRapide").hidden = !c.multi; $("#fjRapideT").textContent = "Défier un inconnu";
    $("#fjRapide").onclick = () => { fermeFens(); RT.inconnu(c.multi, niv || "normal", () => $("#fjSeul").onclick()); };   // 27/12 : tous les jeux à plusieurs
    const cj = $("#fjCj"), et = COMMENT[j.id];
    const regles = () => { fermeFens(); montre("regles"); ouvreRegle(REGLES.findIndex(r => r.dataset.i === (j.id === "bm" ? "bombe" : j.id))); };   // 30/12 : par le nom du jeu ; les numéros étaient décalés d'un cran
    cj.innerHTML = et ? et.map(t => "<li>" + esc(t) + "</li>").join("") + '<li class="fj-cj-plus"><button class="lien" type="button">Toutes les règles</button></li>' : "";
    if (et) cj.querySelector(".fj-cj-plus button").onclick = regles;
    const montreCj = on => { cj.hidden = !on; $("#fjP").hidden = on && !!et; $("#fjRegles").textContent = on ? "Masquer" : "Comment jouer ?"; $("#fjRegles").setAttribute("aria-expanded", on ? "true" : "false"); };
    montreCj(!!et && !LS.get("mp-cj-" + j.id)); if (et) LS.set("mp-cj-" + j.id, "1");   // la 1re fois, les explications sont déjà ouvertes
    $("#fjRegles").onclick = () => { if (!et) return regles(); montreCj(cj.hidden); };
    ouvreFen("#fenJeu");
  }
  // ---------- jeux recréés dans l'appli (jeu_mg.js, jeu_mm.js, jeu_fl.js) ----------
  let JEU_ACTIF = null;
  const chargeScript = u => new Promise((ok, ko) => { if (!u) return ko(new Error("fichier")); if (chargeScript.fait[u]) return ok(); const e = document.createElement("script"); e.src = u; e.onload = () => { chargeScript.fait[u] = 1; ok(); }; e.onerror = () => ko(new Error("Pas de connexion. Réessaie.")); document.head.appendChild(e); });
  chargeScript.fait = {};
  const NOMS = { mg: "Magnético", mm: "Mots mêlés", fl: "Mots fléchés", bm: "Bombe à mots" };
  async function ouvreNatif(id, opts) {
    if (!(window.JEUX_APPLI || {})[id]) await PAGE_PRETE;
    const J = (window.JEUX_APPLI || {})[id]; if (!J) return bulle("Ce jeu arrive.");
    quitteJeu(); montre("jeu"); $("#jeuT").textContent = NOMS[id]; $("#jeuS").textContent = opts.partie ? "À plusieurs" : ""; $("#jeuScore").textContent = "0";
    $("#jeuCorps").className = "jeu-corps jeu-" + id; $("#jeuCorps").innerHTML = '<p class="vide charge"><i></i>Chargement de la partie…</p>'; $("#jeuBande").hidden = !opts.partie; $("#jeuBande").innerHTML = "";
    try { if (J.donnees) await J.donnees(opts); } catch (e) { $("#jeuCorps").innerHTML = '<p class="vide">' + esc(e.message) + "</p>"; return; }
    RT.ou(id);
    JEU_ACTIF = J; J.id = id; retiens({ id, partie: opts.partie || "" }); scoreAvant = 0;
    J.ouvre({ corps: $("#jeuCorps"), bande: $("#jeuBande"), sous: t => { $("#jeuS").textContent = t; }, score: n => { const e = $("#jeuScore"); if (window.FX && +n > scoreAvant) FX.autour(e, 4); scoreAvant = +n || 0; e.textContent = n; e.classList.remove("pop"); void e.offsetWidth; e.classList.add("pop"); },
      api, bulle, SONS, confettis, esc, N, LS, pts, moi: () => ME, chargeScript, D: window.APPLI_D || {},
      fin: o => finNatif(id, o), accueil: () => montre("accueil"), skin: () => skinImg(moiSkin) }, opts);
  }
  $("#jeuRetour").onclick = () => { if (enPartie()) return demandeQuitter(); montre("accueil"); };
  // fin d'une partie seule (les parties à plusieurs ont leur propre écran de fin, partie.js)
  function finNatif(id, o) {
    window.__suivi && window.__suivi("fini");   // 26/12 : partie terminée comptée par lien de suivi, même sans pseudo
    SS.set("mp-jeu-encours", "");
    $("#finPop").src = o.bon ? "/d/pop-victoire-d9b3c764d3.webp" : "/d/pop-saut-097d07117c.webp";
    // 19/12 (Juvenal : « ergonomie et gaming ») : record personnel par jeu et par niveau (parties seul) — « Nouveau record ! » ou « Record : X »
    let rec = "", neuf = false;
    if (o.score != null && o.niv && !o.sansRecord) { const k = "mp-rec-" + id + "-" + o.niv + (o.bot ? "-bot" : ""), avant = Number(LS.get(k)) || 0;
      if (o.score > avant) { LS.set(k, String(o.score)); if (avant > 0) { neuf = true; rec = '<div class="fin-rec neuf">Nouveau record' + N + '! <small>Avant : ' + pts(avant) + "</small></div>"; } }
      else rec = '<div class="fin-rec">Ton record : ' + pts(avant) + (avant > o.score ? " · <b>plus que " + pts(avant - o.score) + "</b> pour le battre" : "") + "</div>"; }   // 19/12 (ChatGPT) : un objectif clair pour la prochaine partie
    $("#finT").textContent = o.titre; $("#finS").textContent = o.score != null ? pts(o.score) : ""; $("#finN").innerHTML = o.texte || ""; $("#finM").innerHTML = rec + (o.detail || "");
    $("#finCl").innerHTML = ""; $("#finAccueil").hidden = false; finInscr(false, 0); $("#finRejouer").textContent = "Rejouer"; FIN_REJOUER = () => ouvreNatif(id, { niv: o.niv, bot: !!o.bot }); if (o.bon || neuf) { confettis(neuf && !o.bon ? 50 : 80); SONS.victoire(); } else SONS.perdu();
    ouvreFen("#fin");
  }
  let FIN_REJOUER = null;
  // une partie à plusieurs lancée par un défi : #partie/<jeu>/<code>
  function ouvrePartie(h) { const m = String(h).match(/^(mg|mm|fl|bm)\/([A-Z]{6})$/); if (!m) return; history.replaceState(null, "", "#accueil"); ouvreNatif(m[1], { partie: m[2] }); }
  window.RT_ALLER = go => {
    if (["mg", "mm", "fl", "bm"].includes(go.jeu)) { fermeFens(); ouvreNatif(go.jeu, { partie: go.code }); return true; }
    if (go.jeu === "ml") { fermeFens(); lanceCourse("cjoin", go.code); return true; }
    return false;
  };
  window.RT_SALON = () => montre("salon"); window.RT_PROFIL = () => montre("profil");
  $("#fenJeuX").onclick = () => fermeFens();

  // ---------- 06/12 : COURONNES — Roi ou Reine du jour, de la semaine, du mois ----------
  let COUR = null;
  const COUR_K = { d: "du jour", w: "de la semaine", m: "du mois" }, COUR_L = { d: "Jour", w: "Semaine", m: "Mois" };
  const titreDe = (k, t) => (t === "reine" ? "Reine " : "Roi ") + COUR_K[k];
  const perTxt = (k, per) => { try { if (k === "d") return new Date(per + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
    if (k === "w") return "semaine du " + new Date(per + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
    return new Date(per + "-15T12:00:00").toLocaleDateString("fr-FR", { month: "long", year: "numeric" }); } catch (e) { return per; } };
  // une médaille-pièce : pièce d'or crénelée, couronne au centre, ruban dans la couleur de la période
  const medCour = (k, n, cls) => '<span class="cmed k-' + k + (n ? "" : " zero") + (cls ? " " + cls : "") + '"><span class="cm-ruban" aria-hidden="true"></span><span class="cm-piece"><span class="cm-in">' + RT.icone("couronne") + '</span></span><span class="cm-l">' + COUR_L[k] + "</span>" + (n > 1 ? '<span class="cm-n">×' + n + "</span>" : "") + "</span>";
  function peintPtProfil() { const e = $("#ptProfil"); if (e) e.hidden = !(COUR && COUR.neuf > 0); }
  // à l'ouverture de l'appli : une nouvelle couronne se fête (une seule fois)
  function fete() {
    if (!COUR || !COUR.neuf || !COUR.h || !COUR.h[0]) return; const e = COUR.h[0]; if (LS.get("mp-cour-fete") === String(e.t)) return; LS.set("mp-cour-fete", String(e.t));
    $("#fcMed").innerHTML = medCour(e.k, 1, "grand"); $("#fcT").textContent = "Bravo" + N + "!";
    $("#fcTxt").innerHTML = "Tu es <b>" + titreDe(e.k, COUR.titre) + "</b><br>" + esc(perTxt(e.k, e.per)) + " · " + pts(e.pts) + (e.n > 1 ? "<br>1er sur " + e.n + " joueurs" : "") + "<br>Ta couronne est sur ton profil.";
    $("#fcGo").onclick = () => { fermeFens(); montre("profil"); };
    setTimeout(() => { ouvreFen("#fenCour"); confettis(90); if (SONS.victoire) SONS.victoire(); }, 600);
  }
  // les derniers couronnés, vus par tous (classement et accueil)
  function courDer(o) {
    return ["d", "w", "m"].filter(k => o && o[k]).map(k => { const x = o[k]; return '<li data-n="' + esc(x.name) + '">' + medCour(k, 1, "mini") + vignette(x.skin, x.name, false, 42) + '<span class="cd-t"><b>' + esc(x.name) + (ME && x.name === ME.name ? " (toi)" : "") + "</b><small title=\"" + esc(perTxt(k, x.per)) + "\">" + esc(x.titre) + '</small></span><span class="cd-p">' + pts(x.pts) + "</span></li>"; }).join("");
  }

  // ---------- classement : général / semaine / aujourd'hui, ta carte, rois de la semaine ----------
  let PERIODE = "d";   // 06/12 (Juvenal) : Aujourd'hui d'abord, puis Semaine, puis Général
  const JEU_ID = { rebus: "rb", cascade: "cs", liberepop: "lp", laronde: "lr", billepop: "bp", bombe: "bombe", serpent: "sp", tranche: "tm", vraifaux: "vf", motdujour: "md", motlibre: "ml", magnetico: "mg", fleches: "fl", meles: "mm", enigme: "enigme", mot: "md" };
  const JEU_IC = new Proxy({}, { get: (_, k) => RT.icone(JEU_ID[k] || "etoile") });   // icônes au trait (plus d'émojis)
  const AIDE = { m: "", g: "Tous tes points depuis le début.", w: "", d: "" };
  // 06/12 : compte à rebours des classements qui se terminent
  const finJour = () => { const n = new Date(), m = new Date(n); m.setHours(24, 0, 0, 0); const h = Math.floor((m - n) / 36e5), mn = Math.floor((m - n) % 36e5 / 6e4); return h ? "Fin dans " + h + " h " + String(mn).padStart(2, "0") : "Fin dans " + mn + " min"; };
  const PODIUM_T = { g: "Champion du moment", w: "En tête de la semaine", d: "En tête aujourd'hui", m: "En tête du mois" };
  const finMois = () => { const n = new Date(), f = new Date(n.getFullYear(), n.getMonth() + 1, 1), j = Math.ceil((f - n) / 864e5); return j <= 1 ? "Fin du mois ce soir à minuit" : "Fin du mois dans " + j + " jours"; };
  const SACRE = { d: "Le 1er gagne une couronne à minuit.", w: "Le 1er gagne une couronne dimanche.", m: "Le 1er gagne une couronne en fin de mois." };
  const finSemaine = () => { const j = (8 - new Date().getDay()) % 7 || 7; return j === 1 ? "Fin de la semaine ce soir à minuit" : "Fin de la semaine dans " + j + " jours"; };
  const vignette = (skin, nom, actif, taille) => '<span class="av" style="width:' + taille + "px;height:" + taille + "px;font-size:" + Math.round(taille * 0.46) + 'px">' + (skinImg(skin) ? '<img src="' + skinImg(skin) + '" alt="">' : esc((nom || "?").slice(0, 1))) + (actif ? '<i class="enligne" title="A joué il y a moins d\'une heure"></i>' : "") + "</span>";
  const tendance = t => !t ? "" : t > 0 ? '<span class="tend up" title="Places gagnées depuis ce matin">▲' + t + "</span>" : '<span class="tend down" title="Places perdues depuis ce matin">▼' + -t + "</span>";
  const LAURIER = '<svg class="pd-lau" viewBox="0 0 40 80" aria-hidden="true"><path d="M30 77C12 62 8 32 24 3" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><g fill="currentColor"><ellipse cx="22" cy="66" rx="7.5" ry="3.4" transform="rotate(-35 22 66)"/><ellipse cx="14" cy="54" rx="7.5" ry="3.4" transform="rotate(-55 14 54)"/><ellipse cx="10" cy="41" rx="7.5" ry="3.4" transform="rotate(-70 10 41)"/><ellipse cx="10" cy="28" rx="7.5" ry="3.4" transform="rotate(-85 10 28)"/><ellipse cx="14" cy="15" rx="7.5" ry="3.4" transform="rotate(-100 14 15)"/><ellipse cx="20" cy="5" rx="7.5" ry="3.4" transform="rotate(-115 20 5)"/><ellipse cx="32" cy="62" rx="6.5" ry="3" transform="rotate(35 32 62)"/><ellipse cx="24" cy="50" rx="6.5" ry="3" transform="rotate(15 24 50)"/><ellipse cx="20" cy="37" rx="6.5" ry="3" transform="rotate(0 20 37)"/><ellipse cx="20" cy="24" rx="6.5" ry="3" transform="rotate(-15 20 24)"/><ellipse cx="24" cy="11" rx="6.5" ry="3" transform="rotate(-30 24 11)"/></g></svg>';
  const FUSEE = '<svg class="cl-fusee" viewBox="0 0 32 32" aria-hidden="true"><path d="M8 24c-2 1-4 4-4 4s3-2 4-4z" fill="#ffb347"/><path d="M6 26c2-5 4-7 6-8l2 2c-1 2-3 4-8 6z" fill="#ff7a3d"/><path d="M12 17c4-8 10-12 16-13-1 6-5 12-13 16z" fill="#f2f0ff"/><path d="M12 17l3 3c-2 1-4 1-5 0 0-1 1-2 2-3z" fill="#c9c3ff"/><circle cx="21" cy="11" r="2.6" fill="#2ec4b6" stroke="#5b3fa8" stroke-width="1.2"/><path d="M14 11l-4 1-2 3 4-1zM21 18l-1 4-3 2 1-4z" fill="#ff5d8f"/></svg>';
  function prochainePalier(n) { for (const p of [3, 7, 14, 30, 60, 100]) if (n < p) return p; return n + 50; }
  $$("#cOng button").forEach(b => b.onclick = () => { PERIODE = b.dataset.p; $$("#cOng button").forEach(x => { x.classList.toggle("on", x === b); x.setAttribute("aria-selected", x === b ? "true" : "false"); }); chargeClassement(); });
  async function chargeClassement() {
    const box = $("#clt"), per = PERIODE; $("#cAide").textContent = AIDE[per] + (per === "w" ? " " + finSemaine() + "." : "");
    let r; try { r = await api("stats", { periode: per }); } catch (e) { box.innerHTML = '<p class="vide">' + esc(e.message) + "</p>"; return; }
    if (per !== PERIODE) return;
    const J = r.jeux || {};
    const fuseeN = per === "g" ? (r.lignes.slice(3).filter(l => l.sem > 0).sort((a, b) => b.sem - a.sem)[0] || {}).name : null;   // 13/12 : la plus forte progression de la semaine
    // 27/12 : une barre de points par joueur (par rapport au 1er) à la place des petites infos coupées ; sa fiche donne le reste
    const maxP = Math.max(1, ...r.lignes.map(l => l.pts));
    const ligne = (l, rang, moi) => '<li data-n="' + esc(l.name) + '" class="' + (moi ? "moi" : "") + '"><span class="rg">' + rang + "</span>" + vignette(l.skin, l.name, l.actif, 38) +
        '<span class="nm"><span class="n1">' + esc(l.name) + (moi ? " (toi)" : "") + (per === "g" ? tendance(l.tend) : "") + (l.name === fuseeN ? FUSEE : "") + (l.serie >= 2 ? '<span class="n-s" title="Jours de suite">' + RT.icone("flamme", "or") + l.serie + "</span>" : "") + '</span><span class="n-b"><i style="width:' + Math.max(3, Math.round(100 * l.pts / maxP)) + '%"></i></span></span>' +
        '<span class="pt"><b>' + pts(l.pts) + "</b></span></li>";
    // 06/12 : les 3 premiers sur un podium, la liste commence à la 4e place
    const pod = $("#podium"), top3 = r.lignes.slice(0, 3);
    if (top3.length) { pod.hidden = false; pod.dataset.p = per;
      // 13/12 (maquette de ChatGPT, « Juvenal : plus magnifique, attrayant, dynamique ») : rayons et halo derrière le 1er, lauriers autour des 3 avatars
      const marche = (l, rang) => !l ? '<div class="pd-place vide"></div>' : '<button type="button" class="pd-place r' + rang + (ME && l.name === ME.name ? " moi" : "") + '" data-n="' + esc(l.name) + '">' + (rang === 1 ? '<span class="pd-rayons" aria-hidden="true"></span><span class="pd-cour" aria-hidden="true">' + RT.icone("couronne", "or") + "</span>" : "") + '<span class="pd-avw">' + LAURIER + LAURIER.replace('class="pd-lau"', 'class="pd-lau dr"') + vignette(l.skin, l.name, l.actif, rang === 1 ? 70 : 54) + "</span>" +
        '<b class="pd-n">' + esc(l.name) + (ME && l.name === ME.name ? " (toi)" : "") + '</b><span class="pd-p">' + pts(l.pts) + '</span><span class="pd-socle"><i>' + rang + "</i></span></button>";
      pod.innerHTML = '<div class="pd-h"><b>' + PODIUM_T[per] + "</b>" + (per !== "g" ? '<span class="pd-fin">' + RT.icone("flamme") + (per === "d" ? finJour() : per === "m" ? finMois() : finSemaine()) + "</span>" : "") + '</div><p class="pd-aide">' + AIDE[per] + (SACRE[per] ? " <b>" + SACRE[per] + "</b>" : "") + "</p>" +
        '<div class="pd-marches">' + marche(top3[1], 2) + marche(top3[0], 1) + marche(top3[2], 3) + "</div>";
      $$("#podium [data-n]").forEach(b => b.onclick = () => ouvreFiche(b.dataset.n)); }
    else pod.hidden = true;
    $("#cAide").hidden = true;
    const reste = r.lignes.slice(3), h = reste.map((l, i) => ligne(l, i + 4, ME && l.name === ME.name)).join("");
    const vide = per === "d" ? "Personne n'a joué. Prends la tête" + N + "!" : per === "m" ? "Personne n'a joué. Prends la tête" + N + "!" : per === "w" ? "Personne n'a joué. Prends la tête" + N + "!" : "Le classement est vide : sois le premier" + N + "!";
    // toucher un joueur : sa fiche (statistiques, adversaires, dernières parties)
    setTimeout(() => $$("#clt li[data-n]").forEach(li => { li.style.cursor = "pointer"; li.onclick = () => ouvreFiche(li.dataset.n); }), 0);
    box.innerHTML = r.lignes.length ? (h ? '<ol class="clt">' + h + "</ol>" : "") + (reste.length > 5 ? '<button class="lien" id="clPlus" type="button">Voir plus</button>' : "") + '<p class="nb">' + r.joueurs + " joueur" + (r.joueurs > 1 ? "s" : "") + (per === "g" ? " au classement" : per === "w" ? " cette semaine" : per === "m" ? " ce mois-ci" : " aujourd'hui") + ' · <i class="enligne"></i> a joué dans l\'heure</p>' : '<p class="vide">' + vide + "</p>";
    if ($("#clPlus")) { $("#clt .clt").classList.add("court"); $("#clPlus").onclick = e => { $("#clt .clt").classList.remove("court"); e.currentTarget.remove(); }; }
    // ta carte : ta place, tes points, et une barre jusqu'au joueur à dépasser
    const c = $("#maCarte");
    if (!ME) { c.hidden = false; c.innerHTML = '<div class="mc-l"><b>Et toi, quelle place ?</b><span>Crée ton pseudo pour entrer au classement.</span></div><button class="btn jaune" type="button" id="mcGo">Créer mon pseudo</button>'; $("#mcGo").onclick = () => montre("profil"); }
    else {
      const m = r.me, tete = m && m.rank === 1, but = tete ? 100 : m && r.devant ? Math.max(4, Math.min(99, 100 * m.pts / Math.max(1, r.devant.pts))) : 0;
      c.hidden = false;
      c.innerHTML = '<div class="mc-h">' + vignette(moiSkin, ME.name, false, 48) + '<div class="mc-l"><b>' + (m ? m.rank + (m.rank === 1 ? "re" : "e") + " place" : "Pas encore classé") + "</b><span>" + (tete ? "Tu es en tête" + N + "!" : m && r.devant ? (r.ecart > 0 ? "Encore " + pts(r.ecart) + " pour dépasser " : "À égalité avec ") + esc(r.devant.name) : "Joue une partie pour entrer.") + "</span></div>" + (m ? '<span class="mc-p">' + pts(m.pts) + "</span>" : "") + "</div>" + (m ? '<span class="mc-b" aria-hidden="true"><i style="width:' + but.toFixed(0) + '%"></i></span>' : "");
    }
    // 13/12 : les points montent comme un compteur, et quelques confettis tombent sur le podium
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
      $$("#podium .pd-p, #maCarte .mc-p").forEach(el => { const t = el.textContent, v = parseInt(t.replace(/\D/g, ""), 10); if (!v || v < 10) return; const t0 = performance.now();
        const fin = t.replace(/^[\d\s\u202f\u00a0]+/, "");
        const pas = now => { const k = Math.max(0, Math.min(1, (now - t0) / 650)), e = 1 - Math.pow(1 - k, 3); el.textContent = Math.round(v * e).toLocaleString("fr-FR") + "\u00a0" + fin; if (k < 1) requestAnimationFrame(pas); else el.textContent = t; };
        requestAnimationFrame(pas); });
      if (!pod.hidden) { const coul = ["#ffd23f", "#2ec4b6", "#ff5d8f", "#ffffff", "#ff8a3d"];
        for (let i = 0; i < 18; i++) { const cf = document.createElement("i"); cf.className = "pd-conf"; cf.style.left = (8 + Math.random() * 84) + "%"; cf.style.background = coul[i % coul.length];
          cf.style.animationDelay = (0.5 + Math.random() * 0.6) + "s"; cf.style.setProperty("--r", (Math.random() * 540 - 270) + "deg"); cf.style.setProperty("--dx", (Math.random() * 60 - 30) + "px"); pod.appendChild(cf); setTimeout(() => cf.remove(), 3200); } }
    }
    // champion de la semaine
    const cs = $("#champSem");
    if (false && r.champSemaine && per === "w") { cs.hidden = false; cs.innerHTML = vignette(r.champSemaine.skin, r.champSemaine.name, false, 46) + '<div class="t"><small>' + RT.icone("trophee") + ' Champion de la semaine</small><b>' + esc(r.champSemaine.name) + '</b><span>' + pts(r.champSemaine.pts) + " depuis lundi · " + finSemaine().toLowerCase() + "</span></div>"; }
    else cs.hidden = true;
    // 06/12 : les derniers couronnés (visibles par tous)
    const cd = $("#courDer"), cdh = courDer(r.couronnes);
    cd.hidden = !cdh; if (cdh) { cd.innerHTML = '<h2 class="titre-s sl-titre">Les derniers couronnés</h2><ul class="cd-l">' + cdh + "</ul>"; $$("#courDer [data-n]").forEach(li => li.onclick = () => ouvreFiche(li.dataset.n)); }
    // rois de chaque jeu
    $("#roisT").hidden = !r.rois.length || per !== "w"; $("#rois").hidden = per !== "w";
    $("#rois").innerHTML = r.rois.map(x => '<div class="roi"><span class="ro-ic">' + (JEU_IC[x.jeu] || "") + "</span>" + vignette(x.skin, x.name, false, 42) + '<b>' + esc(x.name) + (ME && x.name === ME.name ? " (toi)" : "") + "</b><span>" + esc(x.nom) + '</span><span class="ro-p">' + pts(x.pts) + "</span></div>").join("");
  }

  // ---------- 29/11 : onglet Salon — les joueurs connectés de ton salon, défis, invitations, demandes ----------
  let MES_SALONS = null, SAL_OUVERT = false, SAL_ONG = "";   // 27/12 : avec un salon, deux boutons (Amis, Salon) au lieu d'une longue page
  const MULTI_JEUX = [["vf", "Vrai ou faux"], ["tm", "Tranche-mots"], ["mg", "Magnético"], ["mm", "Mots mêlés"], ["fl", "Mots fléchés"], ["ml", "Mot libre (course)"], ["bm", "Bombe à mots"]];
  function choixJeu(pre) {
    ouvreFen("#fenChoixJeu");
    $("#cjListe").innerHTML = MULTI_JEUX.filter(([id]) => !(pre && pre.length > 1 && RT.MAXJ[id] < pre.length + 1)).map(([id, nom]) => '<button class="btn" type="button" data-j="' + id + '">' + RT.icone(id) + esc(nom) + "</button>").join("");
    $$("#cjListe button").forEach(b => b.onclick = () => { fermeFens(); RT.choisir(b.dataset.j, LS.get("mp-defi-niv") || "normal", pre); });
  }
  // 27/12 (Juvenal) : amis — demandes reçues, amis (en ligne d'abord), joueurs en ligne à qui proposer. En haut de l'onglet Salon, avec ou sans salon
  let SUG = [], SUG_T = 0, AMIS_TOUS = false;
  async function chargeSug(force) { if (!ME || (!force && Date.now() - SUG_T < 20e3)) return; SUG_T = Date.now(); try { const r = await api("sal", { op: "amis" }); SUG = r.enLigne || []; if (RT.dernier) { RT.dernier.amis = r.amis; RT.dernier.demandes = r.demandes; } } catch (e) {} if (VUE === "salon" && MES_SALONS) peintSalon(RT.dernier); }
  window.RT_AMIS = () => chargeSug(true);
  function amisHTML(r) {
    const amis = (r && r.amis) || [], dem = (r && r.demandes) || [], sug = SUG.filter(x => !amis.some(a => a.name === x.name) && !dem.includes(x.name)), co = amis.filter(a => a.enLigne).length, l = AMIS_TOUS ? amis : amis.slice(0, 6);
    let h = '<section class="sl-amis"><h2 class="titre-s sl-titre">Mes amis <span class="sl-n">' + amis.length + "</span></h2>";
    if (dem.length) h += '<ul class="membres sl-demandes">' + dem.map(n => '<li class="on">' + vignette("", n, false, 44) + '<span class="nm"><b>' + esc(n) + '</b><small>veut être ton ami</small></span><span class="sl-dem-b"><button class="btn petit jaune" type="button" data-aok="' + esc(n) + '">Accepter</button><button class="btn petit" type="button" data-anon="' + esc(n) + '">Refuser</button></span></li>').join("") + "</ul>";
    h += amis.length ? '<ul class="membres">' + l.map(a => '<li class="' + (a.enLigne ? "on" : "") + '" data-fiche="' + esc(a.name) + '">' + vignette(a.skin, a.name, a.enLigne, 46) + '<span class="nm"><b>' + esc(a.name) + "</b><small>" + (a.enLigne ? (a.joue ? "joue à " + esc(a.joue) : "en ligne" + (RT.OU[a.ou] ? " · " + RT.OU[a.ou] : "")) : "hors ligne") + '</small></span><button class="btn petit' + (a.enLigne ? " jaune" : "") + '" type="button" data-d="' + esc(a.name) + '">' + RT.icone("defi") + "Défier</button></li>").join("") + "</ul>" + (amis.length > l.length ? '<button class="lien-bas" id="amTous" type="button">Voir mes ' + amis.length + " amis</button>" : "")
      : '<p class="sl-aide">Ajoute des joueurs et défie-les.</p>';
    h += '<div class="ligne-btn"><button class="btn' + (amis.length ? "" : " jaune") + '" id="amPlus" type="button">' + RT.icone("plus") + "Ajouter un ami</button></div>";
    if (sug.length) h += '<h3 class="sous sl-sug">En ligne maintenant</h3><ul class="membres">' + sug.slice(0, 5).map(x => '<li class="on" data-fiche="' + esc(x.name) + '">' + vignette(x.skin, x.name, true, 46) + '<span class="nm"><b>' + esc(x.name) + '</b><small>joue sur Motipop</small></span><button class="btn petit" type="button" data-plus="' + esc(x.name) + '"' + (x.envoyee ? " disabled" : "") + ">" + (x.envoyee ? "Demandé" : "+ Ami") + "</button></li>").join("") + "</ul>";
    return h + "</section>";
  }
  async function chargeSalon() {
    SAL_OUVERT = true; const box = $("#salonCorps"); chargeSug();
    if (!ME) { box.innerHTML = '<section class="carte sl-vide"><img src="/d/pop-saut-097d07117c.webp" alt="" width="130" height="130"><h2 class="titre-s" style="margin-top:0">Ton salon</h2><p class="muet">Joue avec ta famille et tes amis.</p><button class="btn jaune" id="sPseudo" type="button">Créer mon pseudo</button></section>'; $("#sPseudo").onclick = () => montre("profil"); return; }
    if (!MES_SALONS) box.innerHTML = '<p class="vide">Chargement…</p>';
    try { MES_SALONS = (await api("salons")).salons || []; if (VUE === "salon") LS.set("mp-salon-dem", demSig()); peintPtSalon(); } catch (e) { box.innerHTML = '<p class="vide">' + esc(e.message) + "</p>"; return; }
    if (!RT.salon() && MES_SALONS.length) RT.setSalon(MES_SALONS[0].code);
    if (RT.salon() && !MES_SALONS.some(x => x.code === RT.salon())) RT.setSalon(MES_SALONS[0] ? MES_SALONS[0].code : "");
    peintSalon(RT.dernier);
  }
  function peintSalon(r) {
    if (VUE !== "salon" || !ME || !MES_SALONS) return;
    const box = $("#salonCorps"), cur = MES_SALONS.find(x => x.code === RT.salon()), info = r && r.salon && r.salon.code === RT.salon() ? r.salon : null;
    let h = "";
    // 06/12 : onglet Salon refait (en-tête coloré avec les visages du salon, code d'accès en tuiles Motipop,
    // demandes d'entrée en haut, « Quitter le salon » discret en bas)
    const tuiles = t => '<span class="sl-tuiles">' + [...String(t || "")].map(c => "<i>" + esc(c) + "</i>").join("") + "</span>";
    const nb = (n, m) => '<span class="sl-n">' + n + "</span>";
    if (!cur) {
      if (MES_SALONS.length) h += '<section class="sl-hero"><div class="sl-h-txt"><small>Ton salon</small><b>Choisis un salon</b><span>Touche un salon dans la liste ci-dessous.</span></div></section>';
      else h += '<section class="sl-hero sl-accueil"><div class="sl-illu" aria-hidden="true"><i>M</i><i>O</i><i>T</i><b>' + RT.icone("groupe") + '</b></div>' +
        '<b class="sl-gros">Jouez en famille</b><p>Défiez-vous en direct.</p>' +
        '<ol class="sl-etapes"><li><i>1</i>Crée ton salon</li><li><i>2</i>Envoie l\'invitation</li><li><i>3</i>Défiez-vous</li></ol>' +
        '<div class="ligne-btn col"><button class="btn jaune" id="sCree" type="button">' + RT.icone("plus") + 'Créer un salon</button><button class="btn sl-blanc" id="sRejoint" type="button">' + RT.icone("cle") + 'Rejoindre un salon</button></div></section>';
    } else {
      const mem = info ? info.membres : [], co = mem.filter(m => m.enLigne).length;
      const tri = [...mem].sort((a, b) => (b.name === ME.name) - (a.name === ME.name) || (b.enLigne ? 1 : 0) - (a.enLigne ? 1 : 0));
      const pile = tri.filter(m => m.enLigne).concat(tri.filter(m => !m.enLigne)).slice(0, 5);
      h += '<section class="sl-hero"><div class="sl-h-txt"><small>Salon choisi</small><b>' + esc(cur.name) + "</b>" +
        '<span class="sl-co">' + (info ? '<i class="sl-pt' + (co > 1 ? " on" : "") + '"></i>' + co + " connecté" + (co > 1 ? "s" : "") + " · " + mem.length + " membre" + (mem.length > 1 ? "s" : "") : "…") + "</span></div>" +
        (pile.length ? '<div class="sl-pile" aria-hidden="true">' + pile.map(m => vignette(m.skin, m.name, m.enLigne, 46)).join("") + (mem.length > 5 ? '<span class="av sl-plus">+' + (mem.length - 5) + "</span>" : "") + "</div>" : "") +
        '<button class="btn jaune sl-defi" id="sDefi" type="button">' + RT.icone("defi") + "Lancer un défi</button>" +
        (cur.role === "owner" ? '<button class="btn sl-partage" id="sPartage" type="button">' + RT.icone("envoi") + "Partager le lien du salon</button>" : "") + "</section>";
      if (cur.role === "owner" && cur.pend && cur.pend.length) h += '<section class="carte sl-dem"><h3 class="sous">Demandes d\'entrée ' + nb(cur.pend.length) + '</h3><ul class="membres">' + cur.pend.map(n => "<li>" + vignette("", n, false, 44) + '<span class="nm"><b>' + esc(n) + '</b><small>veut entrer dans le salon</small></span><span class="sl-dem-b"><button class="btn petit jaune" type="button" data-ok="' + esc(n) + '">Accepter</button><button class="btn petit" type="button" data-non="' + esc(n) + '">Refuser</button></span></li>').join("") + "</ul></section>";
      h += '<h2 class="titre-s sl-titre">Les joueurs ' + nb(mem.length) + '</h2><ul class="membres sl-mem">' + tri.map(m => {
        const st = m.name === ME.name ? "toi" : m.enLigne ? (m.joue ? "joue à " + esc(m.joue) : "en ligne" + (RT.OU[m.ou] ? " · " + RT.OU[m.ou] : "")) : "hors ligne";
        return '<li class="' + (m.enLigne ? "on" : "") + (m.name === ME.name ? " moi" : "") + '">' + vignette(m.skin, m.name, m.enLigne, 46) + '<span class="nm"><b>' + esc(m.name) + (m.name === info.resp ? ' <span class="resp">responsable</span>' : "") + "</b><small>" + st + "</small></span>" +
          (m.name !== ME.name && m.enLigne ? '<button class="btn petit jaune" type="button" data-d="' + esc(m.name) + '">' + RT.icone("defi") + "Défier</button>" : "") + "</li>";
      }).join("") + "</ul>";
      if (cur.role === "owner") h += '<section class="carte sl-inv"><h3 class="sous">Inviter des proches</h3><p class="muet">Un lien, et ils entrent.</p><p class="code-acces"><small>Code d\'accès</small>' + tuiles(cur.acode) + '</p><button class="btn jaune" id="sInvite" type="button">' + RT.icone("envoi") + "Envoyer l\'invitation</button><button class=\"lien-bas\" id=\"sCode\" type=\"button\">Changer le lien</button></section>";
    }
    if (MES_SALONS.length) h = '<section class="sl-mes"><h2 class="titre-s sl-titre">Mes salons ' + nb(MES_SALONS.length) + '</h2><p class="sl-aide"></p><div class="salons">' + MES_SALONS.map(x => '<button type="button" class="' + (x.code === RT.salon() ? "on" : "") + '" data-s="' + esc(x.code) + '"><span class="sl-ini" aria-hidden="true">' + esc((x.name || "?").replace(/^(salon|famille)\s+(de\s+)?/i, "").slice(0, 1).toUpperCase()) + "</span><span class=\"sl-st\"><b>" + esc(x.name) + "</b><small>" + (x.role === "owner" ? "ton salon" : "membre") + (x.live ? " · " + x.live + " en ligne" : "") + "</small></span>" + (x.code === RT.salon() ? '<span class="sl-ok" aria-label="salon choisi">' + RT.icone("juste") + "</span>" : "") + "</button>").join("") + "</div>" +
      '<div class="ligne-btn sl-2"><button class="btn" id="sCree" type="button">' + RT.icone("plus") + 'Créer</button><button class="btn" id="sRejoint" type="button">' + RT.icone("cle") + "Rejoindre</button></div></section>" + h;
    if (cur && cur.role !== "owner") h += '<button class="sl-quitte" id="sQuitte" type="button">Quitter le salon « ' + esc(cur.name) + " »</button>";
    if (cur && cur.role === "owner") h += '<button class="sl-quitte" id="sSuppr" type="button">Supprimer le salon « ' + esc(cur.name) + " »</button>";
    if (!MES_SALONS.length) box.innerHTML = amisHTML(r || RT.dernier) + h;
    else {
      const der = r || RT.dernier || {}, da = (der.demandes || []).length, ds = MES_SALONS.reduce((t, x) => t + (x.role === "owner" && x.pend ? x.pend.length : 0), 0), o = SAL_ONG || (da && !ds ? "a" : "s"), pt = n => n ? '<i class="sl-pas">' + n + "</i>" : "";
      box.innerHTML = '<div class="onglets sl-ong" role="tablist">' + [["s", "Salon", ds], ["a", "Amis", da]].map(([k, t, n]) => '<button type="button" role="tab" data-so="' + k + '" class="' + (k === o ? "on" : "") + '" aria-selected="' + (k === o) + '">' + t + pt(n) + "</button>").join("") + "</div><div" + (o === "s" ? "" : " hidden") + ">" + h + "</div><div" + (o === "a" ? "" : " hidden") + ">" + amisHTML(der) + "</div>";
      $$("#salonCorps [data-so]").forEach(b => b.onclick = () => { SAL_ONG = b.dataset.so; peintSalon(RT.dernier); });
    }
    { const t = $("#amTous"); if (t) t.onclick = () => { AMIS_TOUS = true; peintSalon(RT.dernier); }; $("#amPlus").onclick = () => RT.ajouteAmi();
      $$("#salonCorps [data-aok],#salonCorps [data-anon]").forEach(b => b.onclick = () => { b.disabled = true; RT.repondAmi(b.dataset.aok || b.dataset.anon, !!b.dataset.aok); });
      $$("#salonCorps [data-plus]").forEach(b => b.onclick = async ev => { ev.stopPropagation(); b.disabled = true; try { await RT.demandeAmi(b.dataset.plus); chargeSug(true); } catch (e) { b.disabled = false; bulle(e.message); } });
      $$("#salonCorps [data-fiche]").forEach(li => li.onclick = ev => { if (!ev.target.closest("button")) ouvreFiche(li.dataset.fiche); }); }
    const sd = $("#sDefi"); if (sd) sd.onclick = () => choixJeu();
    $$("#salonCorps [data-d]").forEach(b => b.onclick = () => choixJeu([b.dataset.d]));
    $$("#salonCorps [data-s]").forEach(b => b.onclick = () => { RT.setSalon(b.dataset.s); peintSalon(null); });
    $$("#salonCorps [data-ok],#salonCorps [data-non]").forEach(b => b.onclick = async () => { try { const r = await api("sdecide", { salon: RT.salon(), member: b.dataset.ok || b.dataset.non, ok: !!b.dataset.ok }); bulle(r.msg); chargeSalon(); } catch (e) { bulle(e.message); } });
    const sc = $("#sCode"); if (sc) sc.onclick = async () => { if (!confirm("Changer le lien ? L'ancien lien et l'ancien code ne marcheront plus. Les membres actuels restent dans le salon.")) return;
      try { const r = await api("scode", { salon: cur.code }); bulle(r.msg); MES_SALONS = null; chargeSalon(); } catch (e) { bulle(e.message); } };
    const sp = $("#sPartage"); if (sp) sp.onclick = () => { const si = $("#sInvite"); if (si) si.click(); };
    const si = $("#sInvite"); if (si) si.onclick = async () => { const url = location.origin + "/appli#rejoindre/" + cur.acode + "/" + encodeURIComponent(cur.name), t = "Rejoins mon salon « " + cur.name + " » sur Motipop pour jouer ensemble" + N + "! Code d'accès : " + cur.acode; try { if (navigator.share) await navigator.share({ title: "Motipop", text: t, url }); else { await navigator.clipboard.writeText(t + " " + url); bulle("Invitation copiée : colle-la dans un message."); } } catch (e) {} };
    $("#sCree").onclick = () => { ouvreFen("#fenSalon"); $("#fsT").textContent = "Créer un salon"; $("#fsCode").parentNode.hidden = true; $("#fsNom").value = "Salon de " + ME.name; $("#fsErr").textContent = ""; $("#fsGo").textContent = "Créer"; $("#fsGo").onclick = creeSalon; };
    $("#sRejoint").onclick = () => formRejoindre("", "");
    // 03/12 : quitter le salon avec une fenêtre de confirmation (plus de confirm() du navigateur)
    const sq = $("#sQuitte"); if (sq) sq.onclick = () => {
      $("#fqsT").textContent = "Quitter le salon"; $("#fqsGo").textContent = "Confirmer, quitter";
      $("#fqsTxt").textContent = "Voulez-vous vraiment quitter ce salon ? (« " + cur.name + " »)"; $("#fqsErr").textContent = ""; ouvreFen("#fenQuitSalon");
      $("#fqsGo").onclick = async () => { const b = $("#fqsGo"); b.disabled = true;
        try { const r = await api("sleave", { salon: cur.code }); fermeFens(); bulle(r.msg); RT.setSalon(""); MES_SALONS = null; await chargeSalon(); RT.maj(); }
        catch (e) { $("#fqsErr").textContent = e.message || "Impossible pour le moment."; }
        finally { b.disabled = false; } };
    };
    // 06/12 : le responsable peut supprimer son salon (même fenêtre de confirmation que « Quitter »)
    const ss = $("#sSuppr"); if (ss) ss.onclick = () => {
      $("#fqsT").textContent = "Supprimer le salon"; $("#fqsGo").textContent = "Confirmer, supprimer";
      $("#fqsTxt").textContent = "Voulez-vous vraiment supprimer le salon « " + cur.name + " » ? Tous les membres perdront l'accès. C'est définitif."; $("#fqsErr").textContent = ""; ouvreFen("#fenQuitSalon");
      $("#fqsGo").onclick = async () => { const b = $("#fqsGo"); b.disabled = true;
        try { const r = await api("sdelete", { salon: cur.code }); fermeFens(); bulle(r.msg); RT.setSalon(""); MES_SALONS = null; await chargeSalon(); RT.maj(); }
        catch (e) { $("#fqsErr").textContent = e.message || "Impossible pour le moment."; }
        finally { b.disabled = false; } };
    };
  }
  function formRejoindre(code, nom) {
    ouvreFen("#fenSalon"); $("#fsT").textContent = "Rejoindre un salon"; $("#fsCode").parentNode.hidden = false; $("#fsNom").value = nom; $("#fsCode").value = code; $("#fsErr").textContent = ""; $("#fsGo").textContent = "Demander à entrer"; $("#fsGo").onclick = rejoindreSalon;
  }
  async function creeSalon() { try { const r = await api("screate", { sname: $("#fsNom").value.trim() }); RT.setSalon(r.salon.code); fermeFens(); bulle(r.msg); MES_SALONS = null; chargeSalon(); } catch (e) { $("#fsErr").textContent = e.message; } }
  async function rejoindreSalon() { try { const r = await api("sjoin", { sname: $("#fsNom").value.trim(), scode: $("#fsCode").value.trim() }); fermeFens(); bulle(r.msg); if ((r.already || r.joined) && r.salon) RT.setSalon(r.salon.code); MES_SALONS = null; chargeSalon(); } catch (e) { $("#fsErr").textContent = e.message; } }
  function salonRejoindreLien(h) { const m = h.match(/^([A-Za-z0-9]{6})\/(.+)$/); history.replaceState(null, "", "#salon"); if (!m) return; const go = async () => { const code = m[1].toUpperCase(), nom = decodeURIComponent(m[2]);   // 14/12 (Juvenal) : le lien fait entrer directement, sans formulaire
      try { const r = await api("sjoin", { sname: nom, scode: code }); bulle(r.msg); if (r.salon) RT.setSalon(r.salon.code); MES_SALONS = null; chargeSalon(); if (r.joined) confettis(60); } catch (e) { formRejoindre(code, nom); $("#fsErr").textContent = e.message; } }; if (ME) setTimeout(go, 300); else { bulle("Crée d'abord ton pseudo, puis rouvre le lien d'invitation."); montre("profil"); LS.set("mp-rejoindre", h); } }
  // présence : l'onglet Salon et la carte de l'accueil se mettent à jour toutes les 4 s
  RT.ecoute(r => {
    if (VUE === "salon") { chargeSug(); peintSalon(r); }
    peintPtSalon();
    peintSalonMini(r);
  });
  function peintSalonMini(r) {
    const e = $("#salonMini"); if (!e) return; if (!ME) { e.hidden = true; return; }
    e.hidden = false;
    if (r && r.salon) { const co = r.salon.membres.filter(m => m.enLigne && m.name !== ME.name); e.innerHTML = '<span class="sm-ic" aria-hidden="true">' + RT.icone("groupe") + '</span><span class="t"><small>Ton salon</small><b>' + esc(r.salon.nom) + "</b><span>" + (co.length ? co.slice(0, 3).map(m => esc(m.name)).join(", ") + (co.length > 3 ? "…" : "") + " connecté" + (co.length > 1 ? "s" : "") : "Personne d'autre en ligne") + '</span></span><span class="sm-go">Défier</span>'; }
    else e.innerHTML = '<span class="sm-ic" aria-hidden="true">' + RT.icone("groupe") + '</span><span class="t"><small>Jouer avec tes proches</small><b>Crée ou rejoins un salon</b><span>Défie tes proches en direct</span></span><span class="sm-go">Salon</span>';
  }
  $("#salonMini").onclick = () => montre("salon");

  // ---------- profil : pseudo et skins ----------
  // ---------- fiche d'un joueur : statistiques, jeux, adversaires, dernières parties (29/11) ----------
  const quand = t => { const d = new Date(t), j = new Date(); const h = d.getHours() + " h " + String(d.getMinutes()).padStart(2, "0"); const jr = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const ec = Math.round((jr(j) - jr(d)) / 864e5); return ec === 0 ? "Aujourd'hui, " + h : ec === 1 ? "Hier, " + h : "Le " + d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" }); };
  const RES = { g: ["Gagné", "g"], p: ["Perdu", "p"], e: ["Égalité", "e"] };
  // 27/12 (Juvenal : « plus des graphiques avec boutons qu'un tableau à rallonge ») : anneau de niveau, puis un graphique à la fois (Semaine, Jeux, Duels) ; on touche une barre pour le détail
  let ONG_FICHE = "t";
  const nb1 = n => Math.round(n).toLocaleString("fr-FR"), plur = (n, m) => n + N + m + (n > 1 ? "s" : "");
  const anneau = (v, max, r, ep, cl, dedans) => { const c = 2 * Math.PI * r, t = 2 * r + ep, x = Math.max(0, Math.min(1, max ? v / max : 1)); return '<span class="gx-an ' + cl + '"><svg viewBox="0 0 ' + t + " " + t + '" aria-hidden="true"><circle class="f" cx="' + t / 2 + '" cy="' + t / 2 + '" r="' + r + '" stroke-width="' + ep + '"/>' + (x ? '<circle class="v" cx="' + t / 2 + '" cy="' + t / 2 + '" r="' + r + '" stroke-width="' + ep + '" stroke-dasharray="' + (c * x).toFixed(1) + " " + c.toFixed(1) + '"/>' : "") + "</svg><i>" + dedans + "</i></span>"; };
  const vdBarre = (v, d, e) => '<span class="gx-vd" aria-hidden="true">' + (v ? '<i class="v" style="flex:' + v + '"></i>' : "") + (e ? '<i class="e" style="flex:' + e + '"></i>' : "") + (d ? '<i class="d" style="flex:' + d + '"></i>' : "") + "</span>";
  const vide = t => '<p class="vide fi-vide">' + t + "</p>";
  const NIVS = [["facile", "bronze", "Bronze", "de bronze", "Facile"], ["normal", "argent", "Argent", "d'argent", "Normal"], ["difficile", "or", "Or", "d'or", "Difficile"]];
  const MED_JEUX = Object.entries(CLE_MED).map(([id, k]) => ({ k, j: JEUX.find(x => x.id === id) })).filter(x => x.j);
  const medDe = (f, k, n) => Math.min(5, (((f.med && f.med.jeux) || {})[k] || {})[n] || 0), medTot = (f, n) => MED_JEUX.filter(x => medDe(f, x.k, n) >= 5).length;
  // 29/12 (Juvenal : « améliore encore la page profil ») : le personnage dans son anneau de niveau, trois chiffres, puis quatre onglets
  function teteHTML(f, moi) {
    const nv = f.niveau || { nom: "", min: 0, seuil: 0 }, src = skinImg(f.skin), av = '<span class="av">' + (src ? '<img src="' + src + '" alt="">' : esc(f.name.slice(0, 1))) + "</span>", an = anneau(f.pts - nv.min, nv.seuil ? nv.seuil - nv.min : 0, 62, 9, "niv", av);
    return (moi ? '<button class="pf-reg" id="vaRegl" type="button">' + RT.icone("reglage") + "Réglages</button>" : "") + (moi ? '<button class="pf-av" id="pAv" type="button" aria-label="Changer de personnage">' + an + '<span class="pf-ch">Changer</span></button>' : '<div class="pf-av">' + an + "</div>") +
      '<h2 class="pf-nom">' + esc(f.name) + '</h2><p class="pf-niv"><b>' + RT.icone("etoile") + esc(nv.nom) + "</b>" + (nv.suivant ? "<span>encore " + pts(Math.max(1, Math.round(nv.seuil - f.pts))) + " pour " + esc(nv.suivant) + "</span>" : "<span>niveau maximum</span>") + "</p>" +
      '<div class="pf-chif"><span>' + RT.icone("trophee") + "<b>" + (f.rang ? f.rang + (f.rang === 1 ? "re" : "e") : "–") + "</b>place</span><span>" + RT.icone("eclair") + "<b>" + nb1(f.pts) + "</b>point" + (f.pts >= 2 ? "s" : "") + "</span><span" + (f.serie ? ' class="feu"' : "") + ">" + RT.icone("flamme") + "<b>" + f.serie + "</b>jour" + (f.serie > 1 ? "s" : "") + " de suite</span></div>";
  }
  function ficheHTML(f, moi) {
    const ong = [["t", "Trophées"], ["s", "Semaine"], ["j", "Jeux"], ["d", "Duels"]];
    return '<section class="carte fi-b gx"><div class="onglets gx-ong" role="tablist">' + ong.map(([k, t]) => '<button type="button" role="tab" data-o="' + k + '">' + t + "</button>").join("") + '</div><div class="gx-c"></div></section>';
  }
  // le but le plus proche, un seul à la fois, avec les vrais chiffres du joueur : série en danger, médaille à une partie, défis du jour, niveau
  function objectif(f) {
    const libre = () => ouvreJeu(JEUX.find(x => x.id === "ml")), auj = (f.sem || [])[6] || { p: 0, g: [] }, mdOk = LS.get("mp-md-jour") === jourParis() || auj.g.some(x => x[0] === "motdujour"), reste = DEFIS.filter(d => d.cle ? !defiFait(d) : !mdOk), go = reste.length ? reste[0].go : libre, nv = f.niveau || {};
    const md = MED_JEUX.flatMap(x => NIVS.map(n => ({ x, n, k: medDe(f, x.k, n[0]) }))).filter(m => m.k > 0 && m.k < 5).sort((a, b) => b.k - a.k)[0], medal = md && { ic: "medaille", cl: md.n[1], v: md.k, max: 5, t: "Médaille " + md.n[3] + " à " + plur(5 - md.k, "partie"), s: md.x.j.nom + ", en " + md.n[4], go: () => ouvreJeu(md.x.j) };
    const niveau = nv.suivant && { ic: "etoile", v: f.pts - nv.min, max: nv.seuil - nv.min, t: "Plus que " + pts(Math.max(1, Math.round(nv.seuil - f.pts))), s: "pour devenir " + nv.suivant, go };
    if (!f.parties && !f.pts) return { ic: "md", v: 0, max: 1, t: "Joue ton premier mot", s: "et gagne tes premiers points", go };
    if (f.serie && !auj.p) return { ic: "flamme", v: f.serie % 7 || 7, max: 7, t: "Garde ta série de " + plur(f.serie, "jour"), s: "Joue une partie avant minuit", go };
    if (md && md.k === 4) return medal; if (niveau && nv.seuil - f.pts <= 40) return niveau;
    if (reste.length) return { ic: "cible", v: DEFIS.length - reste.length, max: DEFIS.length, t: reste.length === DEFIS.length ? DEFIS.length + " défis t'attendent" : "Encore " + plur(reste.length, "défi") + " aujourd'hui", s: "Prochain : " + reste[0].nom, go };
    return medal || niveau || { ic: "trophee", v: 1, max: 1, t: "Reste au sommet", s: "Joue encore une partie", go };
  }
  const GRAPH = {
    // la vitrine : trois couronnes, trois médailles ; toucher un trophée dit comment le gagner, et ouvre le jeu
    t(f, c, moi) {
      const cr = f.cour || {}, n = moi && COUR && COUR.neuf || 0, neufs = new Set((cr.h || []).slice(0, n).map(e => e.k)), G = MED_JEUX.length;
      const tot = (cr.d || 0) + (cr.w || 0) + (cr.m || 0), mt = NIVS.reduce((t, x) => t + medTot(f, x[0]), 0);
      c.innerHTML = '<p class="gx-t"><b>' + tot + "</b> couronne" + (tot > 1 ? "s" : "") + ' <b class="sep">' + mt + "</b> médaille" + (mt > 1 ? "s" : "") + '</p><div class="gx-vit">' + ["d", "w", "m"].map(k => '<button type="button" data-k="' + k + '" aria-label="' + titreDe(k, cr.titre) + " : " + (cr[k] || 0) + '">' + medCour(k, cr[k] || 0, neufs.has(k) ? "neuf" : "") + "</button>").join("") +
        NIVS.map(x => { const v = medTot(f, x[0]); return '<button type="button" data-k="' + x[0] + '" aria-label="Médaille ' + x[3] + " : " + v + " sur " + G + '"><span class="cmed md-' + x[1] + (v ? "" : " zero") + '"><span class="cm-ruban" aria-hidden="true"></span><span class="cm-piece"><span class="cm-in">' + RT.icone("medaille") + '</span></span><span class="cm-l">' + x[2] + '</span><span class="cm-n">' + v + "/" + G + "</span></span></button>"; }).join("") + '</div><div class="gx-d vit"></div>';
      const bs = [...c.querySelectorAll(".gx-vit button")], va = b => { bs.forEach(x => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", x === b ? "true" : "false"); }); const k = b.dataset.k, d = c.querySelector(".gx-d"), x = NIVS.find(z => z[0] === k);
        if (!x) { const l = (cr.h || []).filter(e => e.k === k).slice(0, 3); d.innerHTML = '<p class="gx-t"><b>' + titreDe(k, cr.titre) + "</b>" + (k === "d" && moi ? "<span>" + finJour() + "</span>" : "") + "</p>" + (l.length ? '<ul class="gx-dat">' + l.map(e => "<li><span>" + esc(perTxt(k, e.per)) + "</span><b>" + pts(e.pts) + "</b></li>").join("") + "</ul>" : "<p>" + (cr[k] ? plur(cr[k], "couronne") + " gagnée" + (cr[k] > 1 ? "s" : "") + "." : moi ? "Finis 1er " + { d: "du jour", w: "de la semaine", m: "du mois" }[k] + " pour la gagner." : "Pas encore gagnée.") + "</p>"); return; }
        d.innerHTML = '<p class="gx-t"><b>Médaille ' + x[3] + "</b><span>" + medTot(f, k) + "/" + G + "</span></p><p>5 parties réussies en " + x[4] + '.</p><div class="gx-mj">' + MED_JEUX.map((m, i) => { const v = medDe(f, m.k, k), t = moi ? "button" : "span"; return "<" + t + (moi ? ' type="button"' : "") + ' data-i="' + i + '" class="' + (v >= 5 ? "fait" : "") + '" aria-label="' + esc(m.j.nom) + " : " + v + ' sur 5">' + anneau(v, 5, 21, 5, x[1], RT.icone(m.j.id)) + "<small>" + esc(m.j.nom) + "</small><b>" + (v >= 5 ? RT.icone("juste") : v + "/5") + "</b></" + t + ">"; }).join("") + "</div>";
        if (moi) d.querySelectorAll("[data-i]").forEach(b => { b.onclick = () => ouvreJeu(MED_JEUX[+b.dataset.i].j); }); };
      bs.forEach(b => { b.onclick = () => va(b); });
      const pres = NIVS.map(x => [x[0], Math.max(0, ...MED_JEUX.map(m => { const v = medDe(f, m.k, x[0]); return v < 5 ? v : 0; }))]).sort((a, b) => b[1] - a[1])[0];
      va(bs.find(b => b.dataset.k === (neufs.size ? [...neufs][0] : pres[1] ? pres[0] : cr.d || !mt ? "d" : "facile")));
    },
    // points des 7 derniers jours ; un jour touché montre les jeux qui les ont rapportés ; puis les dernières parties
    s(f, c, moi) {
      const l = f.sem || [], max = Math.max(1, ...l.map(x => x.p)), tot = l.reduce((t, x) => t + x.p, 0), jr = x => new Date(x.j + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long" }), jx = f.jx.slice(0, 12);
      if (!tot && !jx.length) { c.innerHTML = vide(moi ? "Ta première partie remplira ce graphique." : "Aucune partie récente."); return; }
      c.innerHTML = '<p class="gx-t"><b>' + pts(tot) + '</b> en 7 jours</p><div class="gx-col sem">' + l.map((x, i) => '<button type="button" data-i="' + i + '" aria-label="' + jr(x) + " : " + pts(x.p) + '"><em>' + (x.p ? nb1(x.p) : "") + '</em><span class="gx-b"><i style="height:' + (x.p ? Math.max(5, 100 * x.p / max) : 0) + '%"></i></span><small>' + (i === l.length - 1 ? "Auj." : jr(x).slice(0, 3)) + "</small></button>").join("") + '</div><div class="gx-d"></div>' +
        (jx.length ? '<h3 class="sous">Dernières parties</h3><div class="gx-der">' + jx.map((e, i) => '<button type="button" class="' + (e.res || "s") + '" data-k="' + i + '" aria-label="' + esc(e.nom) + ", " + (e.res ? RES[e.res][0] : "seul") + '">' + JEU_IC[e.g] + "</button>").join("") + '</div><div class="gx-e"></div>' : "");
      const jour = i => { choisi(c, ".gx-col button", i); const x = l[i]; if (!x) return; c.querySelector(".gx-d").innerHTML = "<b>" + jr(x) + "</b>" + (x.g.length ? x.g.slice(0, 4).map(([g, p]) => '<span class="gx-ch">' + JEU_IC[g] + nb1(p) + "</span>").join("") : "<span>0 point</span>"); };
      const der = i => { choisi(c, ".gx-der button", i); const e = jx[i]; if (!e) return; c.querySelector(".gx-e").innerHTML = "<b>" + esc(e.nom) + "</b><span>" + (e.res ? RES[e.res][0] + (e.vs ? " contre " + e.vs.map(esc).join(", ") : "") : "Seul") + (e.pts > 0 ? " · +" + pts(e.pts) : "") + "</span><span>" + quand(e.t0 || e.t) + "</span>"; };
      c.querySelectorAll(".gx-col button").forEach((b, i) => b.onclick = () => jour(i)); c.querySelectorAll(".gx-der button").forEach((b, i) => b.onclick = () => der(i));
      let i = l.length - 1; while (i > 0 && !l[i].p) i--; jour(l[i] && l[i].p ? i : l.length - 1); der(0);
    },
    // points par jeu ; le jeu touché montre ses parties, ses victoires et ses trois médailles
    j(f, c, moi) {
      const l = f.jeux; if (!l.length) { c.innerHTML = vide(moi ? "Tes jeux s'afficheront ici." : "Aucune partie."); return; }
      const max = Math.max(1, ...l.map(x => x.pts));
      c.innerHTML = '<p class="gx-t"><b>' + plur(f.parties, "partie") + "</b>" + (f.favNom ? " · surtout " + esc(f.favNom) : "") + '</p><div class="gx-col jeux">' + l.map((x, i) => '<button type="button" data-i="' + i + '" aria-label="' + esc(x.nom) + " : " + pts(x.pts) + '"' + (i > 11 ? " hidden" : "") + '><span class="gx-b"><i style="height:' + (x.pts ? Math.max(5, 100 * x.pts / max) : 0) + '%"></i></span><span class="gx-ic">' + JEU_IC[x.g] + "</span></button>").join("") + "</div>" + (l.length > 12 ? '<button type="button" class="lien gx-plus">Voir les ' + l.length + " jeux</button>" : "") + '<div class="gx-d dj"></div>';
      const jeu = i => { choisi(c, ".gx-col button", i); const x = l[i], jr = JEUX.find(z => z.id === JEU_ID[x.g]); c.querySelector(".gx-d").innerHTML = '<p class="gx-t"><b>' + esc(x.nom) + "</b><span>" + pts(x.pts) + "</span></p><p>" + (x.n ? plur(x.n, "partie") : "") + (x.v || x.d || x.e ? " · " + plur(x.v, "gagnée") + ", " + plur(x.d, "perdue") : "") + "</p>" + (x.v || x.d || x.e ? vdBarre(x.v, x.d, x.e) : "") + (moi && jr ? '<button type="button" class="btn petit gx-jou">Jouer</button>' : ""); const bj = c.querySelector(".gx-jou"); if (bj) bj.onclick = () => ouvreJeu(jr); };
      c.querySelectorAll(".gx-col button").forEach((b, i) => b.onclick = () => jeu(i)); const pl = c.querySelector(".gx-plus"); if (pl) pl.onclick = () => { c.querySelectorAll(".gx-col button").forEach(b => b.hidden = false); pl.remove(); }; jeu(0);
    },
    // victoires, défaites et égalités, puis une barre par adversaire (toucher ouvre sa fiche)
    d(f, c, moi) {
      const e = f.jeux.reduce((t, x) => t + x.e, 0), t = f.victoires + f.defaites + e; if (!t && !f.adv.length) { c.innerHTML = vide(moi ? "Défie quelqu'un, tes victoires s'afficheront ici." : "Pas encore de duel."); return; }
      const pc = t ? Math.round(100 * f.victoires / t) : 0;
      c.innerHTML = (t ? '<div class="gx-duel">' + anneau(f.victoires, t, 44, 14, "duel" + (f.defaites || e ? "" : " plein"), "<b>" + pc + N + "%</b>") + '<ul><li class="v"><b>' + f.victoires + "</b>gagné" + (f.victoires > 1 ? "s" : "") + '</li><li class="d"><b>' + f.defaites + "</b>perdu" + (f.defaites > 1 ? "s" : "") + "</li>" + (e ? '<li class="e"><b>' + e + "</b>égalité" + (e > 1 ? "s" : "") + "</li>" : "") + "</ul></div>" : "") +
        f.adv.map(a => '<button type="button" class="gx-adv" data-n="' + esc(a.name) + '">' + vignette(a.skin, a.name, false, 40) + "<span><b>" + esc(a.name) + "</b>" + (a.n ? vdBarre(a.v, a.d, Math.max(0, a.n - a.v - a.d)) : "") + '</span><em aria-label="' + plur(a.v, "victoire") + ", " + plur(a.d, "défaite") + '">' + a.v + " – " + a.d + "</em></button>").join("");
      c.querySelectorAll("[data-n]").forEach(x => { x.onclick = () => ouvreFiche(x.dataset.n); });
    }
  };
  const choisi = (c, s, i) => c.querySelectorAll(s).forEach((b, k) => { b.classList.toggle("on", k === i); b.setAttribute("aria-pressed", k === i ? "true" : "false"); });
  function branche(el, f, moi) {
    const c = el.querySelector(".gx-c"), bs = el.querySelectorAll(".gx-ong button"); if (!c) return;
    const va = k => { if (moi) ONG_FICHE = k; bs.forEach(b => { b.classList.toggle("on", b.dataset.o === k); b.setAttribute("aria-selected", b.dataset.o === k ? "true" : "false"); }); GRAPH[k](f, c, moi); };
    bs.forEach(b => b.onclick = () => va(b.dataset.o)); va(moi ? ONG_FICHE : "t");
  }
  function ficheAmi(n) {   // 27/12 : demander en ami, défier ou retirer, depuis la fiche d'un joueur
    const b = $("#ffAmi"); if (!b) return; if (!ME || /^INVITE\d/.test(n)) { b.hidden = !!ME; b.innerHTML = '<button class="btn jaune" type="button">Créer mon pseudo pour jouer avec ' + esc(n) + "</button>"; b.firstChild.onclick = () => { fermeFens(); montre("profil"); }; return; }
    if (RT.ami(n)) { b.innerHTML = '<button class="btn jaune" type="button" id="ffDefie">' + RT.icone("defi") + 'Défier</button><button class="btn" type="button" id="ffRet">Retirer de mes amis</button>';
      $("#ffDefie").onclick = () => choixJeu([n]); $("#ffRet").onclick = async e => { if (!e.currentTarget.dataset.sur) { e.currentTarget.dataset.sur = "1"; e.currentTarget.textContent = "Confirmer ?"; return; } try { const r = await api("sal", { op: "amiRetire", qui: n }); bulle(r.msg); if (RT.dernier) RT.dernier.amis = (RT.dernier.amis || []).filter(a => a.name !== n); ficheAmi(n); RT.maj(); } catch (x) { bulle(x.message); } }; return; }
    const recu = RT.dernier && (RT.dernier.demandes || []).includes(n); b.innerHTML = '<button class="btn jaune" type="button">' + RT.icone("plus") + (recu ? "Accepter sa demande d'ami" : "Demander en ami") + "</button>";
    b.firstChild.onclick = async e => { const x = e.currentTarget; x.disabled = true; try { const r = await RT.demandeAmi(n); if (r.ami) { if (RT.dernier) (RT.dernier.amis = RT.dernier.amis || []).push({ name: n, enLigne: false }); ficheAmi(n); } else x.textContent = "Demande envoyée"; } catch (er) { x.disabled = false; bulle(er.message); } };
  }
  async function ouvreFiche(nom) {
    if (ME && nom === ME.name) { montre("profil"); return; }
    $("#ffCorps").innerHTML = '<p class="vide">Chargement…</p>'; ouvreFen("#fenFiche");
    try { const f = await api("fiche", { qui: nom });
      $("#ffCorps").innerHTML = '<section class="pf-tete autre">' + teteHTML(f, false) + '</section><div class="ligne-btn" id="ffAmi"></div>' + ficheHTML(f, false);
      branche($("#ffCorps"), f, false); ficheAmi(f.name); }
    catch (e) { $("#ffCorps").innerHTML = '<p class="vide">' + esc(e.message || "Fiche indisponible.") + "</p>"; }
  }
  async function chargeFiche() {
    const box = $("#maFiche"); if (!ME) { box.innerHTML = ""; return; }
    const peint = (f, plein) => { const o = plein && objectif(f);
      box.innerHTML = '<section class="carte pf-tete" id="pfTete">' + teteHTML(f, true) + "</section>" + (o ? '<section class="carte pf-obj">' + anneau(o.v, o.max, 24, 6, o.cl || "but", RT.icone(o.ic)) + '<div class="t"><b>' + esc(o.t) + "</b><span>" + esc(o.s) + '</span></div><button class="btn jaune petit" id="pfJoue" type="button">Jouer</button></section>' + ficheHTML(f, true) : "");
      $("#vaRegl").onclick = () => montre("reglages"); $("#pAv").onclick = ouvreSkins; if (!o) return; $("#pfJoue").onclick = o.go;
      if (COUR && COUR.neuf) ONG_FICHE = "t"; branche(box, f, true);
      if (COUR && COUR.neuf) api("cour", { op: "vu" }).then(() => { COUR.neuf = 0; peintPtProfil(); }).catch(() => {}); };
    if (!$("#pfTete") || box.querySelector(".pf-nom").textContent !== ME.name) peint({ name: ME.name, skin: moiSkin, pts: 0, serie: 0 }, false);   // tout de suite : le pseudo et le personnage ; les chiffres arrivent ensuite
    const nom = ME.name; try { const f = await api("fiche", { qui: nom }); if (ME && ME.name === nom) { FICHE = f; peint(f, true); } }
    catch (e) { if (ME && ME.name === nom) peint({ name: nom, skin: moiSkin, pts: 0, serie: 0, parties: 0, victoires: 0, defaites: 0, niveau: { nom: "Apprenti", min: 0, suivant: "Joueur", seuil: 100 }, jeux: [], adv: [], jx: [], sem: [], cour: COUR || {} }, true); }
  }
  let FICHE = null;
  // choix du personnage : une fenêtre, rangée par famille
  function ouvreSkins() {
    const l = SK.LIST || [], fam = [...new Set(l.map(o => o.serieNom))];
    $("#skins").innerHTML = fam.map(n => '<h3 class="sous">' + esc(n) + '</h3><div class="skins">' + l.filter(o => o.serieNom === n).map(o => '<button type="button" data-id="' + esc(o.id) + '" class="' + (o.id === moiSkin ? "on" : "") + '"><img loading="lazy" src="/d/skins/' + esc(o.file) + '" alt="">' + esc(o.skinNom) + "</button>").join("") + "</div>").join("");
    ouvreFen("#fenSkin"); $("#fenSkin .fen").scrollTop = 0; { const o = $("#skins .on"); if (o) o.scrollIntoView({ block: "center" }); }
    $$("#skins button").forEach(b => b.onclick = async () => {
      try { await api("skin", { skin: b.dataset.id }); moiSkin = b.dataset.id; peintMoi(); if (FICHE) FICHE.skin = moiSkin; fermeFens(); const a = $("#pAv .av"); if (a) avatar(a, ME.name, moiSkin); bulle("Nouveau personnage" + N + "!"); } catch (e) { bulle(e.message); }
    });
  }
  // 29/11 : suppression du compte dans l'appli (exigée par Google Play pour une appli avec comptes) — même route que la page /supprimer-compte
  $("#vaSuppr").onclick = () => { $("#fdPin").value = ""; $("#fdErr").textContent = ""; ouvreFen("#fenSuppr"); setTimeout(() => $("#fdPin").focus(), 50); };
  $("#fdGo").onclick = async () => {
    const pin = $("#fdPin").value.trim(); if (!/^\d{4}$/.test(pin)) { $("#fdErr").textContent = "Tape ton code secret à 4 chiffres."; return; }
    const b = $("#fdGo"); b.disabled = true;
    try { const r = await api("delme", { pin }); ME = null; LS.del("fl-me"); moiSkin = ""; MES_SALONS = null; FICHE = null; fermeFens(); peintMoi(); montre("profil"); chargeAccueil(); bulle(r.msg || "Compte supprimé.", 4500); }
    catch (e) { $("#fdErr").textContent = e.status === 401 ? "Code secret incorrect." : e.message; }
    finally { b.disabled = false; }
  };
  // 03/12 : changement de pseudo, une fois tous les 30 jours ; le serveur vérifie le délai et que le pseudo est libre
  const dateFr = t => new Date(t).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
  function ouvreRenom() {
    const bloque = RENOM > Date.now(), i = $("#frNom"), g = $("#frGo");
    $("#frInfo").textContent = bloque ? "Déjà changé ce mois-ci. Prochain changement le " + dateFr(RENOM) + "." : "Une fois par mois. Tu gardes tout.";
    i.value = ""; i.disabled = bloque; g.disabled = bloque; $("#frErr").textContent = "";
    ouvreFen("#fenRenom"); if (!bloque) setTimeout(() => i.focus(), 50);
  }
  $("#frNom").oninput = e => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9@#_]/g, ""); $("#frErr").textContent = ""; };
  $("#frGo").onclick = async () => {
    const nv = $("#frNom").value.trim();
    if (!/^[A-Z0-9@#_]{2,7}$/.test(nv)) { $("#frErr").textContent = "Pseudo : 2 à 7 lettres ou chiffres, sans espace."; return; }
    if (nv === ME.name) { $("#frErr").textContent = "C'est déjà ton pseudo."; return; }
    const g = $("#frGo"); g.disabled = true;
    try {
      const r = await api("rename", { nouveau: nv });
      ME = { name: r.name, token: r.token }; LS.set("fl-me", JSON.stringify(ME)); RENOM = r.renom || 0; MES_SALONS = null;
      fermeFens(); await chargeMoi(); if (VUE === "reglages") chargeReglages(); else chargeProfil(); RT.maj(); bulle(r.msg || "Pseudo changé.", 3500);
    } catch (e) {
      if (e.status === 429 && e.data && e.data.next) RENOM = e.data.next;
      $("#frErr").textContent = e.message || "Le changement n'a pas pu se faire.";
      if (e.status === 429) { $("#frNom").disabled = true; return; }
    } finally { if (!(RENOM > Date.now())) g.disabled = false; }
  };
  // réglages : le compte, puis les interrupteurs
  function chargeReglages() {
    regSoir(); const c = $("#rglCpt"); c.hidden = !ME; $("#vaSuppr").hidden = !ME; if (!ME) { c.innerHTML = ""; return; }
    const t = (COUR && COUR.titre) || "roi";
    c.innerHTML = '<div class="rgl-l"><span class="t"><b id="rglNom">' + esc(ME.name) + '</b><span>Ton pseudo</span></span><button class="btn petit" id="pRenom" type="button">Changer</button></div>' +
      '<div class="rgl-l"><span class="t"><b>On t\'appelle</b><span>Quand tu finis 1er</span></span><div class="onglets"><button type="button" data-t="roi" class="' + (t !== "reine" ? "on" : "") + '">Roi</button><button type="button" data-t="reine" class="' + (t === "reine" ? "on" : "") + '">Reine</button></div></div>' +
      '<button class="lien" id="pSortir" type="button">Se déconnecter</button>';
    $("#pRenom").onclick = ouvreRenom;
    $$("#rglCpt [data-t]").forEach(b => b.onclick = async () => { try { const r = await api("cour", { op: "titre", titre: b.dataset.t }); COUR = { ...r.cour, neuf: 0 }; chargeReglages(); } catch (e) { bulle(e.message); } });
    $("#pSortir").onclick = () => { ME = null; LS.del("fl-me"); moiSkin = ""; FICHE = null; MES_SALONS = null; peintMoi(); montre("profil"); bulle("Déconnecté."); };
  }
  function chargeProfil() {
    const c = $("#compte"); c.hidden = !!ME;
    if (ME) { c.innerHTML = ""; chargeFiche(); }
    else {
      $("#maFiche").innerHTML = "";
      c.innerHTML = '<button class="pf-reg" id="vaRegl" type="button">' + RT.icone("reglage") + 'Réglages</button><img class="pf-pop" src="/d/pop-bonjour-c9931f8ee8.webp" alt="" width="116" height="116"><h2 class="pf-nom">Crée ton pseudo</h2><p class="pf-sous">Garde tes points, tes trophées et ta place.</p><p id="pInv" class="inv-garde" hidden></p>' +
        '<div class="onglets" id="pOng"><button type="button" class="on" data-m="create">Nouveau</button><button type="button" data-m="login">J\'en ai déjà un</button></div>' +
        '<div class="pf-form"><label class="champt">Pseudo (2 à 7 lettres ou chiffres)<input id="pNom" maxlength="7" autocomplete="username" autocapitalize="characters"></label>' +
        '<label class="champt">Code secret (4 chiffres)<input id="pPin" maxlength="4" inputmode="numeric" autocomplete="current-password" type="password"></label>' +
        '<p class="muet" id="pErr" role="alert"></p><button class="btn jaune" id="pGo" type="button">Créer mon pseudo</button></div>';
      $("#vaRegl").onclick = () => montre("reglages");
      api("invite").then(k => { const e = $("#pInv"); if (!e || !k.parties) return; e.innerHTML = "Tu joues en invité : <b>" + k.parties + " partie" + (k.parties > 1 ? "s" : "") + "</b>" + (k.pts ? " et <b>" + k.pts + " point" + (k.pts > 1 ? "s" : "") + "</b>" : "") + ". Tout passe dans ton compte."; e.hidden = false; }).catch(() => {});
      let mode = "create";
      $$("#pOng button").forEach(b => b.onclick = () => { mode = b.dataset.m; $$("#pOng button").forEach(x => x.classList.toggle("on", x === b)); $("#pGo").textContent = mode === "create" ? "Créer mon pseudo" : "Me connecter"; $("#compte .pf-nom").textContent = mode === "create" ? "Crée ton pseudo" : "Content de te revoir"; $("#pErr").textContent = ""; });
      $("#pNom").oninput = e => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9@#_]/g, ""); };
      $("#pPin").oninput = e => { e.target.value = e.target.value.replace(/\D/g, ""); };
      $("#pGo").onclick = async () => {
        const name = $("#pNom").value, pin = $("#pPin").value; $("#pErr").textContent = "";
        try { const r = await (async () => { const sav = ME; ME = null; try { const g = JSON.parse(LS.get("mp-inv-anc") || "null") || {}; return await api(mode, { name, pin, guest: g.name, gtoken: g.token }); } finally { ME = sav; } })(); ME = { name: r.name, token: r.token }; LS.set("fl-me", JSON.stringify(ME)); LS.del("mp-inv-anc"); carnets(); await chargeMoi(); chargeProfil(); { const k = r.repris; bulle("Bienvenue " + r.name + N + "!" + (k && k.parties ? " " + (k.parties > 1 ? "Tes " + k.parties + " parties" : "Ta partie") + (k.pts ? " et " + (k.pts > 1 ? "tes " + k.pts + " points sont" : "ton point sont") : k.parties > 1 ? " sont" : " est") + " dans ton compte." : ""), k && k.parties ? 5000 : 0); } chargeAccueil(); RT.maj(); if (SS.get("mp-suite")) { SS.set("mp-suite", ""); montre("accueil"); }   // inscrit après un défi : retour aux défis du jour
          const rj = LS.get("mp-rejoindre"); if (rj) { LS.set("mp-rejoindre", ""); montre("salon"); salonRejoindreLien(rj); } }
        catch (e) { $("#pErr").textContent = e.message; }
      };
    }
  }

  // ---------- fenêtres ----------
  function ouvreFen(s) { $$(".voile").forEach(v => v.hidden = true); $(s).hidden = false; }
  const fermeFens = () => $$(".voile").forEach(v => v.hidden = true);
  $$(".voile").forEach(v => v.addEventListener("click", e => { if (e.target === v && !["fin", "fenQuit", "fenPause"].includes(v.id)) v.hidden = true; }));

  // =====================================================================================
  // Mot libre « Jusqu'où iras-tu ? » — solo et course à deux (écran de l'appli Reddit)
  // =====================================================================================
  const ESSAIS = 6, DELAI = 140;
  let E = null, TOK = null, saisie = "", occupe = false, actif = false, COURSE = null, poll = 0, mode = "solo";
  const LIGNES = ["AZERTYUIOP", "QSDFGHJKLM", ">WXCVBN<"];   // 05/12 (Juvenal) : Valider à gauche, Effacer à droite, sur tous les claviers
  // 27/12 : les essais en points (pleins = restants), le texte reste pour les lecteurs d'écran
  const points = r => '<span class="ml-pts" role="img" aria-label="' + r + " essai" + (r > 1 ? "s" : "") + " restant" + (r > 1 ? "s" : "") + '">' + Array.from({ length: ESSAIS }, (_, i) => "<i" + (i < r ? ' class="on"' : "") + "></i>").join("") + "</span>";
  function echelle() {
    $("#score").style.visibility = mode === "md" && !E.fini ? "hidden" : "";
    $("#echelle").hidden = mode === "md"; $("#mdTop").hidden = mode !== "md";
    if (mode === "md") { $("#num").textContent = "Mot du jour"; $("#score").textContent = pts(E.pts || 0); $("#essais").innerHTML = E.fini ? (E.ok ? "Trouvé" + N + "!" : "Terminé") : points(ESSAIS - E.essais.length); return; }
    $("#echelle").innerHTML = E.longueurs.map((L, k) => { const m = E.marches[k]; const cl = m ? (m.ok ? "ok" : "ko") : k === E.etape && !E.fini ? "ici" : ""; return '<span class="m ' + cl + '" style="--h:' + k + '" aria-label="' + L + ' lettres">' + L + "</span>"; }).join("");
    $("#num").textContent = E.fini ? "Terminé" : "Marche " + (E.etape + 1) + "/" + E.longueurs.length;
    $("#score").textContent = pts(E.pts);
    $("#essais").innerHTML = E.fini ? "" : points(ESSAIS - E.essais.length);
  }
  function ajuste(L) { const g = $("#grille"), gap = L > 7 ? 4 : 6, z = $("#zone"); let c = Math.floor((z.clientWidth - 36 - (L - 1) * gap) / L); c = Math.min(c, Math.floor((z.clientHeight - 28 - 5 * gap) / ESSAIS)); c = Math.max(28, Math.min(68, c)); /* 05/12 : le message flotte au-dessus de la grille, les cases prennent toute la hauteur */ g.style.setProperty("--gap", gap + "px"); g.style.setProperty("--c", c + "px"); g.style.setProperty("--f", Math.round(c * .55) + "px"); }
  let NEUVE = -1;   // case de la lettre qui vient d'être tapée (petit rebond)
  const valide = () => { const b = $("#clavier .ok-k"); if (b) b.classList.toggle("pret", !!(actif && !E.fini && saisie.length === E.L)); };   // Valider s'allume quand le mot est complet
  function grille(L, essais, anime) {
    ajuste(L); const R = [];
    essais.forEach((e, r) => R.push('<div class="rang">' + [...e.g].map((l, i) => '<span class="c s' + e.c[i] + (r === anime ? " flip" : "") + '" style="' + (r === anime ? "animation-delay:" + i * DELAI + "ms" : "") + '">' + esc(l) + "</span>").join("") + "</div>"));
    if (!E.fini && actif && essais.length < ESSAIS && L === E.L) { let h = ""; const f = fixes(); for (let i = 0; i < L; i++) h += saisie[i] ? '<span class="c tape' + (i && f[i] === saisie[i] ? " fixe" : "") + (i === NEUVE ? " neuve" : "") + '">' + esc(saisie[i]) + "</span>" : f[i] ? '<span class="c fixe">' + esc(f[i]) + "</span>" : '<span class="c' + (i === saisie.length ? " curseur" : "") + '"></span>'; R.push('<div class="rang" id="enCours">' + h + "</div>"); }
    while (R.length < ESSAIS) R.push('<div class="rang">' + '<span class="c"></span>'.repeat(L) + "</div>");
    $("#grille").innerHTML = R.join(""); NEUVE = -1; valide();
    requestAnimationFrame(() => ajuste(L));   // la zone n'a sa vraie hauteur qu'une fois l'écran affiché (barre d'adresse du téléphone comprise)
  }
  function clavier() {
    const st = {}; E.essais.forEach(e => [...e.g].forEach((l, i) => { st[l] = Math.max(st[l] == null ? -1 : st[l], e.c[i]); }));
    $("#clavier").innerHTML = LIGNES.map(li => "<div>" + [...li].map(k => k === ">" ? '<button class="k large ok-k" type="button" data-k="Enter">Valider</button>' : k === "<" ? '<button class="k large" type="button" data-k="Backspace" aria-label="Effacer"><svg viewBox="0 0 24 24"><path d="M9 5h11v14H9l-6-7z"/><path d="m12 9 5 6m0-6-5 6"/></svg></button>' : '<button class="k' + (st[k] == null ? "" : " s" + st[k]) + '" type="button" data-k="' + k + '">' + k + "</button>").join("") + "</div>").join(""); valide();
  }
  // 30/11 : les lettres déjà trouvées (vertes) sont reprises en transparence sur la ligne suivante ; le curseur les saute
  const fixes = () => { const f = {}; E.essais.forEach(e => { if (e.g.length === E.L) e.c.forEach((c, i) => { if (c === 2) f[i] = e.g[i]; }); }); return Object.assign(f, E.aides); };
  const avance = () => { const f = fixes(); while (saisie.length < E.L && f[saisie.length]) saisie += f[saisie.length]; };
  const debut = () => { saisie = E.premiere; avance(); };
  // 27/12 : Mot libre du live (dans la page /live, qui pose MOTLIVE) : séries de 4, 5 et 6 lettres sans fin. Une lettre offerte à 1 min 30,
  // une autre à 2 min 30, mot suivant à 3 min 30 ; le temps ne compte que pendant qu'on cherche. Ailleurs, rien ne change.
  const LV = { t: 0, d: 0, n: 0 }, LV_T = [90, 150, 210];
  async function lvFais(op) {
    if (!E || !E.live || !actif || occupe) return; occupe = true; let r; try { r = await api("mlp", { op, tok: TOK }); } catch (e) { occupe = false; return bulle(e.message); }
    occupe = false; TOK = r.tok; const garde = saisie; E = r; if (!r.fini) retiens({ id: "ml", tok: TOK });
    if (op === "passe") { actif = false; return rate(r.rate); }
    LV.n++; if (LV.t < LV_T[LV.n - 1]) LV.t = LV_T[LV.n - 1]; if (r.donnee) SONS.bonne(1); debut(); void garde; grille(E.L, E.essais); echelle();
  }
  function lvPeint() { const m = $("#lvMot"); if (!m) return; const k = Math.min(LV.n, 2), s = Math.max(0, Math.ceil(LV_T[k] - LV.t)); m.textContent = (k < 2 ? "Une lettre dans " : "Mot suivant dans ") + Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); m.className = s <= 10 ? "vite" : ""; $("#lvAide").disabled = k > 1; }
  function lvBarre() {
    let b = $("#lvBarre"); if (!E || !E.live || mode !== "solo") { if (b) b.hidden = true; return; }
    if (!b) { b = document.createElement("div"); b.id = "lvBarre"; b.innerHTML = '<button type="button" id="lvAide">Une lettre</button><span id="lvMot"></span><button type="button" id="lvPasse">Mot suivant</button>'; $("#echelle").after(b); $("#lvAide").onclick = e => { e.currentTarget.blur(); lvFais("aide"); }; $("#lvPasse").onclick = e => { e.currentTarget.blur(); lvFais("passe"); };
      setInterval(() => { const n = Date.now(), dt = Math.min(2, (n - LV.d) / 1000); LV.d = n; if (!E || !E.live || mode !== "solo" || !actif || occupe || $("#v-ml").hidden) return; LV.t += dt; lvPeint(); if (LV.t >= LV_T[Math.min(LV.n, 2)]) lvFais(LV.n < 2 ? "aide" : "passe"); }, 250); }
    b.hidden = false; lvPeint();
  }
  function marche() { T_MOT = Date.now(); LV.t = LV.n = 0; lvBarre(); debut(); actif = !E.fini && (mode === "solo" || mode === "md" || (COURSE && COURSE.depart === 0)); echelle(); grille(E.L, E.essais); clavier(); $("#msg").textContent = ""; }
  function touche(k) {
    if (!actif || occupe || E.fini) return;
    if (k === "Enter") return void envoie();
    if (k === "Backspace") { const f = fixes(); while (saisie.length > 1 && f[saisie.length - 1]) saisie = saisie.slice(0, -1); if (saisie.length > 1) saisie = saisie.slice(0, -1); avance(); SONS.retour(); }
    else if (/^[A-Z]$/.test(k) && saisie.length < E.L) { NEUVE = saisie.length; saisie += k; avance(); SONS.touche(); if (mode === "md" && !E.parti) { E.parti = 1; api("mj", { op: "start", guest: ENG }).catch(() => {}); } } else return;
    $("#msg").textContent = ""; grille(E.L, E.essais);
  }
  let msgT = 0;
  function secoue(m) { $("#msg").textContent = m; clearTimeout(msgT); msgT = setTimeout(() => { if ($("#msg").textContent === m) $("#msg").textContent = ""; }, 2600); SONS.faux(); const r = $("#enCours"); if (!r) return; r.classList.remove("secoue"); void r.offsetWidth; r.classList.add("secoue"); }
  async function envoie() {
    if (saisie.length < E.L) return secoue("Le mot fait " + E.L + " lettres.");
    occupe = true; const avant = E.essais, L = E.L; let r;
    try { r = mode === "md" ? await api("mj", { op: "essai", g: saisie, guest: ENG }) : mode === "solo" ? await api("mlp", { op: "essai", tok: TOK, g: saisie }) : await api("mlp", { op: "cessai", code: COURSE.code, g: saisie }); }
    catch (e) { occupe = false; return bulle(e.message); }
    if (r.refus) { occupe = false; return secoue(r.refus); }
    if (mode === "md") { const n = versMd(r); r = { trouve: n.ok ? n.mot : null, rate: n.fini && !n.ok ? n.mot : null, last: n.essais[n.essais.length - 1], gain: r.gained, gained: r.gained > 0 }; r.moi = n; E.board = n.board; Object.assign(r, n); }
    const nouv = mode === "solo" || mode === "md" ? (mode === "md" ? r.moi : r) : r.moi; if (mode === "solo") { TOK = r.tok; if (!r.fini) retiens({ id: "ml", tok: TOK }); } else if (mode === "course") majCourse(r);
    const essai = r.last || (nouv.essais[nouv.essais.length - 1]); const essais = r.trouve || r.rate ? avant.concat([essai]) : nouv.essais;
    actif = false; grille(L, essais, essais.length - 1);
    essai.c.forEach((c, i) => { setTimeout(() => { if (c === 2) SONS.bonne(i); else if (c === 1) SONS.place(); else SONS.terne(); }, i * DELAI); });
    E = nouv;
    setTimeout(() => { occupe = false;
      if (r.trouve) return reussi(r.trouve, r.gain || 0, r.gained);
      if (r.rate) return rate(r.rate);
      debut(); actif = true; echelle(); grille(E.L, E.essais); clavier(); }, L * DELAI + 450);
  }
  let T_MOT = 0;   // live : heure d'arrivée du mot à l'écran
  const quiLive = mot => { if (!LIVE) return ""; try { const n = parent.MOTQUI(mot, T_MOT); return n === "un joueur" ? "le chat" : n; } catch (e) { return ""; } };   // spectateur qui a écrit le mot en premier
  // le pseudo doit se lire sur un petit téléphone, où TikTok réduit l'image et couvre le bas : le plus grand possible selon sa longueur
  // 29/12 (Juvenal : un podium à la fin de chaque manche) : la page du live compte les mots trouvés par les spectateurs et montre le podium, puis le jeu reprend
  const compteLive = mot => { if (LIVE) try { return parent.MOTTROUVE(mot, T_MOT) || 0; } catch (e) {} return 0; };
  const manche = id => { if (LIVE) try { parent.MANCHE(id); } catch (e) {} };
  const podium = (quoi, suite) => { let vu = false; const va = () => { if (vu) return; vu = true; suite(); }; if (LIVE) try { if (parent.PODIUM(quoi, va)) return; } catch (e) {} va(); };
  let PODC = "";   // course dont le podium est montré ou passé
  const quiHTML = (qui, nb) => '<div class="lv-qui' + ([...qui].length > 14 ? " l" : [...qui].length > 9 ? " m" : "") + '">Trouvé par<b>' + esc(qui) + "</b>" + (nb > 1 ? "<small>déjà " + nb + " mots" + N + "!</small>" : "") + "</div>";
  function bandeauQui(qui, nb) { let e = $("#lvBan"); if (!e) { e = document.createElement("div"); e.id = "lvBan"; e.setAttribute("role", "status"); $("#v-ml").append(e); } e.innerHTML = quiHTML(qui, nb); e.hidden = false; clearTimeout(bandeauQui.t); bandeauQui.t = setTimeout(() => { e.hidden = true; }, 4500); }   // duel : la course continue dessous
  function reussi(mot, gain, gagne) {
    const qui = quiLive(mot), nb = compteLive(mot);
    { const l = $$("#grille .rang").filter(x => x.querySelector(".s2")).pop(); if (l) { l.classList.add("danse"); [...l.children].forEach((c, i) => c.style.animationDelay = i * 55 + "ms"); } }
    if (E.live) {   // live : « Bravo » 3 secondes, puis le mot suivant tout seul ; à la fin de la série, une autre commence
      const f = E.fini; if (f) { SONS.victoire(); confettis(90); } else SONS.ok(); echelle(); const z = $("#entre"); let ici = E;
      z.innerHTML = '<div class="ttl">Bravo' + N + '!</div>' + (qui ? quiHTML(qui, nb) : "") + '<div>Le mot était <b>' + esc(mot) + '</b></div><div class="gain">+' + pts(gain) + '</div><button class="btn' + (qui ? "" : " jaune") + '" id="suite" type="button">' + (f ? "Nouvelle série" : "Mot suivant" + N + ": " + E.L + " lettres") + "</button>";
      z.hidden = false; const va = () => { if (E !== ici || $("#v-ml").hidden) return; ici = null; z.hidden = true; f ? podium("manche", () => { if (!$("#v-ml").hidden) jouerSolo(); }) : marche(); }; z.classList.toggle("lv-haut", !!qui); $("#suite").onclick = va; if (qui && !f) confettis(40); return void setTimeout(va, qui ? 6000 : 3000);   // le temps de lire le pseudo à voix haute
    }
    if (mode === "md" || E.fini) SONS.victoire(); else SONS.ok(); echelle();
    if (mode === "md") { confettis(90); return void setTimeout(() => podium("mot", fin), 700); }
    if (E.fini) { confettis(90); return void fin(); }
    if (mode === "course") { if (qui) bandeauQui(qui, nb); else bulle("Bravo" + N + "! " + mot + " · +" + RT.nb(gain) + N + "pts. Marche suivante" + N + "!"); return marche(); }
    const ici = E; return void setTimeout(() => { if (E === ici && !$("#v-ml").hidden) bravo(mot, gain, gagne); }, 750);   // 28/12 : on voit d'abord le mot danser
  }
  // défis du jour réussis avant l'inscription : le carnet de l'appareil devient celui du pseudo (sinon l'accueil les affiche « à faire »)
  function carnets() { for (const d of DEFIS) { if (!d.cle) continue; try { const k = "mp-" + d.cle + "-faits", inv = JSON.parse(LS.get(k) || "{}"), moi = JSON.parse(LS.get(k + ":" + ME.name) || "{}"); if (!Object.keys(inv).length) continue; for (const i in inv) moi[i] = moi[i] ? { c: Math.min(moi[i].c, inv[i].c), e: Math.max(moi[i].e, inv[i].e) } : inv[i]; LS.set(k + ":" + ME.name, JSON.stringify(moi)); } catch (e) {} } }
  function bravo(mot, gain, gagne) {
    const z = $("#entre"); z.innerHTML = '<div class="ttl">Bravo' + N + '!</div><div>Tu as trouvé <b>' + esc(mot) + '</b></div><div class="gain">+' + pts(gain) + (gagne && ME ? " au classement" : "") + '</div><button class="btn jaune" id="suite" type="button">Marche suivante' + N + ": " + E.L + " lettres</button>";
    z.hidden = false; $("#suite").onclick = () => { z.hidden = true; marche(); }; $("#suite").focus();
  }
  function rate(mot) { if (E.live) { const ici = E; SONS.perdu(); echelle(); $("#msg").innerHTML = "Le mot était <b>" + esc(mot) + "</b>"; return void setTimeout(() => { if (E !== ici || $("#v-ml").hidden) return; E.fini ? podium("manche", () => { if (!$("#v-ml").hidden) jouerSolo(); }) : marche(); }, 3200); }
    SONS.perdu(); echelle(); $("#msg").innerHTML = "Le mot était <b>" + esc(mot) + "</b>"; if (mode === "solo" || mode === "md") setTimeout(() => void fin(), 1600); else { actif = false; clavier(); $("#msg").innerHTML += " · tu attends la fin de la course"; } }
  function fin() {
    if (LIVE && mode === "course" && COURSE && PODC !== COURSE.code) { const c = COURSE.code; if (PODC === c + "…") return; PODC = c + "…"; clearTimeout(poll); actif = false; return podium("manche", () => { PODC = c; if (COURSE && COURSE.code === c) fin(); }); }
    window.__suivi && window.__suivi("fini");   // 26/12 : partie terminée comptée par lien de suivi, même sans pseudo
    actif = false; clearTimeout(poll); echelle(); SS.set("mp-jeu-encours", "");
    const n = E.longueurs.length, ok = E.marches.filter(m => m.ok).length;
    let titre, pop, sous = "", bonusCourse = 0; $("#finCl").innerHTML = ""; $("#finAccueil").hidden = false; finInscr(false, E.pts);
    if (mode === "md") {
      $("#finPop").src = E.ok ? "/d/pop-victoire-d9b3c764d3.webp" : "/d/pop-perdu-b4dd8a59b8.webp"; $("#finT").textContent = E.ok ? "Bravo" + N + "!" : "Pas cette fois";
      $("#finS").textContent = pts(E.pts || 0); $("#finN").innerHTML = (E.ok ? "Trouvé en " + E.essais.length + " essai" + (E.essais.length > 1 ? "s" : "") : "Le mot était <b>" + esc(E.mot || "") + "</b>") + (E.def ? "<br><i>" + esc(E.def) + "</i>" : "") + "<br>Nouveau mot demain" + N + "!";
      const b = (E.board && (E.board.today || E.board.list)) || []; $("#finM").innerHTML = ""; $("#finCl").innerHTML = b.length ? '<div class="rj-t"><b>Classement du jour</b><span>' + E.board.found + "/" + E.board.played + (E.board.found > 1 ? " ont" : " a") + ' trouvé</span></div><p class="rj-r">Le moins d\'essais gagne, puis le plus rapide.</p>' + tousJ(b, 5) : "";
      LS.set("mp-md-jour", jourParis());
      // 29/12 (Juvenal) : deux boutons pour un invité (S'inscrire, Défi suivant), un seul pour un inscrit ; la croix ferme
      { const d = DEFIS.find(d => d.cle && !defiFait(d)); $("#finRejouer").textContent = d ? "Défi suivant : " + d.nom : "Nouveau jeu : Mot libre"; FIN_REJOUER = d ? d.go : jouerSolo; $("#finAccueil").hidden = true; finInscr(true, E.pts); }
      ouvreFen("#fin"); return;
    }
    if (mode === "course" && COURSE) {
      const gagne = COURSE.gagnant === ME.name; titre = gagne ? "Tu gagnes la course" + N + "!" : COURSE.gagnant ? COURSE.gagnant + " gagne la course" : "Course terminée";
      pop = gagne ? "/d/pop-victoire-d9b3c764d3.webp" : "/d/pop-perdu-b4dd8a59b8.webp"; if (gagne) { confettis(90); SONS.victoire(); if (ok >= 1) { sous = " · dont +10" + N + "pts de victoire"; bonusCourse = 10; } else sous = " · pas de prime de victoire sans marche réussie"; } else SONS.perdu();
    } else { titre = ok === n ? "Sans faute, bravo" + N + "!" : "Parcours terminé"; pop = ok === n ? "/d/pop-victoire-d9b3c764d3.webp" : ok >= 3 ? "/d/pop-saut-097d07117c.webp" : "/d/pop-perdu-b4dd8a59b8.webp"; }
    $("#finPop").src = pop; $("#finT").textContent = titre; $("#finS").textContent = pts((E.pts || 0) + bonusCourse);   // en course gagnée, le total compte la prime de victoire (avant : « 0 pt » puis « +10 pts »)
    $("#finN").textContent = ok + " marche" + (ok > 1 ? "s" : "") + " sur " + n + sous;
    $("#finM").innerHTML = E.marches.map(m => '<div class="' + (m.ok ? "ok" : "ko") + '"><span>' + m.L + " lettres</span><b>" + esc(m.mot) + "</b><span>" + (m.ok ? m.essais + " essai" + (m.essais > 1 ? "s" : "") : "raté") + "</span></div>").join("");
    $("#finRejouer").textContent = mode === "course" ? "Revanche" : "Rejouer";
    // 15/12 (Juvenal) : vraie revanche de course (comme les autres jeux) : proposée tout de suite à l'adversaire, on suit sa réponse ici
    FIN_REJOUER = mode === "course" ? async () => { const adv = COURSE && COURSE.joueurs && COURSE.joueurs.filter(j => j.nom !== ME.name && !j.parti).map(j => j.nom), retour = () => ouvreFen("#fin");
      if (adv && adv.length && (RT.salon() || RT.ami(adv[0]))) { try { const r = await api("sal", { op: "defie", salon: RT.salon(), a: adv, jeu: "ml", niv: "normal", rev: true }); quitteCourse(); if (r.croise) RT.attendre(r.defi, retour); else RT.suivre(r.defi, retour); return; } catch (e) { bulle(e.message); } }
      quitteCourse(); montre("accueil"); RT.choisir("ml", null, adv || []); } : jouerSolo;
    ouvreFen("#fin");
  }
  $("#finRejouer").onclick = () => { fermeFens(); if (FIN_REJOUER) FIN_REJOUER(); };
  // bouton « S'inscrire » des invités : en premier après un défi du jour (d), sinon sous « Rejouer » ; ses points le suivent
  function finInscr(d, n) { const b = $("#finInscr"); b.hidden = !!ME; b.classList.toggle("jaune", !!d); b.classList.toggle("apres", !d); $("#finRejouer").classList.toggle("jaune", !(d && !ME)); b.innerHTML = "S'inscrire<small>" + (n >= 1 ? "et garder mes " + pts(n) : "et garder mes parties") + "</small>"; b.dataset.d = d ? "1" : ""; $("#fin .fen").classList.toggle("fin-jour", !!d); $("#fin .fen").scrollTop = 0; }
  $("#finInscr").onclick = e => { fermeFens(); SS.set("mp-suite", e.currentTarget.dataset.d); montre("profil"); };
  $("#finAccueil").onclick = () => { fermeFens(); montre("accueil"); };
  $("#mlRetour").onclick = () => { if (enPartie()) return demandeQuitter(); montre("accueil"); };
  $("#clavier").addEventListener("click", ev => { const b = ev.target.closest("[data-k]"); if (b) touche(b.dataset.k); });
  addEventListener("keydown", ev => { if ($("#v-ml").hidden || ev.ctrlKey || ev.metaKey || ev.altKey || ev.target.tagName === "INPUT") return; if (ev.key === "Enter" || ev.key === "Backspace") { ev.preventDefault(); return touche(ev.key); } const k = ev.key.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase(); if (/^[A-Z]$/.test(k)) touche(k); });
  addEventListener("resize", () => { if (E && !$("#v-ml").hidden) grille(E.L, E.essais); });
  if (window.ResizeObserver) new ResizeObserver(() => { if (E && !$("#v-ml").hidden) ajuste(E.L); }).observe($("#zone"));

  // ---- Mot du jour (même écran que Mot libre) : un mot par jour, la 1re lettre donnée, 6 essais
  // 30/11 : petit tutoriel pour les nouveaux visiteurs (une seule fois) : pseudo, salon, duel
  (() => {
    if (LS.get("mp-tuto") || ME) return;
    // 15/12 (Juvenal) : le tutoriel commence par jouer, puis les points, puis le salon
    const P = [["Bienvenue sur Motipop" + N + "!", "Des jeux de mots gratuits, sans pub ni compte."],
      ["1. Comment jouer ?", "Chaque jeu s'explique en 3 étapes."],
      ["2. Garde tes points", "Choisis un pseudo dans l'onglet Profil."],
      ["3. Joue à plusieurs", "Ajoute des amis dans l'onglet Salon et défie-les."]];
    let i = 0; const fin = () => { LS.set("mp-tuto", "1"); $("#fenTuto").hidden = true; };
    const peint = () => { $("#tuPas").textContent = i ? i + " / 3" : ""; $("#tuT").textContent = P[i][0]; $("#tuX").textContent = P[i][1]; $("#tuGo").textContent = i === P.length - 1 ? "C'est parti" + N + "!" : "Suivant"; };
    $("#tuGo").onclick = () => { if (i < P.length - 1) { i++; peint(); } else fin(); };
    $("#tuNon").onclick = fin;
    setTimeout(() => { if (VUE === "accueil" && !document.querySelector(".voile:not([hidden])")) { peint(); ouvreFen("#fenTuto"); } }, 1500);
  })();
  // 30/11 : bannière « Installer l'appli » (téléphones seulement, pas dans l'appli déjà installée, revient au plus une fois par semaine)
  (() => {
    const deja = matchMedia("(display-mode: standalone)").matches || navigator.standalone, tel = /Android|iPhone|iPad/i.test(navigator.userAgent);
    // 26/12 : 1re ouverture depuis l'écran d'accueil comptée une fois ; ligne « Installer Motipop » toujours visible dans le Profil
    if (deja) { if (LS.get("mp-inst-lance") !== "1") { LS.set("mp-inst-lance", "1"); try { navigator.sendBeacon("/api/installe", JSON.stringify({ e: "lance", o: /iPhone|iPad/i.test(navigator.userAgent) ? "iphone" : tel ? "android" : "ordi" })); } catch (e) {} } }
    else $("#instLien").hidden = false;
    const interne = /musical_ly|Bytedance|TikTok|trill_|Instagram|FBAN|FBAV|FB_IAB|Snapchat|; wv\)/i.test(navigator.userAgent);   // navigateur d'une appli : impossible d'installer d'ici, /app explique
    const vu = +(LS.get("mp-inst-vu") || 0); if (deja || !tel || Date.now() - vu < 7 * 864e5) return;
    let evt = null; const ios = /iPhone|iPad/i.test(navigator.userAgent);
    const montreB = () => { if (VUE === "accueil") $("#installe").hidden = false; };
    const cache = () => { $("#installe").hidden = true; LS.set("mp-inst-vu", String(Date.now())); };
    addEventListener("beforeinstallprompt", e => { e.preventDefault(); evt = e; setTimeout(montreB, 2500); });
    addEventListener("appinstalled", () => { cache(); try { navigator.sendBeacon("/api/installe", JSON.stringify({ e: "ok", o: "android" })); } catch (e) {} });
    if (ios || interne) { $("#instGo").textContent = "Comment faire"; setTimeout(montreB, 2500); }
    $("#instGo").onclick = async () => { if (!evt) { cache(); location.href = "/app"; return; } evt.prompt(); try { await evt.userChoice; } catch (e) {} evt = null; cache(); };
    $("#instX").onclick = cache;
  })();
  // 30/11 : classement du jour dans la page du Mot du jour (bouton qui saute au-dessus de la grille)
  // 29/12 (Juvenal : « voir tout le classement ») : les premiers, ta ligne si tu es plus bas, puis la suite dans un menu déroulant
  // 29/12 (soir, Juvenal : « il est pas bon ») : chaque ligne montre ce qui décide de la place (essais, puis temps) ; les invités sont numérotés
  const duree = ms => { if (ms == null) return ""; const s = Math.max(1, Math.round(ms / 1000)), z = n => String(n).padStart(2, "0"); return s < 60 ? s + N + "s" : s < 3600 ? Math.floor(s / 60) + N + "min" + N + z(s % 60) : Math.floor(s / 3600) + N + "h" + N + z(Math.floor(s % 3600 / 60)); };
  const INCONNU = '<span class="av inv"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.5" r="4"/><path d="M4 21c0-4.5 3.5-7 8-7s8 2.5 8 7z"/></svg></span>';
  const ligneJ = (x, k, bas) => '<div class="rj' + (x.ok ? k < 3 ? " r" + (k + 1) : "" : " non") + (x.moi ? " moi" : "") + (bas ? " bas" : "") + '"><i class="rg">' + (k + 1) + "</i>" + (x.guest ? INCONNU : vignette(x.skin, x.name, false, 36)) + "<b><span>" + esc(x.moi && x.guest ? "Toi" : x.name) + (x.moi && !x.guest ? ' <u>Toi</u>' : "") + "</span><small>" + pts(x.pts) + "</small></b><em>" + (x.ok ? x.n + N + "essai" + (x.n > 1 ? "s" : "") + "<small>" + duree(x.ms) + "</small>" : x.done ? "Raté" : "En cours<small>" + x.n + N + "essai" + (x.n > 1 ? "s" : "") + "</small>") + "</em></div>";
  function tousJ(L, n) {
    if (L.length <= n + 1) return L.map((x, k) => ligneJ(x, k)).join(""); const i = L.findIndex(x => x.moi);
    return L.slice(0, n).map((x, k) => ligneJ(x, k)).join("") + (i >= n ? ligneJ(L[i], i, true) : "") +
      '<details class="tj"><summary><span class="tj-o">Tout le classement (' + L.length + ')</span><span class="tj-f">Réduire le classement</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></summary><section aria-label="Suite du classement">' + L.slice(n).map((x, k) => ligneJ(x, k + n)).join("") + "</section></details>";
  }
  const lTop = b => { const n = b && b.found || 0; $("#mdTopN").textContent = n ? " · " + n + " ont trouvé" : ""; };
  $("#mdTop").onclick = async () => {
    let b = E && E.board; try { b = (await api("mj", { op: "etat", guest: ENG })).board || b; } catch (e) {}
    const L = (b && (b.today || b.list)) || []; lTop(b);
    $("#topS").textContent = b && b.played ? b.found + " joueur" + (b.found > 1 ? "s" : "") + " sur " + b.played + (b.found > 1 ? " ont" : " a") + " trouvé le mot" : "Personne n'a encore joué aujourd'hui.";
    const pc = b && b.played ? Math.round(100 * b.found / b.played) : 0; $("#topB").style.width = pc + "%"; $("#topB").parentNode.hidden = !(b && b.played);
    $("#topL").innerHTML = L.length ? tousJ(L, 5) : '<p class="muet">Sois le premier au classement' + N + "!</p>"; $("#topR").hidden = !L.length;
    ouvreFen("#fenTop"); $("#fenTop .fen").scrollTop = 0;
  };
  function versMd(r) { lTop(r.board); return { L: r.len, premiere: r.first, essais: r.tries || [], fini: !!r.done, ok: !!r.ok, mot: r.word, def: r.def, pts: r.pts || 0, longueurs: [r.len], etape: 0, marches: [], board: r.board }; }
  async function jouerMd() {
    fermeFens(); quitteCourse(); mode = "md"; COURSE = null; $("#adv").hidden = true; $("#depart").hidden = true; $("#entre").hidden = true;
    let r; try { r = await api("mj", { op: "etat", guest: ENG }); } catch (e) { return bulle(e.message); }
    E = versMd(r); if (!E.fini) manche("md" + jourParis()); montre("ml"); marche(); if (!E.fini) retiens({ id: "md" });
    if (E.fini) setTimeout(fin, 400);
  }
  async function jouerSolo(tok) {   // tok : jeton gardé pendant la partie → « Reprendre le jeu » après une actualisation repart où on en était
    fermeFens(); quitteCourse(); mode = "solo"; COURSE = null; $("#adv").hidden = true; $("#depart").hidden = true; $("#entre").hidden = true;
    let r = null; if (tok) { try { r = await api("mlp", { op: "vue", tok }); if (r.fini || !!r.live !== LIVE) r = null; } catch (e) { r = null; } }
    try { if (!r) r = await api("mlp", LIVE ? { op: "new", live: 1 } : { op: "new" }), manche("s" + Date.now()); TOK = r.tok; E = r; } catch (e) { return bulle(e.message); }
    montre("ml"); marche(); retiens({ id: "ml", tok: TOK });
  }

  // ---- course à deux
  function majCourse(c) {
    COURSE = c; const adv = $("#adv"); adv.hidden = false; const n = 6;
    adv.innerHTML = c.joueurs.map(j => { const moi = j.nom === ME.name, pc = Math.max(4, Math.round(100 * (j.fin ? n : j.etape) / n)); return '<div class="lg ' + (moi ? "moi" : "lui") + '"><span>' + esc(moi ? "Toi" : j.nom) + '</span><i><b style="width:' + pc + '%"></b></i><span style="width:auto">' + (j.fin ? "arrivé" : j.out ? "arrêté" : (j.etape + 1) + "/6") + "</span></div>"; }).join("");
  }
  function quitteCourse() { clearTimeout(poll); if (mode === "course" && COURSE && !COURSE.fini) api("mlp", { op: "cquit", code: COURSE.code }).catch(() => {}); COURSE = null; }
  async function suisCourse() {
    clearTimeout(poll); if (!COURSE) return;
    let c; try { c = await api("mlp", { op: "cget", code: COURSE.code, ...(LIVE ? { live: 1 } : {}) }); } catch (e) { bulle(e.message); return; }
    majCourse(c);
    if (c.attente) { $("#attS").innerHTML = c.pub ? "Partie rapide : on te trouve un adversaire." : "Envoie ce code à ton adversaire" + N + ": <b style=\"font-size:1.6rem;letter-spacing:.15em;color:var(--act)\">" + c.code + "</b>"; poll = setTimeout(suisCourse, 1500); return; }
    if (!$("#fenAttente").hidden) { fermeFens(); montre("ml"); }
    if (c.depart > 0) { $("#depart").hidden = false; $("#depart").textContent = Math.ceil(c.depart / 1000); actif = false; poll = setTimeout(suisCourse, Math.min(500, c.depart)); return; }
    if (!$("#depart").hidden) { $("#depart").hidden = true; E = c.moi; marche(); }
    if (c.fini) { E = c.moi; return fin(); }
    poll = setTimeout(suisCourse, 2000);
  }
  async function lanceCourse(op, code) {
    if (!ME) { fermeFens(); montre("profil"); bulle("Choisis d'abord ton pseudo."); return; }
    mode = "course"; $("#entre").hidden = true;
    let c; try { c = await api("mlp", { op, code, ...(LIVE ? { live: 1 } : {}) }); } catch (e) { mode = "solo"; return bulle(e.message); }
    COURSE = c; E = c.moi; RT.code = c.code; manche("c" + c.code); retiens({ id: "ml", course: c.code });
    $("#attT").textContent = c.attente ? "En attente d'un adversaire…" : "C'est parti" + N + "!";
    $("#attA").innerHTML = (c.pub ? "" : '<button class="btn jaune" id="attPartage" type="button">Envoyer le lien</button>') + '<button class="btn" id="attX" type="button">Annuler</button>';
    const pa = $("#attPartage"); if (pa) pa.onclick = async () => { const url = location.origin + "/appli#course/" + c.code, t = "Viens faire une course de Mot libre contre moi sur Motipop" + N + "! Code " + c.code; try { if (navigator.share) await navigator.share({ title: "Motipop", text: t, url }); else { await navigator.clipboard.writeText(t + " " + url); bulle("Lien copié."); } } catch (e) {} };
    $("#attX").onclick = () => { quitteCourse(); mode = "solo"; fermeFens(); montre("accueil"); };
    if (c.attente) ouvreFen("#fenAttente"); else { fermeFens(); montre("ml"); marche(); }
    suisCourse();
  }
  function ouvreCourse(code) { if (/^[A-Z]{4}$/.test(code)) lanceCourse("cjoin", code); }

  // ---------- démarrage ----------
  // 12/12 : on attend aussi que les scripts des jeux soient chargés (ils viennent après appli.js) : sur un premier chargement,
  // un lien de défi (#partie/mm/…) arrivait avant le jeu, affichait « Ce jeu arrive. » et laissait le joueur sur l'accueil
  // ---------- 12/12 : notification « nouveau Mot du jour » (seulement quand le jeu est installé sur le téléphone) ----------
  const installe = () => { try { return matchMedia("(display-mode: standalone)").matches || navigator.standalone === true || document.referrer.indexOf("android-app://") === 0; } catch (e) { return false; } };
  const pushOk = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  const versU8 = s => { const b = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)); return Uint8Array.from(b, c => c.charCodeAt(0)); };
  async function abonnePush(confirme) {
    const reg = await navigator.serviceWorker.ready; let sub = await reg.pushManager.getSubscription();
    if (!sub) { const r = await api("push", { op: "cle" }); sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: versU8(r.cle) }); }
    await api("push", { op: "abo", sub: sub.toJSON(), confirme: !!confirme });
  }
  // 12/12 (Juvenal) : une fenêtre à l'ouverture du jeu installé. Acceptée → plus jamais proposée ; refusée → reproposée la semaine
  // suivante (à partir du lundi) ; bloquée par le téléphone → on ne demande plus. Elle attend qu'aucune autre fenêtre ne soit ouverte.
  const semaine = () => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.toISOString().slice(0, 10); };
  async function desabonnePush() { try { const reg = await navigator.serviceWorker.ready, sub = await reg.pushManager.getSubscription(); if (sub) { api("push", { op: "retire", endpoint: sub.endpoint }).catch(() => {}); await sub.unsubscribe(); } } catch (e) {} }
  // le choix du joueur est gardé dans « mp-notif-oui » : dans l'appli du Play Store, Android donne souvent la permission d'office,
  // on demande donc quand même l'accord du joueur dans la fenêtre avant de l'abonner
  function proposeNotif() {
    if (!installe() || !pushOk()) return;
    if (LS.get("mp-notif-oui") === "1") {   // déjà d'accord : abonnement tenu à jour
      if (Notification.permission === "granted") { abonnePush().then(regSoir).catch(() => {}); return; }
      LS.set("mp-notif-oui", "");   // le téléphone a retiré la permission depuis : on reprend comme si le joueur n'avait pas répondu
    }
    if (Notification.permission === "denied" || LS.get("mp-notif-refus") === semaine()) return;
    quandLibre(() => {
      const f = $("#fenNotif"); if (!f) return; f.hidden = false;
      $("#notifNon").onclick = () => { LS.set("mp-notif-refus", semaine()); f.hidden = true; desabonnePush(); };
      $("#notifOui").onclick = async () => {
        let p = Notification.permission; if (p !== "granted") { try { p = await Notification.requestPermission(); } catch (e) {} }
        f.hidden = true; if (p !== "granted") { LS.set("mp-notif-refus", semaine()); return; }
        try { await abonnePush(true); LS.set("mp-notif-oui", "1"); bulle("C'est noté" + N + ": le Mot du jour à 8 h, et un rappel à 18 h 30 s'il te reste un défi."); }
        catch (e) { LS.set("mp-notif-refus", semaine()); bulle("Notifications indisponibles sur ce téléphone."); }
      };
    });
  }
  // attend qu'aucune autre fenêtre ne soit ouverte
  function quandLibre(fn, essais = 0) { if (essais > 80) return; if ($$(".voile").some(v => !v.hidden) || document.getElementById("demarrage")) return setTimeout(quandLibre, 1500, fn, essais + 1); fn(); }
  // 27/12 (Juvenal : deux notifications par jour) : « Rappel du soir » dans le Profil, visible quand les notifications sont actives ; allumé au départ
  async function regSoir() {
    const l = $("#soirReg"), sw = $("#soirSw"); if (!l) return; if (!installe() || !pushOk() || LS.get("mp-notif-oui") !== "1" || Notification.permission !== "granted") { l.hidden = true; return; }
    try { const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription(); if (!sub) { l.hidden = true; return; } const e = sub.endpoint; sw.checked = (await api("push", { op: "soir", endpoint: e })).oui; l.hidden = false;
      sw.onchange = async () => { const oui = sw.checked; try { await api("push", { op: "soir", endpoint: e, oui }); bulle(oui ? "Rappel à 18 h 30 activé." : "Plus de rappel le soir."); } catch (x) { sw.checked = !oui; bulle(x.message); } }; } catch (e) {}
  }
  {
    $$("#confortBox input[data-cf]").forEach(i => { i.checked = MP_CF(i.dataset.cf); i.onchange = () => { LS.set("mp-cf-" + i.dataset.cf, i.checked ? "1" : "0"); cfClasses(); }; }); }
  // 19/12 : interrupteur « Sons des jeux » du Profil (tous les jeux, appli et pages d'action)
  { const sw = $("#sonSw"); if (sw) { sw.checked = !coupe(); sw.onchange = () => { LS.set("mp-son-choix", "1");
      if (sw.checked) { LS.del("fl-sound"); LS.set("mp-act-muet", "0"); try { SONS.ok(); } catch (e) {} bulle("Sons activés."); } else { LS.set("fl-sound", "off"); LS.set("mp-act-muet", "1"); bulle("Sons coupés."); } }; } }
  // 12/12 : dans le Profil, un interrupteur pour arrêter ou reprendre la notification (jeu installé seulement)
  function regNotif() {
    const l = $("#notifReg"), sw = $("#notifSw"); if (!l || !installe() || !pushOk()) return; l.hidden = false;
    sw.checked = LS.get("mp-notif-oui") === "1" && Notification.permission === "granted";
    sw.onchange = async () => {
      if (!sw.checked) { LS.set("mp-notif-oui", ""); LS.set("mp-notif-refus", semaine()); await desabonnePush(); regSoir(); bulle("Notifications arrêtées."); return; }
      let p = Notification.permission; if (p !== "granted") { try { p = await Notification.requestPermission(); } catch (e) {} }
      if (p !== "granted") { sw.checked = false; bulle(p === "denied" ? "Notifications bloquées dans les réglages du téléphone." : "Touche « Autoriser » pour être prévenu.", 6000); return; }
      try { await abonnePush(true); LS.set("mp-notif-oui", "1"); regSoir(); bulle("C'est noté" + N + ": à 8 h, puis à 18 h 30 s'il te reste un défi."); } catch (e) { sw.checked = false; bulle("Notifications indisponibles sur ce téléphone."); }
    };
  }
  const DEMARRE = chargeMoi();
  DEMARRE.then(() => { setTimeout(proposeNotif, 800); regNotif(); }).catch(() => {});
  Promise.allSettled([DEMARRE, PAGE_PRETE]).then(() => { if (window.__finDemarrage) window.__finDemarrage(); });   // 12/12 : l'écran de démarrage s'efface (même si le réseau a échoué)
  Promise.all([DEMARRE, PAGE_PRETE]).then(() => {
    const h = location.hash.slice(1);
    if (h.startsWith("course/")) { montre("accueil", false); ouvreCourse(h.slice(7).toUpperCase()); }
    else if (h.startsWith("partie/")) { montre("accueil", false); ouvrePartie(h.slice(7)); }
    else if (h === "motlibre") { montre("accueil", false); ouvreJeu(JEUX.find(x => x.id === "ml")); }
    else if (h === "regles") { montre("regles", false); }
    else if (h === "motdujour") { montre("accueil", false); jouerMd(); }
    else if (h.startsWith("jeu/")) { const j = JEUX.concat(DEFIS).find(x => x.id === h.slice(4)); montre("accueil", false); if (j) { if (j.go) j.go(); else ouvreJeu(j); } }   // 06/12 : lien « Jouer » des pages Google
    // 26/12 : arrivée depuis une vidéo — la partie démarre tout de suite, en Facile ; une partie gardée passe par la fenêtre (« Reprendre »)
    else if (h.startsWith("suite/")) { const id = h.slice(6), j = JEUX.find(x => x.id === id), c = CONF[id]; montre("accueil", false);
      if (j && !j.act) { if (c.save && partieGardee(c.save)) ouvreJeu(j); else if (id === "ml") jouerSolo(); else ouvreNatif(id, { niv: "facile" }); } }
    else if (h.startsWith("rejoindre/")) { montre("salon", false); salonRejoindreLien(h.slice(10)); }
    else { montre(VUES.includes(h) && !PLEIN.includes(h) ? h : "accueil", false); repriseApresActualisation(); }
  });
})();
