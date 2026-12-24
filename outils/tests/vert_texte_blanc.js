// 15/12 (Juvenal) : sur tout le site, dès qu'un fond est vert, le texte est en blanc.
// 1) les feuilles de style : aucune règle à fond vert ne donne une couleur de texte autre que le blanc ;
// 2) les écrans (accueil, onglets, fenêtres et parties des jeux, fin de Magnético) : aucun texte visible sur fond vert n'est autre que blanc.
const fs = require("fs"), path = require("path");
let n = 0, ko = 0; const ok = (c, m) => { n++; if (!c) ko++; console.log((c ? "✅ " : "❌ ") + m); };
{ const VERT = /#(2ec4b6|8cc63f|3fe0cf|36d6c7|1a8f84)\b|var\(--ok\)/i, BLANC = /^(#fff|#ffffff|white|var\(--okI\)|inherit)$/i, mauvais = [];
  for (const f of ["outils/appli/appli.css", "outils/appli/action.css"]) { const s = fs.readFileSync(path.join(__dirname, "..", "..", f), "utf8");
    for (const m of s.matchAll(/([^{}]+)\{([^{}]*)\}/g)) { const bg = m[2].match(/background(?:-color)?\s*:\s*([^;]+)/), col = m[2].match(/(?:^|[;\s{])color\s*:\s*([^;}]+)/);
      if (bg && VERT.test(bg[1]) && !/^linear-gradient\(90deg/.test(bg[1].trim()) && col && !BLANC.test(col[1].trim())) mauvais.push(f.split("/").pop() + " « " + m[1].trim().split("\n").pop().slice(-60) + " » : " + col[1].trim()); } }
  ok(!mauvais.length, "feuilles de style : texte blanc sur les fonds verts" + (mauvais.length ? " — " + mauvais.join(" | ") : "")); }
const { chromium } = require(process.env.PW || "playwright"); const U = process.env.U || "http://localhost:3999"; const sleep = ms => new Promise(r => setTimeout(r, ms));
function scan() {
  const rgb = s => { const m = String(s).match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?/); return m ? [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]] : null; };
  const hsl = ([r, g, b]) => { r /= 255; g /= 255; b /= 255; const M = Math.max(r, g, b), m = Math.min(r, g, b), l = (M + m) / 2, d = M - m; if (!d) return [0, 0, l]; const s = d / (1 - Math.abs(2 * l - 1)); let h = M === r ? ((g - b) / d) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; if (h < 0) h += 360; return [h, s, l]; };
  const vert = c => { if (!c || c[3] < 0.5) return false; const [h, s, l] = hsl(c); return h >= 70 && h <= 180 && s > 0.35 && l > 0.25 && l < 0.85; };
  const fond = e => { for (let x = e; x && x.nodeType === 1; x = x.parentElement) { const st = getComputedStyle(x); const bi = st.backgroundImage; if (bi && bi !== "none" && /gradient/.test(bi)) { const cs = [...bi.matchAll(/rgba?\([^)]+\)/g)].map(m => rgb(m[0])).filter(c => c && c[3] >= 0.5); if (cs.length) return { c: cs[0], el: x, tous: cs }; } const c = rgb(st.backgroundColor); if (c && c[3] >= 0.5) return { c, el: x }; } return null; };
  const out = [];
  for (const e of document.querySelectorAll("body *")) {
    if (e.ownerSVGElement) continue;   // lettres d'un dessin : elles ont leur propre tuile
    const t = [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join("").trim(); if (!t) continue;
    const r = e.getBoundingClientRect(); if (r.width < 1 || r.height < 1 || r.bottom < 0 || r.top > innerHeight) continue;
    let vis = true; for (let x = e; x; x = x.parentElement) { const s = getComputedStyle(x); if (s.display === "none" || s.visibility === "hidden" || +s.opacity === 0) { vis = false; break; } } if (!vis) continue;
    const f = fond(e); if (!f || !vert(f.c)) continue;
    const st = getComputedStyle(e), col = rgb(st.color), blanc = col && col[0] > 235 && col[1] > 235 && col[2] > 235;
    if (!blanc) out.push({ txt: t.slice(0, 24), el: (e.id ? "#" + e.id : e.tagName.toLowerCase() + "." + String(e.className).split(" ").slice(0, 2).join(".")), fond: "rgb(" + f.c.slice(0, 3).join(",") + ")", fondEl: f.el.id ? "#" + f.el.id : String(f.el.className).split(" ").slice(0, 2).join("."), texte: st.color });
  }
  return out;
}
(async () => { const br = await chromium.launch({ executablePath: process.env.CHROMIUM || "/opt/pw-browsers/chromium" }); const c = await br.newContext({ viewport: { width: 393, height: 740 }, isMobile: true, hasTouch: true });
  await c.addInitScript(() => localStorage.setItem("mp-tuto", "1")); const p = await c.newPage(); await p.route(/fonts\./, r => r.abort()); const errs = []; p.on("pageerror", e => errs.push(e.message));
  const vus = new Map(); const note = async ecran => { for (const d of await p.evaluate(scan)) { const k = d.el + "|" + d.txt; if (!vus.has(k)) vus.set(k, { ...d, ecran }); } };
  const tape = async mot => { for (const l of mot) { await p.keyboard.press(l); await sleep(60); } await p.keyboard.press("Enter"); await sleep(1500); };
  await p.goto(U + "/appli"); await sleep(1800); await note("accueil");
  for (const v of ["salon", "classement", "profil"]) { await p.click("#nav [data-v=" + v + "]").catch(() => {}); await sleep(1500); await note(v); for (let y = 0; y < 3; y++) { await p.mouse.wheel(0, 600); await sleep(400); await note(v); } }
  for (const j of ["ml", "mg", "fl", "mm", "bm"]) {
    await p.goto(U + "/appli"); await sleep(1300); if (await p.isVisible("#fenQuit")) { await p.click(await p.isVisible("#fqAnnuler") ? "#fqAnnuler" : "#fqAccueil"); await sleep(400); }
    await p.click("#jeux [data-j=" + j + "]", { timeout: 4000 }).catch(() => {}); await sleep(700); await note("fenêtre " + j);
    if (await p.isVisible("#fjSeul")) await p.click("#fjSeul").catch(() => {}); await sleep(2500); await note("jeu " + j);
    if (j === "ml") { await tape("PORTE"); await tape("SALUT"); await note("jeu ml après essais"); }
  }
  // Mot du jour : quelques essais (lettres bien / mal placées)
  await p.goto(U + "/appli"); await sleep(1300); if (await p.isVisible("#fenQuit")) { await p.click(await p.isVisible("#fqAnnuler") ? "#fqAnnuler" : "#fqAccueil"); await sleep(400); }
  await p.click("#defis [data-j=md]").catch(() => {}); await sleep(2500); const L = await p.locator("#v-ml .ligne, #grille > div").count();
  await tape("ARBRE".padEnd(6, "S")); await tape("MAISON"); await tape("PARTIE"); await note("mot du jour");
  // fin de Magnético (écran de fin)
  await p.goto(U + "/appli"); await sleep(1200); if (await p.isVisible("#fenQuit")) { await p.click(await p.isVisible("#fqAnnuler") ? "#fqAnnuler" : "#fqAccueil"); await sleep(400); }
  await p.click("#jeux [data-j=mg]"); await sleep(300); await p.click("#fjSeul"); await sleep(1500);
  await p.evaluate(() => { const g = JSON.parse(localStorage.getItem("mp-mg-partie")); g.i = 10; g.score = 321; g.trouves = 7; g.etoiles = 2; g.bilan = g.mots.map((m, k) => ({ mot: m.s.join(""), ok: k < 7, pts: 10, part: k < 2 ? 3 : 1 })); localStorage.setItem("mp-mg-partie", JSON.stringify(g)); });
  await p.goto(U + "/mentions-legales"); await p.goto(U + "/appli"); await sleep(1500); await p.click("#fqReprendre").catch(() => {}); await sleep(2000); await note("fin magnético");
  ok(!vus.size, "écrans : texte blanc sur les fonds verts" + (vus.size ? " — " + [...vus.values()].map(d => d.ecran + " « " + d.txt + " » " + d.el + " (texte " + d.texte + ")").join(" | ") : ""));
  ok(!errs.length, "aucune erreur JavaScript" + (errs.length ? " : " + errs.join(" | ") : ""));
  await br.close(); console.log(ko ? ko + " échec(s) sur " + n : "Tout est bon (" + n + ")"); process.exit(ko ? 1 : 0); })();
