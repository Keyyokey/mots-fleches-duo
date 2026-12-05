// Sons de l'appli (06/12) : l'objet SONS (outils/appli/appli.js) n'a pas deux fois la même clé
// (la seconde remplaçait la première : la Bombe à mots n'avait plus son tic-tac qui accélère),
// et la Bombe à mots appelle bien son tic-tac à elle (ticBombe).
const fs = require('fs'); const path = require('path'); const res = []; const ok = (c, l) => { res.push((c ? '✅ ' : '❌ ') + l); return c };
const D = path.join(__dirname, '../appli');
const src = fs.readFileSync(path.join(D, 'appli.js'), 'utf8');
const i = src.indexOf('const SONS = {'); const j = src.indexOf('};', i);
const cles = [...src.slice(i + 14, j).matchAll(/^ {4}(\w+):/gm)].map(m => m[1]);
const dbl = cles.filter((k, n) => cles.indexOf(k) !== n);
ok(cles.length > 5 && !dbl.length, 'SONS : aucune clé en double (' + cles.length + ' sons' + (dbl.length ? ', en double : ' + dbl.join(', ') : '') + ')');
ok(cles.includes('ticBombe') && cles.includes('tic'), 'SONS : ticBombe (bombe) et tic (dernières secondes) existent tous les deux');
const bm = fs.readFileSync(path.join(D, 'jeu_bm.js'), 'utf8');
ok(/SONS\.ticBombe\(k\)/.test(bm) && !/SONS\.tic\(/.test(bm), 'Bombe à mots : appelle SONS.ticBombe(k)');
const mg = fs.readFileSync(path.join(D, 'jeu_mg.js'), 'utf8');
ok(/SONS\.tic\(\)/.test(mg), 'Magnético : dernières secondes toujours sur SONS.tic()');
console.log(res.join('\n')); process.exit(res.some(x => x.startsWith('❌')) ? 1 : 0);
