// Rébus Pop (/rebus-pop) : progression gardée avec le pseudo, points au classement, suivi niveau par niveau.
// p.reb = { f: { niveau: étoiles 1 à 3 }, or: { niveau: 1 } }. Tout ne fait que monter : deux appareils se réunissent en gardant le meilleur.
// Points : 10, 15 ou 20 selon les étoiles, et seulement la différence si le joueur s'améliore ; +10 pour une carte en or
// (expression trouvée avant l'énigme, au premier passage). 150 par jour au plus, comme les autres jeux.
const crypto = require("crypto");
const IDS = ["rire", "coeur", "rose", "gros", "envers", "voir", "chaises", "pot", "nuit", "cheveux", "tour", "points", "poire", "cercle", "double", "tomber", "conscience", "peur", "mesures", "cheval", "wdodo", "wpoire", "wtoit"];
const PTS = [0, 10, 15, 20], OR = 10, MIN_MS = 2500;   // une partie plus courte n'est pas comptée
const objet = o => o && typeof o === "object" && !Array.isArray(o) ? o : {};
function lit(o) {   // état propre, quelle que soit la provenance
  const f = {}, or = {}, a = objet(objet(o).f), b = objet(objet(o).or);
  for (const k of IDS) { const n = Math.floor(Number(a[k])); if (n >= 1) f[k] = Math.min(3, n); if (b[k] && f[k]) or[k] = 1; }
  return { f, or };
}
function reunit(x, y) { const a = lit(x), b = lit(y); for (const k in b.f) a.f[k] = Math.max(a.f[k] || 0, b.f[k]); Object.assign(a.or, b.or); return a; }
module.exports = d => {
  const POSES = new Map();
  async function api(b, out, ip) {
    const kc = "reb:" + ip; if (d.locked(kc)) return out(429, { error: "trop", msg: "Réessaie dans un instant." }); d.fail(kc, 120, 60e3);
    const name = d.normPseudo(b.name); let p = null;
    if (d.PSEUDO_RE.test(name) && b.token) { try { const q = await d.getPlayer(name); if (d.tokOk(q, b.token)) p = q; } catch {} }
    if (b.op === "sync") {
      if (!p || d.isGuest(name)) return out(200, { invite: 1 });
      const reb = reunit(p.reb, b); if (JSON.stringify(reb) !== JSON.stringify(p.reb)) { p.reb = reb; d.savePlayer(name); }
      return out(200, { reb });
    }
    const n = String(b.n || ""); if (!IDS.includes(n)) return out(400, { error: "niveau" });
    if (b.op === "start") {   // les parties sans pseudo sont ouvertes aussi : elles servent au suivi
      const gid = crypto.randomBytes(9).toString("base64url"); POSES.set(gid, { n, t0: Date.now() });
      if (POSES.size > 3000) for (const [k, v] of POSES) if (Date.now() - v.t0 > 3600e3) POSES.delete(k);
      d.statAdd("rebus:ouverte-solo"); d.statAdd("reb:" + n + ":joue"); return out(200, { gid });
    }
    if (b.op === "fin") {
      const g = POSES.get(String(b.gid || "")); if (!g || g.n !== n) return out(200, { gain: 0, refus: "partie inconnue" });
      POSES.delete(String(b.gid)); const et = Math.max(1, Math.min(3, Math.floor(Number(b.et)) || 1)), long = Date.now() - g.t0 >= MIN_MS;
      d.statAdd("rebus:finie"); d.statAdd("reb:" + n + ":reussi"); if (b.or) d.statAdd("reb:" + n + ":or");
      if (!p) return out(200, { gain: 0, invite: 1 });
      const reb = lit(p.reb), avant = reb.f[n] || 0; let pts = 0;
      if (long) { if (et > avant) { pts = PTS[et] - PTS[avant]; reb.f[n] = et; } if (b.or && !avant) { pts += OR; reb.or[n] = 1; } }
      p.reb = reb; const day = new Date(Date.now() + 3600e3).toISOString().slice(0, 10); p.act = objet(p.act); const j = p.act.rebus && p.act.rebus.d === day ? p.act.rebus : { d: day, p: 0, n: 0 };
      const add = Math.max(0, Math.min(pts, d.CAP - j.p)); j.p += add; j.n++; p.act.rebus = j;
      let gain = 0; if (add) gain = await d.addPoints(name, p, "rebus", add); else d.journal(p, { g: "rebus", pts: 0 }); d.savePlayer(name);
      return out(200, { gain: Math.round(gain * 10) / 10, plafond: j.p >= d.CAP, jour: j.p, ...(d.isGuest(name) ? { invite: 1 } : {}) });
    }
    return out(400, { error: "op" });
  }
  api.reprend = (p, g) => { if (g.reb) p.reb = reunit(p.reb, g.reb); };   // un invité crée son pseudo : sa progression le suit
  return api;
};
Object.assign(module.exports, { IDS, lit, reunit });
