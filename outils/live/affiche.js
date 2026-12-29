// 29/12 (Juvenal : « prépare-moi un post TikTok pour publier le pseudo du vainqueur du live ») : la vidéo du vainqueur, dessinée ici, image par image.
// Son pseudo se découvre lettre par lettre, comme un mot du jeu, puis Pop saute de joie. Rien d'important sous les 1 400 premiers pixels ni tout à droite :
// TikTok y met la légende et les boutons. Pas d'adresse de site (TikTok n'aime pas la pub), seulement le nom du jeu.
(function () {
  const L = 1080, H = 1920, DUREE = 10, COUL = ["#ffd23f", "#2ec4b6", "#ffa94d", "#fff3df", "#b388ff"], NU = (g, t) => g + " " + t + "px Nunito, system-ui, sans-serif";
  const borne = x => Math.max(0, Math.min(1, x)), doux = x => 1 - (1 - borne(x)) ** 3, rebond = x => { x = borne(x); return x === 1 ? 1 : 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2; }, alea = n => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
  const lettres = t => { const s = String(t).trim().slice(0, 40); try { return [...new Intl.Segmenter("fr").segment(s)].map(x => x.segment).slice(0, 22); } catch (e) { return [...s].slice(0, 22); } };
  function rr(c, x, y, l, h, r) { c.beginPath(); c.roundRect(x, y, l, h, r); }
  function texte(c, t, y, max, taille, poids, coul) { let f = taille; do { c.font = NU(poids, f); f -= 2; } while (c.measureText(t).width > max && f > 24); c.fillStyle = coul; c.fillText(t, L / 2, y); }
  // les cases : 7 par ligne au plus, lignes équilibrées, coupées de préférence à une espace
  function lignes(l) {
    const mots = []; let m = []; for (const x of l) if (/^\s$/.test(x)) { if (m.length) mots.push(m); m = []; } else m.push(x); if (m.length) mots.push(m);
    const out = []; for (const w of mots) { const d = out[out.length - 1]; if (d && d.length + 1 + w.length <= 8) d.push(" ", ...w); else if (w.length <= 8) out.push([...w]); else { const n = Math.ceil(w.length / 7), p = Math.ceil(w.length / n); for (let i = 0; i < w.length; i += p) out.push(w.slice(i, i + p)); } }
    return out.slice(0, 4);
  }
  const quand = n => { const pas = Math.min(.55, 3 / Math.max(1, n - 1)); return i => i ? 1.1 + (i - 1) * pas : 0; }, finMot = n => quand(n)(Math.max(1, n - 1)) + .7;
  function dessine(c, t, d, img) {
    const l = lettres(d.nom || "?"), R = lignes(l), n = R.flat().filter(x => x !== " ").length, q = quand(n), G = finMot(n), g = t - G, gagne = g >= 0;
    c.save(); c.textAlign = "center"; c.textBaseline = "alphabetic";
    const f = c.createRadialGradient(L / 2, 560, 60, L / 2, 760, 1250); f.addColorStop(0, "#7440ab"); f.addColorStop(.45, "#3f2064"); f.addColorStop(1, "#1a0b2f"); c.fillStyle = f; c.fillRect(0, 0, L, H);
    // cases en bois qui flottent derrière
    for (let i = 0; i < 12; i++) { const x = alea(i + 1) * L, y = ((alea(i + 40) * H - t * (26 + 30 * alea(i + 9))) % H + H) % H, s = 54 + 50 * alea(i + 3); c.save(); c.translate(x, y); c.rotate((alea(i + 7) - .5) * 1.2 + t * .1 * (i % 2 ? 1 : -1)); c.globalAlpha = .13; c.fillStyle = "#fbe9c2"; rr(c, -s / 2, -s / 2, s, s, s * .22); c.fill(); c.globalAlpha = .2; c.fillStyle = "#2a1547"; c.font = NU(1000, s * .62); c.fillText("MOTIPOP"[i % 7], 0, s * .22); c.restore(); }
    // rayons derrière Pop, quand le pseudo est complet
    if (gagne) { c.save(); c.translate(L / 2, 520); c.rotate(t * .12); c.globalAlpha = doux(g / .6); const y = c.createRadialGradient(0, 0, 120, 0, 0, 1050); y.addColorStop(0, "rgba(255,210,63,.34)"); y.addColorStop(1, "rgba(255,210,63,0)"); c.fillStyle = y; for (let i = 0; i < 14; i++) { c.rotate(Math.PI / 7); c.beginPath(); c.moveTo(0, 0); c.lineTo(-90, -1100); c.lineTo(90, -1100); c.fill(); } c.restore();
      // confettis, derrière les textes : ils retombent en continu
      for (let i = 0; i < 130; i++) { const v0 = g - alea(i + 200) * 1.1; if (v0 < 0) continue; const v = v0 % 3.4, x = alea(i + 300) * L + Math.sin(v * 3 + i) * 34, y = -60 + v * (420 + 260 * alea(i + 400)); if (y > H) continue; c.save(); c.translate(x, y); c.rotate(v * (3 + 4 * alea(i + 500))); c.fillStyle = COUL[i % 5]; c.fillRect(-9, -14, 18, 28 * Math.abs(Math.cos(v * 5 + i)) + 4); c.restore(); } }
    // titre
    const T = gagne ? "Vainqueur du live" : "Qui a gagné le live ?", kt = gagne ? rebond(g / .45) : 1; c.save(); c.translate(L / 2, 250); c.scale(.7 + .3 * kt, .7 + .3 * kt); c.translate(-L / 2, -250); texte(c, T, 262, 940, 104, 1000, gagne ? "#ffd23f" : "#fff3df"); c.restore();
    if (d.date) texte(c, d.date, 330, 900, 44, 800, "#e6d8f5");
    // Pop
    const p = gagne ? img.gagne : img.attend, hp = 430, lp = p ? p.width / p.height * hp : 0, saut = gagne ? Math.abs(Math.sin(g * 4.2)) * 60 * Math.max(.25, 1 - g / 5) : Math.sin(t * 2.4) * 8; if (p) { c.save(); c.translate(L / 2, 800 - saut); c.rotate(gagne ? Math.sin(g * 4.2) * .06 : Math.sin(t * 1.7) * .03); const k = gagne ? .85 + .15 * rebond(g / .4) : 1; c.scale(k, k); c.drawImage(p, -lp / 2, -hp, lp, hp); c.restore(); }
    // le pseudo, en cases
    const long = r => r.reduce((a, x) => a + (x === " " ? .4 : 1), 0), large = Math.max(...R.map(long)), e = 12, s = Math.min(R.length > 2 ? 104 : 132, (930 - (large - 1) * e) / large), haut = R.length * s + (R.length - 1) * e, y0 = 850; let k = 0;
    R.forEach((r, j) => { const w = long(r) * (s + e) - e; let px = (L - w) / 2; r.forEach(x => { if (x === " ") { px += .4 * (s + e); return; } const a = q(k), v = borne((t - a) / .38), vue = t >= a + .19 || k === 0, or = borne((g - k * .035) / .25), X = px + s / 2, Y = y0 + j * (s + e) + s / 2 - (or > 0 && or < 1 ? Math.sin(or * Math.PI) * 26 : 0); k++; px += s + e;
      c.save(); c.translate(X, Y); c.scale(1, k === 1 ? 1 : Math.max(.04, Math.abs(Math.cos(v * Math.PI)))); c.fillStyle = or >= .5 ? "#c79a00" : vue ? "#0c5f57" : "#2c1647"; rr(c, -s / 2, -s / 2 + 8, s, s, s * .2); c.fill(); c.fillStyle = or >= .5 ? "#ffd23f" : vue ? "#128277" : "#54307c"; rr(c, -s / 2, -s / 2, s, s, s * .2); c.fill();
      if (vue) { c.fillStyle = or >= .5 ? "#2a0f1a" : "#fff"; c.font = NU(1000, s * .66); c.textBaseline = "middle"; c.fillText(x.toLocaleUpperCase("fr"), 0, s * .045); } c.restore(); }); });
    // ce qu'il a gagné, puis le défi
    const yb = y0 + haut + 60; if (g > .5 && d.mots) { const a = rebond((g - .5) / .45), m = +d.mots, u = m > 1 ? m + " mots trouvés en premier" : "1 mot trouvé en premier"; c.save(); c.translate(L / 2, yb + 50); c.scale(a, a); c.translate(-L / 2, -yb - 50); texte(c, u, yb + 64, 940, 62, 1000, "#fff3df"); c.restore(); }
    if (g > 1.8) { const a = rebond((g - 1.8) / .45), y = yb + (d.mots ? 120 : 30), h = 124; c.save(); c.translate(L / 2, y + h / 2); const bat = 1 + .02 * Math.sin(g * 5); c.scale(a * bat, a * bat); c.fillStyle = "#128277"; rr(c, -430, -h / 2, 860, h, 40); c.fill(); c.translate(-L / 2, 0); texte(c, d.defi || "Qui prend sa place au prochain live ?", 17, 790, 50, 1000, "#fff"); c.restore(); }
    if (img.logo) { const w = 360, h = w * img.logo.height / img.logo.width; c.drawImage(img.logo, (L - w) / 2, Math.max(1410, yb + (d.mots ? 290 : 200)), w, h); }
    c.restore();
  }
  // une petite note par lettre, puis l'accord du vainqueur : que des sons doux
  function sons(A, sortie, t0, d) {
    const n = lignes(lettres(d.nom || "?")).flat().filter(x => x !== " ").length, q = quand(n), G = finMot(n), gam = [261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.25, 783.99, 880];
    const note = (f, t, v, dur) => { for (const [m, k] of [[1, 1], [4, .18]]) { const o = A.createOscillator(), g = A.createGain(); o.type = "sine"; o.frequency.value = f * m; g.gain.setValueAtTime(0, t0 + t); g.gain.linearRampToValueAtTime(v * k, t0 + t + .008); g.gain.exponentialRampToValueAtTime(.0008, t0 + t + dur / (m > 1 ? 4 : 1)); o.connect(g).connect(sortie); o.start(t0 + t); o.stop(t0 + t + dur + .05); } };
    note(196, .05, .22, .6); for (let i = 1; i < n; i++) note(gam[Math.min(9, Math.round((i - 1) * 9 / Math.max(6, n - 2)))], q(i) + .15, .24, .5);
    [[261.63, 0], [329.63, .09], [392, .18], [523.25, .27], [659.25, .36], [783.99, .5], [1046.5, .64]].forEach(([f, x]) => note(f, G + x, .2, 1.6));
    [[523.25, 0], [659.25, 0], [783.99, 0], [587.33, .45], [698.46, .45], [880, .45], [523.25, .9], [659.25, .9], [1046.5, .9]].forEach(([f, x]) => note(f, G + 1.75 + x, .12, 1.3));
  }
  window.AFFICHE = { L, H, DUREE, dessine, sons, finale: DUREE - .05 };
})();
