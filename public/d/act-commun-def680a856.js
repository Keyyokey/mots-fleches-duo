// 29/11 : base commune des jeux d'action de l'appli (Tranche-mots, Vrai ou faux express).
// En-tête (accueil, niveau, vies, score, son), fenêtre de départ (règles + niveau), fenêtre de fin (score, record,
// points gagnés au classement). Chaque jeu appelle ACT.init({ cle, nom, regles, niveaux, demarre }) puis ACT.fin(score).
(() => {
  "use strict";
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const N = " ";
  const LS = { get: k => { try { return localStorage.getItem(k) } catch (e) { return null } }, set: (k, v) => { try { localStorage.setItem(k, v) } catch (e) {} } };
  let ME = null; try { ME = JSON.parse(LS.get("fl-me") || "null"); if (ME && (!ME.name || !ME.token || ME.guest)) ME = null; } catch (e) {}
  async function api(route, body) {
    const r = await fetch("/api/p/" + route, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(Object.assign(ME ? { name: ME.name, token: ME.token } : {}, body || {})) });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.msg || j.error || "Petit souci."); return j;
  }
  // ---------- sons (petits bips synthétisés, coupables) ----------
  let AC = null, muet = LS.get("mp-act-muet") === "1";
  function bip(f, d, type, vol, glisse) {
    if (muet) return; try {
      AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === "suspended") AC.resume();
      const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime; o.type = type || "sine"; o.frequency.setValueAtTime(f, t);
      if (glisse) o.frequency.exponentialRampToValueAtTime(glisse, t + d); g.gain.setValueAtTime(vol || 0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
      o.connect(g).connect(AC.destination); o.start(t); o.stop(t + d + 0.02);
    } catch (e) {}
  }
  // vrais bruitages (banque de Juvenal, sons_appli.js) choisis pour chaque jeu ; le bip fabriqué reste en secours
  //  Tranche-mots : syllabe juste = tuile, coup de lame « pas encore » = pop, mot = mot ; Vrai ou faux : juste = ok, série = ding ;
  //  Serpent : lettre mangée = pop, mot = mot ; tous : erreur = faux, dernières secondes = tic-tac, record = victoire, fin = ding
  const CARTE = { tranche: { bon: "tmCoupe2", coupe: "tmCoupe", app: "tmApp" }, vraifaux: { bon: "ok", coupe: "efface" } };   // 30/11 : sons de Juvenal pour Tranche-mots et le Serpent
  const vrai = (k, secours, v) => { if (muet) return; const n = (CARTE[CFG && CFG.cle] || {})[k] || k; if (!(window.BRUIT && BRUIT.play(n, v))) secours(); };
  const SON = {
    app: () => vrai("app", () => {}, 0.45),   // 30/11 : une bulle apparaît (Tranche-mots)
    bon: () => vrai("bon", () => { bip(660, 0.09, "triangle", 0.14); setTimeout(() => bip(990, 0.12, "triangle", 0.12), 70); }),
    mot: () => vrai("mot", () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => bip(f, 0.14, "triangle", 0.12), i * 80))),
    faux: () => vrai("faux", () => bip(180, 0.25, "sawtooth", 0.09, 90), CFG && CFG.cle === "vraifaux" ? 1.7 : 0.8),   // 07/12 : buzzer de Vrai ou faux remis au niveau du « ok » (il était 7 dB plus bas)
    buzzer: () => vrai("buzzer", () => bip(140, 0.6, "sawtooth", 0.1, 70), 1.9),   // 07/12 : partie perdue (buzzer grave et plus long)
    coupe: () => vrai("coupe", () => bip(900, 0.07, "square", 0.04, 300), 0.5),
    tic: () => vrai("tic", () => bip(1200, 0.03, "sine", 0.05)),
    tictac: () => vrai("tictac", () => [0, 300, 600, 900].forEach(t => setTimeout(() => bip(1200, 0.03, "sine", 0.05), t)), 0.8),
    serie: () => vrai("ding", () => bip(1320, 0.2, "sine", 0.1)),
    victoire: () => vrai("victoire", () => [523, 659, 784, 1046, 1318].forEach((f, i) => setTimeout(() => bip(f, 0.16, "triangle", 0.12), i * 90))),
    fin: () => vrai("ding", () => bip(784, 0.3, "sine", 0.1)),
    turbo: () => { bip(140, 0.35, "sawtooth", 0.05, 520); bip(300, 0.3, "triangle", 0.04, 900); },
  };
  // icône au trait arrondi, comme les autres icônes de l'appli (haut-parleur + ondes, ou barré quand le son est coupé)
  const IC_SON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4.5 4.5 0 0 1 0 6"/><path d="M18 6.5a8 8 0 0 1 0 11"/></svg>';
  const IC_MUET = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="m16 9.5 5 5"/><path d="m21 9.5-5 5"/></svg>';
  function peintSon() { const b = $("#son"); if (b) { b.innerHTML = muet ? IC_MUET : IC_SON; b.setAttribute("aria-label", muet ? "Remettre le son" : "Couper le son"); b.classList.toggle("coupe", muet); } }
  const vibre = ms => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {} };

  let CFG = null, NIV = null, GID = null, enCours = false, fige = false, arme = false;
  function vies(n, max) { $("#vies").innerHTML = Array.from({ length: max }, (_, i) => '<i class="' + (i < n ? "on" : "") + '"></i>').join(""); $("#vies").setAttribute("aria-label", n + " vie" + (n > 1 ? "s" : "")); }
  // 12/12 : étoiles à chaque bonne syllabe ou bonne réponse, gerbe pour un mot complet, étoiles autour du score qui monte (fx.js)
  { const b0 = SON.bon, m0 = SON.mot; SON.bon = () => { b0(); if (window.FX) FX.ici(7); };
    SON.mot = () => { m0(); const d = window.FX && FX.doigt(); if (d && performance.now() - d.t < 1500) FX.feu(d.x, d.y, true); else if (window.FX) FX.ici(14); }; }
  let scoreAvant = 0;
  function score(n) { const s = $("#score"); if (window.FX && +n > scoreAvant) FX.autour(s, 4); scoreAvant = +n || 0; s.textContent = n; s.classList.remove("pop"); void s.offsetWidth; s.classList.add("pop"); }
  function ouvre(id) { $$(".voile").forEach(v => v.hidden = v.id !== id); }
  function ferme() { $$(".voile").forEach(v => v.hidden = true); }

  function init(cfg) {
    CFG = cfg;
    $("#titre").textContent = cfg.nom; document.title = cfg.nom + " — Motipop";
    $("#regles").innerHTML = cfg.regles.map(r => "<li>" + r + "</li>").join(""); $("#debutTxt").textContent = cfg.txt || "";
    $("#commentJouer").onclick = () => { const r = $("#regles"); r.hidden = !r.hidden; $("#commentJouer").textContent = r.hidden ? "Comment jouer ?" : "Masquer les règles"; };
    // 04/12 : le niveau se choisit (coché), il ne lance plus la partie ; « Jouer seul » la lance
    $("#jouerSeul").onclick = () => lance(nivChoisi());
    $("#son").onclick = () => { muet = !muet; LS.set("mp-act-muet", muet ? "1" : "0"); peintSon(); };
    peintSon();
    $("#rejouer").onclick = () => lance(NIV);
    $("#autreNiv").onclick = () => montreDebut();
    $("#debutInvite").hidden = !!ME;
    // 29/11 (Juvenal : « l'actualisation fait quitter la partie sans fenêtre de décision ») : pendant une partie, l'accueil
    // et le retour arrière ouvrent « Quitter la partie ? » (jeu en pause) ; actualiser ou fermer l'onglet affiche l'alerte
    // du navigateur ; le glisser vers le bas qui actualise la page est coupé (overscroll-behavior dans action.css)
    // fenêtre « Partie en cours » (retour du téléphone, bouton Accueil, ou retour sur la page après une actualisation) :
    // reprendre le jeu, mettre en pause (seul), annuler la partie, accueil. On quitte toujours vers l'appli SANS empiler
    // de page (location.replace) : le retour du téléphone ne ramène jamais à un ancien jeu.
    $("#quitNon").onclick = () => { if (REPRISE) { const o = REPRISE; REPRISE = null; ferme(); return o.code ? multi(o.code) : lance(o.niv); } reprendre(); };
    $("#quitPause").onclick = () => ouvre("pause");
    $("#pauseFin").onclick = reprendre;
    $("#quitAnnule").onclick = () => { const o = REPRISE; REPRISE = null; abandonne(o); fige = false; versAccueil(); };   // annuler = retour à l'accueil de l'appli, partie abandonnée
    $("#quitOui").onclick = () => { abandonne(REPRISE); REPRISE = null; versAccueil(); };
    document.querySelectorAll('a[href="/appli"]').forEach(a => a.addEventListener("click", e => { e.preventDefault(); if (enCours) demandeQuitter(); else versAccueil(); }));
    // 29/11 : jouer à plusieurs — on choisit qui défier parmi les membres connectés de son salon (l'invité reçoit le défi)
    // (même fenêtre que celle de l'appli : niveau, défier des joueurs de mon salon, partie rapide, comment jouer)
    if (CFG.multi && window.RT) { $("#defierSalon").hidden = false; $("#defierSalon").onclick = () => RT.choisir(CFG.multi, LS.get("mp-act-niv-" + cfg.cle) || "normal"); }
    if (CFG.rapide) { $("#rapide").hidden = false; $("#rapideT").textContent = "Défier un inconnu"; $("#rapide").onclick = () => CFG.rapide.fn(); }
    if (window.RT) RT.ou(cfg.cle === "vraifaux" ? "vf" : "tm");
    const mp = location.hash.match(/^#partie\/([A-Z]{6})$/);
    if (mp && CFG.joueMulti) { history.replaceState(null, "", location.pathname); return multi(mp[1]); }
    // 29/11 : le niveau (ou la partie rapide) est choisi dans la fenêtre de l'appli, sur l'accueil : la partie démarre tout de suite
    const mn = location.hash.match(/^#(niv|rapide)\/(facile|normal|difficile)$/);
    if (mn) { history.replaceState(null, "", location.pathname); LS.set("mp-act-niv-" + cfg.cle, mn[2]); if (mn[1] === "niv") return lance(mn[2]); if (CFG.rapide) { montreDebut(); return CFG.rapide.fn(); } }
    if (repriseApresActualisation()) return;
    montreDebut();
  }
  // partie à plusieurs (moteur commun) : pas de vies, une bande avec les joueurs et leurs points ; la fin est montrée par partie.js
  let MULTI = false;
  function multi(code) {
    MULTI = true; NIV = "multi"; retiens({ code }); $("#niv").textContent = "À plusieurs"; document.body.classList.add("act-multi"); ferme(); enCours = true; fige = false;
    if (!arme) { arme = true; try { history.pushState({ partie: 1 }, ""); } catch (e) {} }
    try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {}
    const bd = document.createElement("div"); bd.className = "pa-bande act-bande"; $(".act-h").after(bd);
    CFG.joueMulti(code, bd, () => { enCours = false; retiens(null); });
  }
  let REPRISE = null;
  const libelle = (el, t) => { const ic = el.querySelector("svg"); el.textContent = t; if (ic) el.prepend(ic); };   // garde l'icône
  const SS = { get: k => { try { return sessionStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { sessionStorage.setItem(k, v); } catch (e) {} } };
  const retiens = o => SS.set("mp-act-encours", o ? JSON.stringify(Object.assign({ cle: CFG.cle }, o)) : "");
  function abandonne(o) { enCours = false; if (CFG.quitte) try { CFG.quitte(); } catch (x) {} if (MULTI && window.PARTIE) PARTIE.quitte(); else if (o && o.code) api("pt", { op: "quitte", code: o.code }).catch(() => {}); retiens(null); }
  function versAccueil() { enCours = false; retiens(null); location.replace("/appli"); }
  // après une actualisation de la page pendant une partie : on propose de la reprendre
  function repriseApresActualisation() {
    let o = null; try { o = JSON.parse(SS.get("mp-act-encours") || "null"); } catch (e) {} if (!o || o.cle !== CFG.cle) return false;
    REPRISE = o; $("#quitTxt").textContent = o.code ? "Ta partie à plusieurs est encore en cours." : "Ta partie a été interrompue. Reprendre la relance au même niveau.";
    $("#quitPause").hidden = true; libelle($("#quitAnnule"), o.code ? "Abandonner la partie" : "Annuler la partie"); ouvre("quitter"); return true;
  }
  function demandeQuitter() {
    if (!enCours || fige) return; fige = !MULTI;
    $("#quitTxt").textContent = MULTI ? "La partie continue pour les autres pendant que tu choisis." : "Le jeu est en pause.";
    $("#quitPause").hidden = MULTI; libelle($("#quitAnnule"), MULTI ? "Abandonner la partie" : "Annuler la partie"); libelle($("#quitOui"), MULTI ? "Accueil (je quitte la partie)" : "Accueil");
    ouvre("quitter"); $("#quitNon").focus();
  }
  function reprendre() { fige = false; ferme(); }
  addEventListener("popstate", () => { if (enCours) { history.pushState({ partie: 1 }, ""); demandeQuitter(); } else { arme = false; versAccueil(); } });
  addEventListener("keydown", e => { if (e.key === "Escape" && enCours) { e.preventDefault(); fige ? reprendre() : demandeQuitter(); } });
  const nivChoisi = () => { const r = LS.get("mp-act-niv-" + CFG.cle); return CFG.niveaux.some(x => x[0] === r) ? r : "normal"; };
  function montreDebut() { const k = "mp-act-niv-" + CFG.cle; LS.set(k, RT.niveaux($("#niveaux"), CFG.niveaux, nivChoisi(), v => LS.set(k, v))); ouvre("debut"); }
  async function lance(niv, opts) {
    NIV = niv; $("#finT").textContent = "Partie terminée"; $("#niv").textContent = (CFG.niveaux.find(x => x[0] === niv) || [, ""])[1]; ferme(); enCours = true; fige = false; GID = null; retiens({ niv });
    if (!arme) { arme = true; try { history.pushState({ partie: 1 }, ""); } catch (e) {} }
    if (ME) api("act", { op: "start", jeu: CFG.cle, niv }).then(r => { GID = r.gid; }).catch(() => {});
    try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === "suspended") AC.resume(); } catch (e) {}
    CFG.demarre(niv, opts || {});
  }
  async function fin(sc, detail, titre) {
    if (!enCours) return; enCours = false; retiens(null); if (titre) $("#finT").textContent = titre;
    const kr = "mp-act-rec-" + CFG.cle + "-" + NIV, rec = Number(LS.get(kr)) || 0, nouveau = sc > rec; if (nouveau) LS.set(kr, String(sc));
    $("#finScore").textContent = sc; $("#finDetail").textContent = detail || ""; $("#finPts").classList.remove("gain");
    // 13/12 (maquette de ChatGPT) : le score monte comme un compteur, le record devient une pastille
    if (sc > 0 && !matchMedia("(prefers-reduced-motion: reduce)").matches) { const t0 = performance.now(), el = $("#finScore"); const pas = t => { const k = Math.max(0, Math.min(1, (t - t0 - 250) / 700)); el.textContent = Math.round(sc * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(pas); }; el.textContent = "0"; requestAnimationFrame(pas); }
    $("#finRec").classList.toggle("neuf", nouveau && sc > 0);
    $("#finRec").innerHTML = nouveau && sc > 0 ? (window.RT ? RT.icone("trophee") + " " : "") + "Nouveau record" + N + "!" : "Ton record : " + Math.max(rec, sc);
    $("#finPop").src = sc > 0 ? "/d/pop-victoire-d9b3c764d3.webp" : "/d/pop-perdu-b4dd8a59b8.webp";
    $("#finPts").textContent = ME ? "Calcul des points…" : "Crée ton pseudo dans l'appli (Profil) pour gagner des points au classement.";
    if (sc > 0 && window.FX) FX.spectacle(nouveau ? 7 : 4);
    ouvre("fin"); if (nouveau && sc > 0) SON.victoire(); else if (CFG.finBuzzer) SON.buzzer(); else SON.fin();   // 07/12 : Vrai ou faux sans record = buzzer de fin
    if (!ME) return;
    // la partie doit avoir été ouverte au serveur ; on attend un instant si la réponse de départ n'est pas encore arrivée
    for (let i = 0; i < 20 && !GID; i++) await new Promise(r => setTimeout(r, 150));
    if (!GID) { $("#finPts").textContent = "Points non comptés (pas de connexion)."; return; }
    try {
      const r = await api("act", { op: "fin", jeu: CFG.cle, gid: GID, score: sc });
      { let m = $("#finMed"); if (!m) { m = document.createElement("p"); m.id = "finMed"; m.className = "act-med"; $("#finPts").after(m); } m.innerHTML = window.RT ? RT.finMed(r) : ""; if (r.med && r.med.nouvelle) SON.victoire(); }
      $("#finPts").classList.toggle("gain", r.gain > 0);
      $("#finPts").textContent = r.gain > 0 ? "+" + (window.RT ? RT.nb(r.gain) : r.gain) + N + "pts au classement" + N + "!" + (r.plafond ? " (plafond du jour atteint)" : "") : r.plafond ? "Plafond du jour atteint pour ce jeu : reviens demain" + N + "!" : sc > 0 ? "Partie trop courte pour compter." : "Pas de points cette fois.";
    } catch (e) { $("#finPts").textContent = e.message; }
  }
  window.ACT = { multi: () => MULTI, init, fin, vies, score, SON, vibre, LS, N, api, lance, ouvre, ferme, moi: () => ME, en: () => enCours, fige: () => fige, pause: demandeQuitter, niveau: () => NIV, quitte: () => { enCours = false; } };
  addEventListener("pagehide", () => { enCours = false; });
  addEventListener("pageshow", e => { if (e.persisted) location.reload(); });   // retour par le cache du navigateur : page propre
})();
