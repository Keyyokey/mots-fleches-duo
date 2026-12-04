// 29/11 : appli refaite — onglet Salon, défi ciblé avec invitation, parties à plusieurs dans l'appli (Magnético, Mots mêlés)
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
  ok(await a.isVisible('#salonCorps [data-d="' + J.B.name + '"]'), "Salon : B apparaît connecté, avec un bouton Défier"); await shot(a, "1_salon");
  // A défie B à Magnético
  await a.click('#salonCorps [data-d="' + J.B.name + '"]'); await sleep(300); await a.click('#cjListe [data-j="mg"]'); await sleep(500);
  ok(await a.isChecked('.rt-qui input[value="' + J.B.name + '"]'), "le joueur choisi est déjà coché"); await shot(a, "2_choix");
  await a.click("#rtGo"); await sleep(400); ok(await a.isVisible("text=Défi envoyé"), "A : « Défi envoyé », en attente de la réponse");
  await b.waitForSelector("#rtOui", { timeout: 8000 }).catch(() => {}); ok(await b.isVisible("#rtOui"), "B reçoit l'invitation (Accepter / Refuser)"); await shot(b, "3_invitation"); await shot(a, "3b_attente");
  await b.click("#rtOui"); await sleep(3500);
  ok(await a.isVisible("#v-jeu") && await b.isVisible("#v-jeu"), "les deux joueurs arrivent dans Magnético à plusieurs");
  await sleep(4500);
  const item = await b.evaluate(() => PARTIE.etat() && PARTIE.etat().item);
  await shot(b, "4_mg_multi");
  ok(item && item.def && item.bulles.length >= 3, "manche 1 : même définition et mêmes bulles pour tous (" + (item && item.def) + ")");
  // B trouve la bonne réponse (on la cherche dans la liste des mots, comme un joueur qui connaît le mot)
  const rep = await b.evaluate(it => { for (const k in MG_MOTS) for (const e of MG_MOTS[k]) { const p = e.split("|"); if (p[1] === it.def) { const s = p[0].split("-"); if (s.length === it.n && s.every(x => it.bulles.includes(x))) return s.join(""); } } return null; }, item);
  const r = await b.evaluate(rep => PARTIE.joue(0, rep), rep); ok(r.gagne, "B est le plus rapide : il gagne le point");
  await sleep(1200); await shot(a, "5_revele"); ok(await a.evaluate(() => PARTIE.etat().joueurs.some(j => j.pts === 1)), "A voit le point de B");
  await sleep(2500); ok(await a.evaluate(() => PARTIE.etat().i === 1), "tout le monde passe au mot suivant");
  await a.click("#jeuRetour"); await sleep(300); ok(await a.isVisible("#fenQuit"), "quitter une partie à plusieurs : fenêtre de décision"); await a.click("#fqAccueil"); await sleep(2000);
  await shot(b, "6_fin"); ok(await b.isVisible("#paFin"), "A part : la partie s'arrête chez B, écran de fin avec le classement de la partie");
  await b.click("#paAcc"); await sleep(500);
  // Vrai ou faux à plusieurs (page du jeu d'action)
  const d = await api("sal", { ...J.A, op: "defie", salon: S.code, a: [J.B.name], jeu: "vf", niv: "facile" });
  await b.waitForSelector("#rtOui", { timeout: 8000 }).catch(() => {}); await b.click("#rtOui");
  await a.goto(U + "/appli"); await sleep(5000);
  ok(/vraifaux/.test(a.url()) && /vraifaux/.test(b.url()), "défi Vrai ou faux : les deux pages s'ouvrent (" + new URL(a.url()).pathname + ")");
  await sleep(4500); const m1 = await a.textContent("#mot"); ok(m1 && m1 !== "…" && (await b.textContent("#mot")) === m1, "même mot chez les deux : « " + m1 + " »");
  await shot(a, "7_vf"); await b.click("#bJuste"); await sleep(600); await shot(b, "8_vf_rep"); await a.click("#bFaux"); await sleep(900);
  const pts = await a.evaluate(() => PARTIE.etat().joueurs.map(j => j.pts).join("+")); ok(pts === "1+0" || pts === "0+1", "un seul point pour le plus rapide qui a juste (" + pts + ")");
  ok(await a.evaluate(() => document.body.classList.contains("act-multi") && !!document.querySelector(".act-bande .pa-j")), "bande des joueurs, pas de vies");
  // retour du téléphone dans un jeu seul : fenêtre « Partie en cours » ; Accueil ; un 2e retour ne ramène jamais dans le jeu
  { const c = await br.newContext({ viewport: { width: 390, height: 844 } }); const p = await c.newPage(); p.on("pageerror", e => errs.push(e.message));
    const C3 = await api("create", { name: ("R" + Math.floor(Math.random() * 90000 + 10000)).slice(0, 7), pin: "2468" });
    await p.goto(U + "/mentions-legales"); await p.evaluate(m => localStorage.setItem("fl-me", JSON.stringify(m)), { name: C3.name, token: C3.token }); await p.goto(U + "/appli"); await sleep(1200);
    await p.click("#jeux [data-j=mm]"); await sleep(300); await p.click("#fjNiv button[data-v=facile]"); await p.click("#fjSeul"); await sleep(1200);
    await p.goBack().catch(() => {}); await sleep(500);
    ok(await p.isVisible("#fenQuit") && await p.isVisible("#fqPause") && await p.isVisible("#fqAnnuler") && await p.isVisible("#fqAccueil") && await p.isVisible("#v-jeu"), "retour du téléphone dans un jeu : reprendre / pause / annuler / accueil");
    await p.click("#fqPause"); await sleep(200); ok(await p.isVisible("#fenPause"), "« Mettre en pause » : écran de pause"); await p.click("#fpReprendre"); await sleep(200);
    await p.reload(); await sleep(1800); ok(await p.isVisible("#fenQuit") && !(await p.isVisible("#fqPause")), "actualisation pendant le jeu : la fenêtre propose de reprendre");
    await p.click("#fqReprendre"); await sleep(1200); ok(await p.isVisible("#v-jeu") && await p.isVisible(".mm-grille"), "« Reprendre le jeu » : la même grille revient");
    await p.goBack().catch(() => {}); await sleep(400); await p.click("#fqAccueil"); await sleep(500); ok(await p.isVisible("#v-accueil"), "« Accueil » : retour à l'accueil, partie gardée");
    await p.goBack().catch(() => {}); await sleep(600); ok(!(await p.isVisible("#v-jeu")), "un nouveau retour ne ramène pas dans le jeu (" + new URL(p.url()).hash + ")");
    // « Annuler la partie » (Juvenal, 29/11) : vrai retour à l'accueil, aucune fenêtre du jeu, plus de « Reprendre ma partie »
    for (const j of ["fl", "mm"]) {
      await p.click("#nav [data-v=accueil]"); await sleep(300); await p.click("#jeux [data-j=" + j + "]"); await sleep(300);
      if (await p.isVisible("#fjReprendre")) await p.click("#fjReprendre"); else { await p.click("#fjNiv button[data-v=normal]"); await p.click("#fjSeul"); } await sleep(1500);
      await p.goBack().catch(() => {}); await sleep(500); await p.click("#fqAnnuler"); await sleep(600);
      ok(await p.isVisible("#v-accueil") && !(await p.isVisible("#fenJeu")) && !(await p.evaluate(k => localStorage.getItem(k), "mp-" + j + "-partie")), "« Annuler la partie » (" + j + ") : accueil, partie effacée");
      await p.click("#jeux [data-j=" + j + "]"); await sleep(300); ok(!(await p.isVisible("#fjReprendre")), "après Annuler (" + j + ") : plus de « Reprendre ma partie »"); await p.click("#fenJeuX"); await sleep(200);
    }
    await p.click("#jeux [data-j=fl]"); await sleep(300); await p.click("#fjNiv button[data-v=facile]"); await p.click("#fjSeul"); await sleep(1500); await p.reload(); await sleep(1800);
    await p.click("#fqAnnuler"); await sleep(600); ok(await p.isVisible("#v-accueil") && !(await p.isVisible("#fenJeu")) && !(await p.evaluate(() => localStorage.getItem("mp-fl-partie"))), "actualisation puis « Annuler » : accueil, partie effacée");
    await c.close(); }
  // Mot du jour dans l'appli
  const c = await br.newContext({ viewport: { width: 390, height: 844 } }); const m = await c.newPage(); m.on("pageerror", e => errs.push(e.message)); await m.goto(U + "/appli#motdujour"); await sleep(1800);
  ok(await m.isVisible("#v-ml") && (await m.textContent("#num")) === "Mot du jour", "Mot du jour : s'ouvre dans l'appli (lien direct #motdujour)");
  ok(errs.length === 0, "aucune erreur JavaScript" + (errs.length ? " : " + errs.slice(0, 3).join(" | ") : ""));
  await br.close(); console.log("----\n" + (n - ko) + "/" + n); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
