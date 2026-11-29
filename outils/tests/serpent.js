// Serpent des mots (29/11) : solo (pilote automatique : lettres mangées dans l'ordre, mot écrit, mur = vie perdue, fin),
// duel à deux (code, compte à rebours, serpent de l'autre reçu pour l'affichage en transparence, vainqueur, bonus).
const { chromium } = require(process.env.PW || 'playwright'); const fs = require('fs'), path = require('path');
const U = process.env.U || 'http://localhost:3999'; const res = []; const ok = (c, l) => { res.push((c ? '✅ ' : '❌ ') + l); return c };
const sleep = ms => new Promise(r => setTimeout(r, ms));
// pilote : chemin le plus court vers la prochaine lettre, en évitant murs, corps, pièges et lettres hors ordre
const PILOTE = `window.__pilote = setInterval(() => {
  const G = window.__sp && __sp.etat(); if (!G || G.fini || !G.mot) return;
  const att = G.mot.w[G.k], C = 12, R = 14, h = G.corps[0];
  const bloque = new Set(G.corps.slice(0, -1).map(p => p + "")); G.lettres.forEach(l => { if (l.ch !== att) bloque.add(l.x + "," + l.y); });
  const cible = G.lettres.filter(l => l.ch === att).map(l => l.x + "," + l.y); if (!cible.length) return;
  const vu = new Map([[h + "", null]]), q = [h]; let fin = null;
  while (q.length && !fin) { const c = q.shift(); for (const d of [[0,-1],[0,1],[-1,0],[1,0]]) { const n = [c[0] + d[0], c[1] + d[1]], k = n + ""; if (n[0] < 0 || n[1] < 0 || n[0] >= C || n[1] >= R || vu.has(k) || bloque.has(k)) continue; vu.set(k, c); if (cible.includes(k)) { fin = n; break; } q.push(n); } }
  if (!fin) return; let c = fin; while (vu.get(c + "") + "" !== h + "") c = vu.get(c + "");
  const d = [c[0] - h[0], c[1] - h[1]], cur = G.file.length ? G.file[G.file.length - 1] : G.dir;
  if (d[0] === cur[0] && d[1] === cur[1]) return;
  const key = d[1] < 0 ? "ArrowUp" : d[1] > 0 ? "ArrowDown" : d[0] < 0 ? "ArrowLeft" : "ArrowRight";
  if (G.file.length === 0) dispatchEvent(new KeyboardEvent("keydown", { key }));
}, 40);`;
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium' }); const errs = [];
  const mk = async () => { const c = await br.newContext({ viewport: { width: 390, height: 844 } }); const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.route(/fonts\./, r => r.abort()); await p.goto(U + '/appli');
    const r = await p.evaluate(async () => (await fetch('/api/p/create', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'SP' + Math.floor(Math.random() * 90000 + 10000), pin: '2468' }) })).json());
    await p.evaluate(r => localStorage.setItem('fl-me', JSON.stringify({ name: r.name, token: r.token })), r); p.nom = r.name; return p; };
  const a = await mk();
  ok(await a.locator('#jeux [data-j=sp]').count() === 1, 'carte Serpent des mots dans l\'appli');
  await a.goto(U + '/serpent'); await sleep(700);
  ok(await a.isVisible('#debut') && await a.isVisible('#defier'), 'fenêtre de départ : niveaux et « Défier un joueur »');
  await a.click('#niveaux button[data-v=facile]'); await sleep(800);
  const e0 = await a.evaluate(() => { const G = __sp.etat(); return { mot: G.mot.w, lettres: G.lettres.length, def: document.querySelector('#def').textContent }; });
  ok(e0.mot.length >= 4 && e0.lettres === 3 && e0.def.length > 2, 'Facile : la prochaine lettre et 2 pièges (' + e0.mot + ', « ' + e0.def + ' »)');
  await a.evaluate(PILOTE); await sleep(16000);
  const e1 = await a.evaluate(() => { const G = __sp.etat(); return { mots: G.nbMots, score: G.score, long: G.corps.length, vies: G.vies }; });
  ok(e1.mots >= 1 && e1.long > 3, 'lettres mangées dans l\'ordre, mot écrit, serpent qui grandit (' + JSON.stringify(e1) + ')');
  await a.evaluate(() => clearInterval(__pilote)); await a.keyboard.press('ArrowLeft'); await sleep(5000);
  ok(await a.evaluate(() => __sp.etat().vies) < e1.vies, 'mur : une vie en moins');
  await a.evaluate(() => { __sp.etat().t0 -= 200000; }); await sleep(1800);
  ok(await a.isVisible('#fin'), 'fin de partie au bout des 2 minutes'); await sleep(1200);
  ok(/\+\d|Plafond/.test(await a.textContent('#finPts')), 'points au classement (' + await a.textContent('#finPts') + ')');
  // duel
  const b = await mk(); await a.goto(U + '/serpent'); await b.goto(U + '/serpent'); await sleep(700);
  await a.click('#defier'); await sleep(200); await a.click('#dInvite'); await sleep(900); const code = (await a.textContent('#attCode')).trim();
  ok(/^[A-Z]{4}$/.test(code) && await a.isVisible('#attLien'), 'duel : code et lien d\'invitation (' + code + ')');
  await b.click('#defier'); await sleep(200); await b.fill('#dCode', code); await b.click('#dRejoindre'); await sleep(1500);
  ok(await b.isVisible('#decompte'), 'duel : compte à rebours');
  await sleep(2500); await a.evaluate(PILOTE); await b.evaluate(PILOTE); await sleep(5000);
  const ga = await a.evaluate(() => ((__sp.duel() || {}).autre || {}).s?.length || 0), gb = await b.evaluate(() => ((__sp.duel() || {}).autre || {}).s?.length || 0);
  ok(ga > 2 && gb > 2 && await a.isVisible('#adv'), 'duel : chacun reçoit le serpent de l\'autre (fantôme)');
  for (let i = 0; i < 90; i++) { await sleep(1000); if (await a.isVisible('#fin') && await b.isVisible('#fin')) break; }
  const ta = await a.textContent('#finT'), tb = await b.textContent('#finT');
  ok(/Victoire|Perdu|Égalité/.test(ta) && /Victoire|Perdu|Égalité/.test(tb) && (ta !== tb || /Égalité/.test(ta)), 'duel : un vainqueur des deux côtés (' + ta + ' / ' + tb + ')');
  ok(/remporte|Égalité/.test(await a.textContent('#finDetail')), 'duel : résumé (' + await a.textContent('#finDetail') + ')');
  ok(!errs.length, 'aucune erreur JS' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await br.close(); console.log(res.join('\n')); process.exit(res.some(x => x.startsWith('❌')) ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
