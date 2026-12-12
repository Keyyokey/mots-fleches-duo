// Bombe à mots (12/12, nouvel écran) : de 320×568 à la tablette, tout tient dans l'écran sans défiler — en-tête des joueurs,
// mèche, tableau, personnages, case du mot et clavier — sans chevauchement, et les pseudos / cœurs / scores restent centrés sur les personnages.
const { chromium } = require(process.env.PW || 'playwright');
const U = process.env.U || 'http://localhost:3999'; const res = []; const ok = (c, l) => { res.push((c ? '✅ ' : '❌ ') + l); return c };
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium' }); const errs = [];
  for (const [w, h] of [[320, 568], [360, 640], [393, 740], [390, 844], [412, 915], [768, 1024]]) {
    const c = await br.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true }); const p = await c.newPage();
    p.on('pageerror', e => errs.push(e.message)); await p.route(/fonts\./, r => r.abort());
    await p.addInitScript(() => localStorage.setItem('mp-tuto', '1'));
    await p.goto(U + '/appli'); await sleep(800);
    await p.click('#jeux [data-j=bm]'); await sleep(400); await p.click('#fjNiv button[data-v=normal]'); await p.click('#fjSeul'); await sleep(3500);
    // bande « Déjà joués » remplie (6 mots), pour mesurer le cas le plus haut
    await p.evaluate(() => { document.querySelector('#bmJoues').innerHTML = '<small>Déjà joués</small>' + 'MAISON CHANTER ROUGES PATINAGE LUNE TABLEAUX'.split(' ').map(m => '<span>' + m + '</span>').join(''); });
    await sleep(200);
    const m = await p.evaluate(() => { const r = s => { const b = document.querySelector(s).getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom, cx: (b.left + b.right) / 2 }; };
      const o = { hd: r('#v-jeu .haut'), j0: r('#btJ0'), j1: r('#btJ1'), me: r('#btMeche'), ta: r('.bt-tableau'), a: r('#btArdoise'), i0: r('#btP0 img'), i1: r('#btP1 img'), p0: r('#btP0'), p1: r('#btP1'), ch: r('#bmSaisie'), kb: r('#bmClavier'), msg: r('#bmMsg') };
      o.defile = document.documentElement.scrollHeight > innerHeight + 1 || document.querySelector('#bt').scrollHeight > document.querySelector('#bt').clientHeight + 1; o.vh = innerHeight; o.vw = innerWidth; return o; });
    const t = w + '×' + h + ' : ', sep = (a, b) => a.b <= b.t + 1 || b.b <= a.t + 1 || a.r <= b.l + 1 || b.r <= a.l + 1;
    ok(!m.defile && m.kb.b <= m.vh + 1, t + 'rien ne défile, le clavier tient en bas');
    ok(m.j0.t >= m.hd.b - 1 && m.me.t >= m.j0.b - 1 && m.ta.t >= m.me.b, t + 'en-tête du jeu, joueurs, mèche puis tableau, dans cet ordre');
    ok(Math.abs(m.j0.cx - m.p0.cx) < 2 && Math.abs(m.j1.cx - m.p1.cx) < 2, t + 'pseudo, cœurs et score centrés sur chaque personnage');
    ok(m.i0.l >= -1 && m.i1.r <= m.vw + 1 && m.i0.r < m.i1.l, t + 'les deux personnages dans l\'écran, côte à côte');
    ok(m.i0.t >= m.a.b - 4 || sep(m.i0, m.a), t + 'le tableau ne cache pas les personnages');
    ok(m.msg.t >= Math.max(m.i0.b, m.i1.b) - 6 && m.ch.b <= m.kb.t + 1, t + 'message, case du mot et clavier sous la scène');
    ok(m.a.b - m.a.t >= 54, t + 'tableau assez grand pour la syllabe (' + Math.round(m.a.b - m.a.t) + ' px)');
    await c.close();
  }
  ok(!errs.length, 'aucune erreur JS' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await br.close(); console.log(res.join('\n')); process.exit(res.some(x => x.startsWith('❌')) ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
