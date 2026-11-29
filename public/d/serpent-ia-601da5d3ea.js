// 29/11 : cerveau des serpents-robots du Serpent des mots — partagé entre le jeu (navigateur) et l'entraînement (Node).
// Perception : 16 rayons répartis sur 270° devant la tête ; chacun renvoie la proximité (0 = rien, 1 = collé) du mur ou du corps
// d'un serpent le plus proche dans la direction du rayon, jusqu'à PORTEE unités. Plus la direction de la lettre la plus proche
// (sinus et cosinus de l'angle relatif) et sa proximité.
// Décision : petit réseau de neurones (19 entrées → 10 neurones tanh → 2 sorties) : virage [-1, 1] et turbo (> 0,5).
// Les poids sont trouvés par neuroévolution (outils/appli/entraine_ia.js) et rangés dans serpent_ia_poids.json.
(function (racine) {
  "use strict";
  const NR = 16, PORTEE = 34, ENT = NR + 3, CACHE = 10, SORT = 2;
  const TAILLE = ENT * CACHE + CACHE + CACHE * SORT + SORT;   // nombre de poids
  // distance le long d'un rayon (origine o, direction d unitaire) jusqu'au cercle (c, r), ou Infinity
  function rayCercle(ox, oy, dx, dy, cx, cy, r) {
    const fx = cx - ox, fy = cy - oy, t = fx * dx + fy * dy; if (t < 0) return Infinity;
    const p2 = fx * fx + fy * fy - t * t, r2 = r * r; if (p2 > r2) return Infinity;
    return t - Math.sqrt(r2 - p2);
  }
  function rayMur(ox, oy, dx, dy, W, H) {
    let t = Infinity;
    if (dx > 1e-6) t = Math.min(t, (W - ox) / dx); else if (dx < -1e-6) t = Math.min(t, -ox / dx);
    if (dy > 1e-6) t = Math.min(t, (H - oy) / dy); else if (dy < -1e-6) t = Math.min(t, -oy / dy);
    return t;
  }
  // monde : { W, H, serpents: [{ x, y, a, corps: [[x,y],…], r }], lettres: [{ x, y }] } ; moi : le serpent qui perçoit
  function capteurs(moi, monde, sortie) {
    const e = sortie || new Float32Array(ENT);
    for (let i = 0; i < NR; i++) {
      const ang = moi.a + (-0.75 + 1.5 * i / (NR - 1)) * Math.PI, dx = Math.cos(ang), dy = Math.sin(ang);
      let t = rayMur(moi.x, moi.y, dx, dy, monde.W, monde.H);
      for (const s of monde.serpents) {
        if (!s.vivant && s.vivant !== undefined) continue;
        const C = s.corps, pas = C.length > 40 ? 2 : 1;
        for (let k = (s === moi ? 8 : 0); k < C.length; k += pas) {
          const p = C[k], ddx = p[0] - moi.x, ddy = p[1] - moi.y; if (ddx * ddx + ddy * ddy > (PORTEE + 4) * (PORTEE + 4)) continue;
          const d = rayCercle(moi.x, moi.y, dx, dy, p[0], p[1], s.r); if (d < t) t = d;
        }
      }
      e[i] = t >= PORTEE ? 0 : 1 - Math.max(0, t) / PORTEE;
    }
    let best = null, bd = Infinity; for (const l of monde.lettres) { const d = (l.x - moi.x) ** 2 + (l.y - moi.y) ** 2; if (d < bd) { bd = d; best = l; } }
    if (best) { const rel = Math.atan2(best.y - moi.y, best.x - moi.x) - moi.a; e[NR] = Math.sin(rel); e[NR + 1] = Math.cos(rel); e[NR + 2] = Math.max(0, 1 - Math.sqrt(bd) / 120); }
    else { e[NR] = 0; e[NR + 1] = 0; e[NR + 2] = 0; }
    return e;
  }
  function pense(poids, e) {
    let k = 0; const h = new Float32Array(CACHE);
    for (let j = 0; j < CACHE; j++) { let s = 0; for (let i = 0; i < ENT; i++) s += e[i] * poids[k++]; h[j] = Math.tanh(s + poids[ENT * CACHE + j]); }
    k = ENT * CACHE + CACHE; const o = [0, 0];
    for (let m = 0; m < SORT; m++) { let s = 0; for (let j = 0; j < CACHE; j++) s += h[j] * poids[k++]; o[m] = s; }
    for (let m = 0; m < SORT; m++) o[m] += poids[k++];
    return { virage: Math.tanh(o[0]), turbo: 1 / (1 + Math.exp(-o[1])) };
  }
  const API = { NR, PORTEE, ENT, TAILLE, capteurs, pense };
  if (typeof module !== "undefined" && module.exports) module.exports = API; else racine.SERPENT_IA = API;
})(typeof window !== "undefined" ? window : globalThis);

window.SERPENT_POIDS=[1.084,0.474,1.183,0.372,1.414,0.733,0.375,0.989,0.208,-0.372,-1.007,-0.528,-0.21,-0.299,-0.972,-2.505,2.044,-1.144,0.425,-0.988,1.53,-0.373,1.28,-0.335,-0.423,1.831,2.381,1.009,0.872,0.355,0.884,0.15,-0.8,1.271,0.376,1.299,0.838,-0.91,0.521,-0.94,0.321,-0.621,-0.901,0.241,-0.483,1.584,-1.837,0.362,2.51,0.669,0.985,-0.504,0.856,0.835,-1.691,0.198,-1.952,0.535,0.598,1.366,2.132,1.254,1.856,1.483,-0.019,0.635,-1.162,-0.782,-1.318,-0.303,-0.874,-1.562,-2.046,1.873,-1.074,-0.135,-0.244,-0.192,0.5,0.038,-0.184,-0.715,0.276,0.796,-1.175,-1.194,-0.826,-1.897,0.244,0.984,0.055,-0.414,2.276,1.286,0.107,-0.735,0.232,-2.476,0.608,-0.214,-1.188,-1.567,-0.891,0.554,0.952,0.173,0.639,1.192,0.796,1.242,-0.585,-1.201,0.476,-0.501,0.732,0.177,1.227,1.436,0.752,1.076,-0.026,0.15,-1.32,-0.471,0.125,-1.302,-3.335,-0.859,-0.66,0.017,1.971,0.445,-0.066,-0.774,-0.486,0.03,-0.781,1.339,1.183,0.202,0.671,1.992,0.485,1.194,0.6,0.742,-0.3,-0.847,-0.694,-2.737,-1.562,-1.616,-1.513,1.285,-0.767,1.097,-0.689,-0.64,-0.78,-0.229,-0.289,-0.739,0.389,1.28,-0.412,-1.559,-0.525,-1.361,-0.433,1.33,-1.485,1.395,-0.797,0.678,-0.006,1.115,0.462,-0.484,-1.969,0.659,1.136,-0.506,-0.933,-0.121,0.671,-0.169,-0.083,-0.431,-0.423,1.005,-0.778,-0.061,-0.614,-0.898,-1.415,-0.691,1.351,1.605,-1.393,0.142,0.855,0.39,-0.225,2.192,1.786,-0.545,0.226,-1.777,-0.13,0.483,-1.275,-0.584,-0.167,-0.159,0.069,0.973,1.318,-1.775,-0.925,-0.651,1.375,-0.816];