// 29/11 (v2) : Serpent des mots — mouvement continu (angle + vitesse, rayon de braquage, turbo), serpents-robots à capteurs
// (16 rayons + petit réseau de neurones entraîné par neuroévolution : serpent_ia.js / serpent_ia_poids.json), rendu Canvas 2D
// (orbes lumineux, rayures, traînée du turbo, particules).
// 05/12 (refonte) : chaque mot est ANNONCÉ avant de jouer (définition + mot en tuiles, chrono arrêté) ; la lettre à manger
// brille en jaune, une flèche guide la tête (Facile, Normal) ; le serpent porte les lettres mangées et avale avec une bosse.
// But : écrire le plus de mots possible en 2 minutes en mangeant leurs lettres dans l'ordre.
// Mauvaise lettre, mur, ou tête contre le corps d'un robot : une vie en moins. Un robot qui heurte ton corps explose (+3).
// Duel : mêmes mots et mêmes lettres pour les deux joueurs (sans robots) ; le serpent de l'autre passe en transparence ;
// le premier à 5 mots gagne (+10 pts).
(() => {
  "use strict";
  const $ = s => document.querySelector(s), A = window.ACT, M = window.MG_MOTS || {}, IA = window.SERPENT_IA, POIDS = window.SERPENT_POIDS;
  const W = 100, H = 110, R = 2.2, ESP = 1.4, ROrbe = 3.8, DUREE = 120, BUT = 5, DUREE_DUEL = 150, CACHE_S = 5, CACHE_MAX = 2, CACHE_RECH = 15;
  const NIV = {
    facile: { src: ["facile"], min: 4, max: 6, v: 14, vir: 3.4, pieges: 2, tout: false, robots: 1, doux: true, fleche: true },
    normal: { src: ["facile", "normal"], min: 4, max: 7, v: 15, vir: 3.6, pieges: 3, tout: true, robots: 2, fleche: true },
    difficile: { src: ["normal", "difficile"], min: 5, max: 8, v: 17.5, vir: 3.9, pieges: 4, tout: true, robots: 3 },
  };
  const ABC = "ABCDEFGHIJLMNOPRSTUV";
  const PEAUX = { moi: ["#2ec4b6", "#7ee8dd", "#137d72"], autre: ["#8b5cf6", "#c4a8ff", "#5b2fb3"], robots: [["#ff6b6b", "#ffb0a8", "#b23a3a"], ["#ffa94d", "#ffd7a3", "#c4621a"], ["#e86fd0", "#ffb8ef", "#9c3489"]] };
  const NOMS_ROBOTS = ["Bip", "Zigzag", "Pixel"];
  const cv = $("#cv"), ctx = cv.getContext("2d"), zone = $("#zone");
  let S = 4, OX = 0, OY = 0, ZW = 0, ZH = 0, DPR = 1, FOND = null, G = null, raf = 0, DUEL = null, pollT = 0, last = 0;
  const reduit = matchMedia("(prefers-reduced-motion: reduce)").matches; let ORBES = {};
  const rng = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const arrondi = (c, x, y, w, h, r) => { c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); };
  // ---------- échelle et fond (dessiné une fois dans un canevas caché) ----------
  function taille() {
    const r = zone.getBoundingClientRect(); if (!r.width || !r.height) return; DPR = Math.min(1.75, devicePixelRatio || 1); ZW = r.width; ORBES = {}; ZH = r.height;
    S = Math.min(ZW / W, ZH / H); OX = (ZW - W * S) / 2; OY = Math.min(4, (ZH - H * S) / 2);   // 05/12 : plateau collé en haut, la place restante va au joystick
    cv.width = ZW * DPR; cv.height = ZH * DPR; cv.style.width = ZW + "px"; cv.style.height = ZH + "px"; ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    FOND = document.createElement("canvas"); FOND.width = cv.width; FOND.height = cv.height; const f = FOND.getContext("2d"); f.setTransform(DPR, 0, 0, DPR, 0, 0);
    const gr = f.createRadialGradient(ZW / 2, ZH * 0.45, 10, ZW / 2, ZH * 0.45, Math.max(ZW, ZH) * 0.75); gr.addColorStop(0, "#3d2163"); gr.addColorStop(1, "#1d0d33"); f.fillStyle = gr; arrondi(f, OX, OY, W * S, H * S, 16); f.fill();   // 05/12 : fond seulement sous le plateau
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
  // 05/12 : entrée des serpents — chacun sort d'un terrier : le corps est replié sur le point de départ et se déroule en avançant
  function serpent(x, y, a, long, peau, nom) { const s = { x, y, a, long, peau, nom, r: R, corps: [], vivant: true, turbo: 0, energie: 1, invul: 0, ox: x, oy: y, ne: performance.now() }; for (let i = 0; i < long; i++) s.corps.push([x - Math.cos(a) * Math.min(i, 2) * ESP * 0.3, y - Math.sin(a) * Math.min(i, 2) * ESP * 0.3]); return s; }
  function terrier(s, now) {
    const age = (now - (s.ne || 0)) / 1400; if (age >= 1 || age < 0) return; const x = X(s.ox), y = Y(s.oy), r = R * S * 2.1;
    ctx.save(); ctx.globalAlpha = 1 - age; ctx.fillStyle = "#12061f"; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.8, 0, 0, 6.283); ctx.fill();
    ctx.strokeStyle = s.peau[0]; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(x, y, r * (1 + age * 1.4), r * 0.8 * (1 + age * 1.4), 0, 0, 6.283); ctx.stroke(); ctx.restore();
  }
  function avance(s, virage, vit, dt) {
    s.a += virage * dt; s.dist = (s.dist || 0) + vit * dt; s.x += Math.cos(s.a) * vit * dt; s.y += Math.sin(s.a) * vit * dt;
    let t = s.corps[0]; while ((s.x - t[0]) ** 2 + (s.y - t[1]) ** 2 >= ESP * ESP) { const d = Math.hypot(s.x - t[0], s.y - t[1]); t = [t[0] + (s.x - t[0]) / d * ESP, t[1] + (s.y - t[1]) / d * ESP]; s.corps.unshift(t); }
    if (s.corps.length > s.long) s.corps.length = s.long;
  }
  const touche = (x, y, s, rr) => s.corps.some(p => (p[0] - x) ** 2 + (p[1] - y) ** 2 < rr * rr);
  // ---------- partie ----------
  function demarre(niv, opts) {
    const c = NIV[niv] || NIV.facile; $("#adv").hidden = !opts.duel; taille();
    const seed = opts.seed || Math.floor(Math.random() * 2 ** 31), R0 = rng(seed), L = liste(c);
    const mots = []; for (let i = 0; i < 60; i++) mots.push(L[Math.floor(R0() * L.length)]);
    G = { c, seed, mots, i: -1, vies: 3, score: 0, nbMots: 0, t: 0, fini: false, duel: !!opts.duel, pause: 0, effets: [], part: [], traits: [], vitesse: 0, cible: null, tourne: 0, boost: false, pasEncore: 0 };
    G.moi = serpent(W / 2, H * 0.78, -Math.PI / 2, 16, PEAUX.moi, ""); G.caches = CACHE_MAX; G.cacheRech = 0; G.cacheFin = 0; G.cacheSubi = 0; peintCache();
    G.robots = G.duel || !IA || !POIDS ? [] : Array.from({ length: c.robots }, (_, i) => robotNe(i));
    A.vies(3, 3); A.score(0); motSuivant(); last = performance.now();
    cancelAnimationFrame(raf); raf = requestAnimationFrame(boucle);
  }
  function robotNe(i) {
    const coins = [[12, 12, 0.8], [88, 12, 2.3], [12, H - 12, -0.8], [88, H - 12, -2.3]], k = coins[(i + Math.floor(Math.random() * 4)) % 4];
    const r = serpent(k[0], k[1], k[2], 26, PEAUX.robots[i % 3], NOMS_ROBOTS[i % 3]); r.id = i; r.invul = 1.5; return r;
  }
  function motSuivant() {
    G.i++; G.mot = G.mots[G.i % G.mots.length]; G.k = 0; G.lettres = [];
    G.R = rng(G.seed ^ Math.imul(G.i + 1, 2654435761));
    $("#def").textContent = G.mot.def || "Trouve le mot"; peintSlots(); annonce();
    const pieges = []; while (pieges.length < G.c.pieges) { const l = ABC[Math.floor(G.R() * ABC.length)]; if (!G.mot.w.includes(l) && !pieges.includes(l)) pieges.push(l); }
    if (G.c.tout) [...G.mot.w].forEach((ch, j) => pose(ch, "mot", j)); else pose(G.mot.w[0], "mot", 0);
    pieges.forEach(ch => pose(ch, "piege"));
  }
  function pose(ch, role, j, R2) {
    const R1 = R2 || G.R;
    for (let n = 0; n < 60; n++) {
      const x = 8 + R1() * (W - 16), y = 8 + R1() * (H - 16);
      if (Math.hypot(x - G.moi.x, y - G.moi.y) < 22 || G.lettres.some(l => Math.hypot(l.x - x, l.y - y) < 11) || touche(x, y, G.moi, ROrbe + 2)) continue;
      G.lettres.push({ x, y, ch, role, j, t: performance.now(), ph: R1() * 6 }); return;
    }
  }
  // le mot est connu : lettres mangées en turquoise, lettre à manger en jaune qui pulse, les suivantes en clair
  function peintSlots() { $("#slots").innerHTML = [...G.mot.w].map((ch, j) => '<span class="' + (j < G.k ? "ok" : j === G.k ? "suiv" : "avenir") + '">' + ch + "</span>").join(""); }
  // 05/12 : annonce du mot avant de jouer — définition + mot en tuiles ; chrono arrêté ; toucher la carte pour commencer tout de suite.
  // La toute première fois, une ligne d'aide montre le joystick.
  function annonce() {
    const a = $("#annonce"); if (!a || !G) return; const premier = A.LS.get("mp-sp-tuto") !== "1";
    a.innerHTML = '<div class="sp-carte"><small>Mot ' + (G.nbMots + 1) + (G.duel ? " · premier à " + BUT : "") + '</small><p class="sp-a-def">' + (G.mot.def || "") + '</p><div class="sp-a-mot">' + [...G.mot.w].map((ch, j) => '<span' + (j === 0 ? ' class="suiv"' : "") + ">" + ch + "</span>").join("") +
      '</div><p class="sp-a-aide">Mange les lettres <b>dans l\'ordre</b> : la prochaine <b>brille en jaune</b>.</p>' + (premier ? '<p class="sp-a-joy">' + (window.RT ? RT.icone("joy") : "") + 'Pousse le <b>joystick</b> pour diriger le serpent.</p>' : "") + '<button type="button" class="btn jaune" id="annGo">C\'est parti</button></div>';
    a.hidden = false; G.annonce = performance.now() + (premier ? 5200 : 2600); if (premier) A.LS.set("mp-sp-tuto", "1");
    $("#annGo").onclick = finAnnonce; a.onclick = e => { if (e.target === a) finAnnonce(); };
  }
  function finAnnonce() { if (!G) return; G.annonce = 0; const a = $("#annonce"); if (a) a.hidden = true; last = performance.now(); }
  function message(t) { const m = $("#msg"); m.textContent = t; m.classList.remove("on"); void m.offsetWidth; m.classList.add("on"); }
  function texte(x, y, t, coul) { G.effets.push({ x, y, t, coul, v: 1 }); }
  function eclats(x, y, coul, n, vit) { if (reduit) n = Math.min(n, 4); for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = (vit || 30) * (0.4 + Math.random()); G.part.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 0.5 + Math.random() * 1.1, coul, v: 1 }); } }
  function perdVie(t) {
    G.vies--; A.vies(G.vies, 3); A.SON.faux(); A.vibre(150); message(t); eclats(G.moi.x, G.moi.y, "#2ec4b6", 22, 40);
    if (G.vies <= 0) return termine();
    let px = W / 2, py = H * 0.78, best = -1;   // on réapparaît là où les robots sont le plus loin
    for (const [cx, cy] of [[W / 2, H * 0.78], [W / 2, H * 0.22], [W * 0.25, H / 2], [W * 0.75, H / 2]]) { let d = 1e9; for (const r of G.robots) if (r.vivant) for (const p of r.corps) d = Math.min(d, Math.hypot(p[0] - cx, p[1] - cy)); if (d > best) { best = d; px = cx; py = cy; } }
    G.moi = serpent(px, py, py > H / 2 ? -Math.PI / 2 : Math.PI / 2, Math.max(16, G.moi.long - 6), PEAUX.moi, ""); G.moi.invul = 2.5; G.cible = null; G.pause = G.t + 0.7;
  }
  function mange(l, idx) {
    const att = G.mot.w[G.k];
    if (l.ch === att) {
      G.lettres.splice(idx, 1); G.k++; G.score++; A.score(G.score); A.SON.bon(); G.moi.long = Math.min(90, G.moi.long + 4); G.moi.gulp = 1; peintSlots(); texte(l.x, l.y - 4, "+1", "#ffd23f"); eclats(l.x, l.y, "#ffd23f", 14, 28);
      if (G.k >= G.mot.w.length) {
        const bonus = G.mot.w.length * 2; G.score += bonus; G.nbMots++; A.score(G.score); A.SON.mot(); message("Bravo" + A.N + "! " + G.mot.w + " +" + bonus); eclats(G.moi.x, G.moi.y, "#ffd23f", 30, 45);
        if (G.duel) envoie(); if (G.duel && G.nbMots >= BUT) { G.pause = Infinity; return; }
        G.pause = G.t + 0.6; G.lettres = []; setTimeout(() => { if (G && !G.fini) motSuivant(); }, 550);
      } else if (!G.c.tout) pose(G.mot.w[G.k], "mot", G.k);
    } else if (l.role === "piege") { G.lettres.splice(idx, 1); eclats(l.x, l.y, "#ff8f8f", 12, 25); G.moi.long = Math.max(16, G.moi.long - 4); perdVie("Mauvaise lettre" + A.N + "!"); }
    else if (G.t > G.pasEncore) { G.pasEncore = G.t + 1.5; texte(l.x, l.y - 5, "Pas encore" + A.N + "!", "#e2d3f2"); A.SON.coupe(); }
  }
  function vent(me, dt) {
    G.ventA = (G.ventA || 0) + dt * 26 * me.turbo;
    while (G.ventA >= 1) {
      G.ventA--; const ca = Math.cos(me.a), sa = Math.sin(me.a), lat = (Math.random() * 2 - 1) * 9, av = 2 + Math.random() * 14;
      G.traits.push({ x: me.x + ca * av - sa * lat, y: me.y + sa * av + ca * lat, a: me.a, l: 4 + Math.random() * 6, v: 1, k: me.turbo });
    }
  }
  function termine() {
    if (G.fini) return; G.fini = true;
    if (G.duel) { envoie(); return; }
    setTimeout(() => A.fin(G.score, G.nbMots + " mot" + (G.nbMots > 1 ? "s" : "") + " écrit" + (G.nbMots > 1 ? "s" : "")), 900);
  }
  // ---------- commandes : joystick (direction absolue : à gauche = vers la gauche de l'écran), doigt sur le plateau,
  // Turbo, « Cacher », clavier (flèches = directions absolues, espace = turbo, L ou C = cacher) ----------
  const versArene = e => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left - OX) / S, y: (e.clientY - r.top - OY) / S }; };
  cv.addEventListener("pointerdown", e => { e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (x) {} if (G) G.cible = versArene(e); });
  cv.addEventListener("pointermove", e => { if (G && G.cible) G.cible = versArene(e); });
  const lache = () => { if (G) G.cible = null; }; cv.addEventListener("pointerup", lache); cv.addEventListener("pointercancel", lache);
  const joy = $("#joy"), bouton = $("#joyB"); let joyId = null;
  // joystick à deux anneaux (comme les jeux mobiles) : dans le disque central, on dirige ; en poussant le pouce jusque dans
  // l'anneau extérieur doré, on dirige ET on déclenche le turbo
  function joyBouge(e) {
    // 29/11 (retour de Juvenal) : grand disque de direction, turbo seulement tout au bord (fine bande), avec un petit écart
    // entre l'entrée et la sortie du turbo pour qu'il ne s'allume pas par mégarde
    const r = joy.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, dx = e.clientX - cx, dy = e.clientY - cy, d = Math.hypot(dx, dy);
    const turbo = joy.classList.contains("turbo") ? d > r.width * 0.435 : d > r.width * 0.46, max = r.width * (turbo ? 0.44 : 0.31), k = d > max ? max / d : 1;   // 05/12 : disque lent agrandi, bande turbo affinée
    bouton.style.transform = "translate(" + dx * k + "px," + dy * k + "px)";
    joy.classList.toggle("turbo", turbo);
    if (G) { if (d > 10) { G.dirCible = Math.atan2(dy, dx); G.cible = null; } G.boostJoy = turbo; }
  }
  joy.addEventListener("pointerdown", e => { e.preventDefault(); joyId = e.pointerId; try { joy.setPointerCapture(e.pointerId); } catch (x) {} joy.classList.add("on"); joyBouge(e); });
  joy.addEventListener("pointermove", e => { if (e.pointerId === joyId) joyBouge(e); });
  const joyFin = e => { if (e.pointerId !== joyId) return; joyId = null; joy.classList.remove("on", "turbo"); bouton.style.transform = ""; if (G) { G.dirCible = null; G.boostJoy = false; } };
  joy.addEventListener("pointerup", joyFin); joy.addEventListener("pointercancel", joyFin);
  const tient = (el, on, off) => { el.addEventListener("pointerdown", e => { e.preventDefault(); on(); }); for (const ev of ["pointerup", "pointerleave", "pointercancel"]) el.addEventListener(ev, off); };
  $("#bC").addEventListener("pointerdown", e => { e.preventDefault(); cacheLettre(); });
  const TOUCHES = new Set(), VECT = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
  function dirClavier() { let x = 0, y = 0; for (const k of TOUCHES) { x += VECT[k][0]; y += VECT[k][1]; } if (G) G.dirCible = x || y ? Math.atan2(y, x) : null; }
  addEventListener("keydown", e => { if (!G) return; if (VECT[e.key]) { TOUCHES.add(e.key); dirClavier(); } else if (e.key === " ") G.boost = true; else if ("lLcC".includes(e.key)) cacheLettre(); else return; e.preventDefault(); });
  addEventListener("keyup", e => { if (!G) return; if (VECT[e.key]) { TOUCHES.delete(e.key); dirClavier(); } if (e.key === " ") G.boost = false; });
  // « Cacher » : 2 fois par partie, 15 s de recharge. Duel : la prochaine lettre de l'adversaire disparaît 5 s de son plateau.
  // Seul : tes lettres deviennent invisibles pour les robots pendant 5 s (ils ne peuvent plus les chiper).
  function cacheLettre() {
    if (!G || G.fini || G.caches <= 0 || G.t < G.cacheRech) return;
    G.caches--; G.cacheRech = G.t + CACHE_RECH; G.cacheFin = G.t + CACHE_S; A.SON.coupe(); peintCache();
    if (G.duel && DUEL) { A.api("snk", { op: "cache", code: DUEL.code }).catch(() => {}); message("Lettre cachée à " + (DUEL.autre ? DUEL.autre.name : "ton adversaire") + " (5 s)"); }
    else message("Tes lettres sont invisibles pour les robots (5 s)");
  }
  function peintCache() {
    const b = $("#bC"); if (!b || !G) return; const rech = Math.max(0, G.cacheRech - G.t);
    b.querySelector("em").textContent = "×" + G.caches; b.disabled = G.caches <= 0 || rech > 0;
    b.style.setProperty("--p", G.caches > 0 && rech > 0 ? (1 - rech / CACHE_RECH) * 360 + "deg" : "360deg");
  }
  // ---------- simulation ----------
  const CAPT = IA ? new Float32Array(IA.ENT) : null;
  function etape(dt) {
    const me = G.moi, c = G.c;
    // virage vers la direction voulue (doigt sur le plateau, joystick ou flèches), au plus le rayon de braquage
    const but = G.cible ? Math.atan2(G.cible.y - me.y, G.cible.x - me.x) : G.dirCible; let vir = 0;
    if (but != null) { let d = but - me.a; d = Math.atan2(Math.sin(d), Math.cos(d)); vir = Math.max(-c.vir, Math.min(c.vir, d * 7)); }
    const tb = (G.boost || G.boostJoy) && me.energie > 0.02; me.energie = Math.max(0, Math.min(1, me.energie + (tb ? -0.42 : 0.16) * dt));
    if (tb && !G.tbAvant) A.SON.turbo(); G.tbAvant = tb;
    me.vk = (me.vk || 1) + ((tb ? 1.75 : 1) - (me.vk || 1)) * Math.min(1, dt * (tb ? 6 : 4));   // accélère et ralentit en douceur
    me.turbo = Math.max(0, Math.min(1, (me.vk - 1) / 0.75));   // intensité de l'effet de vitesse (0 → 1)
    avance(me, vir, c.v * me.vk, dt); me.invul = Math.max(0, me.invul - dt); if (me.gulp > 0) me.gulp = Math.max(0, me.gulp - dt * 1.8);
    if (me.turbo > 0.05) vent(me, dt);
    if (Math.abs(me.energie - (G.jaugeVue || 0)) > 0.02) { G.jaugeVue = me.energie; joy.style.setProperty("--e", (me.energie * 360).toFixed(0) + "deg"); }
    if (me.x < R || me.y < R || me.x > W - R || me.y > H - R) { if (me.invul > 0) { me.x = Math.max(R, Math.min(W - R, me.x)); me.y = Math.max(R, Math.min(H - R, me.y)); me.a += Math.PI; } else return perdVie("Aïe, le mur" + A.N + "!"); }
    for (const r of G.robots) if (r.vivant && me.invul <= 0 && r.invul <= 0 && touche(me.x, me.y, r, R * 1.8)) {
      if (c.doux) { me.a += Math.PI; me.invul = 0.8; G.cible = null; if (G.t > G.pasEncore) { G.pasEncore = G.t + 1.5; texte(me.x, me.y - 5, r.nom + " te bloque" + A.N + "!", "#ffb0a8"); A.SON.coupe(); } break; }
      return perdVie(r.nom + " t'a bloqué" + A.N + "!");
    }
    const subi = G.duel && G.t < G.cacheSubi, att0 = G.mot.w[G.k];
    for (let i = G.lettres.length - 1; i >= 0; i--) { const l = G.lettres[i]; if (subi && l.ch === att0) continue; if ((l.x - me.x) ** 2 + (l.y - me.y) ** 2 < (ROrbe + R) ** 2) { mange(l, i); if (G.fini || G.moi !== me) return; break; } }
    const cachees = G.t < G.cacheFin && !G.duel, monde = { W, H, serpents: [me, ...G.robots], lettres: cachees ? [] : G.lettres };   // robots : capteurs → cerveau → virage / turbo
    for (const r of G.robots) {
      if (!r.vivant) { r.mort -= dt; if (r.mort <= 0) Object.assign(r, robotNe(r.id)); continue; }
      const d = IA.pense(POIDS, IA.capteurs(r, monde, CAPT)), rt = d.turbo > 0.5 && r.energie > 0.05;
      r.energie = Math.max(0, Math.min(1, r.energie + (rt ? -0.45 : 0.16) * dt)); r.vk = (r.vk || 1) + ((rt ? 1.5 : 1) - (r.vk || 1)) * Math.min(1, dt * 5); r.turbo = Math.max(0, Math.min(1, (r.vk - 1) / 0.5));
      avance(r, d.virage * c.vir, c.v * 0.88 * r.vk, dt); r.invul = Math.max(0, r.invul - dt);
      let mort = r.x < R || r.y < R || r.x > W - R || r.y > H - R, parMoi = false;
      if (!mort && r.invul <= 0) { if (me.invul <= 0 && touche(r.x, r.y, me, R * 1.8)) mort = parMoi = true; else for (const o of G.robots) if (o !== r && o.vivant && touche(r.x, r.y, o, R * 1.8)) { mort = true; break; } }
      if (mort) {
        r.vivant = false; r.mort = 2.5; eclats(r.x, r.y, r.peau[0], 26, 40); for (let k = 0; k < r.corps.length; k += 3) eclats(r.corps[k][0], r.corps[k][1], r.peau[1], 1, 10);
        if (parMoi) { G.score += 3; A.score(G.score); texte(r.x, r.y - 4, "+3", "#5ee0a0"); message("Bien joué" + A.N + "! " + r.nom + " s'est cogné"); A.SON.bon(); }
        continue;
      }
      // un robot peut chiper une lettre (une fois sur trois) : elle réapparaît ailleurs ; sinon il glisse dessous
      for (let i = G.lettres.length - 1; i >= 0; i--) { const l = G.lettres[i]; if (l && !cachees && (l.x - r.x) ** 2 + (l.y - r.y) ** 2 < (ROrbe + R) ** 2) { if (l.passe === r.id) continue; l.passe = r.id; if (Math.random() > 0.33) continue; G.lettres.splice(i, 1); eclats(l.x, l.y, "#fff3df", 8, 20); texte(l.x, l.y - 4, "Chipée" + A.N + "!", "#ffb0a8"); pose(l.ch, l.role, l.j, Math.random); } }
    }
  }
  function boucle(now) {
    if (!G) return; const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!G.fini && A.en() && !A.fige()) {
      const attente = G.duel && DUEL && DUEL.depart && Date.now() + DUEL.decal < DUEL.depart;
      if (attente) { if ($("#decompte").hidden && window.BRUIT && localStorage.getItem("mp-act-muet") !== "1") BRUIT.play("depart", .8); $("#decompte").hidden = false; $("#decompte").textContent = Math.ceil((DUEL.depart - Date.now() - DUEL.decal) / 1000); }
      else if (G.annonce) { if (now > G.annonce) finAnnonce(); }
      else {
        $("#decompte").hidden = true; G.t += dt;
        const lim = G.duel ? DUREE_DUEL : DUREE, reste = Math.max(0, lim - G.t);
        if (now - (G.domT || 0) > 100) { G.domT = now; $("#temps").style.transform = "scaleX(" + (reste / lim).toFixed(3) + ")"; $("#temps").classList.toggle("urge", reste < 15); peintCache(); if (reste < 15 && !G.tictac) { G.tictac = 1; A.SON.tictac(); } if (reste < 5 && G.tictac === 1) { G.tictac = 2; A.SON.tictac(); } }
        if (reste <= 0) termine(); else if (G.t >= G.pause) { const n = Math.ceil(dt / 0.02); for (let i = 0; i < n && !G.fini; i++) etape(dt / n); }
      }
    }
    for (const p of G.part) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.92; p.vy *= 0.92; p.v -= dt * 1.4; } G.part = G.part.filter(p => p.v > 0);
    for (const f of G.effets) { f.y -= 6 * dt; f.v -= dt * 0.9; } G.effets = G.effets.filter(f => f.v > 0);
    for (const t of G.traits) { t.x -= Math.cos(t.a) * 38 * dt; t.y -= Math.sin(t.a) * 38 * dt; t.v -= dt * 3.2; } G.traits = G.traits.filter(t => t.v > 0);
    G.vitesse += ((G.moi.turbo || 0) - G.vitesse) * Math.min(1, dt * 5); G.horloge = (G.horloge || 0) + dt;
    dessine(now); raf = requestAnimationFrame(boucle);
  }
  // ---------- rendu (fluidité : corps tracé d'un seul trait le long du chemin, queue qui glisse sans à-coups,
  // rayures en pointillés qui suivent le corps, orbes pré-dessinés une fois, aucune ombre floue par image) ----------
  function chemin(s) {   // points de la tête à la queue, coupés à la longueur exacte du serpent
    const P = [[s.x, s.y]], L = (s.long - 1) * ESP; let tot = 0, prev = P[0];
    for (const p of s.corps) { const d = Math.hypot(p[0] - prev[0], p[1] - prev[1]); if (tot + d >= L) { const k = (L - tot) / (d || 1); P.push([prev[0] + (p[0] - prev[0]) * k, prev[1] + (p[1] - prev[1]) * k]); return P; } tot += d; P.push(p); prev = p; }
    return P;
  }
  function trace(P) { ctx.beginPath(); ctx.moveTo(X(P[0][0]), Y(P[0][1])); for (let i = 1; i < P.length; i++) ctx.lineTo(X(P[i][0]), Y(P[i][1])); }
  function dessineSerpent(s, alpha, regard, porte, vise) {
    if (!s.corps || !s.corps.length) return; const P = chemin(s), w = s.r * S * 2; ctx.save(); ctx.globalAlpha = alpha; ctx.lineJoin = "round"; ctx.lineCap = "round";
    const tk = s.turbo || 0;
    if (tk > 0.03) {   // images rémanentes : le corps laisse deux traînées décalées vers l'arrière, d'autant plus nettes que ça va vite
      const ca = Math.cos(s.a), sa = Math.sin(s.a);
      for (const [dec, al] of [[3.2, 0.16], [1.6, 0.26]]) { ctx.save(); ctx.translate(-ca * dec * S * tk, -sa * dec * S * tk); trace(P); ctx.strokeStyle = s.peau[1]; ctx.globalAlpha = alpha * al * tk; ctx.lineWidth = w * (1 + 0.25 * tk); ctx.stroke(); ctx.restore(); }
      const hx0 = X(s.x), hy0 = Y(s.y), g = ctx.createRadialGradient(hx0, hy0, 0, hx0, hy0, w * 3.2); g.addColorStop(0, "rgba(255,226,122," + 0.45 * tk + ")"); g.addColorStop(1, "rgba(255,226,122,0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(hx0, hy0, w * 3.2, 0, 6.283); ctx.fill();
    }
    trace(P);
    ctx.strokeStyle = s.peau[2]; ctx.lineWidth = w * 1.22; ctx.stroke();
    ctx.strokeStyle = s.peau[0]; ctx.lineWidth = w; ctx.stroke();
    ctx.setLineDash([ESP * S * 0.5, ESP * S * 2.7]); ctx.lineDashOffset = -(s.dist || 0) * S; ctx.strokeStyle = s.peau[1]; ctx.lineWidth = w * 0.55; ctx.stroke(); ctx.setLineDash([]);
    const q = P[P.length - 1]; ctx.fillStyle = s.peau[0]; ctx.beginPath(); ctx.arc(X(q[0]), Y(q[1]), w * 0.42, 0, 6.283); ctx.fill();
    const aLong = k => { let reste = k, i = 1; for (; i < P.length; i++) { const d = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); if (reste <= d) { const u = reste / (d || 1); return [P[i - 1][0] + (P[i][0] - P[i - 1][0]) * u, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * u]; } reste -= d; } return null; };
    if (s.gulp > 0) { const p = aLong((1 - s.gulp) * (s.long - 1) * ESP * 0.6); if (p) { ctx.fillStyle = s.peau[1]; ctx.beginPath(); ctx.arc(X(p[0]), Y(p[1]), w * (0.62 + 0.18 * s.gulp), 0, 6.283); ctx.fill(); } }
    if (porte) [...porte].reverse().forEach((ch, i) => {   // les lettres déjà mangées voyagent sur le dos du serpent (la plus récente près de la tête)
      const p = aLong(5.6 + i * 3.4); if (!p) return; const x = X(p[0]), y = Y(p[1]), r2 = w * 0.48;
      ctx.fillStyle = "#fff3df"; ctx.beginPath(); ctx.arc(x, y, r2, 0, 6.283); ctx.fill(); ctx.fillStyle = s.peau[2]; ctx.font = "1000 " + Math.round(r2 * 1.25) + "px Nunito, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(ch, x, y + 0.5);
    });
    const hx = X(s.x), hy = Y(s.y), rr = s.r * S * 1.15;   // tête : reflet + yeux qui regardent la direction (ou la lettre visée)
    ctx.fillStyle = s.peau[2]; ctx.beginPath(); ctx.arc(hx, hy, rr * 1.12, 0, 6.283); ctx.fill(); ctx.fillStyle = s.peau[0]; ctx.beginPath(); ctx.arc(hx, hy, rr, 0, 6.283); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.beginPath(); ctx.ellipse(hx - rr * 0.25, hy - rr * 0.35, rr * 0.38, rr * 0.22, -0.5, 0, 6.283); ctx.fill();
    const ra = regard != null ? regard : s.a;
    if (vise && Math.hypot(vise.x - s.x, vise.y - s.y) < 13) {   // bouche qui s'ouvre quand la lettre visée est toute proche
      ctx.fillStyle = "#2a0f3d"; ctx.beginPath(); ctx.arc(hx + Math.cos(s.a) * rr * 0.62, hy + Math.sin(s.a) * rr * 0.62, rr * 0.34, s.a - 1.2, s.a + 1.2); ctx.closePath(); ctx.fill();
    }
    for (const sg of [-1, 1]) {
      const ex = hx + Math.cos(s.a + sg * 0.7) * rr * 0.55, ey = hy + Math.sin(s.a + sg * 0.7) * rr * 0.55;
      ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(ex, ey, rr * 0.36, 0, 6.283); ctx.fill();
      ctx.fillStyle = "#2a0f3d"; ctx.beginPath(); ctx.arc(ex + Math.cos(ra) * rr * 0.14, ey + Math.sin(ra) * rr * 0.14, rr * 0.19, 0, 6.283); ctx.fill();
    }
    ctx.restore();
  }
  function spriteOrbe(ch, surl, voile) {   // orbe dessiné une fois dans un petit canevas, puis simplement recopié
    const k = ch + (surl ? 1 : 0) + (voile ? "v" : ""); if (ORBES[k]) return ORBES[k];
    const r = ROrbe * S, t = Math.ceil(r * 4.4), c = document.createElement("canvas"); c.width = c.height = Math.ceil(t * DPR); const g = c.getContext("2d"); g.scale(DPR, DPR); const m = t / 2;
    const halo = surl ? "255,210,63" : "255,243,223", gr = g.createRadialGradient(m, m, r * 0.6, m, m, r * 2.1); gr.addColorStop(0, "rgba(" + halo + ",.45)"); gr.addColorStop(1, "rgba(" + halo + ",0)");
    g.fillStyle = gr; g.beginPath(); g.arc(m, m, r * 2.1, 0, 6.283); g.fill();
    g.fillStyle = surl ? "#c79a00" : "#e2b97a"; g.beginPath(); g.arc(m, m + r * 0.12, r, 0, 6.283); g.fill();
    g.fillStyle = surl ? "#ffd23f" : "#fff3df"; g.beginPath(); g.arc(m, m, r, 0, 6.283); g.fill();
    g.fillStyle = "rgba(255,255,255,.55)"; g.beginPath(); g.ellipse(m - r * 0.3, m - r * 0.42, r * 0.32, r * 0.16, -0.5, 0, 6.283); g.fill();
    g.fillStyle = "#3b1d5c"; g.font = "1000 " + Math.round(r * 1.15) + "px Nunito, system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(ch, m, m + r * 0.08);
    if (voile) { g.strokeStyle = "#8b5cf6"; g.lineWidth = 2; g.setLineDash([4, 4]); g.beginPath(); g.arc(m, m, r * 1.35, 0, 6.283); g.stroke(); }
    return (ORBES[k] = { c, t });
  }
  function orbe(l, now, att, voileRobots) {
    const vise = l.role === "mot" && l.ch === att, apparu = Math.max(0.01, Math.min(1, (now - l.t) / 300));
    const puls = reduit ? 1 : vise ? 1.12 + Math.sin(now / 170) * 0.1 : 1 + Math.sin(now / 380 + l.ph) * 0.04, k = apparu * puls;
    const sp = spriteOrbe(l.ch, vise, voileRobots), t = sp.t * k;
    if (!vise) ctx.globalAlpha = 0.72; ctx.drawImage(sp.c, X(l.x) - t / 2, Y(l.y) - t / 2, t, t); ctx.globalAlpha = 1;
  }
  // 05/12 : petite flèche dorée devant la tête, vers la lettre à manger (Facile et Normal), quand elle est encore loin
  function fleche(me, cible, now) {
    const d = Math.hypot(cible.x - me.x, cible.y - me.y); if (d < 16) return; const a = Math.atan2(cible.y - me.y, cible.x - me.x), r = (R * 3.4 + (reduit ? 0 : Math.sin(now / 200) * 0.6)) * S;
    const x = X(me.x) + Math.cos(a) * r, y = Y(me.y) + Math.sin(a) * r, t = S * 1.6;
    ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.fillStyle = "#ffd23f"; ctx.strokeStyle = "#2b1442"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(t, 0); ctx.lineTo(-t * 0.7, -t * 0.8); ctx.lineTo(-t * 0.3, 0); ctx.lineTo(-t * 0.7, t * 0.8); ctx.closePath(); ctx.stroke(); ctx.fill(); ctx.restore();
  }
  function brume(l, now) {   // lettre cachée par l'adversaire : une brume violette et un « ? »
    const x = X(l.x), y = Y(l.y), r = ROrbe * S * (1 + Math.sin(now / 200) * 0.05);
    ctx.fillStyle = "rgba(139,92,246,.35)"; ctx.beginPath(); ctx.arc(x, y, r * 1.2, 0, 6.283); ctx.fill();
    ctx.fillStyle = "rgba(255,243,223,.75)"; ctx.font = "1000 " + Math.round(r) + "px Nunito, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("?", x, y);
  }
  // lignes de vitesse « manga » : 26 traits fixes en angle qui filent des bords vers le centre en continu, plus un léger voile doré
  const LIGNES = Array.from({ length: 26 }, (_, i) => ({ a: i / 26 * 6.283 + Math.sin(i * 7.3) * 0.08, ph: (i * 0.37) % 1, l: 0.16 + ((i * 13) % 7) / 50 }));
  function lignesBord(k) {
    const cx = ZW / 2, cy = ZH / 2, R = Math.hypot(ZW, ZH) / 2, h = G.horloge;
    const v = ctx.createRadialGradient(cx, cy, R * 0.45, cx, cy, R); v.addColorStop(0, "rgba(255,210,63,0)"); v.addColorStop(1, "rgba(255,210,63," + 0.16 * k + ")");
    ctx.fillStyle = v; ctx.fillRect(0, 0, ZW, ZH);
    ctx.strokeStyle = "#fff3df"; ctx.lineCap = "round";
    for (const L of LIGNES) {
      const p = (h * 1.6 + L.ph) % 1, r1 = R * (1.02 - p * 0.42), r2 = r1 - R * L.l, ca = Math.cos(L.a), sa = Math.sin(L.a);
      ctx.globalAlpha = k * 0.4 * Math.sin(p * Math.PI); ctx.lineWidth = 2 + 2 * (1 - p);
      ctx.beginPath(); ctx.moveTo(cx + ca * r1, cy + sa * r1); ctx.lineTo(cx + ca * r2, cy + sa * r2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  function pastille(x, y, t, coul) { ctx.font = "900 12px Nunito, sans-serif"; const w = ctx.measureText(t).width + 12; ctx.fillStyle = coul; arrondi(ctx, x - w / 2, y - 9, w, 18, 9); ctx.fill(); ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(t, x, y + 0.5); }
  function dessine(now) {
    if (FOND) ctx.drawImage(FOND, 0, 0, ZW, ZH); else ctx.clearRect(0, 0, ZW, ZH);
    const att = G.mot ? G.mot.w[G.k] : "", subi = G.duel && G.t < G.cacheSubi, voile = !G.duel && G.t < G.cacheFin;
    for (const l of G.lettres) { if (subi && l.ch === att) brume(l, now); else orbe(l, now, att, voile); }
    if (G.duel && DUEL && DUEL.autre && DUEL.autre.cible && DUEL.autre.cible.length) {   // adversaire : en transparence, sans collision
      const o = DUEL.autre, k = Math.min(1, (performance.now() - o.t) / 250);   // glissement doux entre deux nouvelles (toutes les 250 ms)
      o.corps = o.depuis && o.depuis.length === o.cible.length ? o.cible.map((p, i) => [o.depuis[i][0] + (p[0] - o.depuis[i][0]) * k, o.depuis[i][1] + (p[1] - o.depuis[i][1]) * k]) : o.cible;
      if (o.corps.length) { o.x = o.corps[0][0]; o.y = o.corps[0][1]; }
      dessineSerpent(o, 0.35); ctx.save(); ctx.globalAlpha = 0.8; pastille(X(o.x), Y(o.y) - R * S * 3, o.name, "#8b5cf6"); ctx.restore();
    }
    terrier(G.moi, now); for (const r of G.robots) if (r.vivant) terrier(r, now);
    for (const r of G.robots) if (r.vivant) { dessineSerpent(r, r.invul > 0 ? 0.5 : 1); ctx.save(); ctx.globalAlpha = 0.75; pastille(X(r.x), Y(r.y) - R * S * 2.6, r.nom, r.peau[2]); ctx.restore(); }
    let regard = null; const prochaine = G.lettres.find(l => l.role === "mot" && l.ch === att); if (prochaine) regard = Math.atan2(prochaine.y - G.moi.y, prochaine.x - G.moi.x);
    dessineSerpent(G.moi, G.moi.invul > 0 ? 0.55 : 1, regard, G.mot ? G.mot.w.slice(0, G.k) : "", prochaine);
    if (prochaine && G.c.fleche && !G.annonce) fleche(G.moi, prochaine, now);
    if (G.traits.length) {
      ctx.lineCap = "round"; ctx.strokeStyle = "#fff3df";
      for (const t of G.traits) { const ca = Math.cos(t.a), sa = Math.sin(t.a), l = t.l * t.k; ctx.globalAlpha = Math.min(1, t.v) * 0.55 * t.k; ctx.lineWidth = 1.6 + 1.6 * t.v; ctx.beginPath(); ctx.moveTo(X(t.x), Y(t.y)); ctx.lineTo(X(t.x - ca * l), Y(t.y - sa * l)); ctx.stroke(); }
      ctx.globalAlpha = 1;
    }
    if (G.vitesse > 0.02) lignesBord(G.vitesse);
    for (const p of G.part) { ctx.globalAlpha = Math.max(0, p.v); ctx.fillStyle = p.coul; ctx.beginPath(); ctx.arc(X(p.x), Y(p.y), p.r * S, 0, 6.283); ctx.fill(); } ctx.globalAlpha = 1;
    ctx.font = "1000 18px Nunito, sans-serif"; ctx.textAlign = "center";
    for (const f of G.effets) { ctx.globalAlpha = Math.max(0, Math.min(1, f.v * 1.5)); ctx.fillStyle = "rgba(20,8,40,.7)"; ctx.fillText(f.t, X(f.x) + 1, Y(f.y) + 2); ctx.fillStyle = f.coul; ctx.fillText(f.t, X(f.x), Y(f.y)); } ctx.globalAlpha = 1;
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
    if (r.cacheMoi && G && r.cacheMoi !== DUEL.cacheVu && r.cacheMoi > (r.now || Date.now())) { DUEL.cacheVu = r.cacheMoi; G.cacheSubi = G.t + (r.cacheMoi - (r.now || Date.now())) / 1000; const o0 = r.joueurs.find((j, i) => i !== r.moi); message((o0 ? o0.name : "Ton adversaire") + " a caché ta lettre" + A.N + "!"); A.SON.faux(); }
    const o = r.joueurs.find((j, i) => i !== r.moi);
    if (o) { const corps = (o.s || []).map(p => [p[0] / 10, p[1] / 10]), h = corps[0] || [0, 0]; const av = DUEL.autre; DUEL.autre = { name: o.name, m: o.m, out: o.out, cible: corps.length ? densifie(corps) : [], depuis: av && av.corps ? av.corps.map(p => p.slice()) : null, t: performance.now(), corps: av && av.corps ? av.corps : [], x: h[0], y: h[1], a: (o.a || 0) / 100, r: R, peau: PEAUX.autre, long: 999 }; }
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
    cle: "serpent", txt: "Lis la définition, puis mange les lettres dans l'ordre pour écrire le mot.", nom: "Serpent des mots",
    multi: "sp", regles: ["<b>But</b> : écrire le plus de mots possible en <b>2 minutes</b>.", "Chaque mot est <b>annoncé</b> avant de jouer, avec sa définition (le temps est arrêté).", "Mange ses lettres <b>dans l'ordre</b> : la lettre à manger <b>brille en jaune</b>. En Facile et Normal, une <b>flèche</b> t'y guide.", "Dirige avec le <b>joystick</b> (ou le doigt sur le plateau). <b>Turbo</b> : pousse le pouce tout au bord, dans l'anneau doré.", "<b>+1</b> par lettre, <b>bonus</b> à chaque mot fini. Mauvaise lettre, mur ou robot : <b>une vie en moins</b> (3 vies).", "<b>Cacher</b> (2 fois) : rend tes lettres invisibles aux robots 5 s ; en duel, cache la prochaine lettre de l'adversaire.", "<b>En duel</b> : le premier à 5 mots gagne."],
    niveaux: [["facile", "Facile"], ["normal", "Normal"], ["difficile", "Difficile"]],
    demarre, rapide: { label: "Duel contre un inconnu", fn: () => duel("cquick") },
  });
  $("#dRapide").onclick = () => duel("cquick"); $("#dInvite").onclick = () => duel("cnew");
  $("#dSalon").onclick = () => { if (window.RT) RT.choisir("sp", A.LS.get("mp-act-niv-serpent") || "normal"); };
  $("#dRejoindre").onclick = () => { const c = $("#dCode").value.trim().toUpperCase(); if (!/^[A-Z]{4}$/.test(c)) { $("#duelErr").textContent = "Le code fait 4 lettres."; return; } duel("cjoin", { code: c }); };
  $("#dCode").oninput = e => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4); };
  $("#duelX").onclick = () => A.ouvre("debut");
  $("#autreNiv").addEventListener("click", () => { clearInterval(pollT); DUEL = null; });
  $("#rejouer").addEventListener("click", () => { clearInterval(pollT); DUEL = null; }, true);
  addEventListener("pagehide", () => { if (DUEL && !DUEL.clos) A.api("snk", { op: "quit", code: DUEL.code }).catch(() => {}); });
  const m = location.hash.match(/^#duel\/([A-Za-z]{4})$/); if (m) { if (window.RT) RT.code = m[1].toUpperCase(); history.replaceState(null, "", location.pathname); A.ouvre("duel"); $("#dCode").value = m[1].toUpperCase(); setTimeout(() => $("#dRejoindre").click(), 300); }
})();
