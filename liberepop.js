// 24/12 : Libère Pop, 2e défi du jour (/libere-pop). Le joueur envoie ses coups : le serveur les rejoue sur la grille,
// il compte lui-même les coups et les étoiles. Progression gardée avec le pseudo (p.lp), points au classement, classement du jour.
// Points : défi du jour ★ 10, ★★ 15, ★★★ 20 ; niveau ★ 4, ★★ 6, ★★★ 8 (seulement ce qui s'ajoute quand on fait mieux). 150 par jour au plus.
// Classement du jour : la 1re réussite compte ; d'abord sans indice, puis le moins de coups, puis le plus rapide.
const crypto = require("crypto"), JOURS = require("./outils/liberepop/jours.json"), NIV = require("./outils/liberepop/niv.json");
const DEB = Date.UTC(2026, 11, 22), PALIER = [2, 0, 0, 1, 1, 1, 2], PJ = [0, 10, 15, 20], PN = [0, 4, 6, 8];   // mêmes DEB et PALIER que dans la page
const numDe = jour => Math.round((Date.UTC(+jour.slice(0, 4), +jour.slice(4, 6) - 1, +jour.slice(6, 8)) - DEB) / 864e5) + 1;
const palier = n => PALIER[new Date(DEB + (n - 1) * 864e5).getUTCDay()];
function grilleDuJour(n) { const k = palier(n); let r = 0; for (let i = 1; i < n; i++) if (palier(i) === k) r++; return JOURS[k][r % JOURS[k].length]; }
function lire(s) { const m = {}; [...s].forEach((c, i) => { if (c !== ".") (m[c] = m[c] || []).push(i); }); return Object.keys(m).sort().map(k => { const a = m[k], h = a[1] - a[0] === 1; return { h, f: h ? a[0] / 6 | 0 : a[0] % 6, s: h ? a[0] % 6 : a[0] / 6 | 0, n: a.length }; }); }
// coups = « A4C0… » (bloc, case d'arrivée). Rend le nombre de coups si tout est permis et que Pop sort, sinon 0
function rejoue(grille, coups) {
  if (!/^([A-Z][0-5]){1,500}$/.test(coups)) return 0;
  const e = lire(grille), cases = (b, s) => Array.from({ length: b.n }, (_, k) => b.h ? b.f * 6 + s + k : (s + k) * 6 + b.f);
  for (let i = 0; i < coups.length; i += 2) {
    const j = coups.charCodeAt(i) - 65, b = e[j], s = +coups[i + 1]; if (!b || s === b.s || s + b.n > 6) return 0;
    const occ = new Set(e.flatMap((o, x) => x === j ? [] : cases(o, o.s))); for (let q = Math.min(s, b.s); q <= Math.max(s, b.s); q++) if (cases(b, q).some(c => occ.has(c))) return 0;
    b.s = s; if (!j && s === 4) return i + 2 === coups.length ? coups.length / 2 : 0;
  }
  return 0;
}
const etoiles = (c, min, aide) => Math.min(aide ? 2 : 3, c <= min ? 3 : c <= Math.ceil(min * 1.4) ? 2 : 1);
const ent = (v, max) => { const n = Math.floor(Number(v)); return n > 0 ? Math.min(n, max) : 0; };
// progression = { e: étoiles des 100 niveaux, c: meilleurs coups « 3,5,… », j: { jour: [coups, étoiles] }, pe / pj: étoiles déjà payées }
function propre(o) {
  o = o && typeof o === "object" ? o : {}; const et = v => String(v || "").replace(/[^0-3]/g, "0").slice(0, 100).padEnd(100, "0"), c = String(o.c || "").split(","), j = {};
  if (o.j && typeof o.j === "object") for (const k of Object.keys(o.j).filter(k => /^\d{1,5}$/.test(k)).sort((a, b) => b - a).slice(0, 400)) { const v = o.j[k]; if (Array.isArray(v) && ent(v[0], 500) && ent(v[1], 3)) j[k] = [ent(v[0], 500), ent(v[1], 3)]; }
  return { e: et(o.e), c: Array.from({ length: 100 }, (_, i) => ent(c[i], 500)).join(","), j, pe: et(o.pe), pj: Array.isArray(o.pj) ? [ent(o.pj[0], 99999), ent(o.pj[1], 3)] : [0, 0] };
}
const mieux = (a, b) => !a ? b : !b ? a : [Math.min(a[0], b[0]), Math.max(a[1], b[1])];
function reunit(a, b) {   // deux appareils : on garde le meilleur des deux
  const x = propre(a), y = propre(b), cx = x.c.split(","), cy = y.c.split(","), j = { ...x.j };
  for (const k in y.j) j[k] = mieux(j[k], y.j[k]);
  return propre({ e: [...x.e].map((v, i) => v > y.e[i] ? v : y.e[i]).join(""), c: cx.map((v, i) => +v && +cy[i] ? Math.min(v, cy[i]) : +v || +cy[i]).join(","), j, pe: x.pe, pj: x.pj });
}
module.exports = ({ redis, REDIS, parisDay, normPseudo, PSEUDO_RE, getPlayer, tokOk, isGuest, savePlayer, addPoints, journal, statAdd, locked, fail, CAP }) => {
  const OUV = new Map(), MEM = new Map(), DUREE = "259200";
  const vue = (name, d) => ({ name, c: d.c || 0, a: d.a ? 1 : 0 });
  async function classement(n, moi) {
    const K = "lpj:" + n;
    if (!REDIS) { const l = [...(MEM.get(n) || new Map())].sort((a, b) => a[1].s - b[1].s), k = moi ? l.findIndex(x => x[0] === moi) : -1; return { nb: l.length, top: l.slice(0, 10).map(x => vue(...x)), moi: k < 0 ? null : { ...vue(...l[k]), rang: k + 1 } }; }
    const [nb, noms] = await Promise.all([redis(["ZCARD", K]), redis(["ZRANGE", K, "0", "9"])]), J = v => { try { return JSON.parse(v || "{}"); } catch { return {}; } };
    const det = noms && noms.length ? await redis(["HMGET", K + ":d", ...noms]) : [], r = { nb: Number(nb) || 0, top: (noms || []).map((x, i) => vue(x, J(det[i]))), moi: null };
    if (moi) { const v = await redis(["HGET", K + ":d", moi]); if (v) r.moi = { ...vue(moi, J(v)), rang: (Number(await redis(["ZRANK", K, moi])) || 0) + 1 }; }
    return r;
  }
  async function classe(n, name, c, a, sec) {
    const s = a * 1000 + c + Math.min(sec, 3599) / 3600, d = { c, a, s };
    if (!REDIS) { const m = MEM.get(n) || new Map(); if (!m.has(name)) m.set(name, d); MEM.set(n, m); for (const k of MEM.keys()) if (k < n - 2) MEM.delete(k); return; }
    const K = "lpj:" + n; if (Number(await redis(["HSETNX", K + ":d", name, JSON.stringify(d)])) !== 1) return;
    await redis(["ZADD", K, String(s), name]); for (const k of [K, K + ":d"]) redis(["EXPIRE", k, DUREE]).catch(() => {});
  }
  return async function api(b, out, ip) {
    const kc = "lp:" + ip; if (locked(kc)) return out(429, { error: "trop", msg: "Réessaie dans un instant." }); fail(kc, 120, 60e3);
    const name = normPseudo(b.name), auj = numDe(parisDay()); let p = null;
    if (PSEUDO_RE.test(name) && b.token && !isGuest(name)) { try { const q = await getPlayer(name); if (tokOk(q, b.token)) p = q; } catch {} }
    if (b.op === "etat") return out(200, { n: auj, ...(await classement(auj, p ? name : null)) });
    if (b.op === "sync") {
      if (!p) return out(200, { invite: 1 });
      const lp = reunit(p.lp, b); if (JSON.stringify(lp) !== JSON.stringify(p.lp)) { p.lp = lp; savePlayer(name); }
      return out(200, { e: lp.e, c: lp.c, j: lp.j });
    }
    const m = /^([jn])(\d{1,5})$/.exec(String(b.id || "")), n = m ? +m[2] : 0; if (!m || n < 1 || n > (m[1] === "n" ? 100 : auj)) return out(400, { error: "id" });
    if (b.op === "start") {   // les parties sans pseudo sont ouvertes aussi : elles servent seulement au suivi
      const gid = crypto.randomBytes(9).toString("base64url"); OUV.set(gid, { name: p ? name : null, id: m[0], t0: Date.now() });
      if (OUV.size > 5000) for (const [k, v] of OUV) if (Date.now() - v.t0 > 7200e3) OUV.delete(k);
      statAdd("liberepop:ouverte-solo"); return out(200, { gid });
    }
    if (b.op === "fin") {
      const g = OUV.get(String(b.gid || "")); if (!g || g.id !== m[0] || g.name !== (p ? name : null)) return out(200, { gain: 0, refus: "partie inconnue" });
      const [min, grille] = m[1] === "n" ? NIV[n - 1] : grilleDuJour(n), c = rejoue(grille, String(b.coups || "")), sec = (Date.now() - g.t0) / 1000, a = b.aide ? 1 : 0;
      if (!c || sec < c * 0.25) return out(200, { gain: 0, refus: "coups" });
      OUV.delete(String(b.gid)); statAdd("liberepop:finie"); if (!p) return out(200, { gain: 0, invite: 1, ...(m[0] === "j" + auj ? { jour: await classement(auj, null) } : {}) });
      const et = etoiles(c, min, a), lp = propre(p.lp); let pts = 0;
      if (m[1] === "n") { const paye = +lp.pe[n - 1]; if (et > paye) { pts = PN[et] - PN[paye]; lp.pe = lp.pe.slice(0, n - 1) + et + lp.pe.slice(n); } const t = lp.c.split(","); t[n - 1] = +t[n - 1] ? Math.min(t[n - 1], c) : c; lp.c = t.join(","); if (et > +lp.e[n - 1]) lp.e = lp.e.slice(0, n - 1) + et + lp.e.slice(n); }
      else { lp.j[n] = mieux(lp.j[n], [c, et]); if (n === auj) { const paye = lp.pj[0] === n ? lp.pj[1] : 0; if (et > paye) { pts = PJ[et] - PJ[paye]; lp.pj = [n, et]; } await classe(n, name, c, a, sec); } }
      p.lp = lp; p.act = p.act && typeof p.act === "object" ? p.act : {}; const jour = parisDay(), k = p.act.liberepop && p.act.liberepop.d === jour ? p.act.liberepop : { d: jour, p: 0, n: 0 };
      const add = Math.max(0, Math.min(pts, CAP - k.p)); k.p += add; k.n++; p.act.liberepop = k;
      let gain = 0; if (add) gain = await addPoints(name, p, "liberepop", add, { sc: c }); else journal(p, { g: "liberepop", pts: 0, sc: c }); savePlayer(name);
      return out(200, { gain: Math.round(gain * 10) / 10, et, plafond: k.p >= CAP, ...(m[0] === "j" + auj ? { jour: await classement(auj, name) } : {}) });
    }
    return out(400, { error: "op" });
  };
};
Object.assign(module.exports, { grilleDuJour, rejoue, numDe, lire, JOURS, NIV });
