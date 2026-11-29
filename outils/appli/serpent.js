// 29/11 : Serpent des mots — dirige le serpent (glisse le doigt, flèches à l'écran ou clavier) et mange les lettres
// dans l'ordre pour écrire le mot dont la définition est affichée. Mauvaise lettre, mur ou morsure : une vie en moins.
// Solo : 2 minutes, 3 vies. Duel : mêmes mots et mêmes lettres pour les deux joueurs, chacun sur son plateau ;
// le serpent de l'adversaire passe en transparence (il ne gêne pas) ; le premier à 5 mots gagne (+10 pts).
(() => {
  "use strict";
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], A = window.ACT, M = window.MG_MOTS || {};
  const COLS = 12, ROWS = 14, DUREE = 120, BUT = 5, DUREE_DUEL = 150;
  const NIV = {
    facile: { src: ["facile"], min: 4, max: 6, tick: 270, pieges: 2, tout: false },
    normal: { src: ["facile", "normal"], min: 4, max: 7, tick: 205, pieges: 3, tout: true },
    difficile: { src: ["normal", "difficile"], min: 5, max: 8, tick: 155, pieges: 4, tout: true },
  };
  const ABC = "ABCDEFGHIJLMNOPRSTUV";
  const cv = $("#cv"), ctx = cv.getContext("2d"), zone = $("#zone");
  if (!ctx.roundRect) ctx.roundRect = function (x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); this.moveTo(x + r, y); this.arcTo(x + w, y, x + w, y + h, r); this.arcTo(x + w, y + h, x, y + h, r); this.arcTo(x, y + h, x, y, r); this.arcTo(x, y, x + w, y, r); this.closePath(); };
  let CS = 24, OX = 0, OY = 0, DPR = 1, G = null, raf = 0, DUEL = null, pollT = 0;
  // ---------- hasard reproductible (le duel tire les mêmes mots et les mêmes cases pour les deux joueurs) ----------
  const rng = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  function taille() {
    const r = zone.getBoundingClientRect(); DPR = Math.min(2, devicePixelRatio || 1);
    CS = Math.floor(Math.min(r.width / COLS, r.height / ROWS)); const w = CS * COLS, h = CS * ROWS; OX = Math.floor((r.width - w) / 2); OY = Math.floor((r.height - h) / 2);
    cv.width = r.width * DPR; cv.height = r.height * DPR; cv.style.width = r.width + "px"; cv.style.height = r.height + "px"; ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  addEventListener("resize", taille); try { new ResizeObserver(() => taille()).observe(zone); } catch (e) {}
  function liste(c) {
    const out = [], vu = new Set();
    for (const k of c.src) for (const e of M[k] || []) { const p = e.split("|"), w = p[0].replace(/-/g, ""); if (w.length >= c.min && w.length <= c.max && /^[A-Z]+$/.test(w) && !vu.has(w)) { vu.add(w); out.push({ w, def: p[1] || "" }); } }
    return out;
  }
  // ---------- partie ----------
  function demarre(niv, opts) {
    const c = NIV[niv] || NIV.facile; $("#adv").hidden = !opts.duel; taille();
    const seed = opts.seed || Math.floor(Math.random() * 2 ** 31), R = rng(seed), L = liste(c);
    const mots = []; for (let i = 0; i < 60; i++) mots.push(L[Math.floor(R() * L.length)]);
    G = { c, seed, mots, i: -1, vies: 3, score: 0, nbMots: 0, t0: performance.now(), fini: false, duel: !!opts.duel, dir: [0, -1], file: [], pause: 0, msg: [], effets: [] };
    G.corps = depart(); G.prec = G.corps.map(x => x.slice()); G.dernier = performance.now();
    A.vies(3, 3); A.score(0); motSuivant();
    cancelAnimationFrame(raf); raf = requestAnimationFrame(boucle);
  }
  const depart = () => [[5, 9], [5, 10], [5, 11]];
  function motSuivant() {
    G.i++; G.mot = G.mots[G.i % G.mots.length]; G.k = 0; G.lettres = [];
    G.R = rng(G.seed ^ Math.imul(G.i + 1, 2654435761)); G.cases = melangeCases(G.R);
    $("#def").textContent = G.mot.def || "Trouve le mot"; peintSlots();
    const pieges = []; while (pieges.length < G.c.pieges) { const l = ABC[Math.floor(G.R() * ABC.length)]; if (!G.mot.w.includes(l) && !pieges.includes(l)) pieges.push(l); }
    if (G.c.tout) [...G.mot.w].forEach((ch, j) => pose(ch, "mot", j)); else pose(G.mot.w[0], "mot", 0);
    pieges.forEach(ch => pose(ch, "piege"));
  }
  function melangeCases(R) { const a = []; for (let y = 1; y < ROWS - 1; y++) for (let x = 1; x < COLS - 1; x++) a.push([x, y]); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function pose(ch, role, j) {
    const h = G.corps[0];
    while (G.cases.length) { const [x, y] = G.cases.pop(); if (G.corps.some(p => p[0] === x && p[1] === y) || G.lettres.some(l => l.x === x && l.y === y) || Math.abs(x - h[0]) + Math.abs(y - h[1]) < 3) continue; G.lettres.push({ x, y, ch, role, j, t: performance.now() }); return; }
  }
  function peintSlots() { $("#slots").innerHTML = [...G.mot.w].map((ch, j) => '<span class="' + (j < G.k ? "ok" : j === G.k ? "suiv" : "") + '">' + (j < G.k ? ch : j === G.k ? "?" : "") + "</span>").join(""); }
  function message(t) { const m = $("#msg"); m.textContent = t; m.classList.remove("on"); void m.offsetWidth; m.classList.add("on"); }
  function perdVie(t) {
    G.vies--; A.vies(G.vies, 3); A.SON.faux(); A.vibre(150); message(t); zone.classList.remove("aie"); void zone.offsetWidth; zone.classList.add("aie");
    if (G.vies <= 0) return termine(); G.corps = depart(); G.prec = G.corps.map(x => x.slice()); G.dir = [0, -1]; G.file = []; G.pause = performance.now() + 900;
  }
  function pas() {
    if (G.file.length) { const d = G.file.shift(); if (!(d[0] === -G.dir[0] && d[1] === -G.dir[1])) G.dir = d; }
    const h = G.corps[0], n = [h[0] + G.dir[0], h[1] + G.dir[1]];
    G.prec = G.corps.map(x => x.slice());
    if (n[0] < 0 || n[1] < 0 || n[0] >= COLS || n[1] >= ROWS) return perdVie("Aïe, le mur" + A.N + "!");
    if (G.corps.slice(0, -1).some(p => p[0] === n[0] && p[1] === n[1])) return perdVie("Tu t'es mordu" + A.N + "!");
    G.corps.unshift(n); let grandit = false;
    const li = G.lettres.findIndex(l => l.x === n[0] && l.y === n[1]);
    if (li >= 0) {
      const l = G.lettres[li], att = G.mot.w[G.k];
      if (l.ch === att) {
        G.lettres.splice(li, 1); G.k++; G.score++; A.score(G.score); A.SON.bon(); grandit = true; peintSlots(); effet(n, "+1", "#ffd23f");
        if (G.k >= G.mot.w.length) {
          const bonus = G.mot.w.length * 2; G.score += bonus; G.nbMots++; A.score(G.score); A.SON.mot(); message("Bravo" + A.N + "! " + G.mot.w + " +" + bonus);
          if (G.duel) envoie(); if (G.duel && G.nbMots >= BUT) { G.pause = Infinity; return; }
          G.pause = performance.now() + 700; setTimeout(() => { if (G && !G.fini) motSuivant(); }, 600);
        } else if (!G.c.tout) pose(G.mot.w[G.k], "mot", G.k);
      } else if (l.role === "piege") { G.lettres.splice(li, 1); effet(n, "✗", "#ff8f8f"); if (G.corps.length > 3) G.corps.pop(); perdVie("Mauvaise lettre" + A.N + "!"); return; }
      else { perdVie("Pas dans l'ordre" + A.N + "!"); return; }
    }
    if (!grandit || G.corps.length > 30) G.corps.pop();
  }
  function effet(c, t, coul) { G.effets.push({ x: OX + (c[0] + 0.5) * CS, y: OY + c[1] * CS, t, coul, v: 1 }); }
  function termine() {
    if (G.fini) return; G.fini = true;
    if (G.duel) { envoie(); return; }
    setTimeout(() => A.fin(G.score, G.nbMots + " mot" + (G.nbMots > 1 ? "s" : "") + " écrit" + (G.nbMots > 1 ? "s" : "")), 900);
  }
  // ---------- commandes ----------
  const DIRS = { haut: [0, -1], bas: [0, 1], gauche: [-1, 0], droite: [1, 0] };
  function tourne(d) { if (!G || G.fini) return; const last = G.file.length ? G.file[G.file.length - 1] : G.dir; if ((d[0] === last[0] && d[1] === last[1]) || (d[0] === -last[0] && d[1] === -last[1])) return; if (G.file.length < 2) G.file.push(d); }
  $$("#pad button").forEach(b => b.addEventListener("pointerdown", e => { e.preventDefault(); tourne(DIRS[b.dataset.d]); }));
  addEventListener("keydown", e => { const k = { ArrowUp: "haut", ArrowDown: "bas", ArrowLeft: "gauche", ArrowRight: "droite" }[e.key]; if (k) { e.preventDefault(); tourne(DIRS[k]); } });
  let d0 = null;
  cv.addEventListener("pointerdown", e => { d0 = { x: e.clientX, y: e.clientY }; try { cv.setPointerCapture(e.pointerId); } catch (x) {} });
  cv.addEventListener("pointermove", e => { if (!d0) return; const dx = e.clientX - d0.x, dy = e.clientY - d0.y; if (Math.max(Math.abs(dx), Math.abs(dy)) < 22) return; tourne(Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)]); d0 = { x: e.clientX, y: e.clientY }; });
  cv.addEventListener("pointerup", () => { d0 = null; }); cv.addEventListener("pointercancel", () => { d0 = null; });
  // ---------- boucle ----------
  function boucle(now) {
    if (!G) return;
    if (!G.fini && A.en()) {
      const enAttente = G.duel && DUEL && DUEL.depart && Date.now() + DUEL.decal < DUEL.depart;
      if (enAttente) { const s = Math.ceil((DUEL.depart - Date.now() - DUEL.decal) / 1000); $("#decompte").hidden = false; $("#decompte").textContent = s; G.dernier = now; G.t0 = now; }
      else {
        $("#decompte").hidden = true;
        const lim = G.duel ? DUREE_DUEL : DUREE, reste = Math.max(0, lim - (now - G.t0) / 1000);
        $("#temps").style.transform = "scaleX(" + reste / lim + ")"; $("#temps").classList.toggle("urge", reste < 15);
        if (reste <= 0) termine();
        else if (now < G.pause) G.dernier = now;
        else while (now - G.dernier >= G.c.tick && !G.fini) { G.dernier += G.c.tick; pas(); if (now < G.pause) { G.dernier = now; break; } }
      }
    }
    for (const f of G.effets) { f.y -= 0.6; f.v -= 0.02; } G.effets = G.effets.filter(f => f.v > 0);
    dessine(now); raf = requestAnimationFrame(boucle);
  }
  function rond(x, y, w, h, r, f) { ctx.fillStyle = f; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); }
  function serpent(corps, prec, a, coul, coulTete, alpha, dir) {
    if (!corps || !corps.length) return; ctx.save(); ctx.globalAlpha = alpha;
    const pts = corps.map((c, i) => { const p = (prec && prec[i]) || c; return [OX + (p[0] + (c[0] - p[0]) * a + 0.5) * CS, OY + (p[1] + (c[1] - p[1]) * a + 0.5) * CS]; });
    ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = coul; ctx.lineWidth = CS * 0.72; ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke();
    if (pts.length === 1) { ctx.fillStyle = coul; ctx.beginPath(); ctx.arc(pts[0][0], pts[0][1], CS * 0.36, 0, 6.283); ctx.fill(); }
    const [hx, hy] = pts[0]; ctx.fillStyle = coulTete; ctx.beginPath(); ctx.arc(hx, hy, CS * 0.44, 0, 6.283); ctx.fill();
    if (dir) { const ex = -dir[1], ey = dir[0]; for (const s of [-1, 1]) { const x = hx + dir[0] * CS * 0.12 + ex * s * CS * 0.2, y = hy + dir[1] * CS * 0.12 + ey * s * CS * 0.2; ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(x, y, CS * 0.13, 0, 6.283); ctx.fill(); ctx.fillStyle = "#3b1d5c"; ctx.beginPath(); ctx.arc(x + dir[0] * CS * 0.04, y + dir[1] * CS * 0.04, CS * 0.065, 0, 6.283); ctx.fill(); } }
    ctx.restore(); return pts[0];
  }
  function dessine(now) {
    const r = zone.getBoundingClientRect(); ctx.clearRect(0, 0, r.width, r.height);
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) rond(OX + x * CS + 1, OY + y * CS + 1, CS - 2, CS - 2, CS * 0.22, (x + y) % 2 ? "rgba(255,243,223,.05)" : "rgba(255,243,223,.09)");
    const att = G.mot ? G.mot.w[G.k] : "";
    for (const l of G.lettres) {
      const x = OX + l.x * CS, y = OY + l.y * CS, s = Math.min(1, (now - l.t) / 250), m = CS * (0.5 - 0.45 * s), surl = !G.c.tout && l.ch === att;
      rond(x + m, y + m + 2, CS - 2 * m, CS - 2 * m, CS * 0.22, surl ? "#c79a00" : "#e2b97a"); rond(x + m, y + m, CS - 2 * m, CS - 2 * m, CS * 0.22, surl ? "#ffd23f" : "#fff3df");
      if (s > 0.6) { ctx.fillStyle = "#3b1d5c"; ctx.font = "1000 " + Math.round(CS * 0.62) + "px Nunito, system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(l.ch, x + CS / 2, y + CS / 2 + 1); }
    }
    // serpent de l'adversaire : en transparence, sans collision
    if (G.duel && DUEL && DUEL.autre && DUEL.autre.s && DUEL.autre.s.length) {
      const h = serpent(DUEL.autre.s, DUEL.autre.prec, Math.min(1, (performance.now() - DUEL.autre.t) / 250), "#8b5cf6", "#a07cf8", 0.35, null);
      if (h) { ctx.save(); ctx.globalAlpha = 0.75; ctx.font = "900 12px Nunito, sans-serif"; ctx.textAlign = "center"; const w = ctx.measureText(DUEL.autre.name).width + 12; rond(h[0] - w / 2, h[1] - CS * 0.95 - 9, w, 18, 9, "#8b5cf6"); ctx.fillStyle = "#fff"; ctx.textBaseline = "middle"; ctx.fillText(DUEL.autre.name, h[0], h[1] - CS * 0.95); ctx.restore(); }
    }
    const a = G.fini || now < G.pause ? 1 : Math.min(1, (now - G.dernier) / G.c.tick);
    const clign = now < G.pause && G.pause !== Infinity && Math.floor(now / 120) % 2;
    if (!clign) serpent(G.corps, G.prec, a, "#2ec4b6", "#1fae9f", 1, G.dir);
    for (const f of G.effets) { ctx.save(); ctx.globalAlpha = Math.max(0, f.v); ctx.fillStyle = f.coul; ctx.font = "1000 20px Nunito, sans-serif"; ctx.textAlign = "center"; ctx.shadowColor = "rgba(20,8,40,.6)"; ctx.shadowBlur = 4; ctx.fillText(f.t, f.x, f.y); ctx.restore(); }
  }

  // ---------- duel ----------
  function peintAdv() {
    if (!DUEL || !G) return; const o = DUEL.autre;
    $("#advMoi").style.width = Math.min(100, G.nbMots / BUT * 100) + "%"; $("#advMoiN").textContent = "Toi " + G.nbMots + "/" + BUT;
    $("#advLui").style.width = o ? Math.min(100, o.m / BUT * 100) + "%" : "0"; $("#advLuiN").textContent = o ? o.name + " " + o.m + "/" + BUT + (o.out ? " (éliminé)" : "") : "…";
  }
  async function envoie() {
    if (!DUEL) return;
    try {
      const r = await A.api("snk", { op: "etat", code: DUEL.code, s: G ? G.corps.slice(0, 40) : [], m: G ? G.nbMots : 0, v: G ? G.vies : 3, fin: !!(G && G.fini) });
      recoit(r);
    } catch (e) {}
  }
  function recoit(r) {
    if (!r || !r.joueurs) return; DUEL.decal = (r.now || Date.now()) - Date.now(); DUEL.depart = r.depart; DUEL.code = r.code;
    const o = r.joueurs.find((j, i) => i !== r.moi);
    if (o) { const prev = DUEL.autre && DUEL.autre.s; DUEL.autre = Object.assign({}, o, { prec: prev, t: performance.now() }); }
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
  window.__sp = { etat: () => G, duel: () => DUEL };   // pour les tests automatiques
  A.init({
    cle: "serpent", nom: "Serpent des mots",
    regles: ["Lis la définition, puis <b>mange les lettres dans l'ordre</b> pour écrire le mot.", "Dirige le serpent en <b>glissant le doigt</b> ou avec les <b>flèches</b>. Il grandit à chaque bonne lettre.", "Mauvaise lettre, mur ou morsure : une vie en moins. 3 vies, 2 minutes.", "<b>En duel</b> : le serpent de ton adversaire passe en transparence. Le premier à 5 mots gagne."],
    niveaux: [["facile", "Facile"], ["normal", "Normal"], ["difficile", "Difficile"]],
    demarre,
  });
  // bouton « Défier un joueur » dans la fenêtre de départ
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
