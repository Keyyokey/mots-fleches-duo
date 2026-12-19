/* Magnético dans l'appli (29/11, recréé d'après l'écran de l'appli Reddit) : la définition s'affiche, les syllabes rebondissent,
   on les touche dans l'ordre pour remplir les cases ; la dernière case remplie valide le mot (19/12).
   Seul : 10 mots, 30 s par mot (26 en Normal, 22 en Difficile), 1 piège puis 2 (plus en Normal et Difficile). Points du mot = syllabes × 10 + secondes restantes ; une erreur coûte 5 points.
   05/12 (plus ludique) : séries ×2 / ×3 (mots enchaînés sans erreur), aimant au doigt (glisser attire les bulles), bulles spéciales
   (dorée : +15 ; glacée : temps arrêté 3 s ; les pièges clignotent puis disparaissent), bulles un peu plus rapides à chaque mot,
   notes qui montent à chaque syllabe et accord au mot trouvé. Séries, bulles spéciales et accélération : seulement en solo.
   13/12 (pistes de ChatGPT, « continue de t'améliorer sur le gameplay ») : bulles plus faciles à toucher (tolérance autour de la bulle,
   ralenties près de l'aimant), courbe de la partie (échauffement lent, montée, 10e mot « Dernier défi » au contour doré), mot parfait
   (Sans faute / Magnétique / Mot parfait, étoiles au bilan), seconde chance (une fois par partie en Facile et Normal : +5 s et bulles ralenties
   quand le temps est écoulé avec au moins une syllabe bien placée), moments forts (énergie autour du bac après 3 mots sans faute, Pop après 5),
   les tuiles se soudent quand le mot est juste.
   À plusieurs (défi) : mêmes mots pour tous ; le premier qui valide le bon mot gagne le point, puis tout le monde passe au suivant. */
(function () {
  "use strict";
  const J = (window.JEUX_APPLI = window.JEUX_APPLI || {});
  let R = 40;   // 06/12 : rayon des bulles calculé selon la taille du plateau (plus grosses sur grand écran, jamais trop petites)
  // 19/12 : prog = vitesse relative mot par mot, avec deux « respirations » (4e mot : arrivée des mots plus longs ; 7e mot : avant la finale)
  const VIT = 1;   // 13/12 (Juvenal) : retour aux valeurs de base (réglages par niveau de PHY, sans accélération globale)
  // 12/12 (Juvenal : « Normal et Difficile parfois trop faciles ») : moins de temps, plus de pièges et des bulles plus vives
  const TPS = { facile: 30, normal: 26, difficile: 22 }, VNIV = { facile: 1, normal: 1.08, difficile: 1.16 };
  let TEMPS = 30; const GRAV = 0.035, VXMAX = 1.8, PLAN = { facile: [2, 2, 2, 2, 2, 3, 3, 3, 3, 3], normal: [2, 2, 2, 3, 3, 3, 3, 4, 4, 4], difficile: [2, 3, 3, 3, 4, 4, 4, 4, 4, 4] };
  let C = null, O = null, P = null, mot = null, bulles = [], places = [], bloques = [], phase = "attente", t0 = 0, W = 0, H = 0, raf = 0, lt = 0, dernierTic = -1, gel = 0;
  const $ = s => C.corps.querySelector(s);
  const hasard = (a, b) => a + Math.random() * (b - a);
  // 05/12 : animations — la syllabe attrapée vole jusqu'à sa case (aimant), elle s'en retourne pareil ; les bulles s'écrasent
  // un peu en rebondissant et penchent selon leur élan ; bonne réponse = vague sur les cases + confettis ; mauvaise = cases rouges qui secouent.
  let reduit = matchMedia("(prefers-reduced-motion: reduce)").matches;   // 19/12 : aussi « Mouvements réduits » du Confort de jeu (relu à chaque partie)
  const calme = () => matchMedia("(prefers-reduced-motion: reduce)").matches || !!(window.MP_CF && MP_CF("calme"));
  let fauxK = [], aim = null, gele = 0, errMot = false, glace = null, accel = 0, dernierChoc = 0;
  // 05/12 : vibrations (Android) et étincelles
  const vibre = m => { try { if (navigator.vibrate && C && !C0v()) navigator.vibrate(m); } catch (e) {} };
  const C0v = () => { try { return localStorage.getItem("fl-sound") === "off"; } catch (e) { return false; } };
  function etincelles(x, y, coul, n) {
    if (reduit) return; for (let i = 0; i < (n || 10); i++) { const c = document.createElement("i"); c.className = "mg-etin"; c.style.background = coul; document.body.appendChild(c);
      const a = Math.random() * 6.283, d = 26 + Math.random() * 46;
      c.animate([{ transform: "translate(" + x + "px," + y + "px) scale(1)", opacity: 1 }, { transform: "translate(" + (x + Math.cos(a) * d) + "px," + (y + Math.sin(a) * d) + "px) scale(.2)", opacity: 0 }], { duration: 420 + Math.random() * 250, easing: "cubic-bezier(.2,.8,.4,1)" }).onfinish = () => c.remove(); }
  }
  function flotte(x, y, txt, coul) {
    if (reduit) return; const e = document.createElement("b"); e.className = "mg-flotte"; e.textContent = txt; e.style.color = coul; document.body.appendChild(e);
    e.animate([{ transform: "translate(" + x + "px," + y + "px) translate(-50%,-50%) scale(.6)", opacity: 0 }, { transform: "translate(" + x + "px," + (y - 30) + "px) translate(-50%,-50%) scale(1.15)", opacity: 1, offset: 0.3 }, { transform: "translate(" + x + "px," + (y - 70) + "px) translate(-50%,-50%) scale(1)", opacity: 0 }], { duration: 1000, easing: "ease-out" }).onfinish = () => e.remove();
  }
  const mult = () => (P && P.serie >= 5 ? 3 : P && P.serie >= 3 ? 2 : 1);
  // 13/12 (Juvenal + ChatGPT) : bulles plus petites et plus mobiles. Mouvement réglé par niveau ; la montée sur 10 mots ne joue que sur l'horizontal
  const PHY = {
    facile: { tol: 18, v0: [0.9, 1.45], cap: 2, plancher: 0.65, g: 0.03, reb: [0.28, 0.48], choc: 1.05, att: 150, prise: 1.15, frein: 0.45, vmax: 4, prog: [0.88, 0.92, 0.96, 0.93, 0.98, 1.02, 0.95, 1, 1.04, 1.08] },
    normal: { tol: 16, v0: [1.25, 1.9], cap: 2.7, plancher: 0.8, g: 0.04, reb: [0.35, 0.6], choc: 1.1, att: 135, prise: 1.05, frein: 0.3, vmax: 3.5, prog: [0.88, 0.93, 0.98, 0.95, 1.02, 1.08, 0.98, 1.06, 1.12, 1.18] },
    difficile: { tol: 13, v0: [1.6, 2.3], cap: 3.3, plancher: 1, g: 0.05, reb: [0.45, 0.68], choc: 1.15, att: 120, prise: 0.95, frein: 0.15, vmax: 3, prog: [0.92, 0.98, 1.04, 1, 1.08, 1.15, 1.04, 1.14, 1.22, 1.3] }   /* 19/12 (ChatGPT) : 4e et 7e mots plus calmes (« respiration ») avant de remonter */ };
  const ph = () => (P && !P.multi && PHY[P.niv]) || PHY.normal;
  const vitesse = () => (P && !P.multi ? ph().prog[Math.min(9, P.i || 0)] * (!P.defi && window.MP_CF && MP_CF("lent") ? 0.7 : 1) : 1);   // 19/12 : « Bulles tranquilles » (seul, hors défi du jour)
  const vx0 = () => { const v = ph().v0; return (Math.random() < 0.5 ? -1 : 1) * (v[0] + Math.random() * (v[1] - v[0])); };
  const rebond = () => { const r = ph().reb, h = Math.max(60, (H - 2 * R - 6) * (r[0] + Math.random() * (r[1] - r[0]))); return -Math.sqrt(2 * ph().g * h); };   // tolérance du toucher (px) ; freinage des bulles près de l'aimant
  let lent = 0, sauve = false;   // seconde chance : bulles ralenties jusqu'à « lent », mot sauvé (pas de bonus de temps)
  function vole(b, de, vers, fini) {
    if (reduit || !de || !vers) return fini && fini();
    const f = document.createElement("span"); f.className = b.el.className.replace(/\b(entre)\b/g, "") + " mg-vol"; f.textContent = b.t; document.body.appendChild(f);
    const x0 = de.left + de.width / 2, y0 = de.top + de.height / 2, x1 = vers.left + vers.width / 2, y1 = vers.top + vers.height / 2, mx = (x0 + x1) / 2, my = Math.min(y0, y1) - 30;
    const k1 = Math.max(0.55, Math.min(1, vers.height / 72));
    // 19/12 (pistes de ChatGPT, choisies par Juvenal) : vraie aspiration magnétique — la bulle se tasse (50 ms), puis file en accélérant
    // vers sa case (≈ 200 ms) ; la case grossit à l'arrivée (mgArrive). Avant : un vol en cloche de 420 ms, plus mou.
    f.animate([{ transform: "translate(" + (x0 - 36) + "px," + (y0 - 36) + "px) scale(1)", easing: "ease-out" }, { transform: "translate(" + (x0 - 36) + "px," + (y0 - 36) + "px) scale(.88)", offset: 0.2, easing: "cubic-bezier(.6,0,.9,.4)" },
      { transform: "translate(" + (mx - 36) + "px," + (my - 36) + "px) scale(1.04) rotate(" + (x1 > x0 ? 8 : -8) + "deg)", offset: 0.6, easing: "cubic-bezier(.5,0,1,.5)" }, { transform: "translate(" + (x1 - 36) + "px," + (y1 - 36) + "px) scale(" + k1 + ")" }],
      { duration: 260 }).onfinish = () => { f.remove(); if (fini) fini(); };
  }
  function confettis(el) {
    if (reduit || !el) return; const r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, cs = ["#ffd23f", "#2ec4b6", "#ff6b6b", "#8b5cf6", "#fff3df"];
    for (let i = 0; i < 26; i++) { const c = document.createElement("i"); c.className = "mg-conf"; c.style.background = cs[i % 5]; document.body.appendChild(c);
      const a = Math.random() * 6.283, d = 70 + Math.random() * 120;
      c.animate([{ transform: "translate(" + cx + "px," + cy + "px) rotate(0)", opacity: 1 }, { transform: "translate(" + (cx + Math.cos(a) * d) + "px," + (cy + Math.sin(a) * d * 0.7 + 60) + "px) rotate(" + (Math.random() * 720 - 360) + "deg)", opacity: 0 }],
        { duration: 800 + Math.random() * 400, easing: "cubic-bezier(.2,.8,.4,1)" }).onfinish = () => c.remove(); }
  }
  // 13/12 : défi du jour — un tirage « à graine » (la date) donne les mêmes mots, pièges et bulles spéciales à tout le monde
  let RND = Math.random;
  const graine = t => { let h = 1779033703 ^ t.length; for (let i = 0; i < t.length; i++) { h = Math.imul(h ^ t.charCodeAt(i), 3432918353); h = h << 13 | h >>> 19; }
    let a = h >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let x = Math.imul(a ^ a >>> 15, 1 | a); x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x; return ((x ^ x >>> 14) >>> 0) / 4294967296; }; };
  const melange = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(RND() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // 12/12 (Juvenal : « les mêmes définitions reviennent à chaque fois ») : on retient les mots et les définitions des
  // dernières parties (400) ; un nouveau tirage les évite, et deux mots d'une même partie n'ont jamais la même définition
  const VUS = "mp-mg-vus", nd = d => String(d || "").toLowerCase().replace(/[^a-zà-ÿ]/g, "");
  const vus = () => { try { return new Set(JSON.parse(localStorage.getItem(VUS) || "[]")); } catch (e) { return new Set(); } };
  function retiens(cles) { try { const l = JSON.parse(localStorage.getItem(VUS) || "[]").filter(k => !cles.includes(k)).concat(cles); localStorage.setItem(VUS, JSON.stringify(l.slice(-400))); } catch (e) {} }
  function tirage(niv, defi) {
    const M = window.MG_MOTS || {}, src = (M[niv] || M.normal || []).concat(niv === "difficile" ? M.normal || [] : []), toutes = new Set(), pris = new Set(), out = [], V = vus(), defs = new Set();
    const libre = x => { const p = x.split("|"), d = nd(p[1]); return (defi || (!V.has("w:" + p[0]) && !V.has("d:" + d))) && !defs.has(d); };
    for (const e of src) for (const x of e.split("|")[0].split("-")) toutes.add(x);
    const syl = [...toutes];
    (PLAN[niv] || PLAN.normal).forEach((n, k) => {
      let e = null; for (let t = 0; t < 6000 && !e; t++) { const x = src[Math.floor(RND() * src.length)], s = x.split("|")[0].split("-"); if (s.length === n && !pris.has(x) && s.every(y => y.length <= 4) && (t > 4500 || libre(x))) e = x; }
      if (!e) e = src[Math.floor(RND() * src.length)]; pris.add(e); defs.add(nd(e.split("|")[1]));
      const p = e.split("|"), s = p[0].split("-"), pieges = [];
      for (let t = 0; t < 400 && pieges.length < (niv === "difficile" ? (k < 4 ? 2 : 3) : niv === "normal" ? (k < 3 ? 1 : 2) : (k < 5 ? 1 : 2)); t++) { const base = s[Math.floor(RND() * s.length)], c = syl[Math.floor(RND() * syl.length)]; if (!c || s.includes(c) || pieges.includes(c) || Math.abs(c.length - base.length) > 1) continue; if (t < 250 && c[0] !== base[0] && c.slice(-1) !== base.slice(-1)) continue; pieges.push(c); }
      out.push({ s, def: p[1] || "", rar: Number(p[2]) || 1, bulles: melange(s.concat(pieges)) });
    });
    if (!defi) retiens(out.flatMap(m => ["w:" + m.s.join("-"), "d:" + nd(m.def)]));
    return out;
  }
  const garde = () => { if (!P || P.multi) return; try { C.LS.set("mp-mg-partie", JSON.stringify(P)); } catch (e) {} };

  function ecran() {
    C.corps.innerHTML = '<div class="mg-barre"><i id="mgBarre"></i></div>' +
      '<div class="mg-boite" id="mgBoite"><div class="mg-def" id="mgDef">…</div><div class="mg-aide"><span id="mgNum"></span><span id="mgPieges"></span><span class="mg-serie" id="mgSerie" hidden></span><span id="mgMsg" aria-live="polite"></span></div><div class="mg-cases" id="mgCases"></div></div>' +
      '<div class="mg-champ" id="mgChamp"><i class="mg-rail h" aria-hidden="true"></i><i class="mg-rail b" aria-hidden="true"></i><i class="mg-rail g" aria-hidden="true"></i><i class="mg-rail d" aria-hidden="true"></i><i class="mg-aim" id="mgAim" hidden></i><div class="mg-res" id="mgRes" hidden></div></div>' +
      '<div class="mg-boutons" id="mgBoutons"><button class="btn" id="mgPasse" type="button">Passer</button><button class="btn" id="mgEff" type="button" aria-label="Effacer la dernière syllabe"><svg class="mg-eff-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5h11v14H9l-6-7z"/><path d="m12 9 5 6m0-6-5 6"/></svg>Effacer</button></div>';
    $("#mgEff").onclick = efface; $("#mgPasse").onclick = () => passe(); /* 19/12 : plus de bouton Valider, le mot se valide tout seul */
    // aimant au doigt : poser et glisser le doigt sur le plateau attire les bulles proches ; elles se collent quand elles touchent le doigt
    const ch = $("#mgChamp"), pos = e => { const r = ch.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    ch.addEventListener("pointerdown", e => { if (e.target.closest(".mg-b, .mg-res")) return;
      if (phase === "jeu" && P && !P.multi) { const q = pos(e), tol = R + ph().tol; let best = null, bd = 1e9;
        for (const b of bulles) if (b.on) { const d = Math.hypot(b.x - q.x, b.y - q.y); if (d < tol && d < bd) { bd = d; best = b; } }
        if (best) { e.preventDefault(); prend(best); return; } }
      aim = pos(e); try { ch.setPointerCapture(e.pointerId); } catch (x) {} });
    ch.addEventListener("pointermove", e => { if (aim) aim = pos(e); });
    const lache = () => { aim = null; const a = $("#mgAim"); if (a) a.hidden = true; }; ch.addEventListener("pointerup", lache); ch.addEventListener("pointercancel", lache);
    taille(); lt = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(boucle);
    // 06/12 : le plateau peut changer de taille après le début (boutons, clavier, rotation) : rebonds et bords suivent sa taille réelle
    try { if (window.ResizeObserver) { if (C.ro) C.ro.disconnect(); C.ro = new ResizeObserver(() => taille()); C.ro.observe($("#mgChamp")); } } catch (e) {}
  }
  // 06/12 : effets de choc — une onde au point d'impact ; contre une barrière, la barrière s'allume ; entre deux bulles, des étincelles
  let dernierFx = 0;
  function choc(x, y, f, cote) {
    if (reduit || !C) return; const t = performance.now(); if (t - dernierFx < 45) return; dernierFx = t;
    const ch = $("#mgChamp"); if (!ch) return; const k = Math.min(1, f / 4), o = document.createElement("i");
    o.className = "mg-onde" + (cote === "c" ? " c" : ""); o.style.left = x + "px"; o.style.top = y + "px"; o.style.setProperty("--s", (0.6 + k * 1.1).toFixed(2)); ch.appendChild(o);
    o.animate([{ transform: "translate(-50%,-50%) scale(.2)", opacity: 0.9 }, { transform: "translate(-50%,-50%) scale(var(--s))", opacity: 0 }], { duration: 420, easing: "ease-out" }).onfinish = () => o.remove();
    if (cote !== "c") { const bar = ch.querySelector(".mg-rail." + cote); if (bar) { bar.classList.remove("flash"); void bar.offsetWidth; bar.classList.add("flash"); bar.style.setProperty("--p", (cote === "g" || cote === "d" ? y / H : x / W) * 100 + "%"); } return; }
    for (let i = 0; i < 9; i++) { const e = document.createElement("i"), a = Math.random() * Math.PI * 2, v = 24 + Math.random() * 34 * (0.5 + k); e.className = "mg-etin"; e.style.left = x + "px"; e.style.top = y + "px"; ch.appendChild(e);
      e.animate([{ transform: "translate(-50%,-50%) scale(1)", opacity: 1 }, { transform: "translate(calc(-50% + " + (Math.cos(a) * v).toFixed(1) + "px), calc(-50% + " + (Math.sin(a) * v).toFixed(1) + "px)) scale(.3)", opacity: 0 }], { duration: 380 + Math.random() * 160, easing: "ease-out" }).onfinish = () => e.remove(); }
  }
  function taille() { const c = $("#mgChamp"); if (!c) return; W = c.clientWidth; H = c.clientHeight; R = Math.round(Math.max(32, Math.min(44, Math.min(W, H) * 0.105))); c.style.setProperty("--mgR", R + "px"); }
  function majHaut() {
    if (P.multi) { $("#mgNum").textContent = "Mot " + (P.i + 1) + "/" + P.n; $("#mgPieges").textContent = ""; return; }
    C.score(P.score); $("#mgNum").textContent = "Mot " + Math.min(P.i + 1, P.mots.length) + "/" + P.mots.length; const mc = P.mots[Math.min(P.i, P.mots.length - 1)], n = mc ? mc.bulles.length - mc.s.length : 1; $("#mgPieges").textContent = n + " piège" + (n > 1 ? "s" : "");
    const sr = $("#mgSerie"), m = mult(); sr.hidden = m < 2; if (m >= 2 && sr.dataset.m !== String(m)) { sr.dataset.m = m; sr.innerHTML = RT.icone("flamme") + "×" + m; sr.classList.remove("monte"); void sr.offsetWidth; sr.classList.add("monte"); }
  }
  function cases() {
    const box = $("#mgCases"); box.innerHTML = "";
    places.forEach((p, k) => { const el = document.createElement("button"); el.type = "button";
      if (!p) { el.className = "mg-case"; el.setAttribute("aria-label", "Case " + (k + 1) + " vide"); el.tabIndex = -1; }
      else { el.className = "mg-case pleine" + (bloques[k] ? " bloque" : "") + (fauxK.includes(k) ? " faux" : ""); el.textContent = p.t; el.style.setProperty("--i", k); el.onclick = () => retire(k); }
      box.appendChild(el); });
  }
  function lance(b, haut, depuis) {
    b.x = R + Math.random() * Math.max(1, W - 2 * R); b.y = haut ? R : R + Math.random() * Math.max(1, (H - 2 * R) * 0.6);
    b.vx = vx0(); b.vy = -Math.random() * Math.sqrt(2 * ph().g * Math.max(60, H * 0.4)); b.sq = 0;
    const montre = () => { if (phase !== "jeu" && phase !== "envoi") return; b.on = true; b.el.hidden = false; b.el.classList.remove("entre"); void b.el.offsetWidth; b.el.classList.add("entre"); };
    if (depuis) { const ch = $("#mgChamp").getBoundingClientRect(); b.on = false; vole(b, depuis, { left: ch.left + b.x - R, top: ch.top + b.y - R, width: 2 * R, height: 2 * R }, montre); } else montre();
  }
  function prepare(m, depuis) { fauxK = []; accel = 0; dernierChoc = 0;
    taille(); mot = m; bulles.forEach(b => b.el.remove()); $("#mgRes").hidden = true; $("#mgBoite").className = "mg-boite"; $("#mgMsg").textContent = ""; $("#mgDef").textContent = m.def;
    places = Array(m.n || m.s.length).fill(null); bloques = places.map(() => false);
    bulles = m.bulles.map((t, j) => { const el = document.createElement("button"); el.type = "button"; el.className = "mg-b c" + ((j + (P.i || 0)) % 4) + " l" + Math.min(5, t.length); el.textContent = t; el.setAttribute("aria-label", "Syllabe " + t); el.hidden = true;
      const b = { t, el, x: -200, y: -200, vx: 0, vy: 0, on: false }; el.addEventListener("pointerdown", ev => { ev.preventDefault(); prend(b); }); $("#mgChamp").insertBefore(el, $("#mgRes")); return b; });
    errMot = false; glace = null; gele = 0;
    if (P.defi) RND = graine("mgdj:" + P.defi + ":" + P.i);
    if (!P.multi && m.s) {
      const reste = m.s.slice(); bulles.forEach(b => { const j = reste.indexOf(b.t); if (j >= 0) reste.splice(j, 1); else b.piege = true; });   // pièges : syllabes qui ne sont pas dans le mot
      if (RND() < 0.35) { const bonnes = bulles.filter(b => !b.piege), o = bonnes[Math.floor(RND() * bonnes.length)]; o.or = true; o.el.classList.add("or"); o.el.setAttribute("aria-label", "Syllabe dorée " + o.t); }
      if (P.i >= 2 && RND() < 0.3) { const el = document.createElement("button"); el.type = "button"; el.className = "mg-b glace"; el.innerHTML = RT.icone("flocon"); el.setAttribute("aria-label", "Bulle glacée : arrête le temps 3 secondes"); el.hidden = true;
        const g = { t: "glace", el, x: -200, y: -200, vx: 0, vy: 0, on: false, glace: true }; el.addEventListener("pointerdown", ev => { ev.preventDefault(); prend(g); }); $("#mgChamp").insertBefore(el, $("#mgRes")); bulles.push(g); glace = g; }
      // 05/12 : de temps en temps une petite bulle bombe : la toucher la fait exploser et affole les bulles pendant 10 % du temps restant
      if (P.i >= 1 && RND() < 0.3) { const el = document.createElement("button"); el.type = "button"; el.className = "mg-b bombe"; el.innerHTML = RT.icone("bombe"); el.setAttribute("aria-label", "Bulle bombe : elle affole les bulles"); el.hidden = true;
        const g = { t: "bombe", el, x: -200, y: -200, vx: 0, vy: 0, on: false, bombe: true }; el.addEventListener("pointerdown", ev => { ev.preventDefault(); prend(g); }); $("#mgChamp").insertBefore(el, $("#mgRes")); bulles.push(g); }
      // 12/12 (Juvenal) : bulle clone — 10 % des mots en Facile, 15 % en Normal, 20 % en Difficile. Quand elle touche un bord
      // (côtés ou plafond), elle se divise en 2, puis chacune en 2 encore (4 en tout) et s'arrête là ; chaque division l'accélère
      if (RND() < ({ facile: 0.1, normal: 0.15, difficile: 0.2 }[P.niv] || 0.15)) { const l = bulles.filter(b => !b.or && !b.glace && !b.bombe); if (l.length) { const o = l[Math.floor(RND() * l.length)]; o.clone = 0; o.fam = 1; famDiv = 0; o.el.classList.add("clone", "orig"); o.el.setAttribute("aria-label", "Syllabe " + o.t + " qui se divise"); } }
      bulles.forEach(b => { if (b.piege) { RND(); b.fond = Math.max(3, TEMPS - 7.6); } });   // 13/12 (Juvenal) : le piège reste le plus longtemps possible, clignote puis disparaît 6 s avant la fin ; place alors à la tension (le tirage reste le même pour le défi du jour)
    }
    RND = Math.random;
    bulles.forEach((b, j) => setTimeout(() => { lance(b); if (phase === "jeu" && C && C.SONS.bulle) C.SONS.bulle(j); }, 120 + j * 260));   // 05/12 : un « plop » par bulle qui sort, de plus en plus aigu
    t0 = performance.now() - (depuis || 0); phase = "jeu"; gel = 0; lent = 0; sauve = false; $("#mgBoutons").classList.remove("off"); majHaut(); cases(); $("#mgCases").classList.remove("soude");
    if (!P.multi && P.i === P.mots.length - 1) { $("#mgBoite").classList.add("dernier"); $("#mgMsg").textContent = "Dernier défi" + C.N + "!"; }
  }
  // 13/12 (Juvenal + ChatGPT) : division en 3 temps (annonce, séparation, stabilisation), limitée par niveau ;
  // attraper une copie fait imploser toute la famille (réaction en chaîne : Duo, Super combo, MÉGA COMBO)
  const CLO = { facile: { max: 2, gen: 1, d0: 2.5, dd: 3000, k: 1, cap: 6, an: 350 }, normal: { max: 3, gen: 2, d0: 2, dd: 2200, k: 1.08, cap: 7, an: 280 }, difficile: { max: 4, gen: 2, d0: 1.5, dd: 1700, k: 1.12, cap: 8, an: 220 } };
  let famDiv = 0;
  const clo = () => CLO[P && P.niv] || CLO.normal;
  function divise(b, now) {
    const c = clo(); if (b.clone === undefined || !b.fam || b.prep || b.clone >= c.gen) return;
    const fam = bulles.filter(o => o.on && o.fam === b.fam), tous = bulles.filter(o => o.on).length;
    if (fam.length >= c.max || tous >= c.cap || fam.some(o => o.prep) || (now - t0) / 1000 < c.d0 || now - famDiv < c.dd) return;
    b.prep = now + (reduit ? 0 : c.an); b.el.classList.add("prep"); if (C.SONS.bulle) C.SONS.bulle(1);
  }
  function scinde(b, now) {
    const c = clo(); b.prep = 0; b.el.classList.remove("prep"); if (!b.on || !b.fam || phase !== "jeu") return;
    const fam = bulles.filter(o => o.on && o.fam === b.fam).length, tous = bulles.filter(o => o.on).length; if (fam >= c.max || tous >= c.cap) return;
    b.clone++; famDiv = now;
    const el = b.el.cloneNode(true); el.classList.remove("entre", "clign", "orig", "prep", "divise"); el.style.transform = b.el.style.transform; $("#mgChamp").insertBefore(el, $("#mgRes"));
    const n = { t: b.t, el, x: b.x, y: b.y, on: true, piege: b.piege, fond: b.fond, clone: b.clone, fam: b.fam, sq: 0 };
    el.addEventListener("pointerdown", ev => { ev.preventDefault(); prend(n); }); bulles.push(n);
    const sp = Math.max(1.2, Math.hypot(b.vx, b.vy)) * c.k, a = Math.atan2(b.vy, b.vx), da = Math.PI / 6, px = -Math.sin(a), py = Math.cos(a), off = R + 3;
    b.x -= px * off; b.y -= py * off; n.x += px * off; n.y += py * off;   // les deux moitiés côte à côte, sans se chevaucher
    [[b, -da], [n, da]].forEach(([o, d]) => { o.x = Math.max(R, Math.min(W - R, o.x)); o.y = Math.max(R, Math.min(H - R, o.y));
      o.vx = Math.cos(a + d) * sp; o.vy = Math.min(Math.sin(a + d) * sp, -1.2); o.vk = 1; const fin = o.clone >= c.gen;
      o.el.classList.toggle("fin", fin); o.el.classList.toggle("div", !fin); o.el.classList.remove("orig", "divise"); void o.el.offsetWidth; o.el.classList.add("divise"); });
    const ch = $("#mgChamp").getBoundingClientRect(); etincelles(ch.left + (b.x + n.x) / 2, ch.top + (b.y + n.y) / 2, "#72f5c4", 8);
    if (C.SONS.bulle) { C.SONS.bulle(3); setTimeout(() => { if (C && C.SONS.bulle) C.SONS.bulle(5); }, 60); } vibre(12);
  }
  function famille(b) {
    const autres = bulles.filter(o => o !== b && o.fam && o.fam === b.fam && o.on), n = autres.length + 1;
    b.clone = 9; b.prep = 0; b.fam = 0; b.el.classList.remove("clone", "orig", "div", "fin", "prep");   // revenue sur le plateau, elle ne se divise plus
    if (!autres.length) return; const ch = $("#mgChamp").getBoundingClientRect(), d = 80 + autres.length * 70;
    autres.forEach((o, i) => { o.on = false; o.prep = 0; o.fam = 0; o.el.classList.remove("prep", "divise"); o.el.classList.add("lie");
      setTimeout(() => { if (!C) return; o.el.classList.add("implose"); etincelles(ch.left + o.x, ch.top + o.y, "#72f5c4", 8); if (C.SONS.bonne) C.SONS.bonne(i + 1); }, 80 + i * 70);
      setTimeout(() => { o.el.hidden = true; o.el.classList.remove("lie", "implose"); }, 80 + i * 70 + 200); });
    setTimeout(() => { if (!C) return; const m = ["", "", "Duo magnétique !", "Super combo !", "MÉGA COMBO !"][Math.min(4, n)];
      flotte(ch.left + b.x, ch.top + b.y - 10, m, n >= 4 ? "#ffd23f" : "#72f5c4"); vibre(n >= 4 ? [20, 40, 20] : n === 3 ? 20 : 15);
      if (n >= 3 && !reduit) { const w = document.createElement("i"); w.className = "mg-onde fam" + (n >= 4 ? " or" : ""); document.body.appendChild(w); const cx = ch.left + b.x, cy = ch.top + b.y;
        w.animate([{ transform: "translate(" + cx + "px," + cy + "px) translate(-50%,-50%) scale(.2)", opacity: 1 }, { transform: "translate(" + cx + "px," + cy + "px) translate(-50%,-50%) scale(4)", opacity: 0 }], { duration: 350, easing: "ease-out" }).onfinish = () => w.remove(); }
      if (n >= 4 && C.SONS.ok) C.SONS.ok(); }, d);
  }
  function prend(b) {
    if (phase !== "jeu" || !b.on || performance.now() < gel) return;
    if (b.bombe) {
      const r = b.el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; b.on = false; b.el.hidden = true;
      const reste = Math.max(0, TEMPS - (performance.now() - t0) / 1000); accel = performance.now() + Math.max(1500, reste * 100);   // 10 % du temps restant (1,5 s au moins)
      bulles.forEach(o => { if (!o.on) return; const dx = o.x - b.x, dy = o.y - b.y, d = Math.hypot(dx, dy) || 1; o.vx += dx / d * 3.2; o.vy += dy / d * 3.2 - 1.5; });
      etincelles(cx, cy, "#ff8a3d", 22); etincelles(cx, cy, "#ffd23f", 14);
      if (!reduit) { const o = document.createElement("i"); o.className = "mg-onde"; document.body.appendChild(o); o.animate([{ transform: "translate(" + cx + "px," + cy + "px) translate(-50%,-50%) scale(.2)", opacity: 1 }, { transform: "translate(" + cx + "px," + cy + "px) translate(-50%,-50%) scale(3)", opacity: 0 }], { duration: 550, easing: "ease-out" }).onfinish = () => o.remove();
        const ch = $("#mgChamp"); ch.classList.remove("secousse"); void ch.offsetWidth; ch.classList.add("secousse"); ch.classList.add("affole"); setTimeout(() => { const c = $("#mgChamp"); if (c) c.classList.remove("affole"); }, accel - performance.now()); }
      if (C.SONS.bombe) C.SONS.bombe(); vibre([90, 40, 140]); C.bulle("Les bulles s'affolent" + C.N + "!", 1500); return;
    }
    if (b.glace) { const gr = b.el.getBoundingClientRect(); etincelles(gr.left + 36, gr.top + 36, "#bfeaff", 18); vibre([30, 50, 30]); b.on = false; b.el.hidden = true; gele = performance.now() + 3000; t0 += 3000; $("#mgChamp").classList.add("gel"); setTimeout(() => { const c = $("#mgChamp"); if (c) c.classList.remove("gel"); }, 3000); if (C.SONS.ok) C.SONS.ok(); C.bulle("Temps arrêté 3 s", 1500); return; }
    const k = places.indexOf(null);
    if (k < 0) return;
    places[k] = b; b.on = false; const de = b.el.getBoundingClientRect(); b.el.hidden = true; if (b.fam) famille(b);
    vibre(b.or ? [18, 40, 18] : 14); etincelles(de.left + de.width / 2, de.top + de.height / 2, getComputedStyle(b.el).getPropertyValue("--g") || "#ffd23f", b.or ? 16 : 9);
    const a = document.createElement("span"); a.className = "mg-anneau"; $("#mgChamp").appendChild(a);
    a.animate([{ transform: "translate(" + (b.x - R) + "px," + (b.y - R) + "px) scale(.8)", opacity: 1 }, { transform: "translate(" + (b.x - R) + "px," + (b.y - R) + "px) scale(1.9)", opacity: 0 }], { duration: 380, easing: "ease-out" }).onfinish = () => a.remove();
    (C.SONS.aimant || C.SONS.pop)(k); $("#mgMsg").textContent = ""; cases();
    const c = $("#mgCases").children[k]; if (c && !reduit) { c.classList.add("attend"); vole(b, de, c.getBoundingClientRect(), () => { c.classList.remove("attend"); c.classList.add("arrive"); }); }
    // 19/12 (Juvenal : « ergonomie et gaming ») : la dernière case remplie valide le mot toute seule, juste après l'arrivée de la syllabe
    if (places.every(Boolean)) { const m = mot; setTimeout(() => { if (phase === "jeu" && mot === m && places.every(Boolean)) valide(); }, reduit ? 0 : 340); }
  }
  function retire(k) { if (phase !== "jeu" || bloques[k]) return; const p = places[k]; if (!p || !p.el) return; const c = $("#mgCases").children[k], de = c && c.getBoundingClientRect(); places[k] = null; cases(); lance(p, true, de); C.SONS.retour(); }
  // 19/12 (pistes de ChatGPT) : Effacer retire la dernière syllabe posée (celles bloquées après une erreur restent), comme un retour arrière
  function efface() { for (let k = places.length - 1; k >= 0; k--) if (places[k] && !bloques[k]) return retire(k); }
  function secoue(txt) { const bo = $("#mgBoite"); bo.className = "mg-boite"; void bo.offsetWidth; bo.className = "mg-boite ko"; $("#mgMsg").textContent = txt; C.SONS.faux(); }

  async function valide() {
    if (phase !== "jeu" || !mot || fauxK.length) return; const n = places.filter(p => !p).length;
    if (n) { C.bulle("Il manque " + n + " syllabe" + (n > 1 ? "s" : "") + "."); return; }
    const rep = places.map(p => p.t);
    if (P.multi) {
      phase = "envoi"; const r = await PARTIE.joue(P.i, rep.join(""));
      if (r.faux) { phase = "jeu"; places.forEach((p, k) => { if (p && p.el) { places[k] = null; lance(p, true); } }); cases(); gel = performance.now() + 1500; secoue("Raté : 1,5 s de pause"); }
      else if (!r.gagne && phase === "envoi") phase = "jeu";
      return;
    }
    const bien = rep.map((t, k) => t === mot.s[k]);
    if (bien.every(Boolean)) {
      const reste0 = Math.max(0, TEMPS - (performance.now() - t0) / 1000), reste = sauve ? 0 : Math.ceil(Math.min(reste0, P.tBase || TEMPS)),   /* 19/12 : avec « Plus de temps », le bonus de vitesse reste compté sur le temps normal */ base = Math.round(mot.s.length * 10 * mot.rar);
      if (sauve) P.serie = 0; else if (!errMot) P.serie = (P.serie || 0) + 1; const mu = mult(), or = places.some(p => p.or) ? 15 : 0, gain = (base + reste) * mu + or;
      // mot parfait (sans faute ; et assez de temps restant) : distinction visuelle seulement, sans points en plus
      const part = sauve || errMot ? 0 : reste0 >= TEMPS * 0.7 ? 3 : reste0 >= TEMPS * 0.5 ? 2 : 1;
      P.etoiles = (P.etoiles || 0) + (part === 3 ? 1 : 0); P.sansFaute = (P.sansFaute || 0) + (part ? 1 : 0);
      P.score += gain; P.trouves++; const r = resultat(true, gain, { base, bonus: reste, mu, or, part, sauve });
      const ch = $("#mgChamp"); if (ch && !reduit && P.serie === 3) { ch.classList.add("energie"); setTimeout(() => ch.classList.remove("energie"), 700); }
      if (P.serie === 5) pop("pop-victoire-d9b3c764d3", 1100);
      return r;
    }
    P.score = Math.max(0, P.score - 5); errMot = true; P.serie = 0; bien.forEach((ok, k) => { if (ok) bloques[k] = true; });
    vibre([60, 70, 60]); fauxK = bien.map((ok, k) => ok ? -1 : k).filter(k => k >= 0); const bons = bien.filter(Boolean).length; secoue((bons ? bons + " bien placée" + (bons > 1 ? "s" : "") + " · " : "") + "−5"); majHaut(); cases(); garde();
    const fk = fauxK; gel = performance.now() + 450;
    setTimeout(() => { if (phase !== "jeu") return; const rs = fk.map(k => { const c = $("#mgCases").children[k]; return c && c.getBoundingClientRect(); });
      fk.forEach((k, i) => { const p = places[k]; if (p && p.el) { places[k] = null; lance(p, true, rs[i]); } }); fauxK = []; cases(); }, reduit ? 0 : 450);
  }
  // 13/12 : seconde chance — une fois par partie (Facile, Normal) : Pop ralentit les bulles, +5 s, pas de bonus de temps, la série repart de zéro
  function seconde() {
    P.chance = true; sauve = true; t0 = performance.now() - (TEMPS - 5) * 1000; lent = performance.now() + 5000; dernierTic = -1; garde();
    const ch = $("#mgChamp"); ch.classList.add("chance"); setTimeout(() => { const c = $("#mgChamp"); if (c) c.classList.remove("chance"); }, 5000);
    pop("pop-explique-171569b04b", 1600); C.bulle("Seconde chance" + C.N + ": +5 s" + C.N + "!", 1800); if (C.SONS.ok) C.SONS.ok(); vibre([30, 60, 30]);
  }
  // Pop apparaît un instant dans le coin du bac (seconde chance, 5 mots sans faute)
  function pop(img, ms) { if (reduit) return; const ch = $("#mgChamp"); if (!ch) return; const i = document.createElement("img"); i.className = "mg-pop"; i.src = "/d/" + img + ".webp"; i.alt = ""; ch.appendChild(i); setTimeout(() => i.remove(), ms || 900); }
  function passe(pourquoi) {
    if (phase !== "jeu" || !mot) return; if (P && !P.multi) P.serie = 0;
    if (P.multi) return;   // à plusieurs, le temps est commun : on attend la fin de la manche
    resultat(false, 0, { pourquoi: pourquoi || "Passé" });
  }
  function resultat(ok, gain, info) {
    phase = "res"; P.bilan.push({ mot: mot.s.join(""), ok, pts: gain, part: ok ? info.part || 0 : 0 }); P.i++; garde();
    bulles.forEach(b => { b.on = false; b.el.hidden = true; }); $("#mgBoutons").classList.add("off");
    if (ok) { $("#mgBoite").className = "mg-boite ok" + (P.i === P.mots.length && !P.multi ? " dernier" : ""); places = mot.s.map(t => ({ t })); cases(); if (!reduit) $("#mgCases").classList.add("soude"); C.SONS.ok(); if (C.SONS.accord) C.SONS.accord(); confettis($("#mgCases")); vibre([25, 40, 25, 40, 90]);
      { const r = $("#mgCases").getBoundingClientRect(); if (info.or) flotte(r.left + r.width / 2, r.top, "+" + info.or, "#ffd23f"); if (info.mu > 1) setTimeout(() => flotte(r.left + r.width / 2, r.top + 20, "Série ×" + info.mu, "#ff8a3d"), 250); if (info.mu >= 3) { const bo = $("#mgBoite"); bo.classList.add("flash"); setTimeout(() => bo.classList.remove("flash"), 600); } } } else C.SONS.perdu();
    const m = mot.s.join(""), r = $("#mgRes"); r.className = "mg-res" + (ok ? " ok" : "");
    r.innerHTML = '<div class="ttl" style="color:' + (ok ? "var(--ok)" : "var(--act)") + '">' + (ok ? (info.part === 3 ? "Mot parfait" + C.N + "!" : info.part === 2 ? "Magnétique" + C.N + "!" : info.part === 1 ? "Sans faute" + C.N + "!" : "Bien joué" + C.N + "!") : C.esc(info.pourquoi || "Raté")) + '</div>' + (ok && info.part ? '<div class="mg-part p' + info.part + '">' + "★".repeat(info.part) + "</div>" : "") + (ok && info.sauve ? '<div class="dfn">Sauvé par la seconde chance</div>' : "") + '<div class="mot" style="--n:' + m.length + '">' + [...m].map((l, i) => '<span style="animation-delay:' + i * 0.05 + 's">' + C.esc(l) + "</span>").join("") + '</div><div class="dfn">' + C.esc(mot.def) + "</div>" +
      (ok ? '<div class="lignes"><div><span>Syllabes × 10' + (mot.rar !== 1 ? " × rareté" : "") + "</span><b>" + info.base + '</b></div><div><span>Bonus vitesse</span><b>+' + info.bonus + '</b></div>' + (info.mu > 1 ? '<div class="serie"><span>Série</span><b>×' + info.mu + '</b></div>' : "") + (info.or ? '<div class="or"><span>Bulle dorée</span><b>+' + info.or + "</b></div>" : "") + '<div class="tot"><span>Ce mot</span><b>+' + gain + "</b></div></div>" : "") +
      '<button class="btn jaune" id="mgSuite" type="button">' + (P.i >= P.mots.length ? "Voir mon résultat" : "Mot suivant") + "</button>";
    r.hidden = false; majHaut(); $("#mgSuite").onclick = () => P.i >= P.mots.length ? fin() : prepare(P.mots[P.i]); $("#mgSuite").focus();
  }
  async function fin() {
    phase = "fini"; P.fini = true; garde(); C.LS.set("mp-mg-partie", "");
    let txt = P.trouves + " mot" + (P.trouves > 1 ? "s" : "") + " trouvé" + (P.trouves > 1 ? "s" : "") + " sur " + P.mots.length;
    if (P.etoiles) txt += "<br>" + "★".repeat(Math.min(10, P.etoiles)) + " " + P.etoiles + " mot" + (P.etoiles > 1 ? "s" : "") + " parfait" + (P.etoiles > 1 ? "s" : "");
    const parfaite = P.trouves === P.mots.length && P.sansFaute === P.mots.length;
    try { if (P.gid) { const r = await C.api("act", { op: "fin", jeu: "magnetico", gid: P.gid, score: P.trouves * 3 }); if (r.gain > 0) txt += "<br><b>+" + RT.nb(r.gain) + C.N + "pts</b> au classement"; else if (r.plafond) txt += "<br>Plafond du jour atteint pour ce jeu."; txt += "<br>" + RT.finMed(r); } } catch (e) {}
    let det = '<div class="mg-bilan">' + P.bilan.map(b => '<span class="' + (b.ok ? "ok" : "") + '">' + C.esc(b.mot) + "</span>").join("") + "</div>";
    if (P.defi) {
      const grille = P.bilan.map(b => b.ok ? (b.part === 3 ? "p" : "v") : "o").join("");
      let r = null; try { if (P.dgid) r = await C.api("mgdj", { op: "fin", dgid: P.dgid, score: P.score, mots: P.trouves, grille }); else r = await C.api("mgdj", { op: "etat" }); } catch (e) {}
      const em = g => [...(g || "")].map(c => c === "p" ? "⭐" : c === "v" ? "🟩" : "🟥").join("");
      const jj = (P.defi || "").split("-").reverse().slice(0, 2).join("/");
      DEFI_TXT = "🧲 Magnético du jour " + jj + "\n" + em(grille) + "\n" + P.trouves + "/10 mots · " + P.score + " points" + (r && r.moi ? " · " + r.moi.rang + (r.moi.rang === 1 ? "er" : "e") + " sur " + r.nb : "") + "\nÀ toi de faire mieux sur motipop.fr" + C.N + "!";
      det = '<div class="mgdj"><div class="mgdj-g">' + em(grille) + "</div>" + (r && r.moi ? '<p class="mgdj-r">Tu es <b>' + r.moi.rang + (r.moi.rang === 1 ? "er" : "e") + "</b> sur " + r.nb + " aujourd'hui</p>" : P.dgid ? "" : '<p class="mgdj-r">Partie d\'entraînement : le défi du jour ne compte qu\'une fois.</p>') +
        (r && r.top && r.top.length ? '<ol class="mgdj-top">' + r.top.slice(0, 5).map((x, k) => '<li class="' + (C.moi() && x.name === C.moi().name ? "moi" : "") + '"><b>' + (k + 1) + "</b><span>" + C.esc(x.name) + "</span><em>" + x.s + " pts</em></li>").join("") + "</ol>" : "") +
        '<button class="btn mgdj-part" id="mgdjPart" type="button">Partager mon résultat</button></div>' + det;
      setTimeout(() => { const b = document.getElementById("mgdjPart"); if (b) b.onclick = partageDefi; }, 50);
    }
    C.fin({ titre: parfaite ? "Partie parfaite" + C.N + "!" : P.trouves >= 5 ? "Bravo" + C.N + "!" : "Partie terminée", score: P.score, texte: txt, bon: P.trouves >= 5, niv: P.niv, sansRecord: !!P.defi,
      detail: det });
  }

  let DEFI_TXT = "";
  async function partageDefi() { const url = location.origin + "/appli#jeu/mg";
    try { if (navigator.share) await navigator.share({ title: "Magnético du jour", text: DEFI_TXT, url }); else { await navigator.clipboard.writeText(DEFI_TXT + "\n" + url); C.bulle("Résultat copié : colle-le dans un message" + C.N + "!"); } } catch (e) {} }
  function boucle(now) {
    raf = requestAnimationFrame(boucle); if (!C || !$("#mgChamp")) return cancelAnimationFrame(raf);
    let dt = Math.min(2, (now - lt) / 16.67); lt = now;
    if (phase !== "jeu" && phase !== "envoi") return;
    const on = bulles.filter(b => b.on), now2 = performance.now(), gk = now2 < gele ? 0.25 : now2 < lent ? 0.3 : now2 < accel ? 1.8 : 1; dt = dt * gk * VIT; const tens = phase === "jeu" && P && !P.multi && TEMPS - (now2 - t0) / 1000 <= 6, hk = vitesse() * (tens ? 1.15 : 1), F = ph();
    { const ch = $("#mgChamp"); if (ch && ch.classList.contains("tension") !== tens) ch.classList.toggle("tension", tens); }   // 13/12 (Juvenal) : 6 dernières secondes, les bulles filent et le plateau pulse
    const ecoule = (now2 - t0) / 1000;
    for (const b of on) if (b.fond && ecoule > b.fond) { if (!b.el.classList.contains("clign")) b.el.classList.add("clign"); if (ecoule > b.fond + 1.6) { b.on = false; b.el.hidden = true; b.fond = 0; } }
    const am = $("#mgAim"); if (aim) { am.hidden = false; am.style.transform = "translate(" + (aim.x - 60) + "px," + (aim.y - 60) + "px)"; }
    for (const b of on) {
      if (aim && b.on) { const dx = aim.x - b.x, dy = aim.y - b.y, d = Math.hypot(dx, dy) || 1;
        if (d < R * F.prise) { prend(b); continue; }
        if (d < F.att) { const f = 0.22 * (1 - d / F.att), fr = 1 - F.frein * 0.12 * (1 - d / F.att); b.vx += dx / d * f * dt; b.vy += dy / d * f * dt - F.g * dt * 0.8; b.vx *= 0.96 * fr; b.vy *= 0.96 * fr;
          const v = Math.hypot(b.vx, b.vy); if (v > F.vmax) { b.vx *= F.vmax / v; b.vy *= F.vmax / v; } } }
      b.vy += F.g * dt; if (Math.abs(b.vx) > F.cap * (b.vk || 1)) b.vx *= 0.97; b.x += b.vx * dt * hk; b.y += b.vy * dt;
      if (b.prep && now2 >= b.prep) scinde(b, now2); else if (b.clone !== undefined && phase === "jeu" && (b.x < R || b.x > W - R || b.y < R)) divise(b, now2);
      if (b.x < R) { if (b.vx < -0.6) choc(0, b.y, -b.vx, "g"); b.x = R; b.vx = Math.abs(b.vx); } if (b.x > W - R) { if (b.vx > 0.6) choc(W, b.y, b.vx, "d"); b.x = W - R; b.vx = -Math.abs(b.vx); }
      if (b.y < R) { if (b.vy < -1) choc(b.x, 0, -b.vy, "h"); b.y = R; b.vy = Math.abs(b.vy) * 0.9; }
      if (b.y > H - R) { if (b.vy > 1.4) choc(b.x, H, b.vy, "b"); b.y = H - R; b.sq = Math.min(1, Math.abs(b.vy) / 3.5); b.vy = rebond(); if (Math.abs(b.vx) < F.plancher) b.vx = (b.vx < 0 ? -1 : 1) * Math.abs(vx0()); }
    }
    for (let p = 0; p < on.length; p++) for (let q = p + 1; q < on.length; q++) {
      const a = on[p], c = on[q], dx = c.x - a.x, dy = c.y - a.y, d = Math.hypot(dx, dy); if (d >= 2 * R || d === 0) continue;
      const nx = dx / d, ny = dy / d, ov = 2 * R - d, rel = (a.vx - c.vx) * nx + (a.vy - c.vy) * ny;
      if (rel > 0.35 && now2 - dernierChoc > 70) { dernierChoc = now2; if (C.SONS.choc) C.SONS.choc(Math.min(1, rel / 3)); choc(a.x + nx * R, a.y + ny * R, rel * 1.6, "c"); }
      // 12/12 (Juvenal) : après un choc entre deux bulles, elles repartent 15 % plus vite (le freinage habituel les ramène ensuite)
      if (rel > 0) { a.vx -= rel * nx; a.vy -= rel * ny; c.vx += rel * nx; c.vy += rel * ny; for (const o of [a, c]) { o.vx = Math.max(-4.5, Math.min(4.5, o.vx * F.choc)); o.vy = Math.max(-6, Math.min(6, o.vy * F.choc)); } }
      a.x -= nx * ov / 2; a.y -= ny * ov / 2; c.x += nx * ov / 2; c.y += ny * ov / 2;
    }
    // 06/12 : après les chocs, chaque bulle reste dans le plateau (un choc pouvait la pousser hors du cadre, où elle était coupée)
    for (const b of on) {
      if (b.x < R) { b.x = R; if (b.vx < 0) b.vx = -b.vx; } else if (b.x > W - R) { b.x = W - R; if (b.vx > 0) b.vx = -b.vx; }
      if (b.y < R) { b.y = R; if (b.vy < 0) b.vy = -b.vy * 0.9; } else if (b.y > H - R) { b.y = H - R; if (b.vy > 0) b.vy = rebond(); }
    }
    for (const b of on) { const q = reduit ? 0 : (b.sq || 0); b.sq = q * Math.pow(0.82, dt);
      b.el.style.transform = "translate(" + (b.x - R).toFixed(1) + "px," + (b.y - R).toFixed(1) + "px)" + (reduit ? "" : " rotate(" + Math.max(-4, Math.min(4, b.vx * 2)).toFixed(1) + "deg) scale(" + (1 + 0.16 * q).toFixed(3) + "," + (1 - 0.2 * q).toFixed(3) + ")"); }
    const duree = P.multi ? P.duree / 1000 : TEMPS, reste = Math.max(0, duree - (now - t0) / 1000), barre = $("#mgBarre");
    barre.style.transform = "scaleX(" + reste / duree + ")"; barre.classList.toggle("urge", reste <= 5);
    const s = Math.ceil(reste); if (s <= 5 && s > 0 && s !== dernierTic) { dernierTic = s; C.SONS.tic(); }
    if (reste <= 0 && phase === "jeu" && !P.multi) {
      if (!P.chance && P.niv !== "difficile" && places.some((p, k) => p && mot.s && p.t === mot.s[k])) { seconde(); return; }
      passe("Temps écoulé");
    }
  }

  J.mg = {
    donnees: () => window.MG_MOTS ? Promise.resolve() : C0().chargeScript((window.APPLI_D || {}).mgmots),
    ouvre(ctx, opts) { reduit = calme();
      C = ctx; O = opts; ecran(); addEventListener("resize", taille);
      if (opts.partie) {
        P = { multi: true, i: 0, n: 8, duree: 35000 };
        PARTIE.ouvre(opts.partie, { bande: ctx.bande, ou: "mg",
          manche(item, i, v) { P.i = i; P.n = v.n; P.duree = v.duree; prepare({ def: item.def, bulles: item.bulles, n: item.n }, v.depuis); },
          revele(r) { phase = "res"; bulles.forEach(b => { b.on = false; b.el.hidden = true; }); const m = r.rep.mot || "", mm = ctx.moi() || {};
            if (r.gagnant === mm.name) { ctx.SONS.ok(); $("#mgBoite").className = "mg-boite ok"; } places = (r.rep.s || []).map(t => ({ t })); bloques = places.map(() => true); cases();
            const re = $("#mgRes"); re.className = "mg-res" + (r.gagnant === mm.name ? " ok" : ""); re.innerHTML = '<div class="ttl">' + (r.gagnant ? (r.gagnant === mm.name ? "Tu gagnes le point" + ctx.N + "!" : ctx.esc(r.gagnant) + " a trouvé") : "Personne n'a trouvé") + '</div><div class="mot" style="--n:' + m.length + '">' + [...m].map((l, i) => '<span style="animation-delay:' + i * 0.05 + 's">' + ctx.esc(l) + "</span>").join("") + "</div>"; re.hidden = false; },
          fin() { phase = "fini"; }, accueil: () => ctx.accueil() });
        return;
      }
      let g = null; if (opts.reprendre) { try { g = JSON.parse(ctx.LS.get("mp-mg-partie") || "null"); } catch (e) {} }
      if (g && !g.fini && g.mots && g.i <= g.mots.length) { P = g; TEMPS = TPS[g.niv] || 30; }   // 15/12 (audit) : gardée après le résultat du 10e mot, elle reprend sur l'écran de fin (avant : nouvelle partie en Normal, score perdu)
      else if (opts.defi) {   // défi du jour : Normal, 26 s par mot, mêmes mots pour tous
        TEMPS = TPS.normal; RND = graine("mgdj:" + opts.defi); P = { niv: "normal", defi: opts.defi, mots: tirage("normal", true), i: 0, score: 0, trouves: 0, bilan: [], gid: null, dgid: null }; RND = Math.random;
        ctx.api("mgdj", { op: "start" }).then(r => { if (r.deja) { ctx.bulle("Tu as déjà joué le défi d'aujourd'hui : cette partie ne compte pas."); return; } P.dgid = r.dgid; garde(); }).catch(() => {});
        if (ctx.moi()) ctx.api("act", { op: "start", jeu: "magnetico", niv: "normal" }).then(r => { P.gid = r.gid; garde(); }).catch(() => {});
      }
      else { const niv = opts.niv || "normal"; TEMPS = (TPS[niv] || 30) * (window.MP_CF && MP_CF("temps") ? 1.25 : 1); P = { tBase: TPS[niv] || 30, niv, mots: tirage(niv), i: 0, score: 0, trouves: 0, bilan: [], gid: null }; if (ctx.moi()) ctx.api("act", { op: "start", jeu: "magnetico", niv }).then(r => { P.gid = r.gid; garde(); }).catch(() => {}); }
      ctx.sous(P.defi ? "Défi du jour" : { facile: "Facile", normal: "Normal", difficile: "Difficile" }[P.niv] || ""); majHaut(); garde();
      setTimeout(() => P.i >= P.mots.length ? fin() : prepare(P.mots[P.i]), 80);
    },
    enCours: () => !!(P && !P.fini),
    etat: () => ({ phase, gel: Math.round(gel - performance.now()), on: bulles.map(b => b.t + ":" + b.on), places: places.map(p => p && p.t) }),   // pour les tests
    pause(on) {   // pause (seul) : les bulles et le chrono s'arrêtent
      if (!P || P.multi) return;
      if (on && phase === "jeu") { P.pauseA = performance.now(); phase = "pause"; }
      else if (!on && phase === "pause") { t0 += performance.now() - P.pauseA; phase = "jeu"; lt = performance.now(); }
    },
    quitte() { try { if (C && C.ro) C.ro.disconnect(); } catch (e) {} cancelAnimationFrame(raf); removeEventListener("resize", taille); phase = "fini"; bulles = []; if (P && !P.multi) garde(); C = null; P = null; },
  };
  const C0 = () => ({ chargeScript: u => new Promise((ok, ko) => { const e = document.createElement("script"); e.src = u; e.onload = ok; e.onerror = () => ko(new Error("Pas de connexion. Réessaie.")); document.head.appendChild(e); }) });
})();
