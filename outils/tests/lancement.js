// 04/12 : fenêtre de lancement harmonisée — choisir un niveau ne lance rien ; « Jouer seul », « Défier des joueurs du salon »,
// « Défier un inconnu » lancent. Tous les jeux de l'accueil + la fenêtre de départ des jeux d'action + le défi de salon.
const { chromium } = require(process.env.PW || 'playwright');
const U = process.env.U || 'http://localhost:3999'; const res = []; const ok = (c, l) => { res.push((c ? '✅ ' : '❌ ') + l); return c };
const sleep = ms => new Promise(r => setTimeout(r, ms)); const SHOT = process.env.SHOT || '/tmp/lancement'; require('fs').mkdirSync(SHOT, { recursive: true });
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium' }); const errs = [];
  const page = async (w, h, mob) => { const c = await br.newContext({ viewport: { width: w, height: h }, isMobile: mob, hasTouch: mob }); await c.addInitScript(() => { try { localStorage.setItem('mp-tuto', '1') } catch (e) {} }); const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.route(/fonts\./, r => r.abort()); return p };
  const p = await page(390, 844, true); await p.goto(U + '/appli'); await sleep(1500);
  const jeux = await p.$$eval('#jeux [data-j]', l => l.map(e => e.dataset.j)); ok(jeux.length >= 8, 'jeux de l\'accueil : ' + jeux.join(', '));
  for (const j of jeux) {
    const p = await page(390, 844, true); await p.goto(U + '/appli'); await sleep(1200); await p.click('#jeux [data-j=' + j + ']'); await sleep(350);
    if (!(await p.isVisible('#fenJeu'))) { ok(true, j + ' : ouvre directement (pas de fenêtre de lancement)'); continue; }
    const nb = await p.locator('#fjNiv button').count(), info = await p.evaluate(() => { const y = s => { const e = document.querySelector(s); return e && e.offsetParent ? e.getBoundingClientRect() : null; }; const n = y('#fjNiv'), s = y('#fjSeul'), m = y('#fjMulti'), r = y('#fjRapide'); return { n: n && n.bottom, s: s && s.top, sb: s && s.bottom, sw: s && s.width, m: m && m.top, mw: m && m.width, r: r && r.top, rt: (document.querySelector('#fjRapideT') || {}).textContent }; });
    ok(info.s && (!nb || info.s > info.n) && (!info.m || info.m > info.sb) && (!info.r || info.r > info.m), j + ' : ordre niveaux → Jouer seul → Défier le salon → Défier un inconnu');
    ok(!info.mw || Math.abs(info.mw - info.sw) < 2, j + ' : boutons de même largeur');
    if (info.r) ok(info.rt === 'Défier un inconnu', j + ' : libellé « Défier un inconnu »');
    if (nb) {
      for (const v of ['facile', 'difficile', 'normal']) { await p.click('#fjNiv button[data-v=' + v + ']'); await sleep(150);
        ok(await p.isVisible('#fenJeu') && await p.getAttribute('#fjNiv button[data-v=' + v + ']', 'aria-checked') === 'true' && await p.locator('#fjNiv .choisi').count() === 1, j + ' : « ' + v + ' » coché, la partie ne démarre pas'); }
      if (j === jeux.find(x => x === 'mg')) await p.screenshot({ path: SHOT + '/tel_' + j + '.png' });
      await p.click('#fjNiv button[data-v=difficile]'); await p.click('#fjSeul'); await sleep(1500);
      const url = p.url(), vue = await p.evaluate(() => [...document.querySelectorAll('main.vue')].filter(e => !e.hidden).map(e => e.id).join());
      const nivAct = /vraifaux|tranche|serpent/.test(url) ? await p.evaluate(() => (document.getElementById('niv') || {}).textContent) : await p.evaluate(() => (document.getElementById('jeuS') || {}).textContent);
      ok((vue === 'v-jeu' || /vraifaux|tranche|serpent/.test(url)) && /Difficile/.test(nivAct || ''), j + ' : « Jouer seul » lance au niveau choisi (' + (nivAct || vue) + ')');
    } else {
      await p.click('#fjSeul'); await sleep(1500);
      const vue = await p.evaluate(() => [...document.querySelectorAll('main.vue')].filter(e => !e.hidden).map(e => e.id).join());
      ok(vue !== 'v-accueil' && await p.isHidden('#fenJeu'), j + ' : « ' + 'Jouer' + ' » lance la partie (' + vue + ')');
    }
    await p.context().close();
  }
  // jeux d'action ouverts directement : fenêtre de départ
  for (const g of ['tranche', 'vraifaux', 'serpent']) {
    const p = await page(390, 844, true); await p.goto(U + '/' + g); await sleep(900);
    ok(await p.isVisible('#debut') && await p.isVisible('#jouerSeul'), g + ' : fenêtre de départ avec « Jouer seul »');
    await p.click('#niveaux button[data-v=facile]'); await sleep(300);
    ok(await p.isVisible('#debut') && await p.getAttribute('#niveaux button[data-v=facile]', 'aria-checked') === 'true', g + ' : choisir « Facile » ne lance pas');
    const o = await p.evaluate(() => { const n = document.getElementById('niveaux').getBoundingClientRect(), s = document.getElementById('jouerSeul').getBoundingClientRect(); return s.top > n.bottom; }); ok(o, g + ' : « Jouer seul » sous les niveaux');
    if (g === 'serpent') await p.screenshot({ path: SHOT + '/tel_debut_' + g + '.png' });
    await p.click('#jouerSeul'); await sleep(900);
    ok(await p.isHidden('#debut') && /Facile/.test(await p.textContent('#niv')), g + ' : « Jouer seul » lance en Facile');
  }
  // tailles : tablette et ordinateur
  for (const [w, h, n] of [[820, 1180, 'tablette'], [1440, 900, 'ordinateur']]) {
    const q = await page(w, h, n === 'tablette'); await q.goto(U + '/appli'); await sleep(1200); await q.click('#jeux [data-j=sp]'); await sleep(400);
    const d = await q.evaluate(() => { const f = document.querySelector('#fenJeu .fen').getBoundingClientRect(), b = [...document.querySelectorAll('#fenJeu .fen button')].filter(x => x.offsetParent).map(x => x.getBoundingClientRect()); return { inside: b.every(r => r.left >= f.left - 1 && r.right <= f.right + 1), fh: f.bottom <= innerHeight + 1 }; });
    ok(d.inside && d.fh, n + ' : fenêtre et boutons dans l\'écran'); await q.screenshot({ path: SHOT + '/' + n + '_sp.png' });
  }
  ok(!errs.length, 'aucune erreur JavaScript ' + errs.slice(0, 3).join(' | '));
  console.log(res.join('\n')); await br.close(); process.exit(res.some(r => r.startsWith('❌')) ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
