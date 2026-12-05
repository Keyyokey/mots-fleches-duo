// Serpent des mots (29/11) : solo (pilote automatique : lettres mangées dans l'ordre, mot écrit, mur = vie perdue, fin),
// duel à deux (code, compte à rebours, serpent de l'autre reçu pour l'affichage en transparence, vainqueur, bonus).
const { chromium } = require(process.env.PW || 'playwright'); const fs = require('fs'), path = require('path');
const U = process.env.U || 'http://localhost:3999'; const res = []; const ok = (c, l) => { res.push((c ? '✅ ' : '❌ ') + l); return c };
const sleep = ms => new Promise(r => setTimeout(r, ms));
// pilote (v2, mouvement continu) : vise la prochaine lettre ; s'écarte des robots trop proches
const PILOTE = `window.__pilote = setInterval(() => { { const g0 = __sp.etat(); if (g0 && g0.annonce) document.getElementById('annGo').click(); }
  const G = window.__sp && __sp.etat(); if (!G || G.fini || !G.mot) return; const me = G.moi, att = G.mot.w[G.k];
  const l = G.lettres.find(l => l.ch === att); if (!l) return; let x = l.x, y = l.y;
  for (const r of G.robots) if (r.vivant) for (const p of r.corps) { const d = Math.hypot(p[0] - me.x, p[1] - me.y); if (d < 9) { x = me.x + (me.x - p[0]) * 3; y = me.y + (me.y - p[1]) * 3; break; } }
  __sp.vise(Math.max(4, Math.min(96, x)), Math.max(4, Math.min(146, y)));
}, 50);`;
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium' }); const errs = [];
  const mk = async () => { const c = await br.newContext({ viewport: { width: 390, height: 844 } }); const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.route(/fonts\./, r => r.abort()); await p.goto(U + '/appli');
    const r = await p.evaluate(async () => (await fetch('/api/p/create', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'SP' + Math.floor(Math.random() * 90000 + 10000), pin: '2468' }) })).json());
    await p.evaluate(r => localStorage.setItem('fl-me', JSON.stringify({ name: r.name, token: r.token })), r); p.nom = r.name; return p; };
  const a = await mk();
  ok(await a.locator('#jeux [data-j=sp]').count() === 1, 'carte Serpent des mots dans l\'appli');
  await a.goto(U + '/serpent'); await sleep(700);
  ok(await a.isVisible('#debut') && await a.isVisible('#defierSalon') && await a.isVisible('#rapide'), 'fenêtre de départ (comme celle de l\'appli) : niveaux, « Défier des joueurs de mon salon », duel rapide');
  await a.click('#niveaux button[data-v=facile]'); await a.click('#jouerSeul'); await sleep(800);
  // 05/12 : annonce du mot avant de jouer (chrono arrêté), lettre à manger en jaune, flèche guide
  { const an = await a.evaluate(() => ({ vu: !document.getElementById('annonce').hidden, tuiles: document.querySelectorAll('#annonce .sp-a-mot span').length, mot: __sp.etat().mot.w, t: __sp.etat().t, joy: !!document.querySelector('#annonce .sp-a-joy') }));
    await sleep(700); const t2 = await a.evaluate(() => __sp.etat().t);
    ok(an.vu && an.tuiles === an.mot.length && an.t === t2 && an.joy, 'mot annoncé avant de jouer (' + an.mot + ', ' + an.tuiles + ' tuiles), chrono arrêté, aide joystick la 1re fois');
    await a.click('#annGo'); await sleep(500);
    const sl = await a.evaluate(() => ({ suiv: (document.querySelector('#slots .suiv') || {}).textContent, att: __sp.etat().mot.w[0], cache: document.getElementById('annonce').hidden, t: __sp.etat().t, txt: document.getElementById('slots').textContent }));
    ok(sl.cache && sl.t > 0 && sl.suiv === sl.att && sl.txt === an.mot, '« C\'est parti » : la partie démarre, le mot est écrit en entier et la lettre à manger est en jaune (' + sl.suiv + ')'); }
  const e0 = await a.evaluate(() => { const G = __sp.etat(); return { mot: G.mot.w, lettres: G.lettres.length, def: document.querySelector('#def').textContent }; });
  ok(e0.mot.length >= 4 && e0.lettres === 3 && e0.def.length > 2, 'Facile : la prochaine lettre et 2 pièges (' + e0.mot + ', « ' + e0.def + ' »)');
  await a.click('#maison'); await sleep(300);
  const q0 = await a.evaluate(() => ({ vu: !document.querySelector('#quitter').hidden, fige: ACT.fige(), t: __sp.etat().t, url: location.pathname }));
  await sleep(600); const q1 = await a.evaluate(() => __sp.etat().t);
  ok(q0.vu && q0.fige && q0.url === '/serpent' && q1 === q0.t, 'accueil pendant la partie : « Quitter la partie ? », jeu en pause');
  await a.click('#quitNon'); await sleep(400); ok(await a.evaluate(() => document.querySelector('#quitter').hidden && !ACT.fige() && __sp.etat().t > 0), '« Continuer la partie » : la partie reprend');
  await a.evaluate(() => history.back()); await sleep(500); ok(await a.evaluate(() => !document.querySelector('#quitter').hidden && location.pathname === '/serpent'), 'retour arrière pendant la partie : la même fenêtre de décision');
  await a.click('#quitNon'); await sleep(200);
  ok(await a.evaluate(() => ['#quitNon', '#quitPause', '#quitAnnule', '#quitOui'].every(s => !!document.querySelector(s))), 'fenêtre « Partie en cours » : reprendre, pause, annuler, accueil');
  await a.reload(); await sleep(1500);
  ok(await a.isVisible('#quitter') && await a.isVisible('#quitNon') && await a.isVisible('#quitAnnule') && await a.isVisible('#quitOui'), 'actualiser pendant la partie : au retour, la fenêtre propose reprendre / annuler / accueil');
  await a.click('#quitNon'); await sleep(800); ok(await a.evaluate(() => ACT.en() && !!__sp.etat()), '« Reprendre le jeu » relance la partie au même niveau');
  await a.evaluate(() => { const b = document.getElementById('annGo'); if (b && !document.getElementById('annonce').hidden) b.click(); }); await sleep(200);
  ok(await a.evaluate(() => __sp.etat().robots.length === 1 && !!window.SERPENT_POIDS && window.SERPENT_POIDS.length === window.SERPENT_IA.TAILLE), 'Facile : un serpent-robot piloté par son réseau de neurones');
  const p0 = await a.evaluate(() => { const r = __sp.etat().robots[0]; return [r.x, r.y]; }); await sleep(1500);
  const p1 = await a.evaluate(() => { const r = __sp.etat().robots[0]; return [r.x, r.y, r.vivant]; });
  ok(Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) > 3 || !p1[2], 'le robot se déplace tout seul');
  await a.evaluate(PILOTE); for (let i = 0; i < 40 && !(await a.evaluate(() => __sp.etat().nbMots)); i++) await sleep(1000);
  const e1 = await a.evaluate(() => { const G = __sp.etat(); return { mots: G.nbMots, score: G.score, long: G.moi.long, vies: G.vies }; });
  ok(e1.mots >= 1 && e1.long > 16, 'lettres mangées dans l\'ordre, mot écrit, serpent qui grandit (' + JSON.stringify(e1) + ')');
  await a.evaluate(() => { clearInterval(__pilote); __sp.vise(50, 75); __sp.etat().robots.forEach(r => { r.vivant = false; r.mort = 999; }); });
  await sleep(900);
  { const bj = await a.locator('#joy').boundingBox(), cx = bj.x + bj.width / 2, cy = bj.y + bj.height / 2;
    await a.evaluate(() => { const g = __sp.etat(); g.moi.invul = 9; g.pause = 0; g.annonce = 0; document.getElementById('annonce').hidden = true; g.moi.x = 50; g.moi.y = 55; g.moi.energie = 1; g.gardeL = g.lettres; g.lettres = []; });   // pas de choc ni de lettre pendant la mesure
    await a.mouse.move(cx, cy); await a.mouse.down(); await a.mouse.move(cx + bj.width * 0.38, cy, { steps: 3 });
    ok(!(await a.evaluate(() => document.querySelector('#joy').classList.contains('turbo'))), 'joystick : grand disque de direction (jusqu\'à 38 % de la largeur) sans turbo');
    await a.mouse.move(cx + bj.width * 0.47, cy, { steps: 3 }); await sleep(700);
    ok(await a.evaluate(() => document.querySelector('#joy').classList.contains('turbo') && __sp.etat().moi.energie < 0.9 && __sp.etat().moi.turbo > 0.5), 'turbo : anneau extérieur du joystick, la jauge se vide, la vitesse monte en douceur');
    await a.mouse.up(); await sleep(900); await a.evaluate(() => { const g = __sp.etat(); g.lettres = g.gardeL; }); ok(await a.evaluate(() => __sp.etat().moi.turbo < 0.2 && !document.querySelector('#joy').classList.contains('turbo')), 'turbo : relâché, la vitesse redescend'); }
  { const pj = await a.locator('#joy').boundingBox(), pc = await a.locator('#bC').boundingBox(); ok(pj.x > pc.x + pc.width, 'joystick à droite, Cacher à gauche'); ok(!(await a.$('#bT')), 'plus de bouton Turbo séparé'); }
  await a.evaluate(() => { const g = __sp.etat(); if (g.annonce) document.getElementById('annGo').click(); }); const jb = await a.locator('#joy').boundingBox(), x0 = await a.evaluate(() => __sp.etat().moi.x);
  await a.evaluate(() => { __sp.vise(null); const g = __sp.etat(); if (g.annonce) document.getElementById('annGo').click(); g.moi.invul = 3; }); await a.mouse.move(jb.x + jb.width / 2, jb.y + jb.height / 2); await a.mouse.down(); await a.mouse.move(jb.x + 4, jb.y + jb.height / 2, { steps: 4 }); await sleep(1000);
  const x1 = await a.evaluate(() => __sp.etat().moi.x); await a.mouse.up();
  ok(x1 < x0 - 5, 'joystick poussé à gauche : le serpent part vers la gauche de l\'écran (' + x0.toFixed(0) + ' → ' + x1.toFixed(0) + ')');
  await a.click('#bC'); ok((await a.textContent('#bC em')) === '×1' && await a.evaluate(() => __sp.etat().cacheFin > __sp.etat().t), '« Cacher » : une charge utilisée, lettres cachées aux robots');
  const v0 = await a.evaluate(() => __sp.etat().vies);
  await a.evaluate(() => { const me = __sp.etat().moi; me.invul = 0; __sp.vise(-30, me.y); });
  for (let i = 0; i < 30 && await a.evaluate(() => __sp.etat().vies) >= v0; i++) await sleep(200);
  ok(await a.evaluate(() => __sp.etat().vies) < v0, 'mur : une vie en moins');
  await a.evaluate(() => { __sp.etat().t = 119.5; }); await sleep(2000);
  ok(await a.isVisible('#fin'), 'fin de partie au bout des 2 minutes'); await sleep(1200);
  ok(/\+\d|Plafond/.test(await a.textContent('#finPts')), 'points au classement (' + await a.textContent('#finPts') + ')');
  // duel
  const b = await mk(); await a.goto(U + '/serpent'); await b.goto(U + '/serpent'); await sleep(700);
  await a.evaluate(() => ACT.ouvre('duel')); await sleep(200); await a.click('#dInvite'); await sleep(900); const code = (await a.textContent('#attCode')).trim();
  ok(/^[A-Z]{4}$/.test(code) && await a.isVisible('#attLien'), 'duel : code et lien d\'invitation (' + code + ')');
  await b.evaluate(() => ACT.ouvre('duel')); await sleep(200); await b.fill('#dCode', code); await b.click('#dRejoindre'); await sleep(1500);
  ok(await b.isVisible('#decompte'), 'duel : compte à rebours');
  await sleep(2500); await a.evaluate(PILOTE); await b.evaluate(PILOTE); await sleep(5000);
  const ga = await a.evaluate(() => ((__sp.duel() || {}).autre || {}).corps?.length || 0), gb = await b.evaluate(() => ((__sp.duel() || {}).autre || {}).corps?.length || 0);
  ok(ga > 2 && gb > 2 && await a.isVisible('#adv'), 'duel : chacun reçoit le serpent de l\'autre (fantôme)');
  await a.evaluate(() => { const G = __sp.etat(); G.cacheRech = 0; }); await a.click('#bC'); await sleep(1200);
  ok(await b.evaluate(() => __sp.etat().cacheSubi > __sp.etat().t), 'duel : « Cacher » cache la prochaine lettre de l\'adversaire');
  for (let i = 0; i < 25; i++) { await sleep(1000); if (await a.isVisible('#fin') && await b.isVisible('#fin')) break; }
  // pour ne pas attendre 2 min 30 : A termine ses 5 mots
  if (!(await a.isVisible('#fin'))) { await a.evaluate(() => { __sp.etat().nbMots = 5; }); for (let i = 0; i < 20; i++) { await sleep(500); if (await a.isVisible('#fin') && await b.isVisible('#fin')) break; } }
  const ta = await a.textContent('#finT'), tb = await b.textContent('#finT');
  ok(/Victoire|Perdu|Égalité/.test(ta) && /Victoire|Perdu|Égalité/.test(tb) && (ta !== tb || /Égalité/.test(ta)), 'duel : un vainqueur des deux côtés (' + ta + ' / ' + tb + ')');
  ok(/remporte|Égalité/.test(await a.textContent('#finDetail')), 'duel : résumé (' + await a.textContent('#finDetail') + ')');
  // « Annuler la partie » (Juvenal, 29/11) : vrai retour à l'accueil de l'appli, pas la fenêtre de départ du jeu
  { const c = await mk(); await c.goto(U + '/serpent#niv/facile'); await sleep(1200); await c.evaluate(() => history.back()); await sleep(500);
    await c.click('#quitAnnule'); await sleep(1500); ok(new URL(c.url()).pathname === '/appli' && !(await c.isVisible('#fenJeu')), '« Annuler la partie » : retour à l\'accueil de l\'appli (' + c.url() + ')'); }
  ok(!errs.length, 'aucune erreur JS' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await br.close(); console.log(res.join('\n')); process.exit(res.some(x => x.startsWith('❌')) ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
