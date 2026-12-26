// ===== Bille Pop : dessin 3D (Three.js). Ne connaît aucune règle : il montre ce que le moteur a calculé. =====
import * as THREE from "/d/bille-three-b4b3ccfca7.js";
const { RoundedBoxGeometry, RoomEnvironment } = THREE;
import { Pop3D } from "/d/bille-pop3d-5c01b52984.js";
import { soude, fige, simple } from "/d/bille-soude-ef573ce681.js";
import { N, DIR, PIECES, haut, cle, dedans, vide } from "/d/bille-moteur-0329b11878.js";

export const H = .44, R = .25;                       // hauteur d'un demi-cube, rayon de la bille
const COUL = { cube: "#ff8fbb", demi: "#ffd23f", rampe: "#2ec4b6", petite: "#63c95a", virage: "#4a86f0", pont: "#ff9a52", tremplin: "#a66bf2", porte: "#fff3df", fixe: "#d99a52" };
const calme = matchMedia("(prefers-reduced-motion:reduce)").matches;
const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .34, envMapIntensity: .7, ...o });
const M = Object.fromEntries(Object.entries(COUL).map(([k, c]) => [k, mat(c)]));
M.creme = mat("#fff3df", { roughness: .4 }); M.piste = mat("#fffaf0", { roughness: .6 });

// chaque pièce a sa couleur, et la même en plus foncé pour ses panneaux, son pied et ses flèches
const FONCE = Object.fromEntries(Object.entries(COUL).map(([k, c]) => { const q = new THREE.Color(c), l = {}; q.getHSL(l); return [k, q.setHSL(l.h, l.s * .78, l.l * .74)]; })); for (const k in FONCE) M[k + "2"] = mat(FONCE[k], { roughness: .42 }); M.metal = mat("#dfe5f0", { roughness: .22, envMapIntensity: 1.1 });

// veines de bois dessinées une fois
function bois(base, veine) { const c = document.createElement("canvas"); c.width = 256; c.height = 64; const x = c.getContext("2d"); x.fillStyle = base; x.fillRect(0, 0, 256, 64); x.strokeStyle = veine; let g = 5; const al = () => (g = (g * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 15; i++) { const y = al() * 64; x.globalAlpha = .1 + al() * .22; x.lineWidth = .6 + al() * 1.8; x.beginPath(); x.moveTo(0, y); x.bezierCurveTo(80, y + al() * 9 - 4.5, 170, y + al() * 9 - 4.5, 256, y); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
const grain = bois("#eab676", "#9a5a22"), grainB = bois("#8c4a26", "#3c180a"), grainC = bois("#ffe0a8", "#cf964e");
M.fixe = mat("#ffffff", { map: grainB, roughness: .42 }); M.cadre = mat("#ffffff", { map: grain, roughness: .4 });
// les blocs du plateau : noyer foncé sur les côtés, érable clair là où la bille roule ; le chemin se lit d'un coup d'œil
M.voie = mat("#ffffff", { map: grainC, roughness: .5 }); M.flF = new THREE.MeshBasicMaterial({ color: "#8a4318", polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });

const flou = (() => { const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d"), d = x.createRadialGradient(32, 32, 12, 32, 32, 32); d.addColorStop(0, "rgba(60,20,40,.62)"); d.addColorStop(1, "rgba(60,20,40,0)"); x.fillStyle = d; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
function spirale() { const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d"); x.fillStyle = "#3a1470"; x.fillRect(0, 0, 128, 128); x.lineCap = "round"; [["#ff8fbb", 0], ["#7cf5ea", 2.09], ["#ffd23f", 4.19]].forEach(([k, d]) => { x.strokeStyle = k; x.lineWidth = 9; x.beginPath(); for (let i = 0; i <= 40; i++) { const r = 4 + i * 1.45, a = d + i * .085; i ? x.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r) : x.moveTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); } x.stroke(); }); x.fillStyle = "#fff"; x.beginPath(); x.arc(64, 64, 7, 0, 7); x.fill(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
const G = {}, geo = (k, f) => G[k] || (G[k] = f());
const boite = (w, h, d, r = .08) => geo("b" + [w, h, d, r], () => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, h / 2.05)));
function profil(pts, larg, biseau) { const s = new THREE.Shape(); pts.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: larg - 2 * biseau, bevelEnabled: true, bevelSize: biseau, bevelThickness: biseau, bevelSegments: 3, curveSegments: 4 }); g.translate(0, 0, -larg / 2 + biseau); return g; }
function secteur(r1, r2, h, biseau) { const s = new THREE.Shape(); s.absarc(0, 0, r2, 0, Math.PI / 2, false); s.absarc(0, 0, r1, Math.PI / 2, 0, true); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: biseau > 0, bevelSize: biseau, bevelThickness: biseau, bevelSegments: 2, curveSegments: 14 }); g.rotateX(Math.PI / 2); return g; }

M.fixe2 = mat("#a8602f", { roughness: .5 }); M.clou = mat("#7a3f18");
// une pièce, posée sur y = 0, tournée vers la direction 0 (+x)
const MOULE = {};
export function piece(t, fixe) { const k = t + (fixe ? "f" : ""); if (!MOULE[k]) { const g = moule(t, fixe); MOULE[k] = soude(g, t === "porte" ? g.userData.spi : g.children[0]); } const o = MOULE[k].clone(); if (t === "porte") o.userData.spi = o.children.find(q => q.material === M.spi); return o; }
function moule(t, fixe) {
  const g = new THREE.Group(), F = PIECES[t].forme, h = PIECES[t].h * H, m = fixe ? M.fixe : M[t], m2 = fixe ? M.fixe2 : M[t + "2"], voie = fixe ? M.voie : M.piste, add = (ge, ma, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(ge, ma); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; }, plate = (...a) => { const o = add(...a); o.castShadow = false; return o; };
  // le pied, et un panneau en creux sur chaque côté : le bloc a l'air fabriqué
  const habille = (haut = h) => { plate(boite(.965, .09, .965, .035), m2, 0, .046, 0); const y = .09 + (haut - .09) * .47, k = (haut - .09) * .56; for (const a of [0, 1, 2, 3]) { const o = plate(boite(.62, k, .03, .012), m2, Math.sin(a * Math.PI / 2) * .468, y, Math.cos(a * Math.PI / 2) * .468); o.rotation.y = a * Math.PI / 2; } };
  if (F === "plat") {
    add(boite(.95, h - .012, .95, .1), m, 0, h / 2, 0); habille(); plate(boite(.78, .03, .78, .014), voie, 0, h, 0);
    if (fixe) for (const [x, z] of [[-.31, -.31], [.31, .31], [-.31, .31], [.31, -.31]]) plate(geo("clou", () => new THREE.CylinderGeometry(.04, .04, .014, 10)), M.clou, x, h + .013, z);
    else { const e = plate(geo("eP" + (h > .5), () => h > .5 ? etoile3(5, .2, .1) : new THREE.CircleGeometry(.13, 24)), m, 0, h + .018, 0); e.rotation.x = -Math.PI / 2; }
  } else if (F === "pente") {
    const b = .035, a = .475 - b; add(geo("pe" + h, () => profil([[-a, b], [a, b], [a, b + .012], [-a, h - b]], .95, b)), m);
    // un panneau en triangle sur les flancs, un panneau au dos
    const x1 = .475 - .95 * .2 / h; plate(geo("fl" + h, () => profil([[-.35, .1], [x1, .1], [-.35, h * .87 - .1]], .985, .012)), m2); const d = plate(boite(.62, h * .5, .03, .012), m2, -.468, h * .45, 0); d.rotation.y = Math.PI / 2;
    // deux rebords de toboggan, une piste claire et des flèches qui montrent la descente
    for (const z of [-.42, .42]) add(geo("re" + h, () => profil([[-a, h * .4], [a, .03], [a, .16], [-a, h + .11]], .115, .035)), m, 0, 0, z);
    const q = Math.atan((h - 2 * b - .012) / (2 * a)), ym = (h + .012) / 2 + b / Math.cos(q), v = plate(boite(.87 / Math.cos(q), .02, .72, .009), voie, 0, ym, 0); v.rotation.z = -q;
    for (const x of h > .5 ? [-.26, .02, .3] : [-.2, .16]) { const f = plate(geo("ch", () => { const s = new THREE.Shape(); [[-.1, -.23], [.0, -.23], [.13, 0], [.0, .23], [-.1, .23], [.03, 0]].forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); const q = new THREE.ShapeGeometry(s); q.rotateX(-Math.PI / 2); return q; }), fixe ? M.flF : M["fl" + t] || (M["fl" + t] = new THREE.MeshBasicMaterial({ color: FONCE[t], polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })), x, ym - x * Math.tan(q) + .02, 0); f.rotation.z = -q; }
  } else if (F === "saut") {
    // tremplin : un socle, un vrai ressort en métal et une toile ronde marquée d'une étoile
    add(boite(.95, h * .4, .95, .08), m, 0, h * .2, 0); plate(boite(.965, .07, .965, .03), m2, 0, .036, 0);
    add(geo("res", () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 41 }, (_, i) => { const w = i / 40 * Math.PI * 6.4; return new THREE.Vector3(Math.cos(w) * .25, H * (.4 + i / 40 * .42), Math.sin(w) * .25); })), 72, .032, 7)), M.metal);
    const c = add(geo("anneau", () => new THREE.TorusGeometry(.385, .062, 12, 36)), M.demi, 0, h - .055, 0); c.rotation.x = Math.PI / 2; add(geo("toile", () => new THREE.CylinderGeometry(.37, .37, .03, 32)), fixe ? M.tremplin : m, 0, h - .03, 0);
    const e = plate(geo("eT", () => etoile3(5, .25, .12)), M.creme, 0, h - .008, 0); e.rotation.x = -Math.PI / 2; for (let i = 0; i < 8; i++) plate(geo("riv", () => new THREE.SphereGeometry(.028, 8, 6)), M.metal, Math.cos(i * .785 + .39) * .385, h + .003, Math.sin(i * .785 + .39) * .385);
  } else if (F === "porte") {
    // porte magique : un bloc de bois à runes turquoise, un anneau serti de gemmes et une spirale qui tourne
    add(boite(.95, h - .012, .95, .1), M.fixe, 0, h / 2, 0); plate(boite(.965, .09, .965, .035), M.fixe2, 0, .046, 0); for (const a of [0, 1, 2, 3]) { const o = plate(geo("rune", () => new THREE.TorusGeometry(.13, .035, 8, 24)), M.rune || (M.rune = new THREE.MeshBasicMaterial({ color: "#19d8c5" })), Math.sin(a * Math.PI / 2) * .468, h * .48, Math.cos(a * Math.PI / 2) * .468); o.rotation.y = a * Math.PI / 2; }
    const c = add(geo("pAn", () => new THREE.TorusGeometry(.375, .06, 12, 40)), M.rampe, 0, h + .01, 0); c.rotation.x = Math.PI / 2; for (const a of [0, 1, 2, 3]) add(geo("gem", () => new THREE.OctahedronGeometry(.075)), M.gemme || (M.gemme = mat("#ff8fbb", { roughness: .12, emissive: "#ff5a9f", emissiveIntensity: .35 })), Math.cos(a * Math.PI / 2 + Math.PI / 4) * .56, h + .02, Math.sin(a * Math.PI / 2 + Math.PI / 4) * .56);
    const o = plate(geo("spi", () => new THREE.CircleGeometry(.36, 40)), M.spi || (M.spi = new THREE.MeshBasicMaterial({ map: spirale() })), 0, h + .018, 0); o.rotation.x = -Math.PI / 2; g.userData.spi = o;
  } else if (F === "pont") {
    // pont : on roule dessus le long de x, l'arche est ouverte le long de z
    add(geo("po", () => { const b = .03, s = new THREE.Shape(), a = .475 - b, y = h - b; s.moveTo(-a, b); s.lineTo(-a, y); s.lineTo(a, y); s.lineTo(a, b); s.lineTo(.33, b); s.absellipse(0, .14, .33, h - .36, 0, Math.PI, false); s.lineTo(-.33, b); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: .95 - 2 * b, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 2, curveSegments: 16 }); g.translate(0, 0, -.475 + b); return g; }), m);
    // l'arche est soulignée, les planches sont claires, un poteau rond à chaque coin
    for (const z of [-.462, .462]) { const o = plate(geo("arc", () => new THREE.TorusGeometry(.355, .035, 8, 24, Math.PI)), m2, 0, .14, z); o.scale.y = (h - .335) / .355; add(boite(.95, .13, .1, .045), m, 0, h + .055, z * .91); }
    for (const x of [-.345, -.115, .115, .345]) plate(boite(.19, .02, .68, .008), voie, x, h + .004, 0); for (const x of [-.4, .4]) for (const z of [-.42, .42]) add(geo("pom", () => new THREE.SphereGeometry(.078, 14, 10)), m2, x, h + .14, z);
  } else {
    // virage : entre par -x, sort par +z ; le centre du quart de tour est au coin (-.5, +.5)
    add(boite(.95, h - .012, .95, .1), m, 0, h / 2, 0); habille();
    const q = (ge, ma, y) => { const o = add(ge, ma, -.475, y, .475); o.rotation.y = Math.PI / 2; return o; }, au = (r, w, y) => [-.475 + Math.cos(w) * r, y, .475 - Math.sin(w) * r];
    q(geo("pi", () => secteur(.28, .74, .006, 0)), voie, h + .01).castShadow = false; for (const w of [.26, .785, 1.31]) { const o = plate(geo("pas", () => new THREE.CircleGeometry(.055, 16)), m2, ...au(.51, w, h + .014)); o.rotation.x = -Math.PI / 2; }
    q(geo("ba", () => secteur(.79, .89, .17, .03)), m, h + .17); q(geo("bi2", () => secteur(.05, .21, .07, .02)), m2, h + .07); for (const w of [.07, .785, 1.5]) add(geo("pom", () => new THREE.SphereGeometry(.078, 14, 10)), m2, ...au(.84, w, h + .19));
  }
  return g;
}
const fant = c => M["f" + c] || (M["f" + c] = new THREE.MeshStandardMaterial({ color: c, transparent: true, opacity: .6, roughness: .5 }));
const FIN = [2, 1.6, 1.3, 1.3, 1], LEGER = 3, finGarde = () => { let f = null; try { f = localStorage.getItem("mp-bille-finesse"); } catch (e) {} return f === null ? (matchMedia("(pointer:coarse)").matches ? 1 : 0) : Math.max(0, Math.min(FIN.length - 1, +f || 0)); };   // points par pixel, du plus fin au plus léger ; à partir de LEGER, décor sans reflets
export const angle = r => -r * Math.PI / 2;

// les univers : couleurs des murs, du sol, et ce qui les habille
export const THEMES = {
  atelier: { murs: ["#7d4fc0", "#6b3fab"], sol: ["#fff6e6", "#e6d3f2"], bois: "#b98a66", jour: ["#fff0da", "#a8683a", "#ffdca6"], ombre: "#2c1208" },
  jardin: { murs: ["#15907f", "#0f7a6c"], sol: ["#fffaf0", "#e9e0b8"], bois: "#e8bd86", jour: ["#fbfbe6", "#6f9a4a", "#ffefc0"], ombre: "#16300a" },
  fabrique: { murs: ["#d8437f", "#c0326c"], sol: ["#fffaf2", "#f8c9d4"], bois: "#ffd9a0", jour: ["#ffeef2", "#8a6fae", "#ffe3c4"], ombre: "#2a1440" },
  ciel: { murs: ["#2f86d6", "#2272be"], sol: ["#ffffff", "#aedcf8"], bois: "#ffd9a0", jour: ["#f4f6ff", "#a9a2e8", "#fff0cf"], ombre: "#4a4a9c" },
  grotte: { murs: ["#6a3ad6", "#532bb6"], sol: ["#f7f0ff", "#c8b0f2"], bois: "#f0bd8c", jour: ["#d6ceff", "#3c3f8f", "#ffd9b0"], ombre: "#0a0626" },
};
const EL0 = .75, DESSUS = .46, LOIN = 23;   // caméra : 43° au-dessus du sol, 69° pour la vue de haut ; plus LOIN est petit, plus la perspective est forte
const SOL = -1.8, HAUT = 8 * H;   // SOL : le sol du décor peint, sous le socle
const etoile3 = (n, a, b) => { const s = new THREE.Shape(); for (let i = 0; i < n * 2; i++) { const r = i % 2 ? b : a, w = i * Math.PI / n + Math.PI / 2; i ? s.lineTo(Math.cos(w) * r, Math.sin(w) * r) : s.moveTo(Math.cos(w) * r, Math.sin(w) * r); } s.closePath(); return new THREE.ShapeGeometry(s); };
export class Scene {
  constructor(toile) {
    const r = this.r = new THREE.WebGLRenderer({ canvas: toile, antialias: true, alpha: true, powerPreference: "high-performance" });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.shadowMap.autoUpdate = false; r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.12;
    const s = this.s = new THREE.Scene(), ciel = () => { const pm = new THREE.PMREMGenerator(r); s.environment = pm.fromScene(new RoomEnvironment(), .04).texture; pm.dispose(); }; ciel();
    // le téléphone a repris la carte graphique (appli changée, écran éteint) : on refait la lumière et les ombres au retour
    toile.addEventListener("webglcontextlost", e => { e.preventDefault(); this.perdu = true; }); toile.addEventListener("webglcontextrestored", () => { this.perdu = false; setTimeout(() => { ciel(); if (this.sol.shadow.map) { this.sol.shadow.map.dispose(); this.sol.shadow.map = null; } this.ombre(); }, 0); });
    s.environmentIntensity = .4;
    this.cam = new THREE.PerspectiveCamera(30, 1, .5, 60); this.cam.updateProjectionMatrix = () => { const c = this.cam, L = this.lim || [-1, 1, 1, -1], x = (L[0] + L[1]) / 2, y = (L[2] + L[3]) / 2, w = (L[1] - L[0]) / 2 / c.zoom, h = (L[2] - L[3]) / 2 / c.zoom, n = c.near; c.projectionMatrix.makePerspective((x - w) * n, (x + w) * n, (y + h) * n, (y - h) * n, n, c.far); c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); }; this.vers = new THREE.Vector3(1, 1.55, 1).normalize(); this.vue = { az: 0, el: 0, zoom: 1, x: 0, y: 0 }; this.but = { az: 0, el: 0, zoom: 1, x: 0, y: 0 };
    s.add(this.voute = new THREE.HemisphereLight("#fff1dc", "#5a3590", .95));
    const l = this.sol = new THREE.DirectionalLight("#ffe2b4", 3.1); l.position.set(10, 11, 3); l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.radius = 2.4; l.shadow.bias = -.0006; l.shadow.normalBias = .02; Object.assign(l.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 32 }); l.target.position.set(2.5, 0, 2.5); s.add(l, l.target);
    this.socle(); this.habits = new THREE.Group(); s.add(this.habits); this.jeu = new THREE.Group(); s.add(this.jeu); this.aides = new THREE.Group(); s.add(this.aides);
    this.anims = new Set(); this.piles = new Map(); this.tourne = []; this.ray = new THREE.Raycaster(); this.t0 = performance.now(); this.sale = true; this.dern = 0; this.vit = 1; this.trace = []; this.creePop(); this.bords(); this.chauffe();
    const tic = t => { requestAnimationFrame(tic); if (!document.hidden && toile.clientWidth && !this.perdu) this.image(t); }; requestAnimationFrame(tic);
    new ResizeObserver(() => this.taille()).observe(toile);
  }
  // le plateau : socle, dalles, deux murs, le même pour tous les univers ; seules les couleurs changent
  socle() {
    const g = this.fond = new THREE.Group(), c = (N - 1) / 2, add = (ge, m, x, y, z) => { const o = new THREE.Mesh(ge, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
    add(boite(N + .6, .42, N + .6, .17), M.cadre, c, -.31, c); const t = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), this.mOmbre = new THREE.ShadowMaterial({ color: "#1c0f2e", opacity: .34 })); t.rotation.x = -Math.PI / 2; t.position.set(c, SOL + .016, c); t.receiveShadow = true; g.add(t);
    // ombre douce tout autour du socle : le plateau est posé dans le décor
    const nappe = (t, m, op) => { const k = document.createElement("canvas"); k.width = k.height = 128; const q = k.getContext("2d"), d = 128 * (N + .7) / t / 2; q.filter = `blur(${m}px)`; q.fillStyle = "#fff"; q.fillRect(64 - d, 64 - d, d * 2, d * 2); const os = new THREE.Mesh(new THREE.PlaneGeometry(t, t), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: op, map: new THREE.CanvasTexture(k) })); os.rotation.x = -Math.PI / 2; os.position.set(c, SOL + .02, c); os.renderOrder = -1; g.add(os); return os.material; };
    this.mSol = [nappe(N + 2.4, 3, .62), nappe(N + 7, 11, .4)];
    this.dalles = new THREE.InstancedMesh(boite(.95, .12, .95, .05), mat("#ffffff", { roughness: .55 }), N * N); this.dalles.receiveShadow = true; g.add(this.dalles);
    this.mMur = [0, 1].map(() => mat("#ffffff", { roughness: .58 })); 
    const top = HAUT + .07; add(geo("pot", () => new THREE.CylinderGeometry(.24, .24, top + .3, 24)), M.cadre, -.65, top / 2 - .02, -.65).userData.mur = "c"; add(geo("bou", () => new THREE.SphereGeometry(.25, 24, 16)), M.demi, -.65, top + .26, -.65).userData.mur = "c";
    // ombres douces dans les angles
    const om = (w, x, y, z, rx, ry, rz) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w[0], w[1]), M.angle || (M.angle = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: .4, map: (() => { const k = document.createElement("canvas"); k.width = 4; k.height = 64; const q = k.getContext("2d"), d = q.createLinearGradient(0, 64, 0, 0); d.addColorStop(0, "rgba(50,15,60,.75)"); d.addColorStop(1, "rgba(50,15,60,0)"); q.fillStyle = d; q.fillRect(0, 0, 4, 64); return new THREE.CanvasTexture(k); })() }))); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); g.add(o); };
    om([N, .8], c, .4, -.52, 0, 0, 0); om([N, .8], -.52, .4, c, 0, Math.PI / 2, 0); om([N, .7], c, .006, -.15, -Math.PI / 2, 0, Math.PI); om([N, .7], -.15, .007, c, -Math.PI / 2, 0, -Math.PI / 2); this.s.add(g);
  }
  // les deux murs en planches, avec la porte où se tient Pop, à la hauteur de départ de la bille
  murs(D) {
    const g = this.gMur || (this.gMur = new THREE.Group(), this.s.add(this.gMur), this.gMur); this.vide(g); const b0 = D.h * H, p0 = D.i - .95, p1 = D.i + .95;
    for (const m of ["x", "z"]) { const pan = (u0, u1, y0, y1, ma, ep = .24, dec = 0) => { const L = u1 - u0, h = y1 - y0, o = new THREE.Mesh(m === "x" ? boite(ep, h - .025, L - .01, .06) : boite(L - .01, h - .025, ep, .06), ma); m === "x" ? o.position.set(-.65 + dec, (y0 + y1) / 2, (u0 + u1) / 2) : o.position.set((u0 + u1) / 2, (y0 + y1) / 2, -.65 + dec); o.castShadow = o.receiveShadow = true; g.add(o); o.userData.mur = m; return o; };
      for (let k = 0; k < 4; k++) { const y0 = k * 2 * H, y1 = y0 + 2 * H, ma = this.mMur[k % 2]; if (m !== D.mur || y1 <= b0 + .02) { pan(-.51, N - .49, y0, y1, ma); continue; } pan(-.51, p0, y0, y1, ma); if (y0 < b0 - .05) pan(p0, N - .49, y0, b0, ma); }
      // la lisse de bois en haut ; à la place de Pop, le mur s'ouvre et devient son balcon
      if (m !== D.mur) pan(-.66, N - .34, HAUT - .01, HAUT + .16, M.cadre, .38); else { pan(-.66, p0 + .02, HAUT - .01, HAUT + .16, M.cadre, .38); pan(p1 - .1, N - .34, b0 - .01, b0 + .16, M.cadre, .38); pan(p0 - .06, p0 + .07, b0, HAUT, M.cadre, .32); pan(p0 - .1, p1 + .1, b0 - .19, b0 + .012, M.cadre, 1.5, -.5).userData.mur = 0; pan(p0 + .22, p1 - .22, SOL, b0 - .15, M.fixe, .8, -.72).userData.mur = 0; pan(p0 + .06, p1 - .06, SOL, SOL + .22, M.cadre, 1.1, -.72).userData.mur = 0; } }
    for (const o of this.habits.children) { const t = o.userData.g; if (t) o.visible = !(t.m === (D.mur === "z" ? 1 : 0) && t.u > D.i - 1.15); }
  }
  // ----- ce qui habille chaque univers : une guirlande sur les murs, des objets autour du plateau -----
  habille(nom) {
    if (this.nomTheme === nom) return; this.nomTheme = nom; const T = THEMES[nom], g = this.habits; this.vide(g); this.tourne = []; T.murs.forEach((c, i) => this.mMur[i].color.set(c)); M.cadre.color.set(T.bois); this.voute.color.set(T.jour[0]); this.voute.groundColor.set(T.jour[1]); this.sol.color.set(T.jour[2]); this.mSol.forEach(m => m.color.set(T.ombre)); this.mOmbre.color.set(T.ombre);
    let tag = null; const K = M.k || (M.k = {}), ma = (c, o) => K[c] || (K[c] = mat(c, o)), add = (ge, m, x, y, z, rx = 0, ry = 0, rz = 0, e = 1, p = g) => { const o = new THREE.Mesh(ge, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.scale.setScalar(e); o.castShadow = p === g ? x > -.7 && z > -.7 : p.position.x > -.7 && p.position.z > -.7; o.receiveShadow = true; if (tag && p === g) o.userData.g = tag; p.add(o); return o; };
    const cyl = (a, b, h, n = 20) => geo("c" + [a, b, h, n], () => new THREE.CylinderGeometry(a, b, h, n)), sph = r => geo("s" + r, () => r < .25 ? new THREE.SphereGeometry(r, 11, 8) : new THREE.SphereGeometry(r, 18, 12)), cone = (r, h, n = 20) => geo("n" + [r, h, n], () => new THREE.ConeGeometry(r, h, n));
    const mur = f => { for (let i = 0; i < 9; i++) { const u = -.25 + i * .72; tag = { u, m: 0 }; f(u, i, 0); tag = { u, m: 1 }; f(u, i, 1); } tag = null; }, PAL = ["#ff8fbb", "#ffd23f", "#2ec4b6", "#4a86f0", "#ff9a52"];
    if (nom === "atelier") {
      const fan = geo("fan", () => { const s = new THREE.Shape(); s.moveTo(-.24, 0); s.lineTo(.24, 0); s.lineTo(0, -.46); s.closePath(); return new THREE.ExtrudeGeometry(s, { depth: .03, bevelEnabled: false }); });
      mur((u, i, m) => m ? add(fan, ma(PAL[i % 5]), u, HAUT - .06, -.5) : add(fan, ma(PAL[(i + 2) % 5]), -.5, HAUT - .06, u, 0, Math.PI / 2));
    } else if (nom === "jardin") {
      mur((u, i, m) => { const x = m ? u : -.5, z = m ? -.5 : u, y = HAUT - .05 - (i % 3) * .1; add(sph(.27), ma(i % 2 ? "#2f9d6b" : "#48b97f"), x, y, z, 0, 0, 0, 1 - (i % 3) * .12); add(sph(.2), ma("#3fae76"), x + (m ? .3 : 0), y - .22, z + (m ? 0 : .3)); if (i % 2 === 0) { add(sph(.1), ma(PAL[i % 5]), x + (m ? .1 : .2), y + .02, z + (m ? .2 : .1)); add(sph(.05), ma("#fff3df"), x + (m ? .1 : .29), y + .03, z + (m ? .29 : .1)); } });
    } else if (nom === "ciel") {
      mur((u, i, m) => { if (i % 2) return; const x = m ? u : -.5, z = m ? -.5 : u, y = HAUT - .02 - (i % 4) * .06; add(sph(.24), ma("#ffffff", { roughness: .9 }), x, y, z); add(sph(.18), ma("#ffffff"), x + (m ? .27 : 0), y - .05, z + (m ? 0 : .27)); add(sph(.17), ma("#ffffff"), x - (m ? .26 : 0), y - .06, z - (m ? 0 : .26)); });
    } else if (nom === "grotte") {
      mur((u, i, m) => { const x = m ? u : -.47, z = m ? -.47 : u; add(geo("oct", () => new THREE.ConeGeometry(.13, .42, 6)), ma(PAL[(i * 2 + m) % 5], { roughness: .15, emissive: PAL[(i * 2 + m) % 5], emissiveIntensity: .3 }), x, HAUT - .22 - (i % 2) * .08, z, Math.PI, 0, 0); });
    } else {
      mur((u, i, m) => { const x = m ? u : -.42, z = m ? -.42 : u; add(sph(.15), new THREE.MeshBasicMaterial({ color: ["#ffe27a", "#ff9fc4", "#8ef0e2"][i % 3] }), x, HAUT - .3 - (i % 2) * .1, z).castShadow = false; add(cyl(.05, .06, .12, 10), ma("#7a4a9c"), x - (m ? 0 : .06), HAUT - .12 - (i % 2) * .1, z - (m ? .06 : 0)); });
    }
    this.socles(nom, add, ma, cyl, sph, cone); this.abords(nom, add, ma, cyl, sph, cone);
    this.ombre();
  }
  // ce qui porte le plateau : pierres et mousse, établi, estrade de jouets, nuages, roche et cristaux (deux côtés visibles)
  socles(nom, add, ma, cyl, sph, cone) {
    let g = 11; const al = (a, b) => a + (g = g * 16807 % 2147483647) / 2147483647 * (b - a), F0 = -.75, F1 = N - .22, h0 = -.5, bas = SOL, mi = (N - 1) / 2, cotes = f => { for (let c = 0; c < 4; c++) f((u, y, v) => { const w = c > 1 ? 2 * mi - v : v; return c % 2 ? [u, y, w] : [w, y, u]; }, c % 2); };
    const bloc = (w, h, d, r, m, p, ry = 0) => add(boite(w, h, d, r), m, ...p, 0, ry, 0);
    if (nom === "jardin" || nom === "grotte") { const PI = nom === "jardin" ? ["#b9a58a", "#a8957c", "#c7b498"] : ["#6d5a9c", "#5d4b8a", "#7c69ac"].map(c => c);
      bloc(N + .5, h0 - bas, N + .5, .2, ma(PI[1], { roughness: .9 }), [mi, (h0 + bas) / 2, mi]);
      cotes((P, c) => { for (let u = F0 + .1; u < F1 - .1;) { let w = al(.7, 1.15); if (F1 + .02 - u - w < .55) w = F1 + .02 - u; const h = al(.95, 1.27); bloc(w - .05, h, al(.5, .66), .16, ma(PI[(u * 7 | 0) % 3 < 0 ? 0 : (u * 7 | 0) % 3], { roughness: .9 }), P(u + w / 2, h0 - .02 - h / 2, F1 - .24), c ? 0 : Math.PI / 2); u += w; } });
      if (nom === "jardin") { const v = ["#6fae3f", "#83c04c", "#5b9a38"]; cotes(P => { for (let u = F0; u < F1 + .2; u += .24) { const r = add(sph(.18), ma(v[Math.abs(u * 10 | 0) % 3], { roughness: 1 }), ...P(u + al(-.05, .05), h0 + .02 - al(0, .07), F1 - .06 + al(-.05, .07))); r.scale.set(1.15, al(.5, .85), 1.15); } for (let k = 0; k < 4; k++) { const u = al(F0, F1); add(sph(.14), ma(v[k % 3], { roughness: 1 }), ...P(u, h0 - al(.2, .4), F1 + .0)); } for (const [u, k] of [[-.2, "#ffffff"], [2.1, "#ff8fbb"], [4.7, "#ffd23f"]]) for (let i = 0; i < 5; i++) add(sph(.065), ma(i ? k : "#ffb01f"), ...P(u + (i ? Math.cos(i * 1.57) * .1 : 0), h0 + .14 + (i ? Math.sin(i * 1.57) * .1 : 0), F1 + .16)); }); }
      else cotes(P => { for (const [u, e, k, r] of [[-.4, 1.1, "#7cf5ea", .2], [0, .7, "#b98cff", -.2], [3.1, .8, "#ff8fbb", .15], [5.3, 1.15, "#7cf5ea", -.18], [4.9, .65, "#ffd23f", .2]]) { const m = ma(k, { roughness: .15, emissive: k, emissiveIntensity: .35 }), p = P(u, bas + .3 * e, F1 + .25); add(cyl(.13, .17, .6, 6), m, ...p, 0, 0, r, e); add(cone(.13, .3, 6), m, p[0] - Math.sin(r) * .45 * e, p[1] + .44 * e, p[2], 0, 0, r, e); } });
    } else if (nom === "atelier") { bloc(N + .9, .34, N + .9, .12, M.fixe, [mi, h0 - .17, mi]); bloc(N + .3, h0 - bas - .34, N + .3, .08, ma("#a86b34", { roughness: .7 }), [mi, (h0 - .34 + bas) / 2, mi]); cotes((P, c) => { for (let k = 0; k < 4; k++) { const u = F0 + .82 + k * 1.63; bloc(1.5, .6, .12, .06, M.cadre, P(u, h0 - .82, F1 - .08), c ? 0 : Math.PI / 2); add(sph(.09), M.demi, ...P(u, h0 - .82, F1 + .02)); } });
    } else if (nom === "ciel") { cotes(P => { for (let u = F0 - .1; u < F1 + .4; u += .52) { const e = al(.42, .62); add(sph(1), ma("#ffffff", { roughness: 1 }), ...P(u, h0 - .25 - al(0, .2), F1 - .1 + al(0, .25)), 0, 0, 0, e); add(sph(1), ma("#e6f0ff", { roughness: 1 }), ...P(u + .2, bas + .3, F1 - .25), 0, 0, 0, e * .95); } });
    } else { bloc(N + .8, .26, N + .8, .12, ma("#fff3df"), [mi, h0 - .13, mi]); bloc(N + .4, h0 - bas - .26, N + .4, .1, ma("#e2688f"), [mi, (h0 - .26 + bas) / 2, mi]); cotes((P, c) => { for (let k = 0; k < 9; k++) { const o = add(cyl(.2, .2, .12, 20), ma(["#ffd23f", "#2ec4b6", "#4a86f0"][k % 3]), ...P(F0 + .4 + k * .71, h0 - .78, F1 - .05)); c ? o.rotation.x = Math.PI / 2 : o.rotation.z = Math.PI / 2; } }); }
    this.pied(nom, add, ma, cyl, sph, cone, al, cotes, F0, F1);
  }
  // le pied du plateau : le décor remonte contre le socle, sur les quatre côtés
  pied(nom, add, ma, cyl, sph, cone, al, cotes, F0, F1) {
    const L = F1 - F0, touffe = (P, u, v, e, n = 5) => { for (let i = 0; i < n; i++) { const w = i * 2.4, [x, y, z] = P(u + Math.cos(w) * .1 * e, SOL + .3 * e, v + Math.sin(w) * .06); add(cone(.075, .66, 4), ma(["#5b9a38", "#83c04c", "#6fae3f"][i % 3], { roughness: 1 }), x, y, z, Math.sin(w) * .4, 0, -Math.cos(w) * .4, e); } };
    cotes(P => {
      if (nom === "jardin") { for (let k = 0; k < 7; k++) touffe(P, F0 + L * (k + al(.2, .8)) / 7, F1 + al(.12, .26), al(.7, 1.25)); for (let k = 0; k < 5; k++) { const o = add(sph(.18), ma(k % 2 ? "#6fae3f" : "#5b9a38", { roughness: 1 }), ...P(F0 + L * (k + al(.1, .9)) / 5, SOL + .04, F1 + .12), 0, 0, 0, al(1, 1.7)); o.scale.y *= .6; } const f = add(sph(.18), ma("#4f8f34", { roughness: 1 }), ...P(F1 + .1, SOL + .1, F1 + .1), 0, 0, 0, 2.6); f.scale.y *= .7; }
      else if (nom === "atelier") { for (let k = 0; k < 6; k++) { const o = add(geo("cop2", () => new THREE.TorusGeometry(.13, .04, 5, 12, 4.4)), ma(k % 2 ? "#f8dfae" : "#e2b277"), ...P(F0 + L * (k + al(.1, .9)) / 6, SOL + .1, F1 + al(.35, .55)), al(-.3, .3), al(0, 3), 0, al(.7, 1.1)); o.castShadow = true; } }
      else if (nom === "fabrique") { for (let k = 0; k < 7; k++) add(sph(.16), ma(["#ffd23f", "#2ec4b6", "#4a86f0", "#fff3df"][(al(0, 4)) | 0]), ...P(F0 + L * (k + al(.1, .9)) / 7, SOL + .15, F1 + al(.38, .6)), 0, 0, 0, al(.7, 1.1)); }
      else if (nom === "ciel") { for (let k = 0; k < 8; k++) { const o = add(sph(1), ma(k % 2 ? "#ffffff" : "#eef3ff", { roughness: 1 }), ...P(F0 + L * (k + .5) / 8, SOL + .08, F1 + al(.2, .5)), 0, 0, 0, al(.45, .75)); o.scale.y *= .62; } }
      else for (let k = 0; k < 7; k++) { const o = add(sph(.25), ma(k % 2 ? "#5d4b8a" : "#7c69ac", { roughness: .9 }), ...P(F0 + L * (k + al(.1, .9)) / 7, SOL + .04, F1 + al(.2, .42)), 0, al(0, 3), 0, al(.7, 1.5)); o.scale.y *= .7; if (k % 3 === 1) add(cone(.13, .3, 6), ma("#7cf5ea", { roughness: .15, emissive: "#7cf5ea", emissiveIntensity: .35 }), ...P(F0 + L * (k + .5) / 7, SOL + .2, F1 + .45), 0, 0, al(-.3, .3), 1.3); }
    });
  }
  // quelques objets posés au sol, devant le socle
  abords(nom, add, ma, cyl, sph, cone) {
    const y = SOL, pose = (ge, m, x, h, z, rx = 0, ry = 0, rz = 0, e = 1) => add(ge, m, x, y + h, z, rx, ry, rz, e), plat = (o, k) => { o.scale.y *= k; return o; };
    if (nom === "jardin") {
      for (const [x, z, e] of [[7.05, 1.1, 1], [7.45, 1.75, .62], [1.0, 7.15, .85]]) { pose(cyl(.15, .2, .6), ma("#fff0d6"), x, .3 * e, z, 0, 0, 0, e); plat(pose(sph(.46), ma("#f0716a"), x, .6 * e, z, 0, 0, 0, e), .68); for (const [a, b] of [[.22, .1], [-.1, .28], [.05, -.2], [.3, -.12]]) pose(sph(.07), ma("#fff6ea"), x + a * e, (.6 + .27) * e, z + b * e, 0, 0, 0, e); }
      for (const [x, z, e] of [[2.6, 7.2, .52], [3.7, 7.75, .42], [7.35, 3.7, .5], [7.9, 4.75, .4], [1.9, 7.9, .3]]) plat(pose(sph(1), ma("#b7a78e", { roughness: .9 }), x, .04, z, 0, x, 0, e * 1.1), .34);
      for (const [x, z] of [[6.75, 2.6], [5.1, 6.85], [6.9, 5.4], [-.4, 6.9], [6.95, -.3]]) for (let i = 0; i < 5; i++) pose(cone(.07, .62, 5), ma(i % 2 ? "#6fae3f" : "#83c04c"), x + Math.cos(i * 1.3) * .13, .27, z + Math.sin(i * 1.3) * .13, Math.sin(i * 1.3) * .35, 0, -Math.cos(i * 1.3) * .35);
      for (const [x, z, k] of [[6.95, 4.55, "#ff8fbb"], [4.4, 7.05, "#ffffff"], [.2, 7.3, "#ffd23f"]]) for (let i = 0; i < 6; i++) pose(sph(.1), ma(i ? k : "#ffb01f"), x + (i ? Math.cos(i * 1.257) * .15 : 0), .2 + (i ? 0 : .05), z + (i ? Math.sin(i * 1.257) * .15 : 0));
    } else if (nom === "atelier") {
      // un tapis rond : le plateau de bois se détache du parquet
      for (const [r, c, k] of [[5.75, "#f6e3c0", .003], [5.5, "#2f8f8c", .006], [5.05, "#f6e3c0", .009], [4.93, "#277a7c", .012]]) add(geo("tap" + r, () => new THREE.CircleGeometry(r, 64)), ma(c, { roughness: 1 }), 2.5, SOL + k, 2.5, -Math.PI / 2).castShadow = false;
      for (const [x, z, e, r, c] of [[7.0, .9, .62, .3, M.fixe], [7.15, 1.9, .42, .9, ma("#e2a45c")], [.8, 7.1, .55, -.4, M.fixe]]) { const o = pose(boite(1, 1, 1, .1), c, x, e / 2, z, 0, r, 0, e); o.receiveShadow = true; }
      pose(cyl(.34, .34, .1), ma("#f2c48a"), 2.1, .05, 7.35); pose(cyl(.24, .24, .42), ma("#58b9a8"), 2.1, .3, 7.35); pose(cyl(.34, .34, .1), ma("#f2c48a"), 2.1, .55, 7.35);
      pose(cyl(.11, .11, 1.7, 6), ma("#ffd23f"), 7.15, .11, 4.0, Math.PI / 2, 0, .25); pose(cone(.11, .28, 6), ma("#f6dcb4"), 7.4, .11, 4.95, Math.PI / 2, 0, -.25);
      for (const [x, z, r] of [[4.3, 7.1, .4], [4.9, 7.3, 1.6], [7.0, 5.7, 2.4]]) { const o = pose(geo("cop", () => new THREE.TorusGeometry(.17, .045, 6, 16, 4.6)), ma("#f8dfae"), x, .16, z, 0, r, 0); o.castShadow = true; }
    } else if (nom === "fabrique") {
      pose(sph(.44), ma("#ff8fbb"), 7.05, .44, 1.1); pose(cyl(.455, .455, .13), ma("#fff3df"), 7.05, .44, 1.1, .4, 0, .3); for (const [x, z, e, r, c] of [[.8, 7.1, .6, .3, "#4a86f0"], [1.75, 7.3, .5, -.3, "#ffd23f"], [1.2, 7.2, .42, .7, "#2ec4b6"]]) pose(boite(1, 1, 1, .12), ma(c), x, c === "#2ec4b6" ? .8 : e / 2, z, 0, r, 0, e);
      for (const [x, z, c, k] of [[7.2, 3.6, "#ffd23f", 9], [4.2, 7.3, "#f0716a", 8]]) { pose(cyl(.4, .4, .16), ma(c), x, .08, z); for (let i = 0; i < k; i++) { const a = i / k * Math.PI * 2; pose(boite(.2, .16, .18, .03), ma(c), x + Math.cos(a) * .45, .08, z + Math.sin(a) * .45, 0, -a, 0); } pose(cyl(.14, .14, .2), ma("#fff3df"), x, .1, z); }
    } else if (nom === "ciel") { for (const [x, z, e] of [[7.3, 1.0, .5], [7.9, 1.5, .36], [1.0, 7.4, .46], [1.6, 7.9, .34], [7.5, 4.4, .4], [4.3, 7.6, .38]]) { pose(sph(1), ma("#ffffff", { roughness: 1 }), x, .25, z, 0, 0, 0, e); pose(sph(1), ma("#f3ecff", { roughness: 1 }), x + .45 * e, .12, z - .5 * e, 0, 0, 0, e * .72); }
    } else for (const [x, z, h, k] of [[7.1, .9, 1.25, 0], [7.5, 1.6, .75, 0], [.9, 7.1, 1.1, 0], [1.6, 7.45, .6, 0], [7.25, 3.9, .32, 1], [7.7, 4.6, .24, 1], [3.9, 7.3, .3, 1], [4.9, 7.2, .2, 1]]) k ? plat(pose(sph(1), ma("#7c69ac"), x, .05, z, 0, 0, 0, h), .6) : pose(cone(.34, 1, 9), ma("#7c69ac"), x, h / 2, z, 0, 0, 0, h);
  }
  sols(niv) { const d = this.dalles, m4 = new THREE.Matrix4(), co = new THREE.Color(), T = THEMES[this.nomTheme]; for (let x = 0; x < N; x++) for (let z = 0; z < N; z++) { const i = x * N + z, v = vide(niv, x, z); d.setMatrixAt(i, v ? m4.makeScale(0, 0, 0) : m4.makeTranslation(x, -.06, z)); d.setColorAt(i, co.set(T.sol[(x + z) % 2])); if (v) { const o = new THREE.Mesh(geo("vi", () => { const g = new THREE.PlaneGeometry(1.0, 1.0); g.rotateX(-Math.PI / 2); return g; }), M.creux || (M.creux = new THREE.MeshBasicMaterial({ color: "#1d0b33" }))); o.position.set(x, -.094, z); this.jeu.add(o); } } d.instanceMatrix.needsUpdate = d.instanceColor.needsUpdate = true; d.computeBoundingSphere(); }
  // ----- Pop, le lanceur -----
  creePop() { const p = this.pop = new Pop3D(); this.s.add(p.g); const o = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.0), new THREE.MeshBasicMaterial({ map: flou, transparent: true, depthWrite: false })); o.rotation.x = -Math.PI / 2; o.position.y = .016; p.g.add(o); this.balle = "libre"; this.air = null; p.lancerEnLair = () => { if (this.balle === "main") this.air = 0; }; }
  tient(dt) { const b = this.bille; if (!b) return; if (this.balle === "cachee") { b.visible = false; return; } if (this.balle !== "main") return; const m = this.pop.main(); m.y += .3; if (this.air !== null) { this.air += dt / .66; if (this.air >= 1) { this.air = null; b.scale.setScalar(1); } else { m.y += (this.pop.fort ? 4.6 : 2.6) * this.air * (1 - this.air); this.boule.rotation.x += dt * (this.pop.fort ? 15 : 9); const e = Math.abs(1 - 2 * this.air) * .14; b.scale.set(1 - e / 2, 1 + e, 1 - e / 2); } } b.visible = true; b.position.copy(m); }
  repos() { const f = this.suite; this.suite = null; f ? f() : this.pop.attend(); }
  // ce que Pop mime : content d'une pièce bien posée, « non » du doigt, montre une case, a peur
  mime(quoi, c) { const p = this.pop, v = c && new THREE.Vector3(c.x, (c.y || 0) * H + .4, c.z), f = { oui: () => p.oui(v), non: () => p.non(), montre: () => p.montre(v), peur: () => p.craint(), ote: () => p.hausse(), tour: () => p.tourne(v), chat: () => p.chatouille(),  repos: () => p.attendApres() }[quoi]; if (!f) return; if (p.occupe && quoi !== "peur") { if (quoi === "montre") this.suite = f; return; } f(); }
  // le joueur a-t-il touché Pop ?
  surPop(px, py) { const b = this.r.domElement.getBoundingClientRect(), q = this.pop.base, [x, y] = this.ecran(q.x, q.y + .75, q.z), [, y2] = this.ecran(q.x, q.y, q.z); return Math.hypot(px - b.left - x, py - b.top - y) < Math.max(26, (y2 - y) * 1.05); }
  fete() { this.pop.gagne(() => this.pop.salue()); if (calme) return; this.recadre(); const p = this.pop.base.clone(); p.y += .6; const q = p.applyMatrix4(this.cam.matrixWorldInverse), m = this.milieu; q.multiplyScalar(LOIN / -q.z); setTimeout(() => Object.assign(this.but, { zoom: 1.55, x: q.x + this.vue.x - m[0], y: q.y + this.vue.y - m[1] - 1.7 }), 250); }
  // ----- caméra : vraie perspective ; vue normale ou vue de haut (bouton) ; elle suit un peu la bille, et le doigt la tourne un instant -----
  taille() { const e = this.r.domElement, w = e.clientWidth, h = e.clientHeight; if (!w || !h) return; this.r.setPixelRatio(Math.min(devicePixelRatio || 1, FIN[this.fin ?? (this.fin = finGarde())])); this.r.setSize(w, h, false); this.fondu(w, h); this.cadres = [0, DESSUS].map(el => { const L = [0, 1, 2, 3, 4, 5, 6, 7].map(i => this.cadre(el, w, h, i * Math.PI / 4)), u = Math.max(...L.map(c => c.u)); return L.map(c => c.f(u)); }); this.applique(); this.ombre(); }
  // la toile déborde derrière l'interface (rien n'est coupé net) ; le plateau, lui, tient dans la partie visible
  cadre(el, w, h, az) {
    const e = this.r.domElement, cam = this.cam, pts = [[-.65, HAUT + .6, -.65]]; for (const x of [-.95, N - .05]) for (const z of [-.95, N - .05]) for (const y of [-.95, x < 0 || z < 0 ? HAUT + .2 : 0]) pts.push([x, y, z]); this.placeCam(az, el, 0, 0);
    const inv = cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const q of pts) { const p = new THREE.Vector3(...q).applyMatrix4(inv), x = p.x / -p.z, y = p.y / -p.z; a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); d = Math.max(d, y); }
    const v = e.parentElement, W = v.clientWidth, HT = v.clientHeight, gx = (w - W) / 2, gh = -e.offsetTop, mx = (a + b) / 2, my = (c + d) / 2, u0 = Math.max((b - a) * .99 / W, (d - c) * 1.01 / HT); return { u: u0, f: u => [mx - (W / 2 + gx) * u, mx + (W / 2 + gx) * u, my + (HT / 2 + gh) * u, my - (h - gh - HT / 2) * u, mx * LOIN, my * LOIN] };
  }
  placeCam(az, el, dx, dy) { const cam = this.cam, c = new THREE.Vector3(2.5, 0, 2.5), t = EL0 + el; cam.position.set(Math.cos(t) * Math.sin(az + Math.PI / 4), Math.sin(t), Math.cos(t) * Math.cos(az + Math.PI / 4)).multiplyScalar(LOIN).add(c); cam.lookAt(c); cam.updateMatrixWorld(); if (dx || dy) { cam.translateX(dx); cam.translateY(dy); cam.updateMatrixWorld(); } }
  applique() { const v = this.vue; if (!this.cadres) return; this.placeCam(v.az, v.el, v.x, v.y); const k = Math.max(0, Math.min(1, v.el / DESSUS)), q = ((v.az / Math.PI * 4) % 8 + 8) % 8, n = Math.floor(q) % 8, f = q - Math.floor(q), [A, B] = this.cadres.map(L => L[n].map((a, i) => a + (L[(n + 1) % 8][i] - a) * f)); this.lim = A.map((a, i) => a + (B[i] - a) * k); this.milieu = this.lim.slice(4); this.cam.zoom = v.zoom; this.cam.updateProjectionMatrix(); this.sale = true; this.surVue && this.surVue(v); }
  suis(p, zoom) { if (calme) return; const m = this.milieu || [0, 0], q = p.clone().applyMatrix4(this.cam.matrixWorldInverse), f = LOIN / -q.z; Object.assign(this.but, { zoom, x: (q.x * f + this.vue.x - m[0]) * .3, y: (q.y * f + this.vue.y - m[1]) * .3 }); }
  dessus(oui) { this.haute = oui; this.but.el = oui ? DESSUS : 0; this.net(); }
  net() { if (calme) { this.vue.el = this.but.el; this.vue.az = this.but.az; this.applique(); } }
  // recadre : fin du suivi de la bille ; la caméra garde l'angle choisi par le joueur. face : retour à la vue de départ
  recadre() { Object.assign(this.but, { zoom: 1, x: 0, y: 0 }); }
  face() { const T = Math.PI * 2; this.vue.az -= Math.round(this.vue.az / T) * T; Object.assign(this.but, { az: 0, el: this.haute ? DESSUS : 0 }); this.net(); }
  // un quart de tour par appui, toujours sur une vue bien droite
  quart(s) { const q = Math.PI / 2; this.but.az = (Math.round(this.but.az / q) + s) * q; this.net(); }
  incline(az, el) { this.but.az = this.vue.az = az; this.but.el = this.vue.el = Math.max(-.32, Math.min(DESSUS + .12, el)); this.applique(); }
  elan(v) { if (!calme) this.but.az += Math.max(-.9, Math.min(.9, v)); }
  // un mur placé entre l'œil et le plateau descend dans le sol, et remonte quand on repasse devant
  rideau(dt) { if (!this.pans) return; const a = this.vue.az + Math.PI / 4, V = { x: Math.sin(a), z: Math.cos(a) }; for (const m of ["x", "z"]) { const g = this.pans[m], o = V[m] > .04 ? 1 : 0; if (g.k === undefined) g.k = o; else if (g.k !== o) g.k = calme ? o : o ? Math.min(1, g.k + dt * 4.5) : Math.max(0, g.k - dt * 4.5); else if (g.mis === o) continue; g.mis = g.k; const e = g.k * g.k * (3 - 2 * g.k); g.visible = e > .02; g.scale.y = Math.max(.02, e); this.ombre(); } const c = this.pans.c; c.visible = this.pans.x.visible || this.pans.z.visible; c.scale.y = Math.max(this.pans.x.scale.y, this.pans.z.scale.y); }
  ombre() { this.r.shadowMap.needsUpdate = true; this.sale = true; }
  // fait vivre une animation : f(progression 0→1), durée en secondes
  anime(dur, f, fin, retard = 0) { const a = { t: -retard, dur: calme && dur < 1 ? .001 : dur, f, fin }; this.anims.add(a); return a; }
  image(t) {
    const dt = Math.min(.1, (t - (this.pt || t)) / 1000) * (this.vit || 1); this.pt = t; for (const a of [...this.anims]) { a.t += dt; if (a.t < 0) { this.sale = true; continue; } const u = Math.min(1, a.t / a.dur); a.f(u, dt); this.ombre(); if (u >= 1) { this.anims.delete(a); a.fin && a.fin(); } }
    if (this.ruban && this.ruban.visible && (!this.trainee || !this.jeton)) this.ruban.visible = false; this.pop.image(dt); this.tient(dt);
    const v = this.vue, b = this.but; let bouge = 0; for (const k in b) { const e = b[k] - v[k]; if (Math.abs(e) > .0008) { v[k] += e * Math.min(1, dt * (k === "az" ? 9 : k === "el" ? 7 : 3.4)); bouge = 1; } else v[k] = b[k]; } if (bouge) this.applique(); this.rideau(dt); if (!calme) { for (const [o, w] of this.tourne) o.rotation.z += w * dt; for (const o of this.spi || []) o.rotation.z += 1.6 * dt; }
    // au repos, 24 images par seconde suffisent au halo : la batterie respire
    if (!this.sale && !this.anims.size && !this.pop.occupe && t - this.dern < (calme ? 200 : 31)) return; const s = (t - this.t0) / 1000;
    if (this.halo) { const k = calme ? .5 : .5 + .5 * Math.sin(s * 2.6); this.halo.scale.setScalar(1 + k * .1); this.halo.material.opacity = .9 - k * .45; }
    for (const o of this.aides.children) if (o.userData.bat) o.traverse(q => { if (q.material && q.material.transparent) q.material.opacity = .42 + .28 * Math.sin(s * 5); });
    this.r.render(this.s, this.cam); if (this.sF) { this.r.autoClear = false; this.r.shadowMap.enabled = false; this.r.render(this.sF, this.cam); this.r.autoClear = this.r.shadowMap.enabled = true; } this.mesure(t); this.dern = t; this.sale = false;
  }
  vide(g) { while (g.children.length) g.remove(g.children[0]); }
  // finesse : l'image se simplifie toute seule si le téléphone peine, et le jeu s'en souvient ; si ça n'aide pas (batterie économe), elle revient
  mesure(t) { const d = t - this.dern; if (!this.anims.size && !this.pop.occupe || d > 250 || this.stable) { this.nM = this.sM = 0; return; } this.nM = (this.nM || 0) + 1; this.sM = (this.sM || 0) + d; if (this.nM < 40) return; const m = this.sM / this.nM; this.nM = this.sM = 0;
    if (this.avant && m > this.avant * .92) { this.fin--; this.avant = 0; this.stable = 1; } else if (m > 23 && this.fin < FIN.length - 1) { this.avant = m; this.fin++; } else { this.avant = 0; return; } try { localStorage.setItem("mp-bille-finesse", this.fin); } catch (e) {} this.taille(); if (this.bloc) { this.libere(); this.murs(this.niv.depart); this.assemble(); } }
  // les bords de l'image s'effacent en douceur, dessinés ici (un masque de page ralentissait chaque image)
  bords() { this.mF = new THREE.ShaderMaterial({ uniforms: { b: { value: new THREE.Color() }, c: { value: 0 }, l: { value: 0 } }, vertexShader: "varying vec2 v; void main(){ v = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }", fragmentShader: "varying vec2 v; uniform vec3 b; uniform float c; uniform float l; void main(){ float u = l > .5 ? v.x : 1. - v.y; gl_FragColor = vec4(0., 0., 0., clamp(u / b.x, 0., 1.) * clamp((1. - u) / b.y, 0., 1.)); }", depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcAlphaFactor }); const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mF); q.frustumCulled = false; this.sF = new THREE.Scene(); this.sF.add(q); }
  fondu(w, h) { const l = matchMedia("(min-width:900px) and (min-height:600px)").matches, u = this.mF.uniforms; u.l.value = l ? 1 : 0; u.b.value.setRGB(l ? 90 / w : 60 / h, l ? 60 / w : 50 / h, 0, ""); }
  // tout ce qui peut apparaître est préparé avant la partie : pas d'arrêt au premier choc ni au premier saut
  chauffe() { const g = new THREE.Group(), ge = boite(.95, .5, .95, .1); M.bille = M.bille || this.matBille(); Object.assign(M, { coque: Object.assign(M.bille.clone(), { side: THREE.DoubleSide }), dedans: mat("#fff5e7", { side: THREE.DoubleSide, roughness: .35 }), eclair: new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: .95, depthTest: false, depthWrite: false, toneMapped: false }), etoile: new THREE.MeshBasicMaterial({ color: "#ffc61a", side: THREE.DoubleSide, toneMapped: false }), poudre: new THREE.MeshBasicMaterial({ color: "#fff1d6", transparent: true, opacity: .85, depthWrite: false }) }); for (const m of ["coque", "dedans", "eclair", "etoile", "poudre"]) g.add(new THREE.Mesh(ge, M[m])); for (const t in PIECES) { g.add(piece(t)); g.add(piece(t, true)); } for (const c of ["#ffd23f"]) { const o = new THREE.Mesh(ge, fant(c)); g.add(o); } g.add(new THREE.Mesh(ge, new THREE.MeshBasicMaterial({ color: "#ffd23f", side: THREE.BackSide }))); g.add(new THREE.Mesh(ge, new THREE.MeshBasicMaterial({ color: "#19d8c5", transparent: true, depthWrite: false }))); this.s.add(g); try { this.r.compile(this.s, this.cam); } catch (e) {} this.s.remove(g); }
  // le décor qui ne bouge pas devient quelques grands objets au lieu de deux cents petits
  libere() { for (const g of [this.fond, this.gMur, this.habits]) if (g) g.traverse(o => { if (o.userData.fige) { o.visible = true; o.userData.fige = 0; } }); }
  assemble() { const v = new Set(this.tourne.map(q => q[0])); if (this.bloc) { this.s.remove(this.bloc); this.bloc.traverse(o => o.geometry && o.geometry.dispose()); } this.s.updateMatrixWorld(true); const W = { x: [], z: [], c: [] }, lg = this.fin >= LEGER; for (const g of [this.fond, this.gMur, this.habits]) for (const o of g.children) { const m = o.userData.mur || (o.userData.g && "xz"[o.userData.g.m]); if (m) { W[m].push(o); v.add(o); } } this.bloc = fige([this.fond, this.gMur, this.habits], v, lg); this.pans = {}; for (const m in W) this.bloc.add(this.pans[m] = fige(W[m], new Set(), lg)); this.s.add(this.bloc); this.rideau(0); const d = this.dalles; d.userData.b = d.userData.b || d.material; d.material = this.fin >= LEGER ? d.userData.l || (d.userData.l = simple(d.userData.b)) : d.userData.b; }
  // arrête net : les effets en cours vont à leur fin (rien ne reste sur le plateau), le trajet de la bille s'arrête
  coupe() { this.jeton = null; const L = [...this.anims]; this.anims.clear(); for (const a of L) if (a.deco) { a.f(1, 0); a.fin && a.fin(); } this.ombre(); }
  bouge(e, dur, f, fin, retard) { if (e.a) this.anims.delete(e.a); e.a = this.anime(dur, f, () => { e.a = null; fin(); }, retard); }
  // ----- niveau -----
  niveau(niv, theme) {
    this.libere(); this.habille(theme); this.murs(niv.depart); this.recadre(); this.face(); this.vide(this.jeu); this.vide(this.aides); this.anims.clear(); this.piles.clear(); this.cont = null; this.spi = []; this.niv = niv; this.trace = []; const J = this.jeu, add = (ge, m, x, y, z, o = J) => { const q = new THREE.Mesh(ge, m); q.position.set(x, y, z); o.add(q); return q; };
    this.sols(niv); this.assemble();
    // le trou et son halo turquoise
    const [tx, tz] = niv.trou, plat = q => { q.rotation.x = -Math.PI / 2; return q; };
    plat(add(geo("tr", () => new THREE.CircleGeometry(.33, 40)), M.noir || (M.noir = new THREE.MeshBasicMaterial({ color: "#1a0a2b" })), tx, .004, tz)); const an = plat(add(geo("to", () => new THREE.TorusGeometry(.36, .045, 12, 44)), M.rampe, tx, .012, tz)); an.receiveShadow = true;
    this.halo = plat(add(geo("ha", () => new THREE.RingGeometry(.4, .47, 44)), M.halo || (M.halo = new THREE.MeshBasicMaterial({ color: "#19d8c5", transparent: true, depthWrite: false })), tx, .008, tz));
    // la bille, dans la main de Pop
    const D = niv.depart, y = D.h * H + R, d = D.mur === "x" ? 0 : 1; this.bille = new THREE.Group(); J.add(this.bille); this.boule = add(geo("bi", () => new THREE.SphereGeometry(R, 36, 24)), M.bille || (M.bille = this.matBille()), 0, 0, 0, this.bille); this.boule.castShadow = true; this.trainee = null; this.origine = D.mur === "x" ? new THREE.Vector3(-.5, y, D.i) : new THREE.Vector3(D.i, y, -.5); this.dDep = d;
    this.pop.place(D.mur, D.i, D.h * H); this.suite = null; this.air = null; this.balle = "main"; this.pop.cible = null; this.pop.arrive(() => this.repos());
    this.sale = true;
  }
  matBille() { const c = document.createElement("canvas"); c.width = 256; c.height = 128; const x = c.getContext("2d"); x.fillStyle = "#ff5a8f"; x.fillRect(0, 0, 256, 128); x.fillStyle = "#ffffff"; x.fillRect(0, 50, 256, 28); x.fillStyle = "#ffd23f"; for (let i = 0; i < 4; i++) { x.beginPath(); x.arc(32 + i * 64, 64, 9, 0, 7); x.fill(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshStandardMaterial({ map: t, roughness: .1, envMapIntensity: 1.3 }); }
  reposeBille() { this.recadre(); this.vit = 1; this.trainee = this.reb = null; const b = this.bille; b.scale.setScalar(1); if (this.balle !== "cachee") { this.balle = "main"; if (!this.pop.occupe) this.pop.attendApres(); } this.ombre(); }
  // met les pièces à l'image des piles ; « neuve » : la case qui vient de changer rebondit
  pose(niv, P, direct, neuve) {
    const vus = new Set(); for (const k in P) { const [x, z] = k.split(",").map(Number); let y = 0; P[k].forEach((p, i) => { const id = k + "/" + i; vus.add(id); let e = this.piles.get(id); if (e && (e.t !== p.t || e.fixe !== !!p.fixe)) { this.jeu.remove(e.o); e = null; }
      const y0 = y; if (!e) { const o = piece(p.t, p.fixe); if (!i && !(niv.vides && vide(niv, x, z))) { const c = new THREE.Mesh(geo("ct", () => { const g = new THREE.PlaneGeometry(1.5, 1.5); g.rotateX(-Math.PI / 2); return g; }), M.ct || (M.ct = new THREE.MeshBasicMaterial({ map: flou, transparent: true, depthWrite: false }))); c.position.y = .008; c.renderOrder = 1; c.raycast = () => {}; c.userData.ct = 1; o.add(c); } o.position.set(x, y0, z); o.rotation.y = angle(p.r); this.jeu.add(o); e = { t: p.t, fixe: !!p.fixe, o, r: p.r }; this.piles.set(id, e); if (o.userData.spi) this.spi.push(o.userData.spi); if (direct === "entree" && !calme) { o.position.y = y0 + 6; o.visible = false; const rt = .1 + (x + z) * .045 + i * .09; this.bouge(e, .42, u => { o.visible = true; const c = u < .7 ? 1 - (u / .7) ** 2 : 0, q = u < .7 ? 0 : Math.sin((u - .7) / .3 * Math.PI); o.position.y = y0 + 3 * c; o.scale.set(1 + q * .07, 1 - q * .1, 1 + q * .07); }, () => { o.position.y = y0; o.scale.setScalar(1); }, rt); } if (!direct && neuve === k) { o.position.y = y0 + .9; this.bouge(e, .34, u => { const c = u < .55 ? 1 - (u / .55) ** 2 : 0, q = u < .55 ? 0 : Math.sin((u - .55) / .45 * Math.PI); o.position.y = y0 + .9 * c; o.scale.set(1 + q * .09, 1 - q * .14, 1 + q * .09); }, () => { o.position.y = y0; o.scale.setScalar(1); }); } }
      else if (e.r !== p.r) { const o = e.o, a = o.rotation.y; let f = angle(p.r); while (f - a > .1) f -= Math.PI * 2; while (f - a < -Math.PI * 1.6) f += Math.PI * 2; e.r = p.r; o.scale.setScalar(1); o.visible = true; const rf = p.r; this.bouge(e, .24, u => { const v = 1 - (1 - u) ** 3; o.rotation.y = a + (f - a) * v; o.position.y = y0 + Math.sin(u * Math.PI) * .16; }, () => { o.rotation.y = angle(rf); o.position.y = y0; }); }
      e.o.userData = { k, x, z, i, h: y }; y += PIECES[p.t].h * H; }); }
    for (const [id, e] of this.piles) if (!vus.has(id)) { this.jeu.remove(e.o); this.piles.delete(id); }
    this.ombre();
  }
  // ----- toucher -----
  vise(px, py) { const b = this.r.domElement.getBoundingClientRect(); this.ray.setFromCamera(new THREE.Vector2((px - b.left) / b.width * 2 - 1, -(py - b.top) / b.height * 2 + 1), this.cam); }
  touche(px, py) { this.vise(px, py); const t = this.ray.intersectObjects([...this.piles.values()].map(e => e.o), true)[0]; if (t) { let o = t.object; while (o && !o.userData.k) o = o.parent; if (o) return { x: o.userData.x, z: o.userData.z, piece: true }; } const s = this.sol0(); return s && { ...s, piece: false }; }
  // une pièce en main : on vise le dessus de la case libre la plus proche du doigt, même à moitié cachée par un bloc
  touchePose(px, py, libres) { const b = this.r.domElement.getBoundingClientRect(), u = this.ecran(3, 0, 2), o = this.ecran(2, 0, 2), max = Math.hypot(u[0] - o[0], u[1] - o[1]) * .62; let m = null; for (const [x, h, z] of libres) { const [a, c] = this.ecran(x, h * H, z), d = Math.hypot(a - px + b.left, (c - py + b.top) * 1.15); if (d < max && (!m || d < m.d)) m = { x, z, d, piece: false }; } return m || this.touche(px, py); }
  sol0() { const p = this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3()); if (!p) return null; const x = Math.round(p.x), z = Math.round(p.z); return dedans(x, z) ? { x, z } : null; }
  ecran(x, h, z) { const v = new THREE.Vector3(x, h, z).project(this.cam), e = this.r.domElement; return [(v.x + 1) / 2 * e.clientWidth, (1 - v.y) / 2 * e.clientHeight]; }
  // ----- aides : cases vertes, fantôme, contour -----
  marque(liste) {
    for (const o of [...this.aides.children]) if (o.userData.m) { this.aides.remove(o); o.dispose(); } const m4 = new THREE.Matrix4(), avant = this.nMarq || 0; this.nMarq = liste.length;
    const coins = (d, l, e) => { const s = []; for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const q = new THREE.Shape([[d, d], [d - l, d], [d - l, d - e], [d - e, d - e], [d - e, d - l], [d, d - l]].map(([x, y]) => new THREE.Vector2(x * a, y * b))); s.push(q); } const g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2); return g; };
    // au sol : quatre petits angles turquoise ; sur un bloc : les mêmes, plus petits
    for (const haut of [0, 1]) { const L = liste.filter(p => !!p[1] === !!haut); if (!L.length) continue; const m = haut ? M.rep1 || (M.rep1 = new THREE.MeshBasicMaterial({ color: "#0f8f86", transparent: true, depthWrite: false, side: THREE.DoubleSide })) : M.rep0 || (M.rep0 = new THREE.MeshBasicMaterial({ color: "#0f8f86", transparent: true, depthWrite: false, side: THREE.DoubleSide })), op = haut ? .62 : .42, o = new THREE.InstancedMesh(haut ? geo("co1", () => coins(.22, .12, .035)) : geo("co0", () => coins(.385, .14, .036)), m, L.length); L.forEach(([x, y, z], i) => o.setMatrixAt(i, m4.makeTranslation(x, y * H + .026, z))); o.computeBoundingSphere(); o.userData.m = 1; o.renderOrder = 2; this.aides.add(o); if (avant || calme) m.opacity = op; else { m.opacity = 0; this.anime(.18, u => { m.opacity = op * u; }); } }
    this.sale = true;
  }
  // la case visée, et elle seule, est cernée ; la pièce y apparaît en transparence, à sa couleur (rouge si elle ne tient pas)
  fantome(f) {
    for (const o of [...this.aides.children]) if (o.userData.f) this.aides.remove(o);
    if (f) { const bon = f.coul === "#35d07f", c = bon ? "#" + M[f.t].color.getHexString() : f.coul, o = piece(f.t), m = fant(c); m.opacity = bon ? .55 : .6; o.traverse(q => { if (q.isMesh) { q.material = m; q.castShadow = false; } }); o.rotation.y = angle(f.r); const g = new THREE.Group(), cc = bon ? "#00d8c4" : f.coul, k = "cad" + cc, cad = new THREE.Mesh(geo("cad", () => { const s = new THREE.Shape(), t = new THREE.Path(), d = (q, a, b) => { q.moveTo(-a + b, -a); q.lineTo(a - b, -a); q.quadraticCurveTo(a, -a, a, -a + b); q.lineTo(a, a - b); q.quadraticCurveTo(a, a, a - b, a); q.lineTo(-a + b, a); q.quadraticCurveTo(-a, a, -a, a - b); q.lineTo(-a, -a + b); q.quadraticCurveTo(-a, -a, -a + b, -a); }; d(s, .56, .12); d(t, .47, .08); s.holes.push(t); const e = new THREE.ShapeGeometry(s, 5); e.rotateX(-Math.PI / 2); return e; }), M[k] || (M[k] = new THREE.MeshBasicMaterial({ color: cc, side: THREE.DoubleSide }))); cad.position.y = .02; cad.renderOrder = 3; g.add(o, cad); g.position.set(f.x, f.y * H + .01, f.z); g.userData = { f: 1, bat: f.bat }; this.aides.add(g); }
    this.sale = true;
  }
  // la pièce choisie a un contour (jaune : choisie, rouge : à enlever)
  eclaire(k, i, c) { if (this.cont) { this.cont.parent && this.cont.parent.remove(this.cont); this.cont = null; } const e = k && this.piles.get(k + "/" + i); if (e) { const o = e.o.children[0], b = PIECES[e.t].h * H, m = new THREE.Mesh(o.geometry, new THREE.MeshBasicMaterial({ color: c, side: THREE.BackSide })), pl = PIECES[e.t].forme === "pente"; m.scale.set(1.13, 1 + .13 / b, 1.13); m.position.set(0, pl ? -.065 : o.position.y, 0); m.userData.contour = 1; e.o.add(m); this.cont = m; if (c !== "#ffd23f") e.o.children.forEach(q => { if (q !== m && q.material === M[e.t]) { q.material = q.material.clone(); q.material.color.set(c); e.rouge = 1; } }); } for (const [id, f] of this.piles) if (f.rouge && (id !== k + "/" + i || c === "#ffd23f")) { f.rouge = 0; f.o.children.forEach(q => { if (q.material.color && !Object.values(M).includes(q.material) && !q.userData.contour) q.material = M[f.t]; }); } this.sale = true; }
  // ----- la bille roule : on suit pas à pas la liste donnée par le moteur -----
  roule(res, ev) {
    const b = this.bille, fin = p => new THREE.Vector3(...p), avant = new THREE.Vector3(), axe = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion();
    // va : avance la bille ; elle tourne de la distance parcourue, s'étire avec la vitesse verticale, et rebondit un peu après un choc du sol (this.reb)
    const base = b.position.clone(); let tn = 0; const va = (p, r = true, dt = 1 / 60) => { avant.copy(base); base.copy(p); const m = p.clone().sub(avant), l = m.length(); if (r) { der += l; if (der > .3) { der = 0; this.etincelle(p); } this.suis(p, 1.16); }
      let y = 0, k = 0; const R0 = this.reb; if (R0) { R0.t += dt; y = R0.a * Math.exp(-5.5 * R0.t) * Math.abs(Math.sin(R0.t * 13)); k = -R0.a * 1.5 * Math.exp(-14 * R0.t) * Math.cos(R0.t * 20); if (R0.t > .7) this.reb = null; } const vy = Math.max(-1, Math.min(1, m.y / Math.max(.004, dt) / 7)); k += Math.abs(vy) > .12 ? Math.abs(vy) * .22 : 0;
      b.position.copy(p); b.position.y += y; b.scale.set(1 - k * .5, 1 + k, 1 - k * .5); if (r && l > 1e-5) { m.y = 0; if (m.lengthSq() > 1e-9) { axe.crossVectors(up, m).normalize(); this.boule.quaternion.premultiply(q.setFromAxisAngle(axe, l / R)); } } this.file(b.position, l / Math.max(.004, dt)); };
    const pas = res.pas, p0 = this.origine.clone(); let i = -1; const T = this.jeton = {}; let der = 0; this.reb = null; this.recadre(); const lon = s => s.forme === "virage" ? .785 : 1, vi = s => s && s.forme !== "saut" && s.forme !== "porte" ? lon(s) / s.t : 0;
    const tour = () => { if (T !== this.jeton) return; i++; if (i >= pas.length) return this.arrivee(res, va, ev, T); const s = pas[i], a = DIR[s.d], y0 = s.h * H + R, y1 = s.hs * H + R, e = [s.x - a[0] / 2, s.z - a[1] / 2]; ev.pas && ev.pas(s, pas[i + 1], i); let saute = 0;
      // la vitesse passe en douceur d'une case à l'autre : elle prend de l'élan dans la pente, elle ralentit après
      const v = vi(s), m0 = v ? Math.max(.45, Math.min(1.6, ((vi(pas[i - 1]) || v) + v) / 2 / v)) : 1, m1 = v ? Math.max(.45, Math.min(1.6, ((vi(pas[i + 1]) || v) + v) / 2 / v)) : 1, dou = u => ((m0 + m1 - 2) * u + 3 - 2 * m0 - m1) * u * u + m0 * u, pr = pas[i - 1]; if (pr && pr.forme === "pente" && s.forme !== "pente") this.reb = { t: 0, a: .075 }; if (pr && pr.forme === "saut") { this.reb = { t: 0, a: .2 }; this.pouf(e[0], y0 - R, e[1]); }
      this.anime(s.t, (u0, dt) => { if (T !== this.jeton) return; const u = dou(u0); if (s.forme === "virage") { const o = DIR[s.ds], cx = e[0] + o[0] / 2, cz = e[1] + o[1] / 2, w = u * Math.PI / 2; va(fin([cx - o[0] / 2 * Math.cos(w) + a[0] / 2 * Math.sin(w), y0, cz - o[1] / 2 * Math.cos(w) + a[1] / 2 * Math.sin(w)]), true, dt); }
        else if (s.forme === "saut") {   // roule jusqu'au milieu, la toile s'enfonce, puis une belle courbe par-dessus la case suivante
          const w = .3; if (u < w) return va(fin([e[0] + a[0] * u / w / 2, y0 - (u / w > .7 ? (u / w - .7) * .22 : 0), e[1] + a[1] * u / w / 2]), true, dt); if (!saute) { saute = 1; ev.saut && ev.saut(); this.enfonce(s.x, s.z); } const v = (u - w) / (1 - w); va(fin([s.x + a[0] * 1.5 * v, y0 + 4 * 1.35 * v * (1 - v), s.z + a[1] * 1.5 * v]), true, dt); }
        else if (s.forme === "porte") {   // elle tourne et rétrécit dans la première, ressort de la seconde
          const [vx, vz] = s.vers; if (u < .3) va(fin([e[0] + a[0] * u / .6, y0, e[1] + a[1] * u / .6]), true, dt); else if (u < .5) { const k = (u - .3) / .2; if (!saute) { saute = 1; ev.porte && ev.porte(); this.onde(s.x, s.z, y0 - R, 1); } b.scale.setScalar(1 - k * .95); b.position.set(s.x, y0 - k * .3, s.z); base.copy(b.position); this.trainee = null; this.boule.rotation.y += .3; } else if (u < .7) { const k = (u - .5) / .2; if (saute === 1) { saute = 2; this.onde(vx, vz, y1 - R, 1); } b.scale.setScalar(.05 + k * .95); b.position.set(vx, y1 - .3 + k * .3 + Math.sin(k * Math.PI) * .35, vz); base.set(vx, y1, vz); this.trainee = null; } else { va(fin([vx + a[0] * (u - .7) / .6, y1, vz + a[1] * (u - .7) / .6]), true, dt); } }
        else { const pente = s.forme === "pente" ? (Math.hypot(1, y0 - y1) - 1) * R * 1.4 : 0; va(fin([e[0] + a[0] * u, y0 + (y1 - y0) * u + pente * Math.sin(u * Math.PI), e[1] + a[1] * u]), true, dt); } }, tour); };
    // Pop prend son élan et lâche la bille au ras du sol
    this.balle = "main"; this.air = null; this.suite = null; b.scale.setScalar(1); this.pop.lance(() => { if (T !== this.jeton) return; this.balle = "libre"; ev.lache && ev.lache(); const m = b.position.clone(); this.anime(.09, u => { if (T === this.jeton) { b.position.lerpVectors(m, p0, u); b.scale.set(1 + .12 * Math.sin(u * 3.14), 1 - .16 * Math.sin(u * 3.14), 1 + .12 * Math.sin(u * 3.14)); } }, () => { base.copy(p0); this.pouf(p0.x, p0.y - R, p0.z, 5); this.pop.cible = b.position; tour(); }); }, () => { if (T === this.jeton && this.balle === "libre") this.pop.regarde(); });
  }
  etincelle(p) { if (calme) return; const n = this.nE = (this.nE || 0) + 1, o = new THREE.Mesh(geo("eti", () => new THREE.SphereGeometry(.07, 10, 8)), M["et" + n % 3] || (M["et" + n % 3] = new THREE.MeshBasicMaterial({ color: ["#ffd23f", "#ff8fbb", "#ffffff"][n % 3], transparent: true, opacity: .85 }))); o.position.set(p.x + Math.sin(n * 2.4) * .09, p.y - R * .4, p.z + Math.cos(n * 2.4) * .09); this.jeu.add(o); this.anime(.75, u => { o.scale.setScalar(1 - u); o.position.y = p.y - R * .4 + u * .22; }, () => this.jeu.remove(o)).deco = 1; }
  arrivee(res, va, ev, T) {
    const b = this.bille, { x, z, d, h, v } = res.arret, a = DIR[d], y = h * H + R, ex = x - a[0] / 2, ez = z - a[1] / 2, vif = () => T === this.jeton;
    this.pop.raison = res.raison;
    // elle tourne au bord du trou, de plus en plus serré, puis plonge ; des étoiles jaillissent
    if (res.ok) { const bx = ex + a[0] * .24, bz = ez + a[1] * .24, w0 = Math.atan2(bz - z, bx - x), r0 = .26; return this.anime(.24 / v, (u, dt) => vif() && va(new THREE.Vector3(ex + (bx - ex) * u, y, ez + (bz - ez) * u), true, dt), () => { if (!vif()) return; ev.trou && ev.trou(); this.suis(b.position, 1.34); this.anime(.62, (u, dt) => { if (!vif()) return; const w = w0 + (u * 1.15 + u * u * .85) * Math.PI * 2, k = r0 * (1 - u * .8); va(new THREE.Vector3(x + Math.cos(w) * k, y - .16 * u * u, z + Math.sin(w) * k), true, dt); }, () => { if (!vif()) return; this.onde(x, z); this.jaillit(x, h * H, z); const y1 = b.position.y, x1 = b.position.x - x, z1 = b.position.z - z; this.anime(.2, u => { if (!vif()) return; b.position.set(x + x1 * (1 - u), y1 - u * u * .7, z + z1 * (1 - u)); b.scale.set(1 - u * .35, 1 + u * .25, 1 - u * .35); }, () => { if (!vif()) return; b.visible = false; this.ombre(); ev.fin(); }); }); }); }
    if (res.raison === "boucle") return this.casse(ev, vif);
    if (res.raison === "chute" || res.raison === "bord") {
      // elle hésite au bord, bascule, puis tombe : dans l'herbe elle rebondit avant de casser, dans un vide elle disparaît
      const bord = res.raison === "bord", vide = !bord && res.arret.bas < 0, bas = bord ? SOL + R : vide ? -1.7 : res.arret.bas * H + R, g = 11, dA = .3, cote = bord ? .42 : .14, x0 = ex + a[0] * cote, z0 = ez + a[1] * cote, vh = bord ? Math.min(1.5, .7 + v * .2) : .55, tC = Math.sqrt(2 * Math.max(.05, y - bas) / g), pt = d => [x0 + a[0] * d, z0 + a[1] * d]; this.pop.craint();
      return this.anime(dA, (u, dt) => { if (!vif()) return; const k = 1 - (1 - u) ** 2, c = cote * k; va(new THREE.Vector3(ex + a[0] * c, y - (u > .7 ? (u - .7) * .12 : 0) + Math.sin(u * Math.PI * 3) * .012, ez + a[1] * c), true, dt); }, () => { if (!vif()) return; const y0 = y - .036, lim = bord ? 9 : .36; this.anime(tC, (u, dt) => { if (!vif()) return; const t = u * tC, [px, pz] = pt(Math.min(lim, vh * t)); va(new THREE.Vector3(px, Math.max(bas, y0 - g / 2 * t * t), pz), true, dt); if (vide) b.scale.multiplyScalar(1 - .55 * u); }, () => { if (!vif()) return; const [px, pz] = pt(Math.min(lim, vh * tC));
        if (vide) { b.visible = false; return this.casse(ev, vif, new THREE.Vector3(px, .1, pz), null, true); }
        if (!bord) return this.casse(ev, vif);
        ev.tape && ev.tape(); this.pouf(px, SOL, pz); this.trainee = null; this.anime(.34, (u, dt) => { if (!vif()) return; const [qx, qz] = pt(vh * tC + u * .42); va(new THREE.Vector3(qx, bas + 4 * .42 * u * (1 - u), qz), true, dt); }, () => vif() && this.casse(ev, vif)); }); }); }
    // choc : contre un bloc, un mur ou le mauvais côté d'une pièce
    const r = R * .9; this.casse(ev, vif, new THREE.Vector3(ex - a[0] * r, y, ez - a[1] * r), a);
  }
  enfonce(x, z) { const e = [...this.piles.values()].filter(e => e.o.userData.x === x && e.o.userData.z === z).pop(); if (!e || calme) return; const o = e.o; this.anime(.45, u => { o.scale.y = 1 - Math.sin(u * Math.PI * 3) * .28 * (1 - u); }, () => { o.scale.y = 1; }).deco = 1; }
  onde(x, z, y = 0, seul) { if (calme) return; for (let i = 0; i < (seul ? 2 : 3); i++) { const o = new THREE.Mesh(geo("on", () => { const g = new THREE.RingGeometry(.36, .46, 44); g.rotateX(-Math.PI / 2); return g; }), new THREE.MeshBasicMaterial({ color: i % 2 ? "#ffd23f" : "#2ec4b6", transparent: true, depthWrite: false })); o.position.set(x, y + .02, z); o.visible = false; this.jeu.add(o); this.anime(.8, u => { o.visible = true; o.scale.setScalar(1 + u * 3.2); o.material.opacity = 1 - u; }, () => { this.jeu.remove(o); o.material.dispose(); }, (seul ? 0 : .22) + i * .16).deco = 1; } if (!seul) for (const [id, e] of this.piles) if (!e.fixe) { const o = e.o, y0 = o.userData.h; this.anime(.4, u => { o.position.y = y0 + Math.sin(u * Math.PI) * .22; }, () => { o.position.y = y0; }, .25 + (o.userData.x + o.userData.z) * .05).deco = 1; } }
  casse(ev, vif, p, a, vide) {
    const b = this.bille; if (p) b.position.copy(p); ev.casse && ev.casse(); this.pop.rate(() => { this.balle = "main"; b.scale.setScalar(.1); this.anime(.25, u => b.scale.setScalar(.1 + .9 * u)); }, () => this.repos()); this.trainee = null; this.reb = null; b.scale.setScalar(1);
    // la coque s'ouvre en huit gros morceaux arrondis, avec un éclair, des étoiles et un peu de poussière
    this.anime(.09, u => { b.scale.set(1 + u * .3, 1 - u * .32, 1 + u * .3); }, () => { if (!vif()) return; this.balle = this.balle === "main" ? "main" : "cachee"; b.visible = false; const c = b.position.clone(), sol = this.sousBille(c), E = vide ? [] : this.eclats(), q = new THREE.Vector3(), rec = a ? [-a[0] * .7, -a[1] * .7] : [0, 0], retire = [];
      const met = o => { this.jeu.add(o); retire.push(o); return o; };
      E.forEach((g, i) => { const o = met(new THREE.Group()); o.add(new THREE.Mesh(g.d, M.coque), new THREE.Mesh(g.i, M.dedans)); o.children.forEach(m => { m.castShadow = true; }); o.position.copy(c).add(g.c); g.o = o; const f = 1.25 + i % 3 * .25; g.v = new THREE.Vector3(g.c.x, 0, g.c.z).normalize().multiplyScalar(f).add(q.set(rec[0], g.haut ? 3.9 : 2.7, rec[1])); g.w = [5 + i % 4 * 2, 3 + i % 3 * 2, 4 - i % 5]; });
      const flash = met(new THREE.Mesh(geo("eclair", () => etoile3(8, .5, .2)), M.eclair)), S = [0, 1, 2, 3, 4].map(i => { const o = met(new THREE.Mesh(geo("eto", () => etoile3(5, .24, .115)), M.etoile)), w = i * 1.2566 + .5; o.userData.v = [Math.cos(w), Math.sin(w), .9 + i % 2 * .35]; return o; }), F = [0, 1, 2, 3, 4, 5, 6, 7].map(i => { const o = met(new THREE.Mesh(geo("pou", () => new THREE.SphereGeometry(.17, 10, 8)), M.poudre)), w = i * .785 + .2; o.userData.v = [Math.cos(w), Math.sin(w), .7 + i % 3 * .22]; return o; });
      flash.position.copy(c); flash.renderOrder = 6; const droite = new THREE.Vector3(), haute = new THREE.Vector3();
      this.anime(1.15, (u, dt) => { const t = u * 1.15, cam = this.cam; droite.setFromMatrixColumn(cam.matrixWorld, 0); haute.setFromMatrixColumn(cam.matrixWorld, 1);
        if (t < .3) { const k = Math.sin(t * 42) * (.3 - t) * .16; this.vue.x = this.but.x + k; this.vue.y = this.but.y - k * .6; }
        for (const g of E) { const p = g.o.position; g.v.y -= 9.5 * dt; p.addScaledVector(g.v, dt); const bas = dedans(Math.round(p.x), Math.round(p.z)) ? sol + .13 : SOL + .13; if (p.y < bas) { p.y = bas; g.v.y *= -.42; g.v.x *= .62; g.v.z *= .62; g.w = g.w.map(w => w * .55); } g.o.rotation.x += g.w[0] * dt; g.o.rotation.y += g.w[1] * dt; g.o.rotation.z += g.w[2] * dt; g.o.scale.setScalar(t > .8 ? Math.max(.001, (1.15 - t) / .35) : 1); }
        flash.quaternion.copy(cam.quaternion); flash.rotateZ(t * 2); flash.scale.setScalar(Math.max(.001, t < .08 ? .4 + t / .08 : t < .3 ? 1.4 * (1 - (t - .08) / .22) : 0)); flash.visible = t < .3 && !vide;
        for (const o of S) { const [x, y, f] = o.userData.v, k = 1 - (1 - Math.min(1, t / .75)) ** 3; o.position.copy(c).addScaledVector(droite, x * f * k).addScaledVector(haute, y * f * k + (vide ? .7 : .25) * k); o.quaternion.copy(cam.quaternion); o.rotateZ(t * 5 * x); o.scale.setScalar(Math.max(.001, Math.min(1, t / .12) * (t > .5 ? 1 - (t - .5) / .45 : 1))); o.visible = t < .95; }
        for (const o of F) { const [x, z, f] = o.userData.v, k = 1 - (1 - Math.min(1, t / .6)) ** 2; o.position.set(c.x + x * f * k, sol + .1 + k * .16, c.z + z * f * k); o.scale.setScalar(Math.max(.001, Math.sin(Math.min(1, t / .65) * Math.PI) * 1.15)); o.visible = t < .65; }
      }, () => { retire.forEach(o => this.jeu.remove(o)); if (vif()) ev.fin(); }).deco = 1; });
  }
  // la hauteur du sol sous un point : la case, ou le dessus de sa pile
  sousBille(c) { const x = Math.round(c.x), z = Math.round(c.z); let y = 0; for (const e of this.piles.values()) { const d = e.o.userData; if (d.x === x && d.z === z) y = Math.max(y, d.h + PIECES[e.t].h * H); } return y < c.y ? y : c.y < -.5 ? SOL : 0; }
  // huit morceaux de coque, taillés dans la bille avec son dessin, un peu plus grands pour qu'on les voie bien
  eclats() {
    if (this.lE) return this.lE; const G = R * 1.75, bout = (r, i, j) => { const p0 = i * Math.PI / 2 + (j ? .5 : 0), t0 = j ? Math.PI * .47 : .02, g = new THREE.SphereGeometry(r, 9, 7, p0 + .06, Math.PI / 2 - .12, t0, Math.PI * .45), u = g.attributes.uv; for (let k = 0; k < u.count; k++) u.setXY(k, (p0 + u.getX(k) * Math.PI / 2) / (Math.PI * 2), 1 - (t0 + (1 - u.getY(k)) * Math.PI * .45) / Math.PI); return g; };
    return this.lE = [0, 1, 2, 3, 4, 5, 6, 7].map(k => { const i = k % 4, j = k > 3 ? 1 : 0, d = bout(G, i, j), t = bout(G * .84, i, j); d.computeBoundingSphere(); const c = d.boundingSphere.center.clone(); d.translate(-c.x, -c.y, -c.z); t.translate(-c.x, -c.y, -c.z); return { d, i: t, c: c.multiplyScalar(.8), haut: !j }; });
  }
  // petite poussière quand elle touche le sol
  pouf(x, y, z, n = 7) { if (calme) return; const L = []; for (let i = 0; i < n; i++) { const o = new THREE.Mesh(geo("pou", () => new THREE.SphereGeometry(.17, 10, 8)), M.poudre), w = i / n * 6.283; o.scale.setScalar(.001); this.jeu.add(o); L.push([o, Math.cos(w), Math.sin(w)]); } this.anime(.42, u => { const k = 1 - (1 - u) ** 2; for (const [o, c, s] of L) { o.position.set(x + c * (.12 + .32 * k), y + .05 + k * .08, z + s * (.12 + .32 * k)); o.scale.setScalar(Math.max(.001, Math.sin(u * Math.PI) * .55)); } }, () => L.forEach(l => this.jeu.remove(l[0]))).deco = 1; }
  // les étoiles qui sortent du trou
  jaillit(x, y, z) { if (calme) return; const L = []; for (let i = 0; i < 9; i++) { const o = new THREE.Mesh(geo("eto", () => etoile3(5, .24, .115)), i % 3 ? M.etoile : M["et1"] || M.etoile), w = i * 2.4; o.scale.setScalar(.001); this.jeu.add(o); L.push([o, Math.cos(w) * (.5 + i % 3 * .3), Math.sin(w) * (.5 + i % 3 * .3), 3 + i % 4 * .45]); } this.anime(1.05, u => { const t = u * 1.05; for (const [o, c, s, v] of L) { o.position.set(x + c * t, y + v * t - 3.6 * t * t, z + s * t); o.quaternion.copy(this.cam.quaternion); o.rotateZ(t * 6 * (c > 0 ? 1 : -1)); o.scale.setScalar(Math.max(.001, Math.min(1, t / .12) * (u > .6 ? (1 - u) / .4 : 1) * .9)); } }, () => L.forEach(l => this.jeu.remove(l[0]))).deco = 1; }
  // la traînée : un ruban clair derrière la bille, plus net quand elle va vite
  file(p, v) {
    if (calme) return; const n = 16; if (!this.trainee) { this.trainee = []; } const T = this.trainee; T.unshift(p.clone()); if (T.length > n) T.pop();
    let o = this.ruban; if (!o) { const g = new THREE.BufferGeometry(), I = []; g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 6), 3)); g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 8), 4)); for (let i = 0; i < n - 1; i++) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(I); o = this.ruban = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); o.frustumCulled = false; o.raycast = () => {}; } if (!o.parent) this.s.add(o);
    const P = o.geometry.attributes.position, C = o.geometry.attributes.color, w = new THREE.Vector3(), d = new THREE.Vector3(), f = Math.max(0, Math.min(1, (v - 1.2) / 3)); this.force = (this.force || 0) + (f - (this.force || 0)) * .15; const oeil = this.cam.position;
    for (let i = 0; i < n; i++) { const q = T[Math.min(i, T.length - 1)], s = T[Math.min(i + 1, T.length - 1)], k = 1 - i / (n - 1); d.subVectors(q, s); w.subVectors(oeil, q).cross(d).normalize().multiplyScalar(R * .8 * k); P.setXYZ(i * 2, q.x + w.x, q.y + w.y, q.z + w.z); P.setXYZ(i * 2 + 1, q.x - w.x, q.y - w.y, q.z - w.z); const al = k * k * (.12 + .5 * this.force); C.setXYZW(i * 2, 1, .82, .9, al); C.setXYZW(i * 2 + 1, 1, .95, .75, al); } P.needsUpdate = C.needsUpdate = true; o.visible = true;
  }
  arrete() { this.coupe(); this.vit = 1; this.trainee = this.reb = null; this.pop.raison = null; if (this.bille) this.bille.scale.setScalar(1); if (this.pop.g.visible) { this.balle = "main"; } this.recadre(); }
  // vignettes de l'inventaire : les vraies pièces, photographiées une fois
  vignettes(types, px = 160) { const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(px, px, false); r.toneMapping = THREE.NeutralToneMapping; const s = new THREE.Scene(), pm = new THREE.PMREMGenerator(r); s.environment = pm.fromScene(new RoomEnvironment(), .04).texture; s.environmentIntensity = .6; s.add(new THREE.HemisphereLight("#fff4e0", "#7a4fa0", 1.2)); const l = new THREE.DirectionalLight("#ffe9c8", 2.4); l.position.set(5, 8, 2); s.add(l); const c = new THREE.OrthographicCamera(-.92, .92, .92, -.92, .1, 30), O = {}; for (const t of types) { const o = piece(t), y = PIECES[t].h * H / 2 + .06; s.add(o); c.position.copy(this.vers).multiplyScalar(10).add(new THREE.Vector3(0, y, 0)); c.lookAt(0, y, 0); r.render(s, c); O[t] = r.domElement.toDataURL("image/png"); s.remove(o); } r.dispose(); r.forceContextLoss(); return O; }
}
