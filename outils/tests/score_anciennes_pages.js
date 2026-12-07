// 07/12/2026 (audit Culture générale) : les anciennes pages de jeu sont fermées depuis le 29/11 (tout va dans l'appli),
// mais /api/p/score acceptait encore leurs points : une « partie solo » inventée (solo put, attente, score) rapportait
// jusqu'à 1 600 points bruts, même en Culture générale qu'on ne peut plus jouer. Ce test vérifie que plus rien n'est compté.
// Serveur local sur le port 3100 lancé avec SOLO_MIN_MS=2000 (tout_lancer.sh le fait).
const U = process.env.U || 'http://localhost:3100';
const api = async (r, b) => (await fetch(U + '/api/p/' + r, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json();
const res = []; const ok = (c, l) => res.push((c ? '✅ ' : '❌ ') + l); const W = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const nm = 'AP' + Math.floor(Math.random() * 9000 + 1000); const a = await api('create', { name: nm, pin: '4826' }); const T = { name: nm, token: a.token };
  const tot = async () => ((await api('me', T)).pts || {}).tot || 0;
  const jeux = ['culture', 'rond', 'sudoku', 'fleches', 'meles', 'magnetico'];
  for (const g of jeux) await api('solo', { ...T, game: g, op: 'put', doc: { solo: true, gid: 'ap' + g, done: false } });
  await W(2300);
  const avant = await tot();
  for (const g of jeux) { const r = await api('score', { ...T, game: g, gid: 'ap' + g, pts: 800, solo: true, level: 'difficile' }); ok(r.add === 0, g + ' : partie solo inventée par l\'ancienne voie → 0 point (' + (r.refus || '+' + r.add) + ')'); }
  ok(await tot() === avant, 'score Motipop inchangé (' + avant + ' → ' + (await tot()) + ')');
  console.log(res.join('\n')); console.log(res.filter(x => x[0] === '✅').length + ' ✅ / ' + res.filter(x => x[0] === '❌').length + ' ❌');
})();
