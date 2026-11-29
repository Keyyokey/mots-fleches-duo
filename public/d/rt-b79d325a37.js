/* Motipop — l'appli « temps réel » (29/11) : présence dans le salon, invitations à un défi, choix des joueurs à défier.
   Chargé par l'appli (/appli) ET par les jeux d'action (/tranche, /vraifaux, /serpent) : une invitation arrive où qu'on soit.
   window.RT : api, salon(), ou(x), ecoute(fn), choisir(jeu, niv), va(go), dernier. */
(function () {
  "use strict";
  const $ = s => document.querySelector(s);
  const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const N = " ";
  const LS = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };
  const SS = { get: k => { try { return sessionStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { sessionStorage.setItem(k, v); } catch (e) {} } };
  const moi = () => { try { const m = JSON.parse(LS.get("fl-me") || "null"); return m && m.name && m.token ? m : null; } catch (e) { return null; } };
  const JEUX = { vf: "Vrai ou faux", tm: "Tranche-mots", mg: "Magnético", mm: "Mots mêlés", fl: "Mots fléchés", ml: "Mot libre", sp: "Serpent des mots" };
  const MAXJ = { vf: 6, tm: 6, mg: 6, mm: 6, fl: 6, ml: 2, sp: 2 };
  const NIVN = { facile: "Facile", normal: "Normal", difficile: "Difficile" };
  const OU = { accueil: "sur l'accueil", salon: "dans le salon", classement: "au classement", profil: "dans son profil", regles: "dans les règles" };
  const skinImg = id => { const S = window.SKINS, o = S && S.BY && S.BY[id]; return o ? "/d/skins/" + o.file : ""; };
  const av = (nom, skin, t) => '<span class="rt-av" style="width:' + t + "px;height:" + t + "px;font-size:" + Math.round(t * .46) + 'px">' + (skinImg(skin) ? '<img src="' + skinImg(skin) + '" alt="">' : esc((nom || "?").slice(0, 1))) + "</span>";

  async function api(route, body) {
    const me = moi(); let r;
    try { r = await fetch("/api/p/" + route, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(Object.assign(me ? { name: me.name, token: me.token } : {}, body || {})) }); }
    catch (e) { throw new Error("Pas de connexion. Réessaie dans un instant."); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.msg || j.error || "Petit souci. Réessaie."); e.status = r.status; throw e; }
    return j;
  }
  const RT = window.RT = { api, JEUX, MAXJ, NIVN, OU, av, esc, dernier: null, salon: () => { const s = LS.get("mp-appli-salon") || ""; return /^[A-Za-z0-9]{5}$/.test(s) ? s.toUpperCase() : ""; }, setSalon: c => { LS.set("mp-appli-salon", c || ""); tic(true); } };

  // ---------- styles des fenêtres (mêmes couleurs que l'appli, fonctionnent aussi dans les jeux d'action) ----------
  const css = document.createElement("style");
  css.textContent = `
.rt-voile{position:fixed;inset:0;z-index:200;background:rgba(14,4,26,.62);display:flex;align-items:flex-end;justify-content:center;padding:12px;padding-bottom:max(12px,env(safe-area-inset-bottom))}
.rt-voile[hidden]{display:none}
.rt-f{width:min(460px,100%);max-height:86dvh;overflow:auto;background:#45265f;color:#fff3df;border-radius:26px;padding:20px 18px 16px;box-shadow:0 18px 50px rgba(10,2,20,.6);font:600 17px/1.35 Nunito,system-ui,sans-serif;animation:rtIn .35s cubic-bezier(.2,1.3,.4,1)}
@keyframes rtIn{from{transform:translateY(40px);opacity:0}to{transform:none;opacity:1}}
.rt-f h2{margin:0 0 6px;font:1000 1.4rem Nunito,system-ui,sans-serif;text-align:center}
.rt-f p{margin:6px 0;text-align:center;color:#e2d3f2}
.rt-f p b{color:#ffd23f}
.rt-b{all:unset;box-sizing:border-box;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:54px;border-radius:18px;background:#4a2a6e;color:#fff3df;font:1000 1.08rem Nunito,system-ui,sans-serif;box-shadow:0 4px 0 #2b1442;margin-top:10px;text-align:center;padding:8px 14px}
.rt-b.j{background:#ffd23f;color:#2a0f1a;box-shadow:0 4px 0 #c79a00}
.rt-b.v{background:#2ec4b6;color:#fff;box-shadow:0 4px 0 #1a8f84;text-shadow:0 1px 2px rgba(0,0,0,.25)}
.rt-b[disabled]{opacity:.45;cursor:default}
.rt-b:active:not([disabled]){transform:translateY(3px);box-shadow:0 1px 0 #2b1442}
.rt-l{all:unset;cursor:pointer;display:block;margin:12px auto 0;color:#e2d3f2;text-decoration:underline;font-weight:800}
.rt-av{display:inline-grid;place-items:center;border-radius:50%;background:#6c4691;color:#fff;font-weight:1000;overflow:hidden;flex:none}
.rt-av img{width:100%;height:100%;object-fit:cover}
.rt-qui{display:flex;flex-direction:column;gap:8px;margin:12px 0 4px}
.rt-qui label,.rt-qui .rt-x{display:flex;align-items:center;gap:12px;padding:10px 12px;border-radius:16px;background:#3b1d5c;cursor:pointer}
.rt-qui label.off{opacity:.5;cursor:default}
.rt-qui input{width:26px;height:26px;accent-color:#ffd23f;flex:none}
.rt-qui .n{flex:1;display:flex;flex-direction:column;min-width:0}.rt-qui .n b{font-weight:1000}.rt-qui .n small{color:#c9b5e3;font-weight:700}
.rt-pt{width:10px;height:10px;border-radius:50%;background:#7d6a92;flex:none}.rt-pt.on{background:#5ee0a0;box-shadow:0 0 0 3px rgba(94,224,160,.25)}
.rt-etat{font-weight:1000;font-size:.9rem;padding:4px 10px;border-radius:999px;background:#55327a}
.rt-etat.ok{background:#2ec4b6;color:#fff}.rt-etat.ko{background:#ff6b6b;color:#fff}
.rt-temps{height:8px;border-radius:9px;background:#2b1442;overflow:hidden;margin:12px 0 2px}.rt-temps i{display:block;height:100%;background:#ffd23f;transform-origin:left;transition:transform 1s linear}
.rt-tete{display:flex;flex-direction:column;align-items:center;gap:8px;margin-bottom:4px}
.rt-niv{display:flex;gap:8px;justify-content:center;margin:10px 0 2px}
.rt-niv button{all:unset;cursor:pointer;padding:8px 14px;border-radius:999px;background:#3b1d5c;font-weight:1000}
.rt-niv button.on{background:#ffd23f;color:#2a0f1a}
.rt-toast{pointer-events:none;position:fixed;left:50%;bottom:calc(92px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:210;background:#2b1442;color:#fff3df;padding:12px 18px;border-radius:16px;font:800 1rem Nunito,system-ui,sans-serif;box-shadow:0 10px 30px rgba(10,2,20,.5);max-width:calc(100vw - 30px);text-align:center}
`;
  document.head.appendChild(css);
  function fen() { let v = $("#rtVoile"); if (!v) { v = document.createElement("div"); v.id = "rtVoile"; v.className = "rt-voile"; v.hidden = true; v.innerHTML = '<div class="rt-f" role="dialog" aria-modal="true"></div>'; document.body.appendChild(v); } return v; }
  function ouvre(html) { const v = fen(); v.firstChild.innerHTML = html; v.hidden = false; return v.firstChild; }
  function ferme() { const v = $("#rtVoile"); if (v) v.hidden = true; FEN = null; }
  let FEN = null;   // fenêtre affichée : { type: "invit"|"attente"|"defi"|"choix", id }
  function toast(t) { let e = $("#rtToast"); if (!e) { e = document.createElement("div"); e.id = "rtToast"; e.className = "rt-toast"; e.setAttribute("role", "status"); document.body.appendChild(e); } e.textContent = t; e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { e.hidden = true; }, 3200); }
  RT.toast = toast;
  let AC = null; function ding() { if (LS.get("fl-sound") === "off") return; try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); [[740, 0], [1108, .11], [1480, .24]].forEach(([f, d]) => { const n = AC.currentTime + d, o = AC.createOscillator(), g = AC.createGain(); o.frequency.value = f; g.gain.setValueAtTime(.0001, n); g.gain.exponentialRampToValueAtTime(.12, n + .02); g.gain.exponentialRampToValueAtTime(.0001, n + .3); o.connect(g).connect(AC.destination); o.start(n); o.stop(n + .35); }); } catch (e) {} if (navigator.vibrate) try { navigator.vibrate([40, 60, 40]); } catch (e) {} }

  // ---------- présence : toutes les 4 s (1,5 s quand un défi est en cours) ----------
  let ouAct = "accueil", timer = 0, ecouteurs = [], enCours = false;
  RT.ou = x => { ouAct = x; };
  RT.ecoute = fn => { ecouteurs.push(fn); if (RT.dernier) fn(RT.dernier); };
  async function tic(vite) {
    clearTimeout(timer);
    if (!moi() || document.hidden) { timer = setTimeout(tic, 4000); return; }
    if (enCours) { timer = setTimeout(tic, 500); return; }
    enCours = true; let r = null;
    try { r = await api("sal", { op: "pres", salon: RT.salon(), ou: ouAct }); } catch (e) { if (e.status === 401) { enCours = false; timer = setTimeout(tic, 15000); return; } }
    enCours = false;
    if (r) { if (r.salonRefus) { LS.set("mp-appli-salon", ""); } RT.dernier = r; ecouteurs.forEach(f => { try { f(r); } catch (e) {} }); traite(r); }
    const presse = r && (r.invits.length || r.defis.some(d => d.etat === "attente") || SS.get("rt-accepte"));
    timer = setTimeout(tic, presse ? 1500 : vite === true ? 1500 : 4000);
  }
  RT.maj = () => tic(true);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) tic(true); });

  const fait = id => (SS.get("rt-fait") || "").split(",").includes(id);
  const marque = id => SS.set("rt-fait", ((SS.get("rt-fait") || "").split(",").slice(-30).concat(id)).join(","));
  function traite(r) {
    // 1. une partie lancée m'attend
    const go = r.go || (r.defis.find(d => d.etat === "lance" && d.go) || {}).go;
    if (go && (go.code === RT.code || location.hash.includes(go.code))) marque("go" + go.id);   // déjà dans cette partie
    if (go && !fait("go" + go.id)) { marque("go" + go.id); SS.set("rt-accepte", ""); ferme(); return RT.va(go); }
    // 2. mon défi envoyé : suivi des réponses
    const d = r.defis[0];
    if (FEN && FEN.type === "defi" && d && d.id === FEN.id) peintDefi(d);
    if (FEN && FEN.type === "defi" && (!d || d.id !== FEN.id)) ferme();
    // 3. invitation reçue
    const acc = SS.get("rt-accepte");
    if (acc && FEN && FEN.type === "attente" && !r.invits.some(x => x.id === acc)) { /* on attend le lancement */ }
    const inv = r.invits.find(x => !fait("inv" + x.id));
    if (inv && (!FEN || FEN.type === "invit" || FEN.type === "choix")) peintInvit(inv);
    if (FEN && FEN.type === "invit" && !r.invits.some(x => x.id === FEN.id)) { ferme(); toast("Le défi n'est plus valable."); }
  }

  // ---------- invitation reçue ----------
  function peintInvit(inv) {
    const neuf = !FEN || FEN.id !== inv.id; if (neuf) ding();
    FEN = { type: "invit", id: inv.id };
    const autres = inv.a.length > 1 ? "<p>Avec aussi : " + esc(inv.a.join(", ")) + "</p>" : "";
    const f = ouvre('<div class="rt-tete">' + av(inv.de, "", 64) + '<h2>Un défi pour toi' + N + '!</h2></div><p><b>' + esc(inv.de) + "</b> te défie à <b>" + esc(inv.nom) + "</b> (" + esc(NIVN[inv.niv] || inv.niv) + ")</p>" + autres +
      '<div class="rt-temps"><i id="rtT" style="transform:scaleX(' + Math.min(1, inv.reste / 75) + ')"></i></div><button class="rt-b j" id="rtOui" type="button">Accepter le défi</button><button class="rt-b" id="rtNon" type="button">Refuser</button>');
    f.querySelector("#rtOui").onclick = () => repond(inv, true); f.querySelector("#rtNon").onclick = () => repond(inv, false);
  }
  async function repond(inv, ok) {
    marque("inv" + inv.id);
    try { await api("sal", { op: "repond", id: inv.id, ok }); } catch (e) { toast(e.message); ferme(); return; }
    if (!ok) { ferme(); toast("Défi refusé."); return; }
    SS.set("rt-accepte", inv.id); FEN = { type: "attente", id: inv.id };
    ouvre('<div class="rt-tete">' + av(inv.de, "", 56) + '<h2>Défi accepté' + N + '!</h2></div><p>La partie de <b>' + esc(inv.nom) + "</b> démarre dès que tout le monde a répondu…</p><button class=\"rt-l\" id=\"rtAnn\" type=\"button\">Fermer</button>").querySelector("#rtAnn").onclick = () => { SS.set("rt-accepte", ""); ferme(); };
    tic(true);
  }

  // ---------- choisir qui défier ----------
  RT.choisir = async function (jeu, niv, pre) {
    if (!moi()) { toast("Choisis d'abord ton pseudo (onglet Profil)."); if (window.RT_PROFIL) window.RT_PROFIL(); return; }
    if (!RT.salon()) { FEN = { type: "choix" }; const f = ouvre('<h2>Jouer à plusieurs</h2><p>Pour défier tes amis, rejoins ou crée d\'abord un <b>salon</b> : vous vous y retrouvez tous.</p><button class="rt-b j" id="rtSal" type="button">Aller au salon</button><button class="rt-l" id="rtX" type="button">Fermer</button>');
      f.querySelector("#rtX").onclick = ferme; f.querySelector("#rtSal").onclick = () => { ferme(); if (window.RT_SALON) window.RT_SALON(); else location.href = "/appli#salon"; }; return; }
    let r = RT.dernier; if (!r || !r.salon) { try { r = await api("sal", { op: "pres", salon: RT.salon(), ou: ouAct }); RT.dernier = r; } catch (e) { return toast(e.message); } }
    if (!r.salon) return toast("Salon introuvable : choisis-en un dans l'onglet Salon.");
    niv = niv || LS.get("mp-defi-niv") || "normal";
    const max = MAXJ[jeu] - 1, autres = r.salon.membres.filter(m => m.name !== r.moi);
    FEN = { type: "choix" };
    const f = ouvre("<h2>Qui veux-tu défier" + N + "?</h2><p><b>" + esc(JEUX[jeu]) + "</b> · salon « " + esc(r.salon.nom) + " »" + (max > 1 ? "<br>Choisis jusqu'à " + max + " joueurs." : "") + "</p>" +
      (jeu === "ml" ? "" : '<div class="rt-niv" id="rtNiv">' + Object.keys(NIVN).map(k => '<button type="button" data-v="' + k + '" class="' + (k === niv ? "on" : "") + '">' + NIVN[k] + "</button>").join("") + "</div>") +
      '<div class="rt-qui">' + (autres.length ? autres.map(m => '<label class="' + (m.enLigne ? "" : "off") + '"><input type="checkbox" value="' + esc(m.name) + '"' + (m.enLigne ? (pre && pre.includes(m.name) ? " checked" : "") : " disabled") + ">" + av(m.name, m.skin, 40) + '<span class="n"><b>' + esc(m.name) + "</b><small>" + (m.enLigne ? (m.joue ? "joue à " + esc(m.joue) : "en ligne" + (OU[m.ou] ? " · " + OU[m.ou] : "")) : "hors ligne") + '</small></span><i class="rt-pt' + (m.enLigne ? " on" : "") + '"></i></label>').join("") : '<p>Personne d\'autre dans ce salon pour l\'instant. Invite tes amis depuis l\'onglet Salon.</p>') + "</div>" +
      '<button class="rt-b j" id="rtGo" type="button"' + (pre && pre.length ? "" : " disabled") + '>Envoyer le défi</button><button class="rt-l" id="rtX" type="button">Annuler</button>');
    const coches = () => [...f.querySelectorAll(".rt-qui input:checked")].map(x => x.value);
    f.querySelectorAll(".rt-qui input").forEach(x => x.onchange = () => { if (coches().length > max) { x.checked = false; toast(JEUX[jeu] + " : " + max + " adversaire" + (max > 1 ? "s" : "") + " au plus."); } f.querySelector("#rtGo").disabled = !coches().length; });
    f.querySelectorAll("#rtNiv button").forEach(b => b.onclick = () => { niv = b.dataset.v; LS.set("mp-defi-niv", niv); f.querySelectorAll("#rtNiv button").forEach(x => x.classList.toggle("on", x === b)); });
    f.querySelector("#rtX").onclick = ferme;
    f.querySelector("#rtGo").onclick = async () => {
      try { const d = await api("sal", { op: "defie", salon: RT.salon(), a: coches(), jeu, niv }); FEN = { type: "defi", id: d.defi.id }; peintDefi(d.defi); tic(true); } catch (e) { toast(e.message); }
    };
  };

  // ---------- mon défi envoyé : qui a accepté ----------
  function peintDefi(d) {
    if (d.etat === "lance") return;
    if (d.etat === "annule" || d.etat === "expire") { ferme(); toast(d.etat === "expire" ? "Personne n'a répondu à temps." : "Défi annulé."); return; }
    const oui = d.a.filter(n => d.rep[n] === true), tous = d.a.every(n => d.rep[n] !== undefined);
    if (tous && !oui.length) { ferme(); toast("Défi refusé par tout le monde."); return; }
    const f = ouvre("<h2>Défi envoyé" + N + "!</h2><p><b>" + esc(d.nom) + "</b> (" + esc(NIVN[d.niv] || "") + ") : la partie démarre dès que tout le monde a répondu.</p>" +
      '<div class="rt-qui">' + d.a.map(n => '<div class="rt-x">' + av(n, "", 36) + '<span class="n"><b>' + esc(n) + '</b></span><span class="rt-etat ' + (d.rep[n] === true ? "ok" : d.rep[n] === false ? "ko" : "") + '">' + (d.rep[n] === true ? "Accepte" : d.rep[n] === false ? "Refuse" : "Réfléchit…") + "</span></div>").join("") + "</div>" +
      '<div class="rt-temps"><i style="transform:scaleX(' + Math.min(1, d.reste / 75) + ')"></i></div>' +
      '<button class="rt-b j" id="rtLance" type="button"' + (oui.length ? "" : " disabled") + ">Lancer maintenant" + (oui.length ? " avec " + esc(oui.join(", ")) : "") + '</button><button class="rt-l" id="rtAnn" type="button">Annuler le défi</button>');
    f.querySelector("#rtLance").onclick = async () => { try { await api("sal", { op: "lance", id: d.id }); tic(true); } catch (e) { toast(e.message); } };
    f.querySelector("#rtAnn").onclick = async () => { try { await api("sal", { op: "annule", id: d.id }); } catch (e) {} ferme(); };
  }

  // ---------- aller dans la partie ----------
  RT.url = go => go.jeu === "vf" ? "/vraifaux#partie/" + go.code : go.jeu === "tm" ? "/tranche#partie/" + go.code : go.jeu === "sp" ? "/serpent#duel/" + go.code : go.jeu === "ml" ? "/appli#course/" + go.code : "/appli#partie/" + go.jeu + "/" + go.code;
  RT.va = go => { if (window.RT_ALLER && window.RT_ALLER(go)) return; const u = RT.url(go); if (location.pathname + location.hash === u) location.reload(); else location.href = u; };

  tic();
})();
