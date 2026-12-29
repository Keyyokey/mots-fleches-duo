// 24/12 : ce que partagent les défis du jour qui ont leur page (Libère Pop, La Ronde) : numéro du jour, parties signées,
// progression gardée avec le pseudo, points au classement, classement du jour (3 jours gardés).
// Points : défi du jour ★ 10, ★★ 15, ★★★ 20 ; niveau ★ 4, ★★ 6, ★★★ 8 (seulement ce qui s'ajoute quand on fait mieux). 150 par jour et par jeu au plus.
// Classement du jour : la 1re réussite compte ; d'abord le moins d'indices, puis le meilleur résultat, puis le plus rapide.
const crypto = require("crypto"), PALIER = [2, 0, 0, 1, 1, 1, 2], PJ = [0, 10, 15, 20], PN = [0, 4, 6, 8], NB = 100, DUREE = "259200";   // PALIER : même liste dans outils/defis/commun.js
const ent = (v, max) => { const n = Math.floor(Number(v)); return n > 0 ? Math.min(n, max) : 0; };
const mieux = (a, b) => !a ? b : !b ? a : [Math.min(a[0], b[0]), Math.max(a[1], b[1])];
// calendrier : n° du défi pour un jour « 20261224 », et grille du jour (plus dure en fin de semaine)
function calendrier(DEB, JOURS) {
  const numDe = jour => Math.round((Date.UTC(+jour.slice(0, 4), +jour.slice(4, 6) - 1, +jour.slice(6, 8)) - DEB) / 864e5) + 1, palier = n => PALIER[new Date(DEB + (n - 1) * 864e5).getUTCDay()];
  const grilleDuJour = n => { const k = palier(n); let r = 0; for (let i = 1; i < n; i++) if (palier(i) === k) r++; return JOURS[k][r % JOURS[k].length]; };
  return { numDe, grilleDuJour };
}
// jeu = { nom (route, suivi), champ (dans le joueur), red (clé Redis), max (plus grand résultat), numDe, grilleDuJour, NIV,
//   ouvre(grille) → ce que le navigateur reçoit au départ, juge(grille, demande, secondes) → { c: résultat (petit = mieux), et: étoiles, a: indices, s, plus: points en plus } ou null }
function defi(jeu, { redis, REDIS, SECRET, parisDay, normPseudo, PSEUDO_RE, getPlayer, tokOk, isGuest, savePlayer, addPoints, journal, statAdd, locked, fail, CAP }) {
  const MEM = new Map(), CLE = SECRET || crypto.randomBytes(24).toString("hex"), signe = t => crypto.createHmac("sha256", CLE).update(jeu.nom + "|" + t).digest("base64url").slice(0, 22);
  const J = v => { try { return JSON.parse(v || "{}"); } catch { return {}; } }, vue = (name, d) => ({ name, c: d.c || 0, a: d.a || 0 });
  // progression = { e: étoiles des 100 niveaux, c: meilleurs résultats « 3,5,… », j: { jour: [résultat, étoiles] }, pe / pj: étoiles déjà payées }
  function propre(o) {
    o = o && typeof o === "object" ? o : {}; const et = v => String(v || "").replace(/[^0-3]/g, "0").slice(0, NB).padEnd(NB, "0"), c = String(o.c || "").split(","), j = {};
    if (o.j && typeof o.j === "object") for (const k of Object.keys(o.j).filter(k => /^\d{1,5}$/.test(k)).sort((a, b) => b - a).slice(0, 400)) { const v = o.j[k]; if (Array.isArray(v) && ent(v[0], jeu.max) && ent(v[1], 3)) j[k] = [ent(v[0], jeu.max), ent(v[1], 3)]; }
    return { e: et(o.e), c: Array.from({ length: NB }, (_, i) => ent(c[i], jeu.max)).join(","), j, pe: et(o.pe), pj: Array.isArray(o.pj) ? [ent(o.pj[0], 99999), ent(o.pj[1], 3)] : [0, 0] };
  }
  function reunit(a, b) {   // deux appareils : on garde le meilleur des deux
    const x = propre(a), y = propre(b), cx = x.c.split(","), cy = y.c.split(","), j = { ...x.j };
    for (const k in y.j) j[k] = mieux(j[k], y.j[k]);
    return propre({ e: [...x.e].map((v, i) => v > y.e[i] ? v : y.e[i]).join(""), c: cx.map((v, i) => +v && +cy[i] ? Math.min(v, cy[i]) : +v || +cy[i]).join(","), j, pe: x.pe, pj: x.pj });
  }
  async function classement(n, moi) {
    const K = jeu.red + ":" + n;
    if (!REDIS) { const l = [...(MEM.get(n) || new Map())].sort((a, b) => a[1].s - b[1].s), k = moi ? l.findIndex(x => x[0] === moi) : -1; return { nb: l.length, top: l.slice(0, 10).map(x => vue(...x)), moi: k < 0 ? null : { ...vue(...l[k]), rang: k + 1 } }; }
    const [nb, noms] = await Promise.all([redis(["ZCARD", K]), redis(["ZRANGE", K, "0", "9"])]);
    const det = noms && noms.length ? await redis(["HMGET", K + ":d", ...noms]) : [], r = { nb: Number(nb) || 0, top: (noms || []).map((x, i) => vue(x, J(det[i]))), moi: null };
    if (moi) { const v = await redis(["HGET", K + ":d", moi]); if (v) r.moi = { ...vue(moi, J(v)), rang: (Number(await redis(["ZRANK", K, moi])) || 0) + 1 }; }
    return r;
  }
  async function classe(n, name, { c, a }, sec) {
    const s = a * 10000 + c + Math.min(sec, 3599) / 3600, d = { c, a, s };
    if (!REDIS) { const m = MEM.get(n) || new Map(); if (!m.has(name)) m.set(name, d); MEM.set(n, m); for (const k of MEM.keys()) if (k < n - 2) MEM.delete(k); return; }
    const K = jeu.red + ":" + n; if (Number(await redis(["HSETNX", K + ":d", name, JSON.stringify(d)])) !== 1) return;
    await redis(["ZADD", K, String(s), name]); for (const k of [K, K + ":d"]) redis(["EXPIRE", k, DUREE]).catch(() => {});
  }
  const fait = p => { const o = p && p[jeu.champ]; return !!(o && o.j && o.j[jeu.numDe(parisDay())]); };   // le défi du jour est-il déjà réussi ? (rappel du soir)
  return Object.assign(async function api(b, out, ip) {
    const kc = jeu.red + ":" + ip; if (locked(kc)) return out(429, { error: "trop", msg: "Réessaie dans un instant." }); fail(kc, 120, 60e3);
    const name = normPseudo(b.name), auj = jeu.numDe(parisDay()), inv = isGuest(name); let p = null;   // inv : fiche d'invité, gardée mais hors classement
    if (PSEUDO_RE.test(name) && b.token) { try { const q = await getPlayer(name); if (tokOk(q, b.token)) p = q; } catch {} }
    if (b.op === "etat") return out(200, { n: auj, ...(await classement(auj, p && !inv ? name : null)) });
    if (b.op === "sync") {
      if (!p || inv) return out(200, { invite: 1 });
      const lp = reunit(p[jeu.champ], b); if (JSON.stringify(lp) !== JSON.stringify(p[jeu.champ])) { p[jeu.champ] = lp; savePlayer(name); }
      return out(200, { e: lp.e, c: lp.c, j: lp.j });
    }
    const m = /^([jn])(\d{1,5})$/.exec(String(b.id || "")), n = m ? +m[2] : 0; if (!m || n < 1 || n > (m[1] === "n" ? NB : auj)) return out(400, { error: "id" });
    const grille = m[1] === "n" ? jeu.NIV[n - 1] : jeu.grilleDuJour(n), duJour = m[1] === "j" && n === auj;
    // la partie voyage dans un jeton signé (heure de départ, défi) : une mise à jour du site ne casse pas une partie en cours ; sans pseudo, elle sert seulement au suivi
    if (b.op === "start") { const t = Date.now().toString(36) + "." + m[0]; statAdd(jeu.nom + ":ouverte-solo"); return out(200, { gid: t + "." + signe(t), ...(jeu.ouvre ? jeu.ouvre(grille) : {}) }); }
    if (b.op === "fin") {
      const g = /^([0-9a-z]{6,12})\.([jn]\d{1,5})\.([\w-]{22})$/.exec(String(b.gid || "")); if (!g || g[2] !== m[0] || g[3] !== signe(g[1] + "." + g[2])) return out(200, { gain: 0, refus: "partie inconnue" });
      const sec = Math.max(0, (Date.now() - parseInt(g[1], 36)) / 1000), r = jeu.juge(grille, b, sec); if (!r) return out(200, { gain: 0, refus: "coups" });
      statAdd(jeu.nom + ":finie"); if (!p) return out(200, { gain: 0, c: r.c, invite: 1, ...(duJour ? { jour: await classement(auj, null) } : {}) });
      const { c, et } = r, lp = propre(p[jeu.champ]); let pts = 0, paye = 3;
      if (m[1] === "n") { paye = +lp.pe[n - 1]; if (et > paye) { pts = PN[et] - PN[paye]; lp.pe = lp.pe.slice(0, n - 1) + et + lp.pe.slice(n); } const t = lp.c.split(","); t[n - 1] = +t[n - 1] ? Math.min(t[n - 1], c) : c; lp.c = t.join(","); if (et > +lp.e[n - 1]) lp.e = lp.e.slice(0, n - 1) + et + lp.e.slice(n); }
      else { lp.j[n] = mieux(lp.j[n], [c, et]); if (duJour) { paye = lp.pj[0] === n ? lp.pj[1] : 0; if (et > paye) { pts = PJ[et] - PJ[paye]; lp.pj = [n, et]; } if (!inv) await classe(n, name, r, sec); else if (!(p.dcl && p.dcl[jeu.nom] && p.dcl[jeu.nom][0] === n)) (p.dcl = p.dcl || {})[jeu.nom] = [n, r.c, r.a, Math.round(sec)]; } }
      if (!paye) pts += r.plus || 0;   // petits points en plus : à la première réussite seulement
      p[jeu.champ] = lp; p.act = p.act && typeof p.act === "object" ? p.act : {}; const jour = parisDay(), k = p.act[jeu.nom] && p.act[jeu.nom].d === jour ? p.act[jeu.nom] : { d: jour, p: 0, n: 0 };
      const add = Math.max(0, Math.min(pts, CAP - k.p)); k.p += add; k.n++; p.act[jeu.nom] = k;
      let gain = 0; if (add) gain = await addPoints(name, p, jeu.nom, add, { sc: c }); else journal(p, { g: jeu.nom, pts: 0, sc: c }); savePlayer(name);
      return out(200, { gain: Math.round(gain * 10) / 10, c, et, plafond: k.p >= CAP, ...(inv ? { invite: 1 } : {}), ...(duJour ? { jour: await classement(auj, inv ? null : name) } : {}) });
    }
    return out(400, { error: "op" });
  }, { fait,
    // l'invité devient un compte : on garde le meilleur des deux, et une étoile déjà payée ne l'est pas deux fois
    reprend(p, g) { if (!g[jeu.champ]) return; const a = propre(p[jeu.champ]), b = propre(g[jeu.champ]), r = reunit(a, b); r.pe = [...a.pe].map((v, i) => v > b.pe[i] ? v : b.pe[i]).join(""); r.pj = a.pj[0] === b.pj[0] ? [a.pj[0], Math.max(a.pj[1], b.pj[1])] : a.pj[0] > b.pj[0] ? a.pj : b.pj; p[jeu.champ] = r; },
    async classeInvite(g, name) { const d = g.dcl && g.dcl[jeu.nom]; if (d && d[0] === jeu.numDe(parisDay())) await classe(d[0], name, { c: d[1], a: d[2] }, d[3]); } });
}
module.exports = { defi, calendrier };
