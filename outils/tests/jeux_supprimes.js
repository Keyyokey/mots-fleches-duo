// 07/12/2026 (Juvenal) : Wordflush et Culture générale supprimés. Les anciens liens mènent à l'appli, plus rien de ces jeux
// n'est servi, et le serveur démarre sans poker.js ni fichier de questions (le dictionnaire poker_mots.txt du Mot du jour reste).
// 21/12/2026 (Juvenal) : Pays mystère supprimé entièrement, remplacé par Cascade (/cascade).
const U = process.env.U || 'http://localhost:3999', fs = require('fs'), path = require('path'), R = path.join(__dirname, '..', '..');
const res = []; const ok = (c, l) => res.push((c ? '✅ ' : '❌ ') + l);
(async () => {
  for (const u of ['/culture', '/poker', '/wordflush', '/ABCDE/culture', '/ABCDE/poker']) { const r = await fetch(U + u, { redirect: 'manual' }); ok(r.status === 302 && /^\/appli/.test(r.headers.get('location') || ''), u + ' → ' + r.status + ' ' + r.headers.get('location')); }
  for (const u of ['/api/cg/q?ids=ccd680742', '/d/cg-index.js', '/cg.html', '/poker.html']) { const r = await fetch(U + u, { redirect: 'manual' }); ok(r.status === 404, u + ' : plus servi (' + r.status + ')'); }
  ok(!fs.existsSync(path.join(R, 'poker.js')) && !fs.readdirSync(path.join(R, 'public', 'd')).some(f => /^culture-/.test(f)), 'poker.js et le fichier des questions sont retirés');
  ok(fs.existsSync(path.join(R, 'poker_mots.txt')), 'poker_mots.txt gardé (dictionnaire du Mot du jour)');
  { const d = fs.readdirSync(path.join(R, 'public', 'd')); ok(!d.some(f => /^(pays-donnees|jeu-py|flag-)/.test(f)) && !fs.existsSync(path.join(R, 'outils', 'appli', 'jeu_py.js')) && !fs.existsSync(path.join(R, 'outils', 'donnees')), 'Pays mystère : plus aucun fichier (jeu, pays, drapeaux)'); }
  { const a = await (await fetch(U + '/appli')).text(); ok(!/Pays mystère/i.test(a) && !/data-j="py"/.test(a), "Pays mystère : plus cité dans l'appli"); }
  // 31/12/2026 (Juvenal) : Cascade supprimé du site (copie gardée sur son PC). Ses anciens liens mènent à l'appli.
  for (const [u, v] of [['/cascade', '/appli'], ['/jeu-cascade', '/appli'], ['/cascade?ref=tiktok', '/appli?ref=tiktok'], ['/tcs1', '/appli?ref=t-cs-1']]) { const r = await fetch(U + u, { redirect: 'manual' }); ok(r.status === 302 && r.headers.get('location') === v, u + ' → ' + r.status + ' ' + r.headers.get('location')); }
  { const r = await fetch(U + '/api/p/cascade', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"op":"start","n":1}' }); ok(r.status === 404, '/api/p/cascade : plus servi (' + r.status + ')'); }
  { const l = d => fs.readdirSync(path.join(R, ...d)); ok(!l(['public', 'd']).concat(l(['public']), l(['public', 'l']), l(['outils'])).some(f => /cascade|baloo/.test(f)), 'Cascade : plus aucun fichier'); }
  for (const u of ['/appli', '/manifest.webmanifest', '/sitemap.xml', '/jeux-de-mots-gratuits', '/mentions-legales', '/']) { const t = await (await fetch(U + u)).text(); ok(!/Cascade|\/cascade|jeu-cascade/.test(t), 'Cascade : plus cité dans ' + u); }
  { const t = await fetch(U + '/jeu-magnetico'); ok(t.status === 200 && /<h1>/.test(await t.text()), 'page Google /jeu-magnetico toujours là'); }
  const h = await (await fetch(U + '/healthz')).text(); ok(/^ok/.test(h), 'serveur en marche (' + h.trim() + ')');
  console.log(res.join('\n')); console.log(res.filter(x => x[0] === '✅').length + ' ✅ / ' + res.filter(x => x[0] === '❌').length + ' ❌');
})();
