// 26/12 : arrivée depuis une vidéo — le lien ouvre directement une partie facile du jeu montré (nouveau visiteur, téléphone)
const { chromium } = require(process.env.PW || 'playwright');
const U = process.env.U || 'http://localhost:3999', SHOT = process.env.SHOT || '/tmp/suite'; require('fs').mkdirSync(SHOT, { recursive: true });
let ko = 0; const ok = (c, l) => { console.log((c ? '✅ ' : '❌ ') + l); if (!c) ko++; }, sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium' });
  for (const [lien, page, ref] of [['/tt', 'appli', 'tiktok'], ['/tmg1', 'appli', 't-mg-1'], ['/tbm1', 'appli', 't-bm-1'], ['/tfl1', 'appli', 't-fl-1'], ['/tmm12', 'appli', 't-mm-12'], ['/tml1', 'appli', 't-ml-1'], ['/ttm1', 'tranche', 't-tm-1'], ['/tvf1', 'vraifaux', 't-vf-1'], ['/trb1', 'rebus-pop', 't-rb-1']]) {
    const c = await br.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }), p = await c.newPage(), errs = [], reqs = [];
    p.on('pageerror', e => errs.push(e.message)); p.on('request', r => reqs.push(r.url()));
    await p.goto(U + lien); await sleep(3500);
    const e = await p.evaluate(() => { const v = s => { const x = document.querySelector(s); return !!(x && x.getClientRects().length); }; return { vue: [...document.querySelectorAll('main.vue')].filter(x => !x.hidden).map(x => x.id).join(), fen: v('#fenJeu'), debut: v('#debut'), niv: (document.querySelector('#jeuS') || document.querySelector('#niv') || {}).textContent }; });
    ok(reqs.some(u => u.includes('/' + page + '?ref=' + ref)), lien + ' : bonne page, provenance ' + ref);
    ok(!e.fen && !e.debut && (page !== 'appli' || /v-jeu|v-ml/.test(e.vue)), lien + ' : partie lancée sans fenêtre (' + e.vue + ' ' + (e.niv || '') + ')');
    ok(!errs.length, lien + ' : aucune erreur ' + errs.join(' | '));
    await p.screenshot({ path: SHOT + lien.replace('/', '/s_') + '.png' }); await c.close();
  }
  // « partie terminée » comptée par lien, sans pseudo (indicateur principal des vidéos)
  for (const [lien, joue] of [['/tmg2', async p => { for (let i = 0; i < 60 && !(await p.evaluate(() => window.__finis)); i++) { await p.evaluate(() => { const v = b => b && b.getClientRects().length; const b = [...document.querySelectorAll('button')].filter(v); const x = document.querySelector('#mgSuite'); if (v(x)) return x.click(); const q = b.find(b => /^\s*Passer/.test(b.textContent)); if (q) q.click(); }); await sleep(700); } }], ['/tvf2', async p => { for (let i = 0; i < 90 && !(await p.evaluate(() => window.__finis)); i++) await sleep(700); }]]) {
    const c = await br.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await c.addInitScript(() => { const o = navigator.sendBeacon.bind(navigator); navigator.sendBeacon = (u, d) => { if (/suivi/.test(u) && /"fini"/.test(d)) window.__finis = String(d); return o(u, d); }; });
    const p = await c.newPage(); await p.goto(U + lien); await sleep(2500); await joue(p);
    const f = await p.evaluate(() => window.__finis); ok(f && f.includes('"r":"t-' + lien.slice(2, 4) + '-2"'), lien + ' : partie terminée comptée sans pseudo (' + f + ')'); await c.close();
  }
  await br.close(); process.exit(ko ? 1 : 0);
})();
