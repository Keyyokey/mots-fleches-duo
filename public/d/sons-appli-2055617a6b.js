/* Motipop — bruitages de l'appli et des jeux d'action (29/11).
   Les vrais sons de la banque de Juvenal (Pixabay, nettoyés le 21/11 : outils/sons/), regroupés dans /d/sons-<empreinte>.js.
   BRUIT.play(nom, volume, vitesse) joue un son et répond true ; tant que la banque n'est pas chargée (ou sans son), il répond
   false et le jeu garde son petit son fabriqué. Chargés une seule fois (≈100 Ko, en cache), au premier toucher de l'écran.
   Noms : tuile (lettre posée, deux variantes en alternance), efface, pop, ok, mot, faux, ding, victoire, perdu, tic, tac, tictac. */
(function () {
  "use strict";
  const FICHIER = "/d/sons-c8aee4470f.js";
  let AC = null, VOL = null, BUF = {}, charge = false, derTuile = 0, alt = 0;
  function ctx() {
    if (!AC) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; try { AC = new C(); VOL = AC.createGain(); VOL.gain.value = 0.42;   /* 30/11 : tous les sons baissés de 30 % (0,6 → 0,42) */ VOL.connect(AC.destination); } catch (e) { AC = null; return null; } }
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
  function un(k, t, vitesse, v) {
    const b = BUF[k]; if (!b) return false; const a = ctx(); if (!a || a.state !== "running") return false;   /* 30/11 : son pas encore débloqué par le téléphone → on laisse jouer le petit son de secours plutôt que le silence */
    const src = a.createBufferSource(); src.buffer = b; if (vitesse) src.playbackRate.value = vitesse;
    const g = a.createGain(); g.gain.value = v == null ? 1 : v; src.connect(g); g.connect(VOL); src.start(a.currentTime + (t || 0)); return true;
  }
  function play(k, v, vitesse) {
    if (!AC || !Object.keys(BUF).length) { ctx(); charger(); return false; }
    if (k === "tictac") return un("tic", 0, 1, v) && un("tac", 0.3, 1, v) && un("tic", 0.6, 1, v) && un("tac", 0.9, 1, v);
    if (k === "tuile") { const n = performance.now(); if (n - derTuile < 30) return true; derTuile = n; alt = 1 - alt; return un(alt ? "tuile" : "tuile2", 0, vitesse || 0.96 + Math.random() * 0.08, v == null ? 0.8 : v); }
    if (k === "efface") return un("tuile2", 0, 0.82, v == null ? 0.7 : v);
    return un(k, 0, vitesse || 1, v);
  }
  // les navigateurs n'ouvrent le son qu'après un geste : on prépare tout au premier toucher
  ["pointerdown", "pointerup", "touchend", "click", "keydown", "touchstart"].forEach(ev => addEventListener(ev, () => { ctx(); charger(); }, { passive: true }));
  window.BRUIT = { play, pret: () => Object.keys(BUF).length > 0 };
})();
