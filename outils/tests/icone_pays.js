// Icônes des jeux (06/12) : chaque jeu de l'appli a sa propre icône au trait (RT.icone), aucun ne retombe sur l'étoile par défaut
// (Pays mystère, « py », la prenait dans l'historique du profil et les listes).
const { chromium } = require(process.env.PW || 'playwright');
const U = process.env.U || 'http://localhost:3999'; const res = []; const ok = (c, l) => { res.push((c ? '✅ ' : '❌ ') + l); return c };
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium' }); const errs = [];
  const p = await (await br.newContext({ viewport: { width: 393, height: 740 } })).newPage(); p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => localStorage.setItem('mp-tuto', '1')); await p.goto(U + '/appli'); await p.waitForTimeout(1000);
  const r = await p.evaluate(() => { const et = RT.icone('etoile'); return ['md', 'ml', 'mg', 'fl', 'mm', 'tm', 'vf', 'bm', 'py'].map(j => [j, RT.icone(j) !== et]); });
  for (const [j, b] of r) ok(b, 'icône propre pour « ' + j + ' »');
  ok(!errs.length, 'aucune erreur JS' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await br.close(); console.log(res.join('\n')); process.exit(res.some(x => x.startsWith('❌')) ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
