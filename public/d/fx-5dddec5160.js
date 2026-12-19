/* 12/12 (Juvenal : « des artifices comme Candy Crush, des scintillements, du peps ») — effets communs à tous les jeux.
   Une seule toile transparente posée sur tout l'écran (elle ne capte aucun toucher) ; elle ne tourne que lorsqu'il y a quelque chose à dessiner.
   FX.etoiles(x, y, n)   étoiles à 4 branches qui scintillent (bonne réponse)
   FX.feu(x, y, gros)    gerbe de feu d'artifice : éclats colorés qui retombent en pailletant, plus des étoiles
   FX.spectacle(n)       feu d'artifice sur tout l'écran : fusées qui montent puis éclatent (victoire)
   FX.autour(el, n)      quelques étoiles autour d'un élément (score qui monte)
   FX.ici(n)             étoiles à l'endroit du dernier toucher (moins de 1,5 s), sinon au centre de l'écran
   Rien ne s'affiche si le téléphone demande moins d'animations. */
(() => {
  "use strict";
  const reduit = () => { try { return matchMedia("(prefers-reduced-motion: reduce)").matches || !!(window.MP_CF && MP_CF("calme")); } catch (e) { return false; } };
  const COUL = ["#ffd23f", "#ff6b6b", "#2ec4b6", "#8b5cf6", "#ff9f43", "#5ad1ff", "#ff7ad9", "#7cf5c4"];
  const MAX = 520;
  let cv = null, ctx = null, W = 0, H = 0, dpr = 1, P = [], raf = 0, last = 0, doigt = null;
  const hasard = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.floor(Math.random() * a.length)];

  addEventListener("pointerdown", e => { doigt = { x: e.clientX, y: e.clientY, t: performance.now() }; }, { capture: true, passive: true });

  function toile() {
    if (cv && cv.isConnected) return true; if (!document.body) return false;
    cv = document.createElement("canvas"); cv.className = "fx-toile"; cv.setAttribute("aria-hidden", "true");
    cv.style.cssText = "position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:2147483000";
    document.body.appendChild(cv); ctx = cv.getContext("2d"); taille(); return true;
  }
  function taille() { if (!cv) return; dpr = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  addEventListener("resize", taille);

  function ajoute(p) { if (P.length >= MAX) P.shift(); P.push(p); }
  function demarre() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(boucle); } }

  // une étoile à 4 branches, fines et longues, avec un cœur blanc : le « scintillement » des jeux de bonbons
  function etoile(x, y, r, rot, coul, a) {
    if (!(r > 0.2) || !(a > 0)) return; ctx.save(); ctx.globalAlpha = a; ctx.translate(x, y); ctx.rotate(rot);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.6); g.addColorStop(0, "rgba(255,255,255,.95)"); g.addColorStop(0.25, coul); g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r * 1.6, 0, 6.283); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.beginPath();
    for (let i = 0; i < 4; i++) { const an = i * Math.PI / 2; ctx.lineTo(Math.cos(an) * r * 2.2, Math.sin(an) * r * 2.2); ctx.lineTo(Math.cos(an + Math.PI / 4) * r * 0.32, Math.sin(an + Math.PI / 4) * r * 0.32); }
    ctx.closePath(); ctx.fill(); ctx.restore();
  }

  function boucle(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = "lighter";
    for (const p of P) {
      p.age += dt; const k = p.age / p.vie;
      if (p.type === "fusee") {
        p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 1100 * dt;
        ajoute({ type: "pt", x: p.x + hasard(-2, 2), y: p.y, vx: hasard(-20, 20), vy: hasard(20, 60), g: 120, r: hasard(1, 2), coul: "#ffe7a3", age: 0, vie: hasard(0.25, 0.45) });
        if (p.vy >= -40 || k >= 1) { p.age = p.vie; gerbe(p.x, p.y, p.gros); }
        continue;
      }
      p.vx *= Math.pow(p.frein || 1, dt * 60); p.vy = p.vy * Math.pow(p.frein || 1, dt * 60) + (p.g || 0) * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.type === "etoile") {
        if (p.age < 0) continue;   // étoile en attente de son tour
        const s = Math.sin(Math.min(1, k) * Math.PI), clign = 0.75 + 0.25 * Math.sin(p.age * 22 + p.ph);
        etoile(p.x, p.y, p.r * (0.4 + 0.8 * s), p.rot + p.age * p.vr, p.coul, Math.max(0, s * clign));
      } else {   // éclat : un point lumineux qui pailette en fin de vie
        let a = 1 - k; if (k > 0.55) a *= Math.random() < 0.5 ? 0.25 : 1;
        ctx.globalAlpha = Math.max(0, a); ctx.fillStyle = p.coul; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1 - 0.5 * k), 0, 6.283); ctx.fill();
        if (p.trace) { ctx.globalAlpha = Math.max(0, a * 0.35); ctx.strokeStyle = p.coul; ctx.lineWidth = p.r; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.06, p.y - p.vy * 0.06); ctx.stroke(); }
      }
    }
    ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
    P = P.filter(p => p.age < p.vie);
    if (P.length) raf = requestAnimationFrame(boucle); else { raf = 0; ctx.clearRect(0, 0, W, H); }
  }

  function etoiles(x, y, n, ecart) {
    if (reduit() || !toile()) return; n = n || 8; ecart = ecart || 46;
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = hasard(30, 150);
      ajoute({ type: "etoile", x: x + Math.cos(a) * hasard(0, ecart * 0.4), y: y + Math.sin(a) * hasard(0, ecart * 0.4), vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, g: 60, frein: 0.95,
        r: hasard(4, 8), rot: Math.random() * 3, vr: hasard(-3, 3), ph: Math.random() * 6, coul: pick(["#fff6c4", "#ffd23f", "#bff4ff", "#ffc6f0"]), age: -Math.random() * 0.12, vie: hasard(0.6, 1.1) }); }
    demarre();
  }
  function gerbe(x, y, gros) {
    const n = gros ? 84 : 56, c1 = pick(COUL), c2 = pick(COUL), v0 = gros ? 400 : 290;
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + hasard(-0.05, 0.05), v = v0 * hasard(0.55, 1);
      ajoute({ type: "pt", x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 150, frein: 0.965, r: hasard(2.2, 3.8), coul: i % 3 ? c1 : c2, trace: true, age: 0, vie: hasard(0.9, 1.5) }); }
    for (let i = 0; i < (gros ? 10 : 6); i++) { const a = Math.random() * 6.283, v = hasard(40, 160);
      ajoute({ type: "etoile", x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 40, frein: 0.95, r: hasard(5, 9), rot: Math.random() * 3, vr: hasard(-2, 2), ph: Math.random() * 6, coul: c1, age: -hasard(0, 0.3), vie: hasard(0.8, 1.3) }); }
  }
  function feu(x, y, gros) { if (reduit() || !toile()) return; gerbe(x, y, gros); demarre(); }
  function spectacle(n) {
    if (reduit() || !toile()) return; n = n || 6;
    for (let i = 0; i < n; i++) setTimeout(() => { if (!toile()) return; const x = hasard(W * 0.15, W * 0.85);
      ajoute({ type: "fusee", x, y: H + 10, vx: hasard(-40, 40), vy: -Math.sqrt(2 * 1100 * hasard(H * 0.4, H * 0.7)), gros: Math.random() < 0.4, age: 0, vie: 3 }); demarre(); }, i * hasard(260, 420));
    setTimeout(() => { for (let i = 0; i < 18; i++) etoiles(hasard(20, W - 20), hasard(20, H * 0.6), 1, 10); }, n * 300);
  }
  function autour(el, n) {
    if (!el || reduit()) return; const r = el.getBoundingClientRect(); if (!r.width) return;
    for (let i = 0; i < (n || 5); i++) etoiles(r.left + hasard(0, r.width), r.top + hasard(0, r.height), 1, 8);
  }
  function ici(n) { const d = doigt && performance.now() - doigt.t < 1500 ? doigt : { x: innerWidth / 2, y: innerHeight * 0.45 }; etoiles(d.x, d.y, n || 10); }
  window.FX = { etoiles, feu, spectacle, autour, ici, doigt: () => doigt };
})();
