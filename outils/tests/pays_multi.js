// 06/12 : Pays mystère contre un joueur du salon — défi, lettre par lettre au tour par tour, lettre fausse, chrono de 20 s, pays trouvé, pays suivant.
const { chromium } = require(process.env.PW || "playwright");
const U = process.env.U || "http://localhost:3999";
let n = 0, ko = 0; const ok = (c, m) => { n++; if (!c) ko++; console.log((c ? "✅ " : "❌ ") + m); };
const shot = (p, nm) => process.env.SHOTS ? p.screenshot({ path: process.env.SHOTS + "/" + nm + ".png" }) : null;
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function api(route, body) { const r = await fetch(U + "/api/p/" + route, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); return r.json(); }
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROMIUM || "/opt/pw-browsers/chromium" }); const errs = [];
  const J = {}; for (const k of ["A", "B"]) { const r = await api("create", { name: ("P" + Math.floor(Math.random() * 90000 + 10000) + k).slice(0, 7), pin: "2468" }); J[k] = { name: r.name, token: r.token }; }
  const s = await api("screate", { ...J.A, sname: "Famille " + J.A.name }); const S = s.salon;
  await api("sal", { ...J.B, op: "pres" });
  const mk = async (me, sc) => { const c = await br.newContext({ viewport: { width: 390, height: 844 } }); const p = await c.newPage(); p.on("pageerror", e => errs.push(e.message)); await p.route(/fonts\./, r => r.abort()); await p.goto(U + "/appli"); await p.evaluate(([m, x]) => { localStorage.setItem("fl-me", JSON.stringify(m)); localStorage.setItem("mp-appli-salon", x); }, [me, sc]); await p.goto(U + "/mentions-legales"); await p.goto(U + "/appli#salon"); await sleep(1500); return p; };
  const b = await mk(J.B, ""); await b.goto(U + "/mentions-legales"); await b.goto(U + "/appli#rejoindre/" + S.acode + "/" + encodeURIComponent(S.name)); await sleep(1500); await b.click("#fsGo"); await sleep(800);
  const a = await mk(J.A, S.code); await sleep(800);
  await a.click('#salonCorps [data-ok="' + J.B.name + '"]'); await sleep(1500);
  await b.evaluate(sc => localStorage.setItem("mp-appli-salon", sc), S.code); await b.goto(U + "/mentions-legales"); await b.goto(U + "/appli#salon"); await sleep(2500); await a.click("#nav [data-v=accueil]"); await a.click("#nav [data-v=salon]"); await sleep(4800);
  // le choix du jeu dans l'onglet Salon propose Pays mystère
  await a.click('#salonCorps [data-d="' + J.B.name + '"]'); await sleep(400);
  ok(await a.isVisible('#cjListe [data-j="py"]') && await a.isVisible('#cjListe [data-j="bm"]'), "« Défier » propose Pays mystère et Bombe à mots");
  await a.click("#fenChoixJeu button.lien"); await sleep(300);
  const d = await api("sal", { ...J.A, op: "defie", salon: S.code, a: [J.B.name], jeu: "py", niv: "normal" });
  ok(d.defi && d.defi.nom === "Pays mystère", "défi Pays mystère envoyé");

  await b.waitForSelector("#rtOui", { timeout: 8000 }).catch(() => {}); await b.click("#rtOui"); await sleep(3500);
  ok(await a.isVisible(".jeu-py") && await b.isVisible(".jeu-py"), "les deux joueurs arrivent dans Pays mystère");
  await sleep(5500);
  let v = await a.evaluate(() => PARTIE.etat()); ok(v && v.mode === "pays" && v.manche === 1 && v.tour, "partie lancée : pays 1/5, au tour de " + (v && v.tour));
  ok(await a.textContent("#pyAdv .py-nom") === J.B.name && await b.textContent("#pyAdv .py-nom") === J.A.name, "chacun voit l'autre en face (nom)");
  let qui = v.tour === J.A.name ? a : b, autre = qui === a ? b : a;
  ok(!(await qui.evaluate(() => document.querySelector("#pyClavier").classList.contains("off"))) && await autre.evaluate(() => document.querySelector("#pyClavier").classList.contains("off")), "clavier actif seulement chez celui dont c'est le tour");
  await shot(qui, "py1_tour"); await shot(autre, "py1_attente");
  // une bonne lettre : F (France…)
  await qui.click('#pyClavier [data-k="F"]'); await sleep(1200);
  v = await a.evaluate(() => PARTIE.etat());
  ok(v.mot.length === 1 && v.mot[0].l === "F" && v.tour !== (qui === a ? J.A.name : J.B.name), "lettre F acceptée : la main passe à l'autre");
  ok((await autre.textContent("#pyMot")).includes("F"), "l'autre voit le F dans le mot");
  // une lettre fausse : FZ
  await autre.click('#pyClavier [data-k="Z"]'); await sleep(1400);
  v = await a.evaluate(() => PARTIE.etat());
  ok(v.mot.length === 1 && v.faux && v.faux.pourquoi === "lettre" && v.tour === (qui === a ? J.A.name : J.B.name), "lettre Z refusée : la main revient, sans point");
  ok(/aucun pays/i.test(await qui.textContent("#pyMsg")), "message chez l'autre : « … s'est trompé »");
  // F-R-A-N-C-E : on finit le pays à tour de rôle

  let tour = qui; for (const l of "RANCE") { await tour.click('#pyClavier [data-k="' + l + '"]'); await sleep(900); tour = tour === a ? b : a; }
  await sleep(2500); v = await a.evaluate(() => PARTIE.etat());
  const fin = tour === a ? b : a, nomFin = fin === a ? J.A.name : J.B.name;
  ok(v.rev && v.rev.p.n === "France" && v.rev.q === nomFin && v.rev.cag === 3, "FRANCE complété par " + nomFin + " : cagnotte de 3");
  ok(await a.isVisible("#pyRevele h3") && (await b.textContent("#pyRevele h3")) === "France", "le drapeau et l'histoire s'affichent chez les deux");
  await shot(a, "py2_revele"); await shot(b, "py2_revele_b");
  // les deux appuient sur « Pays suivant »
  await a.click("#pySuite"); await sleep(600); ok(/En attente/.test(await a.textContent("#pySuite")), "« Pays suivant » : A attend B");
  await b.click("#pySuite"); await sleep(2500); v = await a.evaluate(() => PARTIE.etat());
  ok(v.manche === 2 && !v.rev && v.mot.length === 0, "pays 2/5 commence");
  ok(!(await a.isVisible("#pyRevele")) && (await a.textContent("#pyMot")).replace(/\s/g, "") === "?", "écran remis à zéro pour le pays suivant");
  // personne ne joue : au bout de 20 s, la main passe
  const t1 = v.tour; await sleep(21500); v = await a.evaluate(() => PARTIE.etat());
  ok(v.tour && v.tour !== t1 && v.faux && v.faux.pourquoi === "temps", "20 s sans lettre : la main passe");
  // 12/12 (Juvenal) : deux ratés de suite = -1 pt — celui qui vient de laisser filer le temps se trompe encore au tour suivant
  { const pT1 = t1 === J.A.name ? a : b, pY = pT1 === a ? b : a, pts = n => (v.joueurs.find(j => j.name === n) || {}).pts;
    await pY.click('#pyClavier [data-k="F"]'); await sleep(1300); v = await a.evaluate(() => PARTIE.etat()); const avant = pts(t1);
    await pT1.dispatchEvent(`#pyClavier [data-k="'"]`, "pointerdown"); await sleep(1400); v = await a.evaluate(() => PARTIE.etat());
    ok(v.faux && v.faux.q === t1 && v.faux.pen === 1 && pts(t1) === avant - 1, "2e raté de suite à deux : −1 pt (" + avant + " → " + pts(t1) + ")");
    ok(/−1 pt/.test(await pT1.textContent("#pyMsg")) && /−1 pt/.test(await pY.textContent("#pyMsg")), "les deux voient « Deux ratés de suite : −1 pt »"); }
  // 07/12 : actualisation PENDANT la partie → la fenêtre « Partie en cours » s'ouvre toujours (après la question au serveur)
  await b.reload(); await sleep(2500); ok(await b.isVisible("#fenQuit"), "actualisation pendant la partie : fenêtre « Partie en cours »");
  await b.click("#fqReprendre"); await sleep(2500); ok(await b.isVisible(".jeu-py"), "« Reprendre le jeu » : retour dans la partie");
  await a.click("#jeuRetour"); await sleep(300); await a.click("#fqAccueil"); await sleep(2500);
  ok(await b.isVisible("#paFin"), "A part : B gagne, écran de fin");
  // 07/12 : partie finie → actualiser sur l'écran de fin n'ouvre plus « Partie en cours »
  ok(await b.evaluate(() => sessionStorage.getItem("mp-jeu-encours")) === "", "partie finie : plus retenue comme « en cours »");
  await b.reload(); await sleep(2500);
  ok(!(await b.isVisible("#fenQuit")), "actualisation après la fin : pas de fenêtre « Partie en cours »");
  // partie retenue mais effacée du serveur (404) : pas de fenêtre non plus
  await b.evaluate(() => sessionStorage.setItem("mp-jeu-encours", JSON.stringify({ id: "py", partie: "ZZZZZ" }))); await b.reload(); await sleep(2500);
  ok(!(await b.isVisible("#fenQuit")) && await b.evaluate(() => sessionStorage.getItem("mp-jeu-encours")) === "", "partie disparue du serveur : pas de fenêtre « Partie en cours »");
  ok(!errs.length, "aucune erreur JS " + errs.join(" | "));
  console.log(n - ko + "/" + n); await br.close(); process.exit(ko ? 1 : 0);
})();
