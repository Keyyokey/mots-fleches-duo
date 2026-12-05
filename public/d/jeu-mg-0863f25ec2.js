/* Magnético dans l'appli (29/11, recréé d'après l'écran de l'appli Reddit) : la définition s'affiche, les syllabes rebondissent,
   on les touche dans l'ordre pour remplir les cases, puis Valider.
   Seul : 10 mots, 30 s par mot, 1 piège puis 2. Points du mot = syllabes × 10 + secondes restantes ; une erreur coûte 5 points.
   À plusieurs (défi) : mêmes mots pour tous ; le premier qui valide le bon mot gagne le point, puis tout le monde passe au suivant. */
(function () {
  "use strict";
  const J = (window.JEUX_APPLI = window.JEUX_APPLI || {});
  const TEMPS = 30, R = 36, GRAV = 0.035, VXMAX = 1.8, PLAN = { facile: [2, 2, 2, 2, 2, 3, 3, 3, 3, 3], normal: [2, 2, 2, 2, 3, 3, 3, 3, 4, 4], difficile: [2, 2, 3, 3, 3, 3, 4, 4, 4, 4] };
  let C = null, O = null, P = null, mot = null, bulles = [], places = [], bloques = [], phase = "attente", t0 = 0, W = 0, H = 0, raf = 0, lt = 0, dernierTic = -1, gel = 0;
  const $ = s => C.corps.querySelector(s);
  const hasard = (a, b) => a + Math.random() * (b - a);
  // 05/12 : animations — la syllabe attrapée vole jusqu'à sa case (aimant), elle s'en retourne pareil ; les bulles s'écrasent
  // un peu en rebondissant et penchent selon leur élan ; bonne réponse = vague sur les cases + confettis ; mauvaise = cases rouges qui secouent.
  const reduit = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let fauxK = [];
  function vole(b, de, vers, fini) {
    if (reduit || !de || !vers) return fini && fini();
    const f = document.createElement("span"); f.className = b.el.className.replace(/\b(entre)\b/g, "") + " mg-vol"; f.textContent = b.t; document.body.appendChild(f);
    const x0 = de.left + de.width / 2, y0 = de.top + de.height / 2, x1 = vers.left + vers.width / 2, y1 = vers.top + vers.height / 2, mx = (x0 + x1) / 2, my = Math.min(y0, y1) - 60;
    const k1 = Math.max(0.55, Math.min(1, vers.height / 72));
    f.animate([{ transform: "translate(" + (x0 - 36) + "px," + (y0 - 36) + "px) scale(1)" }, { transform: "translate(" + (mx - 36) + "px," + (my - 36) + "px) scale(1.12) rotate(" + (x1 > x0 ? 12 : -12) + "deg)", offset: 0.45 }, { transform: "translate(" + (x1 - 36) + "px," + (y1 - 36) + "px) scale(" + k1 + ")" }],
      { duration: 420, easing: "cubic-bezier(.3,.7,.3,1)" }).onfinish = () => { f.remove(); if (fini) fini(); };
  }
  function confettis(el) {
    if (reduit || !el) return; const r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, cs = ["#ffd23f", "#2ec4b6", "#ff6b6b", "#8b5cf6", "#fff3df"];
    for (let i = 0; i < 26; i++) { const c = document.createElement("i"); c.className = "mg-conf"; c.style.background = cs[i % 5]; document.body.appendChild(c);
      const a = Math.random() * 6.283, d = 70 + Math.random() * 120;
      c.animate([{ transform: "translate(" + cx + "px," + cy + "px) rotate(0)", opacity: 1 }, { transform: "translate(" + (cx + Math.cos(a) * d) + "px," + (cy + Math.sin(a) * d * 0.7 + 60) + "px) rotate(" + (Math.random() * 720 - 360) + "deg)", opacity: 0 }],
        { duration: 800 + Math.random() * 400, easing: "cubic-bezier(.2,.8,.4,1)" }).onfinish = () => c.remove(); }
  }
  const melange = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  function tirage(niv) {
    const M = window.MG_MOTS || {}, src = (M[niv] || M.normal || []).concat(niv === "difficile" ? M.normal || [] : []), toutes = new Set(), pris = new Set(), out = [];
    for (const e of src) for (const x of e.split("|")[0].split("-")) toutes.add(x);
    const syl = [...toutes];
    (PLAN[niv] || PLAN.normal).forEach((n, k) => {
      let e = null; for (let t = 0; t < 4000 && !e; t++) { const x = src[Math.floor(Math.random() * src.length)], s = x.split("|")[0].split("-"); if (s.length === n && !pris.has(x) && s.every(y => y.length <= 4)) e = x; }
      if (!e) e = src[Math.floor(Math.random() * src.length)]; pris.add(e);
      const p = e.split("|"), s = p[0].split("-"), pieges = [];
      for (let t = 0; t < 400 && pieges.length < (k < 5 ? 1 : 2); t++) { const base = s[Math.floor(Math.random() * s.length)], c = syl[Math.floor(Math.random() * syl.length)]; if (!c || s.includes(c) || pieges.includes(c) || Math.abs(c.length - base.length) > 1) continue; if (t < 250 && c[0] !== base[0] && c.slice(-1) !== base.slice(-1)) continue; pieges.push(c); }
      out.push({ s, def: p[1] || "", rar: Number(p[2]) || 1, bulles: melange(s.concat(pieges)) });
    });
    return out;
  }
  const garde = () => { if (!P || P.multi) return; try { C.LS.set("mp-mg-partie", JSON.stringify(P)); } catch (e) {} };

  function ecran() {
    C.corps.innerHTML = '<div class="mg-barre"><i id="mgBarre"></i></div>' +
      '<div class="mg-boite" id="mgBoite"><div class="mg-def" id="mgDef">…</div><div class="mg-aide"><span id="mgNum"></span><span id="mgPieges"></span><span id="mgMsg" aria-live="polite"></span></div><div class="mg-cases" id="mgCases"></div></div>' +
      '<div class="mg-champ" id="mgChamp"><div class="mg-res" id="mgRes" hidden></div></div>' +
      '<div class="mg-boutons" id="mgBoutons"><button class="btn" id="mgEff" type="button">Effacer</button><button class="btn" id="mgPasse" type="button">Passer</button><button class="btn jaune" id="mgVal" type="button">Valider</button></div>';
    $("#mgEff").onclick = efface; $("#mgPasse").onclick = () => passe(); $("#mgVal").onclick = valide;
    taille(); lt = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(boucle);
  }
  function taille() { const c = $("#mgChamp"); if (!c) return; W = c.clientWidth; H = c.clientHeight; }
  function majHaut() {
    if (P.multi) { $("#mgNum").textContent = "Mot " + (P.i + 1) + "/" + P.n; $("#mgPieges").textContent = ""; return; }
    C.score(P.score); $("#mgNum").textContent = "Mot " + Math.min(P.i + 1, P.mots.length) + "/" + P.mots.length; const n = P.i < 5 ? 1 : 2; $("#mgPieges").textContent = n + " piège" + (n > 1 ? "s" : "");
  }
  function cases() {
    const box = $("#mgCases"); box.innerHTML = "";
    places.forEach((p, k) => { const el = document.createElement("button"); el.type = "button";
      if (!p) { el.className = "mg-case"; el.setAttribute("aria-label", "Case " + (k + 1) + " vide"); el.tabIndex = -1; }
      else { el.className = "mg-case pleine" + (bloques[k] ? " bloque" : "") + (fauxK.includes(k) ? " faux" : ""); el.textContent = p.t; el.style.setProperty("--i", k); el.onclick = () => retire(k); }
      box.appendChild(el); });
    $("#mgVal").style.opacity = places.some(p => !p) ? ".55" : "1";
  }
  function lance(b, haut, depuis) {
    b.x = R + Math.random() * Math.max(1, W - 2 * R); b.y = haut ? R : R + Math.random() * Math.max(1, (H - 2 * R) * 0.6);
    b.vx = (Math.random() < 0.5 ? -1 : 1) * (0.6 + Math.random() * 0.7); b.vy = -Math.random() * Math.sqrt(2 * GRAV * Math.max(60, H * 0.4)); b.sq = 0;
    const montre = () => { if (phase !== "jeu" && phase !== "envoi") return; b.on = true; b.el.hidden = false; b.el.classList.remove("entre"); void b.el.offsetWidth; b.el.classList.add("entre"); };
    if (depuis) { const ch = $("#mgChamp").getBoundingClientRect(); b.on = false; vole(b, depuis, { left: ch.left + b.x - R, top: ch.top + b.y - R, width: 2 * R, height: 2 * R }, montre); } else montre();
  }
  function prepare(m, depuis) { if (C.SONS.apparition) C.SONS.apparition(); fauxK = [];
    taille(); mot = m; bulles.forEach(b => b.el.remove()); $("#mgRes").hidden = true; $("#mgBoite").className = "mg-boite"; $("#mgMsg").textContent = ""; $("#mgDef").textContent = m.def;
    places = Array(m.n || m.s.length).fill(null); bloques = places.map(() => false);
    bulles = m.bulles.map((t, j) => { const el = document.createElement("button"); el.type = "button"; el.className = "mg-b c" + ((j + (P.i || 0)) % 4) + " l" + Math.min(5, t.length); el.textContent = t; el.setAttribute("aria-label", "Syllabe " + t); el.hidden = true;
      const b = { t, el, x: -200, y: -200, vx: 0, vy: 0, on: false }; el.addEventListener("pointerdown", ev => { ev.preventDefault(); prend(b); }); $("#mgChamp").insertBefore(el, $("#mgRes")); return b; });
    bulles.forEach((b, j) => setTimeout(() => lance(b), 120 + j * 260));
    t0 = performance.now() - (depuis || 0); phase = "jeu"; gel = 0; $("#mgBoutons").classList.remove("off"); majHaut(); cases();
  }
  function prend(b) {
    if (phase !== "jeu" || !b.on || performance.now() < gel) return; const k = places.indexOf(null);
    if (k < 0) { C.bulle("Toutes les cases sont pleines : valide ou retire une syllabe."); return; }
    places[k] = b; b.on = false; const de = b.el.getBoundingClientRect(); b.el.hidden = true;
    const a = document.createElement("span"); a.className = "mg-anneau"; $("#mgChamp").appendChild(a);
    a.animate([{ transform: "translate(" + (b.x - R) + "px," + (b.y - R) + "px) scale(.8)", opacity: 1 }, { transform: "translate(" + (b.x - R) + "px," + (b.y - R) + "px) scale(1.9)", opacity: 0 }], { duration: 380, easing: "ease-out" }).onfinish = () => a.remove();
    (C.SONS.aimant || C.SONS.pop)(k); $("#mgMsg").textContent = ""; cases();
    const c = $("#mgCases").children[k]; if (c && !reduit) { c.classList.add("attend"); vole(b, de, c.getBoundingClientRect(), () => { c.classList.remove("attend"); c.classList.add("arrive"); }); }
  }
  function retire(k) { if (phase !== "jeu" || bloques[k]) return; const p = places[k]; if (!p || !p.el) return; const c = $("#mgCases").children[k], de = c && c.getBoundingClientRect(); places[k] = null; cases(); lance(p, true, de); C.SONS.retour(); }
  function efface() { places.forEach((_, k) => retire(k)); }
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
      const reste = Math.max(0, Math.ceil(TEMPS - (performance.now() - t0) / 1000)), base = Math.round(mot.s.length * 10 * mot.rar), gain = base + reste;
      P.score += gain; P.trouves++; return resultat(true, gain, { base, bonus: reste });
    }
    P.score = Math.max(0, P.score - 5); bien.forEach((ok, k) => { if (ok) bloques[k] = true; });
    fauxK = bien.map((ok, k) => ok ? -1 : k).filter(k => k >= 0); const bons = bien.filter(Boolean).length; secoue((bons ? bons + " bien placée" + (bons > 1 ? "s" : "") + " · " : "") + "−5"); majHaut(); cases(); garde();
    const fk = fauxK; gel = performance.now() + 450;
    setTimeout(() => { if (phase !== "jeu") return; const rs = fk.map(k => { const c = $("#mgCases").children[k]; return c && c.getBoundingClientRect(); });
      fk.forEach((k, i) => { const p = places[k]; if (p && p.el) { places[k] = null; lance(p, true, rs[i]); } }); fauxK = []; cases(); }, reduit ? 0 : 450);
  }
  function passe(pourquoi) {
    if (phase !== "jeu" || !mot) return;
    if (P.multi) return;   // à plusieurs, le temps est commun : on attend la fin de la manche
    resultat(false, 0, { pourquoi: pourquoi || "Passé" });
  }
  function resultat(ok, gain, info) {
    phase = "res"; P.bilan.push({ mot: mot.s.join(""), ok, pts: gain }); P.i++; garde();
    bulles.forEach(b => { b.on = false; b.el.hidden = true; }); $("#mgBoutons").classList.add("off");
    if (ok) { $("#mgBoite").className = "mg-boite ok"; places = mot.s.map(t => ({ t })); cases(); C.SONS.ok(); confettis($("#mgCases")); } else C.SONS.perdu();
    const m = mot.s.join(""), r = $("#mgRes"); r.className = "mg-res" + (ok ? " ok" : "");
    r.innerHTML = '<div class="ttl" style="color:' + (ok ? "var(--ok)" : "var(--act)") + '">' + (ok ? "Bien joué" + C.N + "!" : C.esc(info.pourquoi || "Raté")) + '</div><div class="mot" style="--n:' + m.length + '">' + [...m].map((l, i) => '<span style="animation-delay:' + i * 0.05 + 's">' + C.esc(l) + "</span>").join("") + '</div><div class="dfn">' + C.esc(mot.def) + "</div>" +
      (ok ? '<div class="lignes"><div><span>Syllabes × 10' + (mot.rar !== 1 ? " × rareté" : "") + "</span><b>" + info.base + '</b></div><div><span>Bonus vitesse</span><b>+' + info.bonus + '</b></div><div class="tot"><span>Ce mot</span><b>+' + gain + "</b></div></div>" : "") +
      '<button class="btn jaune" id="mgSuite" type="button">' + (P.i >= P.mots.length ? "Voir mon résultat" : "Mot suivant") + "</button>";
    r.hidden = false; majHaut(); $("#mgSuite").onclick = () => P.i >= P.mots.length ? fin() : prepare(P.mots[P.i]); $("#mgSuite").focus();
  }
  async function fin() {
    phase = "fini"; P.fini = true; garde(); C.LS.set("mp-mg-partie", "");
    let txt = P.trouves + " mot" + (P.trouves > 1 ? "s" : "") + " trouvé" + (P.trouves > 1 ? "s" : "") + " sur " + P.mots.length;
    try { if (P.gid) { const r = await C.api("act", { op: "fin", jeu: "magnetico", gid: P.gid, score: P.trouves * 3 }); if (r.gain > 0) txt += "<br><b>+" + RT.nb(r.gain) + C.N + "pts</b> au classement"; else if (r.plafond) txt += "<br>Plafond du jour atteint pour ce jeu."; } } catch (e) {}
    C.fin({ titre: P.trouves >= 5 ? "Bravo" + C.N + "!" : "Partie terminée", score: P.score, texte: txt, bon: P.trouves >= 5, niv: P.niv,
      detail: '<div class="mg-bilan">' + P.bilan.map(b => '<span class="' + (b.ok ? "ok" : "") + '">' + C.esc(b.mot) + "</span>").join("") + "</div>" });
  }

  function boucle(now) {
    raf = requestAnimationFrame(boucle); if (!C || !$("#mgChamp")) return cancelAnimationFrame(raf);
    const dt = Math.min(2, (now - lt) / 16.67); lt = now;
    if (phase !== "jeu" && phase !== "envoi") return;
    const on = bulles.filter(b => b.on);
    for (const b of on) {
      b.vy += GRAV * dt; if (Math.abs(b.vx) > VXMAX) b.vx *= 0.97; b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.x < R) { b.x = R; b.vx = Math.abs(b.vx); } if (b.x > W - R) { b.x = W - R; b.vx = -Math.abs(b.vx); }
      if (b.y < R) { b.y = R; b.vy = Math.abs(b.vy) * 0.9; }
      if (b.y > H - R) { b.y = H - R; b.sq = Math.min(1, Math.abs(b.vy) / 3.5); const h = Math.max(60, (H - 2 * R) * (0.45 + Math.random() * 0.4)); b.vy = -Math.sqrt(2 * GRAV * h); if (Math.abs(b.vx) < 0.45) b.vx = (b.vx < 0 ? -1 : 1) * (0.6 + Math.random() * 0.6); }
    }
    for (let p = 0; p < on.length; p++) for (let q = p + 1; q < on.length; q++) {
      const a = on[p], c = on[q], dx = c.x - a.x, dy = c.y - a.y, d = Math.hypot(dx, dy); if (d >= 2 * R || d === 0) continue;
      const nx = dx / d, ny = dy / d, ov = 2 * R - d, rel = (a.vx - c.vx) * nx + (a.vy - c.vy) * ny;
      if (rel > 0) { a.vx -= rel * nx; a.vy -= rel * ny; c.vx += rel * nx; c.vy += rel * ny; }
      a.x -= nx * ov / 2; a.y -= ny * ov / 2; c.x += nx * ov / 2; c.y += ny * ov / 2;
    }
    for (const b of on) { const q = reduit ? 0 : (b.sq || 0); b.sq = q * Math.pow(0.82, dt);
      b.el.style.transform = "translate(" + (b.x - R).toFixed(1) + "px," + (b.y - R).toFixed(1) + "px)" + (reduit ? "" : " rotate(" + (b.vx * 5).toFixed(1) + "deg) scale(" + (1 + 0.16 * q).toFixed(3) + "," + (1 - 0.2 * q).toFixed(3) + ")"); }
    const duree = P.multi ? P.duree / 1000 : TEMPS, reste = Math.max(0, duree - (now - t0) / 1000), barre = $("#mgBarre");
    barre.style.transform = "scaleX(" + reste / duree + ")"; barre.classList.toggle("urge", reste <= 5);
    const s = Math.ceil(reste); if (s <= 5 && s > 0 && s !== dernierTic) { dernierTic = s; C.SONS.tic(); }
    if (reste <= 0 && phase === "jeu" && !P.multi) passe("Temps écoulé");
  }

  J.mg = {
    donnees: () => window.MG_MOTS ? Promise.resolve() : C0().chargeScript((window.APPLI_D || {}).mgmots),
    ouvre(ctx, opts) {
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
      if (g && !g.fini && g.mots && g.i < g.mots.length) P = g;
      else { const niv = opts.niv || "normal"; P = { niv, mots: tirage(niv), i: 0, score: 0, trouves: 0, bilan: [], gid: null }; if (ctx.moi()) ctx.api("act", { op: "start", jeu: "magnetico", niv }).then(r => { P.gid = r.gid; garde(); }).catch(() => {}); }
      ctx.sous({ facile: "Facile", normal: "Normal", difficile: "Difficile" }[P.niv] || ""); majHaut(); garde();
      setTimeout(() => prepare(P.mots[P.i]), 80);
    },
    enCours: () => !!(P && !P.fini),
    pause(on) {   // pause (seul) : les bulles et le chrono s'arrêtent
      if (!P || P.multi) return;
      if (on && phase === "jeu") { P.pauseA = performance.now(); phase = "pause"; }
      else if (!on && phase === "pause") { t0 += performance.now() - P.pauseA; phase = "jeu"; lt = performance.now(); }
    },
    quitte() { cancelAnimationFrame(raf); removeEventListener("resize", taille); phase = "fini"; bulles = []; if (P && !P.multi) garde(); C = null; P = null; },
  };
  const C0 = () => ({ chargeScript: u => new Promise((ok, ko) => { const e = document.createElement("script"); e.src = u; e.onload = ok; e.onerror = () => ko(new Error("Pas de connexion. Réessaie.")); document.head.appendChild(e); }) });
})();
