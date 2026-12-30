// 26/12 (Juvenal : « un tracker pour la performance du live ») : résumé d'un journal de live, partagé par la page du live et /live-suivi.
// Journal : { t0, maj, fait, l: [[heure, jeu, spectateur, texte]…], m: { minute: { j: jeu, spec, like, arr, abo, part, cad, vu } } }
window.LIVE_BILAN = function (a) {
  const JEUX = ["Mot libre", "Bombe à mots", "La Ronde", "Bille Pop", "Libère Pop", "Magnético", "Mots mêlés", "Mots fléchés", "Vrai ou faux", "Tranche-mots", "Cascade", "Rébus Pop", "Mot du jour"];
  const nom = j => { j = String(j || ""); return JEUX.find(x => j.includes(x)) || (/^bille-pop/.test(j) ? "Bille Pop" : /^libere-pop/.test(j) ? "Libère Pop" : /^cascade/.test(j) ? "Cascade" : /^rebus-pop/.test(j) ? "Rébus Pop" : "Accueil et menus"); };
  const M = {}, de = t => M[t] || (M[t] = { t, com: 0, spec: 0, like: 0, arr: 0, abo: 0, part: 0, cad: 0, j: "" });
  for (const t in a.m || {}) { const o = de(+t), s = a.m[t]; o.j = nom(s.j); for (const k of ["spec", "like", "arr", "abo", "part", "cad"]) o[k] = s[k] || 0; }
  const gens = new Map(); for (const [t, j, qui] of a.l || []) { if (!qui) continue; const o = de(Math.floor(t / 60e3)); o.com++; o.j = nom(j); gens.set(qui, (gens.get(qui) || 0) + 1); }
  // 30/12 : loi de Pareto, le plus petit groupe de personnes qui écrit 80 % des messages
  const parts = [...gens.values()].sort((x, y) => y - x), tout = parts.reduce((s, n) => s + n, 0); let noyau = 0; for (let s = 0; noyau < parts.length && s < .8 * tout; noyau++) s += parts[noyau];
  const utiles = Object.values(M).filter(o => o.com || o.spec || o.like || o.arr).map(o => o.t), T = []; if (!utiles.length) return null;
  let der = null; for (let t = Math.min(...utiles), f = Math.max(...utiles); t <= f; t++) { const o = M[t] || { t, com: 0, spec: 0, like: 0, arr: 0, abo: 0, part: 0, cad: 0, j: "" }; o.j = o.j || (der ? der.j : ""); if (!o.spec && der) o.spec = der.spec; T.push(o); der = o; }
  const som = k => T.reduce((s, o) => s + o[k], 0), jeux = {};
  for (const o of T) { const g = jeux[o.j] = jeux[o.j] || { min: 0, com: 0, arr: 0, like: 0, abo: 0 }; g.min++; for (const k of ["com", "arr", "like", "abo"]) g[k] += o[k]; }
  return { t0: T[0].t * 60e3, fin: T[T.length - 1].t * 60e3, min: T.length, com: som("com"), gens: gens.size, noyau, fideles: parts.filter(n => n >= 5).length, hab: a.hab == null ? null : a.hab, like: som("like"), arr: som("arr"), abo: som("abo"), part: som("part"), cad: som("cad"), pic: Math.max(...T.map(o => o.spec)), jeux, T };
};
// 12/12 (Juvenal : « un setup pour faire des lives de Motipop sur Twitch ») — overlay pour OBS : « Le mot du chat ».
// Le chat Twitch est lu en lecture seule (connexion anonyme, aucune clé ni compte nécessaire). Une définition s'affiche,
// une lettre se dévoile toutes les PAS secondes ; le premier spectateur qui écrit le mot dans le chat gagne les points.
// Commandes réservées à la chaîne et à ses modérateurs : !pause, !reprise, !passe, !mot, !raz, !niveau facile|normal|difficile.
// Adresse : /live?chaine=pseudo [&salon=CODE] [&niv=normal] [&pas=12] [&son=0] — /live?demo=1&fond=1 pour essayer sans live.
// Mode par défaut (12/12, Juvenal : « le chat fait une devinette, moi du Mot libre : pas cohérent ; il faut me remonter les choses
// les plus proposées ») : « Le chat m'aide ». Chaque spectateur propose un mot (sa dernière proposition compte, gardée 2 min),
// l'overlay montre les 5 mots les plus proposés. Commandes : !lettres 5 (seulement les mots de 5 lettres), !lettres (tous),
// !bon MOT (points à ceux qui l'ont proposé, le 1er en gagne 3, les autres 1), !vide (efface les propositions).
// 26/12 (Juvenal : « une page plus interactive » et « oui » à l'enregistrement) : la ligne du chat suit le jeu affiché. Mot libre et Bombe : les mots
// proposés deviennent des boutons à jouer. La Ronde : le bon mot d'un spectateur se place tout seul (&auto=0 pour couper). Podium et défi du chat
// dessous (&podium=0 les retire). Commentaires gardés sans pseudo dans ce navigateur, puis fichier CSV (fin du live, !fin, ou ouverture suivante).
// La devinette reste disponible avec &mode=devinette.
(function () {
  "use strict";
  const $ = s => document.getElementById(s);
  const Q = new URLSearchParams(location.search);
  // 19/12 : ?tiktok=pseudo → chat TikTok lu par TikFinity (API WebSocket locale, ws://localhost:21213), page verticale avec le jeu dedans
  const TIKTOK = (Q.get("tiktok") || "").toLowerCase().replace(/^@/, "").replace(/[^a-z0-9._]/g, "").slice(0, 30);
  const CHAINE = TIKTOK || (Q.get("chaine") || "").toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 25);
  // 29/12 (Juvenal : diffuser aussi sur Twitch) : pendant un live TikTok, le chat Twitch est lu en plus ; &twitch=pseudo, ou &twitch=0 pour TikTok seul
  const TWITCH = TIKTOK ? (Q.has("twitch") ? Q.get("twitch") : TIKTOK === "cheetah_lom" ? "keyyokey" : "").toLowerCase().replace(/^0$/, "").replace(/[^a-z0-9_]/g, "").slice(0, 25) : "";
  const VERT = !!TIKTOK || Q.get("format") === "vertical";
  if (VERT) {
    document.documentElement.classList.add("v"); document.body.classList.add("vertical");
    if (Q.get("bandeau") === "0") document.body.classList.add("sansbandeau");   // 24/12 (Juvenal) : le bandeau motipop.fr est de nouveau affiché sur TikTok ; &bandeau=0 le retire
    const cale = () => document.body.style.setProperty("--k", Math.min(innerWidth / 1080, innerHeight / 1920).toFixed(4));
    cale(); addEventListener("resize", cale);
    if (Q.get("jeu") !== "0") {   // le jeu dans la page (même site) : on joue directement dedans ; &page=/appli par défaut, &zoom=1.95
      const pg = /^\/[a-z0-9\/_-]*$/i.test(Q.get("page") || "") ? Q.get("page") : "/appli";
      const z = Math.min(3, Math.max(1, Number(Q.get("zoom")) || 1.95)), f = document.createElement("iframe");
      f.onload = () => { try { const s = f.contentDocument.createElement("style"); s.textContent = "html{scrollbar-width:none}::-webkit-scrollbar{display:none}"; f.contentDocument.head.appendChild(s); } catch (e) {} };   // pas de barre de défilement à l'écran (la molette marche toujours)
      if (Q.get("lettres") !== "9") window.MOTLIVE = 6;   // 27/12 : Mot libre du live, 4 à 6 lettres (&lettres=9 : parcours normal)
      f.src = pg; f.title = "Motipop"; f.allow = "autoplay; clipboard-write"; $("cadre").style.setProperty("--z", z); $("cadre").appendChild(f);
    }
  }
  const DEMO = Q.get("demo") === "1", SON = Q.get("son") !== "0";
  const SALON = (Q.get("salon") || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
  const PAS = Math.min(30, Math.max(5, Number(Q.get("pas")) || 12)) * 1000;
  const NIVS = ["facile", "normal", "difficile"]; let NIV = NIVS.includes(Q.get("niv")) ? Q.get("niv") : "normal";
  if (Q.get("fond") === "1") document.body.classList.add("fond");
  if (!CHAINE && !DEMO) { $("aide").hidden = false; return; }
  const AIDE = Q.get("mode") !== "devinette";
  if (AIDE) document.body.classList.add("aide-mode");
  // 24/12 (Juvenal : « supprime le chat et meilleurs joueurs du chat ») : sur la page verticale avec le jeu, rien que le bandeau et le jeu ; &chat=1 (ou &mode=devinette) remet les cartes du chat
  // 26/12 : après le 2e live (3 fois moins de j'aime par vue), Juvenal a dit oui à une seule ligne de chat, fine, sous le bandeau. C'est le réglage normal ; &chat=0 la retire
  const CHAT = !VERT || Q.get("jeu") === "0" || Q.get("chat") === "1" || !AIDE, MINI = !CHAT && (Q.get("chat") === "ligne" || Q.get("podium") === "1");
  // 27/12 (Juvenal : « enlève la partie rouge ») : la liaison marchait mal ; une fois réparée, il a redit oui à la ligne de chat, sans le podium (&podium=1 le remet). &chat=muet : rien à l'écran, chat seulement compté
  // 28/12 (Juvenal : « enlève la barre… ça ne marche pas ») : plus rien à l'écran d'office, le chat est seulement compté pour le suivi ; &chat=ligne remet la barre
  const MUET = !CHAT && !MINI && Q.get("chat") !== "0";
  if (CHAT) $(AIDE ? "prop" : "jeu").hidden = $("top").hidden = false; else document.body.classList.add("sanschat");
  if (MINI) { document.body.classList.add("mini"); $("ligne").hidden = false; if (Q.get("podium") === "1") $("podium").hidden = false; else document.body.classList.add("sanspodium"); }
  $("bandeau").hidden = false;
  // 30/12 : la consigne au-dessus du jeu (« Écris un mot de 5 lettres en B »), pour ceux qui arrivent ; &consigne=0 la retire
  const CONS = VERT && MUET && Q.get("jeu") !== "0" && Q.get("consigne") !== "0"; if (CONS) { document.body.classList.add("aveccons"); $("cons").hidden = false; }
  // 24/12 : &code=… → le code d'accès du salon (6 signes) à côté de son nom : il faut les deux pour entrer
  const CODE = (Q.get("code") || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  if (SALON) { const s = $("sous"), gras = t => { const b = document.createElement("b"); b.textContent = t; return b; }; s.replaceChildren(...(CODE ? ["Salon ", gras(SALON), " · Code ", gras(CODE)] : ["Rejoins mon salon : ", gras(SALON)])); if (CODE) $("bandeau").classList.add("code"); }
  // 26/12 : sur le live vertical, le titre du bandeau alterne avec l'adresse pour installer le jeu (&app=0 : jamais)
  if (VERT && Q.get("app") !== "0") { const t = document.querySelector("#bandeau strong"), A = t.innerHTML, B = "Installe le jeu : <em>motipop.fr/app</em>"; let k = 0; setInterval(() => { k++; t.style.opacity = 0; setTimeout(() => { t.innerHTML = k % 2 ? B : A; t.style.opacity = 1; }, 250); }, 15000); }
  if (!CHAT && !MINI && !MUET) return;   // chat non affiché : on ne le lit pas non plus (ni sons, ni messages de bienvenue)

  const lit = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const ecrit = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const norm = s => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/Œ/g, "OE").replace(/Æ/g, "AE").replace(/[^A-Z]/g, "");
  const M = window.MG_MOTS || {};
  function mots(n) { const out = []; for (const e of M[n] || []) { const p = e.split("|"), m = norm(p[0]); if (m.length >= 4 && m.length <= 11 && p[1]) out.push({ m, def: p[1].replace(/\.$/, "") }); } return out; }

  // ---------- scores (gardés par OBS d'un live à l'autre ; !raz pour repartir de zéro) ----------
  const KS = "mp-live-sc-" + (CHAINE || "demo"); let SC = lit(KS, {});
  // 26/12 : le podium et le défi du chat repartent de zéro à chaque live (plus de 3 h sans point)
  let OBJ = 0; if (MINI) { if (Date.now() - lit(KS + "-t", 0) > 3 * 36e5) SC = {}; else OBJ = lit(KS + "-o", 0); }
  function ajoute(qui, p) { const o = SC[qui.l] || { n: qui.n, p: 0 }; o.n = qui.n; o.p += p; SC[qui.l] = o; ecrit(KS, SC); classement(qui.l); if (MINI) { ecrit(KS + "-t", Date.now()); peintPodium(); } }
  function classement(neuf) {
    const ol = $("liste"); ol.textContent = ""; const l = Object.entries(SC).sort((a, b) => b[1].p - a[1].p).slice(0, VERT ? 4 : 5);
    if (!l.length) { const p = document.createElement("p"); p.textContent = "Personne pour l'instant. À toi de jouer !"; ol.appendChild(p); return; }
    l.forEach(([k, o], i) => { const li = document.createElement("li"), b = document.createElement("b"), s = document.createElement("span"), em = document.createElement("em");
      b.textContent = i + 1; s.textContent = o.n; em.textContent = o.p + (o.p > 1 ? " pts" : " pt"); li.append(b, s, em); if (k === neuf) li.className = "neuf"; ol.appendChild(li); });
  }

  // ---------- une manche ----------
  let R = null, PAUSE = 0, tSuite = 0;
  const pts = n => n + (n > 1 ? " pts" : " pt");
  function tour() {
    clearTimeout(tSuite); if (PAUSE) return;
    const l = mots(NIV); if (!l.length) return; const vus = lit("mp-live-vus", []), dejà = new Set(vus);
    let c = l.filter(x => !dejà.has(x.m)); if (!c.length) c = l;
    const w = c[Math.floor(Math.random() * c.length)]; ecrit("mp-live-vus", vus.concat(w.m).slice(-300));
    R = { m: w.m, def: w.def, vu: new Set(), n: 0, t0: Date.now(), fini: false, pts: 5 };
    if (w.m.length >= 8) R.vu.add(Math.floor(Math.random() * w.m.length));   // mot long : une lettre offerte au départ
    const cs = $("cases"), L = w.m.length; cs.className = "cases"; cs.innerHTML = "<span></span>".repeat(L);
    const lg = Math.min(46, Math.floor(((VERT ? 596 : 524) - 8 * (L - 1)) / L)); [...cs.children].forEach(s => { s.style.width = lg + "px"; });
    $("res").textContent = ""; $("res").className = "res"; $("def").textContent = R.def; peint();
  }
  function peint() {
    $("pts").textContent = pts(R.pts);
    [...$("cases").children].forEach((s, i) => { if (R.vu.has(i) && !s.classList.contains("vue")) { s.classList.add("vue"); s.textContent = R.m[i]; } });
  }
  function fin(qui) {
    if (!R || R.fini) return; R.fini = true; for (let i = 0; i < R.m.length; i++) R.vu.add(i); peint();
    $("cases").classList.add(qui ? "fini" : "rate"); $("temps").style.transform = "scaleX(0)";
    if (qui) { ajoute(qui, R.pts); $("res").textContent = "Bravo " + qui.n + " ! +" + pts(R.pts); confettis(); son(true); }
    else { $("res").textContent = "Personne n'a trouvé. C'était " + R.m + "."; $("res").className = "res rate"; son(false); }
    tSuite = setTimeout(tour, 8000);
  }
  setInterval(() => {
    if (!R || R.fini || PAUSE) return; const e = Date.now() - R.t0, pas = Math.floor(e / PAS), cachees = R.m.length - R.vu.size;
    $("temps").style.transform = "scaleX(" + (1 - (e % PAS) / PAS).toFixed(3) + ")";
    if (pas <= R.n) return;
    if (cachees <= 2) return fin(null);   // les deux dernières lettres ne sont jamais données
    const libres = []; for (let i = 0; i < R.m.length; i++) if (!R.vu.has(i)) libres.push(i);
    R.vu.add(libres[Math.floor(Math.random() * libres.length)]); R.n++; R.pts = Math.max(1, 5 - R.n); peint();
  }, 200);

  // ---------- rien de grossier à l'écran : le mot est ignoré, le pseudo devient « un joueur » ----------
  const GROS = "MERD|PUTE$|PUTES$|PUTAIN|CONNARD|CONNASS|CONS?$|CONNES?$|SALOP|SALAUD|ENCUL|NIQUE|NIKER?$|BITES?$|COUILL|CHATTES?$|FDP|NTM|PD$|PEDES?$|TAPETTE|NEGRE|NEGRO|NAZI|HITLER|VIOL$|VIOLER|VIOLEUR|BOUGNOUL|YOUPIN|SEXE$|PORN|SODOM|SUCER?$|BAISE|BRANL|TEUB|ZIZI|SCHNECK|FOUTRE|TGV?$|FUCK|SHIT|BITCH|NIGG|DICK$|PUSSY|SUICID|CHIENNASS|POUFF|GARCE|CATIN|ETRON|CHIER|BATARD";
  const GM = new RegExp("^(?:" + GROS + ")"), GP = new RegExp("MERDE|PUTAIN|CONNARD|CONNASSE|SALOPE|ENCUL|NIQUE|COUILLE|FDP|NTM|NEGRE|NEGRO|NAZI|HITLER|BOUGNOUL|YOUPIN|PORN|SODOM|BRANL|FUCK|BITCH|NIGG|^(?:" + GROS + ")");
  const poli = (t, pseudo) => !(pseudo ? GP : GM).test(norm(t));
  // ---------- messages du chat ----------
  function commande(a) {
    const c = a[0];
    if (AIDE) { if (c === "lettres") { LONG = Math.min(12, Math.max(0, parseInt(a[1], 10) || 0)); P.clear(); peintProps(); } else if (c === "vide") { P.clear(); peintProps(); } else if (c === "bon") bon(norm(a[1] || "")); else if (c === "raz") { SC = {}; OBJ = 0; ecrit(KS, SC); ecrit(KS + "-o", OBJ); classement(); peintPodium(); } else if (c === "fin") sauve(); return; }
    if (c === "pause" && !PAUSE) { PAUSE = Date.now(); $("res").textContent = "Pause"; }
    else if (c === "reprise" && PAUSE) { if (R && !R.fini) { R.t0 += Date.now() - PAUSE; $("res").textContent = ""; PAUSE = 0; } else { PAUSE = 0; tour(); } }
    else if (c === "passe") { if (R && !R.fini) fin(null); }
    else if (c === "mot") { PAUSE = 0; tour(); }
    else if (c === "raz") { SC = {}; ecrit(KS, SC); classement(); }
    else if (c === "niveau" && NIVS.includes(a[1])) { NIV = a[1]; }
  }
  // 28/12 (Juvenal : « le facteur de la récompense ») : qui a écrit le bon mot en premier ? L'appli le demande quand le mot est trouvé et l'affiche pendant « Bravo »
  const ECRITS = [];
  function retiensMots(login, nom, t) { const l = Date.now(); while (ECRITS.length && (l - ECRITS[0].t > 6 * 60e3 || ECRITS.length > 1500)) ECRITS.shift(); ECRITS.push({ t: l, l: login, nom, m: new Set([...t.split(/[^\p{L}\p{M}]+/u), t].map(norm)) }); }
  window.MOTQUI = (mot, depuis) => { const m = norm(mot), x = ECRITS.find(e => e.t >= depuis && e.m.has(m)); return x ? [...x.nom.trim()].slice(0, 22).join("") : ""; };

  // ---------- 29/12 (Juvenal : « les gens apprécient quand ils voient leur nom… crée un podium à la fin de chaque cycle ») : podium des spectateurs ----------
  // Compte les mots trouvés en premier, par manche (6 mots, un duel ou le Mot du jour) et pour tout le live. À égalité, le plus rapide passe devant :
  // jamais d'ex aequo. Celui qui a écrit le mot après le premier entre au podium s'il reste une place. Gardé dans ce navigateur, jamais envoyé.
  const KPO = "mp-live-podium", KFI = "mp-live-final"; let TOP = lit(KPO, null), MID = TOP ? TOP.m.id : "";
  const top = () => { if (!TOP || TOP.fini || Date.now() - TOP.maj > 3 * 36e5) TOP = { t0: Date.now(), maj: Date.now(), mots: 0, nm: 0, p: {}, m: { id: "", mots: 0, p: {} } }; return TOP; };   // un nouveau live repart de zéro
  const range = p => Object.entries(p).map(([l, o]) => ({ l, ...o })).sort((a, b) => b.w - a.w || a.s / (a.w || a.a) - b.s / (b.w || b.a) || a.t - b.t);
  const vide = id => ({ id, mots: 0, p: {} });
  window.MANCHE = id => { MID = id; if (TOP && !TOP.fini && TOP.m.id !== id) { TOP.m = vide(id); ecrit(KPO, TOP); } };   // le vainqueur d'un live terminé reste, même si le jeu continue
  // un mot vient d'être trouvé dans le jeu ; rend le nombre de mots du premier depuis le début du live
  window.MOTTROUVE = (mot, depuis) => {
    const m = norm(mot), vus = new Set(), l = []; for (const e of ECRITS) if (e.t >= depuis && e.m.has(m) && !vus.has(e.l)) { vus.add(e.l); l.push(e); }
    if (!l.length) return 0; const T = TOP && TOP.fini && l[l.length - 1].t <= TOP.fini ? TOP : top(); if (T.m.id !== MID) T.m = vide(MID); T.mots++; T.m.mots++; T.maj = Date.now(); let nb = 0;
    l.forEach((e, i) => { if (e.nom === "un joueur") return; for (const P of [T.p, T.m.p]) { const o = P[e.l] = P[e.l] || { w: 0, a: 0, s: 0, t: e.t }; { const c = [...e.nom.trim()]; o.n = c.length > 22 ? c.slice(0, 21).join("").trim() + "…" : c.join(""); }
      if (!i) { if (!o.w) o.s = 0; o.w++; o.s += Math.max(1, (e.t - depuis) / 1000); if (P === T.p) nb = o.w; } else if (!o.w) { o.a++; o.s += (e.t - depuis) / 1000; } } });
    ecrit(KPO, T); return nb;
  };
  const nMots = n => n + (n > 1 ? " mots" : " mot"), sec = s => { s = Math.max(1, Math.round(s)); return s < 60 ? s + " s" : Math.floor(s / 60) + " min " + String(s % 60).padStart(2, "0"); };
  let pdT = [], pdSuite = null;
  function fermePodium() { pdT.forEach(clearTimeout); pdT = []; const s = pdSuite; pdSuite = null; $("pdm").hidden = true; if (s) try { s(); } catch (e) {} }
  // quoi : "manche", "mot" (Mot du jour) ou "final" ; suite : ce que le jeu fait après. Rend false s'il n'y a personne à montrer
  window.PODIUM = (quoi, suite) => {
    if (!VERT || Q.get("podium") === "0") return false; const T = TOP; if (!T || (T.fini && quoi !== "final")) return false; const P = quoi === "final" ? T.p : T.m.p, l = range(P).slice(0, 3); if (!l.length) return false;
    fermePodium(); if (quoi !== "final") T.nm++; const chef = range(T.p)[0], z = $("pdm");
    $("pdmT").textContent = quoi === "final" ? "Le podium du live" : quoi === "mot" ? "Les plus rapides" : "Podium"; $("pdmS").textContent = quoi === "final" ? nMots(T.mots) + " trouvés par le chat" : quoi === "mot" ? "Mot du jour" : "Manche " + T.nm;
    const pied = $("pdmP"); pied.textContent = ""; if (quoi === "final") pied.textContent = "Merci à tous !"; else if (chef && chef.w && T.nm > 1) { const b = document.createElement("b"); b.textContent = chef.n; pied.append("En tête du live : ", b, ", " + nMots(chef.w)); } else pied.textContent = "Écris le mot en premier et entre au podium !";
    const ol = $("pdmL"); ol.textContent = "";
    const li = l.map((o, i) => { const e = document.createElement("li"), r = document.createElement("i"), n = document.createElement("b"), d = document.createElement("em"); r.textContent = i + 1; n.textContent = o.n;
      const egal = l.some(x => x !== o && x.w === o.w); d.textContent = quoi === "mot" ? "en " + sec(o.s / (o.w || o.a)) : !o.w ? "bien vu" : nMots(o.w) + (egal ? " en " + sec(o.s) : ""); e.append(r, n, d); ol.appendChild(e); return e; });
    for (let i = l.length; i < 3; i++) { const e = document.createElement("li"), r = document.createElement("i"), n = document.createElement("b"); e.className = "libre"; r.textContent = i + 1; n.textContent = "Place libre"; e.append(r, n); ol.appendChild(e); }
    z.className = "pdm"; z.hidden = false;
    // le pseudo le plus grand possible, sans être coupé
    li.forEach((e, i) => { const n = e.children[1]; let f = [92, 68, 60][i]; n.style.fontSize = f + "px"; while (f > 36 && n.scrollWidth > n.clientWidth) n.style.fontSize = (f -= 3) + "px"; });
    const apres = (ms, f) => pdT.push(setTimeout(f, ms));
    [...li].reverse().forEach((e, k) => { const un = k === li.length - 1; apres(500 + k * 950 + (un && k ? 500 : 0), () => { e.classList.add("la"); if (un) { z.classList.add("gagne"); if (SON) [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => note(f, i * .1, .12, "triangle")); pluie(); } else if (SON) note([440, 523.25][k], 0, .09, "triangle"); }); });
    pdSuite = suite || null; if (quoi !== "final") { TOP.m = vide(""); TOP.maj = Date.now(); ecrit(KPO, TOP); }
    apres(quoi === "final" ? 90e3 : 11e3, fermePodium); return true;
  };
  function pluie() { const coul = ["#ffd23f", "#2ec4b6", "#ffa94d", "#fff3df", "#b388ff"], z = $("pdm"); for (let i = 0; i < 70; i++) { const d = document.createElement("i"); d.className = "pl"; d.style.left = Math.random() * 100 + "%"; d.style.background = coul[i % 5]; d.style.animationDelay = (Math.random() * 1.4).toFixed(2) + "s"; d.style.setProperty("--dx", (Math.random() * 200 - 100) + "px"); d.style.setProperty("--r", (Math.random() * 900 - 450) + "deg"); z.prepend(d); setTimeout(() => d.remove(), 5200); } }
  $("pdm").onclick = fermePodium;
  // bouton « Montrer le podium final » du suivi (autre fenêtre du même navigateur)
  addEventListener("storage", e => { if (e.key !== KFI || !e.newValue) return; let v; try { v = JSON.parse(e.newValue); } catch (x) { return; } if (v.on) PODIUM("final"); else fermePodium(); });
  function message(login, nom, texte, chef) {
    const t = String(texte).trim(); if (!t) return;
    if (!poli(nom || login, true)) nom = "un joueur";
    if (!MINI && !MUET && login !== CHAINE && !SALUES.has(login)) { SALUES.add(login); salut(nom || login); }
    note1(login, t); if (login !== CHAINE) retiensMots(login, nom || login, t);
    if (t[0] === "!") { if (chef) commande(t.slice(1).toLowerCase().split(/\s+/)); return; }
    if (MUET) return;
    if (AIDE) return propose(login, nom || login, t);
    if (!R || R.fini || PAUSE) return;
    if (norm(t) === R.m || t.split(/\s+/).slice(0, 5).some(x => norm(x) === R.m)) fin({ l: login, n: nom || login });
  }


  // ---------- le chat m'aide : les mots les plus proposés ----------
  // la ligne unique : le dernier mot écrit avec le pseudo de son auteur, puis le mot le plus proposé
  let DER = null, tInfo = 0, JEU = { id: "", cle: "" };
  function ligne(info, neuf) {
    const q = $("lQui"), d = $("lMot"), t = $("lTete"), c = compte(), L = $("ligne");
    $("lApp").textContent = JEU.pil || (LONG ? "Écris un mot de " + LONG + " lettres" : "Écris un mot !");
    const choix = !info && !!JEU.joue && c.length > 0; L.classList.toggle("info", !!info); L.classList.toggle("choix", choix); $("lChoix").hidden = !choix; $("lNeuf").hidden = choix;
    if (choix) { peintChoix(c.slice(0, 3)); t.hidden = true; return; }
    const der = DER && c.some(o => o.m === DER.m) ? DER : null;
    d.textContent = info || (der ? der.m : ""); q.textContent = info ? "" : der ? der.n : "Ton pseudo s'affichera ici"; const o = c[0]; t.hidden = !!info || !o || o.nb < 2; if (o) { $("lTm").textContent = o.m; $("lTn").textContent = "×" + o.nb; }
    if (neuf) { const b = $("lNeuf"); b.classList.remove("neuf"); void b.offsetWidth; b.classList.add("neuf"); }
  }
  // les mots proposés, en boutons : un clic et le mot est joué dans la partie
  function peintChoix(l) {
    const z = $("lChoix"), sig = l.map(o => o.m + o.nb + o.n).join("|"); if (z.dataset.s === sig) return; z.dataset.s = sig; const avant = [...z.children].map(b => b.dataset.m); z.textContent = "";
    for (const o of l) { const b = document.createElement("button"), st = document.createElement("strong"), sm = document.createElement("small"); b.type = "button"; b.dataset.m = o.m; st.textContent = o.m; if (o.m.length > 9) st.className = "long"; sm.textContent = o.nb > 1 ? o.nb + " votes" : o.n;
      b.append(st, sm); b.title = "Jouer " + o.m; if (!avant.includes(o.m)) b.className = "neuf"; b.onclick = () => { try { JEU.joue && JEU.joue(o.m); } catch (e) {} F && F.contentWindow.focus(); }; z.appendChild(b); }
  }
  let tFlash = 0;
  function flash(t, fete) { clearTimeout(tFlash); tInfo = 1; ligne(t, true); if (fete) { confettis(); son(true); } tFlash = setTimeout(() => { tInfo = 0; ligne(); }, 3600); }

  // ---------- podium et défi du chat (26/12, Juvenal : « il faudrait une page plus interactive ») ----------
  function peintPodium() {
    if (!MINI) return; const l = Object.values(SC).sort((a, b) => b.p - a.p).slice(0, 3), but = (Math.floor(OBJ / 10) + 1) * 10, p = $("pod");
    $("objT").textContent = "Mots du chat"; $("objN").textContent = OBJ + "/" + but; $("objB").style.transform = "scaleX(" + ((OBJ % 10) / 10) + ")"; p.textContent = "";
    if (!l.length) { p.textContent = "Trouve un mot, entre au podium !"; return; }
    l.forEach((o, i) => { const s = document.createElement("span"), b = document.createElement("b"), n = document.createElement("i"), e = document.createElement("em"); b.textContent = i + 1; n.textContent = o.n; e.textContent = o.p; s.append(b, n, e); p.appendChild(s); });
  }
  function marque(qui, points, texte) {   // un mot du chat a servi dans la partie
    OBJ++; ecrit(KS + "-o", OBJ); qui.forEach(([l, n], i) => ajoute({ l, n }, i ? 1 : points)); peintPodium();
    const palier = OBJ % 10 === 0; flash(palier ? OBJ + " mots trouvés par le chat !" : texte, true);
  }
  const deQui = m => [...P.entries()].filter(([, v]) => v.m === m).sort((a, b) => a[1].t - b[1].t).map(([l, v]) => [l, v.n]);

  // ---------- la page suit le jeu affiché (même site) : elle lit l'écran et tape au clavier, sans rien changer aux jeux ----------
  const F = VERT ? document.querySelector("#cadre iframe") : null, AUTO = Q.get("auto") !== "0";
  const vu = e => !!e && e.getClientRects().length > 0, suite = (s, x) => [...s].every(l => { const i = x.indexOf(l); if (i < 0) return false; x = x.slice(0, i) + x.slice(i + 1); return true; });
  function tape(k) { const w = F.contentWindow; w.dispatchEvent(new w.KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true })); }
  // 26/12 (Juvenal : « j'ai un buzzer ») : effacer d'un coup se fait sans bruit, puis les lettres arrivent une à une, comme au clavier — 28 sons joués ensemble faisaient un bourdonnement
  let OCC = false; const dort = ms => new Promise(r => setTimeout(r, ms));
  function efface(n) { const B = F.contentWindow.BRUIT, p = B && B.play; if (p) B.play = () => true; try { for (let i = 0; i < n; i++) tape("Backspace"); } finally { if (p) B.play = p; } }
  async function ecritMot(m, ok) { for (const l of m) { if (!ok()) return false; tape(l); await dort(65); } return ok(); }
  const seul = f => async m => { if (OCC) return; OCC = true; try { await f(m); } catch (e) {} OCC = false; };
  let VUS = null, FILE_R = [], tR = 0;
  function lisJeu() {
    let d, w; try { w = F.contentWindow; d = w.document; } catch (e) { return { id: "", cle: "" }; }
    const q = s => d.querySelector(s), txt = e => (e ? e.textContent : "").trim();
    if (vu(q("#v-ml"))) {   // Mot libre (et Mot du jour)
      const R = [...d.querySelectorAll("#grille .rang")], L = R.length ? R[0].children.length : 0, faits = R.filter(x => /\bs[012]\b/.test((x.children[0] || {}).className || "")), cur = q("#enCours");
      const essais = faits.map(x => ({ m: norm(x.textContent), ok: [...x.children].every(c => c.classList.contains("s2")) })), prem = cur ? txt(cur.children[0]) : essais.length ? essais[0].m[0] : "", fx = cur ? [...cur.children].map(c => c.classList.contains("fixe") ? txt(c) : "") : [];
      return { id: "Mot libre", con: vu(q("#fin")) ? null : vu(q("#entre")) ? "suite" : prem && L ? [L, prem] : null, cle: "ml" + txt(q("#num")) + L + prem, pil: prem && L ? L + " lettres en " + prem : "", essais,
        ok: m => m.length === L && m[0] === prem && fx.every((l, i) => !l || l === m[i]) && !essais.some(e => e.m === m),
        joue: seul(async m => { const c = () => d.querySelector("#enCours"); if (!c()) return; efface(L); for (let i = 0; i < L; i++) { if (!c()) return; const n = c().querySelectorAll(".tape").length; if (n >= L) break; tape(m[n]); await dort(65); }
          if (!c() || norm(c().textContent) !== m) return; const nb = essais.length; tape("Enter"); setTimeout(() => { if (JEU.essais && JEU.essais.length === nb) { for (const [k, v] of P) if (v.m === m) P.delete(k); peintProps(); } }, 2500); }) };
    }
    if (vu(q("#bmArene"))) {   // Bombe à mots : les mots restent proposés pendant le tour de l'adversaire
      const y = norm(txt(q("#bmSyl"))), jo = [...d.querySelectorAll("#bmJoues span")].filter(e => e.classList.contains("moi") || e.classList.contains("adv")).map(e => ({ m: norm(e.textContent), ok: e.classList.contains("moi") }));
      return { id: "Bombe à mots", con: y ? { avec: y } : null, cle: "bm" + y, pil: y ? "Un mot avec " + y : "", bombe: jo, ok: m => !!y && m.includes(y) && !jo.some(e => e.m === m),
        joue: seul(async m => { const ici = () => { const a = d.querySelector("#bmArene"); return !!a && a.classList.contains("tour-moi") && norm(txt(d.querySelector("#bmSyl"))) === y; }; if (!ici()) return; efface(20); if (await ecritMot(m.slice(0, 20), ici)) tape("Enter"); }) };
    }
    if (/^\/la-ronde/.test(w.location.pathname) && vu(q("#jeu"))) {
      const c = coursRonde(w), roue = [...d.querySelectorAll("#lettres .lt")].map(txt).join("");
      if (c && c.g && [...c.g.l].sort().join("") === [...roue].sort().join("")) {
        const reste = c.g.m.map(x => x[0]).filter(m => !c.hist.includes(m)), bonus = (c.g.b || "").split(" ").filter(m => m && !(c.bonus || []).includes(m));
        return { id: "La Ronde", con: "roue", cle: "lr" + c.id + roue.split("").sort().join(""), pil: reste.length > 1 ? "Encore " + reste.length + " mots" : "Le dernier mot !", ronde: c, ok: m => suite(m, roue) && !c.hist.includes(m),
          trouve: (m, l, n) => { if (AUTO && (reste.includes(m) || bonus.includes(m)) && !FILE_R.some(x => x.m === m)) FILE_R.push({ m, l, n, b: !reste.includes(m), t: Date.now() }); } };
      }
      return { id: "La Ronde", cle: "lr" };
    }
    const v = [...d.querySelectorAll(".vue")].find(vu), h = [...d.querySelectorAll("h1,h2")].find(vu); return { id: (w.location.pathname.slice(1) + " " + (v ? v.id.slice(2) : "") + " " + (v && v.id === "v-accueil" ? "" : txt(h))).trim().slice(0, 40), cle: "x" + w.location.pathname + (v ? v.id : "") };
  }
  function coursRonde(w) { try { for (let i = 0; i < w.localStorage.length; i++) { const k = w.localStorage.key(i); if (/ronde.*cours$/.test(k)) return JSON.parse(w.localStorage.getItem(k)); } } catch (e) {} return null; }
  // con : [nombre de lettres, première lettre], { avec: syllabe }, "roue", "suite" (mot trouvé, le suivant arrive), ou rien (menus, autres jeux)
  let consAv = "";
  function consigne(c) {
    if (!CONS) return; const l = Array.isArray(c) ? ["Écris un mot de", [c[0] + " lettres"], "en", [c[1]]] : c && c.avec ? ["Écris un mot avec", [c.avec]] : c === "roue" ? ["Écris un mot avec ces lettres"] : c === "suite" ? ["Le mot suivant arrive"] : ["Ce jeu s'appelle", ["Motipop"]], sig = JSON.stringify(l); if (sig === consAv) return; consAv = sig;
    const z = $("consT"); z.replaceChildren(...l.map(x => { const e = document.createElement(Array.isArray(x) ? "b" : "i"); e.style.fontStyle = "normal"; e.textContent = Array.isArray(x) ? x[0] : x; return e; })); z.classList.remove("neuf"); void z.offsetWidth; z.classList.add("neuf");
  }
  function suitJeu() {
    let n; try { n = lisJeu(); } catch (e) { n = { id: "", cle: "" }; }
    consigne(n.con);
    const change = n.cle !== JEU.cle; if (change) { if (!DEMO || JEU.cle) P.clear(); DER = null; FILE_R = []; VUS = null; }
    if (!Q.get("zoom") && (n.id === "Bombe à mots") !== (JEU.id === "Bombe à mots")) $("cadre").style.setProperty("--z", n.id === "Bombe à mots" ? 1.76 : 1.95);   // la Bombe a besoin d'un peu plus de hauteur
    const pil = n.pil !== JEU.pil; JEU = n;
    const L = n.essais || n.bombe; if (L) {   // un mot joué que le chat avait proposé : points à ceux qui l'ont écrit
      if (VUS) for (const e of L) { if (VUS.has(e.m)) continue; const qui = deQui(e.m); if (!qui.length || (n.bombe && !e.ok)) continue; const nom = qui[0][1];
        if (n.essais) { if (e.ok) setTimeout(() => marque(qui, 5, nom + " a trouvé " + e.m + " !"), e.m.length * 140 + 500); else { ajoute({ l: qui[0][0], n: nom }, 1); } }
        else marque(qui, 2, "Bien joué " + nom + " ! " + e.m); }
      const av = VUS; VUS = new Set(L.map(e => e.m)); if (av && av.size !== VUS.size) for (const [k, v] of P) if (VUS.has(v.m)) P.delete(k);
    }
    if (FILE_R.length && n.ronde && Date.now() - tR > 1500) {   // La Ronde : le bon mot d'un spectateur se place tout seul
      const d = F.contentDocument, x = FILE_R[0], c = n.ronde;
      if (c.hist.includes(x.m) || (c.bonus || []).includes(x.m)) FILE_R.shift();
      else if (Date.now() - x.t > 30e3) FILE_R.shift();
      else if (!OCC && !d.querySelector("#lettres .lt.on") && !vu(d.querySelector("#tuto"))) { tR = Date.now(); FILE_R.shift(); seul(async () => { const ici = () => F.contentDocument === d && vu(d.querySelector("#jeu")); if (!await ecritMot(x.m, ici)) return; tape("Enter"); const a = coursRonde(F.contentWindow), fini = !a;
        if (fini || a.hist.includes(x.m) || (a.bonus || []).includes(x.m)) marque([[x.l, x.n]], x.b ? 1 : 3, x.n + " a trouvé " + x.m + (x.b ? " (bonus) !" : " !")); })(); }
    }
    if ((change || pil) && !tInfo) ligne(); else if (!tInfo && JEU.joue) ligne();
  }

  // ---------- journal du live : pour analyser après coup ; aucun pseudo, seulement « spectateur 12 » ----------
  // Gardé dans ce navigateur, rien n'est envoyé. Fichier CSV téléchargé à la fin du live, avec !fin, ou à l'ouverture suivante.
  const KJ = "mp-live-journal"; let JO = null, NUM = new Map(), sale = false;
  const heure = t => new Date(t).toLocaleTimeString("fr-FR");
  function ouvreJournal() {
    if (!TIKTOK && !DEMO && !CHAINE) return; const a = lit(KJ, null);
    if (a && a.l && Date.now() - a.maj < 45 * 60e3 && !a.fait) JO = a; else { if (a && a.l) garde(a); if (a && a.l && a.l.length > 3 && !a.fait) telecharge(a); JO = { t0: Date.now(), maj: Date.now(), nv: 0, l: [], m: {} }; }
    setInterval(() => { if (sale) { sale = false; JO.maj = Date.now(); ecrit(KJ, JO); } }, 4000); addEventListener("pagehide", () => { if (sale) ecrit(KJ, JO); });
  }
  // 26/12 : résumé de chaque live gardé pour le suivi (/live-suivi), et état de la liaison avec TikFinity
  function garde(a) { const b = window.LIVE_BILAN && LIVE_BILAN(a); if (!b || b.min < 3) return; delete b.T; const l = lit("mp-live-bilans", []).filter(x => Math.abs(x.t0 - b.t0) > 10 * 60e3); l.push(b); l.sort((x, y) => x.t0 - y.t0); ecrit("mp-live-bilans", l.slice(-40)); }
  let RELIE = false, RELIETW = false; setInterval(() => { if (!JO) return; ecrit("mp-live-lien", { t: Date.now(), ok: RELIE, tw: RELIETW, jeu: JEU.id }); if (RELIE) compteEv("vu", 1, true); }, 5000); setInterval(() => { if (JO) garde(JO); }, 60e3);
  function note1(login, t) {
    if (!JO || JO.l.length >= 8000) return; if (!NUM.has(login)) { NUM.set(login, login === CHAINE ? 0 : ++JO.nv); if (login !== CHAINE) habitue(login); }
    JO.l.push([Date.now(), JEU.id, NUM.get(login), t.replace(/@\S+/g, "@…").slice(0, 160), ...(login.startsWith("tw:") ? ["Twitch"] : [])]); sale = true;
  }
  // 30/12 (Juvenal : loi de Pareto) : combien de spectateurs qui écrivent étaient déjà venus à un live d'avant ? Une empreinte du pseudo (pas le pseudo), dans ce navigateur
  let VENUS = null; const KV = "mp-live-venus";
  function habitue(login) {
    VENUS = VENUS || lit(KV, {}); let h = 2166136261; for (const c of "motipop:" + login) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0; const k = h.toString(36), v = VENUS[k];
    if (v && v[1] === JO.t0) return; if (v) JO.hab = (JO.hab || 0) + 1; VENUS[k] = [v ? v[0] + 1 : 1, JO.t0]; const K = Object.keys(VENUS); if (K.length > 6000) K.sort((a, b) => VENUS[a][1] - VENUS[b][1]).slice(0, 1000).forEach(x => delete VENUS[x]); ecrit(KV, VENUS);
  }
  function compteEv(k, n, max) { if (!JO) return; const t = Math.floor(Date.now() / 60e3), m = JO.m[t] = JO.m[t] || { j: JEU.id }; m[k] = max ? Math.max(m[k] || 0, n) : (m[k] || 0) + n; sale = true; }
  function telecharge(a) {
    const c = x => { let s = String(x == null ? "" : x).replace(/[\r\n]+/g, " "); if (/^[=+\-@]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; }, L = [["heure", "type", "jeu", "spectateur", "message", "nombre", "chat"]], NOM = { arr: "arrivées", like: "j'aime", abo: "abonnements", part: "partages", cad: "cadeaux", spec: "spectateurs (max)" };
    a.l.forEach(e => L.push([heure(e[0]), "commentaire", e[1], e[2] || "moi", e[3], "", e[4] || (TIKTOK ? "TikTok" : "")])); Object.entries(a.m).forEach(([t, m]) => { for (const k in NOM) if (m[k]) L.push([heure(t * 60e3), NOM[k], m.j, "", "", m[k]]); });
    const j = new Date(a.t0), p = n => String(n).padStart(2, "0"), u = URL.createObjectURL(new Blob(["\ufeff" + L.map(x => x.map(c).join(";")).join("\r\n")], { type: "text/csv" })), l = document.createElement("a");
    l.href = u; l.download = "commentaires-live-" + j.getFullYear() + "-" + p(j.getMonth() + 1) + "-" + p(j.getDate()) + "-" + p(j.getHours()) + "h" + p(j.getMinutes()) + ".csv"; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 9000);
  }
  function sauve() { if (!JO || !JO.l.length) return; telecharge(JO); garde(JO); JO.maj = Date.now(); ecrit(KJ, JO); if (MINI) flash("Merci à tous !"); }
  const P = new Map(); let LONG = 0, tRes = 0;   // login → { m, n (nom), t }
  const GARDE = 120e3;
  function propose(login, nom, t) {
    let m = norm(t.split(/\s+/)[0]);
    if (MINI && JEU.ok) { m = t.split(/[\s,.;!?]+/).slice(0, 8).map(norm).find(x => x.length >= 3 && x.length <= 25 && JEU.ok(x)) || ""; if (!m) return; }
    if (m.length < 3 || m.length > (JEU.ok ? 25 : 12) || (!JEU.ok && LONG && m.length !== LONG) || !poli(m)) return;
    if (MINI && JEU.trouve) JEU.trouve(m, login, nom);
    const av = P.get(login); if (av && av.m === m) return; const tete = (compte()[0] || {}).m;
    P.set(login, { m, n: nom, t: Date.now() }); DER = { m, n: nom }; peintProps(); if (MINI && !tInfo) ligne(null, true); const neuf = (compte()[0] || {}).m;
    if (neuf !== tete && compte().length > 1) montee(); else bulleSon();   // 12/12 (Juvenal) : deux petits effets en plus, discrets
  }
  function compte() {
    const now = Date.now(), c = new Map();
    for (const [k, v] of P) { if (now - v.t > GARDE) { P.delete(k); continue; } const o = c.get(v.m) || { m: v.m, nb: 0, t: v.t, n: v.n }; o.nb++; if (v.t < o.t) { o.t = v.t; o.n = v.n; } c.set(v.m, o); }
    return [...c.values()].sort((a, b) => b.nb - a.nb || a.t - b.t);
  }
  function peintProps(bonMot) {
    if (MINI && !tInfo) ligne();
    const l = compte(), top = l.slice(0, VERT ? 3 : 5), max = top.length ? top[0].nb : 1, ol = $("props");
    $("filtre").hidden = !LONG; $("filtre").textContent = "Mots de " + LONG + " lettres";
    $("propVide").hidden = top.length > 0; ol.textContent = "";
    for (const o of top) { const li = document.createElement("li"), i = document.createElement("i"), st = document.createElement("strong"), sm = document.createElement("small"), em = document.createElement("em");
      i.style.width = Math.round(100 * o.nb / max) + "%"; st.textContent = o.m; sm.textContent = "par " + o.n; em.textContent = "×" + o.nb;
      li.append(i, st, sm, em); if (o.m === bonMot) li.className = "bon"; ol.appendChild(li); }
  }
  function bon(m) {
    if (!m) return; const qui = [...P.entries()].filter(([, v]) => v.m === m).sort((a, b) => a[1].t - b[1].t);
    peintProps(m); clearTimeout(tRes);
    if (!qui.length) { $("res2").textContent = m + " : personne ne l'avait proposé."; $("res2").className = "res rate"; }
    else { qui.forEach(([k, v], i) => ajoute({ l: k, n: v.n }, i === 0 ? 3 : 1)); if (MINI) { OBJ++; ecrit(KS + "-o", OBJ); peintPodium(); } $("res2").textContent = "Bien vu " + qui[0][1].n + (qui.length > 1 ? " et " + (qui.length - 1) + " autre" + (qui.length > 2 ? "s" : "") : "") + " !"; $("res2").className = "res"; confettis(); son(true); }
    if (MINI) { tInfo = 1; ligne($("res2").textContent, true); }
    tRes = setTimeout(() => { $("res2").textContent = ""; tInfo = 0; P.clear(); DER = null; peintProps(); }, 5000);
  }
  setInterval(() => { if (AIDE && P.size) peintProps(); }, 5000);   // les propositions trop vieilles s'en vont

  // ---------- chat Twitch : connexion anonyme en lecture seule ----------
  let delai = 2000;
  const etat = ok => { RELIE = ok; $("etat").className = $("etat2").className = $("etat3").className = "etat" + (ok ? " ok" : ""); };
  const locale = u => /^wss?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(u || "");
  const TWURL = locale(Q.get("wst")) ? Q.get("wst") : "wss://irc-ws.chat.twitch.tv:443";   // &wst= : faux chat, pour les tests
  // enPlus : lu à côté de TikTok ; il a son propre état, et ses pseudos sont marqués pour ne pas se mélanger à ceux de TikTok
  function connecte(chaine, enPlus) {
    let ws, att = 2000; const voit = ok => { if (enPlus) RELIETW = ok; else etat(ok); };
    (function ouvre() {
      const encore = () => { setTimeout(ouvre, att); att = Math.min(30000, att * 2); };
      try { ws = new WebSocket(TWURL); } catch (e) { return encore(); }
      const w = ws;
      w.onopen = () => { w.send("CAP REQ :twitch.tv/tags"); w.send("PASS SCHMOOPIIE"); w.send("NICK justinfan" + (10000 + Math.floor(Math.random() * 80000))); w.send("JOIN #" + chaine); };
      w.onmessage = e => {
        for (const ligne of String(e.data).split("\r\n")) {
          if (!ligne) continue;
          if (ligne.startsWith("PING")) { w.send("PONG :tmi.twitch.tv"); continue; }
          if (/^\S+ 366 /.test(ligne)) { voit(true); att = 2000; continue; }   // salon du chat rejoint
          const m = ligne.match(/^(?:@(\S+) )?:(\w+)!\S+ PRIVMSG #\w+ :(.*)$/); if (!m) continue;
          const tags = {}; (m[1] || "").split(";").forEach(x => { const i = x.indexOf("="); if (i > 0) tags[x.slice(0, i)] = x.slice(i + 1); });
          const badges = tags.badges || "", chef = /(^|,)(broadcaster|moderator)\//.test(badges) || m[2] === chaine;
          message(m[2] === chaine ? CHAINE : enPlus ? "tw:" + m[2] : m[2], (tags["display-name"] || "").replace(/\\s/g, " ") || m[2], m[3], chef);
        }
      };
      w.onclose = () => { voit(false); encore(); };
    })();
  }

  // ---------- chat TikTok : lu par « Chat du live » (lancé par Lancer le live.bat, ?ws=ws://localhost:21214/), ou par TikFinity sans ?ws ----------
  // Format reçu : { event: "chat", data: { uniqueId, nickname, comment, isModerator, userBadges } } (même format que TikTok-Live-Connector).
  const WSURL = locale(Q.get("ws")) ? Q.get("ws") : "ws://localhost:21213/";
  function connecteTikTok() {
    let ws; try { ws = new WebSocket(WSURL); } catch (e) { return setTimeout(connecteTikTok, delai); }
    ws.onopen = () => { etat(true); delai = 2000; };
    ws.onmessage = e => {
      let o; try { o = JSON.parse(e.data); } catch (x) { return; }
      const ev = String(o.event || o.type || "").toLowerCase(), d = o.data || {}, u = d.user || d;
      if (ev === "like") compteEv("like", Number(d.likeCount) || 1); else if (ev === "member") compteEv("arr", 1); else if (ev === "follow") compteEv("abo", 1); else if (ev === "share") compteEv("part", 1); else if (ev === "gift") compteEv("cad", 1); else if (ev === "roomuser") compteEv("spec", Number(d.viewerCount) || 0, true);
      else if (ev === "streamend") { sauve(); if (JO) { garde(JO); JO.fait = 1; ecrit(KJ, JO); } if (TOP && TOP.mots) { TOP.fini = Date.now(); ecrit(KPO, TOP); } }
      if (ev !== "chat" && ev !== "comment") return;
      const login = String(u.uniqueId || u.unique_id || "").toLowerCase(); if (!login) return;
      const badges = JSON.stringify(u.userBadges || d.userBadges || []).toLowerCase();
      const chef = login === TIKTOK || !!(u.isModerator || d.isModerator) || badges.indexOf("moderator") >= 0;
      message(login, u.nickname || login, d.comment || "", chef);
    };
    ws.onclose = () => { etat(false); setTimeout(connecteTikTok, 3000); };
  }

  // ---------- démo : de faux spectateurs, pour placer l'overlay dans OBS ----------
  function demo() {
    const noms = ["LunaMots", "Kev_59", "MamieRose", "Tchoupi38", "ZeldaFan", "Nono_Bzh", "PtitLouis", "Sarah_Lyon"];
    const faux = ["MAISON", "ARBRE", "CHAT", "VOITURE", "BATEAU", "JARDIN", "ORANGE"];
    etat(true);
    (function boucle() {
      setTimeout(() => { if (AIDE) { const n = noms[Math.floor(Math.random() * noms.length)]; message(n.toLowerCase(), n, faux[Math.floor(Math.random() * 4)].toLowerCase(), false); }
        else if (R && !R.fini && !PAUSE) { const n = noms[Math.floor(Math.random() * noms.length)];
        message(n.toLowerCase(), n, Math.random() < .08 + R.n * .1 ? R.m.toLowerCase() : faux[Math.floor(Math.random() * faux.length)], false); }
        boucle(); }, 2500 + Math.random() * 3000);
    })();
  }

  // ---------- 12/12 (Juvenal : « un petit son cool pour attirer des gens ») : chaque nouveau du chat est salué à l'écran ----------
  const SALUES = new Set(), FILE = []; let salueEnCours = false;
  function salut(nom) { FILE.push(nom); if (!salueEnCours) suivant(); }
  function suivant() {
    const nom = FILE.shift(); if (!nom) { salueEnCours = false; return; } salueEnCours = true;
    const d = document.createElement("div"), b = document.createElement("b"), sp = document.createElement("span");
    d.className = "salut"; b.textContent = "M"; sp.textContent = "Bienvenue " + nom + " !"; d.append(b, sp); document.body.appendChild(d); carillon();
    setTimeout(() => { d.remove(); suivant(); }, FILE.length > 3 ? 1800 : 4300);
  }
  function carillon() {
    if (!SON) return; try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); const t = AC.currentTime;
      [[784, 0], [1175, .09], [1568, .18], [2349, .3]].forEach(([f, d]) => { const o = AC.createOscillator(), g = AC.createGain(); o.type = "sine"; o.frequency.value = f;
        g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime(.12, t + d + .015); g.gain.exponentialRampToValueAtTime(.001, t + d + .7);
        o.connect(g).connect(AC.destination); o.start(t + d); o.stop(t + d + .75); }); } catch (e) {}
  }

  // un mot arrive : petite goutte douce (pas plus d'une toutes les 0,35 s) ; un mot prend la tête : petite montée légère
  let derBulle = 0;
  function note(f, d, v, type, f2) {
    try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); const t = AC.currentTime + d, o = AC.createOscillator(), g = AC.createGain(); o.type = type || "sine";
      o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + .12); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .01); g.gain.exponentialRampToValueAtTime(.001, t + .28);
      o.connect(g).connect(AC.destination); o.start(t); o.stop(t + .3); } catch (e) {}
  }
  function bulleSon() { if (!SON) return; const n = performance.now(); if (n - derBulle < 350) return; derBulle = n; note(700 + Math.random() * 120, 0, .045, "sine", 1100); }
  function montee() { if (!SON) return; [523.25, 659.25, 783.99].forEach((f, i) => note(f, i * .06, .055, "triangle")); }

  // ---------- fête ----------
  function confettis() {
    const j = $(MINI ? "ligne" : AIDE ? "prop" : "jeu").getBoundingClientRect(), coul = ["#ffd23f", "#2ec4b6", "#ffa94d", "#fff3df", "#b388ff"];
    for (let i = 0; i < 46; i++) { const d = document.createElement("i"); d.className = "conf";
      d.style.left = (j.left + Math.random() * j.width) + "px"; d.style.top = (j.top + 40 + Math.random() * 60) + "px"; d.style.background = coul[i % coul.length];
      d.style.setProperty("--dx", (Math.random() * 160 - 80) + "px"); d.style.setProperty("--r", (Math.random() * 720 - 360) + "deg"); d.style.animationDelay = (Math.random() * .25) + "s";
      document.body.appendChild(d); setTimeout(() => d.remove(), 2200); }
  }
  let AC = null;
  function son(bon) {
    if (!SON) return; try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); const t = AC.currentTime;
      (bon ? [660, 880, 1320] : [330, 262]).forEach((f, i) => { const o = AC.createOscillator(), g = AC.createGain(); o.type = "sine"; o.frequency.value = f;
        g.gain.setValueAtTime(0, t + i * .11); g.gain.linearRampToValueAtTime(.18, t + i * .11 + .02); g.gain.exponentialRampToValueAtTime(.001, t + i * .11 + .35);
        o.connect(g).connect(AC.destination); o.start(t + i * .11); o.stop(t + i * .11 + .4); }); } catch (e) {}
  }

  if (!DEMO) ouvreJournal();
  classement(); if (MINI) peintPodium(); if (MINI || MUET) setInterval(suitJeu, 400); if (AIDE) peintProps(); else tour();
  if (DEMO) demo(); else if (TIKTOK) { connecteTikTok(); if (TWITCH) connecte(TWITCH, true); } else connecte(CHAINE);
  window.__live = { message, commande, etat: () => R, props: () => compte(), jeu: () => JEU, journal: () => JO, sauve, compteEv, points: () => SC };   // pour les tests
})();
