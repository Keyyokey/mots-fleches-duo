/* Rébus Pop sur motipop.fr : sons, clavier, progression gardée sur l'appareil et dans le compte, points au classement */
{
  const lit = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
  const ecrit = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const reduit = matchMedia("(prefers-reduced-motion:reduce)").matches;
  let MOI = lit("fl-me", null); if (!MOI || !MOI.name || !MOI.token || MOI.guest) MOI = null;   // sans pseudo, le serveur reconnaît l'invité à son cookie

  /* ---- progression : { f: étoiles par niveau, or: cartes en or, suite: 3 étoiles d'affilée } ---- */
  const vide = () => ({ f: {}, or: {}, suite: 0 }), prog = lit("rebus-prog", null) || {};
  const autre = MOI && prog.qui && prog.qui !== MOI.name;   // un autre joueur utilisait cet appareil : sa progression est dans son compte
  const mem = { rb: autre ? vide() : Object.assign(vide(), { f: prog.f || {}, or: prog.or || {}, suite: prog.suite || 0 }) };
  const garde = () => ecrit("rebus-prog", { qui: MOI ? MOI.name : prog.qui && !autre ? prog.qui : "", ...mem.rb });

  async function serveur(op, x) {
    const r = await fetch("/api/p/rebus", { method: "POST", keepalive: true, headers: { "content-type": "application/json" }, body: JSON.stringify({ op, ...(MOI ? { name: MOI.name, token: MOI.token } : {}), ...x }) });
    if (!r.ok) throw Error(r.status); return r.json();
  }
  // réunit le compte et l'appareil : on garde toujours le meilleur des deux
  async function synchro() {
    if (!MOI) return; garde();
    try {
      const { reb } = await serveur("sync", { f: mem.rb.f, or: mem.rb.or }); if (!reb) return; let neuf = false;
      for (const k in reb.f) if (reb.f[k] > (mem.rb.f[k] || 0)) { mem.rb.f[k] = reb.f[k]; neuf = true; }
      for (const k in reb.or) if (!mem.rb.or[k]) { mem.rb.or[k] = 1; neuf = true; }
      if (neuf) { garde(); if (LABO_REBUS.enAlbum()) LABO_REBUS.album(); }
    } catch (e) {}   // hors connexion : ce sera fait au prochain passage
  }
  let gid = null; const debut = id => { gid = serveur("start", { n: id }).then(r => r.gid).catch(() => null); };
  async function fini(o, el) {
    const g = await gid, dit = (t, gain) => { if (!el.isConnected) return; el.innerHTML = t; el.classList.toggle("gain", !!gain); el.hidden = !t; }, pts = n => { n = Math.max(1, Math.round(n)); return n + (n > 1 ? " points" : " point"); }, lien = '<a href="/appli#profil">Crée ton pseudo</a>';
    if (g) try {
      const r = await serveur("fin", { gid: g, n: o.id, et: o.et, or: o.or ? 1 : 0 });
      if (r.invite) dit(r.gain > 0 ? "+" + pts(r.gain) + ". " + lien + " pour entrer au classement." : lien + " pour garder ta progression.", r.gain > 0);
      else dit(r.gain > 0 ? "+" + pts(r.gain) + " au classement" : r.plafond ? "Maximum du jour atteint." : "", r.gain > 0);
    } catch (e) {}
    synchro();
  }

  /* ---- sons doux, jamais de buzzer ---- */
  let ac = null, muet = !!lit("rebus-muet", false);
  const note = (f, t, d, v) => { if (muet) return; try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === "suspended") ac.resume(); const o = ac.createOscillator(), g = ac.createGain(), a = ac.currentTime + t; o.type = "sine"; o.frequency.value = f; g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(v || .12, a + .015); g.gain.exponentialRampToValueAtTime(.0001, a + d); o.connect(g).connect(ac.destination); o.start(a); o.stop(a + d + .03); } catch (e) {} };
  const son = {
    touche: k => note(480 + 45 * ((k || 0) % 9), 0, .09, .07),
    pop: () => { note(392, 0, .1, .07); note(587, .05, .16, .09); },
    non: () => { note(300, 0, .16, .08); note(262, .1, .2, .07); },
    mot: () => [523, 659, 784].forEach((f, i) => note(f, i * .08, .26)),
    gagne: () => [523, 659, 784, 1047].forEach((f, i) => note(f, i * .11, .45)),
    perdu: () => [392, 349, 330].forEach((f, i) => note(f, i * .16, .4, .08))
  };
  const secoue = e => { if (!e) return; e.classList.remove("non"); void e.offsetWidth; e.classList.add("non"); };

  let J = null;
  addEventListener("keydown", e => {
    if (!J || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key.toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");   // « é » compte comme E
    if (/^[A-Z]$/.test(k)) J.touche(k); else if (e.key === "Backspace") J.touche("ef"); else if (e.key === "Enter" && !(document.activeElement && document.activeElement.closest("button"))) { e.preventDefault(); J.touche("ok"); }
  });
  window.LABO = {
    mem, garde, debut, fini, api: { son, secoue, reduit }, muet: () => muet, note() {}, accueil: () => { location.href = "/appli"; },
    coupe() { muet = !muet; ecrit("rebus-muet", muet); if (!muet) son.touche(3); },
    jeu(id, o) { J = o; },
    // première visite : on joue tout de suite ; sinon l'album
    lance() { J.plein(Object.keys(mem.rb.f).length ? null : 0); synchro(); }
  };
}
