// 03/12 : changement de pseudo (une fois tous les 30 jours, pseudo libre, casse ignorée) et « Quitter le salon » avec fenêtre de confirmation.
const { chromium } = require(process.env.PW || 'playwright');
const U = process.env.U || 'http://localhost:3999'; const res = []; const ok = (c, l) => { res.push((c ? '✅ ' : '❌ ') + l); return c };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const post = async (route, body) => { const r = await fetch(U + '/api/p/' + route, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); return { s: r.status, j: await r.json().catch(() => ({})) }; };
(async () => {
  const x = Math.floor(Math.random() * 900 + 100), A = 'RA' + x, B = 'RB' + x, N = 'RN' + x;
  const a = (await post('create', { name: A, pin: '1357' })).j, b = (await post('create', { name: B, pin: '2468' })).j;
  ok(a.token && b.token, 'deux comptes créés');
  // salon : A crée, B demande à entrer, A accepte
  const sc = (await post('screate', { name: A, token: a.token, sname: 'Salon ' + x })).j;
  const acode = sc.salon && (sc.salon.acode || ((sc.salons || []).find(s => s.code === sc.salon.code) || {}).acode);
  await post('sjoin', { name: B, token: b.token, sname: 'Salon ' + x, scode: acode });
  await post('sdecide', { name: A, token: a.token, salon: sc.salon.code, member: B, ok: true });
  const br = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium' }); const errs = [];
  const mk = async me => { const c = await br.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }); await c.addInitScript(m => { localStorage.setItem('mp-tuto', '1'); localStorage.setItem('fl-me', m); }, JSON.stringify(me)); const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.route(/fonts\./, r => r.abort()); return p };
  // ----- pseudo -----
  const pa = await mk({ name: A, token: a.token });
  await pa.goto(U + '/appli#profil'); await sleep(1500);
  await pa.click('#vaRegl'); await sleep(400);
  await pa.click('#pRenom'); await sleep(300);
  ok(await pa.isVisible('#fenRenom'), 'fenêtre « Changer de pseudo » ouverte');
  await pa.fill('#frNom', B.toLowerCase()); await pa.click('#frGo'); await sleep(600);
  const e1 = await pa.textContent('#frErr'); ok(/déjà pris/.test(e1), 'pseudo pris refusé (casse ignorée) : ' + e1);
  await pa.fill('#frNom', N); await pa.click('#frGo'); await sleep(1200);
  ok(await pa.isHidden('#fenRenom'), 'fenêtre refermée après le changement (' + await pa.textContent('#frErr') + ')');
  ok(/RN/.test(await pa.textContent('#rglCpt')), 'nouveau pseudo affiché dans le profil');
  ok(JSON.parse(await pa.evaluate(() => localStorage.getItem('fl-me'))).name === N, 'nouveau pseudo gardé sur l\'appareil');
  await pa.click('#pRenom'); await sleep(300);
  const info = await pa.textContent('#frInfo');
  ok(await pa.isDisabled('#frGo') && /Prochain changement le \d+ \S+ 20\d\d/.test(info), 'délai de 30 jours : modification désactivée (' + info + ')');
  const again = await post('rename', { name: N, token: JSON.parse(await pa.evaluate(() => localStorage.getItem('fl-me'))).token, nouveau: 'RZ' + x });
  ok(again.s === 429 && again.j.next > Date.now() + 29 * 864e5, 'le serveur refuse un 2e changement dans le mois');
  ok((await post('login', { name: A, pin: '1357' })).s === 401, 'ancien pseudo : plus de connexion possible');
  ok((await post('login', { name: N, pin: '1357' })).s === 200, 'nouveau pseudo : connexion avec le même code secret');
  ok((await post('create', { name: A, pin: '1111' })).s !== 200, 'ancien pseudo réservé (personne ne peut le reprendre)');
  const own = (await post('salons', { name: N, token: JSON.parse(await pa.evaluate(() => localStorage.getItem('fl-me'))).token })).j.salons || [];
  ok(own.some(s => s.role === 'owner'), 'le salon dont il est responsable le suit sous son nouveau pseudo');
  // ----- quitter le salon -----
  const pb = await mk({ name: B, token: b.token });
  await pb.goto(U + '/appli#salon'); await sleep(2000);
  ok(await pb.isVisible('#sQuitte'), 'bouton « Quitter le salon » visible');
  await pb.click('#sQuitte'); await sleep(300);
  ok(await pb.isVisible('#fenQuitSalon') && /vraiment quitter ce salon/.test(await pb.textContent('#fqsTxt')), 'fenêtre de confirmation');
  await pb.click('#fenQuitSalon .lien'); await sleep(300);
  ok(await pb.isHidden('#fenQuitSalon') && ((await post('salons', { name: B, token: b.token })).j.salons || []).length === 1, 'Annuler : toujours membre');
  await pb.click('#sQuitte'); await sleep(300); await pb.click('#fqsGo'); await sleep(1500);
  ok(((await post('salons', { name: B, token: b.token })).j.salons || []).length === 0, 'Confirmer : retiré du salon');
  ok(await pb.isVisible('#sCree') && !(await pb.isVisible('#sQuitte')), 'retour à la vue « Créer / Rejoindre un salon »');
  ok(!errs.length, 'aucune erreur JavaScript ' + errs.join(' | '));
  console.log(res.join('\n')); await br.close(); process.exit(res.some(r => r.startsWith('❌')) ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
