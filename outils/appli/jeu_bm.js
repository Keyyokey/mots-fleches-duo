/* Bombe à mots (05/12) : une bombe à mèche porte une syllabe ; tape un mot qui la contient avant l'explosion.
   Le mot doit être dans le dictionnaire (vérifié par le serveur) et pas déjà utilisé dans la partie. Bon mot : la bombe saute,
   +1 point par lettre (+3 au-delà de 7 lettres), et la suivante arrive avec une mèche un peu plus courte. Explosion : un cœur en moins
   et un exemple de mot qui marchait. 3 cœurs. La durée de la mèche est cachée et varie un peu : on ne sait jamais quand ça saute.
   Facile : syllabes de 2 lettres, mèche ~14 s ; Normal : 3 lettres, ~10 s ; Difficile : 3 lettres plus rares, ~8 s. Seul pour l'instant. */
(function () {
  "use strict";
  const J = (window.JEUX_APPLI = window.JEUX_APPLI || {});
  const LIGNES = ["AZERTYUIOP", "QSDFGHJKLM", "<WXCVBN>"], MECHE = { facile: 14, normal: 10, difficile: 8 }, VIES = 3;
  const reduit = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let C = null, P = null, raf = 0, phase = "attente", saisie = "", syl = "", t0 = 0, duree = 10, ticProchain = 0, envoi = false;
  const $ = s => C.corps.querySelector(s), $$ = s => [...C.corps.querySelectorAll(s)];
  const vibre = m => { try { if (navigator.vibrate) navigator.vibrate(m); } catch (e) {} };
  const BOMBE = '<svg class="bm-svg" viewBox="0 0 200 200" aria-hidden="true"><path class="bm-meche" d="M128 52 C140 30 160 28 172 16"/><rect x="112" y="44" width="26" height="20" rx="5" transform="rotate(35 125 54)" fill="#5b4a72"/>' +
    '<circle cx="100" cy="112" r="70" fill="#3b2a4f"/><circle cx="100" cy="112" r="70" fill="url(#bmG)"/><ellipse cx="72" cy="82" rx="18" ry="11" fill="#fff" opacity=".22" transform="rotate(-30 72 82)"/>' +
    '<defs><radialGradient id="bmG" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#6b5590"/><stop offset="1" stop-color="#1f1430"/></radialGradient></defs></svg>';

  function ecran() {
    C.corps.innerHTML = '<div class="bm-haut"><span class="bm-vies" id="bmVies"></span><span class="bm-mots" id="bmMots"></span></div>' +
      '<div class="bm-scene" id="bmScene"><div class="bm-bombe" id="bmBombe">' + BOMBE + '<b class="bm-syl" id="bmSyl">…</b><i class="bm-etin" id="bmEtin"></i></div></div>' +
      '<p class="bm-msg" id="bmMsg" aria-live="polite">Tape un mot qui contient la syllabe</p>' +
      '<div class="bm-saisie" id="bmSaisie"></div>' +
      '<div class="bm-clavier" id="bmClavier">' + LIGNES.map(li => "<div>" + [...li].map(k => k === "<" ? '<button class="k large" type="button" data-k="Backspace" aria-label="Effacer"><svg viewBox="0 0 24 24"><path d="M9 5h11v14H9l-6-7z"/><path d="m12 9 5 6m0-6-5 6"/></svg></button>' : k === ">" ? '<button class="k large ok-k" type="button" data-k="Enter">Valider</button>' : '<button class="k" type="button" data-k="' + k + '">' + k + "</button>").join("") + "</div>").join("") + "</div>";
    $$(".bm-clavier .k").forEach(b => b.addEventListener("pointerdown", e => { e.preventDefault(); touche(b.dataset.k); }));
  }
  function clavierPhysique(e) { if (!C || phase !== "jeu" || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key.length === 1 ? e.key.toUpperCase() : e.key; if (/^[A-Z]$/.test(k) || k === "Backspace" || k === "Enter") { e.preventDefault(); touche(k); } }
  function peintVies() { $("#bmVies").innerHTML = Array.from({ length: VIES }, (_, i) => '<i class="' + (i < P.vies ? "" : "perdu") + '">' + RT.icone("coeur") + "</i>").join(""); }
  function peintSaisie() {
    const s = saisie, i = syl && s.includes(syl) ? s.indexOf(syl) : -1;
    $("#bmSaisie").innerHTML = s ? [...s].map((l, k) => '<span class="' + (i >= 0 && k >= i && k < i + syl.length ? "dans" : "") + '">' + l + "</span>").join("") : '<span class="vide">…</span>';
  }
  function touche(k) {
    if (phase !== "jeu" || envoi) return;
    if (k === "Backspace") { saisie = saisie.slice(0, -1); if (C.SONS.retour) C.SONS.retour(); }
    else if (k === "Enter") return valide();
    else if (/^[A-Z]$/.test(k) && saisie.length < 20) { saisie += k; if (C.SONS.touche) C.SONS.touche(); }
    peintSaisie();
  }
  async function nouvelle() {
    phase = "attente"; saisie = ""; peintSaisie(); $("#bmMsg").textContent = "";
    let r; try { r = await C.api("bombe", { op: "syl", niv: P.niv, deja: P.syls.slice(-30) }); } catch (e) { $("#bmMsg").textContent = e.message; return; }
    if (!C) return; syl = r.syl; P.syls.push(syl); $("#bmSyl").textContent = syl;
    const b = $("#bmBombe"); b.className = "bm-bombe"; void b.offsetWidth; b.classList.add("arrive");
    const base = MECHE[P.niv] || 10; duree = Math.max(base * 0.45, base * Math.pow(0.97, P.mots)) * (0.8 + Math.random() * 0.4);   // mèche cachée, un peu plus courte à chaque mot
    t0 = performance.now(); ticProchain = 0; phase = "jeu"; $("#bmMsg").textContent = "Tape un mot qui contient « " + syl + " »";
  }
  async function valide() {
    const m = saisie; if (!m) return;
    if (m.length < 3) return refus("3 lettres au moins");
    if (!m.includes(syl)) return refus("Le mot doit contenir « " + syl + " »");
    if (P.utilises.includes(m)) return refus("Déjà utilisé dans cette partie");
    envoi = true; let r; try { r = await C.api("bombe", { op: "mot", mot: m, syl }); } catch (e) { r = { ok: false, raison: e.message }; } envoi = false;
    if (!C || phase !== "jeu") return;
    if (!r.ok) return refus(r.raison || "Pas dans le dictionnaire");
    P.utilises.push(m); P.mots++; const gain = m.length + (m.length >= 8 ? 3 : 0); P.score += gain; C.score(P.score); $("#bmMots").textContent = P.mots + " mot" + (P.mots > 1 ? "s" : "");
    phase = "saute"; C.SONS.ok(); vibre(20); flotte("+" + gain); $("#bmMsg").textContent = "Bien joué" + C.N + "!";
    const b = $("#bmBombe"); b.className = "bm-bombe envole"; setTimeout(() => C && nouvelle(), reduit ? 150 : 650);
  }
  function refus(t) { $("#bmMsg").textContent = t; const s = $("#bmSaisie"); s.classList.remove("ko"); void s.offsetWidth; s.classList.add("ko"); if (C.SONS.faux) C.SONS.faux(); vibre(40); }
  function flotte(t) { if (reduit) return; const e = document.createElement("b"); e.className = "bm-flotte"; e.textContent = t; $("#bmScene").appendChild(e); e.animate([{ transform: "translate(-50%,0) scale(.6)", opacity: 0 }, { transform: "translate(-50%,-40px) scale(1.2)", opacity: 1, offset: 0.3 }, { transform: "translate(-50%,-90px)", opacity: 0 }], { duration: 900 }).onfinish = () => e.remove(); }
  async function explose() {
    phase = "boum"; P.vies--; peintVies(); vibre([120, 50, 200]); if (C.SONS.bombe) C.SONS.bombe();
    const sc = $("#bmScene"), b = $("#bmBombe"); b.className = "bm-bombe boum"; sc.classList.remove("secoue"); void sc.offsetWidth; sc.classList.add("secoue");
    if (!reduit) { const o = document.createElement("i"); o.className = "bm-onde"; sc.appendChild(o); setTimeout(() => o.remove(), 700); }
    let ex = ""; try { ex = (await C.api("bombe", { op: "ex", syl })).ex || ""; } catch (e) {}
    if (!C) return; $("#bmMsg").innerHTML = "Boum" + C.N + "!" + (ex ? " Il y avait par exemple <b>" + C.esc(ex) + "</b>." : "");
    if (P.vies <= 0) return setTimeout(fin, 1600);
    setTimeout(() => C && nouvelle(), 1800);
  }
  async function fin() {
    phase = "fini"; P.fini = true; let txt = P.mots + " mot" + (P.mots > 1 ? "s" : "") + " avant la dernière explosion";
    try { if (P.gid) { const r = await C.api("act", { op: "fin", jeu: "bombe", gid: P.gid, score: P.score }); if (r.gain > 0) txt += "<br><b>+" + RT.nb(r.gain) + C.N + "pts</b> au classement"; else if (r.plafond) txt += "<br>Plafond du jour atteint pour ce jeu."; txt += "<br>" + RT.finMed(r); } } catch (e) {}
    const best = P.utilises.slice().sort((a, b) => b.length - a.length)[0];
    C.fin({ titre: P.mots >= 10 ? "Bravo" + C.N + "!" : "Partie terminée", score: P.score, texte: txt, bon: P.mots >= 10, niv: P.niv, detail: best ? '<div class="mg-bilan"><span class="ok">' + C.esc(best) + "</span></div>" : "" });
  }
  function boucle(now) {
    raf = requestAnimationFrame(boucle); if (!C || !$("#bmBombe")) return cancelAnimationFrame(raf);
    if (phase !== "jeu") return;
    const e = (now - t0) / 1000, k = Math.min(1, e / duree), b = $("#bmBombe");
    b.style.setProperty("--k", k.toFixed(3));   // mèche qui brûle, bombe qui rougit et tremble de plus en plus
    if (now >= ticProchain) { const pas = 900 - 700 * k; ticProchain = now + pas; if (C.SONS.tic) C.SONS.tic(k); if (k > 0.75) vibre(15); }
    if (e >= duree) explose();
  }
  J.bm = {
    ouvre(ctx, opts) {
      C = ctx; ecran(); addEventListener("keydown", clavierPhysique);
      const niv = opts.niv || "normal"; P = { niv, vies: VIES, score: 0, mots: 0, utilises: [], syls: [], gid: null };
      if (ctx.moi()) ctx.api("act", { op: "start", jeu: "bombe", niv }).then(r => { P.gid = r.gid; }).catch(() => {});
      ctx.sous({ facile: "Facile", normal: "Normal", difficile: "Difficile" }[niv] || ""); peintVies(); $("#bmMots").textContent = "0 mot"; peintSaisie();
      cancelAnimationFrame(raf); raf = requestAnimationFrame(boucle); setTimeout(() => C && nouvelle(), 400);
    },
    enCours: () => !!(P && !P.fini),
    pause(on) { if (!P) return; if (on && phase === "jeu") { P.pauseA = performance.now(); phase = "pause"; } else if (!on && phase === "pause") { t0 += performance.now() - P.pauseA; ticProchain = 0; phase = "jeu"; } },
    quitte() { cancelAnimationFrame(raf); removeEventListener("keydown", clavierPhysique); phase = "fini"; C = null; P = null; },
  };
})();
