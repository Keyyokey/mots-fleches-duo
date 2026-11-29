// 29/11 : entraînement des serpents-robots par neuroévolution (algorithme génétique sur les poids du réseau de serpent_ia.js).
// Chaque cerveau joue des manches dans l'arène du jeu (100 × 150 unités, mêmes vitesses) avec deux serpents « obstacles »
// qui se promènent et des lettres à manger. Note = secondes de survie + 8 par lettre mangée ; une collision termine la manche.
// Usage : node outils/appli/entraine_ia.js [générations]   → écrit outils/appli/serpent_ia_poids.json
"use strict";
const IA = require("./serpent_ia.js"), fs = require("fs"), path = require("path");
const W = 100, H = 150, DT = 1 / 30, V = 15, VIR = 3.0, R = 1.8, ESP = 1.4, LONG = 16;
let graine = 12345; const hasard = () => { graine = (graine * 1103515245 + 12345) % 2147483648; return graine / 2147483648; };
function serpent(x, y, a) { const s = { x, y, a, r: R, corps: [], vivant: true }; for (let i = 0; i < LONG; i++) s.corps.push([x - Math.cos(a) * ESP * i, y - Math.sin(a) * ESP * i]); return s; }
function avance(s, virage, vit) {
  s.a += virage * VIR * DT; s.x += Math.cos(s.a) * vit * DT; s.y += Math.sin(s.a) * vit * DT;
  const t = s.corps[0]; if ((s.x - t[0]) ** 2 + (s.y - t[1]) ** 2 >= ESP * ESP) { s.corps.unshift([s.x, s.y]); s.corps.length = Math.min(s.corps.length, s.long || LONG); }
}
function manche(poids, g0) {
  graine = g0; const moi = serpent(20 + hasard() * 60, 30 + hasard() * 90, hasard() * 6.28);
  const obs = [serpent(15 + hasard() * 70, 15 + hasard() * 120, hasard() * 6.28), serpent(15 + hasard() * 70, 15 + hasard() * 120, hasard() * 6.28)];
  obs.forEach(o => { o.long = 30; o.phase = hasard() * 6; });
  const lettres = []; const pose = () => lettres.push({ x: 8 + hasard() * 84, y: 8 + hasard() * 134 }); for (let i = 0; i < 4; i++) pose();
  const monde = { W, H, serpents: [moi, ...obs], lettres }; const e = new Float32Array(IA.ENT);
  let t = 0, manges = 0;
  for (let pas = 0; pas < 45 / DT; pas++) {
    t += DT;
    for (const o of obs) { // obstacles : promenade sinueuse qui évite les murs
      let v = Math.sin(t * 0.9 + o.phase) * 0.6; const cx = W / 2 - o.x, cy = H / 2 - o.y;
      if (o.x < 14 || o.x > W - 14 || o.y < 14 || o.y > H - 14) { const rel = Math.atan2(cy, cx) - o.a; v = Math.sign(Math.sin(rel)); }
      avance(o, v, V * 0.8);
    }
    const d = IA.pense(poids, IA.capteurs(moi, monde, e));
    avance(moi, d.virage, d.turbo > 0.5 ? V * 1.6 : V);
    if (moi.x < R || moi.y < R || moi.x > W - R || moi.y > H - R) return t + manges * 8 - 10;
    for (const o of obs) for (const p of o.corps) if ((p[0] - moi.x) ** 2 + (p[1] - moi.y) ** 2 < (2 * R) ** 2) return t + manges * 8 - 10;
    for (let i = lettres.length - 1; i >= 0; i--) if ((lettres[i].x - moi.x) ** 2 + (lettres[i].y - moi.y) ** 2 < 16) { lettres.splice(i, 1); manges++; pose(); }
  }
  return t + manges * 8;
}
const N = 120, ELITE = 10, GEN = Number(process.argv[2]) || 70;
const nouveau = () => Float32Array.from({ length: IA.TAILLE }, () => (Math.random() * 2 - 1) * 0.8);
let pop = Array.from({ length: N }, nouveau), meilleur = null, mNote = -1e9;
for (let g = 0; g < GEN; g++) {
  const graines = [g * 7 + 1, g * 7 + 2, g * 7 + 3, g * 7 + 4, 999 + g, 5000 + g];
  const notes = pop.map(p => graines.reduce((s, x) => s + manche(p, x * 7919), 0) / graines.length);
  const ordre = notes.map((n, i) => [n, i]).sort((a, b) => b[0] - a[0]);
  if (ordre[0][0] > mNote) { mNote = ordre[0][0]; meilleur = pop[ordre[0][1]].slice(); }
  if (g % 5 === 0 || g === GEN - 1) console.log("génération", g, "meilleure note", ordre[0][0].toFixed(1), "médiane", ordre[N >> 1][0].toFixed(1));
  const choisit = () => { let b = Math.floor(Math.random() * N); for (let k = 0; k < 3; k++) { const c = Math.floor(Math.random() * N); if (notes[c] > notes[b]) b = c; } return pop[b]; };
  const suiv = ordre.slice(0, ELITE).map(([, i]) => pop[i].slice());
  while (suiv.length < N) {
    const a = choisit(), b = choisit(), e = new Float32Array(IA.TAILLE);
    for (let i = 0; i < e.length; i++) { e[i] = Math.random() < 0.5 ? a[i] : b[i]; if (Math.random() < 0.08) e[i] += (Math.random() * 2 - 1) * 0.5; }
    suiv.push(e);
  }
  pop = suiv;
}
// contrôle final sur des manches jamais vues
const ctl = [1, 2, 3, 4, 5, 6, 7, 8].map(k => manche(meilleur, 777777 + k * 31));
console.log("contrôle (8 manches neuves, 45 s max) :", ctl.map(x => x.toFixed(0)).join(" "));
fs.writeFileSync(path.join(__dirname, "serpent_ia_poids.json"), JSON.stringify({ _aide: "poids du cerveau des serpents-robots (neuroévolution, " + GEN + " générations, note " + mNote.toFixed(1) + ")", poids: Array.from(meilleur, x => Math.round(x * 1000) / 1000) }));
console.log("écrit serpent_ia_poids.json");
