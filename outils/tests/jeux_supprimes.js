// 07/12/2026 (Juvenal) : Wordflush et Culture générale supprimés. Les anciens liens mènent à l'appli, plus rien de ces jeux
// n'est servi, et le serveur démarre sans poker.js ni fichier de questions (le dictionnaire poker_mots.txt du Mot du jour reste).
const U = process.env.U || 'http://localhost:3999', fs = require('fs'), path = require('path'), R = path.join(__dirname, '..', '..');
const res = []; const ok = (c, l) => res.push((c ? '✅ ' : '❌ ') + l);
(async () => {
  for (const u of ['/culture', '/poker', '/wordflush', '/ABCDE/culture', '/ABCDE/poker']) { const r = await fetch(U + u, { redirect: 'manual' }); ok(r.status === 302 && /^\/appli/.test(r.headers.get('location') || ''), u + ' → ' + r.status + ' ' + r.headers.get('location')); }
  for (const u of ['/api/cg/q?ids=ccd680742', '/d/cg-index.js', '/cg.html', '/poker.html']) { const r = await fetch(U + u, { redirect: 'manual' }); ok(r.status === 404, u + ' : plus servi (' + r.status + ')'); }
  ok(!fs.existsSync(path.join(R, 'poker.js')) && !fs.readdirSync(path.join(R, 'public', 'd')).some(f => /^culture-/.test(f)), 'poker.js et le fichier des questions sont retirés');
  ok(fs.existsSync(path.join(R, 'poker_mots.txt')), 'poker_mots.txt gardé (dictionnaire du Mot du jour)');
  const h = await (await fetch(U + '/healthz')).text(); ok(/^ok/.test(h), 'serveur en marche (' + h.trim() + ')');
  console.log(res.join('\n')); console.log(res.filter(x => x[0] === '✅').length + ' ✅ / ' + res.filter(x => x[0] === '❌').length + ' ❌');
})();
