// 29/11 : Tranche-mots — des bulles-syllabes sont lancées en l'air : tranche-les (glisse le doigt) ou touche-les,
// dans l'ordre, pour écrire le mot dont la définition est affichée. Une syllabe qui n'est pas dans le mot coûte une vie ;
// une syllabe du mot touchée trop tôt ne coûte rien (« Pas encore ! »). 90 secondes, 3 vies.
// Les mots et leurs syllabes viennent de Magnético (window.MG_MOTS).
(() => {
  "use strict";
  const $ = s => document.querySelector(s), A = window.ACT, M = window.MG_MOTS || {};
  const NIV = {
    facile: { src: ["facile"], min: 2, max: 3, piege: 0.3, r: 44, nb: 4, tous: 0.95, vit: 0.78 },
    normal: { src: ["normal"], min: 2, max: 4, piege: 0.55, r: 40, nb: 6, tous: 0.6, vit: 1.05 },
    difficile: { src: ["difficile", "normal"], min: 3, max: 5, piege: 0.66, r: 37, nb: 7, tous: 0.46, vit: 1.22 },
  };
  // 12/12 (Juvenal) : quand le mot est un objet ou un animal, son émoji est parfois lancé avec les syllabes pour distraire ;
  // le trancher coûte une vie (seul). Il tourne vraiment sur lui-même, comme un objet jeté.
  const EMO = {"GATEAU":"🎂","BALLON":"🎈","BALLE":"⚽","BANANE":"🍌","POMME":"🍎","POIRE":"🍐","CERISE":"🍒","FRAISE":"🍓","CITRON":"🍋","RAISIN":"🍇","MELON":"🍈","ANANAS":"🍍","CAROTTE":"🥕","TOMATE":"🍅","OIGNON":"🧅","BAGUETTE":"🥖","FROMAGE":"🧀","CAFE":"☕","BIERE":"🍺","BONBON":"🍬","CHOCOLAT":"🍫","BISCUIT":"🍪","SALADE":"🥗","SOUPE":"🍲","CREPE":"🥞","BOUTEILLE":"🍾","VERRE":"🥛","TASSE":"☕","COUTEAU":"🔪","CUILLERE":"🥄","ASSIETTE":"🍽️","CASSEROLE":"🍳","CHAPEAU":"🎩","MONTRE":"⌚","CHAUSSURE":"👟","BOTTE":"👢","CHAUSSETTE":"🧦","ROBE":"👗","CHEMISE":"👔","PANTALON":"👖","ECHARPE":"🧣","VALISE":"🧳","PARAPLUIE":"☂️","CADENAS":"🔒","MARTEAU":"🔨","HACHE":"🪓","AIMANT":"🧲","BOUGIE":"🕯️","LAMPE":"💡","AMPOULE":"💡","TELEPHONE":"📱","ORDINATEUR":"💻","CLAVIER":"⌨️","SOURIS":"🐭","TELEVISION":"📺","RADIO":"📻","CAMERA":"📷","LIVRE":"📖","CAHIER":"📓","CRAYON":"✏️","STYLO":"🖊️","PINCEAU":"🖌️","ENVELOPPE":"✉️","COLIS":"📦","CARTON":"📦","BOITE":"📦","CADEAU":"🎁","CLOCHE":"🔔","TAMBOUR":"🥁","GUITARE":"🎸","VIOLON":"🎻","PIANO":"🎹","TROMPETTE":"🎺","POUPEE":"🪆","ROBOT":"🤖","FUSEE":"🚀","AVION":"✈️","BATEAU":"⛵","VOITURE":"🚗","CAMION":"🚚","VELO":"🚲","MOTO":"🏍️","TAXI":"🚕","TRACTEUR":"🚜","ANCRE":"⚓","HORLOGE":"🕰️","REVEIL":"⏰","BOUSSOLE":"🧭","GLOBE":"🌍","LOUPE":"🔎","MICROSCOPE":"🔬","TELESCOPE":"🔭","SERINGUE":"💉","PILULE":"💊","BALAI":"🧹","SAVON":"🧼","EPONGE":"🧽","BROSSE":"🪥","PEIGNE":"🪮","MIROIR":"🪞","CHAISE":"🪑","CANAPE":"🛋️","FENETRE":"🪟","MAISON":"🏠","CHATEAU":"🏰","TENTE":"⛺","EGLISE":"⛪","ECOLE":"🏫","USINE":"🏭","ECHELLE":"🪜","BOUCLIER":"🛡️","EPEE":"🗡️","BAGUE":"💍","DIAMANT":"💎","COLLIER":"📿","TROPHEE":"🏆","MEDAILLE":"🏅","DRAPEAU":"🚩","LANTERNE":"🏮","PARACHUTE":"🪂","LUNE":"🌙","SOLEIL":"☀️","ETOILE":"⭐","NUAGE":"☁️","VOLCAN":"🌋","MONTAGNE":"⛰️","ARBRE":"🌳","SAPIN":"🎄","TULIPE":"🌷","TOURNESOL":"🌻","FEUILLE":"🍁","LAPIN":"🐰","CHEVAL":"🐴","VACHE":"🐮","COCHON":"🐷","MOUTON":"🐑","CHEVRE":"🐐","POULE":"🐔","CANARD":"🦆","OISEAU":"🐦","HIBOU":"🦉","AIGLE":"🦅","PERROQUET":"🦜","POISSON":"🐟","REQUIN":"🦈","BALEINE":"🐋","CRABE":"🦀","HOMARD":"🦞","TORTUE":"🐢","SERPENT":"🐍","LEZARD":"🦎","CROCODILE":"🐊","GRENOUILLE":"🐸","ESCARGOT":"🐌","ABEILLE":"🐝","PAPILLON":"🦋","ARAIGNEE":"🕷️","MOUSTIQUE":"🦟","TIGRE":"🐯","RENARD":"🦊","SINGE":"🐒","GIRAFE":"🦒","ZEBRE":"🦓","ELEPHANT":"🐘","HERISSON":"🦔","ECUREUIL":"🐿️","KANGOUROU":"🦘","DINOSAURE":"🦕","DRAGON":"🐉","LICORNE":"🦄","FANTOME":"👻","CERVEAU":"🧠","OREILLE":"👂","BOUCHE":"👄","JAMBE":"🦵","AVOCAT":"🥑","PIMENT":"🌶️","SANDWICH":"🥪","SAUCISSE":"🌭","JAMBON":"🍖","TARTE":"🥧","BIBERON":"🍼","BATTERIE":"🔋","FUSIL":"🔫","NAVIRE":"🚢","HELICOPTERE":"🚁","PLANETE":"🪐","COMETE":"☄️","PANIER":"🧺","RAQUETTE":"🎾","MASQUE":"🎭","BIJOU":"💍","PORTEFEUILLE":"👛","JOURNAL":"📰","AGENDA":"📒","PELLE":"🪏","RATEAU":"🧹","ARROSOIR":"🚿","DOUCHE":"🚿","ROBINET":"🚰","ACCORDEON":"🪗","FLUTE":"🪈","CASQUE":"⛑️","BALANCOIRE":"🛝","MANEGE":"🎠","LAINE":"🧶","AIGUILLE":"🪡","RUBAN":"🎀","CORDE":"🪢","SEMELLE":"👟","SANDALE":"🩴","BIKINI":"👙","MAILLOT":"🩱","CRAVATE":"👔","MANTEAU":"🧥","DINDE":"🦃","PHOQUE":"🦭","MEDUSE":"🪼","CIGARE":"🚬","ALLUMETTE":"🔥","BRIQUET":"🔥","LAMPADAIRE":"💡","PHARE":"🗼","FONTAINE":"⛲","STATUE":"🗽","TEMPLE":"🛕"};
  const DUREE = 90, COUL = [["#2ec4b6", "#1a8f84", "#fff"], ["#ff6b6b", "#c94a4a", "#fff"], ["#8b5cf6", "#6236c9", "#fff"], ["#ffa94d", "#d07a22", "#3d1f00"], ["#ffd23f", "#c79a00", "#3b1d5c"]];
  const cv = $("#cv"), ctx = cv.getContext("2d"), zone = $("#zone");
  let W = 0, H = 0, DPR = 1, G = null, raf = 0, last = 0;
  const reduit = matchMedia("(prefers-reduced-motion: reduce)").matches;
  function taille() { const r = zone.getBoundingClientRect(); DPR = Math.min(2, devicePixelRatio || 1); W = r.width; H = r.height; cv.width = W * DPR; cv.height = H * DPR; cv.style.width = W + "px"; cv.style.height = H + "px"; ctx.setTransform(DPR, 0, 0, DPR, 0, 0); }
  addEventListener("resize", taille); try { new ResizeObserver(() => taille()).observe(zone); } catch (e) {}
  const hasard = (a, b) => a + Math.random() * (b - a);
  const melange = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // 12/12 (Juvenal : « les mêmes définitions reviennent ») : les mots et définitions des dernières parties (400) passent en
  // fin de liste, et une définition déjà donnée dans la partie n'est pas redonnée (ex. ACTIF / ACTIVE : « Dynamique »)
  const VUS = "mp-tm-vus", nd = d => String(d || "").toLowerCase().replace(/[^a-zà-ÿ]/g, "");
  const vus = () => { try { return new Set(JSON.parse(localStorage.getItem(VUS) || "[]")); } catch (e) { return new Set(); } };
  function retiens(m) { try { const k = ["w:" + m.s.join("-"), "d:" + nd(m.def)], l = JSON.parse(localStorage.getItem(VUS) || "[]").filter(x => !k.includes(x)).concat(k); localStorage.setItem(VUS, JSON.stringify(l.slice(-400))); } catch (e) {} }
  function liste(c) {
    const out = []; for (const k of c.src) for (const e of M[k] || []) { const p = e.split("|"), s = p[0].split("-"); if (s.length >= c.min && s.length <= c.max && s.every(x => x.length <= 4)) out.push({ s, def: p[1] || "" }); }
    const V = vus(), neufs = [], vieux = [], defs = new Set();
    for (const m of melange(out)) { const d = nd(m.def); if (defs.has(d)) continue; defs.add(d); (V.has("w:" + m.s.join("-")) || V.has("d:" + d) ? vieux : neufs).push(m); }
    return neufs.concat(vieux);
  }
  function demarre(niv) {
    const c = NIV[niv] || NIV.facile; taille();
    const mots = liste(c), toutes = [...new Set(mots.flatMap(m => m.s))];
    G = { c, mots, toutes, i: -1, bulles: [], morceaux: [], textes: [], trace: [], vies: 3, score: 0, nbMots: 0, t: 0, prochaine: 0.4, dernierBon: -9, vit: c.vit, fini: false };
    A.vies(3, 3); A.score(0); motSuivant(); last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(boucle);
  }
  function motSuivant() {
    G.i = (G.i + 1) % G.mots.length; G.mot = G.mots[G.i]; G.k = 0; retiens(G.mot);
    $("#def").textContent = G.mot.def || "Trouve le mot";
    $("#slots").innerHTML = G.mot.s.map((x, j) => '<span class="' + (j === 0 ? "suiv" : "") + '">' + (j === 0 ? "?" : "") + "</span>").join("");
    G.dernierBon = G.t;
    G.emo = !G.multi && Math.random() < 0.7 ? EMO[G.mot.s.join("")] || null : null; G.emoN = 0; G.emoT = G.t + hasard(0.8, 2.2);
  }
  const attendue = () => G.mot.s[G.k];
  function peintSlots() { [...$("#slots").children].forEach((e, j) => { e.className = j < G.k ? "ok" : j === G.k ? "suiv" : ""; e.textContent = j < G.k ? G.mot.s[j] : j === G.k ? "?" : ""; }); }

  function lanceEmo() {
    const r = Math.round(G.c.r * 1.05), x = hasard(r + 10, W - r - 10), cible = hasard(0.55, 0.85) * H, g = H * 1.05 * G.vit * G.vit;
    const vy = -Math.sqrt(2 * g * cible), tVol = -2 * vy / g, vx = (hasard(W * 0.25, W * 0.75) - x) / tVol;
    G.bulles.push({ x, y: H + r, vx, vy, g, r, txt: "", emo: G.emo, co: ["#fff", "#fff", "#fff"], rot: hasard(-1, 1), vr: (Math.random() < 0.5 ? -1 : 1) * hasard(1.6, 3.4), mort: false });
  }
  function lance(txt) { if (A.SON.app && Math.random() < .5) A.SON.app();
    const r = Math.round(G.c.r * Math.max(0.95, Math.min(1.05, W / 370))), x = hasard(r + 10, W - r - 10), cible = hasard(0.5, 0.82) * H, g = H * 1.05 * G.vit * G.vit;
    const vy = -Math.sqrt(2 * g * cible), tVol = -2 * vy / g, vx = (hasard(W * 0.25, W * 0.75) - x) / tVol;
    const co = COUL[Math.floor(Math.random() * COUL.length)];
    G.bulles.push({ x, y: H + r, vx, vy, g, r, txt, co, rot: hasard(-0.4, 0.4), vr: hasard(-0.6, 0.6), mort: false });
  }
  function choisit() {
    // une seule bulle « bonne » en l'air à la fois ; sinon des pièges, souvent proches (même première lettre) pour garder du piment
    const att = attendue(), vivante = G.bulles.some(b => !b.mort && !b.fuit && b.txt === att);
    if (!vivante && (G.t - G.dernierBon > 1.2 || Math.random() > G.c.piege)) return att;
    if (Math.random() < 0.25 && G.mot.s.length - G.k > 1) { const plus = G.mot.s.slice(G.k + 1).filter(x => x !== att); if (plus.length) return plus[Math.floor(Math.random() * plus.length)]; }
    const proches = G.toutes.filter(x => x[0] === att[0] && !G.mot.s.includes(x));
    if (proches.length && Math.random() < 0.5) return proches[Math.floor(Math.random() * proches.length)];
    for (let n = 0; n < 30; n++) { const x = G.toutes[Math.floor(Math.random() * G.toutes.length)]; if (!G.mot.s.includes(x)) return x; }
    return att;
  }
  function texte(x, y, t, coul) { G.textes.push({ x, y, t, coul, v: 1 }); }
  function eclate(b, teinte) {
    b.mort = true; const ang = Math.atan2(G.dir ? G.dir.y : 1, G.dir ? G.dir.x : 0) + Math.PI / 2;
    for (const s of [-1, 1]) G.morceaux.push({ x: b.x, y: b.y, vx: b.vx * 0.4 + Math.cos(ang) * s * 140, vy: b.vy * 0.3 + Math.sin(ang) * s * 140 - 60, g: b.g, r: b.r, co: teinte || b.co, a: ang + (s < 0 ? Math.PI : 0), rot: s * 3, v: 1, txt: s < 0 ? b.txt : "" });
    if (!reduit) for (let i = 0; i < 10; i++) { const a = Math.random() * 6.28, sp = hasard(80, 260); G.morceaux.push({ pt: 1, x: b.x, y: b.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: b.g * 0.5, r: hasard(2, 5), co: (teinte || b.co)[0], v: 1 }); }
  }
  function coupe(b) {
    if (b.mort || G.fini) return; if (G.multi && (G.attente || !G.mot || G.gel > G.t)) return; const att = attendue();
    if (b.emo) {   // l'objet piège
      b.mort = true; for (let i = 0; i < (reduit ? 0 : 14); i++) { const a = Math.random() * 6.28, sp = hasard(90, 280); G.morceaux.push({ pt: 1, x: b.x, y: b.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: b.g * 0.5, r: hasard(2, 5), co: i % 2 ? "#ff6b6b" : "#ffd23f", v: 1 }); }
      G.morceaux.push({ emo: b.emo, x: b.x, y: b.y, vx: b.vx * 0.3, vy: -120, g: b.g, r: b.r, a: b.rot, rot: b.vr * 2, v: 1 });
      A.SON.faux(); A.vibre(140); G.vies--; A.vies(G.vies, 3); texte(b.x, b.y - b.r, "Piège" + A.N + "! −1 vie", "#ff8f8f");
      zone.classList.remove("aie"); void zone.offsetWidth; zone.classList.add("aie"); if (G.vies <= 0) termine(); return;
    }
    if (b.txt === att) {
      eclate(b); A.SON.bon(); G.k++; G.score += 1; G.dernierBon = G.t; A.score(G.score); texte(b.x, b.y - b.r, "+1", "#ffd23f"); peintSlots();
      if (G.k >= G.mot.s.length && G.multi) { G.attente = true; A.SON.mot(); message("Envoyé" + A.N + "!"); PARTIE.joue(G.i, G.mot.s.join("")); return; }
      if (G.k >= G.mot.s.length) {
        const bonus = G.mot.s.length * 2; G.score += bonus; G.nbMots++; A.score(G.score); A.SON.mot();
        message("Bravo" + A.N + "! " + G.mot.s.join("") + " +" + bonus); G.vit = Math.min(G.c.vit * 1.45, G.vit * 1.04);
        G.bulles.forEach(x => { if (!x.mort) { x.fuit = true; } }); G.pause = G.t + 0.9;
        setTimeout(() => { if (G && !G.fini) motSuivant(); }, 650);
      }
    } else if (G.mot.s.includes(b.txt)) {
      eclate(b, ["#7d6a92", "#5a4870", "#fff"]); A.SON.coupe(); texte(b.x, b.y - b.r, "Pas encore" + A.N + "!", "#e2d3f2");
    } else if (G.multi) {   // à plusieurs : pas de vies, mais 1,5 s sans pouvoir trancher
      eclate(b, ["#ff2d2d", "#a31616", "#fff"]); A.SON.faux(); A.vibre(140); G.gel = G.t + 1.5; texte(b.x, b.y - b.r, "Raté : 1,5 s de pause", "#ff8f8f");
      zone.classList.remove("aie"); void zone.offsetWidth; zone.classList.add("aie");
    } else {
      eclate(b, ["#ff2d2d", "#a31616", "#fff"]); A.SON.faux(); A.vibre(140); G.vies--; A.vies(G.vies, 3); texte(b.x, b.y - b.r, "−1 vie", "#ff8f8f");
      zone.classList.remove("aie"); void zone.offsetWidth; zone.classList.add("aie");
      if (G.vies <= 0) termine();
    }
  }
  function message(t) { const m = $("#msg"); m.textContent = t; m.classList.remove("on"); void m.offsetWidth; m.classList.add("on"); }
  function termine() { if (G.fini) return; G.fini = true; setTimeout(() => A.fin(G.score, G.nbMots + " mot" + (G.nbMots > 1 ? "s" : "") + " tranché" + (G.nbMots > 1 ? "s" : "")), 900); }

  // ---------- doigt / souris : trace et coupe ----------
  let bas = false;
  const pos = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, t: performance.now() }; };
  function segment(p, q) {
    G.dir = { x: q.x - p.x, y: q.y - p.y };
    for (const b of G.bulles) {
      if (b.mort || b.fuit) continue; const dx = q.x - p.x, dy = q.y - p.y, l2 = dx * dx + dy * dy || 1;
      const u = Math.max(0, Math.min(1, ((b.x - p.x) * dx + (b.y - p.y) * dy) / l2)), cx = p.x + u * dx - b.x, cy = p.y + u * dy - b.y;
      if (cx * cx + cy * cy < (b.r + 6) * (b.r + 6)) coupe(b);
    }
  }
  cv.addEventListener("pointerdown", e => { if (!G || G.fini) return; e.preventDefault(); bas = true; try { cv.setPointerCapture(e.pointerId); } catch (x) {} const p = pos(e); G.trace = [p]; segment(p, p); });
  cv.addEventListener("pointermove", e => { if (!bas || !G || G.fini) return; const p = pos(e), q = G.trace[G.trace.length - 1] || p; G.trace.push(p); segment(q, p); });
  const leve = () => { bas = false; };
  cv.addEventListener("pointerup", leve); cv.addEventListener("pointercancel", leve);

  // ---------- boucle ----------
  function boucle(now) {
    if (!G) return; const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (G.multi) {
      G.t += dt; const m = G.manche, reste = m ? Math.max(0, m.duree - (G.t - m.t0)) : 0;
      $("#temps").style.transform = "scaleX(" + (m ? reste / m.duree : 0) + ")"; $("#temps").classList.toggle("urge", reste < 6);
      if (G.mot && !G.attente && G.t >= G.prochaine && G.bulles.filter(b => !b.mort).length < G.c.nb) { lance(choisit()); if (Math.random() < 0.4) lance(choisit()); G.prochaine = G.t + G.c.tous / G.vit * hasard(0.8, 1.2); }
    } else if (!G.fini && A.en() && !A.fige()) {
      G.t += dt; const reste = Math.max(0, DUREE - G.t); $("#temps").style.transform = "scaleX(" + reste / DUREE + ")"; $("#temps").classList.toggle("urge", reste < 10); if (reste < 10 && !G.tictac) { G.tictac = 1; A.SON.tictac(); } if (reste < 4 && G.tictac === 1) { G.tictac = 2; A.SON.tictac(); }
      if (reste <= 0) termine();
      if (G.emo && G.emoN < 2 && !(G.pause > G.t) && G.t >= G.emoT && !G.bulles.some(b => b.emo && !b.mort)) { lanceEmo(); G.emoN++; G.emoT = G.t + hasard(4, 7); }
      if (!(G.pause > G.t) && G.t >= G.prochaine && G.bulles.filter(b => !b.mort).length < G.c.nb) { lance(choisit()); if (Math.random() < 0.4) lance(choisit()); G.prochaine = G.t + G.c.tous / G.vit * hasard(0.8, 1.2); }
    }
    for (const b of G.bulles) { b.vy += b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.rot += b.vr * dt; if (b.fuit) b.f = (b.f || 1) - dt * 3; }
    // 29/11 : deux bulles ne restent pas l'une sur l'autre (texte illisible) : elles s'écartent doucement sur les côtés
    const vv = G.bulles.filter(b => !b.mort && !b.fuit);
    for (let i = 0; i < vv.length; i++) for (let j = i + 1; j < vv.length; j++) { const a = vv[i], b = vv[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, m = a.r + b.r; if (d < m) { const k = (m - d) * 0.35 / d, ux = dx * k, uy = dy * k * 0.5; a.x = Math.max(a.r, Math.min(W - a.r, a.x - ux)); b.x = Math.max(b.r, Math.min(W - b.r, b.x + ux)); a.y -= uy; b.y += uy; } }
    G.bulles = G.bulles.filter(b => !b.mort && b.y < H + b.r + 30 && !(b.fuit && b.f <= 0));
    for (const m of G.morceaux) { m.vy += m.g * dt; m.x += m.vx * dt; m.y += m.vy * dt; m.a = (m.a || 0) + (m.rot || 0) * dt; m.v -= dt * 1.6; }
    G.morceaux = G.morceaux.filter(m => m.v > 0);
    for (const t of G.textes) { t.y -= 40 * dt; t.v -= dt * 1.1; } G.textes = G.textes.filter(t => t.v > 0);
    const tn = performance.now(); G.trace = G.trace.filter(p => tn - p.t < 160);
    dessine(); raf = requestAnimationFrame(boucle);
  }
  function bulle(x, y, r, co, txt, rot, alpha) {
    ctx.save(); ctx.globalAlpha = alpha; ctx.translate(x, y); ctx.rotate(rot * 0.15);
    ctx.fillStyle = co[1]; ctx.beginPath(); ctx.arc(0, 4, r, 0, 6.283); ctx.fill();
    ctx.fillStyle = co[0]; ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.283); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.28)"; ctx.beginPath(); ctx.ellipse(-r * 0.35, -r * 0.42, r * 0.32, r * 0.18, -0.6, 0, 6.283); ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = "rgba(255,255,255,.38)"; ctx.beginPath(); ctx.arc(0, 0, r - 1.5, 0, 6.283); ctx.stroke();
    if (txt) { ctx.fillStyle = co[2]; let fs = Math.round(r * 0.78); ctx.font = "1000 " + fs + "px Nunito, system-ui, sans-serif"; const lw = ctx.measureText(txt).width; if (lw > r * 1.62) { fs = Math.floor(fs * r * 1.55 / lw); ctx.font = "1000 " + fs + "px Nunito, system-ui, sans-serif"; } ctx.textAlign = "center"; ctx.textBaseline = "middle";
      if (co[2] === "#fff") { ctx.shadowColor = "rgba(20,8,40,.45)"; ctx.shadowOffsetY = 2; ctx.shadowBlur = 2; } ctx.fillText(txt, 0, 1); }
    ctx.restore();
  }
  function emoji(e, x, y, r, rot, alpha) {   // l'objet n'a pas de bulle : il tourne vraiment (rot en radians), avec une ombre douce
    ctx.save(); ctx.globalAlpha = alpha; ctx.translate(x, y); ctx.rotate(rot); ctx.font = Math.round(r * 1.7) + "px 'Noto Color Emoji','Apple Color Emoji','Segoe UI Emoji',sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.shadowColor = "rgba(20,8,40,.45)"; ctx.shadowBlur = 8; ctx.shadowOffsetY = 4; ctx.fillText(e, 0, 0); ctx.restore();
  }
  function dessine() {
    ctx.clearRect(0, 0, W, H);
    for (const b of G.bulles) { if (b.emo) { emoji(b.emo, b.x, b.y, b.r, b.rot, b.fuit ? Math.max(0, b.f) : 1); continue; } bulle(b.x, b.y, b.r, b.co, b.txt, b.rot, b.fuit ? Math.max(0, b.f) : 1); }
    for (const m of G.morceaux) {
      ctx.save(); ctx.globalAlpha = Math.max(0, m.v);
      if (m.emo) { ctx.restore(); emoji(m.emo, m.x, m.y, m.r * (1 + (1 - m.v) * 0.6), m.a, Math.max(0, m.v)); continue; }
      if (m.pt) { ctx.fillStyle = m.co; ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, 6.283); ctx.fill(); }
      else { ctx.translate(m.x, m.y); ctx.rotate(m.a); ctx.fillStyle = m.co[0]; ctx.beginPath(); ctx.arc(0, 0, m.r, 0, Math.PI); ctx.closePath(); ctx.fill(); }
      ctx.restore();
    }
    if (G.trace.length > 1) {
      ctx.save(); ctx.lineCap = "round"; ctx.lineJoin = "round"; const n = G.trace.length;
      for (let i = 1; i < n; i++) { const p = G.trace[i - 1], q = G.trace[i], k = i / n; ctx.strokeStyle = "rgba(255,243,223," + (0.25 + 0.75 * k) + ")"; ctx.lineWidth = 2 + 9 * k; ctx.shadowColor = "#ffd23f"; ctx.shadowBlur = 12; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke(); }
      ctx.restore();
    }
    for (const t of G.textes) { ctx.save(); ctx.globalAlpha = Math.max(0, t.v); ctx.fillStyle = t.coul; ctx.font = "1000 24px Nunito, system-ui, sans-serif"; ctx.textAlign = "center"; ctx.shadowColor = "rgba(20,8,40,.7)"; ctx.shadowBlur = 5; const dm = ctx.measureText(t.t).width / 2 + 8, tx = Math.max(dm, Math.min(W - dm, t.x)), ty = Math.max(28, t.y); ctx.fillText(t.t, tx, ty); ctx.restore(); }
  }
  // ---------- 29/11 : à plusieurs — même définition pour tous ; le premier qui écrit le mot gagne le point, puis tout le monde passe au suivant
  function joueMulti(code, bande, fini) {
    taille(); const c = NIV.normal, mots = liste(NIV.difficile).concat(liste(NIV.facile));
    G = { multi: true, c, mots: [], toutes: [...new Set(mots.flatMap(m => m.s))], i: -1, bulles: [], morceaux: [], textes: [], trace: [], vies: 0, score: 0, nbMots: 0, t: 0, prochaine: 0, dernierBon: 0, vit: c.vit, fini: false, attente: true, gel: 0 };
    $("#def").textContent = "Prépare-toi…"; $("#slots").innerHTML = "";
    last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(boucle);
    PARTIE.ouvre(code, { bande, ou: "tm",
      manche(item, i, v) {
        G.c = NIV[v.niv] || NIV.normal; G.vit = G.c.vit; G.i = i; G.mot = { s: item.s, def: item.def }; G.k = 0; G.attente = false; G.gel = 0;
        G.bulles.forEach(x => { if (!x.mort) x.fuit = true; }); G.prochaine = G.t + 0.3; G.dernierBon = G.t;
        G.manche = { t0: G.t - (v.depuis || 0) / 1000, duree: (v.duree || 30000) / 1000 };
        $("#def").textContent = item.def || "Trouve le mot"; $("#slots").innerHTML = item.s.map(() => "<span></span>").join(""); peintSlots();
      },
      revele(r) {
        G.attente = true; G.bulles.forEach(x => { if (!x.mort) x.fuit = true; });
        const moi = (A.moi() || {}).name; if (r.gagnant === moi) { G.score++; A.score(G.score); A.SON.mot(); }
        G.k = G.mot ? G.mot.s.length : 0; if (G.mot && r.rep && r.rep.s) G.mot.s = r.rep.s; peintSlots();
      },
      fin() { G.fini = true; fini(); },
    });
  }
  window.__tm = { etat: () => G };   // pour les tests automatiques
  A.init({
    cle: "tranche", txt: "Lis la définition, puis tranche les syllabes dans l'ordre pour écrire le mot.", nom: "Tranche-mots",
    regles: ["Lis la définition : il faut écrire le mot qui va avec.", "<b>Tranche</b> les bulles (glisse le doigt) ou <b>touche-les</b>, syllabe par syllabe, dans l'ordre.", "Une syllabe qui n'est pas dans le mot : une vie en moins. 3 vies, 90 secondes.", "Attention aux objets lancés avec les syllabes : les trancher coûte aussi une vie."],
    niveaux: [["facile", "Facile"], ["normal", "Normal"], ["difficile", "Difficile"]],
    demarre, multi: "tm", joueMulti,
  });
})();
