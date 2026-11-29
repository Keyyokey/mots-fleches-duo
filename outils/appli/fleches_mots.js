// Mots fléchés : lecture d'une grille (repris de l'ancienne page du site, 29/11) — partagé par l'appli et le serveur.
// Une grille : nr × nc cases ; k = solution encodée (base64, à l'envers) ; « # » = case définition, « @ » = case image ;
// clues["r,c"] = [[texte, sens], …] avec sens R (à droite), D (en dessous), RD (commence à droite, descend), DR (commence dessous, va à droite).
(function (racine) {
  "use strict";
  const b64 = s => typeof atob === "function" ? atob(s) : Buffer.from(s, "base64").toString("latin1");
  function lit(def) {
    const NR = def.nr || 10, NC = def.nc || 10, K = b64(def.k).split("").reverse().join(""), sol = {}, toutes = [];
    const estQ = (r, c) => { const ch = K[r * NC + c]; return ch === "#" || ch === "@"; };
    for (let r = 0; r < NR; r++) for (let c = 0; c < NC; c++) { const ch = K[r * NC + c]; if (ch !== "#" && ch !== "@") { sol[r + "," + c] = ch; toutes.push(r + "," + c); } }
    const mots = [];
    for (const k in def.clues) {
      const [r, c] = k.split(",").map(Number);
      def.clues[k].forEach(([t, a], i) => {
        let sr = r, sc = c, dr = 0, dc = 0;
        if (a === "R") { sc = c + 1; dc = 1; } else if (a === "D") { sr = r + 1; dr = 1; } else if (a === "RD") { sc = c + 1; dr = 1; } else { sr = r + 1; dc = 1; }
        const cases = []; let rr = sr, cc = sc; while (rr < NR && cc < NC && !estQ(rr, cc)) { cases.push(rr + "," + cc); rr += dr; cc += dc; }
        if (cases.length) mots.push({ id: mots.length, def: t.replace(/-\n/g, "").replace(/\n/g, " "), sens: dc ? "h" : "v", cases, q: k, qi: i, fl: a });
      });
    }
    const juste = (k, l) => { const a = def.alt && def.alt[k]; if (a === "*") return true; if (a) return a.includes(l); return l === sol[k]; };
    return { NR, NC, K, sol, toutes, mots, estQ, juste, case: (r, c) => K[r * NC + c] };
  }
  const API = { lit };
  if (typeof module !== "undefined" && module.exports) module.exports = API; else racine.FLECHES = API;
})(typeof self !== "undefined" ? self : this);
