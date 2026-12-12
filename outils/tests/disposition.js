// 06/12 : contrôle automatique de la disposition des 9 jeux de l'accueil, en solo au niveau Normal,
// aux tailles de téléphone 360×640, 393×740 et 412×915. Échoue sur :
//  - un texte coupé (plus large que sa boîte, « … » de text-overflow) ou qui sort de son cadre ;
//  - une lettre de jeu de moins de 18 px, un texte d'interface de moins de 12 px ;
//  - un bouton de moins de 44 × 44 px (touches du clavier : 30 px de large acceptés, 44 px de haut) ;
//  - deux éléments importants qui se chevauchent, ou un élément important qui sort de l'écran ;
//  - une page (ou une zone) qui défile pendant la partie ;
//  - une bande vide de plus de 25 % de la hauteur de la zone de jeu.
// Utilisation : PW=… node outils/tests/disposition.js   (SHOT=dossier pour les captures, JEUX=md,bm pour n'en tester que certains)
const { chromium } = require(process.env.PW || "playwright");
const fs = require("fs");
const U = process.env.U || "http://localhost:3999";
const SHOT = process.env.SHOT || "/tmp/disposition"; fs.mkdirSync(SHOT, { recursive: true });
const TAILLES = [[360, 640], [393, 740], [412, 915]];
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function api(route, body) { const r = await fetch(U + "/api/p/" + route, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); return r.json(); }

// lettres : lettres de jeu (≥ 18 px) ; touches : touches de clavier (30 px de large) ; importants : éléments qui ne doivent ni se
// chevaucher ni sortir de l'écran ; mobiles : objets qui bougent (contrôlés seulement : rester dans leur cadre) ;
// petits : textes volontairement plus petits, avec leur minimum et la raison (à valider par Juvenal).
const JEUX = {
  md: { nom: "Mot du jour", zone: "#v-ml", lettres: ".c", importants: ".c, .k, .ico, .score, #mdTop" },
  ml: { nom: "Mot libre", zone: "#v-ml", lettres: ".c", importants: ".c, .k, .ico, .score, .m" },
  mg: { nom: "Magnético", zone: "#v-jeu", lettres: ".mg-b, .mg-case", importants: ".mg-case, #mgBoutons .btn, .ico, .score, #mgDef, #mgChamp", mobiles: ".mg-b", cadreMobiles: "#mgChamp" },
  tm: { nom: "Tranche-mots", zone: "#ecran", page: "/tranche", lettres: "#slots > *", importants: "#slots > *, .ico, #score, #def" },
  vf: { nom: "Vrai ou faux", zone: "#ecran", page: "/vraifaux", lettres: "#mot", importants: ".vf-b, .ico, #score, #mot" },
  fl: { nom: "Mots fléchés", zone: "#v-jeu", lettres: ".L, .fl-myst .cs span", importants: ".k, .ico, .score, .fl-myst .cs span",
        petits: { ".h": [5.5, "définitions dans les cases de la grille (à décider par Juvenal : 12 px demanderaient des cases plus grandes, donc moins de colonnes)"],
                  ".n": [6.5, "numéros du mot mystère dans le coin des cases (à décider par Juvenal : 12 px cacheraient la lettre)"] } },
  // 12/12 (Juvenal : « 4 mots par ligne ») : la liste des mots de Mots mêlés compte comme texte d'interface (≥ 12 px), plus comme lettres de jeu ;
  // la grille reste collée sous la liste (« la grille est trop bas »), d'où un peu de vide en bas des grands écrans (36 % admis)
  mm: { nom: "Mots mêlés", zone: "#v-jeu", lettres: ".mm-c", vide: 0.36, importants: ".mm-c, .mm-mots span, .ico, .score" },
  py: { nom: "Pays mystère", zone: "#v-jeu", lettres: "#pyMot span", importants: ".k, .ico, .score, .py-av, #pyCadre, #pyMot span:not(.neuf)" },   // .neuf : lettre qui vole depuis l'avatar de son auteur (animation),
  bm: { nom: "Bombe à mots", zone: "#v-jeu", lettres: "#bmSyl, .bm-saisie span:not(.vide)", importants: ".k, .ico, .score, .bm-av, .bm-nom, .bm-chrono, .bm-pancarte, .bm-bulle, .bm-vies" },
};

// mesure faite dans la page : renvoie la liste des défauts
function mesure(cfg) {
  const W = innerWidth, H = innerHeight, defauts = [];
  const vis = e => { if (!e.isConnected) return false; const r = e.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return false; for (let x = e; x && x.nodeType === 1; x = x.parentElement) { const s = getComputedStyle(x); if (s.display === "none" || s.visibility === "hidden" || +s.opacity < 0.05) return false; if (x.hidden) return false; } return true; };
  const zone = document.querySelector(cfg.zone) || document.body;
  const nomDe = e => { let s = e.tagName.toLowerCase(); if (e.id) s += "#" + e.id; else if (typeof e.className === "string" && e.className.trim()) s += "." + e.className.trim().split(/\s+/).slice(0, 2).join("."); const t = (e.textContent || "").trim().replace(/\s+/g, " ").slice(0, 16); return s + (t ? " « " + t + " »" : ""); };
  const dans = (e, sel) => !!(sel && e.matches(sel));
  const tous = [...zone.querySelectorAll("*")].filter(vis);
  const texteDirect = e => [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join("").trim();
  const petits = cfg.petits || {};
  const petitMin = e => { for (const s in petits) if (e.closest(s)) return petits[s][0]; return null; };
  // 1. textes coupés / qui sortent de leur cadre ; tailles de texte
  for (const e of tous) {
    const t = texteDirect(e); if (!t) continue;
    if (e.closest("svg")) continue;
    const s = getComputedStyle(e), fs = parseFloat(s.fontSize), r = e.getBoundingClientRect();
    if (r.bottom < 0 || r.top > H || r.right < 0 || r.left > W) continue;
    const lettre = (cfg.lettres && e.closest(cfg.lettres)) || false, mobile = cfg.mobiles && e.closest(cfg.mobiles);
    const min = lettre ? 18 : (petitMin(e) ?? 12);
    if (fs < min - 0.05) defauts.push({ type: lettre ? "lettre trop petite" : "texte trop petit", el: nomDe(e), v: fs.toFixed(1) + " px < " + min });
    if (s.display !== "inline" && e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 1 && s.overflowX !== "visible") defauts.push({ type: "texte coupé", el: nomDe(e), v: e.scrollWidth + " > " + e.clientWidth + " px" + (s.textOverflow === "ellipsis" ? " (…)" : "") });
    // le texte doit rester dans son cadre (le plus proche ancêtre-ou-lui avec fond, bordure ou débordement caché)
    const rg = document.createRange(); let tr = null;
    for (const n of e.childNodes) if (n.nodeType === 3 && n.textContent.trim()) { rg.selectNodeContents(n); const q = rg.getBoundingClientRect(); tr = tr ? { left: Math.min(tr.left, q.left), right: Math.max(tr.right, q.right), top: Math.min(tr.top, q.top), bottom: Math.max(tr.bottom, q.bottom) } : { left: q.left, right: q.right, top: q.top, bottom: q.bottom }; }
    if (!tr || mobile) continue;
    { const lh = rg.getClientRects()[0], marge = lh ? Math.max(0, (lh.height - 0.78 * fs) / 2) : 0; tr.top += marge; tr.bottom -= marge; }
    let cadre = null;
    for (let x = e; x && x !== zone.parentElement; x = x.parentElement) { const c = getComputedStyle(x); if (c.overflow !== "visible" || (c.backgroundColor !== "rgba(0, 0, 0, 0)" && c.backgroundColor !== "transparent") || c.backgroundImage !== "none" || parseFloat(c.borderTopWidth) > 0) { cadre = x; break; } }
    if (cadre) { const cr = cadre.getBoundingClientRect(), m = 2; if (tr.left < cr.left - m || tr.right > cr.right + m || tr.top < cr.top - m - 2 || tr.bottom > cr.bottom + m + 2) defauts.push({ type: "texte hors de son cadre", el: nomDe(e), v: "cadre " + nomDe(cadre).split(" ")[0] }); }
  }
  // 2. boutons et touches
  for (const e of tous) {
    if (!e.matches("button, a[href], [role=button], input[type=button]")) continue;
    if (e.parentElement && e.parentElement.closest("button, a[href]")) continue;
    const r = e.getBoundingClientRect(); if (r.bottom < 0 || r.top > H) continue;
    const touche = e.matches(".k"), lmin = touche ? 30 : 44;
    if (r.width < lmin - 0.5 || r.height < 43.5) defauts.push({ type: touche ? "touche trop petite" : "bouton trop petit", el: nomDe(e), v: Math.round(r.width) + "×" + Math.round(r.height) });
  }
  // 3. chevauchements et sorties d'écran
  const imp = cfg.importants ? tous.filter(e => e.matches(cfg.importants)) : [];
  for (const e of imp) { const r = e.getBoundingClientRect(); if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1) defauts.push({ type: "hors de l'écran", el: nomDe(e), v: [r.left, r.top, r.right, r.bottom].map(Math.round).join(",") }); }
  for (let i = 0; i < imp.length; i++) for (let j = i + 1; j < imp.length; j++) {
    const a = imp[i], b = imp[j]; if (a.contains(b) || b.contains(a)) continue;
    const p = a.getBoundingClientRect(), q = b.getBoundingClientRect();
    const iw = Math.min(p.right, q.right) - Math.max(p.left, q.left), ih = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
    if (iw > 3 && ih > 3) defauts.push({ type: "chevauchement", el: nomDe(a) + " / " + nomDe(b), v: Math.round(iw) + "×" + Math.round(ih) });
  }
  // objets mobiles : restent dans leur cadre
  if (cfg.mobiles) { const cad = document.querySelector(cfg.cadreMobiles); const cr = cad && cad.getBoundingClientRect();
    // centre de la bulle et rayon réel (une bulle qui tourne a une boîte englobante plus grande qu'elle) ;
    // 4 px de tolérance : la bulle s'écrase un instant en rebondissant contre la barrière
    for (const e of tous.filter(e => e.matches(cfg.mobiles))) { const r = e.getBoundingClientRect(), x = (r.left + r.right) / 2, y = (r.top + r.bottom) / 2, R = e.offsetWidth / 2;
      if (cr && (x - R < cr.left - 4 || x + R > cr.right + 4 || y - R < cr.top - 4 || y + R > cr.bottom + 4)) defauts.push({ type: "objet hors de son plateau", el: nomDe(e), v: [x - R - cr.left, y - R - cr.top, cr.right - x - R, cr.bottom - y - R].map(Math.round).join(",") }); } }
  // 4. défilement
  const se = document.scrollingElement; if (se.scrollHeight > H + 1 || scrollY > 0) defauts.push({ type: "la page défile", el: "page", v: se.scrollHeight + " > " + H });
  for (const e of tous) { const s = getComputedStyle(e); if (/(auto|scroll)/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 2) defauts.push({ type: "zone qui défile", el: nomDe(e), v: e.scrollHeight + " > " + e.clientHeight }); }
  // 5. grande bande vide dans la zone de jeu (entre le bas de l'en-tête et le bas de l'écran)
  const zr = zone.getBoundingClientRect(); const ent = zone.querySelector("header, .barre, .haut, #haut, .entete");
  const top = Math.max(0, ent && vis(ent) ? ent.getBoundingClientRect().bottom : zr.top), bas = Math.min(H, zr.bottom), hz = bas - top;
  const pleins = tous.filter(e => { const r = e.getBoundingClientRect(); if (r.height > hz * 0.9 && r.width > W * 0.9) return false; const c = getComputedStyle(e); return texteDirect(e) || /^(IMG|SVG|CANVAS|BUTTON|INPUT)$/i.test(e.tagName) || (c.backgroundColor !== "rgba(0, 0, 0, 0)" && c.backgroundColor !== "transparent") || c.backgroundImage !== "none" || parseFloat(c.borderTopWidth) > 0; })
    .map(e => e.getBoundingClientRect()).filter(r => r.bottom > top && r.top < bas).map(r => [Math.max(top, r.top), Math.min(bas, r.bottom)]).sort((a, b) => a[0] - b[0]);
  let y = top, trou = 0, ou = 0; for (const [a, b] of pleins) { if (a - y > trou) { trou = a - y; ou = y; } y = Math.max(y, b); } if (bas - y > trou) { trou = bas - y; ou = y; }
  if (hz > 0 && trou > hz * (cfg.vide || 0.25)) defauts.push({ type: "grande zone vide", el: "de " + Math.round(ou) + " à " + Math.round(ou + trou) + " px", v: Math.round(trou / hz * 100) + " % de la zone de jeu" });
  return defauts;
}

(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROMIUM || "/opt/pw-browsers/chromium" });
  const me = await api("create", { name: "D" + Math.floor(Math.random() * 900000 + 100000), pin: "2468" });
  const choix = (process.env.JEUX || Object.keys(JEUX).join(",")).split(",");
  let total = 0, ko = 0; const erreurs = [], bilan = {};
  for (const j of choix) {
    const cfg = JEUX[j]; bilan[j] = {};
    for (const [w, h] of TAILLES) {
      const c = await br.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
      await c.addInitScript(m => { try { localStorage.setItem("mp-tuto", "1"); localStorage.setItem("fl-me", m); } catch (e) {} }, JSON.stringify({ name: me.name, token: me.token }));
      const p = await c.newPage(); p.on("pageerror", e => erreurs.push(j + " " + w + "×" + h + " : " + e.message)); await p.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
      await p.goto(U + "/appli"); await sleep(1200);
      await p.click("#jeux [data-j=" + j + "]"); await sleep(400);
      if (await p.isVisible("#fenJeu")) { if (await p.$("#fjNiv button[data-v=normal]")) await p.click("#fjNiv button[data-v=normal]"); await p.click("#fjSeul"); }
      await sleep(1500);
      if (cfg.page && await p.isVisible("#debut")) { if (await p.$("#niveaux button[data-v=normal]")) await p.click("#niveaux button[data-v=normal]"); await p.click("#jouerSeul"); }
      await sleep(2200);
      // trois relevés espacés : les jeux bougent (bulles, tours de jeu)
      const vus = new Map();
      // 07/12 : une bulle hors du plateau n'est comptée que si elle l'est encore 250 ms plus tard (pas un rebond contre la barrière)
      for (let k = 0; k < 3; k++) { let D = await p.evaluate(mesure, cfg);
        if (D.some(d => d.type === "objet hors de son plateau")) { await sleep(250); const D2 = new Set((await p.evaluate(mesure, cfg)).map(d => d.type + "|" + d.el)); D = D.filter(d => d.type !== "objet hors de son plateau" || D2.has(d.type + "|" + d.el)); }
        for (const d of D) { const cle = d.type + "|" + d.el; if (!vus.has(cle)) vus.set(cle, d); } if (k < 2) await sleep(900); }
      await p.screenshot({ path: SHOT + "/" + j + "_" + w + "x" + h + ".png" });
      const L = [...vus.values()]; bilan[j][w + "×" + h] = L.length; total++;
      if (L.length) { ko++; console.log("❌ " + cfg.nom + " " + w + "×" + h + " : " + L.length + " défaut" + (L.length > 1 ? "s" : "")); for (const d of L) console.log("     - " + d.type + " : " + d.el + " (" + d.v + ")"); }
      else console.log("✅ " + cfg.nom + " " + w + "×" + h + " : disposition correcte");
      await c.close();
    }
  }
  total++; if (erreurs.length) { ko++; console.log("❌ erreurs JavaScript : " + erreurs.slice(0, 4).join(" | ")); } else console.log("✅ aucune erreur JavaScript");
  fs.writeFileSync(SHOT + "/bilan.json", JSON.stringify(bilan, null, 1));
  console.log(total - ko + "/" + total); await br.close(); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
