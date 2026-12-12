// 05/12 : Bombe à mots contre un joueur du salon — défi, tour par tour, mot vu par l'autre, chrono de 20 s, explosion et cœur perdu.
// et dans les jeux d'action (Vrai ou faux, Tranche-mots), Mot du jour dans l'appli.
const { chromium } = require(process.env.PW || "playwright");
const U = process.env.U || "http://localhost:3999";
let n = 0, ko = 0; const ok = (c, m) => { n++; if (!c) ko++; console.log((c ? "✅ " : "❌ ") + m); };
const shot = (p, nm) => process.env.SHOTS ? p.screenshot({ path: process.env.SHOTS + "/" + nm + ".png" }) : null;
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function api(route, body) { const r = await fetch(U + "/api/p/" + route, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); return r.json(); }
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROMIUM || "/opt/pw-browsers/chromium" }); const errs = [];
  const J = {}; for (const k of ["A", "B"]) { const r = await api("create", { name: ("M" + Math.floor(Math.random() * 90000 + 10000) + k).slice(0, 7), pin: "2468" }); J[k] = { name: r.name, token: r.token }; }
  const s = await api("screate", { ...J.A, sname: "Famille " + J.A.name }); const S = s.salon;
  const mk = async me => { const c = await br.newContext({ viewport: { width: 390, height: 844 } }); const p = await c.newPage(); p.on("pageerror", e => errs.push(e.message)); await p.route(/fonts\./, r => r.abort()); await p.goto(U + "/appli"); await p.evaluate(([m, sc]) => { localStorage.setItem("fl-me", JSON.stringify(m)); localStorage.setItem("mp-appli-salon", sc); }, [me, S.code]); await p.goto(U + "/mentions-legales"); await p.goto(U + "/appli#salon"); await sleep(1500); return p; };
  // B demande à entrer par le lien d'invitation, A accepte dans l'onglet Salon
  const b = await mk(J.B); await b.evaluate(() => localStorage.setItem("mp-appli-salon", ""));
  await b.goto(U + "/mentions-legales"); await b.goto(U + "/appli#rejoindre/" + S.acode + "/" + encodeURIComponent(S.name)); await sleep(1500);
  ok(await b.isVisible("#fenSalon") && (await b.inputValue("#fsCode")) === S.acode, "lien d'invitation : le formulaire « Rejoindre un salon » est rempli");
  await b.click("#fsGo"); await sleep(800);
  const a = await mk(J.A); await sleep(800);
  ok(await a.isVisible('#salonCorps [data-ok="' + J.B.name + '"]'), "A voit la demande d'entrée de B dans l'onglet Salon");
  await a.click('#salonCorps [data-ok="' + J.B.name + '"]'); await sleep(1500);
  await b.evaluate(sc => localStorage.setItem("mp-appli-salon", sc), S.code); await b.goto(U + "/mentions-legales"); await b.goto(U + "/appli#salon"); await sleep(2500); await a.click("#nav [data-v=accueil]"); await a.click("#nav [data-v=salon]"); await sleep(4800);
  const d = await api("sal", { ...J.A, op: "defie", salon: S.code, a: [J.B.name], jeu: "bm", niv: "facile" });
  ok(d.defi && d.defi.nom === "Bombe à mots", "défi Bombe à mots envoyé");
  await b.waitForSelector("#rtOui", { timeout: 8000 }).catch(() => {}); await b.click("#rtOui"); await sleep(3500);
  ok(await a.isVisible(".jeu-bm") && await b.isVisible(".jeu-bm"), "les deux joueurs arrivent dans l'arène de la bombe");
  await sleep(5500);
  const v = await a.evaluate(() => PARTIE.etat()); ok(v && v.mode === "bombe" && v.syl && v.tour, "partie lancée : syllabe " + (v && v.syl) + ", au tour de " + (v && v.tour));
  ok(await a.textContent("#btNomAdv") === J.B.name && await b.textContent("#btNomAdv") === J.A.name, "chacun voit l'autre en face (nom)");
  { const perso = (pg, k) => pg.evaluate(k => (document.querySelector("#btP" + k + " img").src.match(/\/bt-([a-z]+)-/) || [])[1], k);
    const a0 = await perso(a, 0), a1 = await perso(a, 1), b0 = await perso(b, 0), b1 = await perso(b, 1);
    ok(a0 && a1 && a0 !== a1 && a0 === b1 && a1 === b0, "les deux joueurs voient les mêmes personnages, chacun le sien à gauche (" + [a0, a1, b0, b1] + ")"); }
  const qui = v.tour === J.A.name ? a : b, autre = qui === a ? b : a;
  ok(!(await qui.evaluate(() => document.querySelector("#bmClavier").classList.contains("off"))) && await autre.evaluate(() => document.querySelector("#bmClavier").classList.contains("off")), "clavier actif seulement chez celui qui tient la bombe");
  await shot(qui, "bm1_tour"); await shot(autre, "bm1_attente");
  const mot = (await api("bombe", { op: "bot", syl: v.syl, niv: "facile", deja: [] })).mot;
  for (const l of mot.slice(0, 3)) { await qui.click('#bmClavier [data-k="' + l + '"]'); await sleep(60); }
  await sleep(900); ok((await autre.textContent("#bmSaisie")) === mot.slice(0, 3) && await autre.evaluate(() => document.querySelector("#bmSaisie").classList.contains("adv")), "l'adversaire voit le mot s'écrire dans la case, en orange (" + mot.slice(0, 3) + ")");
  for (const l of mot.slice(3)) await qui.click('#bmClavier [data-k="' + l + '"]');
  await qui.click('#bmClavier [data-k="Enter"]'); await sleep(1200);
  const v2 = await a.evaluate(() => PARTIE.etat());
  ok(v2.tour && v2.tour !== v.tour && v2.joues.length === 1, "mot accepté (" + mot + ") : la bombe passe à l'autre");
  ok((await autre.textContent("#bmJoues")).includes(mot.split("").join("")) || (await autre.textContent("#bmJoues")).replace(/\s/g, "").includes(mot), "« Déjà joués » chez l'autre");
  await shot(autre, "bm2_a_toi");
  // le même mot est refusé
  for (const l of mot) await autre.click('#bmClavier [data-k="' + l + '"]'); await autre.click('#bmClavier [data-k="Enter"]'); await sleep(900);
  ok(/Déjà joué/.test(await autre.textContent("#bmMsg")), "un mot déjà joué est refusé");
  { const L = require(require("path").join(__dirname, "..", "..", "bombe_lemmes.json")), syl2 = (await a.evaluate(() => PARTIE.etat())).syl, conj = Object.keys(L.c).find(w => w.includes(syl2) && w.length <= 9);
    const r = await autre.evaluate(m => PARTIE.joue(0, m), conj); ok(r.faux && /infinitif/.test(r.raison || ""), "verbe conjugué refusé avec l'explication : « " + (r.raison || "") + " »"); }
  // personne ne joue : explosion au bout de 20 s, un cœur en moins
  await sleep(21500); const v3 = await a.evaluate(() => PARTIE.etat());
  ok(Object.values(v3.vies).sort().join() === "2,3", "chrono à zéro : la bombe explose, un cœur perdu (" + JSON.stringify(v3.vies) + ")");
  ok((await autre.$$eval("#btJ0 .bt-vies i.perdu", x => x.length)) === 1, "le cœur perdu se voit chez le perdant");
  await shot(autre, "bm3_boum"); await sleep(4000); const v4 = await a.evaluate(() => PARTIE.etat());
  ok(v4.syl && v4.syl !== v.syl && v4.tour === v2.tour, "nouvelle syllabe, le perdant commence");
  await a.click("#jeuRetour"); await sleep(300); await a.click("#fqAccueil"); await sleep(2500);
  ok(await b.isVisible("#paFin"), "A part : B gagne, écran de fin");
  ok(!errs.length, "aucune erreur JS " + errs.join(" | "));
  console.log(n - ko + "/" + n); await br.close(); process.exit(ko ? 1 : 0);
})();
