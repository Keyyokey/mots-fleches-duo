// 05/12 : Magnético complet — solo (vol aimanté, retour, aimant au doigt, sons des bulles et des chocs, séries, bulles dorée / glacée / bombe, icônes)
// et à plusieurs (mêmes animations et sons, aimant au doigt, mauvaise réponse, bonne réponse ; pas de bulles spéciales pour rester équitable).
const { chromium } = require(process.env.PW || "playwright");
const U = process.env.U || "http://localhost:3999";
let n = 0, ko = 0; const ok = (c, m) => { n++; if (!c) ko++; console.log((c ? "✅ " : "❌ ") + m); };
const shot = (p, nm) => process.env.SHOTS ? p.screenshot({ path: process.env.SHOTS + "/" + nm + ".png" }) : null;
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function api(route, body) { const r = await fetch(U + "/api/p/" + route, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); return r.json(); }
(async () => {
  const br = await chromium.launch({ executablePath: process.env.CHROMIUM || "/opt/pw-browsers/chromium" }); const errs = [];
  const J = {}; for (const k of ["A", "B"]) { const r = await api("create", { name: ("M" + Math.floor(Math.random() * 90000 + 10000) + k).slice(0, 7), pin: "2468" }); J[k] = { name: r.name, token: r.token }; }
  const s = await api("screate", { ...J.A, sname: "Famille " + J.A.name }); const S = s.salon;
  const mk = async me => { const c = await br.newContext({ viewport: { width: 390, height: 844 } }); await c.addInitScript(() => { try { localStorage.setItem("mp-tuto", "1"); } catch (e) {} window.__nb = 0; for (const P of [AudioScheduledSourceNode.prototype, AudioBufferSourceNode.prototype, OscillatorNode.prototype]) { if (!Object.prototype.hasOwnProperty.call(P, "start")) continue; const st = P.start; P.start = function (...x) { window.__nb++; return st.apply(this, x); }; } }); const p = await c.newPage(); p.on("pageerror", e => errs.push(e.message)); await p.route(/fonts\./, r => r.abort()); await p.goto(U + "/appli"); await p.evaluate(([m, sc]) => { localStorage.setItem("fl-me", JSON.stringify(m)); localStorage.setItem("mp-appli-salon", sc); }, [me, S.code]); await p.goto(U + "/mentions-legales"); await p.goto(U + "/appli#salon"); await sleep(1500); return p; };
  // B demande à entrer par le lien d'invitation, A accepte dans l'onglet Salon
  const b = await mk(J.B); await b.evaluate(() => localStorage.setItem("mp-appli-salon", ""));
  await b.goto(U + "/mentions-legales"); await b.goto(U + "/appli#rejoindre/" + S.acode + "/" + encodeURIComponent(S.name)); await sleep(1500);
  ok(await b.isVisible("#fenSalon") && (await b.inputValue("#fsCode")) === S.acode, "lien d'invitation : le formulaire « Rejoindre un salon » est rempli");
  await b.click("#fsGo"); await sleep(800);
  const a = await mk(J.A); await sleep(800);
  ok(await a.isVisible('#salonCorps [data-ok="' + J.B.name + '"]'), "A voit la demande d'entrée de B dans l'onglet Salon");
  await a.click('#salonCorps [data-ok="' + J.B.name + '"]'); await sleep(1500);
  await b.evaluate(sc => localStorage.setItem("mp-appli-salon", sc), S.code); await b.goto(U + "/mentions-legales"); await b.goto(U + "/appli#salon"); await sleep(2500); await a.click("#nav [data-v=accueil]"); await a.click("#nav [data-v=salon]"); await sleep(4800);
  ok(await a.isVisible('#salonCorps [data-d="' + J.B.name + '"]'), "Salon : B apparaît connecté, avec un bouton Défier"); await shot(a, "1_salon");
  // A défie B à Magnético
  await a.click('#salonCorps [data-d="' + J.B.name + '"]'); await sleep(300); await a.click('#cjListe [data-j="mg"]'); await sleep(500);
  ok(await a.isChecked('.rt-qui input[value="' + J.B.name + '"]'), "le joueur choisi est déjà coché"); await shot(a, "2_choix");
  await a.click("#rtGo"); await sleep(400); ok(await a.isVisible("text=Défi envoyé"), "A : « Défi envoyé », en attente de la réponse");
  await b.waitForSelector("#rtOui", { timeout: 8000 }).catch(() => {}); ok(await b.isVisible("#rtOui"), "B reçoit l'invitation (Accepter / Refuser)"); await shot(b, "3_invitation"); await shot(a, "3b_attente");
  await b.click("#rtOui"); await sleep(3500);
  const sons = p => p.evaluate(() => window.__nb);
  const tapB = async (p, sel) => { const bb = await p.locator(sel).first().boundingBox(); if (!bb) return false; await p.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2); return true; };
  // ---------- À PLUSIEURS ----------
  await sleep(1500); const n0 = await sons(b); await sleep(1200);
  ok(await b.locator(".mg-b:not([hidden])").count() >= 3, "multi : les bulles sont sorties");
  ok(await b.locator(".mg-b.bombe, .mg-b.glace, .mg-b.or").count() === 0, "multi : pas de bulle spéciale (équitable)");
  const item = await b.evaluate(() => PARTIE.etat() && PARTIE.etat().item);
  const rep = await b.evaluate(it => { for (const k in MG_MOTS) for (const e of MG_MOTS[k]) { const p = e.split("|"); if (p[1] === it.def) { const s = p[0].split("-"); if (s.length === it.n && s.every(x => it.bulles.includes(x))) return s; } } return null; }, item);
  ok(rep && rep.length >= 2, "multi : réponse connue (" + (rep || []).join("-") + ")");
  // aimant au doigt chez B
  { const ch = await b.locator("#mgChamp").boundingBox(); await b.mouse.move(ch.x + 15, ch.y + ch.height - 15); await b.mouse.down(); await sleep(80);
    const vu = await b.isVisible("#mgAim"); for (let i = 0; i < 30 && !(await b.locator(".mg-case.pleine").count()); i++) { const bb = await b.locator(".mg-b:not([hidden])").first().boundingBox(); if (!bb) break; await b.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2, { steps: 2 }); await sleep(50); }
    await b.mouse.up(); ok(vu && await b.locator(".mg-case.pleine").count() === 1, "multi : l'aimant au doigt attrape une syllabe"); }
  await sleep(500); ok(await sons(b) > n0, "multi : des sons sont joués (bulles qui sortent, prise) : " + ((await sons(b)) - n0));
  await b.click("#mgEff"); await sleep(700);
  // mauvaise réponse : syllabes dans le désordre
  { const inv = rep.slice().reverse(); for (const t of inv) { await tapB(b, '.mg-b:not([hidden]):text-is("' + t + '")'); await sleep(150); await sleep(350); }
    await b.click("#mgVal"); await sleep(400);
    ok(/Raté/.test(await b.textContent("#mgMsg")) && await b.locator(".mg-case.pleine").count() === 0, "multi : mauvaise réponse → « Raté : 1,5 s de pause », syllabes renvoyées"); }
  await sleep(1700);
  // bonne réponse, avec le vol aimanté vers la case
  { let enVol = 0; for (const t of rep) { await b.locator('.mg-b:not([hidden]):text-is("' + t + '")').first().dispatchEvent("pointerdown"); if (0) await tapB(b, '.mg-b:not([hidden]):text-is("' + t + '")'); await sleep(120); enVol += await b.locator(".mg-vol").count(); await sleep(420); }
    ok(enVol >= 1, "multi : la syllabe vole jusqu'à sa case"); await b.click("#mgVal"); await sleep(1500);
    const rb = await b.textContent("#mgRes"), ra = await a.textContent("#mgRes"), cb = await b.$$eval(".mg-case", l => l.map(e => e.textContent).join("-")); ok(/gagnes le point/.test(rb) && /a trouvé/.test(ra), "multi : B gagne le point, A voit « B a trouvé » [B: " + rb.slice(0, 40) + " / A: " + ra.slice(0, 40) + " / cases " + cb + " / msg " + await b.textContent("#mgMsg") + "]"); }
  await a.context().close(); await b.context().close();
  // ---------- SEUL ----------
  const s1 = await mk(J.A); await s1.goto(U + "/appli"); await sleep(1500); if (await s1.isVisible("#fenQuit")) { await s1.click("#fqAnnuler"); await sleep(500); }
  await s1.click("#jeux [data-j=mg]"); await sleep(300); await s1.click("#fjNiv button[data-v=facile]"); await s1.click("#fjSeul"); await sleep(400);
  const m0 = await sons(s1); await sleep(1600); ok(await sons(s1) - m0 >= 2, "seul : un son par bulle qui sort");
  const m1 = await sons(s1); await sleep(4000); ok(await sons(s1) - m1 >= 1, "seul : sons des chocs entre bulles");
  const vus = { or: 0, glace: 0, bombe: 0, serie: 0, affole: 0, gel: 0 }; let trouves = 0;
  for (let mot = 0; mot < 10; mot++) {
    const it = await s1.evaluate(() => { const d = document.getElementById("mgDef").textContent, n = document.querySelectorAll(".mg-case").length, bs = [...document.querySelectorAll(".mg-b:not(.glace):not(.bombe)")].map(e => e.textContent); for (const k in MG_MOTS) for (const e of MG_MOTS[k]) { const p = e.split("|"); if (p[1] === d) { const s = p[0].split("-"); if (s.length === n && s.every(x => bs.includes(x))) return s; } } return null; });
    if (!it) { ok(false, "seul : réponse du mot " + (mot + 1) + " introuvable"); break; }
    vus.or += await s1.locator(".mg-b.or").count();
    if (await s1.locator(".mg-b.glace:not([hidden])").count()) { await tapB(s1, ".mg-b.glace:not([hidden])"); await sleep(200); vus.glace++; vus.gel += await s1.locator("#mgChamp.gel").count(); }
    if (await s1.locator(".mg-b.bombe:not([hidden])").count()) { await tapB(s1, ".mg-b.bombe:not([hidden])"); await sleep(200); vus.bombe++; vus.affole += await s1.locator("#mgChamp.affole").count(); await sleep(400); }
    for (const t of it) { await tapB(s1, '.mg-b:not([hidden]):text-is("' + t + '")'); await sleep(520); }
    await s1.click("#mgVal"); await sleep(300);
    if (!(await s1.locator(".mg-res:not([hidden])").count())) { ok(false, "seul : mot " + (mot + 1) + " non validé"); break; }
    trouves++; vus.serie = Math.max(vus.serie, Number(((await s1.textContent(".mg-res .lignes")).match(/Série×(\d)/) || [0, 0])[1]));
    await s1.click("#mgSuite"); await sleep(mot === 9 ? 1500 : 2300);
  }
  ok(trouves === 10, "seul : 10 mots trouvés d'affilée");
  ok(vus.serie === 3, "seul : la série monte jusqu'à ×3 (" + vus.serie + ")");
  ok(await s1.locator(".mg-res .ic, .mg-serie .ic").count() >= 0 && !(await s1.evaluate(() => /[\u{1F300}-\u{1FAFF}\u2744\u2726]/u.test(document.body.innerText))), "seul : aucun émoji à l'écran");
  console.log("bulles spéciales vues : " + JSON.stringify(vus));
  if (vus.glace) ok(vus.gel === vus.glace, "seul : la bulle glacée gèle le plateau");
  if (vus.bombe) ok(vus.affole === vus.bombe, "seul : la bulle bombe affole les bulles");
  ok(!errs.length, "aucune erreur JavaScript " + errs.slice(0, 3).join(" | "));
  console.log(n + " vérifications, " + ko + " en échec"); await br.close(); process.exit(ko ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
