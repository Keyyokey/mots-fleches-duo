// 29/11 : Vrai ou faux express — un mot s'affiche : bien écrit ou pas ? Réponds avant la fin de la barre.
// 3 vies ; une bonne réponse rapporte 1 point × le multiplicateur d'enchaînement (×2 après 5 bonnes réponses d'affilée, jusqu'à ×4).
// Après une erreur, la bonne orthographe s'affiche (on apprend en jouant).
(() => {
  "use strict";
  const $ = s => document.querySelector(s), A = window.ACT, L = window.VF_MOTS;
  const NIV = {
    facile: { pool: ["facile"], t0: 5.0, tmin: 2.6 },
    normal: { pool: ["facile", "normal"], t0: 3.2, tmin: 1.5 },
    difficile: { pool: ["difficile", "normal"], t0: 2.4, tmin: 1.15 },
  };
  let G = null, raf = 0;
  const melange = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  function demarre(niv) {
    const c = NIV[niv] || NIV.facile;
    G = { c, pile: [], vies: 3, score: 0, suite: 0, bons: 0, total: 0, t: c.t0, attente: false };
    A.vies(3, 3); A.score(0); peintCombo(); suivant();
  }
  function pioche() { if (!G.pile.length) G.pile = melange(G.c.pool.flatMap(k => L[k].map(x => x.slice()))); return G.pile.pop(); }
  const mult = () => Math.min(4, 1 + Math.floor(G.suite / 5));
  function peintCombo() { const m = mult(), e = $("#combo"); e.textContent = m > 1 ? "×" + m + " enchaînement" : G.suite >= 2 ? G.suite + " d'affilée" : ""; e.classList.toggle("chaud", m > 1); }
  function suivant() {
    if (!G || !A.en()) return;
    const [bon, faux] = pioche(), juste = Math.random() < 0.5;
    G.cur = { bon, faux, juste, montre: juste ? bon : faux, t0: performance.now() }; G.der = 0; G.attente = false; G.total++;
    const carte = $("#carte"); carte.className = "vf-carte entre"; $("#verdict").className = "vf-verdict"; $("#mot").textContent = G.cur.montre; $("#cor").textContent = "";
    $("#dessin").innerHTML = (window.VF_IMG || {})[bon] || "";   // dessin de l'objet (toujours celui du bon mot : il oriente sans trahir l'orthographe)
    $("#mot").style.fontSize = G.cur.montre.length > 13 ? "clamp(1.6rem, 8vw, 2.6rem)" : G.cur.montre.length > 10 ? "clamp(1.9rem, 9.6vw, 2.9rem)" : "";
    cancelAnimationFrame(raf); const tick = () => {
      if (!G || G.attente || !A.en()) return;
      const n = performance.now(); if (A.fige()) G.cur.t0 += n - (G.der || n); G.der = n;   // pause « Quitter la partie ? » : la barre s'arrête
      if (A.fige()) { raf = requestAnimationFrame(tick); return; }
      const r = 1 - (performance.now() - G.cur.t0) / (G.t * 1000), b = $("#barre");
      b.style.transform = "scaleX(" + Math.max(0, r) + ")"; b.classList.toggle("urge", r < 0.3);
      if (r <= 0) return repond(null); raf = requestAnimationFrame(tick);
    }; raf = requestAnimationFrame(tick);
  }
  // retour doux : un liseré de couleur et une pastille ✓ / ✗ qui apparaît en fondu (plus de flash plein écran)
  function verdict(bon) { const v = $("#verdict"); v.textContent = bon ? "Bravo" + A.N + "!" : "Raté"; v.className = "vf-verdict " + (bon ? "bon" : "faux"); }
  function repond(dit) {
    if (G && G.multi) return repondMulti(dit);
    if (!G || G.attente || !A.en() || A.fige()) return; G.attente = true; cancelAnimationFrame(raf);
    const ok = dit !== null && dit === G.cur.juste, carte = $("#carte");
    if (ok) {
      G.suite++; G.bons++; G.score += mult(); A.score(G.score); A.SON.bon(); G.t = Math.max(G.c.tmin, G.t * 0.97);
      carte.className = "vf-carte bien"; verdict(true); peintCombo(); if (G.suite % 5 === 0) setTimeout(A.SON.serie, 180);   // multiplicateur gagné : cloche
      // mot mal écrit bien repéré : on montre quand même la bonne orthographe, un peu plus longtemps
      if (!G.cur.juste) { $("#cor").innerHTML = "On écrit : <b>" + G.cur.bon + "</b>"; setTimeout(suivant, 1000); } else setTimeout(suivant, 450);
    } else {
      G.suite = 0; G.vies--; A.vies(G.vies, 3); A.SON.faux(); A.vibre(120); peintCombo();
      carte.className = "vf-carte rate"; verdict(false);
      $("#cor").innerHTML = dit === null ? "Trop tard" + A.N + "! " : "";
      $("#cor").innerHTML += G.cur.juste ? "Ce mot était <b>bien écrit</b>." : "On écrit : <b>" + G.cur.bon + "</b>";
      if (G.vies <= 0) { setTimeout(() => A.fin(G.score, G.bons + " bonne" + (G.bons > 1 ? "s" : "") + " réponse" + (G.bons > 1 ? "s" : "") + " sur " + G.total), 1500); return; }
      setTimeout(suivant, 1700);
    }
  }
  // ---------- 29/11 : à plusieurs — mêmes mots pour tous, le premier qui répond juste gagne le point, puis tout le monde passe au mot suivant.
  // Une mauvaise réponse bloque le joueur jusqu'au mot suivant. Si tout le monde se trompe (ou le temps passe), personne ne marque.
  function joueMulti(code, bande, fini) {
    G = { multi: true, i: -1, attente: true, score: 0 }; $("#combo").textContent = ""; $("#mot").textContent = "…"; $("#cor").textContent = "";
    PARTIE.ouvre(code, { bande, ou: "vf", buzzer: true,
      manche(item, i, v) {
        G.i = i; G.attente = false; G.rate = false; G.cur = { t0: performance.now() - (v.depuis || 0), duree: v.duree || 7000 };
        const carte = $("#carte"); carte.className = "vf-carte entre"; $("#verdict").className = "vf-verdict"; $("#mot").textContent = item.montre; $("#cor").textContent = "";
        $("#dessin").innerHTML = item.svg || ""; $("#mot").style.fontSize = item.montre.length > 13 ? "clamp(1.6rem, 8vw, 2.6rem)" : item.montre.length > 10 ? "clamp(1.9rem, 9.6vw, 2.9rem)" : "";
        $("#combo").textContent = "Mot " + (i + 1) + "/" + v.n; cancelAnimationFrame(raf);
        const tick = () => { if (!G || G.attente || G.i !== i) return; const r = 1 - (performance.now() - G.cur.t0) / G.cur.duree, b = $("#barre"); b.style.transform = "scaleX(" + Math.max(0, r) + ")"; b.classList.toggle("urge", r < 0.3); if (r > 0) raf = requestAnimationFrame(tick); };
        raf = requestAnimationFrame(tick);
      },
      revele(r) {
        G.attente = true; cancelAnimationFrame(raf); const moi = (A.moi() || {}).name, bien = r.gagnant === moi, carte = $("#carte");
        if (bien) { carte.className = "vf-carte bien"; verdict(true); A.SON.bon(); G.score++; A.score(G.score); }
        else if (!G.rate) { carte.className = "vf-carte"; if (r.gagnant) A.SON.coupe(); }
        $("#cor").innerHTML = r.rep.juste ? "Ce mot était <b>bien écrit</b>." : "On écrit : <b>" + r.rep.bon + "</b>";
      },
      fin() { cancelAnimationFrame(raf); fini(); },
    });
  }
  async function repondMulti(dit) {
    if (G.attente || G.rate || G.i < 0) return; G.attente = true;
    const r = await PARTIE.joue(G.i, dit);
    if (r.faux) { G.rate = true; G.attente = false; $("#carte").className = "vf-carte rate"; verdict(false); A.SON.faux(); A.vibre(120); $("#cor").textContent = "Raté : attends le mot suivant."; }
    else if (!r.gagne) G.attente = false;
  }
  $("#bJuste").onclick = () => repond(true); $("#bFaux").onclick = () => repond(false);
  addEventListener("keydown", e => { if (e.key === "ArrowRight" || e.key === "j" || e.key === "J") repond(true); if (e.key === "ArrowLeft" || e.key === "f" || e.key === "F") repond(false); });
  window.__vf = { etat: () => G };   // pour les tests automatiques
  A.init({
    cle: "vraifaux", txt: "Un mot s'affiche : est-il bien écrit ? Réponds avant la fin de la barre.", nom: "Vrai ou faux",
    regles: ["Un mot s'affiche : est-il <b>bien écrit</b>" + A.N + "?", "Touche <b>Juste</b> ou <b>Faux</b> avant la fin de la barre.", "3 vies. 5 bonnes réponses d'affilée : tes points comptent double, jusqu'à ×4."],
    niveaux: [["facile", "Facile"], ["normal", "Normal"], ["difficile", "Difficile"]],
    demarre, multi: "vf", joueMulti, finBuzzer: true,
  });
})();
