// 29/11 (v2) : Serpent des mots — mouvement continu (angle + vitesse, rayon de braquage, turbo), serpents-robots à capteurs
// (16 rayons + petit réseau de neurones entraîné par neuroévolution : serpent_ia.js / serpent_ia_poids.json), rendu Canvas 2D
// (orbes lumineux, rayures, traînée du turbo, particules).
// But : manger les lettres dans l'ordre pour écrire le mot dont la définition est affichée.
// Mauvaise lettre, mur, ou tête contre le corps d'un robot : une vie en moins. Un robot qui heurte ton corps explose (+3).
// Duel : mêmes mots et mêmes lettres pour les deux joueurs (sans robots) ; le serpent de l'autre passe en transparence ;
// le premier à 5 mots gagne (+10 pts).
(() => {
  "use strict";
  const $ = s => document.querySelector(s), A = window.ACT, M = window.MG_MOTS || {}, IA = window.SERPENT_IA, POIDS = window.SERPENT_POIDS;
  const W = 100, H = 150, R = 2.2, ESP = 1.4, ROrbe = 3.8, DUREE = 120, BUT = 5, DUREE_DUEL = 150;
  const NIV = {
    facile: { src: ["facile"], min: 4, max: 6, v: 14, vir: 2.7, pieges: 2, tout: false, robots: 1 },
    normal: { src: ["facile", "normal"], min: 4, max: 7, v: 15, vir: 3.0, pieges: 3, tout: true, robots: 2 },
    difficile: { src: ["normal", "difficile"], min: 5, max: 8, v: 17.5, vir: 3.3, pieges: 4, tout: true, robots: 3 },
  };
  const ABC = "ABCDEFGHIJLMNOPRSTUV";
  const PEAUX = { moi: ["#2ec4b6", "#7ee8dd", "#137d72"], autre: ["#8b5cf6", "#c4a8ff", "#5b2fb3"], robots: [["#ff6b6b", "#ffb0a8", "#b23a3a"], ["#ffa94d", "#ffd7a3", "#c4621a"], ["#e86fd0", "#ffb8ef", "#9c3489"]] };
  const NOMS_ROBOTS = ["Bip", "Zigzag", "Pixel"];
  const cv = $("#cv"), ctx = cv.getContext("2d"), zone = $("#zone");
  let S = 4, OX = 0, OY = 0, ZW = 0, ZH = 0, DPR = 1, FOND = null, G = null, raf = 0, DUEL = null, pollT = 0, last = 0;
  const reduit = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const rng = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const arrondi = (c, x, y, w, h, r) => { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); };
  // ---------- échelle et fond (dessiné une fois dans un canevas caché) ----------
  function taille() {
    const r = zone.getBoundingClientRect(); if (!r.width || !r.height) return; DPR = Math.min(2, devicePixelRatio || 1); ZW = r.width; ZH = r.height;
    S = Math.min(ZW / W, ZH / H); OX = (ZW - W * S) / 2; OY = (ZH - H * S) / 2;
    cv.width = ZW * DPR; cv.height = ZH * DPR; cv.style.width = ZW + "px"; cv.style.height = ZH + "px"; ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    FOND = document.createElement("canvas"); FOND.width = cv.width; FOND.height = cv.height; const f = FOND.getContext("2d"); f.setTransform(DPR, 0, 0, DPR, 0, 0);
    const gr = f.createRadialGradient(ZW / 2, ZH * 0.45, 10, ZW / 2, ZH * 0.45, Math.max(ZW, ZH) * 0.75); gr.addColorStop(0, "#3d2163"); gr.addColorStop(1, "#1d0d33"); f.fillStyle = gr; f.fillRect(0, 0, ZW, ZH);
    f.fillStyle = "rgba(255,243,223,.07)"; for (let y = 5; y < H; y += 5) for (let x = 5; x < W; x += 5) { f.beginPath(); f.arc(OX + x * S, OY + y * S, Math.max(1, S * 0.22), 0, 6.283); f.fill(); }
    f.strokeStyle = "rgba(255,210,63,.35)"; f.lineWidth = 2; arrondi(f, OX + 1, OY + 1, W * S - 2, H * S - 2, 14); f.stroke();
  }
  addEventListener("resize", taille); try { new ResizeObserver(() => taille()).observe(zone); } catch (e) {}
  const X = x => OX + x * S, Y = y => OY + y * S;
  function liste(c) {
    const out = [], vu = new Set();
    for (const k of c.src) for (const e of M[k] || []) { const p = e.split("|"), w = p[0].replace(/-/g, ""); if (w.length >= c.min && w.length <= c.max && /^[A-Z]+$/.test(w) && !vu.has(w)) { vu.add(w); out.push({ w, def: p[1] || "" }); } }
    return out;
  }
  // ---------- serpents ----------
  function serpent(x, y, a, long, peau, nom) { const s = { x, y, a, long, peau, nom, r: R, corps: [], vivant: true, turbo: 0, energie: 1, invul: 0 }; for (let i = 0; i < long; i++) s.corps.push([x - Math.cos(a) * ESP * i, y - Math.sin(a) * ESP * i]); return s; }
  function avance(s, virage, vit, dt) {
    s.a += virage * dt; s.x += Math.cos(s.a) * vit * dt; s.y += Math.sin(s.a) * vit * dt;
    let t = s.corps[0]; while ((s.x - t[0]) ** 2 + (s.y - t[1]) ** 2 >= ESP * ESP) { const d = Math.hypot(s.x - t[0], s.y - t[1]); t = [t[0] + (s.x - t[0]) / d * ESP, t[1] + (s.y - t[1]) / d * ESP]; s.corps.unshift(t); }
    if (s.corps.length > s.long) s.corps.length = s.long;
  }
  const touche = (x, y, s, rr) => s.corps.some(p => (p[0] - x) ** 2 + (p[1] - y) ** 2 < rr * rr);
  // ---------- partie ----------
  function demarre(niv, opts) {
    const c = NIV[niv] || NIV.facile; $("#adv").hidden = !opts.duel; taille();
    const seed = opts.seed || Math.floor(Math.random() * 2 ** 31), R0 = rng(seed), L = liste(c);
    const mots = []; for (let i = 0; i < 60; i++) mots.push(L[Math.floor(R0() * L.length)]);
    G = { c, seed, mots, i: -1, vies: 3, score: 0, nbMots: 0, t: 0, fini: false, duel: !!opts.duel, pause: 0, effets: [], part: [], cible: null, tourne: 0, boost: false, pasEncore: 0 };
    G.moi = serpent(W / 2, H * 0.75, -Math.PI / 2, 16, PEAUX.moi, "");
    G.robots = G.duel || !IA || !POIDS ? [] : Array.from({ length: c.robots }, (_, i) => robotNe(i));
    A.vies(3, 3); A.score(0); motSuivant(); last = performance.now();
    cancelAnimationFrame(raf); raf = requestAnimationFrame(boucle);
  }
  function robotNe(i) {
    const coins = [[12, 14, 0.8], [88, 14, 2.3], [12, 136, -0.8], [88, 136, -2.3]], k = coins[(i + Math.floor(Math.random() * 4)) % 4];
    const r = serpent(k[0], k[1], k[2], 26, PEAUX.robots[i % 3], NOMS_ROBOTS[i % 3]); r.id = i; r.invul = 1.5; return r;
  }
  function motSuivant() {
    G.i++; G.mot = G.mots[G.i % G.mots.length]; G.k = 0; G.lettres = [];
    G.R = rng(G.seed ^ Math.imul(G.i + 1, 2654435761));
    $("#def").textContent = G.mot.def || "Trouve le mot"; peintSlots();
    const pieges = []; while (pieges.length < G.c.pieges) { const l = ABC[Math.floor(G.R() * ABC.length)]; if (!G.mot.w.includes(l) && !pieges.includes(l)) pieges.push(l); }
    if (G.c.tout) [...G.mot.w].forEach((ch, j) => pose(ch, "mot", j)); else pose(G.mot.w[0], "mot", 0);
    pieges.forEach(ch => pose(ch, "piege"));
  }
  function pose(ch, role, j, R2) {
    const R1 = R2 || G.R;
    for (let n = 0; n < 60; n++) {
      const x = 8 + R1() * (W - 16), y = 10 + R1() * (H - 20);
      if (Math.hypot(x - G.moi.x, y - G.moi.y) < 22 || G.lettres.some(l => Math.hypot(l.x - x, l.y - y) < 11) || touche(x, y, G.moi, ROrbe + 2)) continue;
      G.lettres.push({ x, y, ch, role, j, t: performance.now(), ph: R1() * 6 }); return;
    }
  }
  function peintSlots() { $("#slots").innerHTML = [...G.mot.w].map((ch, j) => '<span class="' + (j < G.k ? "ok" : j === G.k ? "suiv" : "") + '">' + (j < G.k ? ch : j === G.k ? "?" : "") + "</span>").join(""); }
  function message(t) { const m = $("#msg"); m.textContent = t; m.classList.remove("on"); void m.offsetWidth; m.classList.add("on"); }
  function texte(x, y, t, coul) { G.effets.push({ x, y, t, coul, v: 1 }); }
  function eclats(x, y, coul, n, vit) { if (reduit) n = Math.min(n, 4); for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = (vit || 30) * (0.4 + Math.random()); G.part.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 0.5 + Math.random() * 1.1, coul, v: 1 }); } }
  function perdVie(t) {
    G.vies--; A.vies(G.vies, 3); A.SON.faux(); A.vibre(150); message(t); eclats(G.moi.x, G.moi.y, "#2ec4b6", 22, 40);
    if (G.vies <= 0) return termine();
    G.moi = serpent(W / 2, H * 0.75, -Math.PI / 2, Math.max(16, G.moi.long - 6), PEAUX.moi, ""); G.moi.invul = 2; G.cible = null; G.pause = G.t + 0.7;
  }
  function mange(l, idx) {
    const att = G.mot.w[G.k];
    if (l.ch === att) {
      G.lettres.splice(idx, 1); G.k++; G.score++; A.score(G.score); A.SON.bon(); G.moi.long = Math.min(90, G.moi.long + 4); peintSlots(); texte(l.x, l.y - 4, "+1", "#ffd23f"); eclats(l.x, l.y, "#ffd23f", 14, 28);
      if (G.k >= G.mot.w.length) {
        const bonus = G.mot.w.length * 2; G.score += bonus; G.nbMots++; A.score(G.score); A.SON.mot(); message("Bravo" + A.N + "! " + G.mot.w + " +" + bonus); eclats(G.moi.x, G.moi.y, "#ffd23f", 30, 45);
        if (G.duel) envoie(); if (G.duel && G.nbMots >= BUT) { G.pause = Infinity; return; }
        G.pause = G.t + 0.6; G.lettres = []; setTimeout(() => { if (G && !G.fini) motSuivant(); }, 550);
      } else if (!G.c.tout) pose(G.mot.w[G.k], "mot", G.k);
    } else if (l.role === "piege") { G.lettres.splice(idx, 1); eclats(l.x, l.y, "#ff8f8f", 12, 25); G.moi.long = Math.max(16, G.moi.long - 4); perdVie("Mauvaise lettre" + A.N + "!"); }
    else if (G.t > G.pasEncore) { G.pasEncore = G.t + 1.5; texte(l.x, l.y - 5, "Pas encore" + A.N + "!", "#e2d3f2"); A.SON.coupe(); }
  }
  function termine() {
    if (G.fini) return; G.fini = true;
    if (G.duel) { envoie(); return; }
    setTimeout(() => A.fin(G.score, G.nbMots + " mot" + (G.nbMots > 1 ? "s" : "") + " écrit" + (G.nbMots > 1 ? "s" : "")), 900);
  }
  // ---------- commandes : doigt (le serpent va vers le doigt), boutons tourner / turbo, clavier ----------
  const versArene = e => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left - OX) / S, y: (e.clientY - r.top - OY) / S }; };
  cv.addEventListener("pointerdown", e => { e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (x) {} if (G) G.cible = versArene(e); });
  cv.addEventListener("pointermove", e => { if (G && G.cible) G.cible = versArene(e); });
  const lache = () => { if (G) G.cible = null; }; cv.addEventListener("pointerup", lache); cv.addEventListener("pointercancel", lache);
  const tient = (el, on, off) => { el.addEventListener("pointerdown", e => { e.preventDefault(); on(); }); for (const ev of ["pointerup", "pointerleave", "pointercancel"]) el.addEventListener(ev, off); };
  tient($("#bG"), () => { if (G) G.tourne = -1; }, () => { if (G && G.tourne < 0) G.tourne = 0; });
  tient($("#bD"), () => { if (G) G.tourne = 1; }, () => { if (G && G.tourne > 0) G.tourne = 0; });
  tient($("#bT"), () => { if (G) G.boost = true; }, () => { if (G) G.boost = false; });
  addEventListener("keydown", e => { if (!G) return; if (e.key === "ArrowLeft") G.tourne = -1; else if (e.key === "ArrowRight") G.tourne = 1; else if (e.key === " " || e.key === "ArrowUp") G.boost = true; else return; e.preventDefault(); });
  addEventListener("keyup", e => { if (!G) return; if (e.key === "ArrowLeft" && G.tourne < 0 || e.key === "ArrowRight" && G.tourne > 0) G.tourne = 0; if (e.key === " " || e.key === "ArrowUp") G.boost = false; });
  // ---------- simulation ----------
  const CAPT = IA ? new Float32Array(IA.ENT) : null;
  function etape(dt) {
    const me = G.moi, c = G.c;
    let vir = G.tourne * c.vir;   // virage : vers le doigt (au plus le rayon de braquage), sinon boutons / clavier
    if (G.cible) { let d = Math.atan2(G.cible.y - me.y, G.cible.x - me.x) - me.a; d = Math.atan2(Math.sin(d), Math.cos(d)); vir = Math.max(-c.vir, Math.min(c.vir, d * 6)); }
    const tb = G.boost && me.energie > 0.02; me.turbo = tb ? 1 : 0; me.energie = Math.max(0, Math.min(1, me.energie + (tb ? -0.45 : 0.16) * dt));
    avance(me, vir, c.v * (tb ? 1.6 : 1), dt); me.invul = Math.max(0, me.invul - dt);
    if (tb && Math.random() < 0.5) { const q = me.corps[Math.min(me.corps.length - 1, 6)]; G.part.push({ x: q[0], y: q[1], vx: 0, vy: 0, r: 1.2, coul: "#7ee8dd", v: 0.7 }); }
    $("#turboJ").style.transform = "scaleX(" + me.energie + ")";
    if (me.x < R || me.y < R || me.x > W - R || me.y > H - R) { if (me.invul > 0) { me.x = Math.max(R, Math.min(W - R, me.x)); me.y = Math.max(R, Math.min(H - R, me.y)); me.a += Math.PI; } else return perdVie("Aïe, le mur" + A.N + "!"); }
    for (const r of G.robots) if (r.vivant && me.invul <= 0 && r.invul <= 0 && touche(me.x, me.y, r, R * 1.8)) return perdVie(r.nom + " t'a bloqué" + A.N + "!");
    for (let i = G.lettres.length - 1; i >= 0; i--) { const l = G.lettres[i]; if ((l.x - me.x) ** 2 + (l.y - me.y) ** 2 < (ROrbe + R) ** 2) { mange(l, i); if (G.fini || G.moi !== me) return; break; } }
    const monde = { W, H, serpents: [me, ...G.robots], lettres: G.lettres };   // robots : capteurs → cerveau → virage / turbo
    for (const r of G.robots) {
      if (!r.vivant) { r.mort -= dt; if (r.mort <= 0) Object.assign(r, robotNe(r.id)); continue; }
      const d = IA.pense(POIDS, IA.capteurs(r, monde, CAPT)), rt = d.turbo > 0.5 && r.energie > 0.05;
      r.energie = Math.max(0, Math.min(1, r.energie + (rt ? -0.45 : 0.16) * dt)); r.turbo = rt ? 1 : 0;
      avance(r, d.virage * c.vir, c.v * 0.88 * (rt ? 1.5 : 1), dt); r.invul = Math.max(0, r.invul - dt);
      let mort = r.x < R || r.y < R || r.x > W - R || r.y > H - R, parMoi = false;
      if (!mort && r.invul <= 0) { if (me.invul <= 0 && touche(r.x, r.y, me, R * 1.8)) mort = parMoi = true; else for (const o of G.robots) if (o !== r && o.vivant && touche(r.x, r.y, o, R * 1.8)) { mort = true; break; } }
      if (mort) {
        r.vivant = false; r.mort = 2.5; eclats(r.x, r.y, r.peau[0], 26, 40); for (let k = 0; k < r.corps.length; k += 3) eclats(r.corps[k][0], r.corps[k][1], r.peau[1], 1, 10);
        if (parMoi) { G.score += 3; A.score(G.score); texte(r.x, r.y - 4, "+3", "#5ee0a0"); message("Bien joué" + A.N + "! " + r.nom + " s'est cogné"); A.SON.bon(); }
        continue;
      }
      // un robot peut chiper une lettre (une fois sur trois) : elle réapparaît ailleurs ; sinon il glisse dessous
      for (let i = G.lettres.length - 1; i >= 0; i--) { const l = G.lettres[i]; if (l && (l.x - r.x) ** 2 + (l.y - r.y) ** 2 < (ROrbe + R) ** 2) { if (l.passe === r.id) continue; l.passe = r.id; if (Math.random() > 0.33) continue; G.lettres.splice(i, 1); eclats(l.x, l.y, "#fff3df", 8, 20); texte(l.x, l.y - 4, "Chipée" + A.N + "!", "#ffb0a8"); pose(l.ch, l.role, l.j, Math.random); } }
    }
  }
  function boucle(now) {
    if (!G) return; const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!G.fini && A.en()) {
      const attente = G.duel && DUEL && DUEL.depart && Date.now() + DUEL.decal < DUEL.depart;
      if (attente) { $("#decompte").hidden = false; $("#decompte").textContent = Math.ceil((DUEL.depart - Date.now() - DUEL.decal) / 1000); }
      else {
        $("#decompte").hidden = true; G.t += dt;
        const lim = G.duel ? DUREE_DUEL : DUREE, reste = Math.max(0, lim - G.t); $("#temps").style.transform = "scaleX(" + reste / lim + ")"; $("#temps").classList.toggle("urge", reste < 15);
        if (reste <= 0) termine(); else if (G.t >= G.pause) { const n = Math.ceil(dt / 0.02); for (let i = 0; i < n && !G.fini; i++) etape(dt / n); }
      }
    }
    for (const p of G.part) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.92; p.vy *= 0.92; p.v -= dt * 1.4; } G.part = G.part.filter(p => p.v > 0);
    for (const f of G.effets) { f.y -= 6 * dt; f.v -= dt * 0.9; } G.effets = G.effets.filter(f => f.v > 0);
    dessine(now); raf = requestAnimationFrame(boucle);
  }
  // ---------- rendu ----------
  function dessineSerpent(s, alpha, regard) {
    const C = s.corps, n = C.length; if (!n) return; ctx.save(); ctx.globalAlpha = alpha;
    if (s.turbo) { ctx.globalCompositeOperation = "lighter"; ctx.fillStyle = "rgba(126,232,221,.10)"; for (let i = n - 1; i >= 0; i -= 2) { ctx.beginPath(); ctx.arc(X(C[i][0]), Y(C[i][1]), s.r * S * 2.1, 0, 6.283); ctx.fill(); } ctx.globalCompositeOperation = "source-over"; }
    for (let pass = 0; pass < 2; pass++) for (let i = n - 1; i >= 0; i--) {   // contour foncé, puis anneaux clairs / foncés (rayures)
      const k = 0.62 + 0.38 * Math.min(1, (n - i) / 10), rr = s.r * S * k * (pass ? 1 : 1.18);
      ctx.fillStyle = pass ? (Math.floor(i / 3) % 2 ? s.peau[0] : s.peau[1]) : s.peau[2]; ctx.beginPath(); ctx.arc(X(C[i][0]), Y(C[i][1]), rr, 0, 6.283); ctx.fill();
    }
    const hx = X(s.x), hy = Y(s.y), rr = s.r * S * 1.12;   // tête : reflet + yeux qui regardent la direction (ou la lettre visée)
    ctx.fillStyle = s.peau[2]; ctx.beginPath(); ctx.arc(hx, hy, rr * 1.12, 0, 6.283); ctx.fill(); ctx.fillStyle = s.peau[0]; ctx.beginPath(); ctx.arc(hx, hy, rr, 0, 6.283); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.beginPath(); ctx.ellipse(hx - rr * 0.25, hy - rr * 0.35, rr * 0.38, rr * 0.22, -0.5, 0, 6.283); ctx.fill();
    const ra = regard != null ? regard : s.a;
    for (const sg of [-1, 1]) {
      const ex = hx + Math.cos(s.a + sg * 0.7) * rr * 0.55, ey = hy + Math.sin(s.a + sg * 0.7) * rr * 0.55;
      ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(ex, ey, rr * 0.36, 0, 6.283); ctx.fill();
      ctx.fillStyle = "#2a0f3d"; ctx.beginPath(); ctx.arc(ex + Math.cos(ra) * rr * 0.14, ey + Math.sin(ra) * rr * 0.14, rr * 0.19, 0, 6.283); ctx.fill();
    }
    ctx.restore();
  }
  function orbe(l, now, att) {
    const x = X(l.x), y = Y(l.y), apparu = Math.max(0.01, Math.min(1, (now - l.t) / 300)), puls = reduit ? 1 : 1 + Math.sin(now / 380 + l.ph) * 0.06, r = ROrbe * S * apparu * puls;
    const surl = !G.c.tout && l.ch === att, halo = surl ? "255,210,63" : "255,243,223";
    const g = ctx.createRadialGradient(x, y, r * 0.6, x, y, r * 2.1); g.addColorStop(0, "rgba(" + halo + ",.45)"); g.addColorStop(1, "rgba(" + halo + ",0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 2.1, 0, 6.283); ctx.fill();
    ctx.fillStyle = surl ? "#c79a00" : "#e2b97a"; ctx.beginPath(); ctx.arc(x, y + r * 0.12, r, 0, 6.283); ctx.fill();
    ctx.fillStyle = surl ? "#ffd23f" : "#fff3df"; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.55)"; ctx.beginPath(); ctx.ellipse(x - r * 0.3, y - r * 0.42, r * 0.32, r * 0.16, -0.5, 0, 6.283); ctx.fill();
    if (apparu > 0.6) { ctx.fillStyle = "#3b1d5c"; ctx.font = "1000 " + Math.round(r * 1.15) + "px Nunito, system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(l.ch, x, y + r * 0.08); }
  }
  function pastille(x, y, t, coul) { ctx.font = "900 12px Nunito, sans-serif"; const w = ctx.measureText(t).width + 12; ctx.fillStyle = coul; arrondi(ctx, x - w / 2, y - 9, w, 18, 9); ctx.fill(); ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(t, x, y + 0.5); }
  function dessine(now) {
    if (FOND) ctx.drawImage(FOND, 0, 0, ZW, ZH); else ctx.clearRect(0, 0, ZW, ZH);
    const att = G.mot ? G.mot.w[G.k] : ""; for (const l of G.lettres) orbe(l, now, att);
    if (G.duel && DUEL && DUEL.autre && DUEL.autre.corps && DUEL.autre.corps.length) {   // adversaire : en transparence, sans collision
      const o = DUEL.autre; dessineSerpent(o, 0.35); ctx.save(); ctx.globalAlpha = 0.8; pastille(X(o.x), Y(o.y) - R * S * 3, o.name, "#8b5cf6"); ctx.restore();
    }
    for (const r of G.robots) if (r.vivant) { dessineSerpent(r, r.invul > 0 ? 0.5 : 1); ctx.save(); ctx.globalAlpha = 0.85; pastille(X(r.x), Y(r.y) - R * S * 3, r.nom + " · IA", r.peau[2]); ctx.restore(); }
    let regard = null; const prochaine = G.lettres.find(l => l.ch === att); if (prochaine) regard = Math.atan2(prochaine.y - G.moi.y, prochaine.x - G.moi.x);
    dessineSerpent(G.moi, G.moi.invul > 0 ? 0.55 : 1, regard);
    for (const p of G.part) { ctx.globalAlpha = Math.max(0, p.v); ctx.fillStyle = p.coul; ctx.beginPath(); ctx.arc(X(p.x), Y(p.y), p.r * S, 0, 6.283); ctx.fill(); } ctx.globalAlpha = 1;
    for (const f of G.effets) { ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, f.v * 1.5)); ctx.fillStyle = f.coul; ctx.font = "1000 18px Nunito, sans-serif"; ctx.textAlign = "center"; ctx.shadowColor = "rgba(20,8,40,.7)"; ctx.shadowBlur = 4; ctx.fillText(f.t, X(f.x), Y(f.y)); ctx.restore(); }
  }

  // ---------- duel ----------
  function peintAdv() {
    if (!DUEL || !G) return; const o = DUEL.autre;
    $("#advMoi").style.width = Math.min(100, G.nbMots / BUT * 100) + "%"; $("#advMoiN").textContent = "Toi " + G.nbMots + "/" + BUT;
    $("#advLui").style.width = o ? Math.min(100, o.m / BUT * 100) + "%" : "0"; $("#advLuiN").textContent = o ? o.name + " " + o.m + "/" + BUT + (o.out ? " (éliminé)" : "") : "…";
  }
  async function envoie() {
    if (!DUEL) return;
    const pts = G ? G.moi.corps.filter((_, i) => i % 3 === 0).slice(0, 40).map(p => [Math.round(p[0] * 10), Math.round(p[1] * 10)]) : [];
    try { recoit(await A.api("snk", { op: "etat", code: DUEL.code, s: pts, a: G ? Math.round(G.moi.a * 100) : 0, m: G ? G.nbMots : 0, v: G ? G.vies : 3, fin: !!(G && G.fini) })); } catch (e) {}
  }
  // le corps reçu (1 point sur 3) est complété pour un dessin continu
  function densifie(c) { const out = []; for (let i = 0; i < c.length; i++) { out.push(c[i]); if (i + 1 < c.length) for (const t of [1 / 3, 2 / 3]) out.push([c[i][0] + (c[i + 1][0] - c[i][0]) * t, c[i][1] + (c[i + 1][1] - c[i][1]) * t]); } return out; }
  function recoit(r) {
    if (!r || !r.joueurs) return; DUEL.decal = (r.now || Date.now()) - Date.now(); DUEL.depart = r.depart; DUEL.code = r.code;
    const o = r.joueurs.find((j, i) => i !== r.moi);
    if (o) { const corps = (o.s || []).map(p => [p[0] / 10, p[1] / 10]), h = corps[0] || [0, 0]; DUEL.autre = { name: o.name, m: o.m, out: o.out, corps: corps.length ? densifie(corps) : [], x: h[0], y: h[1], a: (o.a || 0) / 100, r: R, peau: PEAUX.autre }; }
    peintAdv();
    if (r.gagnant && G && !DUEL.clos) {
      DUEL.clos = true; G.fini = true; clearInterval(pollT);
      const moi = r.joueurs[r.moi], gagne = r.gagnant === moi.name, egal = r.gagnant === "=";
      A.SON[gagne ? "mot" : "faux"]();
      setTimeout(() => A.fin(G.score, (egal ? "Égalité" : gagne ? "Tu remportes le duel (+10 pts de bonus)" : r.gagnant + " remporte le duel") + " · " + G.nbMots + " mot" + (G.nbMots > 1 ? "s" : "") + " contre " + (o ? o.m : 0), egal ? "Égalité" + A.N + "!" : gagne ? "Victoire" + A.N + "!" : "Perdu de peu" + A.N + "!"), 700);
    }
  }
  function lanceDuel(r) {
    DUEL = { code: r.code, niv: r.niv, decal: (r.now || Date.now()) - Date.now(), depart: r.depart, autre: null, clos: false };
    A.ferme(); A.lance(r.niv, { seed: r.seed, duel: true }); peintAdv();
    clearInterval(pollT); pollT = setInterval(envoie, 250);
  }
  async function attend(r) {
    A.ouvre("attente"); $("#attCode").textContent = r.code; $("#attPrive").hidden = !r.prive;
    const lien = location.origin + "/serpent#duel/" + r.code; $("#attLien").textContent = lien.replace(/^https?:\/\//, "");
    $("#attPartage").onclick = () => { const t = "Viens me défier au Serpent des mots sur Motipop" + A.N + "! " + lien; if (navigator.share) navigator.share({ text: t }).catch(() => {}); else { try { navigator.clipboard.writeText(t); } catch (e) {} $("#attPartage").textContent = "Lien copié ✓"; } };
    let fini = false; $("#attX").onclick = () => { fini = true; A.api("snk", { op: "quit", code: r.code }).catch(() => {}); A.ouvre("debut"); };
    while (!fini) {
      let e; try { e = await A.api("snk", { op: "etat", code: r.code, s: [], m: 0, v: 3 }); } catch (x) { await new Promise(z => setTimeout(z, 1500)); continue; }
      if (e.joueurs && e.joueurs.length >= 2 && e.depart) { lanceDuel(e); return; }
      await new Promise(z => setTimeout(z, 1000));
    }
  }
  async function duel(op, extra) {
    if (!A.moi()) { $("#duelErr").textContent = "Crée d'abord ton pseudo dans l'appli (Profil) pour défier quelqu'un."; return; }
    const niv = A.LS.get("mp-act-niv-serpent") || "facile";
    try { const r = await A.api("snk", Object.assign({ op, niv }, extra || {})); if (r.joueurs && r.joueurs.length >= 2) lanceDuel(r); else attend(r); }
    catch (e) { $("#duelErr").textContent = e.message; }
  }
  window.__sp = { etat: () => G, duel: () => DUEL, vise: (x, y) => { if (G) G.cible = x == null ? null : { x, y }; } };   // pour les tests automatiques
  A.init({
    cle: "serpent", nom: "Serpent des mots",
    regles: ["Lis la définition, puis <b>mange les lettres dans l'ordre</b> pour écrire le mot.", "<b>Pose le doigt</b> sur le plateau : le serpent va vers ton doigt. Ou utilise les boutons ↺ ↻, et <b>Turbo</b> pour accélérer.", "Mauvaise lettre, mur ou tête contre un robot : une vie en moins. Si un robot se cogne contre toi : +3. 3 vies, 2 minutes.", "<b>En duel</b> : le serpent de ton adversaire passe en transparence. Le premier à 5 mots gagne."],
    niveaux: [["facile", "Facile"], ["normal", "Normal"], ["difficile", "Difficile"]],
    demarre,
  });
  const bD = document.createElement("button"); bD.type = "button"; bD.className = "btn"; bD.id = "defier"; bD.innerHTML = "👥 Défier un joueur";
  $("#niveaux").after(bD); bD.onclick = () => { $("#duelErr").textContent = ""; const n = A.LS.get("mp-act-niv-serpent") || "facile"; $("#dNiv").textContent = "Niveau : " + { facile: "Facile", normal: "Normal", difficile: "Difficile" }[n] + " (le dernier choisi)"; A.ouvre("duel"); };
  $("#dRapide").onclick = () => duel("cquick"); $("#dInvite").onclick = () => duel("cnew");
  $("#dRejoindre").onclick = () => { const c = $("#dCode").value.trim().toUpperCase(); if (!/^[A-Z]{4}$/.test(c)) { $("#duelErr").textContent = "Le code fait 4 lettres."; return; } duel("cjoin", { code: c }); };
  $("#dCode").oninput = e => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4); };
  $("#duelX").onclick = () => A.ouvre("debut");
  $("#autreNiv").addEventListener("click", () => { clearInterval(pollT); DUEL = null; });
  $("#rejouer").addEventListener("click", () => { clearInterval(pollT); DUEL = null; }, true);
  addEventListener("pagehide", () => { if (DUEL && !DUEL.clos) A.api("snk", { op: "quit", code: DUEL.code }).catch(() => {}); });
  const m = location.hash.match(/^#duel\/([A-Za-z]{4})$/); if (m) { history.replaceState(null, "", location.pathname); A.ouvre("duel"); $("#dCode").value = m[1].toUpperCase(); setTimeout(() => $("#dRejoindre").click(), 300); }
})();
