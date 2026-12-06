// 29/11 : appli temps réel (sans navigateur) — salon, présence, défi ciblé, parties à plusieurs du moteur commun
const U = process.env.U || "http://localhost:3999";
const MELES = require("../appli/meles_gen.js"), FLECHES = require("../appli/fleches_mots.js");
const fs = require("fs"), path = require("path"), vm = require("vm");
let n = 0, ko = 0; const ok = (c, m) => { n++; if (!c) ko++; console.log((c ? "✅ " : "❌ ") + m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function api(route, body) { const r = await fetch(U + "/api/p/" + route, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); const j = await r.json().catch(() => ({})); j._s = r.status; return j; }
const nom = p => "T" + Math.floor(Math.random() * 90000 + 10000) + p;
(async () => {
  const J = {}; for (const k of ["A", "B", "C"]) { const r = await api("create", { name: nom(k).slice(0, 7), pin: "2468" }); J[k] = { name: r.name, token: r.token }; }
  ok(J.A.token && J.B.token && J.C.token, "3 comptes créés");
  const s = await api("screate", { ...J.A, sname: "Salon test " + J.A.name }); const S = s.salon; ok(S && S.code, "salon créé");
  for (const k of ["B", "C"]) await api("sjoin", { ...J[k], sname: S.name, scode: S.acode });
  for (const k of ["B", "C"]) await api("sdecide", { ...J.A, salon: S.code, member: J[k].name, ok: true });
  for (const k of ["A", "B", "C"]) await api("sal", { ...J[k], op: "pres", salon: S.code, ou: "accueil" });
  const p = await api("sal", { ...J.A, op: "pres", salon: S.code });
  ok(p.salon && p.salon.membres.length === 3 && p.salon.membres.every(m => m.enLigne), "présence : les 3 membres connectés dans l'onglet Salon");
  // défi Vrai ou faux à B et C
  const d = await api("sal", { ...J.A, op: "defie", salon: S.code, a: [J.B.name, J.C.name], jeu: "vf", niv: "facile" });
  ok(d.defi && d.defi.a.length === 2, "défi envoyé à 2 joueurs choisis");
  const pb = await api("sal", { ...J.B, op: "pres", salon: S.code }); ok(pb.invits.length === 1 && pb.invits[0].de === J.A.name, "B reçoit l'invitation de A");
  await api("sal", { ...J.B, op: "repond", id: d.defi.id, ok: true });
  let pa = await api("sal", { ...J.A, op: "pres", salon: S.code }); ok(pa.defis[0].rep[J.B.name] === true && pa.defis[0].etat === "attente", "A voit que B a accepté (C n'a pas encore répondu)");
  await api("sal", { ...J.C, op: "repond", id: d.defi.id, ok: false });
  pa = await api("sal", { ...J.A, op: "pres", salon: S.code }); const go = pa.defis[0].go; ok(pa.defis[0].etat === "lance" && go && go.joueurs.length === 2, "tout le monde a répondu : la partie est lancée pour A et B (C a refusé)");
  const gb = (await api("sal", { ...J.B, op: "pres", salon: S.code })).go; ok(gb && gb.code === go.code, "B reçoit l'ordre de rejoindre la partie");
  const gc = (await api("sal", { ...J.C, op: "pres", salon: S.code })).go; ok(!gc, "C (qui a refusé) n'est pas embarqué");
  // partie VF : A répond juste, B en retard
  await api("pt", { ...J.A, code: go.code }); let e = await api("pt", { ...J.B, code: go.code });
  ok(e.etat === "jeu" && e.depart > 0, "compte à rebours commun dès que les deux sont là");
  await sleep(e.depart + 100);
  e = await api("pt", { ...J.A, code: go.code }); ok(e.item && e.item.montre && e.i === 0, "manche 1 : un mot à juger (" + e.item.montre + ")");
  // pour trouver la bonne réponse sans la connaître : B se trompe exprès d'abord
  let rB = await api("pt", { ...J.B, op: "joue", code: go.code, i: 0, rep: true });
  if (rB.faux) { const rA = await api("pt", { ...J.A, op: "joue", code: go.code, i: 0, rep: false }); ok(rA.gagne && rA.revele.gagnant === J.A.name, "B s'est trompé (bloqué pour la manche), A répond juste et gagne le point"); }
  else ok(rB.gagne && rB.revele.gagnant === J.B.name, "B répond juste le premier et gagne le point");
  const r2 = await api("pt", { ...J.A, op: "joue", code: go.code, i: 0, rep: true }); ok(r2.tard || r2.revele, "après le point, la manche est close pour tout le monde");
  await sleep(2400); e = await api("pt", { ...J.B, code: go.code }); ok(e.i === 1 && e.item, "tout le monde passe à la manche suivante");
  // B quitte : A gagne
  await api("pt", { ...J.B, op: "quitte", code: go.code }); e = await api("pt", { ...J.A, code: go.code }); ok(e.etat === "fin" && e.gagnant === J.A.name, "un joueur part : la partie s'arrête, l'autre gagne");
  // 29/11 : fiche du joueur (onglet Profil) : la partie, l'adversaire et le résultat sont dans l'historique des deux joueurs
  await sleep(300); const fa = await api("fiche", { qui: J.A.name }), fb = await api("fiche", { qui: J.B.name });
  ok(fa.jx && fa.jx[0] && fa.jx[0].g === "vraifaux" && fa.jx[0].vs[0] === J.B.name && fa.jx[0].res === "g" && fa.victoires === 1, "fiche de A : Vrai ou faux gagné contre B (" + JSON.stringify(fa.jx && fa.jx[0]) + ")");
  ok(fb.jx && fb.jx[0] && fb.jx[0].res === "p" && fb.adv[0].name === J.A.name && fb.adv[0].d === 1, "fiche de B : partie perdue, A dans ses adversaires (" + JSON.stringify(fb.jx && fb.jx[0]) + " " + JSON.stringify(fb.adv) + ")");
  ok((await api("fiche", { qui: "ZZ" + Date.now() % 10000 }))._s === 404, "fiche d'un joueur inconnu : 404");
  // Mots mêlés à plusieurs
  const d2 = await api("sal", { ...J.B, op: "defie", salon: S.code, a: [J.A.name], jeu: "mm", niv: "facile" }); await api("sal", { ...J.A, op: "repond", id: d2.defi.id, ok: true });
  const g2 = (await api("sal", { ...J.A, op: "pres", salon: S.code })).go; ok(g2 && g2.jeu === "mm", "défi Mots mêlés lancé");
  await api("pt", { ...J.A, code: g2.code }); e = await api("pt", { ...J.B, code: g2.code }); await sleep(e.depart + 100); e = await api("pt", { ...J.A, code: g2.code });
  const G = MELES.grille(e.pub.n, e.pub.lvl), w = G.words[0], fin = [w.r + w.dr * (w.w.length - 1), w.c + w.dc * (w.w.length - 1)];
  let m = await api("pt", { ...J.A, op: "joue", code: g2.code, i: 0, c: [w.r, w.c, w.r, w.c + 1] }); ok(m.faux, "mots mêlés : une mauvaise sélection est refusée");
  m = await api("pt", { ...J.B, op: "joue", code: g2.code, i: 0, c: [fin[0], fin[1], w.r, w.c] }); ok(m.gagne, "mots mêlés : B entoure " + w.w + " (dans un sens ou l'autre) et le prend");
  m = await api("pt", { ...J.A, op: "joue", code: g2.code, i: 0, c: [w.r, w.c, fin[0], fin[1]] }); ok(m.tard, "mots mêlés : trop tard pour A, le mot est déjà pris");
  // Mots fléchés à plusieurs
  const d3 = await api("sal", { ...J.A, op: "defie", salon: S.code, a: [J.C.name], jeu: "fl", niv: "facile" }); await api("sal", { ...J.C, op: "repond", id: d3.defi.id, ok: true });
  const g3 = (await api("sal", { ...J.C, op: "pres", salon: S.code })).go; await api("pt", { ...J.A, code: g3.code }); e = await api("pt", { ...J.C, code: g3.code }); await sleep(e.depart + 100); e = await api("pt", { ...J.A, code: g3.code });
  const f = fs.readdirSync(path.join(__dirname, "../../public/d")).find(x => x.startsWith("gl-" + e.pub.lvl + "-t-")); const sb = { window: {} }; vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../../public/d", f), "utf8"), sb);
  const F = FLECHES.lit(sb.window.__GRIDS.find(x => x.id === e.pub.id)), mot = F.mots[0], rep = mot.cases.map(k => F.sol[k]).join("");
  m = await api("pt", { ...J.C, op: "joue", code: g3.code, i: mot.id, rep: rep.replace(/.$/, rep.slice(-1) === "A" ? "B" : "A") }); ok(m.faux, "mots fléchés : un mot faux est refusé");
  m = await api("pt", { ...J.C, op: "joue", code: g3.code, i: mot.id, rep }); ok(m.gagne && mot.cases.every(k => m.rempli[k]), "mots fléchés : C trouve « " + mot.def + " » = " + rep + ", ses lettres apparaissent chez tout le monde");
  // Mot libre : défi → course créée, les deux la rejoignent par son code
  const d4 = await api("sal", { ...J.A, op: "defie", salon: S.code, a: [J.B.name], jeu: "ml" }); await api("sal", { ...J.B, op: "repond", id: d4.defi.id, ok: true });
  const g4 = (await api("sal", { ...J.B, op: "pres", salon: S.code })).go; ok(g4 && /^[A-Z]{4}$/.test(g4.code), "défi Mot libre : une course est créée (" + (g4 && g4.code) + ")");
  const c1 = await api("mlp", { ...J.A, op: "cjoin", code: g4.code }), c2 = await api("mlp", { ...J.B, op: "cjoin", code: g4.code }); ok(c2.joueurs && c2.joueurs.length === 2 && !c1.error, "les deux joueurs sont dans la course");
  const d5 = await api("sal", { ...J.A, op: "defie", salon: S.code, a: [J.B.name, J.C.name], jeu: "sp" }); ok(d5._s === 400, "Serpent : 2 joueurs au plus (" + d5.msg + ")");
  const d6 = await api("sal", { ...J.A, op: "defie", salon: S.code, a: ["PERSONNE"], jeu: "vf" }); ok(d6._s === 400, "on ne peut défier qu'un membre du salon");
  // 06/12 : route /api/p/bombe — niveau inconnu (« constructor ») → syllabe normale ; garde-fou à 300 requêtes par minute et par adresse
  // (adresse de test à part, pour ne pas bloquer 127.0.0.1 pour les autres tests)
  async function bm(body, ipx) { const r = await fetch(U + "/api/p/bombe", { method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": ipx }, body: JSON.stringify(body) }); const j = await r.json().catch(() => ({})); j._s = r.status; return j; }
  const ipB = "test-bombe-" + Math.random().toString(36).slice(2, 8);
  for (const nv of ["constructor", "__proto__", "toString"]) { const y = await bm({ op: "syl", niv: nv }, ipB); ok(y._s === 200 && typeof y.syl === "string" && y.syl.length >= 2, "bombe : niv « " + nv + " » → syllabe non vide (" + y.syl + ")"); }
  const b1 = await bm({ op: "bot", syl: "TIO", niv: "normal" }, ipB), b2 = await bm({ op: "ex", syl: "TIO" }, ipB); ok(b1.mot && b1.mot.includes("TIO") && b2.ex && b2.ex.includes("TIO"), "bombe : mot de l'ordinateur et exemple (" + b1.mot + ", " + b2.ex + ")");
  let st = []; for (let i = 0; i < 295; i++) st.push((await bm({ op: "syl", niv: "facile" }, ipB))._s);
  ok(st.every(x => x === 200), "bombe : 300 requêtes en une minute acceptées");
  const t301 = await bm({ op: "syl", niv: "facile" }, ipB); ok(t301._s === 429, "bombe : la 301e requête de la minute est refusée (" + t301._s + ")");
  // 07/12 : liens courts et liens de suivi aussi en HEAD (vérificateurs de liens) : 302, plus de 404
  for (const l of ["/tt", "/qr", "/tmd1"]) { const r = await fetch(U + l, { method: "HEAD", redirect: "manual" }); ok(r.status === 302 && !!r.headers.get("location"), "HEAD " + l + " → 302 (" + r.status + ")"); }
  console.log("----\n" + (n - ko) + "/" + n + " contrôles réussis"); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
