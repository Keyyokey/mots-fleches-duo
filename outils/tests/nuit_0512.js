// 05/12 : corrections du contrôle de nuit — arrêt propre (SIGTERM), corps de requête null → 400, reprise de Mot libre après actualisation.
// Lancé sur le serveur de test (ADMIN_KEY=test1234567890abcdef : même clé que le serveur pour relire le jeton de Mot libre).
const { chromium } = require(process.env.PW || 'playwright'); const U = process.env.U || 'http://localhost:3999';
const { spawn } = require('child_process'); const path = require('path');
const ML = require('../../motlibre')({ KEY: process.env.ADMIN_KEY || 'test1234567890abcdef' });
const sleep = ms => new Promise(r => setTimeout(r, ms)); const res = []; const ok = (c, l) => { res.push((c ? '✅ ' : '❌ ') + l); return c };
(async () => {
  // 1) arrêt propre
  const srv = spawn('node', ['server.js'], { cwd: path.join(__dirname, '../..'), env: { ...process.env, PORT: '4012', DATA_DIR: '/tmp/nuit0512' }, stdio: 'ignore' });
  for (let i = 0; i < 40; i++) { try { if ((await fetch('http://localhost:4012/healthz')).ok) break; } catch (e) {} await sleep(250); }
  const t0 = Date.now(); const fin = new Promise(r => srv.on('exit', r)); srv.kill('SIGTERM');
  const ferme = await Promise.race([fin.then(() => true), sleep(6000).then(() => false)]); if (!ferme) srv.kill('SIGKILL');
  ok(ferme && Date.now() - t0 < 5000, 'SIGTERM : le serveur s\'arrête seul (' + (Date.now() - t0) + ' ms)');
  // 2) corps null
  for (const b of ['null', '1', '"x"', '[]']) { const r = await fetch(U + '/api/p/me', { method: 'POST', headers: { 'content-type': 'application/json' }, body: b }); ok(r.status === 400, 'corps ' + b + ' → ' + r.status); }
  // 3) reprise de Mot libre
  const br = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium' }); const errs = [];
  const c = await br.newContext({ viewport: { width: 390, height: 844 } }); await c.addInitScript(() => { try { localStorage.setItem('mp-tuto', '1') } catch (e) {} });
  const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.route(/fonts\./, r => r.abort());
  await p.goto(U + '/appli'); await sleep(1200); await p.click('#jeux [data-j=ml]'); await sleep(300); await p.click('#fjSeul'); await sleep(1500);
  const tok = () => p.evaluate(() => { try { return JSON.parse(sessionStorage.getItem('mp-jeu-encours')).tok } catch (e) { return null } });
  const s = ML.peek(await tok()); ok(s && Array.isArray(s.w), 'jeton du parcours gardé pendant la partie');
  for (const l of s.w[0].slice(1)) { await p.keyboard.press(l); await sleep(60); } await p.keyboard.press('Enter'); await sleep(1500);
  if (await p.isVisible('#suite')) { await p.click('#suite'); await sleep(800); }
  const avant = await p.textContent('#num'), sc = await p.evaluate(() => (document.querySelector('#v-ml .score, #mlScore, .score') || {}).textContent);
  ok(/Marche 2\//.test(avant), 'marche 1 réussie : ' + avant);
  await p.reload(); await sleep(1500);
  ok(await p.isVisible('#fenQuit') && !/recommence une nouvelle partie/.test(await p.textContent('#fqT')), 'après actualisation : fenêtre « Partie en cours » sans « recommence »');
  await p.click('#fqReprendre'); await sleep(1500);
  const apres = await p.textContent('#num'), sc2 = await p.evaluate(() => (document.querySelector('#v-ml .score, #mlScore, .score') || {}).textContent);
  ok(apres === avant, '« Reprendre le jeu » repart de la même marche : ' + apres);
  ok(sc === sc2, 'même score (' + sc2 + ')');
  ok(!errs.length, 'aucune erreur JavaScript ' + errs.join(' | '));
  console.log(res.join('\n')); await br.close(); process.exit(res.some(r => r.startsWith('❌')) ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
