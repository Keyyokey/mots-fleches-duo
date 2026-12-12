/* 12/12 (Juvenal : « améliore les illustrations des jeux dans les cartes, mets-les en haut de gamme ») —
   une illustration vectorielle par jeu, rendu « bonbon 3D » : pièces en relief (tranche plus sombre, face en dégradé, reflet brillant),
   ombres portées douces, halo de lumière, bulles de lumière floues et étincelles qui scintillent. Animations légères (CSS, .ill …).
   window.ILLUS.<jeu>() rend un <svg> ; chaque illustration a ses propres identifiants de dégradés (préfixe = id du jeu). */
(() => {
  "use strict";
  const PAL = {
    teal: ["#7cf0e4", "#2ec4b6", "#157f75"], orange: ["#ffc98a", "#ffa94d", "#c9681a"], red: ["#ffa3a3", "#ff6b6b", "#b83e48"],
    plum: ["#c06a8f", "#8e3b5a", "#5a1f38"], purple: ["#c3abff", "#8b5cf6", "#5530b8"], yellow: ["#fff09a", "#ffd23f", "#c08f00"],
    cream: ["#ffffff", "#fff3df", "#d6bf98"], green: ["#c6ef8c", "#8cc63f", "#56861c"], blue: ["#8fd3ff", "#3b9dff", "#1a5fc0"], navy: ["#6a5a92", "#3b2a5c", "#1c1033"],
  };
  const TXT = { cream: "#3b1d5c", yellow: "#3b1d5c" };
  function defs(p, couleurs) {
    let d = "<defs>";
    for (const c of couleurs) { const [a, b, k] = PAL[c];
      d += '<linearGradient id="' + p + "-" + c + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + a + '"/><stop offset=".55" stop-color="' + b + '"/><stop offset="1" stop-color="' + b + '"/></linearGradient>';
      d += '<radialGradient id="' + p + "-b" + c + '" cx=".36" cy=".3" r=".75"><stop offset="0" stop-color="' + a + '"/><stop offset=".6" stop-color="' + b + '"/><stop offset="1" stop-color="' + k + '"/></radialGradient>'; }
    d += '<radialGradient id="' + p + '-halo" cx=".5" cy=".35" r=".6"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>';
    d += '<radialGradient id="' + p + '-sol" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#1a0630" stop-opacity=".45"/><stop offset="1" stop-color="#1a0630" stop-opacity="0"/></radialGradient>';
    d += '<filter id="' + p + '-om" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="5" stdDeviation="4" flood-color="#1a0630" flood-opacity=".35"/></filter>';
    d += '<filter id="' + p + '-flou"><feGaussianBlur stdDeviation="3"/></filter>';
    return d + "</defs>";
  }
  // décor commun : halo de lumière, bulles floues, étincelles à 4 branches qui scintillent
  function decor(p, W, H, n) {
    let s = '<ellipse cx="' + W / 2 + '" cy="' + H * 0.42 + '" rx="' + W * 0.5 + '" ry="' + H * 0.55 + '" fill="url(#' + p + '-halo)"/>';
    const R = graine(p); for (let i = 0; i < 6; i++) s += '<circle cx="' + (R() * W).toFixed(0) + '" cy="' + (R() * H * 0.8).toFixed(0) + '" r="' + (4 + R() * 9).toFixed(1) + '" fill="#fff" opacity="' + (0.08 + R() * 0.12).toFixed(2) + '" filter="url(#' + p + '-flou)"/>';
    for (let i = 0; i < (n || 4); i++) s += etoile(R() * W * 0.9 + W * 0.05, R() * H * 0.7 + H * 0.05, 4 + R() * 5, (R() * 2).toFixed(2));
    return s;
  }
  function graine(t) { let h = 0; for (const c of t) h = (h * 31 + c.charCodeAt(0)) >>> 0; return () => { h = (h * 1664525 + 1013904223) >>> 0; return h / 4294967296; }; }
  const etoile = (x, y, r, d) => '<path class="tw" style="--d:' + d + 's" transform="translate(' + x.toFixed(1) + " " + y.toFixed(1) + ')" d="M0 ' + -r + " Q" + r * 0.18 + " " + -r * 0.18 + " " + r + " 0 Q" + r * 0.18 + " " + r * 0.18 + " 0 " + r + " Q" + -r * 0.18 + " " + r * 0.18 + " " + -r + " 0 Q" + -r * 0.18 + " " + -r * 0.18 + " 0 " + -r + 'Z" fill="#fff"/>';
  const sol = (p, x, y, rx, ry) => '<ellipse cx="' + x + '" cy="' + y + '" rx="' + rx + '" ry="' + ry + '" fill="url(#' + p + '-sol)"/>';
  // une pièce en relief avec sa lettre
  function tuile(p, x, y, w, h, l, c, o) {
    o = o || {}; const k = PAL[c][2], ep = o.ep ?? Math.round(h * 0.13), rx = o.rx ?? Math.round(w * 0.22), fs = o.fs ?? Math.round(h * 0.56), tc = o.tc || TXT[c] || "#fff";
    return '<g' + (o.cl ? ' class="' + o.cl + '"' : "") + (o.st ? ' style="' + o.st + '"' : "") + ' transform="translate(' + x + " " + y + ')">' +
      '<rect y="' + ep + '" width="' + w + '" height="' + h + '" rx="' + rx + '" fill="' + k + '"/>' +
      '<rect width="' + w + '" height="' + h + '" rx="' + rx + '" fill="url(#' + p + "-" + c + ')"/>' +
      '<rect x="' + w * 0.12 + '" y="' + h * 0.07 + '" width="' + w * 0.76 + '" height="' + h * 0.24 + '" rx="' + h * 0.12 + '" fill="#fff" opacity=".24"/>' +
      (l ? '<text x="' + w / 2 + '" y="' + (h * 0.5 + fs * 0.36 + 2) + '" text-anchor="middle" font-size="' + fs + '" fill="' + k + '" opacity=".55">' + l + "</text>" +
        '<text x="' + w / 2 + '" y="' + (h * 0.5 + fs * 0.36) + '" text-anchor="middle" font-size="' + fs + '" fill="' + tc + '">' + l + "</text>" : "") + "</g>";
  }
  // une bulle brillante avec son texte
  function bulle(p, x, y, r, t, c, o) {
    o = o || {}; const fs = o.fs || Math.round(r * (t.length > 2 ? 0.62 : 0.78)), tc = o.tc || TXT[c] || "#fff";
    return '<g' + (o.cl ? ' class="' + o.cl + '"' : "") + (o.st ? ' style="' + o.st + '"' : "") + ' transform="translate(' + x + " " + y + ')">' +
      '<circle r="' + r + '" fill="url(#' + p + "-b" + c + ')"/>' +
      '<ellipse cx="' + -r * 0.3 + '" cy="' + -r * 0.42 + '" rx="' + r * 0.42 + '" ry="' + r * 0.24 + '" transform="rotate(-25 ' + -r * 0.3 + " " + -r * 0.42 + ')" fill="#fff" opacity=".55"/>' +
      '<circle r="' + (r - 2) + '" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="2"/>' +
      (t ? '<text y="' + fs * 0.36 + '" text-anchor="middle" font-size="' + fs + '" fill="' + tc + '">' + t + "</text>" : "") + "</g>";
  }
  const svg = (p, W, H, cs, corps, cl) => '<svg class="ill ill-' + p + (cl ? " " + cl : "") + '" viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="xMidYMid meet" aria-hidden="true">' + defs(p, cs) + corps + "</svg>";

  const W = 330, H = 224;
  const I = {
    // Mot du jour : les 7 lettres du jour, en vague ; la dernière se retourne
    md() {
      const p = "md", w = 66, g = 12, x0 = (640 - 7 * w - 6 * g) / 2, cols = ["teal", "orange", "teal", "plum", "teal", "orange", "yellow"];
      let s = decor(p, 640, 240, 6) + sol(p, 320, 196, 300, 16);
      [..."MOTIPOP"].forEach((l, i) => { s += tuile(p, x0 + i * (w + g), 74, w, w, l, cols[i], { cl: "vag" + (i === 6 ? " flip" : ""), st: "--d:" + (i * 0.12).toFixed(2) + "s" }); });
      return svg(p, 640, 240, ["teal", "orange", "plum", "yellow"], s);
    },
    // Mot libre : des mots de plus en plus longs, en podium ; le plus haut attend sa dernière lettre
    ml() {
      const p = "ml", t = 32, g = 5, ligne = (mot, y, c, o) => { const n = mot.length, x0 = (W - n * t - (n - 1) * g) / 2; return [...mot].map((l, i) => tuile(p, x0 + i * (t + g), y, t, t, l === "?" ? "" : l, l === "?" ? "yellow" : c, Object.assign({ fs: 19, ep: 4, rx: 7 }, l === "?" ? { cl: "bat" } : {}, o))).join(""); };
      let s = decor(p, W, H) + sol(p, W / 2, 190, 150, 12);
      s += ligne("MARCHES", 146, "cream") + ligne("LIBRE", 101, "teal") + ligne("JEU?", 56, "orange");
      s += '<g class="tw2"><text x="' + (W / 2 + 64) + '" y="44" font-size="20" fill="#fff">+1</text></g>';
      return svg(p, W, H, ["cream", "teal", "orange", "yellow"], s);
    },
    // Magnético : un aimant attire les syllabes brillantes vers leurs cases
    mg() {
      const p = "mg"; let s = decor(p, W, H, 3) + sol(p, W / 2, 202, 140, 10);
      s += '<g class="champ" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="2.5" stroke-dasharray="6 7"><path d="M120 70 C70 100 80 150 120 160"/><path d="M210 70 C260 100 250 150 210 160"/><path d="M135 78 C115 110 120 140 140 150"/><path d="M195 78 C215 110 210 140 190 150"/></g>';
      s += '<g filter="url(#' + p + '-om)" transform="translate(165 18)"><path d="M-46 0 v34 a46 46 0 0 0 92 0 v-34 h-26 v34 a20 20 0 0 1 -40 0 v-34z" fill="url(#' + p + '-red)" transform="rotate(180 0 30)"/>' +
        '<rect x="-46" y="46" width="26" height="16" rx="4" fill="#e9eef5"/><rect x="20" y="46" width="26" height="16" rx="4" fill="#e9eef5"/><rect x="-42" y="48" width="18" height="5" rx="2.5" fill="#fff" opacity=".9"/><rect x="24" y="48" width="18" height="5" rx="2.5" fill="#fff" opacity=".9"/>' +
        '<path d="M-36 30 a36 36 0 0 0 20 32" stroke="#fff" stroke-opacity=".45" stroke-width="5" fill="none" stroke-linecap="round" transform="rotate(180 0 30)"/></g>';
      s += [0, 1, 2].map(i => '<rect x="' + (99 + i * 46) + '" y="172" width="40" height="24" rx="8" fill="#000" fill-opacity=".14" stroke="#fff" stroke-opacity=".55" stroke-width="2" stroke-dasharray="5 4"/>').join("");
      s += bulle(p, 92, 116, 27, "MA", "teal", { cl: "flt", st: "--d:0s" }) + bulle(p, 238, 104, 29, "GNÉ", "cream", { cl: "flt", st: "--d:.7s" }) + bulle(p, 165, 132, 24, "TI", "yellow", { cl: "flt", st: "--d:1.3s" });
      return svg(p, W, H, ["teal", "cream", "yellow", "red"], s);
    },
    // Tranche-mots : une bulle tranchée net par un éclair de lame, l'autre attend son tour
    tm() {
      const p = "tm"; let s = decor(p, W, H, 3) + sol(p, W / 2, 200, 130, 10);
      s += '<defs><clipPath id="tm-g"><path d="M0 0 L196 0 L130 224 L0 224z"/></clipPath><clipPath id="tm-d"><path d="M196 0 L330 0 L330 224 L130 224z"/></clipPath>' +
        '<linearGradient id="tm-lame" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".6" stop-color="#fffbe0"/><stop offset="1" stop-color="#ffd23f"/></linearGradient></defs>';
      s += bulle(p, 82, 70, 24, "TRAN", "purple", { cl: "flt", st: "--d:.4s", fs: 13 });
      s += '<g class="moitie g" clip-path="url(#tm-g)">' + bulle(p, 170, 122, 46, "CHE", "orange", { fs: 34 }) + "</g>";
      s += '<g class="moitie d" clip-path="url(#tm-d)">' + bulle(p, 170, 122, 46, "CHE", "orange", { fs: 34 }) + "</g>";
      s += '<path class="lame" d="M40 196 Q150 150 300 22 Q160 160 46 202z" fill="url(#tm-lame)" opacity=".95"/>';
      s += [[226, 92, 5], [240, 120, 3.5], [214, 150, 4], [118, 96, 3]].map(([x, y, r], i) => '<circle class="jus" style="--d:' + i * 0.15 + 's" cx="' + x + '" cy="' + y + '" r="' + r + '" fill="#ffd8a8"/>').join("");
      return svg(p, W, H, ["orange", "purple"], s);
    },
    // Vrai ou faux : deux cartes, la bonne orthographe tamponnée en vert, la fausse en rouge
    vf() {
      const p = "vf", carte = (x, y, a, mot, ok, cl) => '<g class="' + cl + '" transform="translate(' + x + " " + y + ") rotate(" + a + ')" filter="url(#' + p + '-om)"><rect x="-92" y="-30" width="184" height="60" rx="14" fill="#c9b48e"/><rect x="-92" y="-34" width="184" height="60" rx="14" fill="url(#' + p + '-cream)"/>' +
        '<text y="7" text-anchor="middle" font-size="27" fill="#3b1d5c" letter-spacing="1">' + mot + "</text>" + (ok ? "" : '<path d="M-58 -4 h116" stroke="#ff6b6b" stroke-width="4" stroke-linecap="round" opacity=".8"/>') +
        '<g transform="translate(' + (ok ? 84 : 84) + ' -30)">' + bulle(p, 0, 0, 19, "", ok ? "green" : "red") + (ok ? '<path d="M-8 0 l5 6 l11 -12" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>' : '<path d="M-7 -7 l14 14 M7 -7 l-14 14" stroke="#fff" stroke-width="5" stroke-linecap="round"/>') + "</g></g>";
      let s = decor(p, W, H, 3) + sol(p, W / 2, 198, 140, 10) + carte(150, 78, -7, "BATTEAU", false, "flt2") + carte(176, 146, 4, "BATEAU", true, "flt");
      return svg(p, W, H, ["cream", "green", "red"], s);
    },
    // Mots fléchés : une grille inclinée, cases-définitions à flèche, et le crayon qui écrit
    fl() {
      const p = "fl", c = 30, g = 3, x0 = 46, y0 = 40, M = ["dwwdwwwd", "aFLÉCHÉS", "wwdwwwdw"];
      let s = decor(p, W, H, 3) + sol(p, W / 2, 196, 140, 10) + '<g transform="rotate(-5 165 110)" filter="url(#' + p + '-om)"><rect x="' + (x0 - 8) + '" y="' + (y0 - 8) + '" width="' + (8 * (c + g) + 13) + '" height="' + (3 * (c + g) + 13) + '" rx="14" fill="#2b1442" opacity=".55"/>';
      M.forEach((r, j) => [...r].forEach((ch, i) => { const x = x0 + i * (c + g), y = y0 + j * (c + g);
        if (ch === "d" || ch === "a") s += '<rect x="' + x + '" y="' + y + '" width="' + c + '" height="' + c + '" rx="6" fill="url(#' + p + '-purple)"/>' + (ch === "a" ? '<path d="M' + (x + 8) + " " + (y + 15) + " h12 m-5 -5 l5 5 l-5 5" + '" stroke="#ffd23f" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>' : '<path d="M' + (x + 7) + " " + (y + 9) + " h16 M" + (x + 7) + " " + (y + 15) + " h12 M" + (x + 7) + " " + (y + 21) + ' h14" stroke="#fff" stroke-opacity=".6" stroke-width="2" stroke-linecap="round"/>');
        else s += tuile(p, x, y, c, c, ch === "w" ? "" : ch, "cream", { ep: 3, rx: 6, fs: 18, cl: ch === "w" ? "" : "ecr", st: "--d:" + (i * 0.18).toFixed(2) + "s" }); }));
      s += "</g>";
      s += '<g class="crayon" transform="translate(282 170) rotate(-38) scale(.8)" filter="url(#' + p + '-om)"><rect x="-8" y="-62" width="16" height="70" rx="3" fill="url(#' + p + '-yellow)"/><rect x="-8" y="-70" width="16" height="12" rx="3" fill="#ff8fab"/><rect x="-8" y="-60" width="16" height="4" fill="#cfd6e0"/><path d="M-8 8 L0 26 L8 8z" fill="#f2d3a0"/><path d="M-3 18 L0 26 L3 18z" fill="#3b1d5c"/><rect x="-4" y="-56" width="3" height="60" fill="#fff" opacity=".45"/></g>';
      return svg(p, W, H, ["cream", "purple", "yellow"], s);
    },
    // Mots mêlés : la grille de lettres, un mot entouré au surligneur, la loupe qui cherche
    mm() {
      const p = "mm", c = 26, g = 3, x0 = 64, y0 = 44, L = ["RANOTUB", "KMÊLÉST", "OPLIVEA"];
      let s = decor(p, W, H, 3) + sol(p, W / 2, 198, 140, 10) + '<g filter="url(#' + p + '-om)"><rect x="' + (x0 - 10) + '" y="' + (y0 - 10) + '" width="' + (7 * (c + g) + 17) + '" height="' + (3 * (c + g) + 17) + '" rx="16" fill="#fffaf0"/><rect x="' + (x0 - 10) + '" y="' + (y0 + 3 * (c + g) + 2) + '" width="' + (7 * (c + g) + 17) + '" height="6" rx="3" fill="#d6bf98"/>';
      s += '<rect class="surl" x="' + (x0 + (c + g) - 3) + '" y="' + (y0 + (c + g) - 3) + '" width="' + (5 * (c + g) + 3) + '" height="' + (c + 6) + '" rx="' + (c / 2 + 3) + '" fill="#8cc63f" fill-opacity=".45" stroke="#56861c" stroke-width="2.5"/>';
      L.forEach((r, j) => [...r].forEach((ch, i) => { const dans = j === 1 && i >= 1 && i <= 5; s += '<text x="' + (x0 + i * (c + g) + c / 2) + '" y="' + (y0 + j * (c + g) + c * 0.74) + '" text-anchor="middle" font-size="19" fill="' + (dans ? "#2d5a08" : "#5a4870") + '">' + ch + "</text>"; }));
      s += "</g>";
      s += '<g class="loupe" transform="translate(248 140)" filter="url(#' + p + '-om)"><rect x="18" y="16" width="12" height="40" rx="6" transform="rotate(-42 24 36)" fill="url(#' + p + '-purple)"/><circle r="28" fill="#bfe9ff" fill-opacity=".35" stroke="url(#' + p + '-cream)" stroke-width="8"/><path d="M-16 -10 a20 20 0 0 1 14 -12" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round" opacity=".8"/></g>';
      return svg(p, W, H, ["cream", "purple", "green"], s);
    },
    // Pays mystère : un globe brillant planté d'un drapeau, et les lettres du pays qui se devinent
    py() {
      const p = "py"; let s = decor(p, W, H, 3) + sol(p, 130, 200, 90, 10);
      s += '<defs><clipPath id="py-gl"><circle cx="130" cy="112" r="70"/></clipPath><radialGradient id="py-mer" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#9be7ff"/><stop offset=".55" stop-color="#3b9dff"/><stop offset="1" stop-color="#1a4f9c"/></radialGradient></defs>';
      s += '<g filter="url(#' + p + '-om)"><circle cx="130" cy="112" r="70" fill="url(#py-mer)"/><g clip-path="url(#py-gl)"><g class="tourne">' +
        '<path d="M70 70 q20 -14 40 -4 q14 8 6 22 q-10 14 -28 10 q-16 -2 -20 -14z M120 120 q16 -8 30 2 q10 10 0 26 q-12 16 -26 8 q-12 -8 -4 -36z M160 70 q14 -4 24 6 q6 10 -6 16 q-14 4 -18 -8z M40 130 q10 -6 20 4 q4 12 -8 14 q-12 0 -12 -18z" fill="#8cc63f"/>' +
        '<path d="M70 70 q20 -14 40 -4 q14 8 6 22 q-10 14 -28 10 q-16 -2 -20 -14z M120 120 q16 -8 30 2 q10 10 0 26 q-12 16 -26 8 q-12 -8 -4 -36z" fill="#56861c" opacity=".35" transform="translate(3 5)"/></g></g>' +
        '<ellipse cx="104" cy="78" rx="26" ry="14" transform="rotate(-30 104 78)" fill="#fff" opacity=".4"/><circle cx="130" cy="112" r="70" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width="3"/></g>';
      s += '<g class="drap" transform="translate(150 78)"><rect x="-2" y="-58" width="4" height="62" rx="2" fill="#e9eef5"/><circle cy="4" r="6" fill="url(#' + p + '-bred)"/>' +
        '<path d="M2 -56 h18 v30 h-18z" fill="#1f5fd1"/><path d="M20 -56 h16 v30 h-16z" fill="#fff"/><path d="M36 -56 h18 v30 h-18z" fill="#ff4d4d"/><path d="M2 -56 h52 v10 h-52z" fill="#fff" opacity=".18"/></g>';
      s += tuile(p, 196, 132, 34, 34, "F", "teal", { fs: 21, ep: 5, rx: 8 }) + tuile(p, 234, 132, 34, 34, "R", "teal", { fs: 21, ep: 5, rx: 8 }) + tuile(p, 272, 132, 34, 34, "?", "yellow", { fs: 21, ep: 5, rx: 8, cl: "bat" });
      return svg(p, W, H, ["teal", "yellow", "red"], s);
    },
    // Bombe à mots : la bombe brillante, sa syllabe, la mèche qui crépite
    bm() {
      const p = "bm"; let s = decor(p, W, H, 2) + sol(p, 165, 200, 80, 11);
      s += '<defs><radialGradient id="bm-corps" cx=".34" cy=".3" r=".8"><stop offset="0" stop-color="#8a74b8"/><stop offset=".5" stop-color="#3b2a5c"/><stop offset="1" stop-color="#140a26"/></radialGradient>' +
        '<radialGradient id="bm-feu" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff"/><stop offset=".3" stop-color="#ffe066"/><stop offset=".65" stop-color="#ff8a3d" stop-opacity=".8"/><stop offset="1" stop-color="#ff5d5d" stop-opacity="0"/></radialGradient></defs>';
      s += '<g class="bombe"><path d="M190 58 C200 34 222 28 240 22" stroke="#e2b97a" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M190 58 C200 34 222 28 240 22" stroke="#8a6a3a" stroke-width="6" fill="none" stroke-linecap="round" stroke-dasharray="3 7"/>' +
        '<rect x="170" y="50" width="30" height="22" rx="6" transform="rotate(32 185 61)" fill="#6b5a85"/><rect x="174" y="52" width="10" height="16" rx="3" transform="rotate(32 185 61)" fill="#fff" opacity=".3"/>' +
        '<circle cx="165" cy="124" r="64" fill="url(#bm-corps)"/><path d="M124 104 A46 46 0 0 1 156 76" stroke="#fff" stroke-width="9" stroke-linecap="round" fill="none" opacity=".35"/><circle cx="138" cy="94" r="5" fill="#fff" opacity=".6"/>' +
        tuile(p, 125, 106, 80, 40, "TRA", "cream", { fs: 26, ep: 5, rx: 12 }) + "</g>";
      s += '<g class="feu" transform="translate(240 22)"><circle r="20" fill="url(#bm-feu)"/>' + [0, 45, 90, 135, 180, 225, 270, 315].map((a, i) => '<path class="et" style="--d:' + i * 0.08 + 's" transform="rotate(' + a + ')" d="M0 -9 L2 -22 L0 -18 L-2 -22z" fill="#ffe066"/>').join("") + "</g>";
      return svg(p, W, H, ["cream"], s);
    },
  };
  window.ILLUS = I;
})();
