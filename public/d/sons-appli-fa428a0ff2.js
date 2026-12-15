/* Motipop — bruitages de l'appli et des jeux d'action (29/11).
   Les vrais sons de la banque de Juvenal (Pixabay, nettoyés le 21/11 : outils/sons/), regroupés dans /d/sons-<empreinte>.js.
   BRUIT.play(nom, volume, vitesse) joue un son et répond true ; tant que la banque n'est pas chargée (ou sans son), il répond
   false et le jeu garde son petit son fabriqué. Chargés une seule fois (≈100 Ko, en cache), au premier toucher de l'écran.
   Noms : clavier (touche tapée), clavierEfface, tuile (lettre posée, deux variantes en alternance), efface, pop, ok, mot, faux, ding, victoire, perdu, tic, tac, tictac. */
(function () {
  "use strict";
  const FICHIER = "/d/sons-fe6268f0de.js";
  let AC = null, VOL = null, BUF = {}, charge = false, derTuile = 0, alt = 0;
  function ctx() {
    if (!AC) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; try { AC = window.__MP_AC || new C(); window.__MP_AC = AC; VOL = AC.createGain(); VOL.gain.value = 0.42;   /* 30/11 : tous les sons baissés de 30 % (0,6 → 0,42) */ VOL.connect(AC.destination); } catch (e) { AC = null; return null; } }
    if (AC.state === "suspended") AC.resume(); return AC;
  }
  function charger() {
    if (charge || !FICHIER || FICHIER.indexOf("{{") === 0) return; charge = true;
    const decode = () => { const D = window.__SONS || {}, a = ctx(); if (!a) return;
      Object.keys(D).forEach(k => { try { const b = atob(D[k]), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
        const r = a.decodeAudioData(u.buffer, x => { BUF[k] = x; }, () => {}); if (r && r.then) r.catch(() => {}); } catch (e) {} }); };
    if (window.__SONS) return decode();
    const s = document.createElement("script"); s.src = FICHIER; s.onload = decode; s.onerror = () => { charge = false; }; document.head.appendChild(s);
  }
  // 15/12 (Juvenal) : volumes équilibrés d'après une mesure de chaque son (100 ms les plus forts) :
  // les sons fréquents (lettre posée, bulle qui apparaît, touche) plus doux, les récompenses (mot trouvé, victoire) bien présentes
  const EQ = { tuile: 0.63, tuile2: 0.58, tuileL: 0.63, tuileJ: 0.9, tmApp: 0.56, mgApp: 0.63, spGobe: 0.84, mgPrise: 1, tmCoupe: 1, tmCoupe2: 0.9, pop: 0.9, depart: 0.82, perdu: 0.85, ok: 0.9, mot: 0.94, victoire: 1, ding: 1, clavier: 1, tic: 1, tac: 1.1, faux: 1 };
  function un(k, t, vitesse, v) {
    const b = BUF[k]; if (!b) return false; const a = ctx(); if (!a) return false;
    const go = () => { const src = a.createBufferSource(); src.buffer = b; if (vitesse) src.playbackRate.value = vitesse;
      const g = a.createGain(); g.gain.value = (v == null ? 1 : v) * (EQ[k] || 1); src.connect(g); g.connect(VOL); src.start(a.currentTime + (t || 0)); };
    if (a.state === "running") { go(); return true; }
    // 05/12 : contexte encore en veille (premier toucher sur Android) → on le réveille et on joue dès qu'il répond, au lieu de se taire
    const t0 = performance.now(); try { a.resume().then(() => { if (performance.now() - t0 < 700) go(); }).catch(() => {}); } catch (e) {} return true;
  }
  function play(k, v, vitesse) {
    if (!AC || !Object.keys(BUF).length) { ctx(); charger(); return false; }
    if (k === "tictac") return un("tic", 0, 1, v) && un("tac", 0.3, 1, v) && un("tic", 0.6, 1, v) && un("tac", 0.9, 1, v);
    if (k === "tuile") { const n = performance.now(); if (n - derTuile < 30) return true; derTuile = n; alt = 1 - alt; return un(alt ? "tuile" : "tuile2", 0, vitesse || 0.96 + Math.random() * 0.08, v == null ? 0.8 : v); }
    if (k === "efface") return un("tuile2", 0, 0.82, v == null ? 0.7 : v);
    if (k === "clavier") return un("clavier", 0, vitesse || 0.97 + Math.random() * 0.06, v);   // 12/12 (Juvenal) : touches de clavier, un petit pop doux
    if (k === "clavierEfface") return un("clavier", 0, 0.82, v);
    if (k === "buzzer") return un("faux", 0, 0.78, v == null ? 1.9 : v);   // 07/12 : fin de partie perdue = le buzzer, plus grave et plus long
    return un(k, 0, vitesse || 1, v);
  }
  // les navigateurs n'ouvrent le son qu'après un geste : on prépare tout au premier toucher
  // 05/12 : au relâché du doigt (seul geste qui débloque le son sur Android), on joue aussi un son muet d'une fraction de seconde : le contexte passe vraiment en marche
  let reveille = false;
  const debloque = () => { const a = ctx(); charger(); if (!a || reveille) return; try { const b = a.createBuffer(1, 1, 22050), s = a.createBufferSource(); s.buffer = b; s.connect(a.destination); s.start(0); if (a.state === "running") reveille = true; else a.resume().then(() => { reveille = a.state === "running"; }).catch(() => {}); } catch (e) {} };
  ["pointerdown", "touchstart"].forEach(ev => addEventListener(ev, () => { ctx(); charger(); }, { passive: true, capture: true }));
  ["pointerup", "touchend", "click", "keydown"].forEach(ev => addEventListener(ev, debloque, { passive: true, capture: true }));
  window.BRUIT = { play, pret: () => Object.keys(BUF).length > 0 };
})();
