// ===== 29/11 : l'appli Motipop « temps réel » (demande de Juvenal) =====
// 1. Présence dans les salons : l'appli signale toutes les 4 s où se trouve le joueur (accueil, un jeu…) ; l'onglet Salon
//    montre les membres connectés.
// 2. Défis ciblés : un joueur choisit qui défier (1 à 5 membres connectés de son salon) ; chacun reçoit l'invitation
//    (accepter / refuser) ; dès que tout le monde a répondu (ou que celui qui défie lance), la partie démarre pour ceux qui ont accepté.
// 3. Parties à plusieurs, moteur commun « le plus rapide gagne le point » : Vrai ou faux, Tranche-mots, Magnético (manches
//    l'une après l'autre : dès qu'un joueur trouve, tout le monde passe à la suivante), Mots mêlés et Mots fléchés (une grille
//    commune : le premier qui trouve un mot le prend). Le serveur garde les réponses et vérifie chaque coup.
// Les parties vivent en mémoire et sont recopiées dans Upstash (15/12) : après un redémarrage du serveur, elles reprennent.
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), crypto = require("crypto");
const MELES = require("./outils/appli/meles_gen.js"), FLECHES = require("./outils/appli/fleches_mots.js");

module.exports = function (D) {
  const { getPlayer, tokOk, normPseudo, PSEUDO_RE, isGuest, getAcc, addPoints, journal, savePlayer, statAdd, DAYKEY, creeCourse, send, bombe, redis, REDIS, prevenir } = D;
  const DIR = path.join(__dirname, "public", "d");
  const fichier = prefixe => { const f = fs.readdirSync(DIR).filter(x => x.startsWith(prefixe) && /-[0-9a-f]{10}\.js$/.test(x)).sort(); return f.length ? path.join(DIR, f[f.length - 1]) : null; };
  const charge = (f, cle) => { const sb = { window: {} }; vm.runInNewContext(fs.readFileSync(f, "utf8"), sb); return sb.window[cle]; };
  let MG = null; const mg = () => MG || (MG = charge(fichier("magnetico-"), "MG_MOTS") || {});
  let VF = null, VFIMG = null;
  const vf = () => VF || (VF = JSON.parse(fs.readFileSync(path.join(__dirname, "outils", "appli", "vraifaux_mots.json"), "utf8")));
  const vfImg = () => { if (VFIMG) return VFIMG; try { VFIMG = JSON.parse(fs.readFileSync(path.join(__dirname, "outils", "appli", "vf_dessins.json"), "utf8")); } catch (e) { VFIMG = {}; } return VFIMG; };
  const GRILLES = {}; const grilles = lvl => GRILLES[lvl] || (GRILLES[lvl] = charge(fichier("gl-" + lvl + "-t-"), "__GRIDS") || []);   // 29/11 : grilles 8 × 8 (2 fois moins de définitions)

  const hasard = seed => { let a = seed >>> 0 || 1; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const melange = (a, R) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const strip = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z]/g, "");

  async function qui(b) {
    const name = normPseudo(b.name); if (!PSEUDO_RE.test(name) || !b.token || isGuest(name)) return null;
    try { const p = await getPlayer(name); return tokOk(p, b.token) ? { name, p } : null; } catch (e) { return null; }
  }

  // ---------------------------------------------------------------- présence
  const PRES = new Map();          // pseudo → { t, salon, ou, skin }
  const EN_LIGNE = 25e3;
  const enLigne = n => { const x = PRES.get(n); return !!(x && Date.now() - x.t < EN_LIGNE); };
  const JEUX = { vf: "Vrai ou faux", tm: "Tranche-mots", mg: "Magnético", mm: "Mots mêlés", fl: "Mots fléchés", ml: "Mot libre", bm: "Bombe à mots", md: "Mot du jour" };
  const MOTEUR = { vf: 1, tm: 1, mg: 1, mm: 1, fl: 1, bm: 1 };     // jeux joués avec le moteur commun (les autres ont leur propre course / duel)
  const MAXJ = { vf: 6, tm: 6, mg: 6, mm: 6, fl: 6, ml: 2, bm: 2 };

  // ---------------------------------------------------------------- défis
  const DEFIS = new Map();         // id → { id, de, a:[…], jeu, niv, salon, t, rep:{pseudo: true|false}, etat, go }
  const DEFI_TTL = 75e3;
  function nettoie() {
    const now = Date.now();
    for (const [k, d] of DEFIS) if (now - d.t > (d.etat === "lance" ? 10 * 60e3 : DEFI_TTL + 30e3)) DEFIS.delete(k);
    for (const [k, x] of PARTIES) if (now - x.cree > 60 * 60e3 || (x.etat === "fin" && now - x.fin > 15 * 60e3)) { PARTIES.delete(k); ABOS.delete(k); }
    for (const [k, x] of PRES) if (now - x.t > 10 * 60e3) PRES.delete(k);
  }
  setInterval(nettoie, 30e3).unref();
  const vueDefi = (d, moi) => ({ id: d.id, de: d.de, a: d.a, jeu: d.jeu, nom: JEUX[d.jeu], niv: d.niv, rev: !!d.rev, rep: d.rep, etat: d.etat, reste: Math.max(0, Math.round((d.t + (d.ttl || DEFI_TTL) - Date.now()) / 1000)), go: d.go && (d.go.joueurs.includes(moi) ? d.go : null) });
  function expire(d) { if (d.etat === "attente" && Date.now() - d.t > (d.ttl || DEFI_TTL)) { d.etat = "expire"; } return d; }

  async function salonMembres(salon, name) {
    if (!/^[A-Za-z0-9]{5}$/.test(String(salon || ""))) return null;
    const m = await getAcc(String(salon).toUpperCase()); if (!m || !m.members || !m.members[name]) return null;
    return m;
  }

  // ---------------------------------------------------------------- amis (27/12, Juvenal : « demande d'amis pour jouer entre personnes qui ne se
  // connaissent pas », « éviter l'exclusivité du multi au salon »). Dans la fiche du joueur : am = amis, ad = demandes reçues, ao = demandes envoyées,
  // ax = demandes refusées (pas de nouvelle demande pendant 30 jours). Deux amis se défient sans salon. Aucun message écrit : rien à modérer.
  const AMIS_MAX = 100, DEM_JOUR = 20, MOIS = 30 * 864e5;
  const obj = (p, k) => (p[k] && typeof p[k] === "object" ? p[k] : (p[k] = {}));
  const SKINS = new Map();
  async function skinDe(n) { const x = PRES.get(n); if (x) return x.skin || ""; const c = SKINS.get(n); if (c && Date.now() - c.t < 10 * 60e3) return c.s; let s = ""; try { const q = await getPlayer(n); s = (q && q.skin) || ""; } catch (e) {} if (SKINS.size > 3000) SKINS.clear(); SKINS.set(n, { s, t: Date.now() }); return s; }
  const joueA = n => { const y = [...PARTIES.values()].find(z => z.etat !== "fin" && z.joueurs.some(j => j.name === n && !j.parti)); return y ? JEUX[y.jeu] : ""; };
  async function amisDe(p) {
    const l = []; for (const n of Object.keys(p.am || {})) { const e = enLigne(n), x = PRES.get(n); l.push({ name: n, skin: await skinDe(n), enLigne: e, ou: e ? x.ou : "", joue: e ? joueA(n) : "" }); }
    return l.sort((a, c) => (c.enLigne - a.enLigne) || a.name.localeCompare(c.name));
  }
  async function lie(a, pa, c, pc) { const t = Date.now(); obj(pa, "am")[c] = t; obj(pc, "am")[a] = t; for (const [p, n] of [[pa, c], [pc, a]]) for (const k of ["ad", "ao", "ax"]) if (p[k]) delete p[k][n]; savePlayer(a); savePlayer(c); }
  async function amiApi(op, b, out, name, p) {
    if (op === "amis") {   // ma liste, les demandes reçues, et des joueurs en ligne à qui proposer
      const pris = n => n === name || (p.am && p.am[n]) || (p.ad && p.ad[n]) || isGuest(n), sug = [];
      for (const n of PRES.keys()) if (enLigne(n) && !pris(n) && sug.length < 8) sug.push({ name: n, skin: await skinDe(n), envoyee: !!(p.ao && p.ao[n]) });
      return out(200, { amis: await amisDe(p), demandes: Object.keys(p.ad || {}), envoyees: Object.keys(p.ao || {}), enLigne: sug });
    }
    const q = normPseudo(b.qui); if (!PSEUDO_RE.test(q) || q === name) return out(400, { error: "qui", msg: q === name ? "C'est ton propre pseudo." : "Un pseudo fait 2 à 7 lettres ou chiffres." });
    if (op === "amiRetire") { const x = await getPlayer(q); if (p.am) delete p.am[q]; if (p.ao) delete p.ao[q]; savePlayer(name); if (x) { if (x.am) delete x.am[name]; if (x.ad) delete x.ad[name]; savePlayer(q); } return out(200, { ok: true, msg: q + " n'est plus dans tes amis." }); }
    const x = isGuest(q) ? null : await getPlayer(q); if (!x) { if (p.ad && p.ad[q]) { delete p.ad[q]; savePlayer(name); } return out(404, { error: "qui", msg: "Aucun joueur ne s'appelle " + q + "." }); }
    if (op === "amiRepond") {
      if (!p.ad || !p.ad[q]) return out(200, { ok: true, msg: "Cette demande n'existe plus." });
      if (b.ok) { if (Object.keys(p.am || {}).length >= AMIS_MAX) return out(400, { error: "plein", msg: "Ta liste d'amis est pleine (" + AMIS_MAX + ")." }); await lie(name, p, q, x); statAdd("ami:accepte"); return out(200, { ok: true, ami: true, msg: q + " est maintenant ton ami. Lance-lui un défi" + "\u00a0!" }); }
      delete p.ad[q]; obj(p, "ax")[q] = Date.now(); if (x.ao) delete x.ao[name]; savePlayer(name); savePlayer(q); return out(200, { ok: true, msg: "Demande refusée." });
    }
    if (op === "amiDemande") {
      if (p.am && p.am[q]) return out(200, { ok: true, ami: true, msg: q + " est déjà ton ami." });
      if (Object.keys(p.am || {}).length >= AMIS_MAX) return out(400, { error: "plein", msg: "Ta liste d'amis est pleine (" + AMIS_MAX + ")." });
      if (p.ad && p.ad[q]) { await lie(name, p, q, x); statAdd("ami:accepte"); return out(200, { ok: true, ami: true, msg: q + " t'avait aussi demandé : vous êtes amis" + "\u00a0!" }); }   // demandes croisées
      const dit = () => out(200, { ok: true, envoyee: true, msg: "Demande envoyée à " + q + "." });
      if (p.ao && p.ao[q]) return dit();
      const j = DAYKEY(), c = p.an && p.an.d === j ? p.an : { d: j, n: 0 }; if (c.n >= DEM_JOUR) return out(429, { error: "trop", msg: DEM_JOUR + " demandes par jour au plus : réessaie demain." }); c.n++; p.an = c;
      obj(p, "ao")[q] = Date.now(); savePlayer(name);
      if (x.ax && Date.now() - (x.ax[name] || 0) < MOIS) return dit();   // il a déjà refusé : on ne le dérange plus, sans le dire à celui qui demande
      if (Object.keys(x.ad || {}).length >= 50) return out(400, { error: "plein", msg: q + " a trop de demandes en attente." });
      obj(x, "ad")[name] = Date.now(); savePlayer(q); statAdd("ami:demande"); return dit();
    }
    return out(400, { error: "op" });
  }
  // compte supprimé : il disparaît de la liste de ses amis
  async function oublieAmis(name, p) { for (const n of new Set([...Object.keys(p.am || {}), ...Object.keys(p.ao || {}), ...Object.keys(p.ad || {})])) { try { const x = await getPlayer(n); if (!x) continue; for (const k of ["am", "ad", "ao", "ax"]) if (x[k]) delete x[k][name]; savePlayer(n); } catch (e) {} } }

  // ---------------------------------------------------------------- 27/12 (Juvenal : « oui, c'est tous les jeux multi ») : « Défier un inconnu »
  // Une file par jeu : le premier arrivé attend, le suivant joue contre lui. Les joueurs en ligne hors partie voient qu'on cherche un adversaire.
  const FILE = new Map();   // pseudo → { id, jeu, niv, t, vu } ; plus de nouvelles depuis 8 s : il n'attend plus
  const TROUVE = new Map();   // pseudo → { go, t } : la partie trouvée pour celui qui attendait
  const RANGN = ["facile", "normal", "difficile"], attend = (n, f) => Date.now() - f.vu < 8e3 && enLigne(n);
  const libre = n => enLigne(n) && !joueA(n) && ["accueil", "salon", "classement", "profil", "regles"].includes(PRES.get(n).ou);
  const refuse = (p, n) => !!(p.ax && Date.now() - (p.ax[n] || 0) < MOIS);
  async function inconnu(b, out, name, p) {
    const now = Date.now(); for (const [n, f] of FILE) if (now - f.vu > 30e3) FILE.delete(n); for (const [n, x] of TROUVE) if (now - x.t > 60e3) TROUVE.delete(n);
    if (b.op === "inconnuStop") { FILE.delete(name); return out(200, { ok: true }); }
    const jeu = String(b.jeu || ""), niv = RANGN.includes(b.niv) ? b.niv : "normal"; if (!JEUX[jeu] || jeu === "md") return out(400, { error: "jeu", msg: "Ce jeu ne se joue pas à plusieurs." });
    // quelqu'un m'a trouvé depuis mon dernier passage
    const tr = TROUVE.get(name); if (b.neuf) TROUVE.delete(name); else if (tr && now - tr.t < 30e3) return out(200, { go: tr.go });
    const c = [...FILE].filter(([n, f]) => n !== name && f.jeu === jeu && attend(n, f) && !refuse(p, n)).sort((x, y) => (y[1].niv === niv) - (x[1].niv === niv) || x[1].t - y[1].t);
    for (const [n, f] of c) {
      const q = await getPlayer(n); if (!q || refuse(q, name) || FILE.get(n) !== f) continue;   // plus libre pendant la lecture : au suivant
      FILE.delete(n); FILE.delete(name); const d = { id: crypto.randomBytes(6).toString("base64url"), de: n, a: [name], jeu, niv: RANGN[Math.min(RANGN.indexOf(f.niv), RANGN.indexOf(niv))], salon: "", t: now, rep: { [name]: true }, etat: "attente", inc: 1 };   // niveaux différents : le plus facile des deux
      DEFIS.set(d.id, d); lance(d); TROUVE.set(n, { go: d.go, t: now }); TROUVE.delete(name); statAdd("inconnu:" + jeu); return out(200, { go: d.go });
    }
    const f = FILE.get(name); if (!f || f.jeu !== jeu || f.niv !== niv || b.neuf) FILE.set(name, { id: crypto.randomBytes(5).toString("base64url"), jeu, niv, t: now, vu: now }); else f.vu = now;
    const x = PRES.get(name); if (x) x.t = now; else PRES.set(name, { t: now, salon: "", ou: "accueil", skin: p.skin || "" });
    return out(200, { attente: true, libres: [...PRES.keys()].filter(n => n !== name && libre(n)).length });
  }

  async function salApi(b, out) {
    const moi = await qui(b); if (!moi) return out(401, { error: "auth", msg: "Choisis d'abord ton pseudo (onglet Profil)." });
    const { name, p } = moi, op = String(b.op || "pres"), now = Date.now();
    if (op === "pres") {
      const ou = /^[a-z]{2,10}$/.test(String(b.ou || "")) ? String(b.ou) : "accueil";
      const salon = String(b.salon || "").toUpperCase();
      PRES.set(name, { t: now, salon, ou, skin: p.skin || "" });
      const r = { moi: name, invits: [], defis: [], amis: await amisDe(p), demandes: Object.keys(p.ad || {}), cherche: [...FILE].filter(([n, f]) => n !== name && attend(n, f) && !refuse(p, n)).slice(0, 5).map(([n, f]) => ({ id: f.id, de: n, jeu: f.jeu, nom: JEUX[f.jeu], niv: f.niv })) };
      for (const d of DEFIS.values()) {
        expire(d);
        if (d.a.includes(name) && d.etat === "attente" && d.rep[name] === undefined) r.invits.push(vueDefi(d, name));
        if (d.de === name && (d.etat === "attente" || (d.etat === "lance" && now - d.lanceA < 20e3) || (d.etat !== "lance" && now - d.t < DEFI_TTL + 8e3))) r.defis.push(vueDefi(d, name));
        if (d.etat === "lance" && d.go && d.go.joueurs.includes(name) && d.de !== name && now - d.lanceA < 30e3) r.go = d.go;
      }
      if (salon) {
        const m = await salonMembres(salon, name);
        if (!m) r.salonRefus = true;
        else {
          r.salon = { code: m.id, nom: m.name, resp: m.owner, membres: [] };
          for (const n of Object.keys(m.members)) {
            const x = PRES.get(n); let skin = x && x.skin;
            if (skin === undefined) { try { const q = await getPlayer(n); skin = q && q.skin || ""; } catch (e) { skin = ""; } }
            const occ = [...PARTIES.values()].find(y => y.etat !== "fin" && y.joueurs.some(j => j.name === n && !j.parti));
            r.salon.membres.push({ name: n, skin: skin || "", enLigne: enLigne(n), ici: !!(x && x.salon === m.id && enLigne(n)), ou: x && enLigne(n) ? x.ou : "", joue: occ ? JEUX[occ.jeu] : "" });
          }
          r.salon.membres.sort((a, c) => (c.enLigne - a.enLigne) || (a.name === name ? -1 : c.name === name ? 1 : a.name.localeCompare(c.name)));
        }
      }
      return out(200, r);
    }
    if (op === "inconnu" || op === "inconnuStop") return inconnu(b, out, name, p);
    if (/^ami/.test(op)) return amiApi(op, b, out, name, p);
    if (op === "defie") {
      const jeu = String(b.jeu || ""); if (!JEUX[jeu] || jeu === "md") return out(400, { error: "jeu", msg: "Ce jeu ne se joue pas à plusieurs." });
      const m = await salonMembres(b.salon, name);
      // on défie les membres de son salon, ses amis, et ceux avec qui on vient de finir une partie (revanche)
      const connu = n => !!((m && m.members[n]) || (p.am && p.am[n]) || [...PARTIES.values()].some(y => y.etat === "fin" && now - y.fin < 10 * 60e3 && y.joueurs.some(j => j.name === name) && y.joueurs.some(j => j.name === n)));
      const a = [...new Set((Array.isArray(b.a) ? b.a : []).map(normPseudo))].filter(n => n !== name && connu(n));
      if (!a.length) return out(400, { error: "qui", msg: "Choisis au moins un ami ou un joueur de ton salon." });
      if (a.length + 1 > MAXJ[jeu]) return out(400, { error: "trop", msg: JEUX[jeu] + " : " + MAXJ[jeu] + " joueurs au plus." });
      // 14/12 (Juvenal) : défis croisés (les deux joueurs touchent « Revanche » en même temps) → le mien vaut acceptation du sien
      for (const x of DEFIS.values()) { expire(x);
        if (x.etat === "attente" && x.jeu === jeu && a.includes(x.de) && x.a.includes(name) && x.rep[name] === undefined) {
          x.rep[name] = true; if (x.a.every(n => x.rep[n] !== undefined) && x.a.some(n => x.rep[n])) lance(x);
          return out(200, { defi: vueDefi(x, name), croise: true, msg: x.de + " voulait aussi jouer : c'est parti" + "\u00a0!" });
        } }
      for (const d of DEFIS.values()) if (d.de === name && d.etat === "attente") d.etat = "annule";   // un seul défi en attente à la fois
      const niv = ["facile", "normal", "difficile"].includes(b.niv) ? b.niv : "normal";
      const d = { id: crypto.randomBytes(6).toString("base64url"), de: name, a, jeu, niv, salon: m ? m.id : "", t: now, rep: {}, etat: "attente", rev: !!b.rev };
      // 15/12 (Juvenal) : un joueur qui n'a pas l'appli ouverte (pas vu depuis 15 s) reçoit une notification, s'il les a acceptées
      if (prevenir) for (const n of a) { const pr = PRES.get(n); if (!pr || now - pr.t > 15e3) { d.ttl = 180e3; prevenir(n, { titre: (b.rev ? name + " veut sa revanche" : name + " te défie") + "\u00a0!", texte: JEUX[jeu] + " : ouvre Motipop vite pour répondre.", url: "/appli#salon", tag: "defi-" + d.id }); } }
      DEFIS.set(d.id, d); statAdd("defi:" + jeu);
      return out(200, { defi: vueDefi(d, name) });
    }
    const d = DEFIS.get(String(b.id || "")); if (!d) return out(404, { error: "defi", msg: "Ce défi n'existe plus." });
    expire(d);
    if (op === "repond") {
      if (!d.a.includes(name)) return out(403, { error: "defi" });
      if (d.etat !== "attente") return out(200, { defi: vueDefi(d, name), msg: d.etat === "annule" ? d.de + " a annulé son défi." : d.etat === "expire" ? "Trop tard : le défi a expiré." : "La partie a déjà commencé sans toi." });
      d.rep[name] = !!b.ok;
      if (d.a.every(n => d.rep[n] !== undefined) && d.a.some(n => d.rep[n])) lance(d);   // tout le monde a répondu : on lance
      return out(200, { defi: vueDefi(d, name) });
    }
    if (op === "annule") { if (d.de !== name) return out(403, { error: "defi" }); if (d.etat === "attente") d.etat = "annule"; return out(200, { defi: vueDefi(d, name) }); }
    if (op === "lance") {
      if (d.de !== name) return out(403, { error: "defi" });
      if (d.etat === "lance") return out(200, { defi: vueDefi(d, name) });
      if (d.etat !== "attente" || !d.a.some(n => d.rep[n])) return out(400, { error: "personne", msg: "Personne n'a encore accepté ton défi." });
      lance(d);
      return out(200, { defi: vueDefi(d, name) });
    }
    return out(400, { error: "op" });
  }
  function lance(d) {
    const joueurs = [d.de].concat(d.a.filter(n => d.rep[n]));
    // Mot libre a sa propre course : on le crée au nom de celui qui défie, les autres le rejoignent par son code
    const code = d.jeu === "ml" ? creeCourse(d.de) : nouvellePartie(d.jeu, d.niv, joueurs, d.salon).code;
    d.etat = "lance"; d.lanceA = Date.now(); d.go = { jeu: d.jeu, code, niv: d.niv, joueurs, id: d.id };
    for (const n of d.a) if (d.rep[n] === undefined) d.rep[n] = false;
  }

  // ---------------------------------------------------------------- parties (moteur commun)
  const PARTIES = new Map();
  const COMPTE = 3500, REVELE = 2200;
  const DUREE = { vf: 7e3, tm: 30e3, mg: 35e3 }, LIBRE = { mm: 8 * 60e3, fl: 12 * 60e3 }, NB = { vf: 12, tm: 8, mg: 8 };
  const CLE_JEU = { vf: "vraifaux", tm: "tranche", mg: "magnetico", mm: "meles", fl: "fleches", bm: "bombe" };
  const nouveauCode = () => { for (;;) { const c = Array.from({ length: 6 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ"[crypto.randomInt(24)]).join(""); if (!PARTIES.has(c)) return c; } };

  function contenu(jeu, niv, R) {
    if (jeu === "vf") {
      const L = vf(), pool = (niv === "facile" ? ["facile"] : niv === "normal" ? ["facile", "normal"] : ["normal", "difficile"]).flatMap(k => L[k] || []);
      return melange(pool.slice(), R).slice(0, NB.vf).map(([bon, faux]) => { const juste = R() < 0.5; return { rep: juste, bon, pub: { montre: juste ? bon : faux, svg: vfImg()[bon] || "" } }; });
    }
    if (jeu === "tm" || jeu === "mg") {
      const M = mg(), src = niv === "facile" ? ["facile"] : niv === "normal" ? ["normal"] : ["difficile", "normal"];
      const min = jeu === "tm" ? (niv === "difficile" ? 3 : 2) : 2, max = jeu === "tm" ? (niv === "facile" ? 3 : niv === "normal" ? 4 : 5) : (niv === "facile" ? 3 : 4);
      const tout = []; for (const k of src) for (const e of M[k] || []) { const x = e.split("|"), s = x[0].split("-"); if (s.length >= min && s.length <= max && s.every(y => y.length <= 4)) tout.push({ s, def: x[1] || "" }); }
      const syl = [...new Set(tout.flatMap(m => m.s))];
      return melange(tout, R).slice(0, NB[jeu]).map((m, k) => {
        const mot = m.s.join(""), pub = { def: m.def, n: m.s.length };
        if (jeu === "tm") pub.s = m.s;
        else {   // Magnético : les syllabes du mot + 1 ou 2 pièges, mélangées
          const pieges = []; for (let t = 0; t < 400 && pieges.length < (k < 4 ? 1 : 2); t++) { const base = m.s[Math.floor(R() * m.s.length)], c = syl[Math.floor(R() * syl.length)]; if (!c || m.s.includes(c) || pieges.includes(c) || Math.abs(c.length - base.length) > 1) continue; if (t < 250 && c[0] !== base[0] && c.slice(-1) !== base.slice(-1)) continue; pieges.push(c); }
          pub.bulles = melange(m.s.concat(pieges), R);
        }
        return { rep: mot, s: m.s, pub };
      });
    }
    return null;
  }

  function nouvellePartie(jeu, niv, noms, salon) {
    const seed = crypto.randomInt(1, 2 ** 31), R = hasard(seed), now = Date.now();
    const x = { code: nouveauCode(), jeu, niv, salon, seed, cree: now, debut: 0, etat: "attente", joueurs: noms.map(n => ({ name: n, pts: 0, vu: 0, parti: false })), journal: [] };
    if (MOTEUR[jeu] && (jeu === "vf" || jeu === "tm" || jeu === "mg")) { x.mode = "seq"; x.items = contenu(jeu, niv, R); x.i = 0; x.rates = {}; x.gagnes = {}; }
    else if (jeu === "mm") {
      const n = 1 + Math.floor(R() * MELES.NMELES), lvl = niv === "normal" ? "moyen" : niv, g = MELES.grille(n, lvl);
      x.mode = "libre"; x.pub = { n, lvl }; x.mots = g.words.map(w => ({ w: w.w, a: [w.r, w.c], b: [w.r + w.dr * (w.w.length - 1), w.c + w.dc * (w.w.length - 1)] })); x.gagnes = {};
    } else if (jeu === "fl") {
      const lvl = niv === "normal" ? "moyen" : niv, L = grilles(lvl), def = L[Math.floor(R() * L.length)], F = FLECHES.lit(def);
      x.mode = "libre"; x.pub = { id: def.id, lvl }; x.F = F; x.rempli = {}; x.gagnes = {};
    } else if (jeu === "bm") {   // 05/12 : Bombe à mots à deux, au tour par tour (20 s chacun depuis le 06/12, 3 cœurs)
      x.mode = "bombe"; x.vies = Object.fromEntries(noms.map(n => [n, BM_VIES])); x.tour = Math.floor(R() * noms.length); x.syl = ""; x.syls = []; x.utilises = []; x.joues = []; x.nExplo = 0; x.gagnes = {};
    }
    PARTIES.set(x.code, x); sauve(x); statAdd(CLE_JEU[jeu] + ":ouverte-multi");
    return x;
  }

  // fait avancer la partie selon l'heure (compte à rebours, manche expirée, révélation, fin)
  function avance(x) {
    const now = Date.now();
    if (x.etat === "attente") {
      const tous = x.joueurs.every(j => j.vu); if (tous || now - x.cree > 12e3) { x.etat = "jeu"; x.debut = now + COMPTE; if (x.mode === "seq") x.tItem = x.debut; }
    }
    if (x.etat !== "jeu" || now < x.debut) return;
    for (const j of x.joueurs) if (!j.parti && j.vu && now - j.vu > 60e3 && !estConnecte(x.code, j.name)) j.parti = true;   // plus de nouvelles depuis 60 s : parti (14/12 : 25 s coupait les parties sur iPhone dès que l'écran se mettait en veille)
    const actifs = x.joueurs.filter(j => !j.parti);
    if (actifs.length < (x.joueurs.length > 1 ? 2 : 1) && x.joueurs.length > 1) return termine(x, "seul");
    if (x.mode === "seq") {
      if (x.revele && now >= x.revele.jusqua) { x.revele = null; x.i++; x.tItem = now; if (x.i >= x.items.length && !decisive(x)) return termine(x); }
      if (!x.revele && now - x.tItem > DUREE[x.jeu]) revele(x, null);
    } else if (x.mode === "bombe") {
      if (x.explo) { if (now < x.explo.jusqua) return; x.explo = null; if (x.joueurs.filter(j => !j.parti && x.vies[j.name] > 0).length < 2) return termine(x); return bmManche(x, x.perdant); }
      if (!x.syl) return bmManche(x, x.joueurs[x.tour].name);
      if (now - x.tTour > BM_TOUR) bmExplose(x);
    } else if (now - x.debut > LIBRE[x.jeu]) termine(x, "temps");
  }
  // ---------- Bombe à mots : manche (nouvelle syllabe), tour suivant, explosion
  const BM_TOUR = 20e3, BM_VIES = 3, BM_BOUM = 3200, BM_ALPHA = "ABCDEFGHIJLMNOPQRSTUV";   // 19/12 : bonus alphabet (21 lettres utilisées = +1 cœur, jusqu'à 3)
  const bmVivant = (x, j) => !j.parti && x.vies[j.name] > 0;
  function bmSuivant(x) { for (let k = 1; k <= x.joueurs.length; k++) { const t = (x.tour + k) % x.joueurs.length; if (bmVivant(x, x.joueurs[t])) return t; } return x.tour; }
  function bmManche(x, qui) {
    x.syl = bombe.syl(x.niv, x.syls); x.syls.push(x.syl); x.joues = []; x.tape = null;
    const t = x.joueurs.findIndex(j => j.name === qui); x.tour = t >= 0 && bmVivant(x, x.joueurs[t]) ? t : bmSuivant(x); x.tTour = Date.now() + 900;   // le temps de voir arriver la syllabe
  }
  function bmExplose(x) {
    const j = x.joueurs[x.tour]; x.vies[j.name] = Math.max(0, x.vies[j.name] - 1); x.nExplo++; x.perdant = j.name; x.tape = null;
    for (const o of x.joueurs) if (o !== j && !o.parti) o.pts += 3;   // 26/12 : la bombe explose chez l'adversaire = +3 points
    x.explo = { qui: j.name, ex: bombe.ex(x.syl, x.utilises), jusqua: Date.now() + BM_BOUM };
  }
  // 26/12 (Juvenal : « un joueur qui gagne ne peut pas être à égalité ») : à égalité en tête après la dernière manche, on ajoute une
  // manche décisive (3 au plus) ; s'ils restent à égalité, le premier arrivé à ce score l'emporte (voir termine)
  function decisive(x) {
    const a = x.joueurs.filter(j => !j.parti), m = Math.max(0, ...a.map(j => j.pts)); if (!m || a.filter(j => j.pts === m).length < 2 || (x.deci || 0) >= 3) return false;
    x.deci = (x.deci || 0) + 1; const it = contenu(x.jeu, x.niv, hasard(x.seed + x.deci * 7919)).find(y => !x.items.some(z => z.pub.montre === y.pub.montre && z.rep === y.rep)); if (!it) return false; x.items.push(it); return true;
  }
  const marque = j => { j.pts++; j.tp = Date.now(); };
  function revele(x, gagnant) {
    const it = x.items[x.i]; if (gagnant) { x.gagnes[x.i] = gagnant; marque(x.joueurs.find(j => j.name === gagnant)); }
    x.revele = { i: x.i, gagnant, rep: x.jeu === "vf" ? { juste: it.rep, bon: it.bon } : { mot: it.rep, s: it.s }, jusqua: Date.now() + REVELE };
  }
  async function termine(x, pourquoi) {
    if (x.etat === "fin") return; x.etat = "fin"; x.fin = Date.now(); x.pourquoi = pourquoi || "";
    for (const j of x.joueurs) if (j.parti) j.pts = 0;   // 12/12 (audit) : règle de Juvenal — qui quitte ou perd la connexion repart avec 0 point (ni victoire ni points au classement)
    const tete = x.joueurs.filter(j => !j.parti && j.pts > 0).sort((a, b) => b.pts - a.pts || (a.tp || 0) - (b.tp || 0));   // à égalité : le premier arrivé à ce score
    x.gagnant = tete.length ? tete[0].name : null;
    if (x.mode === "bombe") { const debout = x.joueurs.filter(j => !j.parti && x.vies[j.name] > 0); x.gagnant = debout.length === 1 ? debout[0].name : null; }   // le dernier debout gagne (points = mots trouvés)
    if (pourquoi === "seul") { const reste = x.joueurs.filter(j => !j.parti); if (reste.length === 1) x.gagnant = reste[0].name; }
    // le vainqueur finit toujours devant : s'il est rejoint (ou dépassé en Bombe à mots), il passe un point au-dessus
    { const g = x.joueurs.find(j => j.name === x.gagnant), autre = Math.max(0, ...x.joueurs.filter(j => j !== g).map(j => j.pts)); if (g && g.pts > 0 && g.pts <= autre) { x.departage = x.mode === "bombe" ? "debout" : "vitesse"; g.pts = autre + 1; } }
    statAdd(CLE_JEU[x.jeu] + ":finie-multi");
    const cle = CLE_JEU[x.jeu], day = DAYKEY();
    // 19/12 (Juvenal : « recadre le règlement de points » pour les parties à plusieurs) : points au classement SELON LA PLACE, même barème
    // pour tous les jeux — 1er 20, 2e 10, 3e 6, 4e et suivants 3 — × niveau (Facile ×1, Normal ×1,5, Difficile ×2). 26/12 : plus d'ex æquo (sauf à 0 point).
    // Il faut avoir marqué au moins 1 point dans la partie ; qui quitte ou perd la connexion : 0. Toujours 80 pts au plus par jour et par jeu.
    const BAREME = [20, 10, 6, 3], MULT = { facile: 1, normal: 1.5, difficile: 2 }[x.niv] || 1;
    const val = j => x.mode === "bombe" ? [x.gagnant === j.name ? 1 : 0, x.vies[j.name] || 0, j.pts] : [j.pts];
    const plus = (a, b) => { const va = val(a), vb = val(b); for (let i = 0; i < va.length; i++) if (va[i] !== vb[i]) return vb[i] - va[i]; return a.pts > 0 ? (a.tp || 0) - (b.tp || 0) : 0; };
    const restants = x.joueurs.filter(j => !j.parti).sort(plus); x.rangs = {}; x.ajouts = {};
    restants.forEach((j, k) => { x.rangs[j.name] = k && plus(restants[k - 1], j) === 0 ? x.rangs[restants[k - 1].name] : k + 1; });
    for (const j of x.joueurs) {
      const rang = x.rangs[j.name], brut = !rang || j.pts <= 0 ? 0 : Math.round(BAREME[Math.min(rang, 4) - 1] * MULT);
      // historique du profil : la partie, les adversaires et le résultat (même sans point gagné)
      const jx = { vs: x.joueurs.filter(o => o !== j).map(o => o.name), res: x.gagnant === j.name ? "g" : x.gagnant ? "p" : "e", sc: j.pts };
      try { const p = await getPlayer(j.name); if (!p) continue; p.mp = p.mp && typeof p.mp === "object" ? p.mp : {}; const m = p.mp[cle] && p.mp[cle].d === day ? p.mp[cle] : { d: day, p: 0 };
        const add = Math.max(0, Math.min(brut, 80 - m.p)); m.p += add; x.ajouts[j.name] = add; p.mp[cle] = m; if (add) j.gain = await addPoints(j.name, p, cle, add, jx); else if (journal) journal(p, { ...jx, g: cle, pts: 0 }); savePlayer(j.name); } catch (e) {}
    }
    pousse(x);   // les points gagnés arrivent chez tout le monde
  }

  function vuePartie(x, moi) {
    avance(x); const now = Date.now();
    const v = { code: x.code, jeu: x.jeu, nom: JEUX[x.jeu], niv: x.niv, etat: x.etat, mode: x.mode, joueurs: x.joueurs.map(j => ({ name: j.name, pts: j.pts, parti: j.parti, absent: !j.parti && x.etat !== "fin" && !!j.vu && now - j.vu > 9e3 && !estConnecte(x.code, j.name), skin: (PRES.get(j.name) || {}).skin || "" })), now };   // 14/12 : absent = connexion perdue, on l'attend encore
    if (x.etat === "jeu") v.depart = Math.max(0, x.debut - now);
    if (x.mode === "seq") {
      v.n = x.items.length; v.i = x.i; v.deci = x.deci || 0;
      if (x.etat === "jeu" && now >= x.debut && x.i < x.items.length) { v.item = x.items[x.i].pub; v.depuis = now - x.tItem; v.duree = DUREE[x.jeu]; v.rate = !!(x.rates[x.i] && x.rates[x.i].includes(moi)); }
      if (x.revele) v.revele = { i: x.revele.i, gagnant: x.revele.gagnant, rep: x.revele.rep, reste: Math.max(0, x.revele.jusqua - now) };
      v.histo = x.items.slice(0, Math.min(x.i + (x.revele ? 1 : 0), x.items.length)).map((it, k) => ({ i: k, gagnant: x.gagnes[k] || null, mot: x.jeu === "vf" ? it.pub.montre : it.rep }));
    } else if (x.mode === "libre") {
      v.pub = x.pub; v.trouves = Object.entries(x.gagnes).map(([i, g]) => ({ i: +i, g: g.name, l: g.l }));
      if (x.jeu === "fl") v.rempli = x.rempli;
      if (x.etat === "jeu") v.reste = Math.max(0, x.debut + LIBRE[x.jeu] - now);
    } else if (x.mode === "bombe") {
      v.syl = x.syl; v.vies = x.vies; v.joues = x.joues; v.nMots = x.utilises.length; v.tape = x.tape; v.nExplo = x.nExplo; v.duree = BM_TOUR; v.alpha = (x.alpha && x.alpha[moi]) || ""; v.nBonus = x.nBonus || 0; v.bonusQ = x.bonusQ || "";
      if (x.syl && !x.explo) { v.tour = x.joueurs[x.tour].name; v.reste = Math.max(0, Math.min(BM_TOUR, x.tTour + BM_TOUR - now)); }
      if (x.explo) v.explo = { qui: x.explo.qui, ex: x.explo.qui === moi ? x.explo.ex : "", reste: Math.max(0, x.explo.jusqua - now) };
    }
    if (x.etat === "fin") { v.gagnant = x.gagnant; v.pourquoi = x.pourquoi; v.departage = x.departage || ""; v.gains = Object.fromEntries(x.joueurs.map(j => [j.name, j.gain || 0])); v.rangs = x.rangs || {}; v.ajouts = x.ajouts || {}; }
    return v;
  }

  async function partieApi(b, out) {
    const moi = await qui(b); if (!moi) return out(401, { error: "auth", msg: "Choisis d'abord ton pseudo (onglet Profil)." });
    const x = await retrouve(b.code); if (!x) return out(404, { error: "partie", msg: "Cette partie n'existe plus." });
    const j = x.joueurs.find(y => y.name === moi.name); if (!j) return out(403, { error: "partie", msg: "Tu ne fais pas partie de cette partie." });
    const op = String(b.op || "etat"); j.vu = Date.now();
    if (op !== "quitte" && j.parti && !j.quitte && x.etat !== "fin") j.parti = false;   // revenu (après une actualisation de la page)
    if (op === "quitte") { j.parti = true; j.quitte = true; avance(x); pousse(x); return out(200, vuePartie(x, moi.name)); }
    if (op === "seul") { avance(x); return out(200, vuePartie(x, moi.name)); }
    if (op === "joue" || op === "tape") {
      if (j.quitte) return out(200, { refus: "parti", ...vuePartie(x, moi.name) });   // 12/12 : après « Quitter », un onglet resté ouvert ne joue plus
      avance(x); const now = Date.now();
      if (x.etat !== "jeu" || now < x.debut) return out(200, { refus: "pas encore", ...vuePartie(x, moi.name) });
      if (x.mode === "seq") {
        const i = Number(b.i); if (i !== x.i || x.revele) return out(200, { tard: true, ...vuePartie(x, moi.name) });
        const it = x.items[i]; x.rates[i] = x.rates[i] || [];
        if (x.jeu === "vf" && x.rates[i].includes(moi.name)) return out(200, { faux: true, ...vuePartie(x, moi.name) });   // 05/12 : une seule réponse en Vrai ou faux ; en Magnético, on peut réessayer après la pause de 1,5 s (l'écran le dit)
        const ok = x.jeu === "vf" ? (!!b.rep) === it.rep : strip(b.rep) === it.rep;
        if (!ok) {
          if (!x.rates[i].includes(moi.name)) x.rates[i].push(moi.name);
          if (x.jeu === "vf" && x.joueurs.filter(y => !y.parti).every(y => x.rates[i].includes(y.name))) revele(x, null);   // tout le monde s'est trompé
          return out(200, { faux: true, ...vuePartie(x, moi.name) });
        }
        revele(x, moi.name); pousse(x); return out(200, { gagne: true, ...vuePartie(x, moi.name) });
      }
      if (x.mode === "bombe") {
        if (!x.syl || x.explo) return out(200, { tard: true, ...vuePartie(x, moi.name) });
        if (x.joueurs[x.tour].name !== moi.name) return out(200, { faux: true, raison: "Ce n'est pas ton tour", ...vuePartie(x, moi.name) });
        if (op === "tape") { x.tape = { n: moi.name, t: strip(b.rep).slice(0, 20) }; pousse(x); return out(200, { ok: true }); }
        const r = bombe.mot(b.rep, x.syl, x.utilises);   // refuse aussi les verbes conjugués et un 2e mot de la même famille
        if (!r.ok) return out(200, { faux: true, raison: r.raison, ...vuePartie(x, moi.name) });
        x.utilises.push(r.m); x.joues.push({ m: r.m, q: moi.name }); marque(j); x.tape = null; x.tour = bmSuivant(x); x.tTour = Date.now();
        x.alpha = x.alpha || {}; let a = x.alpha[moi.name] || ""; for (const l of r.m) if (BM_ALPHA.includes(l) && !a.includes(l)) a += l;
        if (a.length >= BM_ALPHA.length) { a = ""; if (x.vies[moi.name] < BM_VIES) x.vies[moi.name]++; else j.pts += 2; x.nBonus = (x.nBonus || 0) + 1; x.bonusQ = moi.name; }
        x.alpha[moi.name] = a;
        pousse(x); return out(200, { gagne: true, ...vuePartie(x, moi.name) });
      }
      if (x.jeu === "mm") {
        const i = Number(b.i), m = x.mots[i]; if (!m) return out(400, { error: "mot" });
        if (x.gagnes[i]) return out(200, { tard: true, ...vuePartie(x, moi.name) });
        const c = Array.isArray(b.c) ? b.c.map(Number) : [], eq = (p, q) => p[0] === q[0] && p[1] === q[1];
        const a = [c[0], c[1]], z = [c[2], c[3]];
        if (!((eq(a, m.a) && eq(z, m.b)) || (eq(a, m.b) && eq(z, m.a)))) return out(200, { faux: true, ...vuePartie(x, moi.name) });
        x.gagnes[i] = { name: moi.name }; marque(j);
        if (x.mots.every((_, k) => x.gagnes[k])) await termine(x);
        pousse(x); return out(200, { gagne: true, ...vuePartie(x, moi.name) });
      }
      if (x.jeu === "fl") {
        const F = x.F, m = F.mots[Number(b.i)]; if (!m) return out(400, { error: "mot" });
        if (x.gagnes[m.id] || m.cases.every(k => x.rempli[k])) return out(200, { tard: true, ...vuePartie(x, moi.name) });
        const rep = strip(b.rep); if (rep.length !== m.cases.length || !m.cases.every((k, n) => x.rempli[k] || F.juste(k, rep[n]))) return out(200, { faux: true, ...vuePartie(x, moi.name) });
        m.cases.forEach((k, n) => { if (!x.rempli[k]) x.rempli[k] = F.sol[k] || rep[n]; });
        x.gagnes[m.id] = { name: moi.name }; marque(j);
        for (const w of F.mots) if (!x.gagnes[w.id] && w.cases.every(k => x.rempli[k])) x.gagnes[w.id] = { name: null };   // mot complété par les croisements : personne ne le gagne
        if (F.toutes.every(k => x.rempli[k])) await termine(x);
        pousse(x); return out(200, { gagne: true, ...vuePartie(x, moi.name) });
      }
      return out(400, { error: "jeu" });
    }
    return out(200, vuePartie(x, moi.name));
  }

  // ---------------------------------------------------------------- en direct (29/11, Juvenal : « le moins de décalage possible »)
  // Chaque joueur d'une partie s'abonne par la connexion temps réel (/ws) ; dès que la partie change (point marqué, manche suivante,
  // compte à rebours, mot pris…), le serveur pousse l'état à tout le monde, sans attendre la prochaine interrogation.
  const ABOS = new Map();   // code → Set(ws)
  const cle = x => [x.etat, x.i, x.revele ? x.revele.i : -1, x.debut > Date.now() ? 1 : 0, x.joueurs.map(j => j.pts + (j.parti ? "p" : "")).join(","), Object.keys(x.gagnes || {}).length, x.syl || "", x.utilises ? x.utilises.length : 0, x.nExplo || 0, x.explo ? 1 : 0, x.tape ? x.tape.t : "", x.manche || 0, x.mot ? x.mot.length : 0, x.nFaux || 0, x.rev ? 1 + x.rev.prets.length : 0].join("|");
  // 15/12 (Juvenal) : chaque partie est recopiée dans Upstash (au plus toutes les 1,5 s) ; après un redémarrage, elle est relue au premier appel
  const ASAUVER = new Set(); let tSauve = null;
  function sauve(x) { if (!REDIS || !redis) return; ASAUVER.add(x.code); if (tSauve) return;
    tSauve = setTimeout(async () => {   // 15/12 : une écriture toutes les 4 s au plus, et seulement quand la partie a changé (quota gratuit d'Upstash)
      tSauve = null; const l = [...ASAUVER]; ASAUVER.clear();
      for (const c of l) { const y = PARTIES.get(c); if (!y) continue; try { const { cle: _c, ...o } = y; await redis(["SET", "ptx:" + c, JSON.stringify(o), "EX", "7200"]); } catch (e) {} } }, 4000); }
  async function retrouve(code) {
    code = String(code || "").toUpperCase(); let x = PARTIES.get(code); if (x || !REDIS || !redis || !/^[A-Z]{6}$/.test(code)) return x;
    try { const s = await redis(["GET", "ptx:" + code]); if (!s) return null; x = PARTIES.get(code) || JSON.parse(s); } catch (e) { return null; }
    if (!PARTIES.has(code)) { const now = Date.now(); for (const j of x.joueurs) if (!j.quitte) { j.vu = now; j.parti = false; } PARTIES.set(code, x); statAdd("appli:partie:reprise"); }   // le temps du redémarrage ne compte pas comme une absence
    return PARTIES.get(code);
  }
  function pousse(x) {
    x.cle = cle(x); sauve(x); const l = ABOS.get(x.code); if (!l || !send) return;
    for (const ws of l) { if (ws.readyState !== 1) { l.delete(ws); continue; } try { send(ws, { t: "pt", v: vuePartie(x, ws.ptNom) }); } catch (e) {} }
  }
  const estConnecte = (code, nom) => { const l = ABOS.get(code); if (!l) return false; for (const ws of l) if (ws.readyState === 1 && ws.ptNom === nom) return true; return false; };
  async function wsSub(ws, m) {
    const moi = await qui(m); const x = moi && await retrouve(m.code); if (!x || !x.joueurs.some(j => j.name === moi.name)) return;
    ws.ptNom = moi.name; const l = ABOS.get(x.code) || new Set(); l.add(ws); ABOS.set(x.code, l);
    const j = x.joueurs.find(y => y.name === moi.name); j.vu = Date.now(); if (j.parti && !j.quitte && x.etat !== "fin") j.parti = false; avance(x); pousse(x);
  }
  setInterval(() => { for (const x of PARTIES.values()) { if (x.etat === "fin" && Date.now() - x.fin > 8000) { ABOS.delete(x.code); continue; } avance(x); if (cle(x) !== x.cle) pousse(x); } }, 120).unref();
  return { wsSub, salApi, partieApi, oublieAmis, stats: () => ({ presents: [...PRES.keys()].filter(enLigne).length, defis: DEFIS.size, parties: PARTIES.size }) };
};
