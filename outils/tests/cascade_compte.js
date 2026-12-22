// 22/12 : Cascade reliée au pseudo — progression retrouvée sur un autre appareil, points au classement, suivi par niveau, page Google.
const { chromium } = require(process.env.PW || 'playwright');
const U = process.env.U || 'http://localhost:3999'; const res = []; const ok = (c, l) => { res.push((c ? '✅ ' : '❌ ') + l); return c };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const post = async (route, b) => { const r = await fetch(U + '/api/p/' + route, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }); return r.json(); };
(async () => {
  const nm = () => 'CA' + Math.floor(Math.random() * 90000 + 10000), a = await post('create', { name: nm(), pin: '1234' }), z = await post('create', { name: nm(), pin: '1234' });
  const A = { name: a.name, token: a.token }, C = (op, x, q = A) => post('cascade', { ...q, op, ...x });
  let r = await C('sync', {}); ok(r.cas && /^0{100}$/.test(r.cas.e), 'compte neuf : progression vide');
  const partie = async (n, x, ms = 8200, q = A) => { const g = await C('start', { n }, q); await sleep(ms); return C('fin', { gid: g.gid, n, ...x }, q); };
  r = await partie(1, { et: 2, score: 5000, mot: 1 }); ok(r.gain > 0 && r.jour === 20, 'niveau 1, ★★ et mot caché : 20 points (' + r.jour + ')');
  r = await partie(1, { et: 2, score: 4000, mot: 1 }); ok(r.jour === 25, 'niveau refait sans mieux : 5 points (' + r.jour + ')');
  r = await partie(3, { et: 3, score: 9000 }); ok(r.jour === 25, 'niveau pas encore ouvert : aucun point');
  r = await partie(2, { et: 3, score: 9000 }, 100); ok(r.jour === 25, 'partie de moins de 8 s : aucun point');
  const g = await C('start', { n: 2 }); r = await C('fin', { gid: g.gid, n: 2, et: 1 }, { name: z.name, token: z.token }); ok(r.refus && !r.gain, 'partie d\'un autre joueur refusée');
  r = await C('sync', { e: '12', m: { 2: '22/12/2026', 3: '<b>' }, r: { 1: 3 }, dep: 2, ach: { marteau: 1 }, use: {} });
  ok(r.cas.e.startsWith('220') && r.cas.m[2] && !r.cas.m[3] && r.cas.r[1] === 5000 && r.cas.dep === 2, 'deux appareils réunis : le meilleur des deux, saisie douteuse écartée');
  r = await C('sync', { e: '3' }, { name: A.name, token: 'faux' }); ok(r.invite && !r.cas, 'mauvais jeton : rien n\'est lu ni écrit');
  const br = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium' }), errs = [];
  const ouvre = async (moi, avant) => { const c = await br.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await c.addInitScript(([m, v]) => { if (!localStorage.getItem('init')) { localStorage.setItem('init', '1'); if (m) localStorage.setItem('fl-me', JSON.stringify(m)); for (const k in v) localStorage.setItem(k, JSON.stringify(v[k])); } }, [moi, avant || {}]);
    const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(U + '/cascade'); await sleep(2200); return p; };
  let p = await ouvre(A); ok(await p.textContent('#tEt') === '4' && /^2 /.test(await p.textContent('#tMots')), 'nouvel appareil : étoiles et dictionnaire retrouvés');
  ok(/^2/.test((await p.textContent('.bTitre b')).trim()), 'pièces : 4 gagnées − 2 dépensées = 2');
  // progression faite sans pseudo, puis connexion
  p = await ouvre({ name: z.name, token: z.token }, { 'cascade2-niveaux': { 1: 3 }, 'cascade2-pieces': 1 }); r = await C('sync', {}, { name: z.name, token: z.token }); ok(r.cas.e[0] === '3', 'progression d\'invité gardée en créant le pseudo');
  ok((await p.textContent('.bTitre b')).trim() === '1', 'anciennes pièces gardées');
  // même appareil, autre joueur
  await p.evaluate(m => localStorage.setItem('fl-me', JSON.stringify(m)), A); await p.reload(); await sleep(2200); ok(await p.textContent('#tEt') === '4', 'autre pseudo sur l\'appareil : sa progression à lui, sans mélange');
  r = await C('sync', {}); ok(r.cas.e.startsWith('220'), 'le compte n\'a pas reçu les étoiles de l\'autre joueur');
  await p.evaluate(() => document.querySelector('.noeud[data-n="1"]').click()); await p.click('#bGo'); await sleep(1500); await p.click('#bPause'); ok(!(await p.isVisible('#bRegler')), 'pause sans l\'outil de réglage'); 
  await p.evaluate(() => document.getElementById('bQuitter').click()); await sleep(900);
  const col = await p.evaluate(() => { const q = s => document.querySelector(s).getBoundingClientRect(), E = [q('#vCarte .cEt'), q('#bLivre'), q('#famille'), q('#boutique'), q('#bInfini')]; return [E[1].left - E[0].right, E[2].top - Math.max(E[0].bottom, E[1].bottom), E[3].top - E[2].bottom, E[4].top - E[3].bottom, document.documentElement.scrollWidth - innerWidth]; });
  ok(col.slice(0, 4).every(x => x >= 12) && col[4] <= 0, 'carte : objets espacés d\'au moins 12 px (' + col.map(Math.round) + ')');
  for (const s of ['jeu-cascade', 'jeu-magnetico']) { const t = await fetch(U + '/' + s); ok(t.status === 200 && /<h1>/.test(await t.text()), 'page Google /' + s); }
  const h = await (await fetch(U + '/cascade')).text(), im = (h.match(/og:image" content="https:\/\/motipop\.fr([^"]+)/) || [])[1]; ok(im && (await fetch(U + im)).status === 200, 'aperçu de partage : ' + im); ok(!/id="bRegler"[^>]*>.*Copier pour/.test(h), 'page propre');
  ok(!errs.length, 'aucune erreur ' + errs.slice(0, 3)); await br.close();
  console.log(res.join('\n')); process.exit(res.some(x => x[0] === '❌') ? 1 : 0);
})().catch(e => { console.log(res.join('\n')); console.error(e); process.exit(1); });
