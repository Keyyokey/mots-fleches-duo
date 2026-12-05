// Jeux d'action de l'appli (29/11) : Vrai ou faux express et Tranche-mots — fenêtre de départ, partie jouée,
// vies, fin de partie, points au classement (pseudo), cartes dans l'appli.
const { chromium } = require(process.env.PW || 'playwright');
const U = process.env.U || 'http://localhost:3999'; const res = []; const ok = (c, l) => { res.push((c ? '✅ ' : '❌ ') + l); return c };
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium' }); const errs = [];
  const c = await br.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }); const p = await c.newPage();
  await c.addInitScript(() => localStorage.setItem('mp-tuto', '1'));   // pas de tutoriel d'accueil qui couvrirait les cartes (il s'ouvre au bout de 1,5 s)
  p.on('pageerror', e => errs.push(e.message)); await p.route(/fonts\./, r => r.abort());
  await p.goto(U + '/appli'); await sleep(1200);
  ok(await p.locator('#jeux [data-j=tm]').count() === 1 && await p.locator('#jeux [data-j=vf]').count() === 1, 'cartes Tranche-mots et Vrai ou faux dans l\'appli');
  const r = await p.evaluate(async () => (await fetch('/api/p/create', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'JA' + Math.floor(Math.random() * 90000 + 10000), pin: '2468' }) })).json());
  await p.evaluate(r => localStorage.setItem('fl-me', JSON.stringify({ name: r.name, token: r.token })), r);
  // ---- Vrai ou faux
  await p.click('#jeux [data-j=vf]'); await sleep(400);
  ok(await p.isVisible('#fenJeu') && await p.locator('#fjNiv button').count() === 3 && await p.isVisible('#fjMulti'), 'Vrai ou faux : même fenêtre que les autres jeux, sur l\'accueil (3 niveaux, défier)');
  await p.click('#fjNiv button[data-v=facile]'); await p.click('#fjSeul'); await p.waitForURL(/vraifaux/); await sleep(900);
  ok(!(await p.isVisible('#debut')), 'le niveau choisi sur l\'accueil lance la partie tout de suite');
  ok((await p.textContent('#mot')).length > 2, 'Vrai ou faux : un mot s\'affiche (' + await p.textContent('#mot') + ')');
  const t0 = Date.now(); while (Date.now() - t0 < 10000) { const j = await p.evaluate(() => { const G = __vf.etat(); return G && !G.attente ? G.cur.juste : null; }); if (j !== null) await p.click(j ? '#bJuste' : '#bFaux'); await sleep(350); }
  const s1 = +(await p.textContent('#score')); ok(s1 >= 6, 'Vrai ou faux : bonnes réponses comptées (' + s1 + ')');
  let corr = '';
  for (let i = 0; i < 3; i++) { await sleep(300); const j = await p.evaluate(() => { const G = __vf.etat(); return G && !G.attente ? G.cur.juste : null; }); if (j === null) { i--; continue; } await p.click(j ? '#bFaux' : '#bJuste'); await sleep(250); if (!corr) corr = await p.textContent('#cor'); await sleep(1700); }
  ok(/bien écrit|On écrit/.test(corr), 'Vrai ou faux : correction après une erreur (« ' + corr + ' »)');
  await sleep(1200); ok(await p.isVisible('#fin'), 'Vrai ou faux : fin de partie après 3 erreurs');
  await sleep(1500); const pts1 = await p.textContent('#finPts'); ok(/\+\d/.test(pts1), 'Vrai ou faux : points au classement (' + pts1 + ')');
  // ---- Tranche-mots
  await p.goto(U + '/tranche'); await sleep(700); await p.click('#niveaux button[data-v=facile]'); await p.click('#jouerSeul'); await sleep(1500);
  const box = await p.locator('#cv').boundingBox(); let coupes = 0; const t1 = Date.now();
  while (Date.now() - t1 < 12000) {
    const b = await p.evaluate(() => { const G = __tm.etat(); if (!G || G.fini) return null; const a = G.mot.s[G.k]; const x = G.bulles.find(x => !x.mort && !x.fuit && x.txt === a && x.y > 30); return x ? { x: x.x + x.vx * 0.05, y: x.y + x.vy * 0.05 } : null; });
    if (b) { await p.mouse.move(box.x + b.x - 50, box.y + b.y - 15); await p.mouse.down(); await p.mouse.move(box.x + b.x + 50, box.y + b.y + 15, { steps: 5 }); await p.mouse.up(); coupes++; }
    await sleep(120);
  }
  const e = await p.evaluate(() => { const G = __tm.etat(); return { score: G.score, mots: G.nbMots, vies: G.vies }; });
  ok(e.mots >= 1 && e.score > 0, 'Tranche-mots : mots tranchés (' + e.mots + ' mots, ' + e.score + ' pts, ' + coupes + ' coupes)');
  // un piège tranché coûte une vie
  const v0 = e.vies; let piege = false; const t2 = Date.now();
  while (!piege && Date.now() - t2 < 16000) { const b = await p.evaluate(() => { const G = __tm.etat(); const x = G.bulles.find(x => !x.mort && !x.fuit && !G.mot.s.includes(x.txt) && x.y > 60); return x ? { x: x.x + x.vx * 0.05, y: x.y + x.vy * 0.05, txt: x.txt } : null; });
    if (b) { const avant = await p.evaluate(() => __tm.etat().vies); await p.mouse.move(box.x + b.x - 50, box.y + b.y - 15); await p.mouse.down(); await p.mouse.move(box.x + b.x + 50, box.y + b.y + 15, { steps: 5 }); await p.mouse.up(); await sleep(150);
      if (await p.evaluate(() => __tm.etat().vies) < avant) piege = true; } else await sleep(150); }
  ok(piege, 'Tranche-mots : un piège coûte une vie');
  await p.evaluate(() => { __tm.etat().t = 89.6; }); await sleep(2200);
  ok(await p.isVisible('#fin') && /mot/.test(await p.textContent('#finDetail')), 'Tranche-mots : fin au bout des 90 s');
  await sleep(1200); ok(/\+\d|Plafond/.test(await p.textContent('#finPts')), 'Tranche-mots : points au classement (' + await p.textContent('#finPts') + ')');
  // classement : les deux jeux sont reconnus
  const st = await p.evaluate(async () => (await fetch('/api/p/stats', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ periode: 'd' }) })).json());
  ok(st.jeux && st.jeux.tranche && st.jeux.vraifaux, 'classement : Tranche-mots et Vrai ou faux connus');
  ok(!errs.length, 'aucune erreur JS' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await br.close(); console.log(res.join('\n')); process.exit(res.some(x => x.startsWith('❌')) ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
