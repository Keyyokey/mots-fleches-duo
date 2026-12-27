// Appli Play Store (/appli, 29/11) : accueil (champion du moment, ta place, 5 jeux), pseudo, skins offerts, classement, règles,
// Mot libre « Jusqu'où iras-tu ? » en solo, course à deux (partie rapide, compte à rebours, abandon = victoire de l'autre),
// mode appli : l'accueil du site renvoie vers l'appli.
const { chromium } = require(process.env.PW || 'playwright');
const U = process.env.U || 'http://localhost:3999'; const res = []; const ok = (c, l) => { res.push((c ? '✅ ' : '❌ ') + l); return c };
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium' }); const errs = [];
  const sfx = Math.floor(Math.random() * 900 + 100);
  const mk = async () => { const c = await br.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }); await c.addInitScript(() => { try { localStorage.setItem('mp-tuto', '1') } catch (e) {} }); const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.route(/fonts\./, r => r.abort()); return p };
  const a = await mk();
  await a.goto(U + '/appli'); await sleep(1500);
  ok(await a.locator('#jeux .jeu').count() === 8 && await a.locator('#defis .defi').count() === 4, '4 défis du jour et 8 jeux sur l\'accueil');
  ok(await a.getAttribute('#jeux .jeu', 'data-j') === 'ml', 'Mot libre reste le premier jeu');
  ok(/./.test(await a.textContent('#placeT')), 'accueil : la carte « ta place » est affichée');
  await a.click('#moi'); await sleep(400); await a.fill('#pNom', 'AQ' + sfx); await a.fill('#pPin', '1357'); await a.click('#pGo'); await sleep(1200);
  ok((await a.textContent('#moiNom')) === 'AQ' + sfx, 'pseudo créé depuis l\'appli');
  await a.click('#skinsBox summary'); await sleep(300); const nsk = await a.locator('#skins button').count(); await a.click('#skins button:nth-child(' + nsk + ')'); await sleep(800);
  ok(!(await a.evaluate(() => document.querySelector('#skinsBox').open)) && (await a.textContent('#skinNom')).length > 2, 'skins dans un menu déroulant, qui se referme sur le skin choisi');
  ok(await a.locator('#skins button.on').count() === 1 && await a.locator('#moiAv img').count() === 1, 'skin rare choisi sans condition (' + nsk + ' skins offerts)');
  await a.click('#nav [data-v=classement]'); const cltOk = () => document.querySelector('#clt li') || (document.querySelector('#podium') && !document.querySelector('#podium').hidden) || /classement est vide|Personne n'a encore joué/i.test(document.querySelector('#v-classement').textContent);   // 06/12 : podium des 3 premiers, onglet Aujourd'hui par défaut
  await a.waitForFunction(cltOk, null, { timeout: 5000 }).catch(() => {}); ok(await a.evaluate(cltOk), 'classement affiché (podium, liste, ou « personne n\'a encore joué » sur une base neuve)');
  ok(!(await a.locator('#maCarte').isHidden()) && /place|classé|pseudo/.test(await a.locator('#maCarte').innerText()), 'ta carte au-dessus du classement');
  await a.click('#cOng [data-p=w]'); await sleep(900); ok(/dimanche|semaine/.test(await a.locator('#cAide').innerText()), 'onglet semaine');
  await a.click('#cOng [data-p=d]'); await sleep(900); ok(await a.locator('#cOng [data-p=d]').evaluate(e => e.getAttribute('aria-selected') === 'true' || e.classList.contains('on')), 'onglet aujourd\'hui');
  await a.click('#cOng [data-p=g]'); await sleep(700);
  // 29/11 : énigme du jour sur l'accueil ; niveau à choisir et partie à plusieurs depuis la carte d'un jeu
  await a.click('#nav [data-v=accueil]'); await sleep(900);
  ok(await a.isVisible('#ptE'), 'point rouge sur le bouton E (nouvelle énigme)');
  await a.click('#btnE'); await sleep(700);
  ok(await a.isVisible('#enig') && (await a.textContent('#enQ')).length > 10, 'bouton E : énigme du jour');
  await a.fill('#enI', 'essai'); await a.click('#enF button'); await sleep(800); ok(await a.isVisible('#enM') && !(await a.isVisible('#enF')), 'réponse à l\'énigme notée'); await a.click('#enX'); await sleep(300); ok(!(await a.isVisible('#ptE')), 'point rouge éteint une fois l\'énigme ouverte');
  await a.click('#jeux [data-j=mm]'); await sleep(400); ok(await a.locator('#fjNiv button').count() === 3, 'fenêtre du jeu : 3 niveaux');
  ok(await a.isVisible('#fjMulti'), 'fenêtre du jeu : « Défier des joueurs du salon »');
  await a.click('#fjMulti'); await sleep(500); ok(await a.isVisible('text=Ajoute un ami par son pseudo'), 'sans ami ni salon : on propose d\'ajouter un ami ou de voir les salons'); await a.click('#rtX');
  await a.goto(U + '/appli#classement'); await sleep(1200);
  await a.click('#nav [data-v=profil]'); await sleep(300); await a.click('#vaRegles'); await sleep(300); ok(await a.locator('#v-regles .regle').count() >= 6, 'règles des jeux');
  await a.click('#nav [data-v=accueil]'); await sleep(500); await a.click('[data-j=ml]'); await a.click('#fjSeul'); await sleep(1200);
  ok(!(await a.isHidden('#v-ml')) && /Marche 1\/6/.test(await a.textContent('#num')), 'Mot libre solo : marche 1/6');
  await a.keyboard.press('Z'); await a.keyboard.press('Z'); await a.keyboard.press('Z'); await a.keyboard.press('Enter'); await sleep(600);
  ok(/dictionnaire|commence/.test(await a.textContent('#msg')), 'mot refusé expliqué : ' + await a.textContent('#msg'));
  // course à deux
  const b = await mk(); await b.goto(U + '/appli#profil'); await sleep(800); await b.fill('#pNom', 'BQ' + sfx); await b.fill('#pPin', '1357'); await b.click('#pGo'); await sleep(1000);
  await b.click('#nav [data-v=accueil]'); await sleep(300); await b.click('[data-j=ml]'); await b.click('#fjRapide'); await sleep(1200);
  ok(/On cherche un adversaire/.test(await b.textContent('#rtVoile')), 'B attend un adversaire');
  await a.click('#mlRetour'); await sleep(300); if (await a.isVisible('#fenQuit')) await a.click('#fqAccueil'); await sleep(300); await a.click('[data-j=ml]'); await a.click('#fjRapide'); await sleep(1500);
  ok(!(await a.isHidden('#depart')), 'A rejoint : compte à rebours');
  await sleep(4000); ok(await a.locator('#adv .lg').count() === 2, 'barres de progression des deux joueurs');
  ok(!(await b.isHidden('#v-ml')), 'B est passé à la course');
  await b.click('#mlRetour'); await sleep(300); await b.click('#fqAccueil'); await sleep(3500);
  ok(/gagnes/.test(await a.textContent('#finT')), 'abandon de B : A gagne (' + await a.textContent('#finT') + ')');
  // mode appli : l'accueil du site ramène à l'appli
  await a.goto(U + '/'); await sleep(800); ok(/\/appli/.test(a.url()), 'l\'accueil du site renvoie vers l\'appli');
  { const c2 = await br.newContext(); const n = await c2.newPage(); const vu = [];
    for (const u of ['/', '/?site=1', '/ABCDE', '/poker', '/culture', '/regles', '/magnetico', '/ABCDE/fleches']) { await c2.clearCookies(); await n.goto(U + u); vu.push(u + ' → ' + new URL(n.url()).pathname + new URL(n.url()).search); }
    ok(vu.every(x => /→ \/appli/.test(x)), 'site fermé : toutes les pages mènent à l\'appli (' + vu.join(', ') + ')');
    await n.goto(U + '/mentions-legales'); ok(/mentions-legales/.test(n.url()), 'les informations légales restent ouvertes'); await c2.close(); }
  ok(!errs.length, 'aucune erreur JavaScript ' + (errs.length ? JSON.stringify(errs) : ''));
  console.log(res.join('\n')); await br.close(); process.exit(res.some(r => r.startsWith('❌')) ? 1 : 0);
})();
