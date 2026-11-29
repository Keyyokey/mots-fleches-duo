/* Motipop — l'appli (Play Store), 29/11/2026. Même design que l'appli Reddit.
   Accueil : champion du moment, ta place au classement, les 5 jeux. Classement, profil (pseudo + skins offerts), règles.
   Mot libre « Jusqu'où iras-tu ? » est joué ici (solo et course à deux) ; les autres jeux s'ouvrent dans leur page,
   en mode appli (le retour ramène ici). */
(function () {
  "use strict";
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const N = " ";
  const pts = n => (Math.round(n * 10) / 10).toLocaleString("fr-FR") + N + "pt" + (Math.abs(n) >= 2 ? "s" : "");
  const LS = { get: k => { try { return localStorage.getItem(k) } catch (e) { return null } }, set: (k, v) => { try { localStorage.setItem(k, v) } catch (e) {} }, del: k => { try { localStorage.removeItem(k) } catch (e) {} } };
  let ME = null; try { ME = JSON.parse(LS.get("fl-me") || "null"); } catch (e) {} if (ME && !(ME.name && ME.token)) ME = null;
  // salon : /CODE (5 caractères) ; les jeux s'ouvrent alors dans le salon
  let SALON = new URLSearchParams(location.search).get("salon") || LS.get("mp-appli-salon") || "";
  if (!/^[A-Za-z0-9]{5}$/.test(SALON)) SALON = ""; else LS.set("mp-appli-salon", SALON);

  async function api(route, body) {
    let r; try { r = await fetch("/api/p/" + route, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(Object.assign(ME ? { name: ME.name, token: ME.token } : {}, body || {})) }); }
    catch (e) { throw new Error("Pas de connexion. Réessaie dans un instant."); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.msg || j.detail || j.error || "Petit souci. Réessaie."); e.status = r.status; e.field = j.field; throw e; }
    return j;
  }
  function bulle(t, d) { let e = $("#toast"); if (!e) { e = document.createElement("div"); e.id = "toast"; e.setAttribute("role", "status"); document.body.appendChild(e); } e.textContent = t; e.classList.remove("on"); void e.offsetWidth; e.classList.add("on"); clearTimeout(bulle.t); bulle.t = setTimeout(() => e.classList.remove("on"), d || 2800); }

  // ---------- sons (comme l'appli Reddit) ----------
  let AC = null; const coupe = () => LS.get("fl-sound") === "off";
  function ton(f, d, type, vol, apres) { if (coupe()) return; try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === "suspended") AC.resume(); const t = AC.currentTime + (apres || 0), o = AC.createOscillator(), g = AC.createGain(); o.type = type || "sine"; o.frequency.setValueAtTime(f, t); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol || .12, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + (d || .15)); o.connect(g).connect(AC.destination); o.start(t); o.stop(t + (d || .15) + .03); } catch (e) {} }
  const SONS = { pop: k => ton(520 + k * 90, .12, "triangle", .1), retour: () => ton(420, .08, "triangle", .06), touche: () => ton(1180, .05, "triangle", .05),
    ok: () => [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => { ton(f, .5, "sine", .12, i * .08) }), faux: () => { ton(233, .16, "triangle", .1); ton(220, .2, "triangle", .1, .09) },
    perdu: () => [659.25, 587.33, 523.25, 392].forEach((f, i) => { ton(f, .6, "triangle", .09, i * .14) }) };
  function confettis(n) { if (matchMedia("(prefers-reduced-motion: reduce)").matches) return; const cols = ["#ffd23f", "#2ec4b6", "#ff6b6b", "#8b5cf6", "#fff3df"];
    for (let i = 0; i < (n || 60); i++) { const s = document.createElement("i"); s.className = "cf"; s.style.background = cols[i % 5]; s.style.left = Math.random() * 100 + "vw"; document.body.appendChild(s);
      s.animate([{ transform: "translate(0,-20px) rotate(0)" }, { transform: "translate(" + ((Math.random() - .5) * 200) + "px," + (innerHeight + 40) + "px) rotate(" + Math.random() * 720 + "deg)" }], { duration: 1600 + Math.random() * 1400, easing: "cubic-bezier(.2,.6,.4,1)", delay: Math.random() * 300 }).onfinish = () => s.remove(); } }

  // ---------- skins ----------
  const SK = window.SKINS || { LIST: [], BY: {} };
  const skinImg = id => { const o = SK.BY && SK.BY[id]; return o ? "/d/skins/" + o.file : ""; };
  function avatar(el, nom, skin) { const src = skinImg(skin); el.innerHTML = src ? '<img src="' + src + '" alt="">' : esc((nom || "?").slice(0, 1)); }

  // ---------- navigation ----------
  const VUES = ["accueil", "classement", "profil", "regles", "ml"];
  function montre(v, push) {
    if (!VUES.includes(v)) v = "accueil";
    VUES.forEach(x => { $("#v-" + x).hidden = x !== v; });
    $$("#nav button").forEach(b => b.classList.toggle("on", b.dataset.v === v));
    $("#nav").hidden = v === "ml"; $(".barre-h").hidden = v === "ml";
    if (push !== false && location.hash !== "#" + v) history.pushState(null, "", "#" + v);
    scrollTo(0, 0);
    if (v === "accueil") chargeAccueil(); if (v === "classement") chargeClassement(); if (v === "profil") chargeProfil();
  }
  $$("#nav button").forEach(b => b.onclick = () => montre(b.dataset.v));
  $("#moi").onclick = () => montre("profil");
  addEventListener("popstate", () => { const h = location.hash.slice(1); if (h.startsWith("course/")) return ouvreCourse(h.slice(7)); if (VUES.includes(h) && h !== "ml") montre(h, false); else if (!h) montre("accueil", false); });

  // ---------- en-tête : mon pseudo ----------
  let moiSkin = "";
  function peintMoi() { $("#moiNom").textContent = ME ? ME.name : "Mon pseudo"; if (ME) avatar($("#moiAv"), ME.name, moiSkin); else $("#moiAv").innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="12" cy="8" r="4" fill="currentColor"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" fill="currentColor"/></svg>'; }
  async function chargeMoi() { if (!ME) { peintMoi(); return; } try { const r = await api("me"); moiSkin = r.skin || ""; } catch (e) { if (e.status === 401 || e.status === 403) { ME = null; LS.del("fl-me"); } } peintMoi(); }

  // ---------- accueil ----------
  const JEUX = [
    { id: "md", nom: "Mot du jour", c: "#ff6b6b", txt: "Un mot de 6 lettres, le même pour tous", url: "/motdujour", badge: "Chaque jour", large: true, scene: () => '<div class="rangee"><span class="tuile v">M</span><span class="tuile">O</span><span class="tuile j">T</span><span class="tuile v">I</span><span class="tuile">P</span><span class="tuile v">O</span></div>' },
    { id: "ml", nom: "Mot libre", c: "#ff6b6b", txt: "De 4 à 9 lettres : jusqu'où iras-tu" + N + "?", badge: "Solo · Course", ml: true, scene: () => '<div class="rangee"><span class="tuile v">J</span><span class="tuile">E</span><span class="tuile v">U</span></div>' },
    { id: "mg", nom: "Magnético", c: "#8b5cf6", txt: "Attrape les syllabes dans l'ordre", url: "/magnetico", badge: "Solo · Multi", scene: () => '<span class="bul c0" style="left:10%;top:42%">MA</span><span class="bul c1" style="left:40%;top:30%;animation-delay:.6s">GNÉ</span><span class="bul c2" style="left:68%;top:46%;animation-delay:1.2s">TI</span>' },
    { id: "tm", nom: "Tranche-mots", c: "#ffa94d", txt: "Tranche les syllabes au vol pour écrire le mot", url: "/tranche", act: true, badge: "Action · Nouveau", scene: () => '<span class="bul c0" style="left:8%;top:52%">TRAN</span><span class="bul c1" style="left:60%;top:44%;animation-delay:.7s">CHE</span><i class="lame" aria-hidden="true"></i>' },
    { id: "vf", nom: "Vrai ou faux", c: "#ffd23f", txt: "Bien écrit ou pas ? Réponds vite !", url: "/vraifaux", act: true, badge: "Action · Nouveau", scene: () => '<div class="rangee vf2"><span class="tuile ok2">✓</span><span class="tuile ko2">✗</span></div>' },
    { id: "sp", nom: "Serpent des mots", c: "#8cc63f", txt: "Mange les lettres dans l'ordre, seul ou en duel", url: "/serpent", act: true, badge: "Action · Duel", scene: () => '<div class="serp" aria-hidden="true"><i></i><i></i><i></i><i></i><b>S</b><span class="lt">E</span><span class="lt l2">R</span></div>' },
    { id: "fl", nom: "Mots fléchés", c: "#2ec4b6", txt: "Des grilles à remplir, seul ou à plusieurs", url: "/fleches", badge: "Solo · Multi", scene: () => '<div class="rangee"><span class="tuile">F</span><span class="tuile">L</span><span class="tuile v">È</span><span class="tuile">C</span><span class="tuile">H</span></div>' },
    { id: "mm", nom: "Mots mêlés", c: "#8cc63f", txt: "Retrouve les mots cachés dans la grille", url: "/meles", badge: "Solo · Multi", scene: () => '<div class="rangee"><span class="tuile">M</span><span class="tuile v">Ê</span><span class="tuile v">L</span><span class="tuile v">É</span><span class="tuile">S</span></div>' },
  ];
  function lien(u) { return (SALON ? "/" + SALON : "") + u + "?app=1"; }
  $("#jeux").innerHTML = JEUX.map(j => '<button class="jeu' + (j.large ? " large" : "") + '" type="button" data-j="' + j.id + '" style="--jc:' + j.c + '"><div class="sc"><span class="badge">' + esc(j.badge) + "</span>" + j.scene() + '</div><div class="tx"><b>' + esc(j.nom) + "</b><span>" + esc(j.txt) + "</span></div></button>").join("");
  $$("#jeux .jeu").forEach(b => b.onclick = () => { const j = JEUX.find(x => x.id === b.dataset.j); if (j.ml) return ouvreFen("#fenCourse"); if (NIVEAUX[j.id]) return ouvreJeu(j); if (j.act) { location.href = j.url; return; } location.href = lien(j.url); });

  async function chargeAccueil() {
    let r; try { r = await api("champ"); } catch (e) { $("#champNom").textContent = "—"; return; }
    const c = r.champion;
    if (c) { avatar($("#champAv"), c.name, c.skin); $("#champNom").textContent = c.name + (ME && c.name === ME.name ? " (toi" + N + "!)" : ""); $("#champPts").textContent = pts(c.pts) + " · " + r.joueurs + " joueurs au classement"; }
    else { $("#champNom").textContent = "Personne encore"; $("#champPts").textContent = "Joue une partie et prends la place" + N + "!"; }
    const m = r.me;
    if (!ME) { $("#placeRg").textContent = "?"; $("#placeT").textContent = "Ta place au classement"; $("#placeS").innerHTML = 'Choisis un pseudo pour entrer au classement. <button class="lien" id="vaProfil" type="button">C\'est ici</button>'; $("#vaProfil").onclick = () => montre("profil"); $("#placeJ").hidden = true; return; }
    if (!m) { $("#placeRg").textContent = "—"; $("#placeT").textContent = ME.name + ", à toi de jouer" + N + "!"; $("#placeS").textContent = "Ta première partie te fait entrer au classement."; $("#placeJ").hidden = true; return; }
    $("#placeRg").textContent = m.rank + (m.rank === 1 ? "er" : "e");
    $("#placeT").textContent = m.rank === 1 ? "Tu es le champion du moment" + N + "!" : pts(m.pts) + " au classement";
    if (r.devant) { $("#placeS").textContent = "Encore " + pts(r.ecart) + " pour dépasser " + r.devant.name; $("#placeJ").hidden = false; $("#placeJi").style.width = Math.max(4, Math.min(100, 100 * m.pts / Math.max(1, r.devant.pts))) + "%"; }
    else { $("#placeS").textContent = "Défends ta place : les autres joueurs te suivent de près."; $("#placeJ").hidden = true; }
  }

  // ---------- classement ----------
  // ---------- 29/11 : énigme du jour (la même que sur le site : une réponse par jour, verdict le lendemain, +5 pts si juste) ----------
  let ENG = LS.get("fl-mj-guest"); if (!ENG || !/^[a-z0-9]{12,24}$/.test(ENG)) { ENG = (Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2)).replace(/[^a-z0-9]/g, "").slice(0, 16); LS.set("fl-mj-guest", ENG); }
  function peintEnigme(r) {
    if (!r || !r.q) return; ENIG_N = r.n; $("#ptE").hidden = !!r.mine || LS.get("mp-enig-vu") === String(r.n); $("#enN").textContent = "n°" + N + r.n; $("#enQ").textContent = r.q;
    const m = $("#enM"); if (r.mine) { $("#enF").hidden = true; m.hidden = false; m.textContent = "Réponse notée : « " + r.mine.a + " ». Verdict demain, avec la solution."; } else { $("#enF").hidden = false; m.hidden = true; }
    const h = $("#enH"), y = r.hier;
    if (y) { h.hidden = false; h.innerHTML = "<b>Hier :</b> " + esc(y.q) + " → <b>" + esc(y.s) + "</b>" + (y.total ? "<br>" + y.ok + " bonne" + (y.ok > 1 ? "s" : "") + " réponse" + (y.ok > 1 ? "s" : "") + " sur " + y.total : "") + (y.mine ? "<br>Ta réponse « " + esc(y.mine.a) + " » : " + (y.mine.ok ? '<span class="ok">c\'était juste' + N + "!" + (y.gain ? " +" + y.gain + N + "pts" : "") + "</span>" : '<span class="ko">pas cette fois</span>') : ""); }
    else h.hidden = true;
  }
  let ENIG_N = 0;
  $("#btnE").onclick = () => { ouvreFen("#fenEnig"); if (ENIG_N) { LS.set("mp-enig-vu", String(ENIG_N)); $("#ptE").hidden = true; } chargeEnigme(); };
  $("#enX").onclick = () => fermeFens();
  const chargeEnigme = () => api("en", { guest: ENG }).then(peintEnigme).catch(() => {});
  chargeEnigme(); document.addEventListener("visibilitychange", () => { if (!document.hidden) chargeEnigme(); });
  $("#enF").onsubmit = async e => {
    e.preventDefault(); const a = $("#enI").value.trim(); if (!a) { $("#enI").focus(); return; }
    const b = $("#enF button"); b.disabled = true;
    try { peintEnigme(await api("en", { guest: ENG, op: "answer", a })); bulle("Réponse notée" + N + "!"); } catch (er) { bulle(er.message); } finally { b.disabled = false; }
  };

  // ---------- 29/11 : choix du niveau (seul) ou partie à plusieurs, avant d'ouvrir un jeu du site ----------
  const NIVEAUX = {
    mg: { cle: "magnetico", save: "fl2-solo-mg", nv: [["facile", "Facile"], ["normal", "Normal"], ["difficile", "Difficile"]], txt: "Attrape les syllabes dans l'ordre pour former les mots." },
    fl: { cle: "fleches", save: "fl2-solo-fleches", nv: [["facile", "Facile"], ["normal", "Normal"], ["difficile", "Difficile"]], txt: "Remplis la grille à l'aide des définitions.", plus: { fmt: "c" }, multi: { t: "-1" } },
    mm: { cle: "meles", save: "fl2-solo-meles", nv: [["facile", "Facile"], ["moyen", "Normal"], ["difficile", "Difficile"]], txt: "Retrouve tous les mots cachés dans la grille." },
  };
  const urlJeu = (j, q, code) => (code ? "/" + code : "") + j.url + "?" + new URLSearchParams(Object.assign({}, q, { app: "1" }));
  function partieGardee(cle) { try { const g = JSON.parse(LS.get(cle) || "null"); return !!(g && !g.done); } catch (e) { return false; } }
  function ouvreJeu(j) {
    const c = NIVEAUX[j.id], dernier = LS.get("mp-appli-niv-" + j.id) || c.nv[0][0];
    $("#fjT").textContent = j.nom; $("#fjP").textContent = c.txt;
    $("#fjReprendre").hidden = SALON ? true : !partieGardee(c.save);
    $("#fjReprendre").onclick = () => { location.href = urlJeu(j, { go: "resume" }); };
    $("#fjNiv").innerHTML = c.nv.map(([v, t]) => '<button type="button" class="btn' + (v === dernier ? " jaune" : "") + '" data-v="' + v + '">' + t + "</button>").join("");
    $$("#fjNiv button").forEach(b => b.onclick = () => { LS.set("mp-appli-niv-" + j.id, b.dataset.v); location.href = urlJeu(j, Object.assign({ go: "solo", lvl: b.dataset.v }, c.plus || {}), SALON); });
    $("#fjMulti").onclick = async () => {
      if (!ME) { fermeFens(); montre("profil"); bulle("Choisis d'abord ton pseudo pour jouer à plusieurs."); return; }
      const q = Object.assign({ go: "multi", lvl: LS.get("mp-appli-niv-" + j.id) || c.nv[0][0] }, c.plus || {}, c.multi || {});
      if (SALON) { location.href = urlJeu(j, q, SALON); return; }
      try {   // comme sur le site : on reprend le salon du joueur, sinon on le crée
        const rs = await api("salons"); const own = (rs.salons || []).filter(x => x.role === "owner");
        let pick = own.find(x => x.name === "Salon de " + ME.name) || own[0];
        if (!pick) { const r = await api("screate", { sname: "Salon de " + ME.name }); pick = r.salon; }
        location.href = urlJeu(j, q, pick.code);
      } catch (e) { bulle(e.message || "Impossible d'ouvrir le salon."); }
    };
    ouvreFen("#fenJeu");
  }
  $("#fenJeuX").onclick = () => fermeFens();

  // ---------- classement : général / semaine / aujourd'hui, ta carte, rois de la semaine ----------
  let PERIODE = "g";
  const TITRE_ROI = { motdujour: "Maître du Mot du jour", motlibre: "Roi de la course", magnetico: "Roi du Magnético", fleches: "Roi des Mots fléchés", meles: "Roi des Mots mêlés", tranche: "Roi du Tranche-mots", serpent: "Roi du Serpent", vraifaux: "Roi de l'orthographe" };
  const JEU_IC = { serpent: "🐍", tranche: "✂️", vraifaux: "✅", motdujour: "📅", motlibre: "🔤", magnetico: "🧲", fleches: "➡️", meles: "🔎", rond: "🌀", culture: "🎓", sudoku: "🔢", poker: "🃏", enigme: "❓", mot: "📅" };
  const AIDE = { g: "Tous les points depuis ton arrivée. Le premier est le champion du moment.", w: "Les points gagnés depuis lundi. Tout repart à zéro chaque lundi matin.", d: "Les points gagnés aujourd'hui. Tout repart à zéro à minuit." };
  const finSemaine = () => { const j = (8 - new Date().getDay()) % 7 || 7; return j === 1 ? "Fin de la semaine ce soir à minuit" : "Fin de la semaine dans " + j + " jours"; };
  const vignette = (skin, nom, actif, taille) => '<span class="av" style="width:' + taille + "px;height:" + taille + "px;font-size:" + Math.round(taille * 0.46) + 'px">' + (skinImg(skin) ? '<img src="' + skinImg(skin) + '" alt="">' : esc((nom || "?").slice(0, 1))) + (actif ? '<i class="enligne" title="A joué il y a moins d\'une heure"></i>' : "") + "</span>";
  const tendance = t => !t ? "" : t > 0 ? '<span class="tend up" title="Places gagnées depuis ce matin">▲' + t + "</span>" : '<span class="tend down" title="Places perdues depuis ce matin">▼' + -t + "</span>";
  function prochainePalier(n) { for (const p of [3, 7, 14, 30, 60, 100]) if (n < p) return p; return n + 50; }
  $$("#cOng button").forEach(b => b.onclick = () => { PERIODE = b.dataset.p; $$("#cOng button").forEach(x => { x.classList.toggle("on", x === b); x.setAttribute("aria-selected", x === b ? "true" : "false"); }); chargeClassement(); });
  async function chargeClassement() {
    const box = $("#clt"), per = PERIODE; $("#cAide").textContent = AIDE[per] + (per === "w" ? " " + finSemaine() + "." : "");
    let r; try { r = await api("stats", { periode: per }); } catch (e) { box.innerHTML = '<p class="vide">' + esc(e.message) + "</p>"; return; }
    if (per !== PERIODE) return;
    const J = r.jeux || {};
    const ligne = (l, rang, moi) => {
      const sous = [];
      if (l.fav && J[l.fav]) sous.push((JEU_IC[l.fav] || "★") + N + J[l.fav]);
      if (l.serie >= 2) sous.push("🔥" + N + l.serie + " j");
      return '<li class="' + (moi ? "moi" : "") + (rang <= 3 ? " r" + rang : "") + '"><span class="rg">' + rang + "</span>" + vignette(l.skin, l.name, l.actif, 38) +
        '<span class="nm"><span class="n1">' + esc(l.name) + (rang === 1 ? " 👑" : "") + (moi ? " (toi)" : "") + (per === "g" ? tendance(l.tend) : "") + '</span><span class="n2">' + esc(sous.join(" · ")) + "</span></span>" +
        '<span class="pt"><b>' + pts(l.pts) + "</b>" + (per === "g" && l.sem > 0 ? '<span class="sem">+' + Math.round(l.sem).toLocaleString("fr-FR") + N + "cette sem.</span>" : "") + "</span></li>";
    };
    let h = r.lignes.map((l, i) => ligne(l, i + 1, ME && l.name === ME.name)).join("");
    if (r.me && r.me.rank > r.lignes.length) h += '<li class="sep" aria-hidden="true">…</li>' + (r.devant ? ligne(r.devant, r.me.rank - 1, false) : "") + ligne(r.me, r.me.rank, true);
    const vide = per === "d" ? "Personne n'a encore joué aujourd'hui : prends la tête" + N + "!" : per === "w" ? "Personne n'a encore joué cette semaine : prends la tête" + N + "!" : "Le classement est vide : sois le premier" + N + "!";
    box.innerHTML = r.lignes.length ? '<ol class="clt">' + h + '</ol><p class="nb">' + r.joueurs + " joueur" + (r.joueurs > 1 ? "s" : "") + (per === "g" ? " au classement" : per === "w" ? " cette semaine" : " aujourd'hui") + ' · <i class="enligne"></i> a joué dans l\'heure</p>' : '<p class="vide">' + vide + "</p>";
    // ta carte
    const c = $("#maCarte");
    if (!ME) { c.hidden = false; c.innerHTML = '<div class="mc-l"><b>Et toi, quelle place ?</b><span>Crée ton pseudo pour entrer au classement.</span></div><button class="btn jaune" type="button" id="mcGo">Créer mon pseudo</button>'; $("#mcGo").onclick = () => montre("profil"); }
    else {
      const m = r.me, serie = m ? m.serie : 0, obj = [];
      if (m && m.rank === 1) obj.push("Tu es en tête" + N + "! Garde ta place.");
      else if (m && r.devant) obj.push("Encore " + pts(r.ecart) + " pour " + (m.rank === 2 ? "prendre la 1re place" : "dépasser " + esc(r.devant.name)));
      else obj.push(per === "g" ? "Joue une partie pour entrer au classement." : "Joue une partie pour entrer dans ce classement.");
      const pal = prochainePalier(serie); if (serie > 0) obj.push("Encore " + (pal - serie) + " jour" + (pal - serie > 1 ? "s" : "") + " pour une série de " + pal);
      const best = m && m.meilleurSem && J[m.meilleurSem] ? (JEU_IC[m.meilleurSem] || "★") + N + J[m.meilleurSem] : "—";
      c.hidden = false;
      c.innerHTML = '<div class="mc-h">' + vignette(moiSkin, ME.name, false, 52) + '<div class="mc-l"><b>' + esc(ME.name) + '</b><span>' + (m ? m.rank + (m.rank === 1 ? "re" : "e") + " place" : "Pas encore classé") + "</span></div>" + (m ? '<span class="mc-p">' + pts(m.pts) + "</span>" : "") + "</div>" +
        '<div class="mc-s"><div><b>🔥' + N + serie + "</b><span>jour" + (serie > 1 ? "s" : "") + " d'affilée</span></div><div><b>" + pts(m ? m.sem || 0 : 0) + "</b><span>cette semaine</span></div><div><b>" + best + "</b><span>ton meilleur jeu</span></div></div>" +
        '<ul class="mc-o">' + obj.map(o => "<li>🎯" + N + o + "</li>").join("") + "</ul>";
    }
    // champion de la semaine
    const cs = $("#champSem");
    if (r.champSemaine) { cs.hidden = false; cs.innerHTML = vignette(r.champSemaine.skin, r.champSemaine.name, false, 46) + '<div class="t"><small>🏆 Champion de la semaine</small><b>' + esc(r.champSemaine.name) + '</b><span>' + pts(r.champSemaine.pts) + " depuis lundi · " + finSemaine().toLowerCase() + "</span></div>"; }
    else cs.hidden = true;
    // rois de chaque jeu
    $("#roisT").hidden = !r.rois.length;
    $("#rois").innerHTML = r.rois.map(x => '<div class="roi">' + vignette(x.skin, x.name, false, 42) + '<small>' + (JEU_IC[x.jeu] || "") + N + esc(TITRE_ROI[x.jeu] || "Roi : " + x.nom) + '</small><b>' + esc(x.name) + (ME && x.name === ME.name ? " (toi)" : "") + "</b><span>" + esc(x.nom) + " · " + pts(x.pts) + "</span></div>").join("");
  }

  // ---------- profil : pseudo et skins ----------
  function chargeProfil() {
    const c = $("#compte");
    if (ME) {
      c.innerHTML = '<div class="place"><span class="av gros" id="pAv"></span><div class="t"><b style="font-size:1.4rem">' + esc(ME.name) + '</b><span>Ton pseudo est enregistré sur cet appareil.</span></div></div><div class="ligne-btn" style="margin-top:12px"><button class="btn" id="pSortir" type="button">Se déconnecter</button></div>';
      avatar($("#pAv"), ME.name, moiSkin);
      $("#pSortir").onclick = () => { ME = null; LS.del("fl-me"); moiSkin = ""; peintMoi(); chargeProfil(); bulle("Déconnecté."); };
    } else {
      c.innerHTML = '<div class="onglets" id="pOng"><button type="button" class="on" data-m="create">Nouveau pseudo</button><button type="button" data-m="login">J\'ai déjà un pseudo</button></div>' +
        '<div style="display:flex;flex-direction:column;gap:10px;margin-top:12px"><label class="champt">Pseudo (2 à 7 lettres ou chiffres)<input id="pNom" maxlength="7" autocomplete="username" autocapitalize="characters"></label>' +
        '<label class="champt">Code secret (4 chiffres)<input id="pPin" maxlength="4" inputmode="numeric" autocomplete="current-password" type="password"></label>' +
        '<p class="muet" id="pErr" role="alert"></p><button class="btn jaune" id="pGo" type="button">Créer mon pseudo</button></div>';
      let mode = "create";
      $$("#pOng button").forEach(b => b.onclick = () => { mode = b.dataset.m; $$("#pOng button").forEach(x => x.classList.toggle("on", x === b)); $("#pGo").textContent = mode === "create" ? "Créer mon pseudo" : "Me connecter"; });
      $("#pNom").oninput = e => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9@#_]/g, ""); };
      $("#pPin").oninput = e => { e.target.value = e.target.value.replace(/\D/g, ""); };
      $("#pGo").onclick = async () => {
        const name = $("#pNom").value, pin = $("#pPin").value; $("#pErr").textContent = "";
        try { const r = await (async () => { const sav = ME; ME = null; try { return await api(mode, { name, pin }); } finally { ME = sav; } })(); ME = { name: r.name, token: r.token }; LS.set("fl-me", JSON.stringify(ME)); await chargeMoi(); chargeProfil(); bulle("Bienvenue " + r.name + N + "!"); }
        catch (e) { $("#pErr").textContent = e.message; }
      };
    }
    const sk = $("#skins");
    sk.innerHTML = (SK.LIST || []).map(o => '<button type="button" data-id="' + esc(o.id) + '" class="' + (o.id === moiSkin ? "on" : "") + '"><img loading="lazy" src="/d/skins/' + esc(o.file) + '" alt="">' + esc(o.skinNom) + "</button>").join("");
    $$("#skins button").forEach(b => b.onclick = async () => {
      if (!ME) { bulle("Choisis d'abord ton pseudo."); return; }
      try { await api("skin", { skin: b.dataset.id }); moiSkin = b.dataset.id; peintMoi(); $$("#skins button").forEach(x => x.classList.toggle("on", x === b)); const a = $("#pAv"); if (a) avatar(a, ME.name, moiSkin); bulle("Skin choisi."); } catch (e) { bulle(e.message); }
    });
  }
  $("#versSite").onclick = () => { document.cookie = "mp_appli=; Path=/; Max-Age=0"; location.href = "/?site=1"; };

  // ---------- fenêtres ----------
  function ouvreFen(s) { $$(".voile").forEach(v => v.hidden = true); $(s).hidden = false; }
  const fermeFens = () => $$(".voile").forEach(v => v.hidden = true);
  $("#fenCourseX").onclick = fermeFens;
  $$(".voile").forEach(v => v.addEventListener("click", e => { if (e.target === v && v.id !== "fin") v.hidden = true; }));

  // =====================================================================================
  // Mot libre « Jusqu'où iras-tu ? » — solo et course à deux (écran de l'appli Reddit)
  // =====================================================================================
  const ESSAIS = 6, DELAI = 140;
  let E = null, TOK = null, saisie = "", occupe = false, actif = false, COURSE = null, poll = 0, mode = "solo";
  const LIGNES = ["AZERTYUIOP", "QSDFGHJKLM", ">WXCVBN<"];
  function echelle() {
    $("#echelle").innerHTML = E.longueurs.map((L, k) => { const m = E.marches[k]; const cl = m ? (m.ok ? "ok" : "ko") : k === E.etape && !E.fini ? "ici" : ""; return (k ? "<i></i>" : "") + '<span class="m ' + cl + '" aria-label="' + L + ' lettres">' + L + "</span>"; }).join("");
    $("#num").textContent = E.fini ? "Terminé" : "Marche " + (E.etape + 1) + "/" + E.longueurs.length;
    $("#score").textContent = pts(E.pts);
    const r = ESSAIS - E.essais.length; $("#essais").textContent = E.fini ? "" : r + " essai" + (r > 1 ? "s" : "") + " restant" + (r > 1 ? "s" : "");
  }
  function ajuste(L) { const g = $("#grille"), gap = L > 7 ? 4 : 6, z = $("#zone"); let c = Math.floor((z.clientWidth - 20 - (L - 1) * gap) / L); c = Math.min(c, Math.floor((z.clientHeight - 40 - 5 * gap) / ESSAIS)); c = Math.max(28, Math.min(62, c)); g.style.setProperty("--gap", gap + "px"); g.style.setProperty("--c", c + "px"); g.style.setProperty("--f", Math.round(c * .55) + "px"); }
  function grille(L, essais, anime) {
    ajuste(L); const R = [];
    essais.forEach((e, r) => R.push('<div class="rang">' + [...e.g].map((l, i) => '<span class="c s' + e.c[i] + (r === anime ? " flip" : "") + '" style="' + (r === anime ? "animation-delay:" + i * DELAI + "ms" : "") + '">' + esc(l) + "</span>").join("") + "</div>"));
    if (!E.fini && actif && essais.length < ESSAIS && L === E.L) { let h = ""; for (let i = 0; i < L; i++) h += saisie[i] ? '<span class="c tape">' + esc(saisie[i]) + "</span>" : '<span class="c"></span>'; R.push('<div class="rang" id="enCours">' + h + "</div>"); }
    while (R.length < ESSAIS) R.push('<div class="rang">' + '<span class="c"></span>'.repeat(L) + "</div>");
    $("#grille").innerHTML = R.join("");
  }
  function clavier() {
    const st = {}; E.essais.forEach(e => [...e.g].forEach((l, i) => { st[l] = Math.max(st[l] == null ? -1 : st[l], e.c[i]); }));
    $("#clavier").innerHTML = LIGNES.map(li => "<div>" + [...li].map(k => k === ">" ? '<button class="k large ok-k" type="button" data-k="Enter">Valider</button>' : k === "<" ? '<button class="k large" type="button" data-k="Backspace" aria-label="Effacer"><svg viewBox="0 0 24 24"><path d="M9 5h11v14H9l-6-7z"/><path d="m12 9 5 6m0-6-5 6"/></svg></button>' : '<button class="k' + (st[k] == null ? "" : " s" + st[k]) + '" type="button" data-k="' + k + '">' + k + "</button>").join("") + "</div>").join("");
  }
  function marche() { saisie = E.premiere; actif = !E.fini && (mode === "solo" || (COURSE && COURSE.depart === 0)); echelle(); grille(E.L, E.essais); clavier(); $("#msg").textContent = ""; }
  function touche(k) {
    if (!actif || occupe || E.fini) return;
    if (k === "Enter") return void envoie();
    if (k === "Backspace") { if (saisie.length > 1) saisie = saisie.slice(0, -1); SONS.touche(); }
    else if (/^[A-Z]$/.test(k) && saisie.length < E.L) { saisie += k; SONS.touche(); } else return;
    $("#msg").textContent = ""; grille(E.L, E.essais);
  }
  function secoue(m) { $("#msg").textContent = m; SONS.faux(); const r = $("#enCours"); if (!r) return; r.classList.remove("secoue"); void r.offsetWidth; r.classList.add("secoue"); }
  async function envoie() {
    if (saisie.length < E.L) return secoue("Le mot fait " + E.L + " lettres.");
    occupe = true; const avant = E.essais, L = E.L; let r;
    try { r = mode === "solo" ? await api("mlp", { op: "essai", tok: TOK, g: saisie }) : await api("mlp", { op: "cessai", code: COURSE.code, g: saisie }); }
    catch (e) { occupe = false; return bulle(e.message); }
    if (r.refus) { occupe = false; return secoue(r.refus); }
    const nouv = mode === "solo" ? r : r.moi; if (mode === "solo") TOK = r.tok; else majCourse(r);
    const essai = r.last || (nouv.essais[nouv.essais.length - 1]); const essais = r.trouve || r.rate ? avant.concat([essai]) : nouv.essais;
    actif = false; grille(L, essais, essais.length - 1);
    essai.c.forEach((c, i) => { setTimeout(() => { if (c === 2) SONS.pop(i); else if (c === 1) SONS.retour(); }, i * DELAI); });
    E = nouv;
    setTimeout(() => { occupe = false;
      if (r.trouve) return reussi(r.trouve, r.gain || 0, r.gained);
      if (r.rate) return rate(r.rate);
      saisie = E.premiere; actif = true; echelle(); grille(E.L, E.essais); clavier(); }, L * DELAI + 450);
  }
  function reussi(mot, gain, gagne) {
    SONS.ok(); echelle();
    if (E.fini) { confettis(90); return void fin(); }
    if (mode === "course") { bulle("Bravo" + N + "! " + mot + " · +" + gain + N + "pts. Marche suivante" + N + "!"); return marche(); }
    const z = $("#entre"); z.innerHTML = '<div class="ttl">Bravo' + N + '!</div><div>Tu as trouvé <b>' + esc(mot) + '</b></div><div class="gain">+' + pts(gain) + (gagne ? " au classement" : "") + '</div><button class="btn jaune" id="suite" type="button">Marche suivante' + N + ": " + E.L + " lettres</button>";
    z.hidden = false; $("#suite").onclick = () => { z.hidden = true; marche(); }; $("#suite").focus();
  }
  function rate(mot) { SONS.perdu(); echelle(); $("#msg").innerHTML = "Le mot était <b>" + esc(mot) + "</b>"; if (mode === "solo") setTimeout(() => void fin(), 1600); else { actif = false; clavier(); $("#msg").innerHTML += " · tu attends la fin de la course"; } }
  function fin() {
    actif = false; clearTimeout(poll); echelle();
    const n = E.longueurs.length, ok = E.marches.filter(m => m.ok).length;
    let titre, pop, sous = "";
    if (mode === "course" && COURSE) {
      const gagne = COURSE.gagnant === ME.name; titre = gagne ? "Tu gagnes la course" + N + "!" : COURSE.gagnant ? COURSE.gagnant + " gagne la course" : "Course terminée";
      pop = gagne ? "/d/pop-victoire-d9b3c764d3.webp" : "/d/pop-perdu-b4dd8a59b8.webp"; if (gagne) { confettis(90); sous = " · +10" + N + "pts de victoire"; }
    } else { titre = ok === n ? "Sans faute, bravo" + N + "!" : "Parcours terminé"; pop = ok === n ? "/d/pop-victoire-d9b3c764d3.webp" : ok >= 3 ? "/d/pop-saut-097d07117c.webp" : "/d/pop-perdu-b4dd8a59b8.webp"; }
    $("#finPop").src = pop; $("#finT").textContent = titre; $("#finS").textContent = pts(E.pts);
    $("#finN").textContent = ok + " marche" + (ok > 1 ? "s" : "") + " sur " + n + sous;
    $("#finM").innerHTML = E.marches.map(m => '<div class="' + (m.ok ? "ok" : "ko") + '"><span>' + m.L + " lettres</span><b>" + esc(m.mot) + "</b><span>" + (m.ok ? m.essais + " essai" + (m.essais > 1 ? "s" : "") : "raté") + "</span></div>").join("");
    $("#finRejouer").textContent = mode === "course" ? "Nouvelle course" : "Rejouer";
    ouvreFen("#fin");
  }
  $("#finRejouer").onclick = () => { fermeFens(); if (mode === "course") ouvreFen("#fenCourse"); else jouerSolo(); };
  $("#finAccueil").onclick = () => { fermeFens(); quitteCourse(); montre("accueil"); };
  $("#mlRetour").onclick = () => { quitteCourse(); montre("accueil"); };
  $("#clavier").addEventListener("click", ev => { const b = ev.target.closest("[data-k]"); if (b) touche(b.dataset.k); });
  addEventListener("keydown", ev => { if ($("#v-ml").hidden || ev.ctrlKey || ev.metaKey || ev.altKey || ev.target.tagName === "INPUT") return; if (ev.key === "Enter" || ev.key === "Backspace") { ev.preventDefault(); return touche(ev.key); } const k = ev.key.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase(); if (/^[A-Z]$/.test(k)) touche(k); });
  addEventListener("resize", () => { if (E && !$("#v-ml").hidden) grille(E.L, E.essais); });

  async function jouerSolo() {
    fermeFens(); mode = "solo"; COURSE = null; $("#adv").hidden = true; $("#depart").hidden = true; $("#entre").hidden = true;
    try { const r = await api("mlp", { op: "new" }); TOK = r.tok; E = r; } catch (e) { return bulle(e.message); }
    montre("ml"); marche();
  }
  $("#mlSolo").onclick = jouerSolo;

  // ---- course à deux
  function majCourse(c) {
    COURSE = c; const adv = $("#adv"); adv.hidden = false; const n = 6;
    adv.innerHTML = c.joueurs.map(j => { const moi = j.nom === ME.name, pc = Math.max(4, Math.round(100 * (j.fin ? n : j.etape) / n)); return '<div class="lg ' + (moi ? "moi" : "lui") + '"><span>' + esc(moi ? "Toi" : j.nom) + '</span><i><b style="width:' + pc + '%"></b></i><span style="width:auto">' + (j.fin ? "arrivé" : j.out ? "arrêté" : (j.etape + 1) + "/6") + "</span></div>"; }).join("");
  }
  function quitteCourse() { clearTimeout(poll); if (mode === "course" && COURSE && !COURSE.fini) api("mlp", { op: "cquit", code: COURSE.code }).catch(() => {}); COURSE = null; }
  async function suisCourse() {
    clearTimeout(poll); if (!COURSE) return;
    let c; try { c = await api("mlp", { op: "cget", code: COURSE.code }); } catch (e) { bulle(e.message); return; }
    majCourse(c);
    if (c.attente) { $("#attS").innerHTML = c.pub ? "Partie rapide : on te trouve un adversaire." : "Envoie ce code à ton adversaire" + N + ": <b style=\"font-size:1.6rem;letter-spacing:.15em;color:var(--act)\">" + c.code + "</b>"; poll = setTimeout(suisCourse, 1500); return; }
    if (!$("#fenAttente").hidden) { fermeFens(); montre("ml"); }
    if (c.depart > 0) { $("#depart").hidden = false; $("#depart").textContent = Math.ceil(c.depart / 1000); actif = false; poll = setTimeout(suisCourse, Math.min(500, c.depart)); return; }
    if (!$("#depart").hidden) { $("#depart").hidden = true; E = c.moi; marche(); }
    if (c.fini) { E = c.moi; return fin(); }
    poll = setTimeout(suisCourse, 2000);
  }
  async function lanceCourse(op, code) {
    if (!ME) { fermeFens(); montre("profil"); bulle("Choisis d'abord ton pseudo pour faire une course."); return; }
    mode = "course"; $("#entre").hidden = true;
    let c; try { c = await api("mlp", { op, code }); } catch (e) { mode = "solo"; return bulle(e.message); }
    COURSE = c; E = c.moi; history.replaceState(null, "", "#course/" + c.code);
    $("#attT").textContent = c.attente ? "En attente d'un adversaire…" : "C'est parti" + N + "!";
    $("#attA").innerHTML = (c.pub ? "" : '<button class="btn jaune" id="attPartage" type="button">Envoyer le lien</button>') + '<button class="btn" id="attX" type="button">Annuler</button>';
    const pa = $("#attPartage"); if (pa) pa.onclick = async () => { const url = location.origin + "/appli#course/" + c.code, t = "Viens faire une course de Mot libre contre moi sur Motipop" + N + "! Code " + c.code; try { if (navigator.share) await navigator.share({ title: "Motipop", text: t, url }); else { await navigator.clipboard.writeText(t + " " + url); bulle("Lien copié."); } } catch (e) {} };
    $("#attX").onclick = () => { quitteCourse(); mode = "solo"; fermeFens(); montre("accueil"); };
    if (c.attente) ouvreFen("#fenAttente"); else { fermeFens(); montre("ml"); marche(); }
    suisCourse();
  }
  $("#mlRapide").onclick = () => lanceCourse("cquick");
  $("#mlCree").onclick = () => lanceCourse("cnew");
  $("#mlRejoindre").onclick = () => { const k = $("#mlCode").value.toUpperCase().replace(/[^A-Z]/g, ""); if (k.length !== 4) return bulle("Le code fait 4 lettres."); lanceCourse("cjoin", k); };
  $("#mlCode").oninput = e => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ""); };
  function ouvreCourse(code) { if (/^[A-Z]{4}$/.test(code)) lanceCourse("cjoin", code); }

  // ---------- démarrage ----------
  chargeMoi().then(() => {
    const h = location.hash.slice(1);
    if (h.startsWith("course/")) { montre("accueil", false); ouvreCourse(h.slice(7).toUpperCase()); }
    else if (h === "motlibre") { montre("accueil", false); ouvreFen("#fenCourse"); }
    else montre(VUES.includes(h) && h !== "ml" ? h : "accueil", false);
  });
})();
