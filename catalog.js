// Catalogue des contenus jouables (côté serveur) et tirage des grilles
// - identifiant stable du contenu (ex. « fleches:F012 ») ≠ identifiant de la partie (gid)
// - deux contenus identiques publiés sous deux numéros (même Tourniquet en Normal et Difficile) ont le même identifiant canonique
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), crypto = require("crypto");

module.exports = function (root) {
  const D = path.join(root, "public", "d");
  const load = (prefix, key) => {
    const f = fs.readdirSync(D).find(x => x.startsWith(prefix) && x.endsWith(".js")); if (!f) return [];   // 07/12 : Culture générale supprimée (plus de fichier culture-…)
    const ctx = { window: {} }; vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(D, f), "utf8"), ctx);
    return ctx.window[key] || [];
  };
  const GRIDS = load("grilles-", "__GRIDS"), ROND = load("rond-", "__ROND"), CG = load("culture-", "__CG"), SUDO = load("sudoku-", "__SUDOKU");
  // mots mêlés : grilles générées à partir d'un numéro et d'un niveau (graine fixe → même contenu à chaque fois)
  const mctx = { norm: s => String(s || "").toUpperCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Z]/g, "") };
  vm.createContext(mctx); vm.runInContext(fs.readFileSync(path.join(root, "meles_data.js"), "utf8") + "\nthis.melesDef=melesDef;this.makeMeles=makeMeles;this.NMELES=NMELES;", mctx);

  const LVL = { sudoku: { facile: "facile", moyen: "moyen", normal: "moyen", intermediaire: "moyen", difficile: "difficile" }, fleches: { facile: "facile", normal: "moyen", moyen: "moyen", difficile: "difficile" }, rond: { facile: "facile", moyen: "moyen", normal: "moyen", difficile: "difficile" }, meles: { facile: "facile", moyen: "moyen", normal: "moyen", difficile: "difficile" }, culture: { all: "all" } };
  const canon = { fleches: {}, rond: {}, meles: {}, culture: {}, sudoku: {} };          // référence → identifiant canonique
  const lists = { fleches: {}, rond: {}, meles: {}, culture: { all: [] }, sudoku: {} };          // niveau → [références] (ordre du catalogue)
  // mots fléchés : deux formats rangés à part — grilles classiques 10 colonnes (« facile ») et format téléphone 8 × 8 (« facile:t »)
  GRIDS.forEach(g => { if (!g.lvl) return; canon.fleches[g.id] = "fleches:" + g.id; const k = g.fmt === "t" ? g.lvl + ":t" : g.lvl; (lists.fleches[k] = lists.fleches[k] || []).push(g.id); });
  SUDO.forEach(g => { canon.sudoku[g.id] = "sudoku:" + g.id; (lists.sudoku[g.lvl] = lists.sudoku[g.lvl] || []).push(g.id); });   // 26/11 : Sudoku (200 grilles)
  const seen = new Map();
  ROND.forEach(r => { const sig = JSON.stringify(r.cols); if (!seen.has(sig)) seen.set(sig, "rond:" + r.id); canon.rond[r.id] = seen.get(sig); (lists.rond[r.lvl] = lists.rond[r.lvl] || []).push(r.id); });
  for (const lv of ["facile", "moyen", "difficile"]) { lists.meles[lv] = []; for (let k = 1; k <= mctx.NMELES; k++) { const ref = lv + ":n" + k; canon.meles[ref] = "meles:" + ref; lists.meles[lv].push(ref); } }

  // culture générale : chaque question est un contenu ; une partie = 10 questions
  CG.forEach(q => { canon.culture[q.id] = "culture:" + q.id; lists.culture.all.push(q.id); });
  const NQ = 10;
  function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  // questions jamais vues par aucun participant en priorité ; s'il n'en reste pas assez, on complète avec des questions déjà vues
  // une partie mélange les types de questions : 3 avec image, 2 de culture, 2 calculs, 2 casse-tête, 1 « tout le monde a son mot à dire »
  const KIND = q => q.k || (q.img ? "img" : "txt"), QUOTA = { img: 3, txt: 2, calc: 2, puz: 2, sond: 1 };
  const KINDOF = {}; CG.forEach(q => KINDOF[q.id] = KIND(q));
  // thèmes en photos (21/11) : une partie entière dans un thème (10 questions avec image)
  const THEMES = { nourriture: [], pates: [], fromages: [], fruits: [], patisseries: [], animaux: [], chats: [], pays: [] };
  CG.forEach(q => { if (!q.img) return;
    if (q.t === "Cuisine") THEMES.nourriture.push(q.id);
    if (q.th && THEMES[q.th] && q.th !== "nourriture" && q.th !== "animaux" && q.th !== "pays") THEMES[q.th].push(q.id);
    if (q.t === "Animaux" || (q.t === "Nature" && /animal|oiseau|insecte|mammif/i.test(q.q + " " + q.x))) THEMES.animaux.push(q.id);
    if (q.t === "Drapeaux" || q.t === "Géographie") THEMES.pays.push(q.id); });
  const theme = t => THEMES[t] ? t : "";
  function drawSet(hists, th) {
    const adm = new Set(admissible("culture", "all", hists)), out = [];
    if (theme(th)) { const ids = THEMES[th]; const a = shuffle(ids.filter(id => adm.has(id))), b = shuffle(ids.filter(id => !adm.has(id))); return a.concat(b).slice(0, NQ); }
    const take = (ids, n) => { const a = shuffle(ids.filter(id => adm.has(id) && !out.includes(id))), b = shuffle(ids.filter(id => !adm.has(id) && !out.includes(id))); out.push(...a.concat(b).slice(0, n)); };
    for (const k in QUOTA) take(lists.culture.all.filter(id => KINDOF[id] === k), QUOTA[k]);
    if (out.length < NQ) take(lists.culture.all, NQ - out.length);
    return shuffle(out).slice(0, NQ);
  }
  // index léger pour la page (identifiant → type) et questions servies à la demande : la page ne télécharge plus toute la banque
  const CGBY = {}; CG.forEach(q => CGBY[q.id] = q);
  const cgIndex = () => { const o = {}; CG.forEach(q => (o[KINDOF[q.id]] = o[KINDOF[q.id]] || []).push(q.id)); return o; };
  // revérification au lancement : une question déjà vue par un participant est remplacée si une question neuve existe
  function setOk(qs, hists, th) { if (!Array.isArray(qs) || qs.length !== NQ || new Set(qs).size !== NQ || !qs.every(id => canon.culture[id])) return false; let adm = admissible("culture", "all", hists); if (theme(th)) { const T = new Set(THEMES[th]); if (!qs.every(id => T.has(id))) return false; adm = adm.filter(id => T.has(id)); } return adm.length < NQ ? qs.filter(id => adm.includes(id)).length >= adm.length : qs.every(id => adm.includes(id)); }
  const GAMES = ["fleches", "rond", "meles", "sudoku"];   // 07/12 : Culture générale supprimée
  // référence du contenu d'une partie (document du salon)
  const refOf = (game, d) => game === "fleches" ? d.grid : game === "rond" || game === "sudoku" ? d.pid : game === "culture" ? (d.qs || []).join(",") : (d.level + ":" + d.mid);
  const level = (game, l) => (LVL[game] || {})[l] || null;
  // liste d'un niveau dans le format choisi (mots fléchés seulement : « t » = format téléphone)
  const lkey = (game, lvl, fmt) => game === "fleches" && fmt === "t" ? lvl + ":t" : lvl;
  const fmtOf = (game, ref) => game === "fleches" && /^T/.test(String(ref || "")) ? "t" : "";
  const cid = (game, ref) => (canon[game] || {})[ref] || null;
  // contenus admissibles pour des participants (historiques déjà chargés)
  function admissible(game, lvl, hists) {
    const L = lists[game][lvl] || [];
    return L.filter(ref => { const c = canon[game][ref]; return hists.every(h => !(h && h[game] && h[game][c])); });
  }
  const pick = arr => arr[crypto.randomInt(arr.length)];
  // le numéro choisi à la main (1, 2, 3…) → référence du contenu
  const byNumber = (game, lvl, n) => (lists[game][lvl] || [])[n - 1] || null;
  // applique un nouveau contenu à un document de partie qui n'a pas encore démarré
  function applyTo(game, d, ref) {
    if (game === "fleches") { const g = GRIDS.find(x => x.id === ref); d.grid = ref; d.filled = {}; d.letters = {}; if (d.level === "facile") (g.paper || []).forEach(k => d.filled[k] = -1); d.mystery = null; }
    else if (game === "rond") { d.pid = ref; d.found = {}; }
    else if (game === "sudoku") { d.pid = ref; d.cells = {}; }
    else if (game === "culture") { d.qs = ref; d.i = 0; d.ans = {}; d.adv = {}; }
    else { const [lv, mid] = ref.split(":"); const def = mctx.melesDef(mid, lv); const m = mctx.makeMeles(def.theme, lv, def.seed); Object.assign(d, m, { mid: "n" + def.k, found: {} }); }
    d.players.forEach(p => p.score = 0);
  }
  return { lkey, fmtOf, GAMES, CGBY, cgIndex, THEMES, theme, QUOTA, drawSet, setOk, NQ, refOf, level, cid, admissible, pick, byNumber, applyTo, lists, counts: { fleches: GRIDS.length, rond: ROND.length, sudoku: SUDO.length } };
};
