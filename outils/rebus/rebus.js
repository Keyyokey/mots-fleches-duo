/* Rébus Pop : l'indice bouge et ses lettres sont mélangées ; on le remet dans l'ordre, on joue avec les objets de la scène pour la réveiller, puis on trouve le mot caché */
{
  const { S, nu, pose, melange, finir, eveille, place } = RB; const A = () => LABO.api; const $ = (s, e) => (e || document).querySelector(s);
  const HTML = `<div class="rb-album" hidden></div><div class="rb-jeu" hidden><div class="rb-vue"><div class="rb-fonds"></div><div class="rb-haut"></div><div class="rb-pop">${POPV(180, 180, 1, "joie")}</div></div><div class="rb-dock"></div></div>`;
  const IC = { ret: '<path d="M15 5l-7 7 7 7"/>', amp: '<path d="M9 17h6M10 21h4M12 3a6 6 0 00-3.500 10.900V15h7v-1.100A6 6 0 0012 3z"/>', son: '<path d="M4 10v4h4l5 4V6L8 10z"/><path d="M16.500 9a4 4 0 010 6M19 6.500a8 8 0 010 11"/>', mu: '<path d="M4 10v4h4l5 4V6L8 10z"/><path d="M17 9.500l5 5M22 9.500l-5 5"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>' };
  const NB = S.filter(s => !s.muet).length; /* les expressions ; ensuite viennent les niveaux sans un mot */
  const bt = (k, i, l) => `<button class="ib" data-b="${k}" aria-label="${l}"><svg viewBox="0 0 24 24">${IC[i]}</svg></button>`;
  const bson = () => bt("son", LABO.muet() ? "mu" : "son", LABO.muet() ? "Remettre le son" : "Couper le son");
  let C = null, main = null; /* énigme en cours, objet tenu */
  let R = null, P = null, stops = [], horloges = [], duel = null;
  const mem = () => LABO.mem.rb = LABO.mem.rb || { f: {}, suite: 0 };
  const plus = (f, ms) => { const t = setTimeout(f, ms); horloges.push(t); return t; };
  const vide = () => { horloges.forEach(clearTimeout); horloges = []; stops.forEach(f => f()); stops = []; P = null; C = null; main = null; };
  const vibre = n => { try { navigator.vibrate && navigator.vibrate(n); } catch (e) {} };
  const base = () => { if (!R) { R = document.createElement("section"); R.id = "rb"; R.innerHTML = HTML; document.body.appendChild(R); R.addEventListener("click", clic); $(".rb-vue", R).addEventListener("pointerdown", toucheScene); addEventListener("pointermove", bougeObjet); addEventListener("pointerup", lacheObjet); addEventListener("pointercancel", lacheObjet); addEventListener("pointermove", regarde, { passive: true }); addEventListener("pointerdown", regarde, { passive: true }); } R.hidden = false; };

  /* ---- les yeux suivent le doigt ---- */
  let dernier = 0;
  function regarde(e) { if (!R || R.hidden) return; const t = performance.now(); if (e.type === "pointermove" && t - dernier < 40) return; dernier = t; R.querySelectorAll(".rb-jeu:not([hidden]) .yx,.rb-une .yx").forEach(y => { const b = y.getBoundingClientRect(), dx = e.clientX - b.left - b.width / 2, dy = e.clientY - b.top - b.height / 2, d = Math.max(1, Math.hypot(dx, dy)), m = R.querySelector(".s-envers:not(.gagne):not(.calme)") ? -1 : 1; if (C && C.v.regard && y.closest(".rb-jeu")) return; /* cette énigme choisit où ils regardent */ y.style.setProperty("--px", (m * dx / d).toFixed(2)); y.style.setProperty("--py", (m * dy / d).toFixed(2)); }); }

  /* ---- album ---- */
  const prochain = () => { const f = mem().f; const i = S.findIndex(s => !s.muet && !f[s.id]); return i < 0 ? 0 : i; };
  const etoiles = n => `<div class="et" aria-label="${n} étoiles sur 3">${[0, 1, 2].map(i => `<svg style="--i:${i}" class="${i < n ? "on" : ""}" viewBox="0 0 24 24"><path d="M12 2.600l2.900 6 6.500.9-4.700 4.600 1.100 6.500L12 17.500l-5.800 3.100 1.100-6.500L2.600 9.500l6.500-.9z"/></svg>`).join("")}</div>`;
  function album() {
    vide(); duel = null; base(); LABO.note("rebus", null, false); $(".rb-jeu", R).hidden = true; const el = $(".rb-album", R); el.hidden = false; el.scrollTop = 0; const f = mem().f, nb = S.filter(s => !s.muet && f[s.id]).length, p = prochain(), or = mem().or || {}, nor = Object.keys(or).length;
    const carte = (s, i) => `<button class="rb-ca ${or[s.id] ? "enor" : ""}" data-n="${i}" style="--a:${s.a};--g:${s.g}" aria-label="${f[s.id] ? s.dit : s.muet ? "Niveau sans un mot " + (i - NB + 1) : "Rébus " + (i + 1)}">${f[s.id] ? `<div class="vig"></div>${etoiles(f[s.id])}` : s.muet ? '<div class="vig muette"></div>' : `<em>${i + 1}</em>`}</button>`;
    el.innerHTML = `<div><div class="rb-tete">${bt("sortir", "ret", "Retour aux jeux")}<h2>Rébus Pop</h2>${bson()}</div><div class="rb-une" data-b="jouer"><div class="une"></div><div class="rb-bt"><button class="gros" data-b="jouer">${nb && nb < NB ? "Continuer" : "Jouer"}</button><button class="gros b" data-b="duel">Duel</button></div></div><div class="rb-som"><span>Sans un mot</span><small>Nouveau</small></div><div class="rb-gr trois">${S.map((s, i) => s.muet ? carte(s, i) : "").join("")}</div><div class="rb-som"><span>Mon album : ${nb} sur ${NB}${nor ? `, ${nor} en or` : ""}</span><div class="jauge"><i style="width:${nb / NB * 100}%"></i></div></div><div class="rb-gr">${S.map((s, i) => s.muet ? "" : carte(s, i)).join("")}</div></div>`;
    const une = $(".une", el); stops.push(pose(une, S[p], false, true, !f[S[p].id])); if (!f[S[p].id]) S[p].mots.filter(m => m.q === "indice").forEach(m => { const x = melange(une, m.t); if (x) stops.push(x.stop); }); el.querySelectorAll(".rb-ca").forEach(c => { const i = +c.dataset.n, v = $(".vig", c); if (!v) return; if (v.matches(".muette")) return stops.push(pose(v, S[i], true, false, true)); /* pas encore résolu : la scène en miniature */ stops.push(pose(v, S[i], true)); finir(v, S[i], true); });
  }

  /* ---- une partie ---- */
  const REM = "ETASINRULOMDPCGBVHF";
  const hasard = g => { let x = [...g].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7); return () => (x = (x * 1664525 + 1013904223) >>> 0) / 4294967296; };
  function tuilesDe(mot, graine) { const r = hasard(graine), l = [...mot], n = l.length < 5 ? 8 : 10; const dispo = [...REM].filter(c => !nu(mot).includes(c)); while (l.length < n) l.push(dispo.splice(Math.floor(r() * Math.min(9, dispo.length)), 1)[0]); for (let k = 0; k < 9; k++) { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } if (!l.join("").includes(mot.slice(0, 2))) break; } return l; }

  function jouer(n, depuis) {
    const s = S[n], ancien = $(".rb-jeu", R); vide(); $(".rb-album", R).hidden = true; $(".rb-album", R).innerHTML = ""; ancien.hidden = false; ancien.classList.remove("gagnee", "aux"); LABO.note("rebus", n, !!duel);
    P = { s, n, fautes: 0, aides: 0, fini: false, trouve: new Set(), melanges: {}, saisie: [], fixe: [], cible: null, tuiles: [], enigme: { fait: false, cle: "" }, essais: s.muet ? 0 : 2, perdu: 0, txt: "" };
    /* nouveau monde : il s'ouvre en rond depuis le bouton touché */
    const F = $(".rb-fonds", R), avant = [...F.children], m = document.createElement("div"); F.appendChild(m); stops.push(pose(m, s, false, false, true)); s.mots.filter(x => x.q === "indice").forEach(x => { const g = melange(m, x.t); if (g) { P.melanges[x.t] = g; stops.push(g.stop); } });
    const b = F.getBoundingClientRect(), x = depuis ? depuis[0] - b.left : b.width / 2, y = depuis ? depuis[1] - b.top : b.height;
    if (!A().reduit && m.animate) { const an = m.animate([{ clipPath: `circle(0px at ${x}px ${y}px)` }, { clipPath: `circle(${Math.hypot(b.width, b.height) + 60}px at ${x}px ${y}px)` }], { duration: 560, easing: "cubic-bezier(.5,0,.3,1)" }); an.onfinish = () => avant.forEach(e => e.remove()); setTimeout(() => avant.forEach(e => e.remove()), 800); } else avant.forEach(e => e.remove());
    entete(); dock(true);
    if (!duel && LABO.debut) LABO.debut(s.id); /* sur le site : la partie est ouverte côté serveur */
    if (duel) robot(); else if (n === 0 && !mem().f[s.id]) $(".mo", m).classList.add("guide");
  }
  function entete() { $(".rb-haut", R).innerHTML = bt("album", "ret", "Retour à l’album") + (duel ? `<div class="rb-duel"><div><b>Toi</b><div class="jauge"><i class="jm"></i></div></div><strong>${duel.moi} à ${duel.lui}</strong><div class="lui"><b>Robot</b><div class="jauge"><i class="jl"></i></div></div></div>` : `<div class="rb-rang"><span>${P.s.muet ? "" : `${P.n + 1}<em>&nbsp;sur ${NB}</em>`}<i class="rb-ets" aria-label="Étoiles restantes">${[0, 1, 2].map(() => '<svg viewBox="0 0 24 24"><path d="M12 2.600l2.900 6 6.500.9-4.700 4.600 1.100 6.500L12 17.500l-5.800 3.100 1.100-6.500L2.600 9.500l6.500-.9z"/></svg>').join("")}</i></span></div>`) + (duel ? "" : bt("aide", "amp", "Indice")) + bson(); }

  /* une erreur est permise ; ensuite les étoiles s'éteignent */
  const note = () => { const e = P.fautes + P.aides; return Math.max(1, (e < 2 ? 3 : e < 5 ? 2 : 1) - P.perdu); };
  const majEt = () => { const n = note(); R.querySelectorAll(".rb-ets svg").forEach((e, i) => e.classList.toggle("off", i >= n)); };
  const aTrouver = m => m.q === "trouve" || m.q === "indice";
  /* trois temps : l'indice, l'énigme des objets, le mot caché */
  const auxObjets = () => P && !P.fini && !P.enigme.fait && P.s.mots.every((m, i) => m.q !== "indice" || P.trouve.has(i));
  const manquants = () => ["indice", "trouve"].flatMap(q => P.s.mots.map((m, i) => i).filter(i => P.s.mots[i].q === q && !P.trouve.has(i)));
  function phrase() {
    if (P.s.muet) return "";
    if (!P.enigme.fait) { const M = P.s.mots, k = M.findIndex(m => m.q === "indice"), l = M.map((m, i) => i).filter(i => M[i].q === "indice"); const mot = i => P.trouve.has(i) ? `<span class="mq fini">${M[i].t}</span>` : `<span class="mq ici" data-t="${i}">${[...M[i].t].map((x, k) => { const c = P.cible !== i ? "" : P.fixe[k] ? x : P.saisie[k] != null ? P.tuiles[P.saisie[k]] : ""; return `<i class="pu ${P.cible === i && P.fixe[k] ? "ok" : c ? "pl" : ""}" data-k="${k}">${c}</i>`; }).join("")}</span>`; const reste = n => n ? '<span class="g sus" aria-label="mots cachés">…</span>' : ""; return `<div class="rb-phr">${reste(k > 0)}${mot(l[0])}${reste(k < M.length - 1)}</div>`; }
    return `<div class="rb-phr">${P.s.mots.map((m, i) => { if (m.q === "tiret") return '<span class="g">-</span>'; if (m.q === "donne" || m.q === "apres" && P.enigme.fait) return `<span class="g ${m.q === "apres" ? "neuf" : ""}">${m.t}</span>`; if (P.trouve.has(i)) return `<span class="mq fini">${m.t}</span>`; const ici = i === P.cible; return `<span class="mq ${ici ? "ici" : ""}" ${ici ? `data-t="${i}"` : ""}>${[...m.t].map((l, k) => { const c = !ici ? "" : P.fixe[k] ? l : P.saisie[k] != null ? P.tuiles[P.saisie[k]] : ""; return `<i class="pu ${ici && P.fixe[k] ? "ok" : c ? "pl" : ""}" data-k="${k}">${c}</i>`; }).join("")}</span>`; }).join("")}</div>`;
  }
  function choisit(i) { P.cible = i; const m = P.s.mots[i].t; P.saisie = Array(m.length).fill(null); P.fixe = Array(m.length).fill(false); P.tuiles = P.melanges[m] ? P.melanges[m].lettres : tuilesDe(m, P.s.id + i); efface(); }
  /* les lettres déjà posées pâlissent dans la scène */
  const efface = () => { const c = P.cible != null && P.s.mots[P.cible].t; Object.entries(P.melanges).forEach(([t, g]) => { if (!P.s.mots.some((m, i) => m.t === t && P.trouve.has(i))) g.prend(c === t ? P.saisie.filter(v => v != null) : []); }); };
  /* quand le plan de travail change de hauteur, la scène glisse au lieu de sauter */
  function glisse(change) { const m = $(".rb-fonds", R).lastElementChild, st = m && $(".st", m); if (!st || A().reduit || !st.animate) { change(); if (m && m.mesure) m.mesure(); return; } const c = () => { const b = st.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2, st.offsetWidth]; }, a = c(); change(); m.mesure(); const b = c(); if (Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 2) return; st.animate([{ translate: `${a[0] - b[0]}px ${a[1] - b[1]}px`, scale: a[2] / b[2] }, { translate: "0px 0px", scale: 1 }], { duration: 420, easing: "cubic-bezier(.3,1.2,.5,1)" }); }
  /* « Je sais ! » : tenter toute l'expression avant d'avoir résolu l'énigme */
  const sais = () => P.essais > 0 && !P.enigme.fait && (duel || Object.keys(mem().f).length > 0) ? '<button class="rb-sais" data-b="sais">Je sais !</button>' : "";
  const ligne = t => { const b = sais(); return t || b ? `<div class="rb-lig">${t}${b}</div>` : ""; };
  function dock(neuf) {
    if (auxObjets()) return dockObjets();
    if (P.cible == null || P.trouve.has(P.cible)) { const m = manquants(); if (m.length) choisit(m[0]); }
    const D = $(".rb-dock", R), nb = P.tuiles.length, col = Math.ceil(nb / 2), ind = P.s.mots[P.cible].q === "indice", debut = !duel && Object.keys(mem().f).length < 3 && !mem().f[P.s.id];
    const dit = !debut ? "" : ind ? "Touche les lettres dans le bon ordre." : "";
    const change = () => { D.style.removeProperty("--h"); D.classList.toggle("bas", ind); D.classList.remove("rien"); D.innerHTML = ligne(dit ? `<p class="rb-dit">${dit}</p>` : "") + phrase() + (ind ? "" : `<div class="rb-tuiles" style="--n:${col}">${P.tuiles.map((l, i) => `<button class="tl ${P.saisie.includes(i) ? "vide" : ""}" data-i="${i}" style="--i:${i}">${l}</button>`).join("")}</div>`); largeur(); };
    if (neuf) { change(); $(".rb-fonds", R).lastElementChild.mesure(); } else glisse(change);
  }
  /* ---- l'énigme : on bouge ou on touche les objets déjà dans la scène (voir rebus-enigmes.js) ---- */
  const F = () => $(".rb-fonds", R).lastElementChild;
  function dockObjets() {
    P.cible = null; P.tuiles = []; P.saisie = []; P.fixe = []; const D = $(".rb-dock", R), debut = Object.keys(mem().f).length < 2 && !mem().f[P.s.id];
    glisse(() => { D.style.removeProperty("--h"); D.classList.add("bas"); D.classList.toggle("rien", !!P.s.muet); D.innerHTML = P.s.muet ? "" : ligne(`<p class="rb-q">${debut ? "Joue avec les objets de l’image." : "Que faire ?"}</p>`) + phrase(); });
    if (C) return; /* on revient du clavier : l'énigme continue */
    C = contexte(); let k = 0; Object.values(C.o).forEach(o => { if (!o.fixe) o.els.forEach(e => { e.classList.add("mv"); e.style.setProperty("--r", k); e.style.setProperty("--rot", e.style.rotate || "0deg"); }); k++; }); $(".rb-jeu", R).classList.add("aux"); if (C.E.debut) C.E.debut(C);
  }
  /* le clavier de « Je sais ! » : Valider à gauche, Effacer à droite */
  const ouvreSais = msg => { P.ouvre = true; P.txt = ""; glisse(() => { const D = $(".rb-dock", R), t = (l, c = "") => `<button class="kc ${c}" data-c="${l}">${l}</button>`; D.classList.add("bas"); D.innerHTML = `<div class="rb-dire"><span></span><button class="ib" data-b="ferme" aria-label="Revenir au jeu"><svg viewBox="0 0 24 24">${IC.x}</svg></button></div>${duel || mem().f[P.s.id] ? "" : '<p class="rb-mise">Juste : carte en or. Faux : − 1 étoile.</p>'}<div class="rb-clav">${["AZERTYUIOP", "QSDFGHJKLM", "WXCVBN"].map(l => `<div>${[...l].map(x => t(x)).join("")}</div>`).join("")}<div><button class="kc ok" data-c="ok">Valider</button><button class="kc esp" data-c=" " aria-label="Espace"></button><button class="kc ef" data-c="ef">Effacer</button></div></div>`; }); majDire(msg); };
  const fermeSais = () => { P.ouvre = false; dock(); };
  const majDire = msg => { const e = $(".rb-dire span", R); if (!e) return; e.innerHTML = P.txt ? "" : `<em>${msg || "Écris toute l’expression"}</em>`; if (P.txt) e.textContent = P.txt; e.style.fontSize = P.txt ? Math.max(12, Math.min(20, (e.clientWidth - 22) / (P.txt.length * .68))) + "px" : ""; e.classList.toggle("plein", !!P.txt); };
  /* les petits mots et le mot déjà visible sont facultatifs, les accents et les espaces aussi */
  const lettres = t => nu(t.toUpperCase()).replace(/Œ/g, "OE").replace(/[^A-Z]/g, "");
  const juste = t => new RegExp("^" + P.s.mots.filter(m => m.q !== "tiret").map(m => { const l = lettres(m.t); return m.q === "indice" || /^(L|LE|LA|LES|UN|UNE|DU|EN|A|I|SUR)$/.test(l) ? `(?:${l})?` : l; }).join("") + "$").test(lettres(t));
  function frappe(k) {
    if (k === "ok") return valide(); if (k === "ef") P.txt = P.txt.slice(0, -1); else if (k === " ") { if (P.txt && !P.txt.endsWith(" ")) P.txt += " "; } else if (P.txt.length < 34) P.txt += k; else return; A().son.touche(k === "ef" ? 0 : 3); vibre(4); majDire();
  }
  function valide() {
    if (!lettres(P.txt)) return; if (juste(P.txt)) return devine(); P.essais--; P.perdu++; majEt(); A().son.non(); vibre([10, 40, 10]); A().secoue($(".rb-dire", R)); P.txt = ""; const id = P;
    if (P.essais) return majDire("Non. Encore un essai."); majDire("Non. Résous l’énigme !"); plus(() => { if (P === id && P.ouvre && !P.fini) fermeSais(); }, 1100);
  }
  /* trouvé avant l'énigme : la scène se réveille d'un coup, la carte est en or */
  function devine() {
    P.ouvre = false; P.or = !duel && !mem().f[P.s.id]; P.s.mots.forEach((m, i) => { if (aTrouver(m)) P.trouve.add(i); }); Object.values(P.melanges).forEach(g => g.range()); C = null; main = null; P.enigme.fait = true; P.cible = null; $(".rb-jeu", R).classList.remove("aux"); eveille(F(), P.s); A().son.mot(); vibre([14, 40, 20]); if (duel) avance();
    glisse(() => { const D = $(".rb-dock", R); D.classList.remove("bas"); D.innerHTML = phrase(); }); fin(1000);
  }
  addEventListener("keydown", e => { if (P && P.ouvre && !P.fini && e.key === " ") { e.preventDefault(); frappe(" "); } });

  /* ce qu'une énigme peut faire */
  function contexte() {
    const f = F(), st = $(".st", f), id = P, E = RE[P.s.id], c = { f, st, E, v: {}, o: {} }, u = () => st.offsetWidth / 360, vif = () => P === id && !P.fini && !P.enigme.fait;
    Object.entries(E.obj).forEach(([k, d]) => { const els = [...f.querySelectorAll(d.s)], s = els[0].style, a = d.a || [parseFloat(s.left) * 3.6, parseFloat(s.top) * 3.6], o = d.o || [0, 0]; c.o[k] = { k, els, a, tap: d.tap, axe: d.axe, fixe: !!d.fixe, p: [a[0] + o[0], a[1] + o[1]], b: [a[0] + o[0], a[1] + o[1], o[2], o[3]] }; });
    c.versU = (x, y) => { const r = st.getBoundingClientRect(); return [(x - r.left) / u(), (y - r.top) / u()]; };
    c.centre = s => { const b = (typeof s === "string" ? $(s, f) : s).getBoundingClientRect(); return c.versU(b.left + b.width / 2, b.top + b.height / 2); };
    c.bord = e => { const b = e.getBoundingClientRect(); return [c.versU(b.left, 0)[0], c.versU(b.right, 0)[0]]; };
    c.xy = k => c.o[k].p; const ar = v => +v.toFixed(1);
    c.met = (k, x, y, s, a) => { const o = c.o[k]; o.p = [x, y]; o.els.forEach(e => place(e, ar(x - o.a[0]), ar(y - o.a[1]), s, a)); if (a != null) o.els.forEach(e => e.style.setProperty("--rot", a + "deg")); };
    c.base = (k, x, y, s, a) => { const b = c.o[k].b; c.o[k].b = [x, y, s == null ? b[2] : s, a == null ? b[3] : a]; c.met(k, x, y, s, a); };
    c.retour = k => c.met(k, ...c.o[k].b);
    c.cache = k => { c.o[k].fait = true; c.o[k].els.forEach(e => e.classList.add("fait")); }; c.montre = k => { c.o[k].fait = false; c.o[k].els.forEach(e => e.classList.remove("fait")); }; c.fixe = k => { c.o[k].fixe = true; c.o[k].els.forEach(e => e.classList.remove("mv")); };
    c.cl = (n, v = true) => { f.classList.toggle(n, !!v); if (typeof v === "number") c.apres(v, () => f.classList.remove(n)); };
    c.apres = (ms, g) => plus(() => { if (vif()) g(); }, ms); c.toutes = (ms, g) => { const h = setInterval(() => { if (!vif()) return clearInterval(h); if (!document.hidden) g(); }, ms); stops.push(() => clearInterval(h)); };
    c.son = n => A().son.touche(n); c.bien = n => { A().son.touche(4 + n * 2); vibre(12); };
    c.tremble = k => { const e = c.o[k].els[0]; if (e.animate && !A().reduit) { const a = parseFloat(e.style.rotate) || 0; e.animate([0, -7, 6, -3, 0].map(d => ({ rotate: a + d + "deg" })), { duration: 240 }); } };
    c.non = k => { P.fautes++; majEt(); A().son.non(); vibre([10, 40, 10]); if (st.animate && !A().reduit) st.animate([0, -11, 10, -7, 5, 0].map(d => ({ translate: d + "px 0px" })), { duration: 360 }); if (k) c.apres(170, () => c.retour(k)); };
    /* une erreur qui s'explique : l'objet passe par ces points sous nos yeux, puis revient */
    c.rate = (k, pts, ms) => { P.fautes++; majEt(); A().son.non(); vibre([10, 40, 10]); c.occupe = true; f.classList.add("rate"); f.style.setProperty("--ms", ms + "ms"); if (A().reduit) pts = pts.slice(-1); pts.forEach((p, i) => i ? c.apres(i * ms, () => c.met(k, ...p)) : c.met(k, ...p)); c.apres(pts.length * ms + 90, () => { f.classList.remove("rate"); const b = c.o[k].b; c.met(k, b[0], b[1], b[2] == null ? 1 : b[2], b[3] || 0); c.occupe = false; }); };
    c.regard = (x, y) => { c.v.regard = true; f.querySelectorAll(".yx").forEach(e => { const [a, b] = c.centre(e), d = Math.hypot(x - a, y - b) || 1; e.style.setProperty("--px", (1.35 * (x - a) / d).toFixed(2)); e.style.setProperty("--py", (1.35 * (y - b) / d).toFixed(2)); }); };
    c.melange = l => l.map(v => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(v => v[1]);
    c.fin = k => { if (vif()) bonGeste(k); };
    return c;
  }
  /* l'objet le plus proche du doigt */
  function vise(e) {
    if (C.occupe) return null;
    const [x, y] = C.versU(e.clientX, e.clientY); if (C.E.vise) { const k = C.E.vise(C, x, y); if (k !== undefined) return k; }
    let m = null, dm = 1e9; Object.values(C.o).forEach(o => { if (o.fait || o.fixe) return; o.els.forEach(el => { const b = el.getBoundingClientRect(), dx = Math.max(0, b.left - e.clientX, e.clientX - b.right), dy = Math.max(0, b.top - e.clientY, e.clientY - b.bottom), d = Math.hypot(dx, dy) + Math.hypot(b.left + b.width / 2 - e.clientX, b.top + b.height / 2 - e.clientY) * .3; if (Math.hypot(dx, dy) < 32 && d < dm) { dm = d; m = o.k; } }); }); return m;
  }
  function prend(e) {
    const k = vise(e), [x, y] = C.versU(e.clientX, e.clientY), E = C.E;
    if (!k) { if (E.libre && !C.occupe) { main = { P, libre: 1, id: e.pointerId }; E.libre(C, "debut", x, y); } return; }
    const o = C.o[k]; if (o.tap) { vibre(6); return E.touche(C, k); }
    o.els.forEach(q => q.classList.add("tenu")); if (E.prend) E.prend(C, k, x, y); const b = o.els[0].getBoundingClientRect(), petit = e.pointerType === "touch" && o.axe !== "x" && b.height < 100 && b.width < 150; main = { P, k, x, y, id: e.pointerId, p: [...o.p], haut: petit ? 52 / (C.st.offsetWidth / 360) : 0 }; A().son.touche(3); vibre(5);
  }
  function bougeObjet(e) {
    if (!main || e.pointerId !== main.id) return; if (P !== main.P || !C) { main = null; return; } const [x, y] = C.versU(e.clientX, e.clientY); if (main.libre) return C.E.libre(C, "bouge", x, y);
    const dx = x - main.x, dy = C.o[main.k].axe === "x" ? 0 : y - main.y; if (Math.hypot(dx, dy) > 6) main.bouge = true; C.met(main.k, main.p[0] + dx, main.p[1] + dy - main.haut * Math.min(1, Math.hypot(dx, dy) / 26)); /* un petit objet se tient au-dessus du doigt, pour rester visible */ if (C.E.bouge) C.E.bouge(C, main.k, ...C.xy(main.k));
  }
  function lacheObjet(e) {
    if (!main || e.pointerId !== main.id) return; const m = main; main = null; if (P !== m.P || !C || m.libre) return; const o = C.o[m.k]; o.els.forEach(q => q.classList.remove("tenu"));
    if (e.type === "pointercancel") { if (C.E.prend) return C.E.lache(C, m.k, ...o.p); return C.retour(m.k); } if (!m.bouge && !C.E.prend) { C.retour(m.k); return C.tremble(m.k); } C.E.lache(C, m.k, ...o.p);
  }
  function bonGeste(k) {
    if (P.enigme.fait) return; const id = P, f = F(), V = $(".rb-vue", R), r = V.getBoundingClientRect(), b = (k ? C.o[k].els[0] : $(".st", f)).getBoundingClientRect(); P.enigme.fait = true; C = null; main = null; $(".rb-jeu", R).classList.remove("aux"); eveille(f, P.s); A().son.mot(); vibre([14, 40, 20]); if (duel) avance();
    if (V.animate && !A().reduit) { const i = document.createElement("i"); i.className = "onde"; i.style.left = b.left + b.width / 2 - r.left + "px"; i.style.top = b.top + b.height / 2 - r.top + "px"; V.appendChild(i); i.animate([{ transform: "scale(.6)", opacity: 1 }, { transform: "scale(9)", opacity: 0 }], { duration: 620, easing: "cubic-bezier(.1,.6,.4,1)" }).onfinish = () => i.remove(); }
    /* un temps pour voir la scène vivre, puis on écrit */
    plus(() => { if (P !== id || P.fini) return; if (manquants().length) return dock(); if (!P.s.muet) glisse(() => { const D = $(".rb-dock", R); D.classList.remove("bas"); D.innerHTML = phrase(); }); fin(P.s.muet ? 300 : 650); }, A().reduit ? 150 : 1100);
  }
  /* l'ampoule montre le prochain geste ; si on appuie encore, elle le fait */
  function aideObjet() {
    if (main || C.occupe) return; const c = C, E = c.E, e = P.enigme, s = E.suite(c), cle = E.direct || s[0] === "attend" ? "x" : s[0] + s[1], encore = e.cle === cle; e.cle = encore ? "" : cle; P.aides++; majEt(); A().son.touche(6);
    if (s[0] === "tour" || cle === "x") { if (encore) return c.fin(); if (s[0] === "tour") { let n = 0; const t0 = c.v.t; const h = () => { n++; c.st.tour = t0 + Math.sin(Math.min(1, n / 60) * Math.PI) * 1.4; if (n < 60) c.apres(22, h); }; return h(); } return Object.keys(c.o).filter(k => !c.o[k].fixe).forEach(k => c.tremble(k)); }
    if (s[0] === "tape") return encore ? E.touche(c, s[1]) : [0, 280, 560].forEach(t => c.apres(t, () => c.tremble(s[1])));
    const [, k, x, y] = s, [a, b] = c.xy(k); if (!encore) { c.met(k, a + (x - a) * .6, b + (y - b) * .6); return c.apres(900, () => c.retour(k)); }
    if (E.prend) E.prend(c, k, a, b); c.met(k, x, y); if (E.bouge) E.bouge(c, k, x, y); c.apres(430, () => E.lache(c, k, x, y));
  }

  /* le mot en cours est grand, les autres sont petits : la phrase tient sur trois lignes */
  function largeur() { const ph = $(".rb-phr", R), D = $(".rb-dock", R); if (!ph || P.cible == null) return; const w = D.clientWidth - 28 - ph.querySelectorAll(".sus").length * 38, long = P.s.mots[P.cible].t.length; let t = Math.min(40, Math.floor((w - 8 - (long - 1) * 4) / long)); const max = innerHeight < 620 ? 122 : 158; ph.style.setProperty("--w", t + "px"); while (t > 25 && ph.offsetHeight > max) { t--; ph.style.setProperty("--w", t + "px"); } }
  function rafraichit() { const v = $(".rb-phr", R); if (!v) return; const w = v.style.getPropertyValue("--w"); v.outerHTML = phrase(); $(".rb-phr", R).style.setProperty("--w", w); R.querySelectorAll(".tl").forEach((e, i) => e.classList.toggle("vide", P.saisie.includes(i))); efface(); if (duel) avance(); }

  /* un élément vole d'un endroit à l'autre */
  function vole(de, vers, texte, style, fini) { if (A().reduit || !de || !vers) return fini && fini(); const a = de.getBoundingClientRect(), b = vers.getBoundingClientRect(), v = document.createElement("div"); v.className = "vol"; v.textContent = texte; v.style.cssText = `left:${b.left}px;top:${b.top}px;width:${b.width}px;height:${b.height}px;${style}`; R.appendChild(v); const dx = a.left + a.width / 2 - b.left - b.width / 2, dy = a.top + a.height / 2 - b.top - b.height / 2, k = Math.min(3.2, Math.max(1, a.height / b.height)); v.animate([{ transform: `translate(${dx}px,${dy}px) scale(${k})` }, { transform: `translate(${dx * .45}px,${dy * .45 - 34}px) scale(${1 + (k - 1) * .4})`, offset: .5 }, { transform: "none" }], { duration: 300, easing: "cubic-bezier(.4,0,.3,1)" }).onfinish = () => { v.remove(); fini && fini(); }; }

  /* on attrape les lettres de l'indice dans la scène */
  function toucheScene(e) {
    if (!P || P.fini || e.target.closest(".rb-haut")) return; if (P.ouvre) return fermeSais(); if (auxObjets()) return main || e.button || !C ? null : prend(e); const i = P.s.mots.findIndex((m, k) => m.q === "indice" && !P.trouve.has(k)), el = e.target.closest(".mo[data-m]");
    if (i < 0 || !P.melanges[P.s.mots[i].t]) { if (!el) return; el.classList.remove("pris"); void el.offsetWidth; el.classList.add("pris"); setTimeout(() => el.classList.remove("pris"), 450); return A().son.touche(2); }
    if (P.cible !== i) { choisit(i); dock(); } const v = P.melanges[P.s.mots[i].t].proche(e.clientX, e.clientY); if (v) met(v[0], v[1]);
  }
  function met(i, depuis) {
    if (P.fini || P.saisie.includes(i)) return; const k = P.saisie.findIndex((v, j) => v == null && !P.fixe[j]); if (k < 0) return; const g = P.melanges[P.s.mots[P.cible].t], tuile = depuis || (g ? g.ou(i) : $(`.tl[data-i="${i}"]`, R)), id = P; R.querySelectorAll(".guide").forEach(e => e.classList.remove("guide"));
    P.saisie[k] = i; A().son.touche(k * 2); vibre(6); rafraichit(); const c = $(`.mq.ici .pu[data-k="${k}"]`, R); if (c && tuile) { c.style.visibility = "hidden"; vole(tuile, c, P.tuiles[i], "background:#fff3df;color:#5b2a91;box-shadow:inset 0 -4px 0 #e2b97a", () => { c.style.visibility = ""; }); }
    if (P.saisie.every((v, j) => v != null || P.fixe[j])) setTimeout(() => { if (P === id) juge(); }, A().reduit ? 0 : 320);
  }
  function retire(k) { if (P.fini || P.saisie[k] == null) return; P.saisie[k] = null; A().son.touche(0); rafraichit(); }
  function juge() {
    if (P.fini || P.saisie.some((v, j) => v == null && !P.fixe[j])) return; const mot = P.s.mots[P.cible].t, bon = [...mot].map((l, k) => P.fixe[k] || P.tuiles[P.saisie[k]] === l);
    if (bon.every(Boolean)) return motTrouve();
    P.fautes++; majEt(); A().son.non(); vibre([10, 40, 10]); A().secoue($(".mq.ici", R)); const id = P; setTimeout(() => { if (P !== id) return; bon.forEach((b, k) => { if (b) P.fixe[k] = true; else P.saisie[k] = null; }); rafraichit(); }, 340);
  }
  function motTrouve() {
    const c = P.s.mots[P.cible], t = c.t; P.s.mots.forEach((m, i) => { if (m.t === t && aTrouver(m)) P.trouve.add(i); }); A().son.mot(); vibre(14);
    if (P.melanges[t]) { P.melanges[t].range(); R.querySelectorAll(`.rb-fonds>:last-child .mo[data-m="${t}"]`).forEach(e => { setTimeout(() => e.classList.add("pris"), 420); setTimeout(() => e.classList.remove("pris"), 900); }); }
    P.cible = null; if (auxObjets() || manquants().length) { dock(); if (duel) avance(); } else { rafraichit(); fin(); }
  }
  function aide() { if (P.fini) return; if (auxObjets()) return C && !P.ouvre && aideObjet(); if (P.cible == null || P.ouvre) return; P.aides++; majEt(); const mot = P.s.mots[P.cible].t; const k = [...mot].findIndex((l, j) => !P.fixe[j] && !(P.saisie[j] != null && P.tuiles[P.saisie[j]] === l)); if (k < 0) return; let i = P.tuiles.findIndex((l, j) => l === mot[k] && !P.saisie.includes(j)); if (i < 0) i = P.saisie.find(v => v != null && P.tuiles[v] === mot[k]); const a = P.saisie.indexOf(i); if (a >= 0) P.saisie[a] = null; P.saisie[k] = i; P.fixe[k] = true; A().son.touche(6); rafraichit(); const id = P; if (P.saisie.every((v, j) => v != null || P.fixe[j])) setTimeout(() => { if (P === id) juge(); }, 260); }

  function fin(attente) {
    if (P.fini || !P.enigme.fait || manquants().length) return;
    P.fini = true; const n = note(), M = mem(); plus(() => victoire(duel ? null : n), attente || 420);
    if (!duel) { M.suite = n === 3 ? (M.suite || 0) + 1 : 0; M.f[P.s.id] = Math.max(M.f[P.s.id] || 0, n); if (P.or) (M.or = M.or || {})[P.s.id] = 1; LABO.garde(); } else { duel.moi++; duel.clos = true; }
  }
  function fete() { if (A().reduit) return; const V = $(".rb-vue", R), w = V.clientWidth, h = V.clientHeight, C = ["#ffd23f", "#fff3df", "#ff6b6b", "#39d3b9", "#b98cff"]; for (let i = 0; i < 26; i++) { const c = document.createElement("i"); c.className = "cf"; c.style.cssText = `left:${w / 2}px;top:${h * .62}px;background:${C[i % 5]}`; V.appendChild(c); const a = -Math.PI / 2 + (i / 25 - .5) * 2.7, d = h * (.5 + (i * 7 % 10) / 22), x = Math.cos(a) * d * .8, y = Math.sin(a) * d; c.animate([{ transform: "scale(.4)" }, { transform: `translate(${x}px,${y}px) rotate(${i * 50}deg)`, offset: .42, easing: "ease-in" }, { transform: `translate(${x * 1.16}px,${h * .5}px) rotate(${i * 110}deg)`, opacity: .9 }], { duration: 1500 + i * 22, easing: "cubic-bezier(.1,.7,.3,1)" }).onfinish = () => c.remove(); } }
  function carteFin(titre, texte, et, bts, serie) { const D = $(".rb-dock", R); D.classList.remove("rien", "bas"); D.style.setProperty("--h", D.offsetHeight + "px"); D.innerHTML = `<div class="rb-fin" aria-live="polite">${et ? etoiles(et) : ""}<h3>${titre}</h3><p>${texte}</p><p class="rb-pts" hidden></p>${serie ? `<span class="serie">${serie}</span>` : ""}<div class="rb-bt">${bts.map(([k, t], i) => `<button class="gros${i ? " b" : ""}" data-b="${k}">${t}</button>`).join("")}</div></div>`; const g = $(".gros", D); g && g.focus({ preventScroll: true }); }
  function victoire(et) {
    const F = $(".rb-fonds", R).lastElementChild; finir(F, P.s); $(".rb-jeu", R).classList.add("gagnee"); fete(); A().son.gagne(); vibre([12, 50, 22]); const dit = P.s.dit;
    if (duel) { entete(); const g = duel.moi === 3; return carteFin(dit, (g ? "Tu gagnes le duel, " : "Manche pour toi, ") + duel.moi + " à " + duel.lui + ".", 0, g ? [["revanche", "Revanche"], ["album", "Album"]] : [["manche", "Manche suivante"]]); }
    entete(); majEt(); const s = mem().suite; carteFin(dit, P.s.sens, et, S.every(x => !!x.muet !== !!P.s.muet || mem().f[x.id]) ? [["album", "Voir l’album"]] : [["suite", "Suivant"], ["album", "Album"]], P.or ? "Carte en or" : s > 2 ? s + " fois 3 étoiles de suite" : "");
    if (LABO.fini) LABO.fini({ id: P.s.id, et, or: !!P.or }, $(".rb-pts", R));
  }

  /* ---- duel contre le robot ---- */
  function lanceDuel() { duel = { moi: 0, lui: 0, no: 0, clos: false, ordre: [...S.keys()].filter(i => !S[i].muet).map(i => [Math.random(), i]).sort((a, b) => a[0] - b[0]).map(x => x[1]) }; }
  const longueur = () => 12 + P.s.mots.filter(aTrouver).reduce((a, m) => a + m.t.length, 0); /* l'énigme compte comme douze lettres */
  const avance = () => { const j = $(".jm", R); if (j && P) { const T = longueur(), f = (P.enigme.fait ? 12 : 0) + P.s.mots.reduce((a, m, i) => a + (P.trouve.has(i) ? m.t.length : 0), 0) + (P.cible != null ? P.fixe.filter(Boolean).length : 0); j.style.width = f / T * 100 + "%"; } };
  function robot() { const T = longueur(), but = (12 + T * 1.6 + Math.random() * 10) * 1000, id = P, t0 = performance.now(); const pas = () => { if (P !== id || P.fini) return; const x = Math.min(1, (performance.now() - t0) / but), j = $(".jl", R); if (j) j.style.width = Math.floor(x * T) / T * 100 + "%"; if (x < 1) return plus(pas, 250); P.fini = true; duel.lui++; A().son.perdu(); entete(); const g = duel.lui === 3; carteFin(P.s.dit, (g ? "Le robot gagne le duel, " : "Le robot trouve en premier, ") + duel.lui + " à " + duel.moi + ".", 0, g ? [["revanche", "Revanche"], ["album", "Album"]] : [["manche", "Manche suivante"]]); }; plus(pas, 250); }

  /* ---- gestes ---- */
  function clic(e) {
    const ou = [e.clientX || innerWidth / 2, e.clientY || innerHeight], c = e.target.closest("[data-b],[data-n],[data-m],[data-i],[data-t],[data-c]"); if (!c) return; const d = c.dataset;
    if (d.n != null && c.classList.contains("rb-ca")) { duel = null; return jouer(+d.n, ou); }
    if (d.b) {
      if (d.b === "sortir") return LABO.accueil(); if (d.b === "son") { LABO.coupe(); c.outerHTML = bson(); return; }
      if (d.b === "jouer") { duel = null; return jouer(prochain(), ou); } if (d.b === "duel" || d.b === "revanche") { lanceDuel(); return jouer(duel.ordre[0], ou); }
      if (d.b === "manche") { duel.no++; duel.clos = false; return jouer(duel.ordre[duel.no % NB], ou); } if (d.b === "album") return album(); if (d.b === "sais") return P && !P.fini && P.essais > 0 && ouvreSais(); if (d.b === "ferme") return P && P.ouvre && fermeSais(); if (d.b === "aide") return P && aide();
      if (d.b === "suite") { let k = P.n; do k = (k + 1) % S.length; while ((!!S[k].muet !== !!P.s.muet || mem().f[S[k].id]) && k !== P.n); return jouer(k, ou); }
      return;
    }
    if (!P) return; if (d.c) return P.ouvre && !P.fini && P.essais > 0 && frappe(d.c); if (d.m) return; if (d.i) return met(+d.i);
    if (d.t) { const i = +d.t; if (P.fini || P.trouve.has(i)) return; if (i !== P.cible) { choisit(i); return dock(); } const pu = e.target.closest(".pu"); if (pu && !P.fixe[+pu.dataset.k]) retire(+pu.dataset.k); }
  }
  function touche(k) { if (!P) return; if (P.ouvre && !P.fini) return P.essais > 0 && frappe(k); if (P.fini) { if (k === "ok") { const g = $(".rb-dock .gros", R); g && g.click(); } return; } if (k === "ef") { const j = P.saisie.map((v, i) => v != null && !P.fixe[i] ? i : -1).filter(i => i >= 0).pop(); if (j != null) retire(j); return; } if (k.length !== 1) return; const i = P.tuiles.findIndex((l, j) => (nu(l) === k || l === "Œ" && k === "O") && !P.saisie.includes(j)); if (i >= 0) met(i); }

  LABO.jeu("rebus", {
    nom: "Rébus Pop", nb: S.length, note: 28, grand: 1, phrase: "Remets les lettres dans l’ordre, joue avec les objets, trouve l’expression.",
    vitrine: el => { const s = S.find(s => s.id === "pot"); pose(el, s, false, true); melange(el, "TOURNER"); },
    plein(n, enDuel) { base(); if (n == null) return album(); if (enDuel) { lanceDuel(); return jouer(duel.ordre[0]); } duel = null; jouer(n); },
    ferme() { vide(); duel = null; if (R) R.hidden = true; }, touche
  });
  window.LABO_REBUS = { S, NB, enAlbum: () => !!R && !R.hidden && !$(".rb-album", R).hidden, etat: () => ({ P, duel }), album, enigme: () => C };
}
