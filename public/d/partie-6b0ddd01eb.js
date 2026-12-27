/* Motipop — partie à plusieurs, côté joueur (29/11) : moteur commun « le plus rapide gagne le point ».
   Utilisé par les jeux de l'appli (Magnético, Mots mêlés, Mots fléchés) et par Vrai ou faux / Tranche-mots.
   PARTIE.ouvre(code, jeu) avec les rappels du jeu :
     manche(item, i, v)   nouvelle manche (jeux « l'un après l'autre ») : afficher le mot / la définition
     revele(r, v)         quelqu'un a trouvé (ou personne) : r = { gagnant, rep }
     libre(v)             grille commune : v.trouves (mots pris), v.rempli (lettres posées, Mots fléchés)
     demarre(v)           fin du compte à rebours (grille commune)
   PARTIE.joue(i, rep) → réponse du serveur ({ gagne } | { faux } | { tard }). */
(function () {
  "use strict";
  const $ = s => document.querySelector(s);
  const RT = window.RT, esc = RT.esc, N = " ";
  const css = document.createElement("style");
  css.textContent = `
.pa-bande[hidden]{display:none!important}.pa-bande{display:flex;gap:6px;justify-content:center;flex-wrap:nowrap;overflow-x:auto;padding:6px 8px;min-height:46px;scrollbar-width:none}
.pa-j{flex:none;display:flex;align-items:center;gap:6px;padding:4px 10px 4px 4px;border-radius:999px;background:#3b1d5c;font:900 .92rem Nunito,system-ui,sans-serif;color:#fff3df;transition:transform .25s;box-shadow:inset 0 0 0 2px var(--pc)}
.pa-j .rt-av{background:var(--pc)}
.pa-j.moi{background:#55327a;box-shadow:inset 0 0 0 3px var(--pc)}
.pa-j.parti{opacity:.45}
.pa-j.absent{opacity:.6;animation:paAbs 1.2s ease-in-out infinite}.pa-j.absent b::after{content:" …"}@keyframes paAbs{50%{opacity:.3}}
.pa-reseau{position:fixed;left:50%;top:max(10px,env(safe-area-inset-top));transform:translateX(-50%);z-index:250;background:#ff6b6b;color:#fff;font:700 .9rem/1.3 Nunito,system-ui,sans-serif;padding:8px 14px;border-radius:999px;box-shadow:0 6px 18px rgba(0,0,0,.25);max-width:92vw;text-align:center}
@media (prefers-reduced-motion:reduce){.pa-j.absent{animation:none}}
.pa-j b{color:#ffd23f;min-width:1.2em;text-align:center}
.pa-j.pop{animation:paPop .5s}
@keyframes paPop{40%{transform:scale(1.18)}}
.pa-cpt{position:fixed;inset:0;z-index:150;display:grid;place-items:center;background:rgba(14,4,26,.82);font:1000 7rem Nunito,system-ui,sans-serif;color:#ffd23f;text-shadow:0 6px 0 #2b1442;pointer-events:none}
.pa-cpt small{display:block;font-size:1.2rem;color:#fff3df;text-align:center;text-shadow:none}
.pa-cpt>div{display:flex;flex-direction:column;align-items:center;text-align:center;line-height:1;transform:translateY(-4vh)}.pa-cpt small{margin-top:14px;font-weight:900;max-width:80vw}
.pa-rev{position:fixed;left:50%;top:calc(90px + env(safe-area-inset-top));transform:translateX(-50%);z-index:160;padding:12px 20px;border-radius:20px;background:#2b1442;color:#fff3df;font:900 1.1rem Nunito,system-ui,sans-serif;box-shadow:0 12px 34px rgba(10,2,20,.55);text-align:center;max-width:calc(100vw - 24px);animation:rtIn .3s}
.pa-rev b{color:#ffd23f}.pa-rev.moi{background:#2ec4b6;color:#fff}.pa-rev.moi b{color:#fff}
.pa-rev .m{display:block;font-size:1.5rem;letter-spacing:.06em;margin-top:2px}
.pa-fin .cl{display:flex;flex-direction:column;gap:8px;margin:12px 0}
.pa-fin .cl div{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:16px;background:#3b1d5c}
.pa-fin .cl div.g{background:#55327a;box-shadow:inset 0 0 0 2px #ffd23f}
.pa-fin .cl .r{font:1000 1.2rem Nunito;width:1.6em;text-align:center}.pa-fin .cl .nm{flex:1;font-weight:1000}.pa-fin .cl .pt{font:1000 1.2rem Nunito;color:#ffd23f}
`;
  document.head.appendChild(css);

  const COUL = ["#2ec4b6", "#8b5cf6", "#ffa94d", "#5fa8ff", "#8cc63f", "#e85d9e"];   // pas de rouge : il est réservé aux erreurs
  const couleur = nom => { const v = P && P.v, k = v ? v.joueurs.findIndex(j => j.name === nom) : -1; return COUL[Math.max(0, k) % COUL.length]; };
  let P = null;   // { code, jeu, cb, v, poll, i, rev, depart }
  const moi = () => (RT.dernier && RT.dernier.moi) || (() => { try { return JSON.parse(localStorage.getItem("fl-me") || "{}").name; } catch (e) { return ""; } })();

  function bande(v) {
    const el = P.cb.bande; if (!el) return;
    const m = moi(), avant = P.pts || {};
    el.innerHTML = v.joueurs.map(j => '<span class="pa-j' + (j.name === m ? " moi" : "") + (j.parti ? " parti" : j.absent ? " absent" : "") + (avant[j.name] !== undefined && avant[j.name] < j.pts ? " pop" : "") + '" style="--pc:' + couleur(j.name) + '">' + RT.av(j.name, j.skin, 26) + esc(j.name === m ? "Toi" : j.name) + "<b>" + j.pts + "</b></span>").join("");
    P.pts = Object.fromEntries(v.joueurs.map(j => [j.name, j.pts]));
    // 14/12 (Juvenal) : prévenir quand un adversaire perd la connexion, et quand il revient
    const abs = P.abs || {}; v.joueurs.forEach(j => { if (j.name === m || v.etat === "fin") return; const a = !!j.absent && !j.parti;
      if (a && !abs[j.name]) RT.toast(j.name + " a perdu la connexion… on l'attend."); else if (!a && abs[j.name] && !j.parti) RT.toast(j.name + " est de retour" + N + "!"); abs[j.name] = a; }); P.abs = abs;
  }
  // bruitages (sons_appli.js), en respectant le son coupé de l'appli et des jeux d'action
  const bruit = (n, v) => { try { if (localStorage.getItem("fl-sound") === "off" || localStorage.getItem("mp-act-muet") === "1") return; if (window.BRUIT) BRUIT.play(n, v); } catch (e) {} };
  function compte(ms) {
    let e = $("#paCpt"); if (ms <= 0) { if (e) e.remove(); return; }   // 27/12 (Juvenal : « le buzzer au début, enlève-le ») : compte à rebours sans aucun son
    if (!e) { e = document.createElement("div"); e.id = "paCpt"; e.className = "pa-cpt"; document.body.appendChild(e); }
    const n = Math.ceil(ms / 1000); if (e.dataset.n !== String(n)) { e.dataset.n = n; e.innerHTML = "<div>" + n + "<small>" + esc(P.v ? P.v.nom : "") + " · prêt" + N + "?</small></div>"; if (P.cb.tic) P.cb.tic(n); }
  }
  function revele(r, v) {
    const m = moi(); let e = $("#paRev"); if (e) e.remove();
    e = document.createElement("div"); e.id = "paRev"; e.className = "pa-rev" + (r.gagnant === m ? " moi" : "");
    const mot = r.rep && (r.rep.mot || (r.rep.bon !== undefined ? (r.rep.juste ? "Bien écrit" : "On écrit : " + r.rep.bon) : ""));
    e.innerHTML = (r.gagnant ? (r.gagnant === m ? "Tu gagnes le point" + N + "!" : "<b>" + esc(r.gagnant) + "</b> a été le plus rapide") : "Personne n'a trouvé") + (mot ? '<span class="m">' + esc(mot) + "</span>" : "");
    document.body.appendChild(e); setTimeout(() => e.remove(), Math.max(900, (r.reste || 2000) - 150));
    if (P.cb.revele) P.cb.revele(r, v);
  }
  function fin(v) {
    clearTimeout(P.poll); const m = moi(); P.fini = true; compte(0); eveil(false); reseau(true);
    // 07/12 : partie finie → plus de fenêtre « Partie en cours » si l'on actualise la page sur l'écran de fin
    try { const o = JSON.parse(sessionStorage.getItem("mp-jeu-encours") || "null"); if (o && o.partie && String(o.partie).toUpperCase() === String(P.code).toUpperCase()) sessionStorage.setItem("mp-jeu-encours", ""); } catch (e) {}
    if (P.cb.fin) P.cb.fin(v);
    const tri = v.joueurs.slice().sort((a, b) => (b.name === v.gagnant) - (a.name === v.gagnant) || b.pts - a.pts), gagne = v.gagnant === m; bruit(gagne ? "victoire" : "perdu", undefined);   // 14/12 (Juvenal) : plus aucun buzzer de fin de partie
    let v2 = $("#paFin"); if (!v2) { v2 = document.createElement("div"); v2.id = "paFin"; v2.className = "rt-voile"; document.body.appendChild(v2); }
    v2.hidden = false;
    v2.innerHTML = '<div class="rt-f pa-fin"><div class="rt-tete"><img src="' + (gagne ? "/d/pop-victoire-d9b3c764d3.webp" : "/d/pop-saut-097d07117c.webp") + '" alt="" width="96" height="96"><h2>' +
      (v.gagnant ? (gagne ? "Tu gagnes" + N + "!" : esc(v.gagnant) + " gagne" + N + "!") : "Personne n'a marqué") + "</h2></div>" +
      (v.pourquoi === "seul" ? "<p>Les autres joueurs sont partis.</p>" : v.pourquoi === "temps" ? "<p>Temps écoulé.</p>" : "") + (v.departage === "vitesse" ? "<p>Égalité : +1 point au plus rapide.</p>" : "") +
      '<div class="cl">' + tri.map((j, k) => '<div class="' + (j.name === v.gagnant ? "g" : "") + '"><span class="r">' + (k + 1) + "</span>" + RT.av(j.name, j.skin, 36) + '<span class="nm">' + esc(j.name === m ? "Toi" : j.name) + (j.parti ? " (parti)" : "") + '</span>' + (j.name !== m && !RT.ami(j.name) ? '<button class="rt-plus" type="button" data-ami="' + esc(j.name) + '">+ Ami</button>' : "") + '<span class="pt">' + j.pts + "</span></div>").join("") + "</div>" +
      '<p id="paGain">' + gainTxt(v, m) + "</p>" +
      '<button class="rt-b j" id="paRev2" type="button">' + (v.joueurs.some(j => j.name !== m && !j.parti) ? "Revanche" : "Nouvelle partie") + '</button><button class="rt-b" id="paAcc" type="button">Accueil</button></div>';
    v2.querySelectorAll("[data-ami]").forEach(b => { b.onclick = async () => { b.disabled = true; try { const r = await RT.demandeAmi(b.dataset.ami); b.textContent = r.ami ? "Ami" : "Demandé"; } catch (e) { b.disabled = false; RT.toast(e.message); } }; });
    $("#paRev2").onclick = async () => {
      const autres = v.joueurs.filter(j => j.name !== m && !j.parti).map(j => j.name); if (!autres.length) { v2.hidden = true; return RT.choisir(v.jeu, v.niv); }
      const b2 = $("#paRev2"); b2.disabled = true;   // 14/12 (Juvenal) : on suit les réponses ; refus ou pas de réponse → retour à cet écran
      try { const r = await RT.api("sal", { op: "defie", salon: RT.salon(), a: autres, jeu: v.jeu, niv: v.niv, rev: true }); v2.hidden = true; const retour = () => { v2.hidden = false; b2.disabled = false; };
        if (r.croise) RT.attendre(r.defi, retour); else RT.suivre(r.defi, retour); } catch (e) { b2.disabled = false; RT.toast(e.message); }
    };
    $("#paAcc").onclick = () => { v2.hidden = true; if (P.cb.accueil) P.cb.accueil(); else location.href = "/appli"; };
  }
  function maj(v) {
    if (!P) return; if (P.v && v.now && P.v.now && v.now < P.v.now) return;   // réponse plus ancienne que ce qu'on a déjà affiché
    P.v = v; bande(v);
    if (v.etat === "attente") { compte(4000); return; }
    if (v.etat === "fin") { if (!P.fini) fin(v); else { const m = moi(), g = $("#paGain"); if (g) g.innerHTML = gainTxt(v, m); } return; }
    compte(v.depart || 0);
    if (v.depart > 0) return;
    if (!P.lance) { P.lance = true; if (P.cb.demarre) P.cb.demarre(v); }
    if (v.mode === "seq") {
      if (v.revele && P.rev !== v.revele.i) { P.rev = v.revele.i; revele(v.revele, v); }
      if (v.item && !v.revele && P.i !== v.i) { P.i = v.i; if (v.deci && P.deci !== v.deci) { P.deci = v.deci; RT.toast("Égalité" + N + "! Manche décisive."); } if (P.cb.manche) P.cb.manche(v.item, v.i, v); }
    } else if (P.cb.libre) P.cb.libre(v);
  }
  // 19/12 (Juvenal) : points au classement selon la place — « 1er · +30 pts au classement (Normal) »
  function gainTxt(v, m) { const r = v.rangs && v.rangs[m], a = v.ajouts && m in v.ajouts ? v.ajouts[m] : null, niv = { facile: "Facile", normal: "Normal", difficile: "Difficile" }[v.niv] || "";
    if (r == null && a == null) return v.gains && v.gains[m] ? "<b>+" + RT.nb(v.gains[m]) + N + "pts</b> au classement" : "";
    if (!r) return "Partie quittée : 0" + N + "pt";
    const place = r === 1 ? "1er" : r + "e", marque = ((v.joueurs.find(j => j.name === m) || {}).pts || 0) > 0;
    if (!a) return "<b>" + place + "</b> · " + (marque ? "plafond du jour atteint pour ce jeu" : "0" + N + "pt (aucun point marqué)");
    return "<b>" + place + " · +" + RT.nb(a) + N + "pts</b> au classement" + (niv ? " (" + niv + ")" : ""); }
  async function tire() {
    if (!P || P.fini) return; clearTimeout(P.poll);
    try { maj(await RT.api("pt", { code: P.code })); reseau(true); } catch (e) { if (e.status === 404 || e.status === 403) { RT.toast(e.message); if (P.cb.accueil) P.cb.accueil(); return; } if (!e.status) reseau(false); }
    // en direct par la connexion temps réel : l'interrogation ne sert plus que de filet de sécurité
    if (P && !P.fini) P.poll = setTimeout(tire, document.hidden ? 3000 : WS && WS.readyState === 1 && WS.abo === P.code ? 2500 : 600);
  }
  // 14/12 (Juvenal) : bandeau quand ma connexion coupe (la partie reprend toute seule dès qu'elle revient)
  let echecs = 0;
  function reseau(ok) { echecs = ok ? 0 : echecs + 1; let b = $("#paReseau");
    if (echecs >= 2 && P && !P.fini) { if (echecs === 2 && RT.panne) RT.panne("reseau", "connexion perdue en partie (" + (P.cb.ou || "jeu") + ")"); if (!b) { b = document.createElement("div"); b.id = "paReseau"; b.className = "pa-reseau"; b.setAttribute("role", "status"); b.textContent = "Connexion perdue… la partie reprend dès qu'elle revient"; document.body.appendChild(b); } }
    else if (b) b.remove(); }
  // 14/12 (Juvenal, iPhone) : l'écran reste allumé pendant une partie à plusieurs (sinon la veille coupe la partie)
  let VEILLE = null;
  async function eveil(on) { try { if (on && "wakeLock" in navigator && !VEILLE && !document.hidden) { VEILLE = await navigator.wakeLock.request("screen"); VEILLE.addEventListener("release", () => { VEILLE = null; }); } else if (!on && VEILLE) { const v = VEILLE; VEILLE = null; await v.release(); } } catch (e) { VEILLE = null; } }
  document.addEventListener("visibilitychange", () => { if (document.hidden || !P || P.fini) return; eveil(true); direct(); tire(); });   // retour au premier plan : on se resynchronise tout de suite
  addEventListener("online", () => { if (P && !P.fini) { direct(); tire(); } });
  // ---------- connexion temps réel : le serveur pousse chaque changement de la partie (point, manche suivante, mot pris…)
  let WS = null;
  function direct() {
    if (!P) return; const me = (() => { try { return JSON.parse(localStorage.getItem("fl-me") || "{}"); } catch (e) { return {}; } })();
    const abonne = () => { if (WS && WS.readyState === 1 && P) { WS.send(JSON.stringify({ t: "ptsub", code: P.code, name: me.name, token: me.token })); WS.abo = P.code; } };
    if (WS && WS.readyState <= 1) { if (WS.readyState === 1) abonne(); return; }
    try { WS = new WebSocket((location.protocol === "https:" ? "wss://" : "ws://") + location.host + "/ws"); } catch (e) { return; }
    WS.onopen = abonne;
    WS.onmessage = ev => { let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (m.t === "ptr") { const w = ATTENTE.get(m.id); if (!w) return; clearTimeout(w.t); ATTENTE.delete(m.id);
        if (m.s >= 400) { const e = new Error((m.v && (m.v.detail || m.v.msg || m.v.error)) || "Petit souci. Réessaie."); e.status = m.s; e.data = m.v; w.ko(e); } else w.ok(m.v || {}); return; }
      if (m.t === "pt" && P && m.v && m.v.code === P.code) maj(m.v); };
    WS.onclose = e => { for (const [id, w] of ATTENTE) { clearTimeout(w.t); ATTENTE.delete(id); w.ok({}); } if (P) setTimeout(tire, 300);   // coup en route perdu : on se resynchronise
      if (P && !P.fini) { if (RT.panne) RT.panne("ws", "liaison directe coupée en partie, code " + (e && e.code)); setTimeout(direct, 1500); } };
  }
  // 19/12 (Juvenal : « fluidifier le multijoueur ») : un coup part par la connexion temps réel quand elle est ouverte (plus rapide qu'une
  // requête web, surtout en 4G) ; sinon par la requête web comme avant. Jamais renvoyé deux fois : sans réponse en 5 s, on relit l'état.
  const ATTENTE = new Map(); let NUM = 0;
  function envoie(b) {
    if (!(WS && WS.readyState === 1 && P && WS.abo === P.code)) return RT.api("pt", b);
    const me = (() => { try { return JSON.parse(localStorage.getItem("fl-me") || "{}"); } catch (e) { return {}; } })();
    return new Promise((ok, ko) => { const id = ++NUM, t = setTimeout(() => { ATTENTE.delete(id); ok({}); tire(); }, 5000); ATTENTE.set(id, { ok, ko, t });
      try { WS.send(JSON.stringify({ t: "ptop", id, b: Object.assign({ name: me.name, token: me.token }, b) })); } catch (e) { clearTimeout(t); ATTENTE.delete(id); RT.api("pt", b).then(ok, ko); } });
  }
  window.PARTIE = {
    ouvre(code, cb) { if (P) clearTimeout(P.poll); RT.code = code;
      const vf = $("#paFin"); if (vf) vf.hidden = true; reseau(true);   // 15/12 (Juvenal) : revanche acceptée → l'écran de fin de la partie d'avant disparaît
      P = { code, cb: cb || {}, i: -1, rev: -1, pts: {} }; RT.ou(cb && cb.ou || "jeu"); tire(); direct(); eveil(true); },
    async joue(i, rep) {
      if (!P || P.fini) return {}; const b = { op: "joue", code: P.code, i }; if (rep && typeof rep === "object" && Array.isArray(rep)) b.c = rep; else b.rep = rep;
      let r; try { r = await envoie(b); } catch (e) { RT.toast(e.message); return {}; }
      maj(r); return r;
    },
    quitte() { if (!P) return; clearTimeout(P.poll); eveil(false); reseau(true); if (WS) { WS.abo = null; } if (!P.fini) RT.api("pt", { op: "quitte", code: P.code }).catch(() => {}); const e = $("#paCpt"); if (e) e.remove(); P = null; },
    envoie, etat: () => P && P.v, actif: () => !!(P && !P.fini), couleur, COUL,
  };
  // (plus d'abandon automatique en quittant la page : après une actualisation, le joueur peut revenir dans la partie ;
  //  le serveur le compte parti s'il ne donne plus de nouvelles pendant 60 s)
})();
