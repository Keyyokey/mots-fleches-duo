// 12/12 (Juvenal : « un setup pour faire des lives de Motipop sur Twitch ») — overlay pour OBS : « Le mot du chat ».
// Le chat Twitch est lu en lecture seule (connexion anonyme, aucune clé ni compte nécessaire). Une définition s'affiche,
// une lettre se dévoile toutes les PAS secondes ; le premier spectateur qui écrit le mot dans le chat gagne les points.
// Commandes réservées à la chaîne et à ses modérateurs : !pause, !reprise, !passe, !mot, !raz, !niveau facile|normal|difficile.
// Adresse : /live?chaine=pseudo [&salon=CODE] [&niv=normal] [&pas=12] [&son=0] — /live?demo=1&fond=1 pour essayer sans live.
// Mode par défaut (12/12, Juvenal : « le chat fait une devinette, moi du Mot libre : pas cohérent ; il faut me remonter les choses
// les plus proposées ») : « Le chat m'aide ». Chaque spectateur propose un mot (sa dernière proposition compte, gardée 2 min),
// l'overlay montre les 5 mots les plus proposés. Commandes : !lettres 5 (seulement les mots de 5 lettres), !lettres (tous),
// !bon MOT (points à ceux qui l'ont proposé, le 1er en gagne 3, les autres 1), !vide (efface les propositions).
// La devinette reste disponible avec &mode=devinette.
(function () {
  "use strict";
  const $ = s => document.getElementById(s);
  const Q = new URLSearchParams(location.search);
  // 19/12 : ?tiktok=pseudo → chat TikTok lu par TikFinity (API WebSocket locale, ws://localhost:21213), page verticale avec le jeu dedans
  const TIKTOK = (Q.get("tiktok") || "").toLowerCase().replace(/^@/, "").replace(/[^a-z0-9._]/g, "").slice(0, 30);
  const CHAINE = TIKTOK || (Q.get("chaine") || "").toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 25);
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
  const CHAT = !VERT || Q.get("jeu") === "0" || Q.get("chat") === "1" || !AIDE, MINI = !CHAT && Q.get("chat") !== "0";
  if (CHAT) $(AIDE ? "prop" : "jeu").hidden = $("top").hidden = false; else document.body.classList.add("sanschat");
  if (MINI) { document.body.classList.add("mini"); $("ligne").hidden = false; }
  $("bandeau").hidden = false;
  // 24/12 : &code=… → le code d'accès du salon (6 signes) à côté de son nom : il faut les deux pour entrer
  const CODE = (Q.get("code") || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  if (SALON) { const s = $("sous"), gras = t => { const b = document.createElement("b"); b.textContent = t; return b; }; s.replaceChildren(...(CODE ? ["Salon ", gras(SALON), " · Code ", gras(CODE)] : ["Rejoins mon salon : ", gras(SALON)])); if (CODE) $("bandeau").classList.add("code"); }
  if (!CHAT && !MINI) return;   // chat non affiché : on ne le lit pas non plus (ni sons, ni messages de bienvenue)

  const lit = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const ecrit = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const norm = s => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/Œ/g, "OE").replace(/Æ/g, "AE").replace(/[^A-Z]/g, "");
  const M = window.MG_MOTS || {};
  function mots(n) { const out = []; for (const e of M[n] || []) { const p = e.split("|"), m = norm(p[0]); if (m.length >= 4 && m.length <= 11 && p[1]) out.push({ m, def: p[1].replace(/\.$/, "") }); } return out; }

  // ---------- scores (gardés par OBS d'un live à l'autre ; !raz pour repartir de zéro) ----------
  const KS = "mp-live-sc-" + (CHAINE || "demo"); let SC = lit(KS, {});
  function ajoute(qui, p) { const o = SC[qui.l] || { n: qui.n, p: 0 }; o.n = qui.n; o.p += p; SC[qui.l] = o; ecrit(KS, SC); classement(qui.l); }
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
    if (AIDE) { if (c === "lettres") { LONG = Math.min(12, Math.max(0, parseInt(a[1], 10) || 0)); P.clear(); peintProps(); } else if (c === "vide") { P.clear(); peintProps(); } else if (c === "bon") bon(norm(a[1] || "")); else if (c === "raz") { SC = {}; ecrit(KS, SC); classement(); } return; }
    if (c === "pause" && !PAUSE) { PAUSE = Date.now(); $("res").textContent = "Pause"; }
    else if (c === "reprise" && PAUSE) { if (R && !R.fini) { R.t0 += Date.now() - PAUSE; $("res").textContent = ""; PAUSE = 0; } else { PAUSE = 0; tour(); } }
    else if (c === "passe") { if (R && !R.fini) fin(null); }
    else if (c === "mot") { PAUSE = 0; tour(); }
    else if (c === "raz") { SC = {}; ecrit(KS, SC); classement(); }
    else if (c === "niveau" && NIVS.includes(a[1])) { NIV = a[1]; }
  }
  function message(login, nom, texte, chef) {
    const t = String(texte).trim(); if (!t) return;
    if (!poli(nom || login, true)) nom = "un joueur";
    if (!MINI && login !== CHAINE && !SALUES.has(login)) { SALUES.add(login); salut(nom || login); }
    if (t[0] === "!") { if (chef) commande(t.slice(1).toLowerCase().split(/\s+/)); return; }
    if (AIDE) return propose(login, nom || login, t);
    if (!R || R.fini || PAUSE) return;
    if (norm(t) === R.m || t.split(/\s+/).slice(0, 5).some(x => norm(x) === R.m)) fin({ l: login, n: nom || login });
  }


  // ---------- le chat m'aide : les mots les plus proposés ----------
  // la ligne unique : le dernier mot écrit avec le pseudo de son auteur, puis le mot le plus proposé
  let DER = null, tInfo = 0;
  function ligne(info, neuf) {
    const q = $("lQui"), d = $("lMot"), t = $("lTete"), c = compte(); $("lApp").textContent = LONG ? "Écris un mot de " + LONG + " lettres" : "Écris un mot !";
    const der = DER && c.some(o => o.m === DER.m) ? DER : null; $("ligne").classList.toggle("info", !!info);
    d.textContent = info || (der ? der.m : ""); q.textContent = info ? "" : der ? der.n : "Ton pseudo s'affichera ici"; const o = c[0]; t.hidden = !!info || !o || o.nb < 2; if (o) { $("lTm").textContent = o.m; $("lTn").textContent = "×" + o.nb; }
    if (neuf) { const b = $("lNeuf"); b.classList.remove("neuf"); void b.offsetWidth; b.classList.add("neuf"); }
  }
  const P = new Map(); let LONG = 0, tRes = 0;   // login → { m, n (nom), t }
  const GARDE = 120e3;
  function propose(login, nom, t) {
    const m = norm(t.split(/\s+/)[0]); if (m.length < 3 || m.length > 12 || (LONG && m.length !== LONG) || !poli(m)) return;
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
    else { qui.forEach(([k, v], i) => ajoute({ l: k, n: v.n }, i === 0 ? 3 : 1)); $("res2").textContent = "Bien vu " + qui[0][1].n + (qui.length > 1 ? " et " + (qui.length - 1) + " autre" + (qui.length > 2 ? "s" : "") : "") + " !"; $("res2").className = "res"; confettis(); son(true); }
    if (MINI) { tInfo = 1; ligne($("res2").textContent, true); }
    tRes = setTimeout(() => { $("res2").textContent = ""; tInfo = 0; P.clear(); DER = null; peintProps(); }, 5000);
  }
  setInterval(() => { if (AIDE && P.size) peintProps(); }, 5000);   // les propositions trop vieilles s'en vont

  // ---------- chat Twitch : connexion anonyme en lecture seule ----------
  let delai = 2000;
  const etat = ok => { $("etat").className = $("etat2").className = $("etat3").className = "etat" + (ok ? " ok" : ""); };
  function connecte() {
    let ws; try { ws = new WebSocket("wss://irc-ws.chat.twitch.tv:443"); } catch (e) { return setTimeout(connecte, delai); }
    ws.onopen = () => { ws.send("CAP REQ :twitch.tv/tags"); ws.send("PASS SCHMOOPIIE"); ws.send("NICK justinfan" + (10000 + Math.floor(Math.random() * 80000))); ws.send("JOIN #" + CHAINE); };
    ws.onmessage = e => {
      for (const ligne of String(e.data).split("\r\n")) {
        if (!ligne) continue;
        if (ligne.startsWith("PING")) { ws.send("PONG :tmi.twitch.tv"); continue; }
        if (/ 366 /.test(ligne)) { etat(true); delai = 2000; continue; }   // salon du chat rejoint
        const m = ligne.match(/^(?:@(\S+) )?:(\w+)!\S+ PRIVMSG #\w+ :(.*)$/); if (!m) continue;
        const tags = {}; (m[1] || "").split(";").forEach(x => { const i = x.indexOf("="); if (i > 0) tags[x.slice(0, i)] = x.slice(i + 1); });
        const badges = tags.badges || "", chef = /(^|,)(broadcaster|moderator)\//.test(badges) || m[2] === CHAINE;
        message(m[2], (tags["display-name"] || "").replace(/\\s/g, " ") || m[2], m[3], chef);
      }
    };
    ws.onclose = () => { etat(false); setTimeout(connecte, delai); delai = Math.min(30000, delai * 2); };
  }


  // ---------- chat TikTok : TikFinity (gratuit, Windows) doit être ouvert et connecté au pseudo ----------
  // Format reçu : { event: "chat", data: { uniqueId, nickname, comment, isModerator, userBadges } } (même format que TikTok-Live-Connector).
  const WSURL = /^wss?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(Q.get("ws") || "") ? Q.get("ws") : "ws://localhost:21213/";
  function connecteTikTok() {
    let ws; try { ws = new WebSocket(WSURL); } catch (e) { return setTimeout(connecteTikTok, delai); }
    ws.onopen = () => { etat(true); delai = 2000; };
    ws.onmessage = e => {
      let o; try { o = JSON.parse(e.data); } catch (x) { return; }
      const ev = String(o.event || o.type || "").toLowerCase(), d = o.data || {}, u = d.user || d;
      if (ev !== "chat" && ev !== "comment") return;
      const login = String(u.uniqueId || u.unique_id || "").toLowerCase(); if (!login) return;
      const badges = JSON.stringify(u.userBadges || d.userBadges || []).toLowerCase();
      const chef = login === TIKTOK || !!(u.isModerator || d.isModerator) || badges.indexOf("moderator") >= 0;
      message(login, u.nickname || login, d.comment || "", chef);
    };
    ws.onclose = () => { etat(false); setTimeout(connecteTikTok, delai); delai = Math.min(30000, delai * 2); };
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

  classement(); if (AIDE) peintProps(); else tour();
  if (DEMO) demo(); else if (TIKTOK) connecteTikTok(); else connecte();
  window.__live = { message, commande, etat: () => R, props: () => compte() };   // pour les tests
})();
