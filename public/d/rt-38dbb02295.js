/* Motipop — l'appli « temps réel » (29/11) : présence dans le salon, invitations à un défi, choix des joueurs à défier.
   Chargé par l'appli (/appli) ET par les jeux d'action (/tranche, /vraifaux) : une invitation arrive où qu'on soit.
   window.RT : api, salon(), ou(x), ecoute(fn), choisir(jeu, niv), va(go), dernier. */
(function () {
  "use strict";
  const $ = s => document.querySelector(s);
  const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const N = " ";
  const LS = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };
  const SS = { get: k => { try { return sessionStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { sessionStorage.setItem(k, v); } catch (e) {} } };
  const moi = () => { try { const m = JSON.parse(LS.get("fl-me") || "null"); return m && m.name && m.token ? m : null; } catch (e) { return null; } };
  const JEUX = { vf: "Vrai ou faux", tm: "Tranche-mots", mg: "Magnético", mm: "Mots mêlés", fl: "Mots fléchés", ml: "Mot libre", bm: "Bombe à mots" };
  const MAXJ = { vf: 6, tm: 6, mg: 6, mm: 6, fl: 6, ml: 2, bm: 2, py: 2 };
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
  // ---------- icônes au trait (même dessin que la barre d'onglets : trait 2, bouts arrondis, couleur du texte) ----------
  const ICP = {
    bp: '<circle cx="8" cy="6.5" r="3.600"/><path d="M3 21V12.500l18 8.500z"/>',
    lr: '<circle cx="12" cy="12" r="9.3"/><path d="M12 6.5l5 5.5-5 5.500-5-5.500"/>',
    lp: '<rect x="3.5" y="9" width="11" height="6.5" rx="2"/><path d="M17.5 12.2h4M19.5 9.8l2.2 2.4-2.2 2.4M4 4.5h9M4 19.5h9"/>',
    rb: '<circle cx="7.8" cy="8" r="4"/><circle cx="16.2" cy="8" r="4"/><path d="M8.6 8.200v.1M17 8.200v.1M4 20v-4.500M9.300 20v-4.500M14.700 20v-4.500M20 20v-4.500"/>',   // 30/12 : Rébus Pop, deux yeux sur un mot
    cs: '<rect x="3.5" y="3.5" width="7.5" height="7.5" rx="2"/><rect x="13" y="8" width="7.5" height="7.5" rx="2"/><path d="M7.2 14v6M4.5 17.5 7.2 20l2.7-2.5"/>',
    reglage: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>',   // 19/12 : Confort de jeu (curseurs)
    groupe: '<circle cx="9" cy="8" r="3.2"/><path d="M3 19.5a6 6 0 0 1 12 0"/><circle cx="17" cy="9" r="2.6"/><path d="M15.5 14.2A5 5 0 0 1 21 19"/>',
    eclair: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
    bombe: '<circle cx="11" cy="14" r="7"/><path d="m15.5 9.5 2-2"/><path d="M17.5 7.5c.5-2 2-3 3.5-2.5"/><path d="M8 12a3 3 0 0 1 2-2"/>',   // 05/12 : Magnético
    coeur: '<path d="M12 20s-7-4.4-9-9a4.8 4.8 0 0 1 9-3 4.8 4.8 0 0 1 9 3c-2 4.6-9 9-9 9z"/>',
    medaille: '<circle cx="12" cy="15" r="6"/><path d="M8.5 10.2 5 3h4.5l2.5 5M15.5 10.2 19 3h-4.5L12 8"/><path d="m12 12.6.9 1.8 2 .3-1.45 1.4.35 2-1.8-.95-1.8.95.35-2-1.45-1.4 2-.3z"/>',
    flocon: '<path d="M12 2v20M4 7l16 10M20 7 4 17"/><path d="m9.5 4 2.5 2 2.5-2M9.5 20l2.5-2 2.5 2"/>',
    joy: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5"/><path d="M12 3.5v2M12 18.5v2M3.5 12h2M18.5 12h2"/>',
    defi: '<path d="M14.5 17.5 3 6V3h3l11.5 11.5"/><path d="m13 19 6-6"/><path d="m16 16 4 4"/><path d="M9.5 17.5 21 6V3h-3L6.5 14.5"/><path d="m11 19-6-6"/><path d="m8 16-4 4"/>',
    envoi: '<path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    cle: '<circle cx="7.5" cy="15.5" r="4.5"/><path d="m10.7 12.3 9.3-9.3"/><path d="m16 7 3 3"/><path d="m19 4 2 2"/>',
    livre: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>',
    flamme: '<path d="M12 22c4 0 7-2.8 7-7 0-3-1.6-5.4-3.5-7.4-.4 2-1.6 3.4-3 4C13 8 12 5 9.5 2c-.3 3.5-4.5 6.4-4.5 11.5C5 18.5 8 22 12 22z"/>',
    couronne: '<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/>',
    trophee: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',
    cible: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    enigme: '<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>',
    juste: '<path d="M20 6 9 17l-5-5"/>',
    pause: '<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>',
    maison: '<path d="M3 11.2 12 4l9 7.2"/><path d="M5.5 10v9.2h4.8v-5.6h3.4v5.6h4.8V10"/>',
    faux: '<path d="M18 6 6 18M6 6l12 12"/>',
    droite: '<path d="M4 12h15M13 6l6 6-6 6"/>',
    bas: '<path d="M12 4v15M6 13l6 6 6-6"/>',
    etoile: '<path d="m12 3 2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.5 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z"/>',
    vf: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="m8 12 3 3 5-6"/>',
    tm: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12"/>',
    mg: '<path d="m6 15-4-4 6.75-6.77a7.79 7.79 0 0 1 11 11L13 22l-4-4 6.39-6.36a2.14 2.14 0 0 0-3-3L6 15"/><path d="m5 8 4 4"/><path d="m12 15 4 4"/>',
    mm: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    fl: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M7 12h9M13 9l3 3-3 3"/>',
    ml: '<path d="M3 18 7.5 6 12 18M4.7 14h5.6"/><path d="M14.5 12.5a3 3 0 0 1 5.5 1.5v4M20 15.5h-3a2 2 0 0 0 0 3h3"/>',
    sp: '<path d="M3 18c2.5 0 4-1.5 4-3.5S5 11 5 8.5a3.5 3.5 0 0 1 7 0c0 2.5-2 4-2 6a3.5 3.5 0 0 0 7 0V8"/><circle cx="17" cy="5.5" r="2"/>',
    md: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  };
  ICP.son = '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/>'; ICP.cloche = '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/>'; ICP.lune = '<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/>';
  ICP.bm = ICP.bombe;   // 05/12 : Bombe à mots
  const icone = (n, cls) => '<svg class="ic' + (cls ? " " + cls : "") + '" viewBox="0 0 24 24" aria-hidden="true">' + (ICP[n] || ICP.etoile) + "</svg>";
  const peintIcones = () => document.querySelectorAll("[data-ic]:not([data-ic-ok])").forEach(e => { e.setAttribute("data-ic-ok", ""); e.insertAdjacentHTML("afterbegin", icone(e.dataset.ic)); });
  // 29/11 : nombres à la française (virgule, arrondi au dixième) pour les points gagnés : « +4 pts », « +31,3 pts »
  // 30/11 : hauteur réelle de l'écran (dans l'appli installée, 100dvh dépassait sous la barre de navigation d'Android et coupait les boutons du bas)
  const hv = () => document.documentElement.style.setProperty("--hv", window.innerHeight + "px");
  hv(); addEventListener("resize", hv); addEventListener("orientationchange", () => setTimeout(hv, 300));
  const nb = n => (Math.round((+n || 0) * 10) / 10).toLocaleString("fr-FR");
  // 04/12 : sélecteur de niveau commun à tous les jeux. Choisir un niveau ne lance rien : il est seulement retenu et coché.
  // La partie se lance avec « Jouer seul », « Défier des joueurs du salon » ou « Défier un inconnu ».
  function niveaux(el, liste, choisi, change) {
    if (!liste.some(x => x[0] === choisi)) choisi = (liste.find(x => x[0] === "normal") || liste[0])[0];
    el.setAttribute("role", "radiogroup"); el.setAttribute("aria-label", "Niveau");
    el.innerHTML = liste.map(([v, t]) => '<button type="button" class="btn niv" role="radio" data-v="' + v + '"><span class="niv-ok" aria-hidden="true">✓</span>' + t + "</button>").join("");
    const peint = v => el.querySelectorAll("button").forEach(b => { const on = b.dataset.v === v; b.classList.toggle("choisi", on); b.setAttribute("aria-checked", on ? "true" : "false"); });
    peint(choisi); el.querySelectorAll("button").forEach(b => b.onclick = () => { peint(b.dataset.v); if (change) change(b.dataset.v); });
    return choisi;
  }
  // 05/12 : médailles (bronze = Facile, argent = Normal, or = Difficile, après 5 parties réussies) — ligne de fin de partie et pastilles
  const MEDN = { bronze: "de bronze", argent: "d'argent", or: "d'or" }, NIVX = { facile: "Facile", normal: "Normal", difficile: "Difficile" };
  // points d'une partie : au classement avec un pseudo, gardés pour plus tard en invité
  const finPts = r => r.gain > 0 ? "<br><b>+" + nb(r.gain) + N + "pts</b> " + (r.invite ? "gardés" : "au classement") : r.plafond ? "<br>Plafond du jour atteint pour ce jeu." : "";
  function finMed(r) {
    if (!r || !r.med) return ""; const m = r.med, mult = r.mult && r.mult !== 1 ? '<span class="fin-mult">' + (NIVX[r.niv] || "") + " : points ×" + String(r.mult).replace(".", ",") + "</span>" : "";
    const t = m.nouvelle ? "Médaille " + MEDN[m.type] + " gagnée" + N + "!" : m.n >= m.obj ? "Médaille " + MEDN[m.type] + " déjà gagnée" : "Médaille " + MEDN[m.type] + " : " + m.n + "/" + m.obj + " parties réussies";
    return mult + '<span class="fin-med ' + m.type + (m.nouvelle ? " neuve" : "") + '">' + icone("medaille") + t + "</span>";
  }
  const pastillesMed = m => !m || !(m[0] + m[1] + m[2]) ? "" : ["or", "argent", "bronze"].map((t, i) => m[i] ? '<span class="mdl ' + t + '" title="' + m[i] + " médaille" + (m[i] > 1 ? "s" : "") + " " + MEDN[t] + '">' + icone("medaille") + m[i] + "</span>" : "").join("");
  const RT = window.RT = { niveaux, finMed, finPts, pastillesMed, nb, icone, peintIcones, api, JEUX, MAXJ, NIVN, OU, av, esc, dernier: null, salon: () => { const s = LS.get("mp-appli-salon") || ""; return /^[A-Za-z0-9]{5}$/.test(s) ? s.toUpperCase() : ""; }, setSalon: c => { LS.set("mp-appli-salon", c || ""); tic(true); } };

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
.rt-h3{margin:14px 4px 0;font:1000 1rem Nunito,system-ui,sans-serif;color:#ffd23f}.rt-in{box-sizing:border-box;width:100%;min-height:54px;margin-top:10px;border:2px solid #7d5aa6;border-radius:16px;background:#2b1442;color:#fff3df;font:1000 1.2rem Nunito,system-ui,sans-serif;text-align:center;text-transform:uppercase}.rt-in:focus{outline:3px solid #ffd23f}.rt-f p.rt-err{color:#ffb3b3;min-height:1.3em}.rt-plus{all:unset;box-sizing:border-box;cursor:pointer;flex:none;padding:8px 12px;border-radius:999px;background:#ffd23f;color:#2a0f1a;font:1000 .85rem Nunito,system-ui,sans-serif}.rt-plus[disabled]{background:#55327a;color:#e2d3f2;cursor:default}
.rt-ban{position:fixed;left:12px;right:12px;bottom:calc(92px + env(safe-area-inset-bottom));max-width:440px;margin:0 auto;z-index:190;display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:18px;background:#2b1442;color:#fff3df;border:2px solid #2ec4b6;box-shadow:0 10px 30px rgba(10,2,20,.55);font:700 .95rem/1.25 Nunito,system-ui,sans-serif;animation:rtIn .35s cubic-bezier(.2,1.3,.4,1)}.rt-ban[hidden]{display:none}.rt-ban span:not(.rt-av){flex:1;min-width:0}.rt-ban b{font-weight:1000}.rt-ban small{display:block;color:#c9b5e3;font-size:.85rem}.rt-ban .rt-plus{min-height:28px}.rt-ban-x{all:unset;cursor:pointer;padding:8px 6px;font-size:1.4rem;line-height:1;color:#e2d3f2}
.rt-loupe{display:grid;place-items:center;width:64px;height:64px;border-radius:50%;background:#6c4691;font-size:1.7rem;animation:rtLoupe 1.8s ease-in-out infinite}@keyframes rtLoupe{0%,100%{transform:translateX(-7px)}50%{transform:translateX(7px)}}@media (prefers-reduced-motion:reduce){.rt-loupe{animation:none}}
.rt-tete{display:flex;flex-direction:column;align-items:center;gap:8px;margin-bottom:4px}
.rt-niv{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:10px 0 4px}
.rt-niv .btn.niv{padding-left:4px;padding-right:4px}
.rt-toast{pointer-events:none;position:fixed;left:50%;bottom:calc(92px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:210;background:#2b1442;color:#fff3df;padding:12px 18px;border-radius:16px;font:800 1rem Nunito,system-ui,sans-serif;box-shadow:0 10px 30px rgba(10,2,20,.5);max-width:calc(100vw - 30px);text-align:center}
`;
  css.textContent += ".ic{width:1.2em;height:1.2em;flex:none;vertical-align:-.22em;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}.btn .ic,.rt-b .ic{margin-right:.35em}";
  document.head.appendChild(css);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", peintIcones); else peintIcones();
  function fen() { let v = $("#rtVoile"); if (!v) { v = document.createElement("div"); v.id = "rtVoile"; v.className = "rt-voile"; v.hidden = true; v.innerHTML = '<div class="rt-f" role="dialog" aria-modal="true"></div>'; document.body.appendChild(v); } return v; }
  function ouvre(html) { const v = fen(); if (v.nextElementSibling) document.body.appendChild(v); v.firstChild.innerHTML = html; v.hidden = false; return v.firstChild; }   // 14/12 : toujours au-dessus de l'écran de fin
  function ferme() { const v = $("#rtVoile"); if (v) v.hidden = true; const ap = FEN && FEN.apres; FEN = null; return ap; }
  const termine = msg => { const ap = ferme(); toast(msg); if (ap) ap(); };   // 14/12 : défi sans suite → on revient à l'écran de fin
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
    if (FEN && FEN.type === "defi" && (!d || d.id !== FEN.id)) termine("Le défi n'est plus valable.");
    // 3. invitation reçue
    const acc = SS.get("rt-accepte");
    if (acc && FEN && FEN.type === "attente" && !r.invits.some(x => x.id === acc)) { /* on attend le lancement */ }
    const inv = r.invits.find(x => !fait("inv" + x.id));
    if (inv && (!FEN || FEN.type === "invit" || FEN.type === "choix")) peintInvit(inv);
    if (FEN && FEN.type === "invit" && !r.invits.some(x => x.id === FEN.id)) { ferme(); toast("Le défi n'est plus valable."); }
    { const e = $("#rtBan"), l = r.cherche || []; if (e && !e.hidden && (FEN || !l.some(x => x.id === e.dataset.id))) bandeau(null);
      if (!FEN && location.pathname === "/appli" && OU[ouAct] && !document.getElementById("demarrage")) { const c = l.find(x => !fait("ch" + x.id)); if (c) { marque("ch" + c.id); bandeau(c); } } }
    // 4. demande d'ami jamais montrée : seulement hors partie, quand aucune fenêtre n'est ouverte
    if (!FEN && location.pathname === "/appli" && OU[ouAct] && !document.querySelector(".voile:not([hidden]),.rt-voile:not([hidden])") && !document.getElementById("demarrage")) { const vu = (LS.get("mp-ami-vu") || "").split(","), n = (r.demandes || []).find(x => !vu.includes(x)); if (n) peintDemande(n); }
  }

  // ---------- invitation reçue ----------
  function peintInvit(inv) {
    const neuf = !FEN || FEN.id !== inv.id; if (neuf) ding();
    FEN = { type: "invit", id: inv.id };
    const autres = inv.a.length > 1 ? "<p>Avec aussi : " + esc(inv.a.join(", ")) + "</p>" : "";
    const f = ouvre('<div class="rt-tete">' + av(inv.de, "", 64) + '<h2>' + (inv.rev ? "Revanche" + N + "?" : "Un défi pour toi" + N + "!") + '</h2></div><p><b>' + esc(inv.de) + "</b> " + (inv.rev ? "veut sa revanche à" : "te défie à") + " <b>" + esc(inv.nom) + "</b> (" + esc(NIVN[inv.niv] || inv.niv) + ")</p>" + autres +
      '<div class="rt-temps"><i id="rtT" style="transform:scaleX(' + Math.min(1, inv.reste / 75) + ')"></i></div><button class="rt-b j" id="rtOui" type="button">' + (inv.rev ? "On rejoue" + N + "!" : "Accepter le défi") + '</button><button class="rt-b" id="rtNon" type="button">' + (inv.rev ? "Pas maintenant" : "Refuser") + '</button>');
    f.querySelector("#rtOui").onclick = () => repond(inv, true); f.querySelector("#rtNon").onclick = () => repond(inv, false);
  }
  async function repond(inv, ok) {
    marque("inv" + inv.id);
    try { await api("sal", { op: "repond", id: inv.id, ok }); } catch (e) { toast(e.message); ferme(); return; }
    if (!ok) { ferme(); toast(inv.rev ? "Revanche refusée." : "Défi refusé."); return; }
    SS.set("rt-accepte", inv.id); FEN = { type: "attente", id: inv.id };
    ouvre('<div class="rt-tete">' + av(inv.de, "", 56) + '<h2>Défi accepté' + N + '!</h2></div><p>La partie de <b>' + esc(inv.nom) + "</b> va démarrer…</p><button class=\"rt-l\" id=\"rtAnn\" type=\"button\">Fermer</button>").querySelector("#rtAnn").onclick = () => { SS.set("rt-accepte", ""); ferme(); };
    tic(true);
  }

  // ---------- 27/12 : amis (on se défie sans salon). Une demande reçue s'affiche une fois, hors partie ; elle reste ensuite dans l'onglet Salon ----------
  RT.ami = n => !!(RT.dernier && (RT.dernier.amis || []).some(a => a.name === n));
  RT.demandeAmi = async n => { const r = await api("sal", { op: "amiDemande", qui: n }); toast(r.msg); tic(true); return r; };
  RT.ajouteAmi = function () {
    if (!moi()) { toast("Choisis d'abord ton pseudo (onglet Profil)."); if (window.RT_PROFIL) window.RT_PROFIL(); return; }
    FEN = { type: "choix" }; const f = ouvre('<h2>Ajouter un ami</h2><p>Écris son pseudo.</p><input id="rtPs" class="rt-in" type="text" maxlength="7" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Pseudo" aria-label="Pseudo de ton ami"><p id="rtErr" class="rt-err" role="alert"></p><button class="rt-b j" id="rtGo" type="button">Envoyer la demande</button><button class="rt-l" id="rtX" type="button">Fermer</button>'), i = f.querySelector("#rtPs");
    const va = async () => { const n = i.value.trim(); if (!n) return; f.querySelector("#rtErr").textContent = ""; try { await RT.demandeAmi(n.toUpperCase()); ferme(); if (window.RT_AMIS) window.RT_AMIS(); } catch (e) { f.querySelector("#rtErr").textContent = e.message; } };
    f.querySelector("#rtX").onclick = ferme; f.querySelector("#rtGo").onclick = va; i.onkeydown = e => { e.stopPropagation(); if (e.key === "Enter") va(); }; setTimeout(() => i.focus(), 60);
  };
  RT.repondAmi = async (n, ok) => { try { const r = await api("sal", { op: "amiRepond", qui: n, ok }); toast(r.msg); } catch (e) { toast(e.message); } tic(true); if (window.RT_AMIS) window.RT_AMIS(); };
  function peintDemande(n) {
    LS.set("mp-ami-vu", ((LS.get("mp-ami-vu") || "").split(",").slice(-60).concat(n)).join(",")); ding(); FEN = { type: "choix" };
    const f = ouvre('<div class="rt-tete">' + av(n, "", 64) + "<h2>Demande d'ami</h2></div><p><b>" + esc(n) + "</b> veut jouer avec toi.</p>" + '<button class="rt-b j" id="rtOui" type="button">Accepter</button><button class="rt-b" id="rtNon" type="button">Refuser</button><button class="rt-l" id="rtX" type="button">Plus tard</button>');
    f.querySelector("#rtOui").onclick = () => { ferme(); RT.repondAmi(n, true); }; f.querySelector("#rtNon").onclick = () => { ferme(); RT.repondAmi(n, false); }; f.querySelector("#rtX").onclick = ferme;
  }

  // ---------- 27/12 : défier un inconnu, à tous les jeux à plusieurs ----------
  RT.inconnu = async function (jeu, niv, seul) {
    if (!moi()) { toast("Choisis d'abord ton pseudo (onglet Profil)."); if (window.RT_PROFIL) window.RT_PROFIL(); return; }
    const cle = {}, t0 = Date.now(); niv = niv || "normal"; FEN = { type: "file", cle }; bandeau(null);
    const ici = () => FEN && FEN.cle === cle && !$("#rtVoile").hidden, stop = () => api("sal", { op: "inconnuStop" }).catch(() => {});
    const f = ouvre('<div class="rt-tete"><span class="rt-loupe">' + icone("mm") + '</span><h2>On cherche un adversaire</h2></div><p><b>' + esc(JEUX[jeu]) + "</b>" + (jeu === "ml" ? "" : " · " + NIVN[niv]) + '</p><p id="rtFil" aria-live="polite">Un instant…</p><button class="rt-b" id="rtSeul" type="button">' + (jeu === "bm" ? "Jouer contre l'ordinateur" : "Jouer seul") + '</button><button class="rt-l" id="rtX" type="button">Annuler</button>');
    if (!seul) f.querySelector("#rtSeul").hidden = true;
    f.querySelector("#rtX").onclick = () => { ferme(); stop(); }; f.querySelector("#rtSeul").onclick = () => { ferme(); stop(); seul(); };
    for (let neuf = true; ici(); neuf = false) {
      let r = null; try { r = await api("sal", { op: "inconnu", jeu, niv, neuf }); } catch (e) { if (e.status && e.status < 500) { if (ici()) ferme(); return toast(e.message); } }
      if (!ici()) return void stop();
      if (r && r.go) { if (fait("go" + r.go.id)) return ferme(); marque("go" + r.go.id); const autre = r.go.joueurs.find(n => n !== moi().name); f.innerHTML = '<div class="rt-tete">' + av(autre, "", 64) + "<h2>Adversaire trouvé" + N + "!</h2></div><p>Tu joues contre <b>" + esc(autre) + "</b>.</p>"; setTimeout(() => { ferme(); RT.va(r.go); }, 900); return; }
      const s = (Date.now() - t0) / 1000, e = $("#rtFil"); if (s > 180) { ferme(); stop(); return toast("Personne pour l'instant. Réessaie plus tard."); }
      if (r && e) e.textContent = s > 25 ? "Personne pour l'instant. Attends, ou joue seul." : r.libres ? r.libres + " joueur" + (r.libres > 1 ? "s" : "") + " en ligne " + (r.libres > 1 ? "voient" : "voit") + " ta recherche." : "On attend le prochain joueur.";
      await new Promise(ok => setTimeout(ok, 1500));
    }
    stop();
  };
  // quelqu'un cherche un adversaire : petit bandeau en bas, une fois par recherche, seulement hors partie
  let banT = 0;
  function bandeau(c) {
    let e = $("#rtBan"); if (!c) { if (e) e.hidden = true; return; } if (!e) { e = document.createElement("div"); e.id = "rtBan"; e.className = "rt-ban"; e.setAttribute("role", "status"); document.body.appendChild(e); }
    e.dataset.id = c.id; e.innerHTML = av(c.de, "", 38) + "<span><b>" + esc(c.de) + "</b> cherche un adversaire<small>" + esc(c.nom) + (c.jeu === "ml" ? "" : " · " + NIVN[c.niv]) + '</small></span><button type="button" class="rt-plus">Jouer</button><button type="button" class="rt-ban-x" aria-label="Fermer">×</button>'; e.hidden = false;
    e.querySelector(".rt-plus").onclick = () => { bandeau(null); RT.inconnu(c.jeu, c.niv); }; e.querySelector(".rt-ban-x").onclick = () => bandeau(null); clearTimeout(banT); banT = setTimeout(() => bandeau(null), 20000);
  }

  // ---------- choisir qui défier ----------
  RT.choisir = async function (jeu, niv, pre) {
    if (!moi()) { toast("Choisis d'abord ton pseudo (onglet Profil)."); if (window.RT_PROFIL) window.RT_PROFIL(); return; }
    let r = RT.dernier; if (!r || !r.amis || (RT.salon() && !r.salon)) { try { r = await api("sal", { op: "pres", salon: RT.salon(), ou: ouAct }); RT.dernier = r; } catch (e) { return toast(e.message); } }
    if (!r.salon && !(r.amis || []).length) { FEN = { type: "choix" }; const f = ouvre('<h2>Jouer à plusieurs</h2><p>Ajoute un ami par son pseudo.</p><button class="rt-b j" id="rtAmi" type="button">Ajouter un ami</button><button class="rt-b" id="rtSal" type="button">Joueurs en ligne et salons</button><button class="rt-l" id="rtX" type="button">Fermer</button>');
      f.querySelector("#rtX").onclick = ferme; f.querySelector("#rtAmi").onclick = RT.ajouteAmi; f.querySelector("#rtSal").onclick = () => { ferme(); if (window.RT_SALON) window.RT_SALON(); else location.href = "/appli#salon"; }; return; }
    niv = niv || LS.get("mp-defi-niv") || "normal";
    const max = MAXJ[jeu] - 1, amis = r.amis || [], memb = r.salon ? r.salon.membres.filter(m => m.name !== r.moi && !amis.some(a => a.name === m.name)) : [];
    const ligne = m => '<label class="' + (m.enLigne ? "" : "off") + '"><input type="checkbox" value="' + esc(m.name) + '"' + (m.enLigne || amis.includes(m) ? (pre && pre.includes(m.name) ? " checked" : "") : " disabled") + ">" + av(m.name, m.skin, 40) + '<span class="n"><b>' + esc(m.name) + "</b><small>" + (m.enLigne ? (m.joue ? "joue à " + esc(m.joue) : "en ligne" + (OU[m.ou] ? " · " + OU[m.ou] : "")) : "hors ligne" + (amis.includes(m) ? " · on essaie de le prévenir" : "")) + '</small></span><i class="rt-pt' + (m.enLigne ? " on" : "") + '"></i></label>';
    FEN = { type: "choix" };
    const f = ouvre("<h2>Qui veux-tu défier" + N + "?</h2><p><b>" + esc(JEUX[jeu]) + "</b>" + (max > 1 ? "<br>Choisis jusqu'à " + max + " joueurs." : "") + "</p>" +
      (jeu === "ml" ? "" : '<div class="niveaux rt-niv" id="rtNiv"></div>') +
      (amis.length ? '<h3 class="rt-h3">Mes amis</h3><div class="rt-qui">' + amis.map(ligne).join("") + "</div>" : "") + (r.salon ? '<h3 class="rt-h3">Salon « ' + esc(r.salon.nom) + ' »</h3><div class="rt-qui">' + (memb.length ? memb.map(ligne).join("") : "<p>Personne d'autre dans ce salon pour l'instant.</p>") + "</div>" : "") +
      '<button class="rt-l" id="rtPlus" type="button">Ajouter un ami</button>' +
      '<button class="rt-b j" id="rtGo" type="button"' + (pre && pre.length ? "" : " disabled") + '>Envoyer le défi</button><button class="rt-l" id="rtX" type="button">Annuler</button>');
    const coches = () => [...f.querySelectorAll(".rt-qui input:checked")].map(x => x.value);
    f.querySelectorAll(".rt-qui input").forEach(x => x.onchange = () => { if (coches().length > max) { x.checked = false; toast(JEUX[jeu] + " : " + max + " adversaire" + (max > 1 ? "s" : "") + " au plus."); } f.querySelector("#rtGo").disabled = !coches().length; });
    const rn = f.querySelector("#rtNiv"); if (rn) niv = niveaux(rn, Object.entries(NIVN), niv, v => { niv = v; LS.set("mp-defi-niv", v); });   // 04/12 : même sélecteur que la fenêtre du jeu
    f.querySelector("#rtX").onclick = ferme; f.querySelector("#rtPlus").onclick = RT.ajouteAmi;
    f.querySelector("#rtGo").onclick = async () => {
      try { const d = await api("sal", { op: "defie", salon: RT.salon(), a: coches(), jeu, niv }); FEN = { type: "defi", id: d.defi.id }; peintDefi(d.defi); tic(true); } catch (e) { toast(e.message); }
    };
  };

  // ---------- mon défi envoyé : qui a accepté ----------
  function peintDefi(d) {
    if (d.etat === "lance") return;
    if (d.etat === "annule" || d.etat === "expire") return termine(d.etat === "expire" ? (d.rev ? "Pas de réponse à ta revanche." : "Personne n'a répondu à temps.") : "Défi annulé.");
    const oui = d.a.filter(n => d.rep[n] === true), tous = d.a.every(n => d.rep[n] !== undefined);
    if (tous && !oui.length) return termine(d.rev ? (d.a.length > 1 ? "Personne ne veut de revanche cette fois." : d.a[0] + " ne veut pas de revanche cette fois.") : "Défi refusé par tout le monde.");
    const f = ouvre("<h2>" + (d.rev ? "Revanche proposée" : "Défi envoyé") + N + "!</h2><p><b>" + esc(d.nom) + "</b> (" + esc(NIVN[d.niv] || "") + "). On attend les réponses.</p>" +
      '<div class="rt-qui">' + d.a.map(n => '<div class="rt-x">' + av(n, "", 36) + '<span class="n"><b>' + esc(n) + '</b></span><span class="rt-etat ' + (d.rep[n] === true ? "ok" : d.rep[n] === false ? "ko" : "") + '">' + (d.rep[n] === true ? "Accepte" : d.rep[n] === false ? "Refuse" : "Réfléchit…") + "</span></div>").join("") + "</div>" +
      '<div class="rt-temps"><i style="transform:scaleX(' + Math.min(1, d.reste / 75) + ')"></i></div>' +
      '<button class="rt-b j" id="rtLance" type="button"' + (oui.length ? "" : " disabled") + ">Lancer maintenant" + (oui.length ? " avec " + esc(oui.join(", ")) : "") + '</button><button class="rt-l" id="rtAnn" type="button">Annuler le défi</button>');
    f.querySelector("#rtLance").onclick = async () => { try { await api("sal", { op: "lance", id: d.id }); tic(true); } catch (e) { toast(e.message); } };
    f.querySelector("#rtAnn").onclick = async () => { try { await api("sal", { op: "annule", id: d.id }); } catch (e) {} const ap = ferme(); if (ap) ap(); };
  }
  // 14/12 (Juvenal) : revanche depuis l'écran de fin → on suit les réponses comme un défi ; sans suite, on revient à l'écran de fin
  RT.suivre = (d, apres) => { if (d.etat === "lance") return tic(true); FEN = { type: "defi", id: d.id, apres }; peintDefi(d); tic(true); };
  RT.attendre = (d, apres) => { SS.set("rt-accepte", d.id); FEN = { type: "attente", id: d.id, apres }; ouvre('<div class="rt-tete">' + av(d.de, "", 56) + '<h2>On rejoue' + N + '!</h2></div><p>' + esc(d.de) + " voulait aussi sa revanche : la partie de <b>" + esc(d.nom) + "</b> démarre…</p>"); tic(true); };

  // ---------- aller dans la partie ----------
  RT.url = go => go.jeu === "vf" ? "/vraifaux#partie/" + go.code : go.jeu === "tm" ? "/tranche#partie/" + go.code : go.jeu === "ml" ? "/appli#course/" + go.code : "/appli#partie/" + go.jeu + "/" + go.code;
  // 15/12 (Juvenal) : sur la même page (revanche de Vrai ou faux / Tranche-mots), changer seulement le # ne recharge rien → on recharge nous-mêmes
  // 15/12 (Juvenal) : journal des pannes — erreurs de l'appli et coupures en partie, envoyées au serveur (8 au plus par visite, sans doublon)
  (() => { const vu = new Set(); let n = 0;
    RT.panne = (type, msg) => { msg = String(msg || "").slice(0, 300); const k = type + msg; if (vu.has(k) || n >= 8) return; vu.add(k); n++;
      let me = {}; try { me = JSON.parse(localStorage.getItem("fl-me") || "{}"); } catch (e) {}
      const corps = JSON.stringify({ type, msg, page: location.pathname + location.hash.slice(0, 30), ua: navigator.userAgent, name: me.name || "" });
      try { if (!(navigator.sendBeacon && navigator.sendBeacon("/api/p/panne", new Blob([corps], { type: "application/json" })))) fetch("/api/p/panne", { method: "POST", headers: { "content-type": "application/json" }, body: corps, keepalive: true }).catch(() => {}); } catch (e) {} };
    addEventListener("error", e => { if (e.message) RT.panne("js", e.message + " @" + String(e.filename || "").split("/").pop() + ":" + e.lineno); });
    addEventListener("unhandledrejection", e => { const r = e.reason; RT.panne("promesse", r && (r.message || r)); });
  })();
  RT.va = go => { if (window.RT_ALLER && window.RT_ALLER(go)) return; const u = RT.url(go), [chemin, diese] = u.split("#");
    if (location.pathname === chemin) { if (location.hash !== "#" + diese) history.replaceState(null, "", u); location.reload(); } else location.href = u; };

  tic();

  // 03/12 (Juvenal) : une petite croix sur chaque fenêtre pour revoir la page derrière (sa partie, la solution).
  // Fenêtre de pause → la croix reprend le jeu ; fenêtre avec Fermer / Annuler → même effet ; sinon (fin de partie, défi, marche suivante)
  // la fenêtre se cache et un bouton « Suivant » au-dessus du clavier la rouvre : le joueur n'est jamais bloqué.
  (() => {
    const st = document.createElement("style");
    st.textContent = ".fen,.rt-f,#entre{position:relative}.fen-x{position:absolute;top:8px;right:8px;z-index:5;width:38px;height:38px;border:0;border-radius:50%;display:grid;place-items:center;background:rgba(255,243,223,.12);color:#fff3df;font:800 1.5rem/1 Nunito,sans-serif;cursor:pointer;padding:0}.fen-x:active{transform:scale(.92)}" +
      "#revoirB{position:fixed;left:50%;z-index:140;transform:translateX(-50%);display:flex;align-items:center;gap:8px;padding:10px 22px;border:0;border-radius:999px;background:#ffd23f;color:#3b1d5c;font:900 1rem Nunito,sans-serif;box-shadow:0 4px 0 #c99a12,0 8px 20px rgba(0,0,0,.35);cursor:pointer}#revoirB[hidden]{display:none}";
    document.head.appendChild(st);
    // 03/12 (soir) : le bouton « Suivant » et les fenêtres restent dans leur zone (l'écran où ils sont nés).
    // Zone = la vue affichée (main.vue) ; on change d'onglet → le « Suivant » disparaît et les fenêtres de l'ancien écran se ferment.
    const zone = () => { const v = [...document.querySelectorAll("main.vue")].find(e => !e.hidden && e.offsetParent !== null); return v ? v.id : ""; };
    let cible = null, zB = "", zPrec = null; const B = document.createElement("button"); B.id = "revoirB"; B.type = "button"; B.hidden = true; B.textContent = "Suivant ›";
    const oublie = () => { B.hidden = true; cible = null; };
    B.onclick = () => { const c = cible; oublie(); if (c && zone() === zB) c.hidden = false; };
    const pose = () => {   // au-dessus du clavier de l'écran, sinon au-dessus de la barre du bas ; toujours dans l'écran visible
      const k = [...document.querySelectorAll("#clavier, .fl-clavier, .mg-boutons, .vf-btns")].find(e => e.offsetParent && e.getBoundingClientRect().height > 0);
      const r = k && k.getBoundingClientRect(), nav = document.getElementById("nav"), n = nav && nav.offsetParent ? nav.getBoundingClientRect() : null;
      const bas = n && n.top > 0 ? innerHeight - n.top + 14 : 24, h = innerHeight;
      if (r && r.top > 120 && r.top < h) { B.style.top = Math.max(70, Math.min(r.top - 54, h - bas - 46)) + "px"; B.style.bottom = ""; }
      else { B.style.top = ""; B.style.bottom = "calc(" + bas + "px + env(safe-area-inset-bottom))"; } };
    addEventListener("resize", () => { if (!B.hidden) pose(); });
    function ferme(f) {
      const v = f.id === "entre" ? f : f.parentElement, bt = [...f.querySelectorAll("button")].filter(b => b.offsetParent && !b.classList.contains("fen-x"));
      const rep = bt.find(b => /Reprendre le jeu/.test(b.textContent)); if (rep) return rep.click();
      const fer = bt.find(b => /^\s*(Fermer|Annuler|Plus tard)\s*$/.test(b.textContent)); if (fer) return fer.click();
      v.hidden = true; cible = v; zB = zone(); pose(); B.hidden = false;
    }
    const scan = () => {
      if (!B.parentNode && document.body) document.body.appendChild(B);
      document.querySelectorAll(".voile > .fen, .rt-voile > .rt-f, #entre").forEach(f => { if (f.querySelector(":scope > .fen-x")) return;
        // 19/12 (règle de Juvenal du 26/11) : pas de croix quand la fenêtre a déjà un bouton « Fermer » (un seul bouton par action)
        if ([...f.querySelectorAll("button")].some(b => /^\s*Fermer\s*$/.test(b.textContent))) return;
        const x = document.createElement("button"); x.type = "button"; x.className = "fen-x"; x.setAttribute("aria-label", "Fermer la fenêtre"); x.textContent = "×";
        x.onclick = e => { e.stopPropagation(); ferme(f); }; f.prepend(x); });
      const z = zone();
      document.querySelectorAll(".voile").forEach(v => { if (v.hidden) { delete v.dataset.z; return; } if (!("z" in v.dataset)) v.dataset.z = z; });
      if (zPrec !== null && z !== zPrec) document.querySelectorAll(".voile:not([hidden])").forEach(v => { if (v.dataset.z && v.dataset.z !== z) { v.hidden = true; delete v.dataset.z; } });
      zPrec = z;
      if (!B.hidden && (!cible || !cible.hidden || z !== zB || document.querySelector(".voile:not([hidden]), .rt-voile:not([hidden])"))) oublie();
      else if (!B.hidden) pose();
    };
    let t = 0; const plus_tard = () => { if (!t) t = requestAnimationFrame(() => { t = 0; scan(); }); };
    new MutationObserver(plus_tard).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });
    if (document.readyState === "loading") addEventListener("DOMContentLoaded", scan); else scan();
  })();
})();
