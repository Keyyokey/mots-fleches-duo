// Rébus Pop (/rebus-pop, 30/12) : page servie, mêmes niveaux des deux côtés, points, compte, invité qui crée son pseudo,
// et de vraies parties dans le navigateur : une énigme menée au bout, « Je sais ! » et un niveau sans un mot.
const { chromium } = require(process.env.PW || 'playwright'), { IDS } = require('../../rebuspop');
const U = process.env.U || 'http://localhost:3999'; const res = []; const ok = (c, l) => { res.push(!!c); console.log((c ? '✅ ' : '❌ ') + l); return c };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const post = async (route, b) => { const r = await fetch(U + '/api/p/' + route, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }); return r.json(); };
const nm = () => 'RB' + Math.floor(Math.random() * 90000 + 10000);
// joue le prochain bon geste de l'énigme, avec une vraie souris
async function geste(p) {
  for (let i = 0; i < 400; i++) {
    const s = await p.evaluate(() => { const c = LABO_REBUS.enigme(); return c ? c.occupe ? ['attend'] : c.E.suite(c) : null; }); if (!s) return true;
    if (s[0] === 'attend') { await sleep(40); continue; }
    if (s[0] === 'tape') { const [x, y] = await p.evaluate(k => { const r = LABO_REBUS.enigme().o[k].els[0].getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, s[1]); await p.mouse.click(x, y); await sleep(170); continue; }
    const [x, y, u] = await p.evaluate(k => { const c = LABO_REBUS.enigme(), r = c.st.getBoundingClientRect(), u = r.width / 360, q = c.xy(k); return [r.left + q[0] * u, r.top + q[1] * u, u]; }, s[1]);
    await p.mouse.move(x, y); await p.mouse.down(); const q = await p.evaluate(k => LABO_REBUS.enigme().xy(k), s[1]);
    await p.mouse.move(x + (s[2] - q[0]) * u, y + (s[3] - q[1]) * u, { steps: 6 }); await p.mouse.up(); await sleep(300);
  }
  return false;
}
const mots = p => p.evaluate(() => { const m = LABO_REBUS.etat().P.s.mots, q = k => (m.find(x => x.q === k) || {}).t || ''; return [q('indice'), q('trouve')]; });
const tape = (p, w) => p.evaluate(w => [...w].forEach(l => dispatchEvent(new KeyboardEvent('keydown', { key: l === 'Œ' ? 'o' : l.toLowerCase() }))), w);
const fini = p => p.waitForSelector('.rb-fin h3', { timeout: 9000 }).then(e => e.textContent());
(async () => {
  let r = await fetch(U + '/rebus-pop'), t = await r.text();
  ok(r.status === 200 && /Rébus Pop/.test(t) && /<link rel="canonical" href="https:\/\/motipop\.fr\/rebus-pop">/.test(t) && !/<!--(STYLE|JEU|APERCU|POLICES)-->/.test(t) && !/noindex/.test(t), 'page servie, adresse canonique, visible par Google');
  for (const f of t.match(/\/d\/[\w.-]+/g)) { const x = await fetch(U + f); ok(x.status === 200, f); }
  ok((await (await fetch(U + '/sitemap.xml')).text()).includes('/rebus-pop<'), 'plan du site'); r = await fetch(U + '/trb1', { redirect: 'manual' }); ok(/^\/rebus-pop\?ref=t-rb-1/.test(r.headers.get('location')), 'lien de vidéo /trb1');
  // points et progression
  const a = await post('create', { name: nm(), pin: '1234' }), z = await post('create', { name: nm(), pin: '1234' }), A = { name: a.name, token: a.token }, C = (op, x, q = A) => post('rebus', { ...q, op, ...x });
  const partie = async (n, x, ms = 2700, q = A) => { const g = await C('start', { n }, q); await sleep(ms); return C('fin', { gid: g.gid, n, ...x }, q); };
  r = await partie('rire', { et: 2 }); ok(r.gain > 0 && r.jour === 15, '★★ : 15 points (' + r.jour + ')');
  r = await partie('rire', { et: 2 }); ok(!r.gain && r.jour === 15, 'niveau refait sans mieux : rien de plus');
  r = await partie('rire', { et: 3, or: 1 }); ok(r.jour === 20, 'niveau amélioré : seulement la différence, pas de carte en or au 2e passage (' + r.jour + ')');
  r = await partie('rose', { et: 3, or: 1 }); ok(r.jour === 50, '★★★ et carte en or : 30 points (' + r.jour + ')');
  r = await partie('pot', { et: 3 }, 100); ok(r.jour === 50, 'partie trop courte : aucun point');
  r = await C('start', { n: 'triche' }); ok(r.error, 'niveau inconnu refusé'); const g = await C('start', { n: 'pot' }); r = await C('fin', { gid: g.gid, n: 'nuit', et: 3 }); ok(r.refus, 'fin d\'un autre niveau refusée');
  r = await C('sync', { f: { nuit: 9, tour: '2', triche: 3, voir: -1 }, or: { nuit: 1, peur: 1 } }); ok(r.reb.f.nuit === 3 && r.reb.f.tour === 2 && r.reb.f.rire === 3 && !r.reb.f.triche && !r.reb.f.voir && r.reb.or.rose && r.reb.or.nuit && !r.reb.or.peur, 'deux appareils réunis, saisie douteuse écartée');
  r = await C('sync', { f: { rire: 3 } }, { name: A.name, token: 'faux' }); ok(r.invite && !r.reb, 'mauvais jeton : rien n\'est lu ni écrit');
  r = await post('fiche', { qui: A.name }); ok(JSON.stringify(r).includes('Rébus Pop'), 'le jeu apparaît sur le profil');
  // dans le navigateur
  const br = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium' }), errs = [];
  const ouvre = async (moi, url = '/rebus-pop') => { const c = await br.newContext({ viewport: { width: 390, height: 844 }, userAgent: 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36' }); if (moi) await c.addInitScript(m => { if (!localStorage.getItem('fl-me')) localStorage.setItem('fl-me', JSON.stringify(m)); }, moi); const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(U + url); await sleep(1500); return p; };
  let p = await ouvre(); ok(JSON.stringify(await p.evaluate(() => LABO_REBUS.S.map(s => s.id))) === JSON.stringify(IDS), 'mêmes niveaux dans la page et sur le serveur');
  ok(await p.isVisible('.rb-jeu') && (await p.textContent('.rb-rang')).startsWith('1'), 'première visite : le niveau 1 commence tout de suite');
  let [i, m] = await mots(p); await tape(p, i); await p.waitForFunction(() => LABO_REBUS.enigme()); await sleep(500); ok(await geste(p), 'énigme du niveau 1 résolue à la souris'); await p.waitForSelector('.tl'); await sleep(500); await tape(p, m); ok(await fini(p) === 'RIRE JAUNE', 'niveau 1 terminé');
  await p.waitForSelector('.rb-pts.gain', { timeout: 5000 }).catch(() => {}); t = await p.textContent('.rb-pts'); ok(/\+20 points/.test(t) && /Crée ton pseudo/.test(t), 'sans pseudo : « ' + t + ' »');
  // l'invité crée son pseudo : sa progression et ses points le suivent
  await p.click('[data-b="suite"]'); await sleep(2700); await p.click('.rb-sais'); await sleep(500); await p.keyboard.type('coeur brise'); await p.keyboard.press('Enter'); ok(await fini(p) === 'CŒUR BRISÉ' && /Carte en or/.test(await p.textContent('.rb-fin')), '« Je sais ! » avant l\'énigme : carte en or');
  await p.waitForSelector('.rb-pts.gain', { timeout: 5000 }).catch(() => {}); const N = nm(), cr = await p.evaluate(async n => (await fetch('/api/p/create', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: n, pin: '1234' }) })).json(), N);
  r = await C('sync', {}, { name: cr.name, token: cr.token }); ok(r.reb && r.reb.f.rire === 3 && r.reb.f.coeur === 3 && r.reb.or.coeur, 'invité devenu joueur : niveaux et carte en or gardés');
  // un joueur connecté sur un nouvel appareil, puis un autre joueur sur le même
  p = await ouvre({ name: A.name, token: A.token }); await sleep(900); t = await p.evaluate(() => JSON.parse(localStorage.getItem('rebus-prog'))); ok(t.f.nuit === 3 && t.f.rose === 3 && t.qui === A.name, 'nouvel appareil : progression retrouvée');
  await p.reload(); await sleep(900); ok(await p.isVisible('.rb-album') && /4 sur 20, 2 en or/.test(await p.textContent('.rb-album')), 'ensuite : l\'album (4 cartes, 2 en or)');
  await p.evaluate(q => localStorage.setItem('fl-me', JSON.stringify(q)), { name: z.name, token: z.token }); await p.reload(); await sleep(1200); r = await C('sync', {}, { name: z.name, token: z.token }); ok(!Object.keys(r.reb.f).length, 'autre pseudo sur l\'appareil : sa progression à lui, sans mélange');
  // sans un mot
  await p.evaluate(() => LABO_REBUS.album()); await sleep(400); await p.click('.rb-gr.trois .rb-ca:nth-child(2)'); await sleep(900); ok(await p.locator('.rb-dock.rien').count() === 1 && await geste(p) && await fini(p) === 'Pop a sa poire !', 'niveau sans un mot terminé');
  await p.waitForSelector('.rb-pts.gain', { timeout: 5000 }).catch(() => {}); ok(/au classement/.test(await p.textContent('.rb-pts')), 'joueur connecté : « ' + await p.textContent('.rb-pts') + ' »');
  await p.click('[data-b="album"]'); await sleep(300); await p.click('[data-b="sortir"]'); await p.waitForURL('**/appli**'); ok(true, 'retour aux jeux');
  // l'accueil
  p = await ouvre(null, '/appli'); await p.waitForSelector('#jeux .jeu'); t = await p.evaluate(() => [...document.querySelectorAll('#jeux .jeu')].map(j => j.dataset.j).join(' ')); ok(t === 'ml mg tm vf rb bm fl mm', 'accueil : Rébus Pop à la place de Cascade (' + t + ')');
  const faux = []; for (const id of t.split(' ').filter(x => x)) {   // « Toutes les règles » ouvre bien la règle du jeu choisi
    await p.evaluate(i => document.querySelector('#jeux [data-j=' + i + ']').click(), id); await sleep(350); const nom = (await p.textContent('#fjT')).trim(); await p.getByText('Toutes les règles').first().click(); await sleep(350);
    const r = (await p.textContent('#rgN')).trim(); if (r !== nom) faux.push(nom + ' → ' + r); await p.evaluate(() => { document.querySelector('#fenRegle .croix, #fenRegle [data-ferme], #fenRegle button').click(); }); await sleep(200); await p.click('#nav [data-v=accueil]'); await sleep(250); }
  ok(!faux.length, 'chaque jeu ouvre sa propre règle ' + faux.join(', '));
  await p.evaluate(() => document.querySelector('#jeux [data-j=rb]').click()); await sleep(600); ok(/Rébus Pop/.test(await p.textContent('#fjT')) && await p.isVisible('#fjSeul'), 'fenêtre du jeu'); await p.click('#fjSeul'); await p.waitForURL('**/rebus-pop**'); ok(true, 'la carte ouvre le jeu');
  await br.close(); ok(!errs.length, 'aucune erreur de page ' + errs.slice(0, 2).join(' | '));
  const ko = res.filter(x => !x).length; console.log(ko ? ko + ' échec(s) sur ' + res.length : 'Tout est bon (' + res.length + ')'); process.exit(ko ? 1 : 0);
})().catch(e => { console.log('❌ ' + e.message); process.exit(1); });
