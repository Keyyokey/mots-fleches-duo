// Bombe à mots (06/12) : sur les petits écrans (360×640), le haut de l'arène (« Un mot avec ») n'est plus caché sous l'en-tête,
// et tout le contenu de l'arène (pancarte, table, joueurs, mots déjà joués) reste dans l'écran, au-dessus du clavier.
const { chromium } = require(process.env.PW || 'playwright');
const U = process.env.U || 'http://localhost:3999'; const res = []; const ok = (c, l) => { res.push((c ? '✅ ' : '❌ ') + l); return c };
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium' }); const errs = [];
  for (const [w, h] of [[360, 640], [393, 740], [390, 844]]) {
    const c = await br.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true }); const p = await c.newPage();
    p.on('pageerror', e => errs.push(e.message)); await p.route(/fonts\./, r => r.abort());
    await p.addInitScript(() => localStorage.setItem('mp-tuto', '1'));
    await p.goto(U + '/appli'); await sleep(800);
    await p.click('#jeux [data-j=bm]'); await sleep(400); await p.click('#fjNiv button[data-v=normal]'); await p.click('#fjSeul'); await sleep(2200);
    // bande « Déjà joués » remplie comme en fin de syllabe (6 mots), pour mesurer le cas le plus haut
    await p.evaluate(() => { document.querySelector('#bmJoues').innerHTML = '<small>Déjà joués</small>' + 'MAISON CHANTER ROUGES PATINAGE LUNE TABLEAUX'.split(' ').map((m, i) => '<span class="' + (i % 2 ? 'adv' : 'moi') + '">' + [...m].map(x => '<span>' + x + '</span>').join('') + '</span>').join(''); });
    await sleep(200);
    const m = await p.evaluate(() => { const r = s => document.querySelector(s).getBoundingClientRect();
      const hd = r('#v-jeu .haut'), ar = r('#bmArene'), sm = r('#bmPancarte small'), kb = r('.bm-clavier');
      const enf = ['#bmPancarte', '.bm-rangee', '#bmJoues'].map(s => r(s));
      return { hd: hd.bottom, arT: ar.top, arB: ar.bottom, smT: sm.top, kbT: kb.top, dedans: enf.every(b => b.top >= ar.top - 1 && b.bottom <= ar.bottom + 1) }; });
    const t = w + '×' + h + ' : ';
    ok(m.smT >= m.hd, t + '« Un mot avec » sous l\'en-tête (haut ' + Math.round(m.smT) + ' / en-tête ' + Math.round(m.hd) + ')');
    ok(m.arT >= m.hd - 1 && m.arB <= m.kbT + 1, t + 'arène entre l\'en-tête et le clavier');
    ok(m.dedans, t + 'pancarte, table et mots joués entièrement dans l\'arène');
    await c.close();
  }
  ok(!errs.length, 'aucune erreur JS' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await br.close(); console.log(res.join('\n')); process.exit(res.some(x => x.startsWith('❌')) ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
